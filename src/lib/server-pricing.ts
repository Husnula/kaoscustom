import { seedProducts, seedSettings } from "./seed";
import { calcItemPrice } from "./pricing";
import type { CartItem } from "./types";

/** Hitung ulang harga di server (dipakai bila app dipindah ke runtime server,
 *  mis. Cloudflare Workers dengan OpenNext). Static export tidak memakainya;
 *  di browser, total dihitung lewat src/lib/pricing.ts. */
export function recalcOrder(items: CartItem[], voucherPercent = 0) {
  const lines = items.map((item) => {
    const product = seedProducts.find((p) => p.id === item.productId)
      ?? seedProducts.find((p) => p.garment === item.garment);
    if (!product) throw new Error(`Produk tidak dikenal: ${item.productId}`);
    const price = calcItemPrice(product, item.layers ?? [], item.sizeMatrix, seedSettings);
    return { productId: product.id, qty: price.qty, unitPrice: price.unit, total: price.total };
  });
  const subtotal = lines.reduce((a, l) => a + l.total, 0);
  const discount = Math.round((subtotal * Math.min(100, Math.max(0, voucherPercent))) / 100);
  const shipping = lines.length ? seedSettings.shipping : 0;
  return { lines, subtotal, discount, shipping, total: subtotal - discount + shipping };
}
