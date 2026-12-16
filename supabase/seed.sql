-- ============================================================================
-- KaosCustom.id — Seed data awal
-- Jalankan SETELAH migrations/202612160001_init.sql.
-- Idempoten: aman dijalankan ulang (on conflict do update / do nothing).
-- UUID tetap dipakai agar seed bisa diulang dan dirujuk frontend saat dev.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Pengaturan toko + pricing + tier diskon jumlah
-- ----------------------------------------------------------------------------
insert into public.store_settings (
  id, nama_toko, alamat, no_wa, email, jam_operasional,
  info_pembayaran, estimasi_produksi, aturan_retur, catatan_warna_custom,
  format_nomor_faktur, teks_wa_faktur, pricing, discount_tiers
) values (
  1,
  'KaosCustom.id',
  'Jl. Contoh No. 1, Indonesia',
  '6281200000000',
  'halo@kaoscustom.id',
  'Senin–Sabtu 08.00–20.00 WIB',
  '[{"bank":"BCA","nomor":"1234567890","atas_nama":"KaosCustom.id"},
    {"bank":"DANA","nomor":"081200000000","atas_nama":"KaosCustom.id"}]'::jsonb,
  '3–5 hari kerja sejak pembayaran terkonfirmasi (warna custom: sejak kain terkonfirmasi tersedia).',
  'Kaos custom tidak bisa diretur karena berubah pikiran; retur hanya untuk cacat produksi atau salah kirim.',
  'Warna custom (kode hex) dikonfirmasi ketersediaan kainnya oleh admin sebelum produksi; bisa ada tambahan biaya dan waktu.',
  'INV/{YYYYMM}/{####}',
  'Halo {nama}, terima kasih sudah pesan di KaosCustom.id. Berikut faktur pesananmu:',
  '{
    "print_front": 15000,
    "print_back": 15000,
    "xxl_surcharge": 10000,
    "custom_color_enabled": true,
    "custom_color_fee": 10000,
    "custom_color_extra_days": 3,
    "shipping_mode": "flat",
    "shipping_flat": 15000,
    "free_shipping_min": 500000
  }'::jsonb,
  '[
    {"min_qty": 12,  "percent": 5},
    {"min_qty": 24,  "percent": 10},
    {"min_qty": 50,  "percent": 15},
    {"min_qty": 100, "percent": 20}
  ]'::jsonb
)
on conflict (id) do update set
  nama_toko = excluded.nama_toko,
  pricing = excluded.pricing,
  discount_tiers = excluded.discount_tiers,
  updated_at = now();

-- ----------------------------------------------------------------------------
-- 5 produk awal (satu per jenis pakaian)
-- model_3d_asset menunjuk file GLB hasil scripts/download-models.mjs
-- ----------------------------------------------------------------------------
insert into public.products
  (id, nama, slug, deskripsi, bahan, garment_type, harga_dasar, model_3d_asset, zona_aktif, kerah_tersedia, urutan, aktif)
values
  ('11111111-1111-4111-8111-111111111101', 'Kaos Lengan Pendek Basic', 'kaos-lengan-pendek-basic',
   'Kaos custom lengan pendek untuk satuan maupun jumlah banyak.',
   'Cotton combed 30s', 'kaos_pendek', 65000, '/models/kaos-pendek.glb',
   '["badan","lengan","kerah"]'::jsonb, '["crew-neck","v-neck"]'::jsonb, 1, true),
  ('11111111-1111-4111-8111-111111111102', 'Kaos Lengan Panjang Basic', 'kaos-lengan-panjang-basic',
   'Kaos custom lengan panjang, cocok untuk seragam dan kegiatan luar ruang.',
   'Cotton combed 30s', 'kaos_panjang', 80000, '/models/kaos-panjang.glb',
   '["badan","lengan","kerah","manset"]'::jsonb, '["crew-neck","v-neck"]'::jsonb, 2, true),
  ('11111111-1111-4111-8111-111111111103', 'Sweater Crewneck Basic', 'sweater-crewneck-basic',
   'Sweater crew-neck ribbed dengan manset dan hem ribbed, tanpa hood dan tanpa kantong.',
   'Fleece / baby terry', 'sweater', 135000, '/models/sweater.glb',
   '["badan","lengan","kerah","manset"]'::jsonb, '["crew-neck"]'::jsonb, 3, true),
  ('11111111-1111-4111-8111-111111111104', 'Hoodie Basic', 'hoodie-basic',
   'Hoodie dengan hood, drawstring, manset ribbed, dan kantong kangaroo. Area cetak depan di atas kantong.',
   'Fleece', 'hoodie', 155000, '/models/hoodie.glb',
   '["badan","lengan","manset"]'::jsonb, '["hood"]'::jsonb, 4, true),
  ('11111111-1111-4111-8111-111111111105', 'Kaos Syar''i Longgar', 'kaos-syari-longgar',
   'Kaos syar''i longgar/loose, panjang sampai di atas lutut, lengan panjang, kerah tertutup rapi.',
   'Cotton combed 24s', 'kaos_syari', 125000, '/models/kaos-syari.glb',
   '["badan","lengan","kerah","manset"]'::jsonb, '["kerah-tertutup"]'::jsonb, 5, true)
