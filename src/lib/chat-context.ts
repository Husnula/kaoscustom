import type { Product, Settings } from "./types";
import { GARMENT_LABEL, SIZE_CHART_TEMPLATE, isProductVisible, productKind } from "./types";

const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

function priceRange(p: Product): string {
  const prices = (p.variants ?? []).map((v) => v.price).filter((n) => n > 0);
  if (!prices.length) return rupiah(p.basePrice);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? rupiah(min) : `${rupiah(min)}-${rupiah(max)}`;
}

/**
 * Ringkasan katalog + aturan toko untuk bekal chatbot. Dibangun dari store
 * publik yang sudah dimuat buyer (termasuk dummy), dibatasi ukurannya, dan
 * tidak memuat data admin/pelanggan apa pun.
 */
export function buildChatContext(products: Product[], settings: Settings): string {
  const visible = products.filter(isProductVisible).slice(0, 30);
  const lines: string[] = [
    `Toko: ${settings.storeName}. Alamat: ${settings.address}. WhatsApp admin: ${settings.wa}.`,
    `Minimal order 1 pcs. Diskon jumlah: ${settings.tier1Qty} pcs diskon ${settings.tier1Percent}%, ${settings.tier2Qty} pcs diskon ${settings.tier2Percent}%.`,
    `Ongkir dasar ${rupiah(settings.shipping)} (bisa beda per tujuan, konfirmasi admin). Produksi custom ${settings.productionDays}.`,
    `Cetak depan tambah ${rupiah(settings.printFront)}, cetak belakang tambah ${rupiah(settings.printBack)}, ukuran XXL ke atas tambah ${rupiah(settings.xxlFee)} per pcs.`,
    `Retur: ${settings.returnPolicy}`,
    "Cara custom: buka /studio, pilih model dan warna, tempel logo/teks/artwork, preview 3D, pilih ukuran dan jumlah, masukkan keranjang, checkout.",
    "Produk jadi: desain tetap, pilih variasi dan ukuran di halaman produk lalu keranjang.",
    "Katalog aktif:",
    ...visible.map((p) => {
      const axes = (p.variantAxes ?? [])
        .map((a) => `${a.name}: ${a.options.map((o) => o.name).join("/")}`)
        .join("; ");
      const stock = (p.variants ?? []).some((v) => v.stock != null)
        ? "stok per variasi terbatas"
        : "selalu tersedia";
      return `- [${p.id}] ${p.name} | ${productKind(p) === "jadi" ? "Produk Jadi" : "Custom 3D"} | ${p.category ?? "-"} | ${GARMENT_LABEL[p.garment]} | ${p.material} | harga ${priceRange(p)}${p.compareAtPrice ? ` coret ${rupiah(p.compareAtPrice)}` : ""} | ${stock}${axes ? ` | variasi ${axes}` : ""} | tautan /produk?id=${p.id}`;
    }),
    "Panduan ukuran:",
    SIZE_CHART_TEMPLATE,
  ];
  return lines.join("\n").slice(0, 7000);
}

/** Nomor WA toko -> tautan wa.me. Kosong bila nomor tidak masuk akal. */
export function waAdminLink(wa: string, text: string): string | null {
  let digits = wa.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  if (digits.length < 10 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
