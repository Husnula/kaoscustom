# Model 3D Pakaian (`public/models/`)

Lima model `.glb` untuk preview 3D Studio (Three.js), satu per jenis pakaian.
File binary **ikut di-commit** (±7,4 MB total) supaya build static export di
Cloudflare Pages tidak perlu mengunduh apa pun saat deploy.

Kalau model perlu diperbarui atau ditambah:

```bash
node scripts/download-models.mjs           # skip file yang sudah ada
node scripts/download-models.mjs --force   # unduh ulang semua
```

Script mengambil URL GLB langsung dari halaman model Mint, memvalidasi magic
bytes `glTF`, dan melaporkan kegagalan per model tanpa menghentikan yang lain.
Bila folder ini kosong (mis. setelah `--force` yang gagal), preview otomatis
memakai ilustrasi SVG sampai file GLB tersedia lagi.

## Sumber & lisensi

Semua model dari [Mint — Free 3D Models](https://mint.gg/free-3d-models),
lisensi **CC0 1.0 (public domain)** — bebas dipakai komersial, tanpa atribusi
wajib. Atribusi dicatat di sini sebagai dokumentasi sumber.

| File | Jenis pakaian | Model Mint | Halaman sumber | Ukuran |
|---|---|---|---|---|
| `kaos-pendek.glb` | Kaos lengan pendek | White Crew Neck T-Shirt | https://mint.gg/free-3d-models/white-crew-neck-t-shirt | ±1,11 MB |
| `kaos-panjang.glb` | Kaos lengan panjang | Long Sleeve T-Shirt | https://mint.gg/free-3d-models/long-sleeve-t-shirt | ±1,13 MB |
| `sweater.glb` | Sweater | Crewneck Sweatshirt | https://mint.gg/free-3d-models/crewneck-sweatshirt | ±1,79 MB |
| `hoodie.glb` | Hoodie | White Hoodie | https://mint.gg/free-3d-models/white-hoodie | ±1,24 MB |
| `kaos-syari.glb` | Kaos syar'i | Women's Cotton Kurti | https://mint.gg/free-3d-models/womens-cotton-kurti | ±2,16 MB |

## Catatan kaos syar'i (model pendekatan)

Belum ada model kaos syar'i bebas lisensi yang sesuai spek (longgar/loose,
panjang di atas lutut, lengan panjang, kerah tertutup, ghost-mannequin).
`kaos-syari.glb` memakai **tunik/kurti longgar** sebagai pendekatan bentuk
terdekat. Untuk produksi, aset syar'i direncanakan di-commission khusus
(UV atlas + zona material + area desain bawah depan kanan/kiri); saat aset itu
siap, cukup timpa file ini — nama file dan path di database
(`products.model_3d_asset = '/models/kaos-syari.glb'`) tidak berubah.

## Catatan teknis untuk frontend

- Tiap model: **1 mesh, 1 material tanpa nama**, `baseColorFactor` putih
  `[1,1,1,1]` + tekstur kain. Pewarnaan preset/hex cukup dengan men-tint
  `material.color` (perkalian terhadap tekstur terang).
- Karena hanya satu material, **pewarnaan per zona** (badan/lengan/kerah/
  manset) belum bisa dari aset ini — butuh aset ber-zona material terpisah
  (fase commission). Data `zone_colors` di database sudah disiapkan.
- Desain ditempel via CanvasTexture/decal projection di sisi depan/belakang;
  area cetak depan hoodie berhenti di atas kantong kangaroo.
- Muat model secara lazy per jenis pakaian terpilih; total kelimanya ±7,4 MB.
