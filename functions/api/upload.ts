/**
 * Pages Function: unggah foto produk ke Cloudflare R2.
 *
 * POST /api/upload (multipart/form-data, field "file")
 * Header wajib: Authorization: Bearer <access token Supabase>
 *
 * Binding & env yang dibutuhkan di Cloudflare Pages (lihat docs/R2_SETUP.md):
 * - PRODUCT_PHOTOS            : R2 bucket binding
 * - R2_PUBLIC_BASE_URL        : alamat publik bucket, mis. https://pub-xxxx.r2.dev
 * - NEXT_PUBLIC_SUPABASE_URL  : URL project Supabase (sudah ada untuk build)
 * - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : publishable key (sudah ada untuk build)
 *
 * Tidak ada secret di repo: token diverifikasi ke Supabase Auth, lalu peran
 * admin dicek dari tabel profiles memakai token pengguna itu sendiri (RLS).
 */

interface R2ObjectBody {
  httpEtag: string;
}
interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<R2ObjectBody | null>;
}
interface Env {
  PRODUCT_PHOTOS?: R2BucketLike;
  R2_PUBLIC_BASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
}

const MAX_BYTES = 5_000_000;
const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;

  if (!env.PRODUCT_PHOTOS || !env.R2_PUBLIC_BASE_URL) {
    return json({ error: "R2 belum dikonfigurasi (binding PRODUCT_PHOTOS / R2_PUBLIC_BASE_URL)." }, 501);
  }
  const supabaseUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!supabaseUrl || !publishableKey) {
    return json({ error: "Env Supabase belum tersedia di Pages Function." }, 501);
  }

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return json({ error: "Wajib login admin untuk unggah foto." }, 401);

  // Verifikasi token ke Supabase Auth.
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: publishableKey, authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return json({ error: "Sesi login tidak valid. Login ulang sebagai admin." }, 401);
  const user = (await userRes.json().catch(() => null)) as { id?: string } | null;
  if (!user?.id) return json({ error: "Sesi login tidak valid. Login ulang sebagai admin." }, 401);

  // Hanya admin: cek peran di profiles memakai token pengguna (dilindungi RLS).
  const profileRes = await fetch(
    `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
    { headers: { apikey: publishableKey, authorization: `Bearer ${token}` } },
  );
  const profiles = profileRes.ok
    ? ((await profileRes.json().catch(() => [])) as { role?: string }[])
    : [];
  if (profiles[0]?.role !== "admin") {
    return json({ error: "Hanya admin yang boleh unggah foto produk." }, 403);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Kirim file sebagai multipart/form-data field \"file\"." }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "Field \"file\" tidak ditemukan." }, 400);
  const ext = EXT_BY_TYPE[file.type];
  if (!ext) return json({ error: "File harus gambar (JPG, PNG, WebP, GIF, AVIF, atau SVG)." }, 400);
  if (file.size === 0) return json({ error: "File kosong." }, 400);
  if (file.size > MAX_BYTES) return json({ error: "Foto maksimal 5 MB." }, 413);

  const baseName = file.name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "foto";
  const random = Math.random().toString(36).slice(2, 10);
  const key = `produk/${Date.now()}-${random}-${baseName}.${ext}`;

  await env.PRODUCT_PHOTOS.put(key, await file.arrayBuffer(), {
    httpMetadata: {
      contentType: file.type,
      cacheControl: "public, max-age=31536000, immutable",
    },
  });

  const base = env.R2_PUBLIC_BASE_URL.trim().replace(/\/$/, "");
  const url = `${/^https?:\/\//i.test(base) ? base : `https://${base}`}/${key}`;
  return json({ url, key, via: "r2" });
}
