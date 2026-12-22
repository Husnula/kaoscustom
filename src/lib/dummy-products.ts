import type { Product } from "./types";
import { SIZE_CHART_TEMPLATE } from "./types";
import { artById } from "./template-art";

/**
 * Sepuluh kaos jadi dummy/contoh yang ditanam di kode supaya katalog
 * langsung berisi tanpa user menjalankan SQL. Digabung saat muat dengan
 * id stabil dummy-*; produk asli dari Supabase selalu menang per id,
 * jadi tidak menimpa dan tidak dobel bila seed SQL opsional dijalankan.
 * Di admin diberi badge "Dummy / Contoh"; di buyer tampil normal.
 */
export const isDummyProduct = (p: Product) => p.id.startsWith("dummy-");

const SIZES = ["S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "Anak"];
const SIZE_ADD: Record<string, number> = {
  Anak: -10000, S: 0, M: 0, L: 6000, XL: 10000, XXL: 16000,
  "3XL": 20000, "4XL": 23000, "5XL": 26000,
};

/** Artwork khusus Yogyakarta (Tugu + lettering), gaya sama galeri template. */
const JOGJA_ART = `<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#f2a81d"/></linearGradient></defs>
<circle cx="300" cy="215" r="150" fill="#ffd166" stroke="#16233a" stroke-width="9"/>
<path d="M300 78 L330 205 L342 330 L258 330 L270 205 Z" fill="#fff7e6" stroke="#16233a" stroke-width="9" stroke-linejoin="round"/>
<path d="M258 330 L342 330 L368 392 L232 392 Z" fill="url(#gold)" stroke="#16233a" stroke-width="9" stroke-linejoin="round"/>
<path d="M300 78 L300 330 M270 205 L330 205" stroke="#b08968" stroke-width="6"/>
<polygon points="150,120 157,140 178,142 162,155 167,176 150,163 133,176 138,155 122,142 143,140" fill="#ef476f" stroke="#16233a" stroke-width="5" stroke-linejoin="round"/>
<polygon points="452,105 458,122 476,124 462,135 466,153 452,142 438,153 442,135 428,124 446,122" fill="#38e1c6" stroke="#16233a" stroke-width="5" stroke-linejoin="round"/>
<text x="300" y="478" text-anchor="middle" font-family="'Arial Black',Arial,Helvetica,sans-serif" font-weight="900" font-size="58" letter-spacing="3" fill="#ffffff" stroke="#16233a" stroke-width="11" paint-order="stroke" stroke-linejoin="round">YOGYAKARTA</text>
<rect x="155" y="500" width="290" height="46" rx="23" fill="#ef476f" stroke="#16233a" stroke-width="6"/>
<text x="300" y="532" text-anchor="middle" font-family="'Arial Black',Arial,Helvetica,sans-serif" font-weight="900" font-size="25" letter-spacing="4" fill="#ffffff">ISTIMEWA</text>`;

const artInner = (artId: string): string => {
  if (artId === "jogja") return JOGJA_ART;
  const svg = artById(artId)?.svg ?? "";
  return svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
};

/** Sampul katalog: kaos berwarna dengan artwork di dada, bukan kotak kosong. */
function coverUri(artId: string, shirt: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
<rect width="800" height="800" fill="${bg}"/>
<circle cx="400" cy="400" r="320" fill="#ffffff" opacity="0.45"/>
<path d="M285 140 L175 185 L95 330 L200 378 L200 665 Q400 695 600 665 L600 378 L705 330 L625 185 L515 140 Q400 220 285 140 Z" fill="${shirt}" stroke="#16233a" stroke-width="10" stroke-linejoin="round"/>
<path d="M285 140 Q400 220 515 140 Q400 185 285 140 Z" fill="#16233a" opacity="0.22"/>
<path d="M200 378 L200 665 M600 378 L600 665 M128 300 L212 340 M672 300 L588 340" fill="none" stroke="#16233a" stroke-width="6" opacity="0.28"/>
<svg x="248" y="262" width="304" height="304" viewBox="0 0 600 600">${artInner(artId)}</svg>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface DummyCfg {
  slug: string; name: string; category: string; motif: string;
  base: number; compareAt: number; desc: string;
  designs: { name: string; art: string; shirt: string; bg: string }[];
}

const CFG: DummyCfg[] = [
  {
    slug: "oleh-oleh-yogyakarta", category: "Oleh-oleh", motif: "Oleh-oleh daerah",
    name: "Kaos Oleh-Oleh Yogyakarta Tugu Jogja Istimewa Cotton Combed 30s Souvenir Premium",
    base: 59000, compareAt: 99000,
    desc: "Kaos souvenir khas Yogyakarta dengan desain Tugu Jogja yang ikonik. Barang selalu ready, bisa untuk cowok dan cewek, cocok untuk oleh-oleh keluarga dan rombongan wisata.",
    designs: [
      { name: "Tugu Putih", art: "jogja", shirt: "#f8fafc", bg: "#fde68a" },
      { name: "Tugu Navy", art: "jogja", shirt: "#173f7a", bg: "#dbeafe" },
      { name: "Pantai Selatan", art: "wisata-pantai", shirt: "#0e7490", bg: "#cffafe" },
      { name: "Kuliner Jogja", art: "kuliner", shirt: "#7f1d2d", bg: "#ffe4e6" },
    ],
  },
  {
    slug: "kopi-nusantara", category: "Kopi", motif: "Kopi",
    name: "Kaos Kopi Nusantara Ngopi Dulu Baru Gas Cotton Combed 30s Distro Premium",
    base: 65000, compareAt: 109000,
    desc: "Untuk yang harinya dimulai sesudah kopi. Desain lettering berani, sablon awet, bahan adem untuk nongkrong maupun kerja santai.",
    designs: [
      { name: "Ngopi Hitam", art: "kopi", shirt: "#20242b", bg: "#e7e5e4" },
      { name: "Ngopi Putih", art: "kopi", shirt: "#f8fafc", bg: "#fef3c7" },
      { name: "Ngopi Cokelat", art: "kopi", shirt: "#7c4a2d", bg: "#ffedd5" },
    ],
  },
  {
    slug: "pendaki-santai", category: "Outdoor", motif: "Gunung",
    name: "Kaos Pendaki Santai Gunung Outdoor Cotton Combed 30s Adventure Premium",
    base: 69000, compareAt: 119000,
    desc: "Kaos gunung untuk pendaki santai: ilustrasi puncak dan matahari terbit yang mencolok, nyaman dipakai naik gunung maupun jalan-jalan kota.",
    designs: [
      { name: "Puncak Navy", art: "petualang", shirt: "#173f7a", bg: "#dbeafe" },
      { name: "Puncak Hijau", art: "petualang", shirt: "#14532d", bg: "#dcfce7" },
      { name: "Puncak Putih", art: "petualang", shirt: "#f8fafc", bg: "#e0f2fe" },
      { name: "Lari Pagi", art: "lari-sehat", shirt: "#c0392b", bg: "#fee2e2" },
    ],
  },
  {
    slug: "retro-vintage", category: "Retro", motif: "Vintage",
    name: "Kaos Retro Vintage Est 1990 Aesthetic Cotton Combed 30s Distro Unisex",
    base: 65000, compareAt: 109000,
    desc: "Vibes retro tahun 90-an dengan lettering vintage. Pas dipadukan jeans dan sneakers, untuk cowok dan cewek.",
    designs: [
      { name: "Retro Krem", art: "retro", shirt: "#fef3c7", bg: "#fde68a" },
      { name: "Retro Hitam", art: "retro", shirt: "#20242b", bg: "#e7e5e4" },
      { name: "Retro Maroon", art: "retro", shirt: "#7f1d2d", bg: "#ffe4e6" },
    ],
  },
  {
    slug: "kelas-angkatan", category: "Sekolah", motif: "Kelas / Angkatan",
    name: "Kaos Kelas Angkatan 2026 Wisuda Sekolah Cotton Combed 30s Kompak",
    base: 59000, compareAt: 99000,
    desc: "Kaos kelas dan angkatan siap pakai untuk foto bersama, perpisahan, dan reuni. Mau nama kelasmu sendiri? Pakai tombol Desain Sendiri, desain di Studio.",
    designs: [
      { name: "Angkatan Navy", art: "kelas-angkatan", shirt: "#173f7a", bg: "#dbeafe" },
      { name: "Angkatan Putih", art: "kelas-angkatan", shirt: "#f8fafc", bg: "#fef9c3" },
      { name: "Angkatan Maroon", art: "kelas-angkatan", shirt: "#7f1d2d", bg: "#ffe4e6" },
    ],
  },
  {
    slug: "komunitas-solid", category: "Komunitas", motif: "Komunitas",
    name: "Kaos Komunitas Kita Solid Selalu Cotton Combed 30s Seragam Komunitas",
    base: 62000, compareAt: 105000,
    desc: "Seragam komunitas siap pakai untuk gathering, kopdar, dan acara bareng. Pesan banyak makin hemat dengan diskon bertingkat.",
    designs: [
      { name: "Solid Navy", art: "komunitas", shirt: "#173f7a", bg: "#dbeafe" },
      { name: "Solid Hitam", art: "komunitas", shirt: "#20242b", bg: "#e5e7eb" },
      { name: "Team Work", art: "kantor-tim", shirt: "#0e7490", bg: "#cffafe" },
      { name: "Festival Seru", art: "event-festival", shirt: "#7c3aed", bg: "#ede9fe" },
    ],
  },
  {
    slug: "kuliner-nusantara", category: "Kuliner", motif: "Kuliner",
    name: "Kaos Kuliner Nusantara Makan Enak Cotton Combed 30s Food Lovers",
    base: 62000, compareAt: 105000,
    desc: "Untuk pemburu kuliner Nusantara. Desain makanan yang menggugah selera, cocok untuk konten kuliner dan jalan-jalan cari makan.",
    designs: [
      { name: "Makan Enak Putih", art: "kuliner", shirt: "#f8fafc", bg: "#ffedd5" },
      { name: "Makan Enak Merah", art: "kuliner", shirt: "#c0392b", bg: "#fee2e2" },
      { name: "Makan Enak Hitam", art: "kuliner", shirt: "#20242b", bg: "#fef3c7" },
    ],
  },
  {
    slug: "wisata-pantai", category: "Wisata", motif: "Pantai",
    name: "Kaos Wisata Pantai Liburan Asik Cotton Combed 30s Summer Holiday",
    base: 65000, compareAt: 109000,
    desc: "Kaos liburan pantai dengan ilustrasi ombak dan matahari. Adem dipakai di pantai, foto liburan makin seru.",
    designs: [
      { name: "Liburan Biru", art: "wisata-pantai", shirt: "#1b7fd4", bg: "#e0f2fe" },
      { name: "Liburan Putih", art: "wisata-pantai", shirt: "#f8fafc", bg: "#cffafe" },
      { name: "Liburan Sage", art: "wisata-pantai", shirt: "#8fa998", bg: "#ecfccb" },
    ],
  },
  {
    slug: "musik-live", category: "Musik", motif: "Musik",
    name: "Kaos Musik Live Sound On Cotton Combed 30s Konser Distro Premium",
    base: 69000, compareAt: 119000,
    desc: "Kaos konser untuk penikmat musik live. Desain panggung yang berani, sablon tajam, nyaman dipakai seharian di festival.",
    designs: [
      { name: "Sound On Hitam", art: "musik", shirt: "#20242b", bg: "#e9d5ff" },
      { name: "Sound On Navy", art: "musik", shirt: "#173f7a", bg: "#dbeafe" },
      { name: "Festival Ungu", art: "event-festival", shirt: "#7c3aed", bg: "#ede9fe" },
    ],
  },
  {
    slug: "anak-dino", category: "Anak", motif: "Dinosaurus",
    name: "Kaos Anak Dino Keren Roar Cotton Combed 30s Anak Cowok Cewek",
    base: 49000, compareAt: 85000,
    desc: "Kaos dinosaurus lucu untuk anak yang lagi suka dino. Bahan lembut dan adem, desain cerah yang bikin anak semangat pakai.",
    designs: [
      { name: "Dino Hijau", art: "anak-dino", shirt: "#2a9d4f", bg: "#dcfce7" },
      { name: "Dino Putih", art: "anak-dino", shirt: "#f8fafc", bg: "#fef9c3" },
      { name: "Dino Biru", art: "anak-dino", shirt: "#7db3e8", bg: "#dbeafe" },
      { name: "Ulang Tahun", art: "ulang-tahun", shirt: "#f2a7bb", bg: "#fce7f3" },
    ],
  },
];

function buildDummy(cfg: DummyCfg): Product {
  const photos = cfg.designs.map((d) => coverUri(d.art, d.shirt, d.bg));
  return {
    id: `dummy-${cfg.slug}`, name: cfg.name, garment: "kaos_pendek",
    material: "Katun combed 30s", kind: "jadi", category: cfg.category,
    brand: "KaosCustom.id", status: "aktif", active: true,
    basePrice: cfg.base + SIZE_ADD.Anak, compareAtPrice: cfg.compareAt,
    weightGram: 200, preorderDays: 0, shipFrom: "Kab. Bandung Barat",
    photos,
    specs: {
      Kategori: "Pakaian > Atasan > Kaos", Merek: "KaosCustom.id", Bahan: "Katun",
      Motif: cfg.motif, "Asal Produk": "Indonesia",
      "Panjang Lengan": "Lengan Pendek", "Garis Leher": "Kerah Bulat",
      "Ukuran Jumbo": "Ya", Musim: "Musim Panas", "Produk Custom": "Tidak",
      "Dikirim Dari": "Kab. Bandung Barat",
    },
    description: `${cfg.desc}\nBarang selalu ready, tersedia size anak sampai 5XL.\n\n${SIZE_CHART_TEMPLATE}`,
    variantAxes: [
      { name: "Variasi Desain", options: cfg.designs.map((d, i) => ({ name: d.name, photo: photos[i] })) },
      { name: "Ukuran", options: SIZES.map((name) => ({ name })) },
    ],
    variants: cfg.designs.flatMap((d, di) => SIZES.map((size) => ({
      id: `v-dummy-${cfg.slug}-${di}-${size}`,
      combo: [d.name, size],
      price: cfg.base + SIZE_ADD[size],
      stock: null,
      sku: `DMY-${cfg.slug.slice(0, 6).toUpperCase()}-D${di + 1}-${size}`,
    }))),
  };
}

export const dummyProducts: Product[] = CFG.map(buildDummy);

/** Gabung dummy ke daftar produk: produk asli (Supabase/lokal) menang per
 *  id, dummy yang id-nya disembunyikan admin di perangkat ini dilewati. */
export function mergeDummyProducts(products: Product[], hiddenIds: string[] = []): Product[] {
  const ids = new Set(products.map((p) => p.id));
  // Seed SQL opsional memakai uuid (kolom id Supabase uuid): cocokkan nama
  // agar dummy kode tidak dobel dengan baris hasil SQL.
  const names = new Set(products.map((p) => p.name.trim().toLowerCase()));
  const hidden = new Set(hiddenIds);
  return [...products, ...dummyProducts.filter(
    (p) => !ids.has(p.id) && !names.has(p.name.trim().toLowerCase()) && !hidden.has(p.id))];
}
