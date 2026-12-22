import type { ColorPreset, DesignTemplate, Order, Product, Settings, Voucher } from "./types";
import { TEMPLATE_ART, artUriById } from "./template-art";
import { SIZE_CHART_TEMPLATE } from "./types";

export const seedProducts: Product[] = [
  { id: "p-pendek", name: "Kaos Basic 30s", garment: "kaos_pendek", material: "Katun combed 30s", description: "Adem untuk harian, pilihan paling aman untuk pesan banyak.", basePrice: 65000, active: true },
  { id: "p-panjang", name: "Kaos Basic 30s Lengan Panjang", garment: "kaos_panjang", material: "Katun combed 30s", description: "Lengan panjang manset rib, untuk kegiatan luar ruang.", basePrice: 80000, active: true },
  { id: "p-sweater", name: "Sweater Crewneck Fleece", garment: "sweater", material: "Fleece 280 gsm", description: "Bahan fleece tebal dan hangat, kerah crew-neck rib, manset & hem ribbed.", basePrice: 135000, active: true },
  { id: "p-hoodie", name: "Hoodie Fleece Premium", garment: "hoodie", material: "Fleece 300 gsm", description: "Hood dengan tali, kantong kangaroo, manset & hem ribbed.", basePrice: 155000, active: true },
  { id: "p-syari", name: "Kaos Syar'i Longgar", garment: "kaos_syari", material: "Katun combed premium", description: "Potongan longgar, panjang sampai di atas lutut, lengan panjang, kerah tertutup rapi.", basePrice: 125000, active: true },
];

