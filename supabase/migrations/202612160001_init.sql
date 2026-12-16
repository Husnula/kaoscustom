-- ============================================================================
-- KaosCustom.id — Migrasi awal (202612160001)
-- Toko custom pakaian: kaos lengan pendek/panjang, sweater, hoodie, kaos syar'i.
-- Backend: Supabase (Postgres + Auth + Storage + Realtime + RLS).
-- Jalankan lewat Supabase SQL Editor atau `supabase db push`, lalu seed.sql.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Fungsi bantu umum
-- ----------------------------------------------------------------------------

-- updated_at otomatis
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- profiles — 1 baris per user Supabase Auth
-- ----------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text,
  nama       text,
  no_wa      text,
  role       text not null default 'buyer' check (role in ('buyer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Profil user; role buyer|admin. Admin pertama dibuat manual via SQL (lihat docs/SUPABASE_SETUP.md).';

-- Cek admin dari profiles. SECURITY DEFINER agar tidak rekursif terhadap RLS
-- tabel profiles itu sendiri. Dipakai semua policy di bawah.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Buat profil otomatis saat user mendaftar via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, nama, no_wa)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'nama', new.raw_user_meta_data ->> 'full_name'),
    new.raw_user_meta_data ->> 'no_wa'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- store_settings — singleton (id = 1): identitas toko, pricing, diskon tier
