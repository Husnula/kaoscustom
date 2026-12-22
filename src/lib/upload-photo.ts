import { uploadProductPhoto } from "./db";
import { getSupabase } from "./supabase";

/**
 * Unggah foto produk dengan jalur berjenjang:
 * 1. Cloudflare R2 lewat Pages Function /api/upload (utama)
 * 2. Supabase Storage bucket product-photos (cadangan)
 * 3. Data-URL lokal di perangkat ini (terakhir, mode demo / belum setup)
 * Hasilnya menyebut jalur yang benar-benar terpakai agar admin tahu.
 */
export type UploadVia = "r2" | "supabase" | "lokal";

export interface UploadResult {
  url: string;
  via: UploadVia;
  label: string;
}

const LABEL: Record<UploadVia, string> = {
  r2: "Foto terunggah ke Cloudflare R2.",
  supabase: "R2 belum siap, foto terunggah ke Supabase Storage.",
  lokal: "R2 & Supabase belum siap, foto disimpan lokal di perangkat ini.",
};

export const MAX_PHOTO_BYTES = 5_000_000;

export async function uploadPhoto(file: File): Promise<UploadResult> {
  if (!file.type.startsWith("image/")) throw new Error("File harus gambar.");
  if (file.size > MAX_PHOTO_BYTES) throw new Error("Foto maksimal 5 MB.");

  // 1) R2 lewat Pages Function (butuh sesi login admin).
  try {
    const sb = getSupabase();
    const token = sb ? (await sb.auth.getSession()).data.session?.access_token : undefined;
    if (token) {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body,
      });
      if (res.ok) {
        const data = (await res.json()) as { url?: string };
        if (data.url) return { url: data.url, via: "r2", label: LABEL.r2 };
      }
    }
  } catch {
    // Lanjut ke cadangan di bawah.
  }

  // 2) Supabase Storage.
  try {
    const url = await uploadProductPhoto(file);
    return { url, via: "supabase", label: LABEL.supabase };
  } catch {
    // Lanjut ke lokal.
  }

  // 3) Data-URL lokal.
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca file foto."));
    reader.readAsDataURL(file);
  });
  return { url, via: "lokal", label: LABEL.lokal };
}
