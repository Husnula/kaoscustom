import type { Product } from "./types";

/**
 * Normalisasi alamat foto produk.
 *
 * Foto R2 disajikan lewat domain sendiri di /foto/<key>
 * (functions/foto/[[path]].ts). Alamat lama berbentuk
 * "https://pub-xxxx.r2.dev/produk/foto.png" atau tanpa skema
 * "pub-xxxx.r2.dev/produk/foto.png" diubah ke "/foto/produk/foto.png",
 * karena sebagian jaringan/proxy menolak domain r2.dev
 * (ERR_CONNECTION_REFUSED) padahal filenya ada. Dengan begitu foto lama
 * langsung tampil tanpa unggah ulang dan tanpa bergantung r2.dev.
 *
 * Alamat host lain tanpa skema diberi https://. Data URI artwork, blob,
 * dan path lokal dibiarkan apa adanya.
 */
const R2_DEV_URL = /^(?:https?:)?\/\/(?:[\w-]+\.)*r2\.dev\/(.+)$/i;
const R2_DEV_HOST_ONLY = /^(?:[\w-]+\.)*r2\.dev\/(.+)$/i;

export function normalizePhotoUrl(src: string | undefined | null): string {
  const s = (src ?? "").trim();
  if (!s) return "";
  // Alamat R2 lama -> domain sendiri.
  const r2 = s.match(R2_DEV_URL) ?? s.match(R2_DEV_HOST_ONLY);
  if (r2) return `/foto/${r2[1].replace(/^\/+/, "")}`;
  // Sudah lengkap / bukan URL host: data URI artwork, blob, http(s), path lokal.
  if (s.startsWith("//")) return `https:${s}`;
  if (/^(data:|blob:|https?:\/\/|\/)/i.test(s)) return s;
  // Host tanpa skema: "cdn.contoh.com/a.jpg".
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
