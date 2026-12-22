# KaosCustom.id — Toko Custom Pakaian dengan Preview 3D

Aplikasi produksi toko custom pakaian satuan & jumlah banyak: kaos lengan pendek/panjang,
sweater, hoodie, dan kaos syar'i. Buyer mendesain sendiri dengan preview 3D, admin mengelola
toko dan melayani pelanggan walk-in lewat Studio Admin.

## Fitur

**Buyer (mobile-first, bottom nav)**
- Beranda, katalog + filter 5 jenis pakaian
- Studio 3D: seret putar 360°, angle Depan/Belakang/Kiri/Kanan/Detail
- Warna preset + color picker hex custom
- Preset posisi: Dada Kiri/Kanan, Tengah Depan, Bawah Kiri/Kanan, Belakang Tengah/Atas
- Multi-layer elemen: logo upload, teks, template — logo dada + desain tengah bersamaan
- Matriks jumlah per ukuran S–XXL, harga real-time, diskon tier otomatis
- Keranjang, checkout, voucher, pesanan & lacak status
- Faktur otomatis: cetak A4, thermal 80mm/58mm, kirim WhatsApp (teks)

**Seller/Admin (menu di sidebar kiri; drawer hamburger di HP)**
- Dashboard, Studio Admin (pesan lewat admin untuk pelanggan di toko, mode presentasi)
- Pesanan + ubah status + file siap cetak, Produk CRUD, Warna & Stok
- Harga & Promo (cetak depan/belakang, XXL, tier, ongkir, voucher)
- Template CRUD, Pelanggan, Faktur & Pembayaran, Laporan + ekspor CSV, Pengaturan Toko

## Tech Stack

Next.js (App Router, TypeScript) • Tailwind CSS • Three.js • Supabase
(Postgres, Auth, Storage, Realtime, RLS).

## Menjalankan Lokal

```bash
npm install
cp .env.example .env.local   # isi URL + publishable key Supabase kamu
npm run dev                  # http://localhost:3000
```

Tanpa Supabase pun aplikasi bisa didemokan: data seed lokal dipakai dan panel admin
menampilkan indikator **mode demo**. Setelah migrasi + seed Supabase dijalankan dan tabel
`products` terisi, katalog otomatis dibaca dari Supabase.

## Setup Supabase

Langkah lengkap ada di [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md). Ringkasnya:

1. Buat project di [supabase.com](https://supabase.com), salin Project URL dan
   publishable (anon) key ke `.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   Publishable key aman di client karena dilindungi Row Level Security.
   **Jangan pernah** menaruh `service_role` key di client/repo.
2. Jalankan `supabase/migrations/202612160001_init.sql` lalu `supabase/seed.sql`
   (SQL Editor atau Supabase CLI).
3. Storage buckets dibuat oleh migrasi (`assets-3d`, `templates`, `store-assets` publik;
   `design-uploads`, `snapshots`, `print-files` privat). Bucket `product-photos`
   hanya cadangan foto produk; penyimpanan utama foto adalah Cloudflare R2
   (lihat [`docs/R2_SETUP.md`](docs/R2_SETUP.md)).
4. Aktifkan Auth email/password (atau magic link) di dashboard Supabase.
5. Daftar akun pertama lewat halaman `/login`, lalu jadikan admin:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'email-kamu@contoh.com');
```

## Model 3D

Model pakaian adalah GLB **CC0 1.0** dari [Mint](https://mint.gg/free-3d-mockup-models)
(White Crew Neck T-Shirt, Long Sleeve T-Shirt, Crewneck Sweatshirt, White Hoodie,
Women's Cotton Kurti untuk pendekatan kaos syar'i). Kelima file **ikut di-commit** di
`public/models/` (±7,4 MB) supaya build tidak butuh jaringan; `npm run download-models`
tersedia bila ingin memperbarui aset.
Detail sumber & lisensi: [`public/models/README.md`](public/models/README.md).
Bila model belum tersedia, preview menampilkan fallback ilustrasi yang tetap mengikuti
warna dan desain.

Catatan: aset CC0 ini satu material, jadi pewarnaan per zona (badan/lengan/kerah
berbeda) membutuhkan aset commission ber-zona material — lihat dokumen perencanaan.

## Build & Deploy

```bash
npm run typecheck
npm run build      # static export ke folder out/
npm run preview    # cek hasil export di localhost
```

Hosting yang dipakai: **Cloudflare Pages** (static export, tanpa server Node).
Panduan langkah demi langkah, termasuk env var dan model 3D:
[`docs/DEPLOY_CLOUDFLARE.md`](docs/DEPLOY_CLOUDFLARE.md).

Ringkasnya: build command `npm run build`, output directory `out`, lalu isi
`NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` di
Build environment variables Cloudflare (nilai `NEXT_PUBLIC_*` ditanam saat build).

Foto produk diunggah ke **Cloudflare R2** lewat Pages Function
`functions/api/upload.ts` (binding `PRODUCT_PHOTOS`, hanya admin login)
dan disajikan lewat domain sendiri di `/foto/<key>`
(`functions/foto/[[path]].ts`), bukan alamat `pub-*.r2.dev`.
Setup sekali jalan: [`docs/R2_SETUP.md`](docs/R2_SETUP.md).
Bila R2 belum dikonfigurasi, unggahan jatuh ke Supabase Storage
`product-photos`, terakhir data-URL lokal, dengan pesan status ke admin.
Tidak ada server dan tidak ada adapter: semua halaman dirender statis, model 3D
sudah ada di repo, jadi build tidak butuh jaringan.

## Struktur

```
src/app/            Halaman buyer dan admin (sidebar)
src/components/     Studio, GarmentPreview (Three.js), Invoice, BuyerChrome
src/lib/            types, seed, pricing, store (state + Supabase), supabase client
supabase/           migrations + seed
scripts/            download-models.mjs
docs/               SUPABASE_SETUP.md, DEPLOY_CLOUDFLARE.md, R2_SETUP.md
functions/          Pages Functions (unggah foto produk ke R2)
public/models/      GLB 3D CC0 (di-commit) + README lisensi
```
