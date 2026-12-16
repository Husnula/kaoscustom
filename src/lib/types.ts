export type GarmentType = "kaos_pendek" | "kaos_panjang" | "sweater" | "hoodie" | "kaos_syari";
export type OrderStatus = "Menunggu Pembayaran" | "Dibayar" | "Diproduksi" | "Dikirim" | "Selesai" | "Dibatalkan";
export type Size = "S" | "M" | "L" | "XL" | "XXL";
export type Side = "front" | "back";
export type Preset = "dada_kiri" | "dada_kanan" | "tengah_depan" | "bawah_kiri" | "bawah_kanan" | "belakang_tengah" | "belakang_atas" | "manual";

export interface Product { id: string; name: string; garment: GarmentType; material: string; description: string; basePrice: number; active: boolean; }
export interface ColorPreset { id: string; name: string; hex: string; active: boolean; }
export interface DesignTemplate {
  id: string; name: string; text: string; active: boolean;
  /** Id artwork vektor di galeri template-art.ts (template bawaan & pilihan admin). */
  artwork?: string;
  /** Emoji lama, hanya untuk template custom tersimpan sebelum galeri artwork. */
  icon?: string;
}
export interface DesignLayer {
  id: string; side: Side; kind: "text" | "image" | "template";
  text?: string; icon?: string; image?: string; label?: string; color: string;
  preset: Preset; x: number; y: number; scale: number; rotation: number; visible: boolean;
}
/** Warna per zona pakaian (preview ala kit creator versi ringkas).
 *  Zona dihitung prosedural dari posisi lokal model, bukan material
 *  terpisah, karena model CC0 sekarang satu material. */
export interface ZoneColors { body: string; sleeves: string; collar: string; cuff: string; }
export type PatternType = "polos" | "garis_horizontal" | "garis_vertikal" | "blok" | "gradasi" | "titik" | "bintang";
export type CollarType = "crew" | "vneck" | "polo" | "mandarin" | "hood";
export const PATTERN_LABEL: Record<PatternType, string> = {
  polos: "Polos", garis_horizontal: "Garis Horizontal", garis_vertikal: "Garis Vertikal",
  blok: "Blok Warna", gradasi: "Gradasi", titik: "Motif Titik", bintang: "Motif Bintang",
};
export const COLLAR_LABEL: Record<CollarType, string> = {
  crew: "Crew-neck", vneck: "V-neck", polo: "Kerah Polo", mandarin: "Kerah Mandarin", hood: "Hood",
};
export interface CartItem {
  id: string; productId: string; productName: string; garment: GarmentType;
  colorName: string; colorHex: string; sizeMatrix: Record<Size, number>;
  qty: number; unitPrice: number; total: number; layers: DesignLayer[];
  /** Pilihan zona/pola/kerah Studio. Ikut tersimpan di payload pesanan
   *  yang sudah ada (JSON item), tanpa perubahan skema Supabase. */
  zoneColors?: ZoneColors; pattern?: PatternType; patternColor?: string;
  collar?: CollarType; designSummary?: string;
}
export interface Order {
  id: string; number: string; invoiceNumber: string;
  source: "online" | "admin_toko"; buyerName: string; wa: string; address: string;
  items: CartItem[]; subtotal: number; discount: number; shipping: number; total: number;
  status: OrderStatus; paymentStatus: "Belum Bayar" | "Lunas" | "DP";
  createdAt: string; note?: string;
}
export interface Settings {
  storeName: string; address: string; wa: string; productionDays: string;
  printFront: number; printBack: number; xxlFee: number; shipping: number;
  tier1Qty: number; tier1Percent: number; tier2Qty: number; tier2Percent: number;
  waTemplate: string; returnPolicy: string;
}
export interface Voucher {
  id: string; code: string; percent: number; active: boolean;
  /** Potongan nominal (Rp) untuk voucher jenis "nominal". Kosong untuk voucher persen. */
  nominal?: number;
}

export const GARMENT_LABEL: Record<GarmentType, string> = {
  kaos_pendek: "Kaos Lengan Pendek",
  kaos_panjang: "Kaos Lengan Panjang",
  sweater: "Sweater",
  hoodie: "Hoodie",
  kaos_syari: "Kaos Syar'i",
};
export const MODEL_FILE: Record<GarmentType, string> = {
  kaos_pendek: "/models/kaos-pendek.glb",
  kaos_panjang: "/models/kaos-panjang.glb",
  sweater: "/models/sweater.glb",
  hoodie: "/models/hoodie.glb",
  kaos_syari: "/models/kaos-syari.glb",
};
/** Aset 3D varian kerah kaos lengan pendek: crew = White Crew Neck
 *  Mint CC0, vneck = V-Neck T-Shirt Mint CC0 (asetnya sendiri).
 *  Polo memakai basis crew yang sama; kerah polo-nya geometri 3D
 *  yang digambar GarmentPreview (makePoloCollar), bukan file model
 *  terpisah. Lihat public/models/README.md. */
export const SHORT_SLEEVE_MODEL_FILE: Record<"crew" | "vneck" | "polo", string> = {
  crew: "/models/kaos-pendek.glb",
  vneck: "/models/kaos-pendek-vneck.glb",
  polo: "/models/kaos-pendek.glb",
};
export const SIZES: Size[] = ["S", "M", "L", "XL", "XXL"];
export const SIZE_GUIDE: Record<Size, string> = {
  S: "Lebar 48 cm, panjang 68 cm", M: "Lebar 51 cm, panjang 70 cm",
  L: "Lebar 54 cm, panjang 72 cm", XL: "Lebar 57 cm, panjang 74 cm",
  XXL: "Lebar 60 cm, panjang 76 cm",
};
// Koordinat preset dalam ruang pakaian (0–100 melintasi badan), digambar
// GarmentPreview ke tekstur area cetak di permukaan model. Kiri/kanan =
// sisi PEMAKAI seperti prototype, jadi dada kiri tampil di kanan preview
// depan. Skala 1 = ukuran wajar untuk preset tersebut.
export const PRESETS: { id: Preset; label: string; side: Side; x: number; y: number; scale: number }[] = [
  { id: "dada_kiri", label: "Dada Kiri", side: "front", x: 66, y: 30, scale: 1 },
  { id: "dada_kanan", label: "Dada Kanan", side: "front", x: 34, y: 30, scale: 1 },
  { id: "tengah_depan", label: "Tengah Depan", side: "front", x: 50, y: 48, scale: 1 },
  { id: "bawah_kiri", label: "Bawah Kiri", side: "front", x: 67, y: 74, scale: 1 },
  { id: "bawah_kanan", label: "Bawah Kanan", side: "front", x: 33, y: 74, scale: 1 },
  { id: "belakang_tengah", label: "Belakang Tengah", side: "back", x: 50, y: 45, scale: 1 },
  { id: "belakang_atas", label: "Belakang Atas", side: "back", x: 50, y: 26, scale: 0.85 },
];
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
