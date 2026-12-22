-- ============================================================================
-- KaosCustom.id — Katalog dua jenis produk ala Shopee
-- Jalankan di Supabase SQL Editor SETELAH migrasi awal. Idempoten:
-- aman dijalankan ulang. Produk lama otomatis jadi jenis 'custom'.
-- ============================================================================

alter table public.products
  add column if not exists jenis text not null default 'custom',
  add column if not exists kategori text,
  add column if not exists merek text,
  add column if not exists foto jsonb not null default '[]'::jsonb,
  add column if not exists spesifikasi jsonb not null default '{}'::jsonb,
  add column if not exists berat_gram int,
  add column if not exists preorder_hari int not null default 0,
  add column if not exists dikirim_dari text,
  add column if not exists status text not null default 'aktif',
  add column if not exists harga_coret numeric(14, 2),
  add column if not exists sumbu_variasi jsonb not null default '[]'::jsonb,
  add column if not exists variasi jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'products_jenis_check') then
    alter table public.products add constraint products_jenis_check
      check (jenis in ('custom', 'jadi'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'products_status_check') then
    alter table public.products add constraint products_status_check
      check (status in ('draft', 'aktif', 'arsip'));
  end if;
end $$;

-- Samakan status dengan flag aktif lama.
update public.products
set status = case when aktif then 'aktif' else 'arsip' end
where status = 'aktif' and aktif = false;

-- Ukuran diperluas: XS, 3XL, 4XL, 5XL, Anak (selain S-XXL).
do $$
declare c record;
begin
  for c in
    select conname, conrelid::regclass::text as tbl
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.order_items'::regclass, 'public.inventory'::regclass)
      and pg_get_constraintdef(oid) like '%ukuran%'
      and pg_get_constraintdef(oid) like '%XXL%'
      and pg_get_constraintdef(oid) not like '%5XL%'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'order_items_ukuran_check_v2') then
    alter table public.order_items add constraint order_items_ukuran_check_v2
      check (ukuran in ('XS','S','M','L','XL','XXL','3XL','4XL','5XL','Anak'));
  end if;
  if to_regclass('public.inventory') is not null
     and not exists (select 1 from pg_constraint where conname = 'inventory_ukuran_check_v2') then
    alter table public.inventory add constraint inventory_ukuran_check_v2
      check (ukuran in ('XS','S','M','L','XL','XXL','3XL','4XL','5XL','Anak'));
  end if;
end $$;

-- Bucket foto produk: publik untuk baca, user login untuk unggah/ubah/hapus.
-- Bucket ini sekarang hanya CADANGAN foto produk; utama di Cloudflare R2
-- (docs/R2_SETUP.md). Migrasi ini tetap perlu di-Run untuk kolom katalog.
insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', true)
on conflict (id) do update set public = true;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'product_photos_read') then
    create policy product_photos_read on storage.objects
      for select using (bucket_id = 'product-photos');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'product_photos_write') then
    create policy product_photos_write on storage.objects
      for insert to authenticated with check (bucket_id = 'product-photos');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'product_photos_update') then
    create policy product_photos_update on storage.objects
      for update to authenticated using (bucket_id = 'product-photos');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'product_photos_delete') then
    create policy product_photos_delete on storage.objects
      for delete to authenticated using (bucket_id = 'product-photos');
  end if;
end $$;

-- Contoh 1 produk jadi (desain tetap). Foto diisi admin lewat panel;
-- sebelum itu frontend menampilkan contoh yang sama dari seed lokal.
insert into public.products
  (id, nama, slug, deskripsi, bahan, garment_type, harga_dasar, urutan, aktif,
   jenis, kategori, merek, berat_gram, preorder_hari, dikirim_dari, status,
   harga_coret, spesifikasi, sumbu_variasi, variasi)
values (
  '11111111-1111-4111-8111-111111111106',
  'Kaos Oleh-Oleh Nusantara Putih Cotton 30s Souvenir Premium',
  'kaos-oleh-oleh-nusantara',
  'Barang selalu ready, bisa untuk cowok dan cewek. Tersedia size dari anak sampai 5XL, banyak pilihan desain.',
  'Katun combed 30s', 'kaos_pendek', 49000, 6, true,
  'jadi', 'Oleh-oleh', 'KaosCustom.id', 200, 0, 'Kab. Bandung Barat', 'aktif',
  99000,
  '{"Motif":"Oleh-oleh daerah","Asal Produk":"Indonesia","Panjang Lengan":"Lengan Pendek","Garis Leher":"Kerah Bulat","Ukuran Jumbo":"Ya","Musim":"Musim Panas"}'::jsonb,
  '[{"name":"Variasi Desain","options":[{"name":"Desain 1"},{"name":"Desain 2"},{"name":"Desain 3"},{"name":"Desain 4"}]},
    {"name":"Ukuran","options":[{"name":"S"},{"name":"M"},{"name":"L"},{"name":"XL"},{"name":"XXL"},{"name":"3XL"},{"name":"4XL"},{"name":"5XL"},{"name":"Anak"}]}]'::jsonb,
  (select jsonb_agg(jsonb_build_object(
      'id', 'v-oleh-' || d || '-' || s,
      'combo', jsonb_build_array('Desain ' || d, s),
      'price', case s when 'Anak' then 49000 when 'S' then 59000 when 'M' then 59000
                      when 'L' then 65000 when 'XL' then 69000 when 'XXL' then 75000
                      when '3XL' then 79000 when '4XL' then 82000 else 85000 end,
      'stock', null,
      'sku', 'OLEH-D' || d || '-' || s))
   from generate_series(1, 4) as d
   cross join unnest(array['S','M','L','XL','XXL','3XL','4XL','5XL','Anak']) as s)
)
on conflict (id) do update set
  nama = excluded.nama, jenis = excluded.jenis, kategori = excluded.kategori,
  status = excluded.status, harga_coret = excluded.harga_coret,
  sumbu_variasi = excluded.sumbu_variasi, variasi = excluded.variasi,
  aktif = excluded.aktif, updated_at = now();

-- Cek hasil:
select jenis, status, count(*) as jumlah from public.products group by jenis, status;