-- ----------------------------------------------------------------------------
create table public.store_settings (
  id                 int primary key default 1 check (id = 1),
  nama_toko          text not null default 'KaosCustom.id',
  logo_url           text,
  alamat             text,
  no_wa              text,
  email              text,
  jam_operasional    text,
  info_pembayaran    jsonb not null default '[]'::jsonb,   -- [{bank, nomor, atas_nama}]
  estimasi_produksi  text,
  aturan_retur       text,
  catatan_warna_custom text,
  format_nomor_faktur text not null default 'INV/{YYYYMM}/{####}',
  teks_wa_faktur     text,
  -- pricing: {print_front, print_back, xxl_surcharge, custom_color_fee,
  --           custom_color_enabled, custom_color_extra_days,
  --           shipping_mode, shipping_flat, free_shipping_min}
  pricing            jsonb not null default '{}'::jsonb,
  -- discount_tiers: [{min_qty, percent}, ...] urut naik
  discount_tiers     jsonb not null default '[]'::jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Katalog: products, product_colors, inventory, templates
-- ----------------------------------------------------------------------------
create table public.products (
  id             uuid primary key default gen_random_uuid(),
  nama           text not null,
  slug           text unique,
  deskripsi      text,
  bahan          text,
  garment_type   text not null check (garment_type in
                   ('kaos_pendek', 'kaos_panjang', 'sweater', 'hoodie', 'kaos_syari')),
  harga_dasar    numeric(14, 2) not null check (harga_dasar >= 0),
  foto_url       text,
  model_3d_asset text,               -- mis. '/models/kaos-pendek.glb'
  zona_aktif     jsonb not null default '["badan","lengan","kerah","manset"]'::jsonb,
  kerah_tersedia jsonb not null default '[]'::jsonb,
  pola_tersedia  jsonb not null default '[]'::jsonb,
  urutan         int not null default 0,
  aktif          boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.product_colors (
  id         uuid primary key default gen_random_uuid(),
  nama       text not null,
  hex        text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  urutan     int not null default 0,
  aktif      boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (nama)
);

-- Stok per produk x warna preset x ukuran (S-XXL). Warna custom hex tidak
-- mengurangi stok preset; menunggu konfirmasi kain oleh admin.
create table public.inventory (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products (id) on delete cascade,
  color_id       uuid not null references public.product_colors (id) on delete cascade,
  ukuran         text not null check (ukuran in ('S', 'M', 'L', 'XL', 'XXL')),
  stok           int not null default 0 check (stok >= 0),
  ambang_menipis int not null default 5 check (ambang_menipis >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (product_id, color_id, ukuran)
);

create table public.templates (
  id             uuid primary key default gen_random_uuid(),
  nama           text not null,
  kategori       text,
  file_gambar    text,               -- URL/path di bucket 'templates'
  -- elemen_default: susunan layer awal [{tipe, sisi, placement_preset, teks, ...}]
  elemen_default jsonb not null default '[]'::jsonb,
  urutan         int not null default 0,
  aktif          boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Desain buyer/admin + layer per sisi
-- ----------------------------------------------------------------------------
create table public.designs (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid references public.profiles (id) on delete set null, -- null = draft tamu / walk-in
  product_id        uuid references public.products (id) on delete set null,
  garment_type      text check (garment_type in
                      ('kaos_pendek', 'kaos_panjang', 'sweater', 'hoodie', 'kaos_syari')),
  color_id          uuid references public.product_colors (id) on delete set null,
  color_hex         text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  is_custom_color   boolean not null default false,
  zone_colors       jsonb not null default '{}'::jsonb,  -- {badan, lengan, kerah, manset, panel_samping, hem} -> hex
  collar_model      text,
  pattern_id        text,
  pattern_color_hex text check (pattern_color_hex is null or pattern_color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  snapshot_url      text,
  status            text not null default 'draft' check (status in ('draft', 'tersimpan', 'terpesan')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Satu baris per layer desain. Koordinat x/y dalam ruang area cetak
-- (0..1 relatif terhadap area cetak sisi terkait), bukan piksel layar.
create table public.design_layers (
  id               uuid primary key default gen_random_uuid(),
  design_id        uuid not null references public.designs (id) on delete cascade,
  tipe             text not null check (tipe in ('gambar', 'teks', 'template', 'pola')),
  sisi             text not null check (sisi in ('depan', 'belakang')),
  placement_preset text not null default 'bebas' check (placement_preset in
                     ('dada_kiri', 'dada_kanan', 'tengah_depan', 'bawah_kiri',
                      'bawah_kanan', 'belakang_tengah', 'belakang_atas', 'bebas')),
  sumber           text,             -- URL/path gambar upload atau id template
  teks             text,
  font             text,
  warna_teks       text check (warna_teks is null or warna_teks ~ '^#[0-9A-Fa-f]{6}$'),
  x                numeric(8, 5) not null default 0.5,
  y                numeric(8, 5) not null default 0.5,
  skala            numeric(8, 5) not null default 1 check (skala > 0),
  rotasi           numeric(8, 3) not null default 0,   -- derajat
  z_index          int not null default 0,
  visible          boolean not null default true,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Keranjang (sederhana: 1 cart aktif per user)
-- ----------------------------------------------------------------------------
create table public.carts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create table public.cart_items (
  id               uuid primary key default gen_random_uuid(),
  cart_id          uuid not null references public.carts (id) on delete cascade,
  design_id        uuid references public.designs (id) on delete set null,
  product_id       uuid references public.products (id) on delete set null,
  garment_type     text check (garment_type in
                     ('kaos_pendek', 'kaos_panjang', 'sweater', 'hoodie', 'kaos_syari')),
  color_hex        text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  is_custom_color  boolean not null default false,
  qty_per_ukuran   jsonb not null default '{}'::jsonb,  -- {S:2, M:7, L:6, XL:2, XXL:1}
  harga_satuan     numeric(14, 2) not null default 0 check (harga_satuan >= 0),
  snapshot_url     text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Pesanan & item (snapshot harga saat transaksi)
-- source: 'online' (buyer checkout sendiri) | 'admin_toko' (Studio Admin,
-- label UI "Pesan lewat Admin (Toko)"). created_by_admin wajib untuk
-- admin_toko, kosong untuk online — ditegakkan check + policy RLS.
-- ----------------------------------------------------------------------------
create sequence if not exists public.order_number_seq;

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  nomor_pesanan    text unique,      -- diisi trigger: PSN/YYYYMMDD/#####
  user_id          uuid references public.profiles (id) on delete set null, -- null = walk-in tanpa akun
  source           text not null default 'online' check (source in ('online', 'admin_toko')),
  created_by_admin uuid references public.profiles (id) on delete set null,
  status           text not null default 'menunggu_pembayaran' check (status in
                     ('menunggu_pembayaran', 'dibayar', 'diproduksi', 'dikirim',
                      'selesai', 'dibatalkan')),
  -- kontak: {nama, no_wa, email}
  kontak           jsonb not null default '{}'::jsonb,
  nama_pelanggan   text,             -- denormalisasi untuk pencarian panel admin
  no_wa_pelanggan  text,             -- ternormalisasi (62xxxxxxxxxx) untuk CustomerView
  alamat           jsonb,            -- {jalan, kota, provinsi, kode_pos, catatan}
  subtotal         numeric(14, 2) not null default 0 check (subtotal >= 0),
  diskon_jumlah    numeric(14, 2) not null default 0 check (diskon_jumlah >= 0),
  diskon_voucher   numeric(14, 2) not null default 0 check (diskon_voucher >= 0),
  voucher_kode     text,
  ongkir           numeric(14, 2) not null default 0 check (ongkir >= 0),
  total            numeric(14, 2) not null default 0 check (total >= 0),
  catatan          text,
  riwayat_status   jsonb not null default '[]'::jsonb,  -- [{status, pada, oleh}]
  idempotency_key  text unique,      -- cegah checkout dobel saat klik ganda/koneksi putus
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (
    (source = 'admin_toko' and created_by_admin is not null)
    or (source = 'online' and created_by_admin is null)
  )
);

create or replace function public.fill_order_number()
returns trigger
language plpgsql
as $$
begin
  if new.nomor_pesanan is null or new.nomor_pesanan = '' then
    new.nomor_pesanan := 'PSN/' || to_char(now(), 'YYYYMMDD') || '/'
      || lpad(nextval('public.order_number_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;

create trigger trg_orders_fill_number
  before insert on public.orders
  for each row execute function public.fill_order_number();

-- Satu baris per ukuran: matriks jumlah buyer dipecah saat checkout.
create table public.order_items (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references public.orders (id) on delete cascade,
  design_id             uuid references public.designs (id) on delete set null,
  product_id            uuid references public.products (id) on delete set null,
  nama_produk_snapshot  text not null,
  garment_type          text check (garment_type in
                          ('kaos_pendek', 'kaos_panjang', 'sweater', 'hoodie', 'kaos_syari')),
  nama_warna_snapshot   text,
  color_hex             text check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  is_custom_color       boolean not null default false,
  ukuran                text not null check (ukuran in ('S', 'M', 'L', 'XL', 'XXL')),
  jumlah                int not null check (jumlah > 0),
  harga_satuan          numeric(14, 2) not null check (harga_satuan >= 0),
  sisi_cetak            text not null default 'depan' check (sisi_cetak in ('depan', 'belakang', 'depan_belakang')),
  snapshot_url          text,
  file_cetak_depan_url  text,
  file_cetak_belakang_url text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Faktur: penomoran atomik INV/YYYYMM/#### + pembayaran
-- ----------------------------------------------------------------------------
create table public.invoice_counter (
  periode        text primary key,   -- YYYYMM
  nomor_terakhir int not null default 0 check (nomor_terakhir >= 0)
);

comment on table public.invoice_counter is 'Counter penomoran faktur per periode; hanya diakses fungsi next_invoice_number() (security definer) dan admin.';

-- Atomik: upsert + increment dalam satu statement, aman dari checkout bersamaan.
create or replace function public.next_invoice_number()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_periode text := to_char(now(), 'YYYYMM');
  v_nomor   int;
begin
  insert into public.invoice_counter (periode, nomor_terakhir)
  values (v_periode, 1)
  on conflict (periode) do update
    set nomor_terakhir = public.invoice_counter.nomor_terakhir + 1
  returning nomor_terakhir into v_nomor;

  return 'INV/' || v_periode || '/' || lpad(v_nomor::text, 4, '0');
end;
$$;

create table public.invoices (
  id              uuid primary key default gen_random_uuid(),
  nomor_faktur    text unique,       -- diisi trigger bila kosong; tidak dipakai ulang
  order_id        uuid not null unique references public.orders (id) on delete restrict,
  user_id         uuid references public.profiles (id) on delete set null, -- null = walk-in
  source          text not null default 'online' check (source in ('online', 'admin_toko')),
  -- snapshot: salinan utuh saat terbit {toko, pelanggan, item[], rincian,
  --           info_pembayaran, catatan} — tidak berubah oleh edit katalog.
  snapshot        jsonb not null default '{}'::jsonb,
  subtotal        numeric(14, 2) not null default 0 check (subtotal >= 0),
  diskon          numeric(14, 2) not null default 0 check (diskon >= 0),
  ongkir          numeric(14, 2) not null default 0 check (ongkir >= 0),
  pajak           numeric(14, 2) not null default 0 check (pajak >= 0),
  total           numeric(14, 2) not null default 0 check (total >= 0),
  status_bayar    text not null default 'belum' check (status_bayar in
                    ('belum', 'sebagian', 'lunas', 'batal')),
  alasan_batal    text,
  diterbitkan_pada timestamptz not null default now(),
  jatuh_tempo     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create or replace function public.fill_invoice_number()
returns trigger
language plpgsql
as $$
begin
  if new.nomor_faktur is null or new.nomor_faktur = '' then
    new.nomor_faktur := public.next_invoice_number();
  end if;
  return new;
end;
$$;

create trigger trg_invoices_fill_number
  before insert on public.invoices
  for each row execute function public.fill_invoice_number();

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  jumlah      numeric(14, 2) not null check (jumlah > 0),
  metode      text,                  -- transfer, e-wallet, tunai, qris, ...
  tanggal     timestamptz not null default now(),
  catatan     text,
  dicatat_oleh uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Voucher & audit log
-- ----------------------------------------------------------------------------
create table public.vouchers (
  id             uuid primary key default gen_random_uuid(),
  kode           text not null unique,
  jenis          text not null check (jenis in ('persen', 'nominal')),
  nilai          numeric(14, 2) not null check (nilai > 0),
  min_belanja    numeric(14, 2) not null default 0 check (min_belanja >= 0),
  berlaku_mulai  timestamptz,
  berlaku_sampai timestamptz,
  kuota          int check (kuota is null or kuota >= 0),
  terpakai       int not null default 0 check (terpakai >= 0),
  aktif          boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.audit_logs (
  id         uuid primary key default gen_random_uuid(),
  aktor_id   uuid references public.profiles (id) on delete set null,
  aksi       text not null,          -- mis. 'order.status_change', 'product.update'
  entitas    text not null,          -- mis. 'orders', 'products', 'invoices'
  entitas_id text,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- View pelanggan (agregasi pesanan online + walk-in per nomor WA)
-- security_invoker: RLS tabel orders tetap berlaku untuk pemanggil.
-- ----------------------------------------------------------------------------
create or replace view public.customers_view
with (security_invoker = true) as
select
  no_wa_pelanggan as customer_key,
  (array_agg(user_id order by created_at desc) filter (where user_id is not null))[1] as user_id,
  (array_agg(nama_pelanggan order by created_at desc))[1] as nama,
  no_wa_pelanggan as no_wa,
  (array_agg(alamat order by created_at desc) filter (where alamat is not null))[1] as alamat_terakhir,
  count(*)::int as jumlah_pesanan,
  coalesce(sum(total), 0) as total_belanja,
  max(created_at) as pesanan_terakhir_pada,
  (array_agg(source order by created_at desc))[1] as source_terakhir
from public.orders
where no_wa_pelanggan is not null and no_wa_pelanggan <> ''
group by no_wa_pelanggan;

-- ----------------------------------------------------------------------------
-- Trigger updated_at untuk semua tabel yang punya kolomnya
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'store_settings', 'products', 'product_colors', 'inventory',
    'templates', 'designs', 'design_layers', 'carts', 'cart_items',
    'orders', 'order_items', 'invoices', 'payments', 'vouchers'
  ] loop
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- Indeks
-- ----------------------------------------------------------------------------
create index idx_products_garment_aktif on public.products (garment_type, aktif, urutan);
create index idx_inventory_product on public.inventory (product_id, color_id);
create index idx_designs_user on public.designs (user_id, updated_at desc);
create index idx_design_layers_design on public.design_layers (design_id, sisi, z_index);
create index idx_cart_items_cart on public.cart_items (cart_id);
create index idx_orders_user on public.orders (user_id, created_at desc);
create index idx_orders_status_source on public.orders (status, source, created_at desc);
create index idx_orders_no_wa on public.orders (no_wa_pelanggan);
create index idx_orders_created_by_admin on public.orders (created_by_admin);
create index idx_order_items_order on public.order_items (order_id);
create index idx_invoices_user on public.invoices (user_id, diterbitkan_pada desc);
create index idx_invoices_status on public.invoices (status_bayar, diterbitkan_pada desc);
create index idx_payments_invoice on public.payments (invoice_id);
create index idx_audit_logs_entitas on public.audit_logs (entitas, entitas_id, created_at desc);

-- ============================================================================
-- Row Level Security
-- Publik (anon): hanya baca katalog aktif + pengaturan toko.
-- Buyer: hanya desain/keranjang/pesanan/faktur miliknya; checkout online saja.
-- Admin (profiles.role = 'admin'): akses penuh, termasuk pesanan walk-in
-- source='admin_toko' lewat Studio Admin.
-- ============================================================================

alter table public.profiles        enable row level security;
alter table public.store_settings  enable row level security;
alter table public.products        enable row level security;
alter table public.product_colors  enable row level security;
alter table public.inventory       enable row level security;
alter table public.templates       enable row level security;
alter table public.designs         enable row level security;
alter table public.design_layers   enable row level security;
alter table public.carts           enable row level security;
alter table public.cart_items      enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.invoice_counter enable row level security;
alter table public.invoices        enable row level security;
alter table public.payments        enable row level security;
alter table public.vouchers        enable row level security;
alter table public.audit_logs      enable row level security;

-- profiles -------------------------------------------------------------------
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_insert_own" on public.profiles
  for insert with check (id = auth.uid() and role = 'buyer');
-- Buyer boleh edit profilnya tapi tidak boleh menaikkan role sendiri.
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid() and role = 'buyer');
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- store_settings: publik baca, admin tulis ------------------------------------
create policy "store_settings_public_read" on public.store_settings
  for select using (true);
create policy "store_settings_admin_write" on public.store_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- katalog: publik baca yang aktif, admin penuh --------------------------------
create policy "products_public_read_aktif" on public.products
  for select using (aktif or public.is_admin());
create policy "products_admin_write" on public.products
  for all using (public.is_admin()) with check (public.is_admin());

create policy "product_colors_public_read_aktif" on public.product_colors
  for select using (aktif or public.is_admin());
create policy "product_colors_admin_write" on public.product_colors
  for all using (public.is_admin()) with check (public.is_admin());

-- stok boleh terlihat publik (indikator tersedia/menipis di katalog)
create policy "inventory_public_read" on public.inventory
  for select using (true);
create policy "inventory_admin_write" on public.inventory
  for all using (public.is_admin()) with check (public.is_admin());

create policy "templates_public_read_aktif" on public.templates
  for select using (aktif or public.is_admin());
create policy "templates_admin_write" on public.templates
  for all using (public.is_admin()) with check (public.is_admin());

-- designs & layers: pemilik atau admin ---------------------------------------
create policy "designs_owner_or_admin" on public.designs
  for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

create policy "design_layers_owner_or_admin" on public.design_layers
  for all
  using (exists (
    select 1 from public.designs d
    where d.id = design_id and (d.user_id = auth.uid() or public.is_admin())
  ))
  with check (exists (
    select 1 from public.designs d
    where d.id = design_id and (d.user_id = auth.uid() or public.is_admin())
  ));

-- keranjang: pemilik atau admin ----------------------------------------------
create policy "carts_owner_or_admin" on public.carts
  for all
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

create policy "cart_items_owner_or_admin" on public.cart_items
  for all
  using (exists (
    select 1 from public.carts c
    where c.id = cart_id and (c.user_id = auth.uid() or public.is_admin())
  ))
  with check (exists (
    select 1 from public.carts c
    where c.id = cart_id and (c.user_id = auth.uid() or public.is_admin())
  ));

-- orders ----------------------------------------------------------------------
-- Buyer: lihat pesanan sendiri; buat pesanan online atas nama sendiri saja
-- (source admin_toko ditolak untuk buyer). Ubah status/hapus: admin.
-- Admin: penuh, termasuk insert walk-in dengan created_by_admin = dirinya.
create policy "orders_select_own_or_admin" on public.orders
  for select using (user_id = auth.uid() or public.is_admin());
create policy "orders_insert_buyer_online" on public.orders
  for insert with check (
    auth.uid() is not null
    and user_id = auth.uid()
    and source = 'online'
    and created_by_admin is null
  );
create policy "orders_insert_admin_walkin" on public.orders
  for insert with check (
    public.is_admin()
    and (source = 'online' or created_by_admin = auth.uid())
  );
create policy "orders_update_admin" on public.orders
  for update using (public.is_admin()) with check (public.is_admin());
create policy "orders_delete_admin" on public.orders
  for delete using (public.is_admin());

-- order_items: ikut kepemilikan pesanan induk --------------------------------
create policy "order_items_select_own_or_admin" on public.order_items
  for select using (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())
  ));
create policy "order_items_insert_own_or_admin" on public.order_items
  for insert with check (exists (
    select 1 from public.orders o
    where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())
  ));
create policy "order_items_update_admin" on public.order_items
  for update using (public.is_admin()) with check (public.is_admin());
create policy "order_items_delete_admin" on public.order_items
  for delete using (public.is_admin());

-- invoices: buyer lihat & terbitkan untuk pesanannya sendiri saat checkout;
-- ubah status bayar/batal hanya admin. Walk-in diterbitkan admin.
create policy "invoices_select_own_or_admin" on public.invoices
  for select using (user_id = auth.uid() or public.is_admin());
create policy "invoices_insert_own_or_admin" on public.invoices
  for insert with check (
    public.is_admin()
    or (
      user_id = auth.uid()
      and source = 'online'
      and exists (
        select 1 from public.orders o
        where o.id = order_id and o.user_id = auth.uid()
      )
    )
  );
create policy "invoices_update_admin" on public.invoices
  for update using (public.is_admin()) with check (public.is_admin());
create policy "invoices_delete_admin" on public.invoices
  for delete using (public.is_admin());

-- invoice_counter: tidak ada akses client biasa; fungsi security definer
-- yang menaikkan counter. Admin boleh membaca untuk audit.
create policy "invoice_counter_admin_read" on public.invoice_counter
  for select using (public.is_admin());

-- payments: buyer lihat pembayaran fakturnya; catat/ubah hanya admin --------
create policy "payments_select_own_or_admin" on public.payments
  for select using (exists (
    select 1 from public.invoices i
    where i.id = invoice_id and (i.user_id = auth.uid() or public.is_admin())
  ));
create policy "payments_admin_write" on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

-- vouchers: user login boleh membaca voucher aktif (validasi kode saat
-- checkout); anon tidak, agar daftar kode promo tidak bocor. Admin penuh.
create policy "vouchers_read_aktif_authenticated" on public.vouchers
  for select using ((aktif and auth.uid() is not null) or public.is_admin());
create policy "vouchers_admin_write" on public.vouchers
  for all using (public.is_admin()) with check (public.is_admin());

-- audit_logs: admin saja -------------------------------------------------------
create policy "audit_logs_admin_all" on public.audit_logs
  for all using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- Storage buckets + policy
-- Publik : assets-3d (model .glb), templates, store-assets (logo)
-- Privat : design-uploads & snapshots (folder pertama = auth.uid() pemilik),
--          print-files (admin saja, akses via signed URL)
-- ============================================================================
insert into storage.buckets (id, name, public)
values
  ('assets-3d',      'assets-3d',      true),
  ('templates',      'templates',      true),
  ('store-assets',   'store-assets',   true),
  ('design-uploads', 'design-uploads', false),
  ('print-files',    'print-files',    false),
  ('snapshots',      'snapshots',      false)
on conflict (id) do nothing;

-- Bucket publik: siapa pun baca, admin tulis
create policy "storage_public_read" on storage.objects
  for select using (bucket_id in ('assets-3d', 'templates', 'store-assets'));
create policy "storage_public_admin_write" on storage.objects
  for all
  using (bucket_id in ('assets-3d', 'templates', 'store-assets') and public.is_admin())
  with check (bucket_id in ('assets-3d', 'templates', 'store-assets') and public.is_admin());

-- Upload desain & snapshot: pemilik (folder <uid>/...) atau admin
create policy "storage_private_owner_or_admin" on storage.objects
  for all
  using (
    bucket_id in ('design-uploads', 'snapshots')
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  )
  with check (
    bucket_id in ('design-uploads', 'snapshots')
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- File siap cetak: admin saja
create policy "storage_print_files_admin" on storage.objects
  for all
  using (bucket_id = 'print-files' and public.is_admin())
  with check (bucket_id = 'print-files' and public.is_admin());

-- ============================================================================
-- Realtime: pesanan & faktur baru/perubahan status ke panel admin & buyer.
-- (RLS tetap berlaku untuk subscriber.)
-- ============================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.orders;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.invoices;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
