# Setup Cloudflare R2 untuk Foto Produk

Foto produk (galeri + foto opsi variasi) disimpan di Cloudflare R2.
Unggahnya lewat Pages Function `functions/api/upload.ts` di repo ini;
admin cukup klik **Unggah Foto** di form produk, tidak perlu tempel URL.

Ikuti langkah ini berurutan, satu layar satu langkah. Semua di
[dashboard Cloudflare](https://dash.cloudflare.com).

## 1. Buat bucket R2

1. Menu kiri: **R2 Object Storage**.
   - Bila baru pertama kali, Cloudflare minta aktifkan R2 (perlu kartu,
     paket gratis 10 GB tetap gratis).
2. Klik **Create bucket**.
3. **Bucket name** isi: `kaoscustom-foto`
4. **Location** biarkan **Automatic**, lalu klik **Create bucket**.

✅ Berhasil bila: bucket `kaoscustom-foto` muncul di daftar R2.

## 2. Aktifkan akses publik bucket

Foto harus bisa dibuka buyer, jadi bucket perlu alamat publik.

1. Klik bucket `kaoscustom-foto` → tab **Settings**.
2. Bagian **Public Development URL** → klik **Enable**.
3. Ketik `allow` pada kotak konfirmasi, klik **Allow**.
4. Salin alamat yang muncul, bentuknya `https://pub-xxxxxxxx.r2.dev`.

✅ Berhasil bila: ada alamat `https://pub-....r2.dev` dan statusnya aktif.

> Catatan: alamat r2.dev cocok untuk mulai. Nanti bila sudah punya domain
> sendiri, bisa diganti custom domain (mis. `foto.kaoscustom.id`) di bagian
> **Custom Domains** pada tab Settings yang sama, lalu ganti env di langkah 4.

## 3. Hubungkan bucket ke project Pages (binding)

1. Menu kiri: **Workers & Pages**.
2. Klik project Pages toko ini (**kaoscustom**).
3. Tab **Settings** → bagian **Functions**.
4. **R2 bucket bindings** → klik **Add binding**.
5. **Variable name** isi persis: `PRODUCT_PHOTOS`
6. **R2 bucket** pilih `kaoscustom-foto`, klik **Save**.

✅ Berhasil bila: di daftar R2 bucket bindings ada `PRODUCT_PHOTOS` →
`kaoscustom-foto`.

## 4. Isi alamat publik sebagai env

1. Masih di project Pages yang sama: tab **Settings** →
   **Environment variables**.
2. Klik **Add variable** (untuk **Production**).
3. **Variable name**: `R2_PUBLIC_BASE_URL`
4. **Value**: alamat dari langkah 2, mis. `https://pub-xxxxxxxx.r2.dev`
   (tanpa garis miring di akhir).
5. Klik **Save**.

Env Supabase yang sudah ada (`NEXT_PUBLIC_SUPABASE_URL` dan
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) tidak perlu diubah; Function
memakainya untuk memastikan yang unggah adalah admin yang login.

✅ Berhasil bila: `R2_PUBLIC_BASE_URL` muncul di daftar Environment variables
Production.

## 5. Redeploy

Binding dan env baru berlaku setelah deploy berikutnya.

1. Tab **Deployments** → deployment terakhir → menu **⋯** →
   **Retry deployment**.
   (Atau push commit apa pun ke `main`, Cloudflare deploy otomatis.)
2. Tunggu statusnya **Success**.

✅ Berhasil bila: deployment terbaru berstatus Success setelah langkah 3–4.

## 6. Uji unggah

1. Buka `https://kaoscustom-3lf.pages.dev/admin/produk`, login sebagai admin.
2. **+ Tambah Produk** → bagian **2. Foto Produk** → **Unggah Foto**,
   pilih satu gambar JPG/PNG (maksimal 5 MB).
3. Baca pesan yang muncul:
   - "Foto terunggah ke Cloudflare R2." → selesai, R2 jalan. 🎉
   - "R2 belum siap, foto terunggah ke Supabase Storage." → binding/env
     belum terbaca; ulangi langkah 3–5, pastikan nama variabel persis
     `PRODUCT_PHOTOS` dan `R2_PUBLIC_BASE_URL`.
   - "…disimpan lokal di perangkat ini" → R2 dan Supabase sama-sama belum
     siap; cek juga login admin dan migrasi SQL katalog.
4. Foto opsi variasi: di bagian **4. Variasi**, sumbu desain punya tombol
   **Unggah Foto** per opsi. Sumbu Ukuran memang tidak ada foto.

✅ Berhasil bila: foto tampil di form, dan setelah produk disimpan foto
muncul di katalog/detail produk saat dibuka dari HP lain.

## Catatan

- Hanya admin login yang bisa unggah; Function menolak selain itu (401/403).
  Tidak ada API key R2 di repo — Function memakai binding, bukan kunci.
- Bucket Supabase `product-photos` dari migrasi katalog sekarang hanya
  **cadangan** bila R2 belum siap. Migrasi SQL katalog tetap perlu di-Run
  untuk kolom produk/variasi, bukan untuk foto.
- Foto lama yang sudah terunggah ke Supabase/lokal tidak pindah otomatis;
  alamatnya tetap jalan. Unggah ulang bila ingin semuanya di R2.