on conflict (id) do update set
  nama = excluded.nama,
  harga_dasar = excluded.harga_dasar,
  model_3d_asset = excluded.model_3d_asset,
  aktif = excluded.aktif,
  updated_at = now();

-- ----------------------------------------------------------------------------
-- 12 warna preset
-- ----------------------------------------------------------------------------
insert into public.product_colors (id, nama, hex, urutan, aktif) values
  ('22222222-2222-4222-8222-222222222201', 'Putih',         '#FFFFFF', 1,  true),
  ('22222222-2222-4222-8222-222222222202', 'Hitam',         '#111111', 2,  true),
  ('22222222-2222-4222-8222-222222222203', 'Navy',          '#173F7A', 3,  true),
  ('22222222-2222-4222-8222-222222222204', 'Maroon',        '#6E1423', 4,  true),
  ('22222222-2222-4222-8222-222222222205', 'Abu Misty',     '#B8BCC4', 5,  true),
  ('22222222-2222-4222-8222-222222222206', 'Hijau Botol',   '#14532D', 6,  true),
  ('22222222-2222-4222-8222-222222222207', 'Kuning Mustard','#E3A008', 7,  true),
  ('22222222-2222-4222-8222-222222222208', 'Merah',         '#C81E1E', 8,  true),
  ('22222222-2222-4222-8222-222222222209', 'Biru Muda',     '#7FB3E0', 9,  true),
  ('22222222-2222-4222-8222-222222222210', 'Pink Pastel',   '#F4B8C1', 10, true),
  ('22222222-2222-4222-8222-222222222211', 'Cokelat',       '#7B4B2A', 11, true),
  ('22222222-2222-4222-8222-222222222212', 'Ungu',          '#6D28D9', 12, true)
on conflict (id) do update set
  nama = excluded.nama, hex = excluded.hex, urutan = excluded.urutan,
  aktif = excluded.aktif, updated_at = now();

-- ----------------------------------------------------------------------------
-- Stok awal: semua produk x semua warna x ukuran S-XXL
-- (50 pcs per kombinasi, XXL 25 pcs; ambang menipis 5)
-- ----------------------------------------------------------------------------
insert into public.inventory (product_id, color_id, ukuran, stok, ambang_menipis)
select p.id, c.id, u.ukuran,
       case when u.ukuran = 'XXL' then 25 else 50 end,
       5
from public.products p
cross join public.product_colors c
cross join (values ('S'), ('M'), ('L'), ('XL'), ('XXL')) as u (ukuran)
where p.id::text like '11111111-%'
  and c.id::text like '22222222-%'
on conflict (product_id, color_id, ukuran) do nothing;

