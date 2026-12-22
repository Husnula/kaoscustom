# Setup Chatbot AI Buyer

Chatbot sudah terpasang di semua halaman buyer (tombol **Chat** kanan bawah).
Tanpa kunci API pun ia hidup sebagai FAQ sederhana. Dua langkah manual
berikut menghidupkan AI-nya dan fitur lacak pesanannya. Kunci API jangan
pernah dikirim lewat chat dan jangan dimasukkan ke repo.

## 1. Buat API key Gemini (Google AI Studio)

1. Buka https://aistudio.google.com/apikey lalu login akun Google.
2. Klik **Create API key**, pilih project yang ada atau buat baru.
3. Salin kuncinya. Tanda berhasil: kunci tampil dan bisa disalin.

## 2. Pasang secret di Cloudflare Pages

1. Cloudflare Dashboard → **Workers & Pages** → project **kaoscustom**.
2. **Settings** → **Variables and secrets** → lingkungan **Production**.
3. **Add** → Type: **Secret** → Name: `GEMINI_API_KEY` → Value: tempel kunci
   dari langkah 1 → **Save**.
4. Opsional: tambah `GEMINI_MODEL` (Text) bila mau ganti model.
   Default-nya `gemini-2.5-flash-lite` (kelas hemat).
5. **Deployments** → deployment terakhir → **Retry deployment**, tunggu
   status Success. Tanda berhasil: situs tetap terbuka normal.

## 3. Aktifkan lacak pesanan (SQL sekali Run)

1. Buka file `supabase/migrations/202612230005_chat_order_lookup.sql`.
2. Salin seluruh isinya ke Supabase Dashboard → **SQL Editor** →
   **New query** → **Run**.
3. Tanda berhasil: hasil query menampilkan satu baris `chat_order_lookup`.
   File idempoten, aman di-Run ulang. Fungsi ini hanya memberi status
   ringkas bila nomor faktur dan nomor HP cocok; tabel pesanan tetap
   tertutup untuk publik.

## 4. Uji

1. Buka https://kaoscustom-3lf.pages.dev dari HP, klik tombol **Chat**.
2. Tanya bebas, misalnya "kaos buat anak ada apa saja?" — jawaban AI
   menyebut produk dan harga dari katalog, bukan karangan.
3. Klik **Lacak Pesanan**, masukkan nomor faktur dan nomor HP pesanan
   yang ada — statusnya harus tampil. Nomor HP salah harus ditolak.
4. Bila jawaban terasa seperti FAQ kaku, berarti secret belum terbaca:
   periksa nama variabel persis `GEMINI_API_KEY` di Production lalu
   Retry deployment lagi.

## Catatan biaya dan pengaman

- Tiap percakapan memakai API Gemini berbayar sesuai pemakaian; model
  flash-lite kelas hemat. Pantau di Google AI Studio / Google Cloud Billing.
- Chatbot dibatasi 20 pesan per pengunjung per 10 menit, panjang pesan
  dan riwayat dibatasi, dan dilarang mengarang harga/promo di luar
  katalog. Tombol Chat Admin via WhatsApp selalu tersedia.
