# Setup Supabase — KaosCustom.id

Panduan menyiapkan backend Supabase (Postgres + Auth + Storage + Realtime +
RLS) untuk toko custom pakaian. Skema ada di
[`supabase/migrations/202612160001_init.sql`](../supabase/migrations/202612160001_init.sql),
penyempurnaan untuk aplikasi di
[`202612160002_app_sync.sql`](../supabase/migrations/202612160002_app_sync.sql),
dan data awal di [`supabase/seed.sql`](../supabase/seed.sql).

## 1. Buat project Supabase

1. Buka [supabase.com](https://supabase.com) → **New project**.
2. Nama bebas (mis. `kaoscustom-id`), pilih region terdekat (Singapore),
   buat password database yang kuat dan simpan di password manager.
3. Tunggu project selesai dibuat (±1–2 menit).

## 2. Jalankan migrasi + seed

### Cara A — SQL Editor (paling sederhana)

1. Dashboard project → **SQL Editor** → **New query**.
2. Salin seluruh isi `supabase/migrations/202612160001_init.sql`, klik **Run**.
   Ini membuat semua tabel, fungsi (`is_admin()`, `next_invoice_number()`),
   trigger, policy RLS, bucket Storage + policy-nya, dan mengaktifkan
   Realtime untuk `orders` & `invoices`.
3. Query baru → salin isi `supabase/migrations/202612160002_app_sync.sql` → **Run**.
   Ini menambah kolom snapshot `payload` di keranjang/pesanan, fungsi
   `place_order()` (checkout tamu dan walk-in dalam satu transaksi), dan
   fungsi `voucher_lookup()` (validasi kode voucher tanpa membuka daftar voucher).
4. Query baru → salin isi `supabase/seed.sql` → **Run**.
   Seed idempoten (aman diulang): 5 produk, 12 warna preset, stok awal
   semua kombinasi produk×warna×ukuran, 6 template, pengaturan toko +
   pricing + tier diskon, 2 voucher contoh.

### Cara B — Supabase CLI

```bash
npm i -g supabase        # atau: npx supabase
supabase link --project-ref YOUR-PROJECT-REF
supabase db push         # menjalankan supabase/migrations/*.sql
# seed: jalankan supabase/seed.sql lewat SQL Editor, atau
psql "$DATABASE_URL" -f supabase/seed.sql
```

> Catatan: migrasi ini ditulis untuk database kosong. Bila project sudah
> pernah diisi skema lain, buat project baru atau reset dulu
> (**Settings → General → Reset database** di project dev).

## 3. Storage buckets

Migrasi sudah membuat 6 bucket beserta policy-nya, jadi langkah manual
biasanya tidak perlu. Verifikasi di **Storage** dashboard:

| Bucket | Akses | Isi |
|---|---|---|
| `assets-3d` | Publik | Model `.glb` (bila tidak disajikan dari `public/models/`) |
| `templates` | Publik | Gambar template desain |
| `store-assets` | Publik | Logo toko |
| `design-uploads` | Privat | Gambar upload buyer — path wajib `<user_id>/nama-file` |
| `snapshots` | Privat | Snapshot preview — path wajib `<user_id>/nama-file` |
| `print-files` | Privat | File siap cetak — admin saja (signed URL) |

Policy privat mengecek folder pertama path = `auth.uid()` pemilik, jadi
frontend **wajib** mengupload ke folder berawalan user id sendiri.

## 4. Auth (email)

1. **Authentication → Providers → Email**: aktifkan (default aktif).
2. Untuk dev cepat, matikan **Confirm email** agar user langsung bisa login
   setelah daftar; untuk produksi, nyalakan lagi dan atur SMTP sendiri
   (**Authentication → Emails**) agar email konfirmasi tidak kena limit.
3. **Authentication → URL Configuration**: isi **Site URL** dengan domain
   aplikasi (mis. `https://kaoscustom.id`) dan tambahkan redirect URL
   lokal `http://localhost:3000/**` untuk development.
4. Profil user dibuat otomatis oleh trigger `on_auth_user_created` dengan
   role `buyer`. Nama & no. WA bisa dikirim saat sign-up lewat
   `options.data = { nama, no_wa }`.

## 5. Jadikan user pertama admin

1. Daftar akun lewat aplikasi (atau **Authentication → Users → Add user**).
2. SQL Editor, jalankan (ganti email):

```sql
update public.profiles
set role = 'admin'
where email = 'email-admin@contoh.id';
```

3. Login ulang agar sesi membaca role baru. Admin mendapat akses penuh
   (CRUD katalog, pesanan walk-in Studio Admin `source='admin_toko'`,
   faktur, pembayaran, laporan) lewat policy `is_admin()`.

## 6. Environment variable

### Lokal

```bash
cp .env.example .env.local
```

Isi dari **Project Settings → API Keys / Data API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

### Cloudflare Pages

**Settings → Environment variables** (scope Production dan Preview): tambahkan
dua variabel yang sama. `NEXT_PUBLIC_*` dibaca saat build, jadi deploy ulang
setelah mengubahnya. Detail: [`DEPLOY_CLOUDFLARE.md`](DEPLOY_CLOUDFLARE.md).

## 6b. Data apa yang disimpan di Supabase

Aplikasi ini static export, jadi semua akses data lewat publishable key + RLS.

| Data aplikasi | Tabel | Siapa yang bisa baca/tulis |
|---|---|---|
| Katalog produk | `products` | publik baca yang aktif, admin tulis |
| Warna preset | `product_colors` | publik baca, admin tulis |
| Stok per produk × warna × ukuran | `inventory` | publik baca, admin tulis |
| Pengaturan toko, harga, tier diskon | `store_settings` (id = 1) | publik baca, admin tulis |
| Voucher | `vouchers` | admin kelola; kode divalidasi lewat `voucher_lookup()` |
| Keranjang | `carts` + `cart_items` | pemilik akun; tamu memakai keranjang di perangkatnya |
| Pesanan + item + faktur | `orders` + `order_items` + `invoices` | pemilik pesanan atau admin; tamu menulis lewat `place_order()` |

Catatan penting:

- **Checkout tanpa akun tetap bisa.** Tamu menulis lewat fungsi
  `place_order()` yang berjalan sebagai pemilik fungsi (`SECURITY DEFINER`),
  sehingga baris pesanan tamu tidak bisa dibaca publik, tetapi panel admin
  bisa melihatnya. Pesanan tamu yang dibuat dari perangkat itu juga disalin ke
  penyimpanan perangkat agar tamu bisa membuka fakturnya lagi.
- **Template desain** masih tersimpan di perangkat (belum dipindah), karena
  aplikasi memakai ikon emoji + teks yang belum dipetakan ke tabel `templates`.
- **Harga dikirim dari browser** dan disimpan sebagai angka yang disetujui
  pembeli. Diskon voucher dihitung ulang di server, tetapi harga satuan belum
  dihitung ulang. Kalau nanti butuh validasi harga penuh, jalankan aplikasi di
  Cloudflare Workers + OpenNext dan hitung harga di server.

## 7. Keamanan kunci — baca ini

- **Publishable key** (`sb_publishable_...`, di dashboard lama disebut
  *anon public key*) **aman di browser**: ia hanya mengidentifikasi project,
  dan semua akses data dibatasi **Row Level Security**. Publik hanya bisa
  membaca katalog aktif; buyer hanya data miliknya; admin akses penuh.
- **Service role / secret key** (`sb_secret_...`) **melewati RLS sepenuhnya**.
  Jangan pernah menaruhnya di variabel `NEXT_PUBLIC_*`, kode client, atau
  repo. Bila dibutuhkan untuk logika server (API route/Edge Function),
  simpan sebagai `SUPABASE_SERVICE_ROLE_KEY` di env server saja.
- Nomor faktur dibuat atomik oleh fungsi `next_invoice_number()` +
  trigger di tabel `invoices` (format `INV/YYYYMM/####`); client tidak
  perlu — dan tidak bisa — mengutak-atik counter-nya.
- Pesanan walk-in (`source='admin_toko'`) hanya bisa dibuat admin dan
  `created_by_admin` harus dirinya sendiri; buyer yang mencoba akan
  ditolak RLS.

## 8. Cek cepat setelah setup

```sql
select garment_type, nama, harga_dasar from public.products order by urutan;
select count(*) from public.product_colors;   -- 12
select count(*) from public.inventory;        -- 300 (5 produk x 12 warna x 5 ukuran)
select nama_toko, pricing, discount_tiers from public.store_settings;
select public.voucher_lookup('HEMAT10');      -- jsonb voucher, null bila tidak aktif
select proname from pg_proc where proname in ('place_order', 'voucher_lookup');
select public.next_invoice_number();          -- contoh: INV/202612/0001 (memakai 1 nomor!)
```

> Query terakhir benar-benar menaikkan counter faktur; lewati bila tidak
> ingin nomor pertama terpakai untuk tes.
