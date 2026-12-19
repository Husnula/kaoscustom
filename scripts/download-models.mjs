#!/usr/bin/env node
/**
 * Unduh model 3D pakaian (.glb) ke public/models/.
 *
 * Sumber: Mint (CC0 1.0) untuk semua model, termasuk tiga varian kerah
 * kaos lengan pendek (crew-neck, V-neck, Polo).
 *
 * Cara kerja: model Mint di-fetch dari halaman modelnya, cari URL GLB
 * langsung di HTML (field `glbUrl` / `contentUrl` JSON-LD / URL .glb).
 *
 * Pemakaian:
 *   node scripts/download-models.mjs           # skip file yang sudah ada
 *   node scripts/download-models.mjs --force   # unduh ulang semua
 *
 * Kegagalan satu model tidak menghentikan model lain; ringkasan di akhir.
 * File .glb ikut di-commit ke git (static export Cloudflare Pages);
 * setelah menjalankan script ini, commit file .glb baru/berubahnya.
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "models");
const FORCE = process.argv.includes("--force");

/** Daftar model: nama file tujuan -> halaman model Mint (CC0). */
const MODELS = [
  {
    file: "kaos-pendek.glb",
    label: "Kaos lengan pendek — White Crew Neck T-Shirt",
    page: "https://mint.gg/free-3d-models/white-crew-neck-t-shirt",
  },
  {
    file: "kaos-pendek-vneck.glb",
    label: "Kaos lengan pendek V-neck — V-Neck T-Shirt (Mint, CC0)",
    page: "https://mint.gg/free-3d-models/v-neck-t-shirt",
  },
  {
    file: "kaos-pendek-polo.glb",
    label: "Kaos lengan pendek Polo — White Polo Shirt (Mint, CC0)",
    page: "https://mint.gg/free-3d-models/white-polo-shirt",
  },
  {
    file: "kaos-panjang.glb",
    label: "Kaos lengan panjang — Long Sleeve T-Shirt",
    page: "https://mint.gg/free-3d-models/long-sleeve-t-shirt",
  },
  {
    file: "sweater.glb",
    label: "Sweater — Crewneck Sweatshirt",
    page: "https://mint.gg/free-3d-models/crewneck-sweatshirt",
  },
  {
    file: "hoodie.glb",
    label: "Hoodie — White Hoodie",
    page: "https://mint.gg/free-3d-models/white-hoodie",
  },
  {
    // Pendekatan kaos syar'i: tunik/kurti longgar panjang di atas lutut,
    // lengan panjang. Model syar'i khusus belum ada yang bebas lisensi;
    // ganti file ini bila aset commission sudah tersedia.
    file: "kaos-syari.glb",
    label: "Kaos syar'i (pendekatan tunik) — Women's Cotton Kurti",
    page: "https://mint.gg/free-3d-models/womens-cotton-kurti",
  },
];

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

/** Cari URL GLB langsung dari HTML halaman model Mint. */
function findGlbUrl(html) {
  // HTML Mint memuat payload RSC dengan kutip ter-escape (\"glbUrl\":\"...\")
  // dan JSON-LD biasa ("contentUrl":"..."). Normalkan dulu.
  const text = html.replace(/\\"/g, '"').replace(/\\\//g, "/");

  const patterns = [
    // 1) field glbUrl pada payload halaman (paling spesifik)
    /"glbUrl"\s*:\s*"(https?:\/\/[^"]+)"/,
    // 2) JSON-LD: encodingFormat model/gltf-binary + contentUrl
    /"encodingFormat"\s*:\s*"model\/gltf-binary"\s*,\s*"contentUrl"\s*:\s*"(https?:\/\/[^"]+)"/,
    /"contentUrl"\s*:\s*"(https?:\/\/[^"]+)"\s*,\s*"contentSize"/,
    // 3) <model-viewer src="...">
    /<model-viewer[^>]*\bsrc="(https?:\/\/[^"]+)"/,
    // 4) URL .glb apa pun
    /"(https?:\/\/[^"]+\.glb(?:\?[^"]*)?)"/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return null;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { "user-agent": UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} saat membuka ${url}`);
  return res.text();
}

async function downloadModel(model) {
  const dest = join(OUT_DIR, model.file);
  if (existsSync(dest) && !FORCE) {
    const kb = (statSync(dest).size / 1024).toFixed(0);
    console.log(`SKIP  ${model.file} sudah ada (${kb} KB) — pakai --force untuk unduh ulang`);
    return { file: model.file, status: "skip", bytes: statSync(dest).size };
  }

  const glbUrl = findGlbUrl(await fetchText(model.page));
  if (!glbUrl) {
    throw new Error(
      `URL GLB tidak ditemukan di halaman ${model.page} ` +
        `(struktur halaman Mint mungkin berubah; unduh manual dari halaman itu ` +
        `lalu simpan sebagai public/models/${model.file})`,
    );
  }

  const res = await fetch(glbUrl, { headers: { "user-agent": UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} saat mengunduh ${glbUrl}`);
  const buf = Buffer.from(await res.arrayBuffer());

  // Validasi magic bytes glTF binary ("glTF") agar tidak menyimpan halaman error.
  if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "glTF") {
    throw new Error(
      `File dari ${glbUrl} bukan GLB valid (${buf.length} byte, magic bukan "glTF")`,
    );
  }

  writeFileSync(dest, buf);
  console.log(
    `OK    ${model.file}  ${(buf.length / 1024 / 1024).toFixed(2)} MB  <- ${model.label}`,
  );
  return { file: model.file, status: "downloaded", bytes: buf.length };
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  console.log(`Mengunduh ${MODELS.length} model 3D ke public/models/${FORCE ? " (--force)" : ""}\n`);

  const results = [];
  for (const model of MODELS) {
    try {
      results.push(await downloadModel(model));
    } catch (err) {
      console.error(`GAGAL ${model.file}: ${err.message}`);
      results.push({ file: model.file, status: "failed", error: err.message });
    }
  }

  const ok = results.filter((r) => r.status !== "failed");
  const failed = results.filter((r) => r.status === "failed");
  console.log(
    `\nSelesai: ${ok.length}/${results.length} model tersedia` +
      (failed.length ? `, gagal: ${failed.map((r) => r.file).join(", ")}` : ""),
  );
  if (!failed.length) {
    // Re-bake zona ke GLB setelah unduh baru, agar atribut _ZONE ada untuk preview
    try {
      const { execSync } = require("child_process");
      execSync("node scripts/bake-zones.mjs --force", { stdio: "inherit" });
    } catch (e) {
      console.warn("Peringatan: gagal bake zona setelah download:", e.message);
    }
  }
  if (failed.length) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`Error tak terduga: ${err.stack || err.message}`);
  process.exitCode = 1;
});
