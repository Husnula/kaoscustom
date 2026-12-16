import type { ColorPreset, DesignTemplate, Order, Product, Settings, Voucher } from "./types";

export const seedProducts: Product[] = [
  { id: "p-pendek", name: "Kaos Basic 30s", garment: "kaos_pendek", material: "Katun combed 30s", description: "Adem untuk harian, pilihan paling aman untuk pesan banyak.", basePrice: 65000, active: true },
  { id: "p-panjang", name: "Kaos Basic 30s Lengan Panjang", garment: "kaos_panjang", material: "Katun combed 30s", description: "Lengan panjang manset rib, untuk kegiatan luar ruang.", basePrice: 80000, active: true },
  { id: "p-sweater", name: "Sweater Crewneck Fleece", garment: "sweater", material: "Fleece 280 gsm", description: "Bahan fleece tebal dan hangat, kerah crew-neck rib, manset & hem ribbed.", basePrice: 135000, active: true },
  { id: "p-hoodie", name: "Hoodie Fleece Premium", garment: "hoodie", material: "Fleece 300 gsm", description: "Hood dengan tali, kantong kangaroo, manset & hem ribbed.", basePrice: 155000, active: true },
  { id: "p-syari", name: "Kaos Syar'i Longgar", garment: "kaos_syari", material: "Katun combed premium", description: "Potongan longgar, panjang sampai di atas lutut, lengan panjang, kerah tertutup rapi.", basePrice: 125000, active: true },
];

export const seedColors: ColorPreset[] = [
  ["Navy", "#173f7a"], ["Hitam", "#20242b"], ["Putih", "#f8fafc"], ["Maroon", "#7f1d2d"],
  ["Sage", "#8fa998"], ["Kuning", "#f2c94c"], ["Merah", "#c0392b"], ["Biru Muda", "#7db3e8"],
  ["Pink", "#f2a7bb"], ["Abu", "#8a919c"], ["Hijau Botol", "#14532d"], ["Cokelat", "#7c4a2d"],
].map(([name, hex], i) => ({ id: `c-${i}`, name, hex, active: true }));

export const seedTemplates: DesignTemplate[] = [
  { id: "t-kelas", name: "Kelas", icon: "🎓", text: "KELAS 12 IPA 1", active: true },
  { id: "t-gunung", name: "Petualang", icon: "⛰️", text: "PENDAKI SANTAI", active: true },
  { id: "t-kopi", name: "Kopi", icon: "☕", text: "NGOPI DULU", active: true },
  { id: "t-event", name: "Event", icon: "🎉", text: "PANITIA EVENT", active: true },
  { id: "t-kantor", name: "Kantor", icon: "💼", text: "TEAM WORK", active: true },
  { id: "t-musik", name: "Musik", icon: "🎧", text: "SOUND ON", active: true },
];

export const seedSettings: Settings = {
  storeName: "KaosCustom.id",
  address: "Jl. Merdeka No. 10, Yogyakarta",
  wa: "0812-3456-7890",
  productionDays: "5–7 hari kerja",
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
