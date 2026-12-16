-- ============================================================================
-- KaosCustom.id: Migrasi 202612160002: sinkronisasi data aplikasi
--
-- Tambahan untuk aplikasi yang berjalan sebagai static export (tanpa server):
--
-- 1. Kolom payload di cart_items & order_items
--    Aplikasi menyimpan item keranjang/pesanan lengkap (ukuran, warna, layer
--    desain) sebagai satu snapshot JSON. Snapshot ini yang dipakai untuk
--    memulihkan keranjang dan mencetak faktur, sehingga tampilan lama tidak
--    berubah walau katalog diedit.
--
-- 2. Fungsi place_order()
--    Satu transaksi: pesanan + item + faktur. Dipakai buyer (termasuk tamu
--    yang belum punya akun) dan admin untuk pesanan walk-in. RLS tabel tidak
--    bisa dipakai tamu karena pesanan tamu tidak boleh bisa dibaca publik,
--    jadi penulisan dibungkus fungsi SECURITY DEFINER.
--
-- 3. Fungsi voucher_lookup()
--    Validasi kode voucher tanpa membocorkan daftar seluruh voucher ke anon.
--
-- Jalankan SETELAH 202612160001_init.sql. Aman dijalankan ulang.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Snapshot payload
-- ----------------------------------------------------------------------------
alter table public.cart_items  add column if not exists payload jsonb;
alter table public.order_items add column if not exists payload jsonb;

comment on column public.cart_items.payload is
  'Snapshot item keranjang dari aplikasi: {id, productName, colorName, colorHex, sizeMatrix, qty, unitPrice, total, layers[]}.';
comment on column public.order_items.payload is
  'Snapshot item saat checkout (sama seperti cart_items.payload) untuk memulihkan tampilan faktur.';