/** Contoh produk jadi ala Shopee: desain tetap, variasi desain x ukuran. */
const readySizes = ["S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "Anak"];
const readyPrice: Record<string, number> = { Anak: 49000, S: 59000, M: 59000, L: 65000, XL: 69000, XXL: 75000, "3XL": 79000, "4XL": 82000, "5XL": 85000 };
const readyDesigns = [
  { name: "Desain 1", art: "wisata-pantai" }, { name: "Desain 2", art: "retro" },
  { name: "Desain 3", art: "petualang" }, { name: "Desain 4", art: "kuliner" },
];
export const seedReadyProduct: Product = {
  id: "p-oleh-oleh", name: "Kaos Oleh-Oleh Nusantara Putih Cotton 30s Souvenir Premium",
  garment: "kaos_pendek", material: "Katun combed 30s", kind: "jadi",
  category: "Oleh-oleh", brand: "KaosCustom.id", status: "aktif", active: true,
  basePrice: 49000, compareAtPrice: 99000, weightGram: 200, preorderDays: 0,
  shipFrom: "Kab. Bandung Barat",
  photos: readyDesigns.map((d) => artUriById(d.art) ?? ""),
  specs: {
    Kategori: "Pakaian > Atasan > Kaos", Merek: "KaosCustom.id", Bahan: "Katun",
    Motif: "Oleh-oleh daerah", "Asal Produk": "Indonesia",
    "Panjang Lengan": "Lengan Pendek", "Garis Leher": "Kerah Bulat",
    "Ukuran Jumbo": "Ya", Musim: "Musim Panas", "Produk Custom": "Tidak",
    "Dikirim Dari": "Kab. Bandung Barat",
  },
  description: "Barang selalu ready, bisa untuk cowok dan cewek.\nTersedia size dari anak sampai 5XL, banyak pilihan desain.\n\n" + SIZE_CHART_TEMPLATE,
  variantAxes: [
    { name: "Variasi Desain", options: readyDesigns.map((d) => ({ name: d.name, photo: artUriById(d.art) })) },
    { name: "Ukuran", options: readySizes.map((name) => ({ name })) },
  ],
  variants: readyDesigns.flatMap((d, di) => readySizes.map((size) => ({
    id: `v-oleh-${di}-${size}`, combo: [d.name, size], price: readyPrice[size],
    stock: null, sku: `OLEH-D${di + 1}-${size}`,
  }))),
};
seedProducts.push(seedReadyProduct);
for (const p of seedProducts) {
  p.kind = p.kind ?? "custom";
  p.status = p.status ?? "aktif";
  p.category = p.category ?? "Pakaian Custom";
  p.brand = p.brand ?? "KaosCustom.id";
  p.photos = p.photos ?? [];
  p.specs = p.specs ?? { Bahan: p.material, "Produk Custom": p.kind === "custom" ? "Ya" : "Tidak" };
  p.weightGram = p.weightGram ?? 250;
  p.preorderDays = p.preorderDays ?? 0;
  p.shipFrom = p.shipFrom ?? "Yogyakarta";
  p.variantAxes = p.variantAxes ?? [];
  p.variants = p.variants ?? [];
}

export const seedColors: ColorPreset[] = [
  ["Navy", "#173f7a"], ["Hitam", "#20242b"], ["Putih", "#f8fafc"], ["Maroon", "#7f1d2d"],
  ["Sage", "#8fa998"], ["Kuning", "#f2c94c"], ["Merah", "#c0392b"], ["Biru Muda", "#7db3e8"],
  ["Pink", "#f2a7bb"], ["Abu", "#8a919c"], ["Hijau Botol", "#14532d"], ["Cokelat", "#7c4a2d"],
].map(([name, hex], i) => ({ id: `c-${i}`, name, hex, active: true }));

/** Template bawaan = galeri artwork vektor (ilustrasi + lettering), bukan emoji. */
export const seedTemplates: DesignTemplate[] = TEMPLATE_ART.map((a) => ({
  id: `t-${a.id}`, name: a.name, artwork: a.id, text: "", active: true,
}));

export const seedSettings: Settings = {
  storeName: "KaosCustom.id",
  address: "Jl. Merdeka No. 10, Yogyakarta",
  wa: "0812-3456-7890",
  productionDays: "5-7 hari kerja",
  printFront: 25000, printBack: 20000, xxlFee: 10000, shipping: 15000,
  tier1Qty: 12, tier1Percent: 10, tier2Qty: 24, tier2Percent: 15,
  waTemplate: "Halo {nama}, terima kasih sudah pesan di {toko}.\nFaktur: {faktur}\nPesanan: {pesanan}\nTotal: {total}\nStatus: {status}\nEstimasi produksi: {produksi}.",
  returnPolicy: "Kaos custom hanya bisa diretur bila cacat produksi atau salah kirim.",
};

export const seedVouchers: Voucher[] = [
  { id: "v-1", code: "HEMAT5", percent: 5, active: true },
];

const emptyMatrix = { S: 0, M: 0, L: 1, XL: 0, XXL: 0 };
export const seedOrders: Order[] = [
  {
    id: "o-1", number: "K2026-00121", invoiceNumber: "INV/2026/12/0001", source: "online",
    buyerName: "Sari", wa: "0813-1111-2222", address: "Sleman, Yogyakarta",
    items: [{ id: "i-1", productId: "p-pendek", productName: "Kaos Basic 30s", garment: "kaos_pendek", colorName: "Maroon", colorHex: "#7f1d2d", sizeMatrix: { S: 4, M: 8, L: 8, XL: 4, XXL: 0 }, qty: 24, unitPrice: 90000, total: 1836000, layers: [] }],
    subtotal: 2160000, discount: 324000, shipping: 15000, total: 1851000,
    status: "Diproduksi", paymentStatus: "Lunas", createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: "o-2", number: "K2026-00122", invoiceNumber: "INV/2026/12/0002", source: "admin_toko",
    buyerName: "Andi", wa: "0812-3333-4444", address: "Ambil di toko",
    items: [{ id: "i-2", productId: "p-hoodie", productName: "Hoodie Fleece Premium", garment: "hoodie", colorName: "Hitam", colorHex: "#20242b", sizeMatrix: emptyMatrix, qty: 1, unitPrice: 180000, total: 180000, layers: [] }],
    subtotal: 180000, discount: 0, shipping: 0, total: 180000,
    status: "Dibayar", paymentStatus: "Lunas", createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
];
