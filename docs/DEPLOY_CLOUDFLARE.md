# Deploy ke Cloudflare Pages

Aplikasi ini di-deploy sebagai **static export**. Tidak ada server Node, tidak ada
adapter Next.js, dan tidak butuh Workers. Data hidup di dua tempat:

- **Browser** (localStorage): keranjang, pesanan, pengaturan toko, warna, voucher, stok.
- **Supabase** (langsung dari browser, dilindungi RLS): katalog `products` dan auth.

Karena tidak ada server, semua `NEXT_PUBLIC_*` ditanam saat build. Kalau env var
Supabase kosong, aplikasi tetap jalan dalam mode demo (data seed lokal).

## Kenapa bukan cara lama

- `@cloudflare/next-on-pages` sudah **deprecated dan diarsipkan** (tidak mendukung Next.js 15).
- Cloudflare Pages untuk Next.js sekarang hanya mendukung **static export**.
- Jalur full-stack Next.js di Cloudflare (kalau nanti butuh route handler/SSR) adalah
  **Workers + vinext/OpenNext**, bukan Pages.

Konsekuensinya: route handler `POST` tidak bisa dipakai, jadi `/api/orders` dan
`/api/price` dihapus. Keduanya memang tidak dipakai secara fungsional: total
pesanan dihitung di `src/lib/pricing.ts`, dan hasil `/api/orders` sebelumnya
dibuang. Kalau nanti butuh validasi harga di server, pindah ke Workers + OpenNext;
logika hitungnya masih ada di `src/lib/server-pricing.ts`.

## 1. Prasyarat

- Repo sudah di GitHub (sudah: `Husnula/kaoscustom`).
- Akun Cloudflare.
- (Opsional) project Supabase yang migrasinya sudah dijalankan, lihat
  [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md).

## 2. Buat project Pages

1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pilih repo `kaoscustom`, branch `main`.
3. Isi konfigurasi build:

| Kolom | Nilai |
|---|---|
| Framework preset | `Next.js (Static HTML Export)` atau `None` |
| Build command | `npm run build` |
| Build output directory | `out` |
| Root directory | `/` (kosongkan) |

`npm run build` hanya menjalankan `next build` dengan `output: "export"`, tanpa
adapter dan tanpa akses jaringan. Model 3D sudah ikut di repo (lihat bagian
Model 3D), jadi build bersifat deterministik.

## 3. Environment variables (Build)

Tambahkan di **Settings → Environment variables** (scope: Production dan Preview):

```
NODE_VERSION = 22
NEXT_PUBLIC_SUPABASE_URL = https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = sb_publishable_xxxx
```

Catatan:

- `NEXT_PUBLIC_*` dibaca **saat build**, bukan saat runtime. Kalau nilainya diubah,
  harus deploy ulang.
- Jangan pernah menaruh `service_role` / `sb_secret_...` di sini. Itu melewati RLS.
- `.node-version` sudah berisi `22`, jadi Pages memakai Node 22 meski env var lupa diisi.

## 4. Deploy

Klik **Save and Deploy**. Setiap push ke `main` akan build otomatis.
Hasilnya ada di `https://<project>.pages.dev`.

Deploy manual dari terminal (opsional):

```bash
npm run build
npx wrangler pages deploy out --project-name kaoscustom
```

## 5. Model 3D

`public/models/*.glb` (5 file, ±7,4 MB) **ikut di-commit**, jadi build Cloudflare
tidak perlu mengunduh apa pun dan tidak bergantung pada struktur halaman mint.gg.
Tiap file jauh di bawah batas 25 MiB Cloudflare Pages.

Kalau model perlu diganti atau ditambah:

```bash
npm run download-models   # skip file yang sudah ada, atau --force untuk unduh ulang
npm run build
git add public/models && git commit -m "Perbarui model 3D"
```

Alternatif bila repo ingin tetap ringan: unggah GLB ke bucket publik
`assets-3d` di Supabase Storage, lalu ubah `MODEL_FILE` di `src/lib/types.ts`
ke URL publik bucket tersebut.

Bila tidak ada model sama sekali, halaman tetap jalan: `GarmentPreview` menampilkan
ilustrasi SVG yang mengikuti warna dan desain.

## 6. Supabase untuk produksi

Karena browser memanggil Supabase langsung:

1. Jalankan `supabase/migrations/202612160001_init.sql` lalu `supabase/seed.sql`.
2. Pastikan RLS aktif di semua tabel. Publishable key hanya boleh melakukan apa
   yang diizinkan policy.
3. Di Supabase → **Authentication → URL Configuration**, isi **Site URL** dengan
   domain Pages (`https://<project>.pages.dev`) dan tambahkan ke **Redirect URLs**,
   supaya magic link tidak diarahkan ke localhost.

Yang perlu dipahami: katalog `products` dibaca dari Supabase, tetapi **pesanan,
pengaturan, voucher, dan warna masih per-browser** (localStorage). Artinya
dashboard admin di domain publik hanya melihat data browser yang membukanya,
bukan data semua pembeli. Kalau butuh panel admin yang benar-benar melihat semua
pesanan, pesanan harus dipindah ke tabel Supabase. Itu pekerjaan terpisah dari
deploy.

## 7. Domain sendiri

**Custom domains** → **Set up a custom domain** → masukkan domain → ikuti
instruksi DNS. HTTPS otomatis. Setelah domain aktif, perbarui **Site URL** dan
**Redirect URLs** di Supabase agar sesuai domain baru.

## 8. Checklist sebelum promosi ke produksi

- [ ] `npm run typecheck` dan `npm run build` lolos di lokal.
- [ ] `npm run preview` lalu buka `/`, `/katalog`, `/studio`, `/keranjang`, `/pesanan`, `/admin`: semua 200.
- [ ] Preview 3D muncul (bukan fallback) di `/studio`.
- [ ] Env Supabase terisi; `/admin` tidak menampilkan "Mode demo" bila katalog ingin dari Supabase.
- [ ] RLS Supabase aktif dan Site URL sudah domain Pages.
- [ ] Cek `/login` magic link mengarah ke domain Pages.
- [ ] Buka dari HP: nav bawah, studio, dan faktur thermal tetap rapi.
