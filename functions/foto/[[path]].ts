/**
 * Pages Function: sajikan foto produk dari R2 lewat domain sendiri.
 *
 * GET /foto/<key>  mis. /foto/produk/123-abc-kaos.jpg
 *
 * Kenapa bukan alamat publik bucket (pub-xxxx.r2.dev)? Sebagian jaringan /
 * proxy menolak domain r2.dev (ERR_CONNECTION_REFUSED di browser) padahal
 * filenya ada. Lewat domain toko sendiri foto selalu bisa dibuka buyer,
 * dan bucket tidak perlu akses publik sama sekali.
 *
 * Binding yang dibutuhkan di Cloudflare Pages (lihat docs/R2_SETUP.md):
 * - PRODUCT_PHOTOS : R2 bucket binding
 *
 * Tanpa auth: foto produk memang publik. Hanya GET/HEAD.
 */

interface R2ObjectBodyLike {
  body: ReadableStream | null;
  httpEtag: string;
  size: number;
  httpMetadata?: { contentType?: string; cacheControl?: string };
}
interface R2BucketLike {
  get(key: string): Promise<R2ObjectBodyLike | null>;
}
interface Env {
  PRODUCT_PHOTOS?: R2BucketLike;
}

const CACHE = "public, max-age=31536000, immutable";

async function serve(context: {
  request: Request;
  env: Env;
  params: { path?: string | string[] };
}): Promise<Response> {
  const { request, env, params } = context;
  if (!env.PRODUCT_PHOTOS) {
    return new Response("Penyimpanan foto belum dikonfigurasi.", { status: 501 });
  }

  const segments = (Array.isArray(params.path) ? params.path : [params.path ?? ""])
    .flatMap((s) => String(s).split("/"))
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
  // Tolak path traversal; key foto selalu di bawah prefix seperti produk/.
  if (!segments.length || segments.some((s) => s === "." || s === "..")) {
    return new Response("Foto tidak ditemukan.", { status: 404 });
  }
  const key = segments.join("/");

  const object = await env.PRODUCT_PHOTOS.get(key);
  if (!object) return new Response("Foto tidak ditemukan.", { status: 404 });

  const headers = new Headers();
  headers.set("content-type", object.httpMetadata?.contentType ?? "application/octet-stream");
  headers.set("cache-control", object.httpMetadata?.cacheControl ?? CACHE);
  headers.set("etag", object.httpEtag);
  if (object.size) headers.set("content-length", String(object.size));

  if (request.headers.get("if-none-match") === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}

export const onRequestGet = serve;
export const onRequestHead = serve;