-- ----------------------------------------------------------------------------
-- 6 template desain awal (elemen_default = layer awal + preset posisi).
-- file_gambar 'artwork:<id>' merujuk galeri artwork vektor di src/lib/template-art.ts
-- (14 tema: kelas-angkatan, petualang, kopi, event-festival, kantor-tim, musik,
-- lari-sehat, kuliner, wisata-pantai, komunitas, ulang-tahun, retro,
-- syari-geometris, anak-dino). Aplikasi saat ini membaca template dari
-- perangkat (localStorage), tabel ini untuk pemindahan berikutnya.
-- ----------------------------------------------------------------------------
insert into public.templates (id, nama, kategori, file_gambar, elemen_default, urutan, aktif) values
  ('33333333-3333-4333-8333-333333333301', 'Logo Dada Kiri', 'logo', null,
   '[{"tipe":"gambar","sisi":"depan","placement_preset":"dada_kiri","x":0.28,"y":0.30,"skala":0.35,"z_index":1,"visible":true}]'::jsonb, 1, true),
  ('33333333-3333-4333-8333-333333333302', 'Desain Tengah Besar', 'grafis', null,
   '[{"tipe":"gambar","sisi":"depan","placement_preset":"tengah_depan","x":0.50,"y":0.45,"skala":1.0,"z_index":1,"visible":true}]'::jsonb, 2, true),
  ('33333333-3333-4333-8333-333333333303', 'Nama & Nomor Belakang', 'seragam', null,
   '[{"tipe":"teks","sisi":"belakang","placement_preset":"belakang_atas","teks":"NAMA","x":0.50,"y":0.22,"skala":0.8,"z_index":1,"visible":true},
     {"tipe":"teks","sisi":"belakang","placement_preset":"belakang_tengah","teks":"10","x":0.50,"y":0.45,"skala":1.4,"z_index":2,"visible":true}]'::jsonb, 3, true),
  ('33333333-3333-4333-8333-333333333304', 'Kelas / Angkatan', 'kelas', 'artwork:kelas-angkatan',
   '[{"tipe":"gambar","sisi":"depan","placement_preset":"tengah_depan","artwork":"kelas-angkatan","x":0.50,"y":0.48,"skala":1.0,"z_index":1,"visible":true},
     {"tipe":"teks","sisi":"belakang","placement_preset":"belakang_tengah","teks":"ANGKATAN 2026","x":0.50,"y":0.40,"skala":1.0,"z_index":1,"visible":true}]'::jsonb, 4, true),
  ('33333333-3333-4333-8333-333333333305', 'Event / Festival', 'event', 'artwork:event-festival',
   '[{"tipe":"gambar","sisi":"depan","placement_preset":"dada_kiri","x":0.28,"y":0.30,"skala":0.35,"z_index":1,"visible":true},
     {"tipe":"teks","sisi":"belakang","placement_preset":"belakang_tengah","teks":"PANITIA","x":0.50,"y":0.40,"skala":1.2,"z_index":1,"visible":true}]'::jsonb, 5, true),
  ('33333333-3333-4333-8333-333333333306', 'Syar''i Geometris', 'syari', 'artwork:syari-geometris',
   '[{"tipe":"gambar","sisi":"depan","placement_preset":"dada_kiri","x":0.28,"y":0.28,"skala":0.30,"z_index":2,"visible":true},
     {"tipe":"teks","sisi":"depan","placement_preset":"bawah_kanan","teks":"Barakallahu fiik","x":0.68,"y":0.82,"skala":0.7,"z_index":1,"visible":true}]'::jsonb, 6, true)
on conflict (id) do update set
  nama = excluded.nama, kategori = excluded.kategori,
  elemen_default = excluded.elemen_default, urutan = excluded.urutan,
  aktif = excluded.aktif, updated_at = now();

-- ----------------------------------------------------------------------------
-- Voucher contoh
-- ----------------------------------------------------------------------------
insert into public.vouchers (kode, jenis, nilai, min_belanja, berlaku_mulai, berlaku_sampai, kuota, aktif) values
  ('HEMAT10',   'persen',  10,    300000, now(), now() + interval '90 days', 100, true),
  ('WELCOME25', 'nominal', 25000, 200000, now(), now() + interval '90 days', 200, true)
on conflict (kode) do update set
  jenis = excluded.jenis, nilai = excluded.nilai,
  min_belanja = excluded.min_belanja, aktif = excluded.aktif,
  updated_at = now();
