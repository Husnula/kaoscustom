import type { Product } from "./types";

/**
 * Normalisasi alamat foto produk.
 *
 * Foto lama bisa tersimpan tanpa skema, mis.
 * "pub-xxxx.r2.dev/produk/foto.png" (env R2_PUBLIC_BASE_URL dulu tanpa
 * https://). Browser membuka alamat begitu lewat http dan r2.dev menolaknya,
 * jadi thumbnail kosong. Alamat host tanpa skema diberi https:// di sini,
 * di semua titik tampil dan simpan, supaya foto lama langsung tampil tanpa
 * unggah ulang.
 */
export function normalizePhotoUrl(src: string | undefined | null): string {
  const s = (src ?? "").trim();
  if (!s) return "";
  // Sudah lengkap / bukan URL host: data URI artwork, blob, http(s), path lokal.
  if (s.startsWith("//")) return `https:${s}`;
  if (/^(data:|blob:|https?:\/\/|\/)/i.test(s)) return s;
  // Host tanpa skema: "pub-xxxx.r2.dev/produk/foto.png", "cdn.contoh.com/a.jpg".
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s)) return `https://${s}`;
  return s;
}

/** Normalisasi foto galeri + foto opsi variasi pada satu produk. */
export function normalizeProductPhotos<T extends Product>(p: T): T {
  return {
    ...p,
    photos: (p.photos ?? []).map(normalizePhotoUrl).filter(Boolean),
    variantAxes: (p.variantAxes ?? []).map((axis) => ({
      ...axis,
      options: axis.options.map((o) =>
        o.photo ? { ...o, photo: normalizePhotoUrl(o.photo) } : o,
      ),
    })),
  };
}
