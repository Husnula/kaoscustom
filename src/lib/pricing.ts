import type { CartItem, DesignLayer, Product, Settings } from "./types";

export const rupiah = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");

export interface PriceBreakdown {
  base: number; printFront: number; printBack: number; unit: number;
  qty: number; subtotal: number; discount: number; discountPercent: number; total: number;
}

export function calcItemPrice(
  product: Product, layers: DesignLayer[], sizeMatrix: Record<string, number>, settings: Settings,
): PriceBreakdown {
  const qty = Object.values(sizeMatrix).reduce((a, b) => a + b, 0);
  const hasFront = layers.some((l) => l.side === "front" && l.visible);
  const hasBack = layers.some((l) => l.side === "back" && l.visible);
  const printFront = hasFront ? settings.printFront : 0;
  const printBack = hasBack ? settings.printBack : 0;
  const unit = product.basePrice + printFront + printBack;
  // Tambahan XXL hanya untuk pcs ukuran XXL
  const subtotal = unit * qty + settings.xxlFee * (sizeMatrix.XXL || 0);
  const discountPercent = qty >= settings.tier2Qty ? settings.tier2Percent : qty >= settings.tier1Qty ? settings.tier1Percent : 0;
  const discount = Math.round((subtotal * discountPercent) / 100);
  return { base: product.basePrice, printFront, printBack, unit, qty, subtotal, discount, discountPercent, total: subtotal - discount };
}

/** Diskon tier yang sudah melekat di total tiap item (selisih harga normal dan bayar).
 *  Dipakai sebagai informasi di tabel pesanan; tidak mengurangi total lagi. */
export function tierDiscountOf(items: CartItem[], settings: Settings): number {
  return Math.max(0, items.reduce((a, i) => a + (i.unitPrice * i.qty + settings.xxlFee * (i.sizeMatrix.XXL || 0) - i.total), 0));
}

export function cartTotals(items: CartItem[], settings: Settings, voucherPercent = 0) {
  const subtotal = items.reduce((a, i) => a + i.total, 0);
  const voucherDiscount = Math.round((subtotal * voucherPercent) / 100);
  const shipping = items.length ? settings.shipping : 0;
  return { subtotal, voucherDiscount, shipping, tierDiscount: tierDiscountOf(items, settings), total: subtotal - voucherDiscount + shipping };
}

export function layerSummary(item: CartItem): string {
  if (item.kind === "jadi") return item.variantLabel ?? item.designSummary ?? "Desain tetap";
  if (!item.layers.length) return "Polos";
  const labels: Record<string, string> = {
    dada_kiri: "Dada Kiri", dada_kanan: "Dada Kanan", tengah_depan: "Tengah Depan",
    bawah_kiri: "Bawah Kiri", bawah_kanan: "Bawah Kanan",
    belakang_tengah: "Belakang Tengah", belakang_atas: "Belakang Atas", manual: "Manual",
  };
  return item.layers.filter((l) => l.visible).map((l) => labels[l.preset] || l.preset).join(" + ") || "Polos";
}

export function sizeSummary(item: CartItem): string {
  return Object.entries(item.sizeMatrix).filter(([, v]) => v > 0).map(([k, v]) => `${k}×${v}`).join(", ");
}

/** Rentang harga produk: dari matriks variasi bila ada, selain itu harga dasar. */
export function priceRange(p: Product): { min: number; max: number } {
  const prices = (p.variants ?? []).map((v) => v.price).filter((n) => n > 0);
  if (!prices.length) return { min: p.basePrice, max: p.basePrice };
  return { min: Math.min(...prices), max: Math.max(...prices) };
}
export function priceRangeLabel(p: Product): string {
  const { min, max } = priceRange(p);
  return min === max ? rupiah(min) : `${rupiah(min)} – ${rupiah(max)}`;
}
export function discountPercent(p: Product): number {
  const { min } = priceRange(p);
  if (!p.compareAtPrice || p.compareAtPrice <= min) return 0;
  return Math.round((1 - min / p.compareAtPrice) * 100);
}
/** Total stok variasi; null = ada variasi selalu tersedia / tanpa matriks. */
export function totalStock(p: Product): number | null {
  if (!p.variants?.length) return null;
  if (p.variants.some((v) => v.stock == null)) return null;
  return p.variants.reduce((a, v) => a + (v.stock ?? 0), 0);
}
