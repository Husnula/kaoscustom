# Model 3D Pakaian (`public/models/`)

Tujuh model `.glb` untuk preview 3D Studio (Three.js): satu per jenis
pakaian, dan kaos lengan pendek punya tiga aset varian kerah sendiri
(crew-neck, V-neck, Polo). File binary **ikut di-commit** supaya build
static export di Cloudflare Pages tidak perlu mengunduh apa pun saat
deploy. Setelah menjalankan script unduhan, commit `.glb` barunya:

```bash
git add public/models/kaos-pendek-vneck.glb public/models/kaos-pendek-polo.glb
git commit -m "Tambah model 3D V-neck dan Polo"
git push
```

Kalau model perlu diperbarui atau ditambah:

```bash
node scripts/download-models.mjs           # skip file yang sudah ada
node scripts/download-models.mjs --force   # unduh ulang semua
```

Script mengambil URL GLB dari halaman model Mint (atau URL langsung
vinish.dev untuk Polo), memvalidasi magic bytes `glTF`, dan melaporkan
kegagalan per model tanpa menghentikan yang lain. Bila file varian kerah
belum ada di server, preview otomatis fallback ke model crew-neck dengan
badge pemberitahuan; bila model utama kosong, preview memakai ilustrasi SVG.

## Sumber & lisensi

Model Mint dari [Mint — Free 3D Models](https://mint.gg/free-3d-models),
lisensi **CC0 1.0 (public domain)** — bebas dipakai komersial, tanpa atribusi
wajib. Model Polo dari vinish.dev, lisensi **CC BY 4.0** — kredit wajib
(sudah ditampilkan di Studio dan di bawah ini).

> "Polo Shirt" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0,
> diwarnai ulang (recoloured) mengikuti warna pilihan buyer.

| File | Jenis pakaian | Model | Halaman sumber | Lisensi | Ukuran |
|---|---|---|---|---|---|
| `kaos-pendek.glb` | Kaos pendek crew-neck | White Crew Neck T-Shirt | https://mint.gg/free-3d-models/white-crew-neck-t-shirt | CC0 | ±1,11 MB |
| `kaos-pendek-vneck.glb` | Kaos pendek V-neck | V-Neck T-Shirt | https://mint.gg/free-3d-models/v-neck-t-shirt | CC0 | ±1,05 MB |
| `kaos-pendek-polo.glb` | Kaos pendek Polo | Polo Shirt | https://vinish.dev/free-3d-models/shirts-and-tops | CC BY 4.0 | ±1,70 MB |
| `kaos-panjang.glb` | Kaos lengan panjang | Long Sleeve T-Shirt | https://mint.gg/free-3d-models/long-sleeve-t-shirt | CC0 | ±1,13 MB |
| `sweater.glb` | Sweater | Crewneck Sweatshirt | https://mint.gg/free-3d-models/crewneck-sweatshirt | CC0 | ±1,79 MB |
| `hoodie.glb` | Hoodie | White Hoodie | https://mint.gg/free-3d-models/white-hoodie | CC0 | ±1,24 MB |
| `kaos-syari.glb` | Kaos syar'i | Women's Cotton Kurti | https://mint.gg/free-3d-models/womens-cotton-kurti | CC0 | ±2,16 MB |

## Catatan kaos syar'i (model pendekatan)

Belum ada model kaos syar'i bebas lisensi yang sesuai spek (longgar/loose,
panjang di atas lutut, lengan panjang, kerah tertutup, ghost-mannequin).
`kaos-syari.glb` memakai **tunik/kurti longgar** sebagai pendekatan bentuk
terdekat. Untuk produksi, aset syar'i direncanakan di-commission khusus
(UV atlas + zona material + area desain bawah depan kanan/kiri); saat aset itu
siap, cukup timpa file ini — nama file dan path di database
(`products.model_3d_asset = '/models/kaos-syari.glb'`) tidak berubah.

## Catatan teknis untuk frontend

- Model Mint: 1 mesh, 1 material, tekstur kain terang. Frontend melepas
  `baseColorTexture` agar warna pilihan persis (bukan dikalikan tekstur),
  mempertahankan normal/roughness map untuk detail lipatan.
- Model Polo vinish.dev: satuan meter (hem y=0, tinggi 0,74), 4 material
  terpisah (Pique, lining, Rib kerah/manset, Button krem), kerah knit +
  placket 2 kancing adalah bagian mesh. Frontend menormalisasi geometrinya
  ke ruang model Mint (y ±0,95) dan mewarnai zona per material.
- Pewarnaan per zona (badan/lengan/kerah/manset) prosedural dari posisi
  lokal model di shader, kecuali Polo yang memakai material terpisahnya.
- Desain ditempel via CanvasTexture/decal projection di sisi depan/belakang;
  area cetak depan hoodie berhenti di atas kantong kangaroo.
- Muat model secara lazy per jenis pakaian/varian terpilih; total ketujuhnya ±10,2 MB.