-- ----------------------------------------------------------------------------
-- 2. place_order: buat pesanan + item + faktur dalam satu transaksi
--
-- Parameter:
--   p_kontak    {nama, no_wa, email?}
--   p_alamat    alamat pengiriman (teks bebas)
--   p_source    'online' (buyer) | 'admin_toko' (Studio Admin, wajib admin)
--   p_items     [{nama_produk, garment_type, nama_warna, color_hex,
--                 harga_satuan, sisi_cetak, qty_per_ukuran:{S..XXL}, payload}]
--   p_subtotal  subtotal setelah diskon tier (dihitung aplikasi)
--   p_diskon    total diskon tier yang sudah melekat di p_subtotal (informasi)
--   p_ongkir    ongkir
--   p_voucher   kode voucher (opsional): potongannya dihitung di sini
--   p_catatan   catatan pesanan (opsional)
--   p_lunas     true bila dibayar di tempat (walk-in)
--
-- Nilai yang dikembalikan: {order_id, nomor_pesanan, nomor_faktur, total,
-- diskon_voucher, status, status_bayar}.
-- ----------------------------------------------------------------------------
create or replace function public.place_order(
  p_kontak   jsonb,
  p_alamat   text,
  p_source   text,
  p_items    jsonb,
  p_subtotal numeric,
  p_diskon   numeric,
  p_ongkir   numeric,
  p_voucher  text default null,
  p_catatan  text default null,
  p_lunas    boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid             uuid := auth.uid();
  v_source          text := coalesce(p_source, 'online');
  v_wa              text;
  v_voucher         public.vouchers;
  v_diskon_voucher  numeric := 0;
  v_subtotal        numeric := greatest(coalesce(p_subtotal, 0), 0);
  v_ongkir          numeric := greatest(coalesce(p_ongkir, 0), 0);
  v_total           numeric;
  v_status          text;
  v_bayar           text;
  v_order           public.orders;
  v_invoice         public.invoices;
  item              jsonb;
begin
  -- Hanya admin yang boleh mencatat pesanan walk-in.
  if v_source = 'admin_toko' then
    if v_uid is null or not public.is_admin() then
      raise exception 'Pesanan lewat Admin (Toko) hanya bisa dibuat oleh admin.'
        using errcode = '42501';
    end if;
  elsif v_source <> 'online' then
    raise exception 'Sumber pesanan tidak dikenal: %', v_source using errcode = '22023';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Pesanan tidak punya item.' using errcode = '22023';
  end if;

  v_wa := regexp_replace(coalesce(p_kontak ->> 'no_wa', ''), '[^0-9]', '', 'g');
  if v_wa like '0%' then
    v_wa := '62' || substr(v_wa, 2);
  end if;

  -- Voucher: validasi & hitung di server supaya potongan tidak bisa diakali.
  if nullif(btrim(coalesce(p_voucher, '')), '') is not null then
    select * into v_voucher
    from public.vouchers v
    where upper(v.kode) = upper(btrim(p_voucher))
      and v.aktif
      and (v.berlaku_mulai is null or v.berlaku_mulai <= now())
      and (v.berlaku_sampai is null or v.berlaku_sampai >= now())
      and (v.kuota is null or v.terpakai < v.kuota)
      and v_subtotal >= v.min_belanja
    limit 1;

    if v_voucher.id is not null then
      if v_voucher.jenis = 'persen' then
        v_diskon_voucher := round(v_subtotal * v_voucher.nilai / 100);
      else
        v_diskon_voucher := least(v_voucher.nilai, v_subtotal);
      end if;
      update public.vouchers set terpakai = terpakai + 1 where id = v_voucher.id;
    end if;
  end if;

  v_total  := greatest(v_subtotal - v_diskon_voucher, 0) + v_ongkir;
  v_status := case when coalesce(p_lunas, false) then 'dibayar' else 'menunggu_pembayaran' end;
  v_bayar  := case when coalesce(p_lunas, false) then 'lunas' else 'belum' end;

  insert into public.orders (
    user_id, source, created_by_admin, status, kontak, nama_pelanggan,
    no_wa_pelanggan, alamat, subtotal, diskon_jumlah, diskon_voucher,
    voucher_kode, ongkir, total, catatan, riwayat_status
  ) values (
    v_uid,
    v_source,
    case when v_source = 'admin_toko' then v_uid else null end,
    v_status,
    coalesce(p_kontak, '{}'::jsonb),
    nullif(btrim(coalesce(p_kontak ->> 'nama', '')), ''),
    v_wa,
    jsonb_build_object('jalan', coalesce(p_alamat, '')),
    v_subtotal,
    greatest(coalesce(p_diskon, 0), 0),
    v_diskon_voucher,
    case when v_diskon_voucher > 0 then upper(btrim(p_voucher)) else null end,
    v_ongkir,
    v_total,
    nullif(btrim(coalesce(p_catatan, '')), ''),
    jsonb_build_array(jsonb_build_object('status', v_status, 'pada', now(), 'oleh', v_uid))
  )
  returning * into v_order;

  for item in select * from jsonb_array_elements(p_items) loop
    insert into public.order_items (
      order_id, product_id, nama_produk_snapshot, garment_type, nama_warna_snapshot,
      color_hex, ukuran, jumlah, harga_satuan, sisi_cetak, payload
    )
    select
      v_order.id,
      case when item ->> 'product_id' ~*
                  '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           then (item ->> 'product_id')::uuid else null end,
      coalesce(nullif(item ->> 'nama_produk', ''), 'Item'),
      nullif(item ->> 'garment_type', ''),
      nullif(item ->> 'nama_warna', ''),
      nullif(item ->> 'color_hex', ''),
      s.key,
      s.value::int,
      greatest(coalesce((item ->> 'harga_satuan')::numeric, 0), 0),
      coalesce(nullif(item ->> 'sisi_cetak', ''), 'depan'),
      case when jsonb_typeof(item -> 'payload') = 'object' then item -> 'payload' else null end
    from jsonb_each_text(coalesce(item -> 'qty_per_ukuran', '{}'::jsonb)) as s (key, value)
    where s.key in ('S', 'M', 'L', 'XL', 'XXL')
      and s.value ~ '^[0-9]+$'
      and s.value::int > 0;
  end loop;

  insert into public.invoices (
    order_id, user_id, source, snapshot, subtotal, diskon, ongkir, total, status_bayar
  ) values (
    v_order.id,
    v_uid,
    v_source,
    jsonb_build_object(
      'nomor_pesanan', v_order.nomor_pesanan,
      'kontak', coalesce(p_kontak, '{}'::jsonb),
      'alamat', coalesce(p_alamat, ''),
      'items', p_items
    ),
    v_subtotal,
    v_diskon_voucher,
    v_ongkir,
    v_total,
    v_bayar
  )
  returning * into v_invoice;

  return jsonb_build_object(
    'order_id', v_order.id,
    'nomor_pesanan', v_order.nomor_pesanan,
    'nomor_faktur', v_invoice.nomor_faktur,
    'subtotal', v_subtotal,
    'diskon_voucher', v_diskon_voucher,
    'ongkir', v_ongkir,
    'total', v_total,
    'status', v_status,
    'status_bayar', v_bayar
  );
end;
$$;

revoke all on function public.place_order(jsonb, text, text, jsonb, numeric, numeric, numeric, text, text, boolean) from public;
grant execute on function public.place_order(jsonb, text, text, jsonb, numeric, numeric, numeric, text, text, boolean)
  to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. voucher_lookup: validasi kode voucher untuk checkout
-- Mengembalikan null bila kode tidak aktif, kedaluwarsa, atau kuotanya habis.
-- Daftar semua voucher tetap hanya bisa dibaca admin.
-- ----------------------------------------------------------------------------
create or replace function public.voucher_lookup(p_kode text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select (
    select jsonb_build_object(
      'kode', v.kode,
      'jenis', v.jenis,
      'nilai', v.nilai,
      'min_belanja', v.min_belanja
    )
    from public.vouchers v
    where upper(v.kode) = upper(btrim(p_kode))
      and v.aktif
      and (v.berlaku_mulai is null or v.berlaku_mulai <= now())
      and (v.berlaku_sampai is null or v.berlaku_sampai >= now())
      and (v.kuota is null or v.terpakai < v.kuota)
    limit 1
  );
$$;

revoke all on function public.voucher_lookup(text) from public;
grant execute on function public.voucher_lookup(text) to anon, authenticated;
