#!/usr/bin/env node
/**
 * Bake zona warna pakaian ke atribut vertex `_ZONE` di GLB.
 *
 * Model Mint CC0 berupa satu mesh satu material tanpa informasi zona.
 * Mengklasifikasikan zona di fragment shader dari posisi lokal (x/y/z)
 * membuat batas zona meleset dan bergradasi (warna kerah Polo tumpah ke
 * dada, lengan meleber ke bahu, manset tidak rata). Script ini
 * mengklasifikasikan zona SEKALI di sini secara offline, lalu menyimpan ID
 * zona per vertex (0 = badan, 1 = lengan, 2 = kerah/hood, 3 = manset/hem/
 * kantong) sebagai atribut kustom glTF `_ZONE`.
 *
 * Segitiga yang terdampak batas zona (mis. armhole lengan, bibir kerah)
 * dipecah tepat di titik batas (dicari dengan bisection pada klasifikasi
 * vertex), vertex baru diinterpolasi (posisi, normal, UV), sehingga batas
 * zona mulus dan tegas mengikuti lengkung, tanpa gradasi. Bagian yang memang geometri terpisah
 * (kerah/flap Polo, hood, tali hoodie) dikenali lewat patch crease.
 *
 * Pemakaian:
 *   node scripts/bake-zones.mjs                  # bake semua model di public/models
 *   node scripts/bake-zones.mjs --force          # bake ulang walau sudah ada _ZONE
 *   node scripts/bake-zones.mjs --out-dir <dir>  # tulis hasil ke folder lain (preview)
 *   node scripts/bake-zones.mjs file.glb ...     # hanya file tertentu
 *
 * Script ini idempoten: file yang sudah punya `_ZONE` dilewati kecuali --force.
 * Model kaos-syari.glb ikut di-bake untuk kelengkapan, tetapi aplikasi kini
 * memakai kaos-panjang.glb yang di-reshape + kerah mandarin (GarmentPreview).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODELS_DIR = join(ROOT, "public", "models");

const FILES = [
  "kaos-pendek.glb",
  "kaos-pendek-vneck.glb",
  "kaos-pendek-polo.glb",
  "kaos-panjang.glb",
  "sweater.glb",
  "hoodie.glb",
  "kaos-syari.glb",
];

const ZONE = { BODY: 0, SLEEVE: 1, COLLAR: 2, CUFF: 3 };
const CREASE_THRESHOLD_DEG = 15;
const WELD_TOL = 5e-4;

/* ----------------------------- util geometri ----------------------------- */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const clamp01 = (v) => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * clamp01(t);

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function normalize(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

/** Interpolasi linear polyline [[y, x], ...] yang terurut naik berdasarkan y. */
function curveAt(y, pts) {
  if (y <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (y >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i++) {
    if (y <= pts[i][0]) {
      const [y0, x0] = pts[i - 1];
      const [y1, x1] = pts[i];
      return lerp(x0, x1, (y - y0) / (y1 - y0));
    }
  }
  return last[1];
}

/**
 * Ellipse bukaan leher miring (crew): sumbu x = lebar bahu, sumbu kedua
 * sepanjang garis tengah miring dari tepi depan (dada) ke tepi belakang.
 * Parameter di-fit dari edge tajam bibir leher tiap model Mint.
 * Mengembalikan radius ternormalisasi: 1 = bibir lubang leher.
 */
function neckRho(p, cfg) {
  const [x, y, z] = p;
  const { cx, cy, cz, halfLen, ty, tz } = cfg;
  const u = x / cx;
  const w = ((y - cy) * ty + (z - cz) * tz) / halfLen;
  return Math.hypot(u, w);
}

/**
 * Field bertanda untuk pita kerah: positif di dalam annulus rLo..rHi
 * (koordinat w sepanjang sumbu leher) DAN di dekat bidang bukaan
 * (koordinat t tegak lurus sumbu, rentang tLo..tHi). Tanpa batas t, pita
 * meluber jauh ke bawah punggung karena permukaan punggung sejajar sumbu.
 */
function bandField(p, cfg, rLo = 0.84, rHi = 1.18, tLo = -0.075, tHi = 0.085) {
  const [x, y, z] = p;
  const { cx, cy, cz, halfLen, ty, tz } = cfg;
  const dy = y - cy, dz = z - cz;
  const rho = Math.hypot(x / cx, (dy * ty + dz * tz) / halfLen);
  const t = dy * -tz + dz * ty;
  return Math.min(rho - rLo, rHi - rho, t - tLo, tHi - t);
}

/**
 * Tinggi tepi bawah hem sebagai fungsi |x| dan z. Model Mint tidak simetris
 * depan-belakang: tepi bawah punggung lebih rendah ~0,07 daripada depan.
 * frontPts/backPts: [[|x|, y], ...] terurut naik |x|.
 */
function hemEdgeY(p, frontPts, backPts) {
  const ax = Math.abs(p[0]);
  const s = clamp01((p[2] + 0.1) / 0.2);
  return lerp(curveAt(ax, backPts), curveAt(ax, frontPts), s);
}

const NECK_CREW = { cx: 0.225, cy: 0.856, cz: -0.068, halfLen: 0.2, ty: 0.335, tz: -0.942 };
const NECK_SWEATER = { cx: 0.213, cy: 0.866, cz: -0.0375, halfLen: 0.191, ty: 0.404, tz: -0.914 };
const NECK_LONG = { cx: 0.213, cy: 0.8535, cz: -0.035, halfLen: 0.176, ty: 0.474, tz: -0.88 };
const NECK_VNECK = { cx: 0.21, cy: 0.92, cz: -0.06, halfLen: 0.112, ty: 0.24, tz: -0.97 };
const NECK_SYARI = { cx: 0.16, cy: 0.76, cz: 0.0355, halfLen: 0.2405, ty: 0.79, tz: -0.613 };

// Tepi bawah hem per |x|: [|x|, y], terurut naik |x|.
const HEM_W = 0.06;
const CREW_HEM_FRONT = [[0, -0.858], [0.1, -0.86], [0.2, -0.874], [0.3, -0.895], [0.4, -0.924], [0.5, -0.93]];
const CREW_HEM_BACK = [[0, -0.957], [0.1, -0.957], [0.2, -0.958], [0.3, -0.957], [0.4, -0.954], [0.5, -0.937]];
const VNECK_HEM_FRONT = [[0, -0.884], [0.1, -0.886], [0.2, -0.889], [0.3, -0.894], [0.4, -0.914], [0.47, -0.93]];
const VNECK_HEM_BACK = [[0, -0.96], [0.1, -0.96], [0.2, -0.96], [0.3, -0.955], [0.4, -0.944], [0.47, -0.93]];
const LONG_HEM_FRONT = [[0, -0.868], [0.1, -0.867], [0.2, -0.869], [0.3, -0.874], [0.4, -0.886], [0.48, -0.91]];
const LONG_HEM_BACK = [[0, -0.951], [0.1, -0.95], [0.2, -0.947], [0.3, -0.94], [0.4, -0.924], [0.48, -0.9]];

/* -------------------------------- GLB I/O -------------------------------- */

const COMPONENT_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function parseGlb(buf) {
  if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "glTF") {
    throw new Error("Bukan file GLB valid (magic bytes bukan glTF)");
  }
  let offset = 12;
  let json = null;
  let bin = Buffer.alloc(0);
  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32LE(offset);
    const type = buf.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (type === 0x4e4f534a) json = JSON.parse(buf.subarray(start, start + length).toString("utf8"));
    else if (type === 0x004e4942) bin = buf.subarray(start, start + length);
    offset = start + length;
  }
  if (!json) throw new Error("Chunk JSON tidak ditemukan di GLB");
  return { json, bin };
}

function readAccessor(json, bin, accessorIndex) {
  const acc = json.accessors[accessorIndex];
  const view = json.bufferViews[acc.bufferView];
  const itemSize = TYPE_COUNT[acc.type];
  const compSize = COMPONENT_SIZE[acc.componentType];
  const stride = view.byteStride || itemSize * compSize;
  const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Array(acc.count);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (let i = 0; i < acc.count; i++) {
    const row = itemSize === 1 ? 0 : new Array(itemSize);
    for (let c = 0; c < itemSize; c++) {
      const o = base + i * stride + c * compSize;
      let v;
      if (acc.componentType === 5126) v = dv.getFloat32(o, true);
      else if (acc.componentType === 5125) v = dv.getUint32(o, true);
      else if (acc.componentType === 5123) v = dv.getUint16(o, true);
      else if (acc.componentType === 5122) v = dv.getInt16(o, true);
      else if (acc.componentType === 5121) v = dv.getUint8(o);
      else if (acc.componentType === 5120) v = dv.getInt8(o);
      else throw new Error(`componentType ${acc.componentType} tidak didukung`);
      if (itemSize === 1) { out[i] = v; break; }
      row[c] = v;
    }
    if (itemSize > 1) out[i] = row;
  }
  return out;
}

function writeGlb(json, bin) {
  const jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const jsonChunk = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binPad = (4 - (bin.length % 4)) % 4;
  const binChunk = Buffer.concat([bin, Buffer.alloc(binPad, 0x00)]);
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
  const out = Buffer.alloc(total);
  out.write("glTF", 0, "ascii");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonChunk.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(out, 20);
  const binStart = 20 + jsonChunk.length;
  out.writeUInt32LE(binChunk.length, binStart);
  out.writeUInt32LE(0x004e4942, binStart + 4);
  binChunk.copy(out, binStart + 8);
  return out;
}

/* --------------------------- analisis segitiga --------------------------- */

export function analyzePrimitive(pos, idx) {
  const vertexCount = pos.length;
  const triCount = Math.floor(idx.length / 3);
  // weld posisi untuk adjacency mesh (vertex hasil split UV/normal disatukan)
  const weldMap = new Map();
  const weldOf = new Int32Array(vertexCount);
  const wpos = [];
  for (let i = 0; i < vertexCount; i++) {
    const p = pos[i];
    const key = `${Math.round(p[0] / WELD_TOL)},${Math.round(p[1] / WELD_TOL)},${Math.round(p[2] / WELD_TOL)}`;
    let id = weldMap.get(key);
    if (id === undefined) { id = wpos.length; weldMap.set(key, id); wpos.push(p); }
    weldOf[i] = id;
  }
  const tris = new Array(triCount);
  const edgeMap = new Map();
  for (let t = 0; t < triCount; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const pa = pos[a], pb = pos[b], pc = pos[c];
    const cr = cross(sub(pb, pa), sub(pc, pa));
    const area = len(cr) / 2;
    const normal = normalize(cr);
    const centroid = [(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3];
    const w = [weldOf[a], weldOf[b], weldOf[c]];
    const degenerate = w[0] === w[1] || w[1] === w[2] || w[0] === w[2] || area < 1e-12;
    tris[t] = { t, idx: [a, b, c], w, pos: [pa, pb, pc], area, normal, centroid, degenerate };
    if (degenerate) continue;
    for (let k = 0; k < 3; k++) {
      const u = w[k], v = w[(k + 1) % 3];
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      let list = edgeMap.get(key);
      if (!list) { list = []; edgeMap.set(key, list); }
      list.push(t);
    }
  }
  // komponen patch dipisah oleh crease (sudut dihedral >= CREASE_THRESHOLD_DEG)
  const parent = new Int32Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const cosThresh = Math.cos((CREASE_THRESHOLD_DEG * Math.PI) / 180);
  for (const list of edgeMap.values()) {
    if (list.length !== 2) continue;
    const t0 = tris[list[0]], t1 = tris[list[1]];
    if (dot(t0.normal, t1.normal) > cosThresh) {
      const a = find(list[0]), b = find(list[1]);
      if (a !== b) parent[a] = b;
    }
  }
  const patchMap = new Map();
  for (let t = 0; t < triCount; t++) {
    const root = find(t);
    let info = patchMap.get(root);
    if (!info) {
      info = {
        root, tris: [],
        area: 0,
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
        sum: [0, 0, 0], sumW: 0,
      };
      patchMap.set(root, info);
    }
    const tri = tris[t];
    info.tris.push(t);
    info.area += tri.area;
    for (let k = 0; k < 3; k++) {
      const p = tri.pos[k];
      if (p[0] < info.min[0]) info.min[0] = p[0];
      if (p[1] < info.min[1]) info.min[1] = p[1];
      if (p[2] < info.min[2]) info.min[2] = p[2];
      if (p[0] > info.max[0]) info.max[0] = p[0];
      if (p[1] > info.max[1]) info.max[1] = p[1];
      if (p[2] > info.max[2]) info.max[2] = p[2];
    }
    const w = Math.max(tri.area, 1e-9);
    info.sum[0] += tri.centroid[0] * w;
    info.sum[1] += tri.centroid[1] * w;
    info.sum[2] += tri.centroid[2] * w;
    info.sumW += w;
    tri.patch = info;
  }
  for (const info of patchMap.values()) {
    info.centroid = [info.sum[0] / info.sumW, info.sum[1] / info.sumW, info.sum[2] / info.sumW];
    info.maxAbsX = Math.max(-info.min[0], info.max[0]);
    info.maxAbsZ = Math.max(-info.min[2], info.max[2]);
  }
  return { tris, patches: [...patchMap.values()] };
}

/* ------------------------------ spesifikasi ------------------------------ */
/*
 * Aturan per model diturunkan dari geometri aset Mint (koordinat lokal
 * y ±0,95; depan = +z). Klasifikasi dilakukan per VERTEX lalu segitiga yang
 * terdampak batas dipecah (mesh cutting) supaya tepi zona tegas & halus.
 * Patch crease hanya dipakai untuk bagian yang memang geometri lepas
 * (kerah/flap Polo, hood + tali hoodie).
 */

/** Zona berdasarkan posisi vertex. */
function sleeveCustom(p, pts) {
  // true bila di luar garis armhole (batas badan-lengan)
  return Math.abs(p[0]) > curveAt(p[1], pts);
}

const SPECS = {
  /* ============================== POLO ============================== */
  "kaos-pendek-polo.glb": () => ({
    patchZone(p) {
      // Kerah: semua patch geometri lepas di area leher (band dalam, band
      // luar + flap, potongan kecil lipatan). Kancing/placket di tengah
      // depan (|x| < 0,05; y < 0,725; z > 0,11) bukan kerah.
      if (p.area < 1 && p.centroid[1] > 0.62 && p.maxAbsX < 0.25) {
        if (p.maxAbsX < 0.05 && p.centroid[1] < 0.725 && p.centroid[2] > 0.11) return null;
        return ZONE.COLLAR;
      }
      return null;
    },
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      // Hem bawah lurus mengikuti jahitan hem y ≈ -0,84.
      if (y < -0.84) return ZONE.CUFF;
      // Armhole: bahu (0,325; 0,80) -> ketiak (0,445; 0,22).
      const armhole = [
        [0.22, 0.445],
        [0.80, 0.325],
      ];
      if (y > -0.01 && sleeveCustom(p, armhole)) {
        // Manset lengan pendek: pita sejajar bukaan lengan dari (0,45; 0,04)
        // ke (0,72; 0,25), termasuk sisi dalam bukaan.
        const openY = 0.04 + ((0.25 - 0.04) / (0.72 - 0.45)) * (ax - 0.45);
        if (y < openY + 0.075) return ZONE.CUFF;
        return ZONE.SLEEVE;
      }
      return ZONE.BODY;
    },
  }),

  /* ============================ CREW NECK ============================ */
  "kaos-pendek.glb": () => ({
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      // Rib kerah crew: pita (annulus) di sekeliling bibir bukaan leher.
      if (y > 0.70 && bandField(p, NECK_CREW) > 0) return ZONE.COLLAR;
      // Armhole: bahu (0,80; 0,40) -> ketiak (0,22; 0,48), lalu turun
      // hampir tegak di x ≈ 0,52 di bawah ketiak. Di bawah y ≈ 0,02 tidak
      // ada lengan (ujung bawah bukaan lengan di y ≈ 0,05..0,13).
      const armhole = [
        [0.0, 0.525],
        [0.11, 0.525],
        [0.16, 0.51],
        [0.22, 0.48],
        [0.80, 0.40],
        [0.86, 0.46],
      ];
      if (y > 0.02 && sleeveCustom(p, armhole)) {
        // Manset lengan pendek: pita sejajar bukaan lengan.
        // Sumbu: t = 0,468*ax - 0,884*y; bukaan di t ≈ 0,23.
        const t = 0.468 * ax - 0.884 * y;
        if (t > 0.185) return ZONE.CUFF;
        return ZONE.SLEEVE;
      }
      // Hem bawah: pita setinggi tetap di atas lengkung tepi bawah.
      const hemCut = hemEdgeY(p, CREW_HEM_FRONT, CREW_HEM_BACK) + HEM_W;
      if (y < hemCut) return ZONE.CUFF;
      return ZONE.BODY;
    },
  }),

  /* ============================== V-NECK ============================== */
  "kaos-pendek-vneck.glb": () => ({
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      // Pita V di depan: garis sisi leher (±0,183; 0,875) -> ujung V
      // (0; 0,688), lalu naik ke sisi leher atas (±0,205; 0,94).
      if (z > 0.0 && y > 0.665 && y < 0.95) {
        const vline = y <= 0.875
          ? 0.183 * ((y - 0.688) / (0.875 - 0.688))
          : lerp(0.183, 0.205, (y - 0.875) / (0.94 - 0.875));
        if (Math.abs(ax - vline) < 0.03) return ZONE.COLLAR;
      }
      // Pita leher belakang (V depan sudah ditangani pita V di atas).
      if (y > 0.74 && z < 0.03 && bandField(p, NECK_VNECK) > 0) return ZONE.COLLAR;
      // Armhole: bahu (0,38; 0,80) -> ketiak (0,47; 0,28); bawah ketiak
      // batas x ≈ 0,51.
      const armhole = [
        [-0.5, 0.51],
        [0.28, 0.47],
        [0.80, 0.38],
        [0.86, 0.45],
      ];
      if (y > 0.0 && sleeveCustom(p, armhole)) {
        // Manset lengan pendek sejajar bukaan lengan (bukaan di t ≈ 0,155).
        const t = 0.468 * ax - 0.884 * y;
        if (t > 0.105) return ZONE.CUFF;
        return ZONE.SLEEVE;
      }
      const hemCut = hemEdgeY(p, VNECK_HEM_FRONT, VNECK_HEM_BACK) + HEM_W;
      if (y < hemCut) return ZONE.CUFF;
      return ZONE.BODY;
    },
  }),

  /* ========================== KAOS LENGAN PANJANG ========================== */
  "kaos-panjang.glb": () => ({
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      // Kerah rib crew: pita di sekeliling bibir bukaan leher.
      if (y > 0.70 && bandField(p, NECK_LONG) > 0) return ZONE.COLLAR;
      // Armhole: bahu (0,34; 0,84) -> ketiak (0,46; 0,34); di bawah ketiak
      // lengan menggantung dengan celah di x ≈ 0,48.
      const armhole = [
        [0.34, 0.46],
        [0.78, 0.37],
        [0.84, 0.34],
        [0.88, 0.30],
        [0.90, 0.55],
      ];
      const sleeve = y < 0.90 && sleeveCustom(p, armhole);
      if (sleeve) {
        if (y < -0.745) return ZONE.CUFF; // rib manset
        return ZONE.SLEEVE;
      }
      // Hem bawah body: pita setinggi tetap di atas lengkung tepi bawah.
      const hemCut = hemEdgeY(p, LONG_HEM_FRONT, LONG_HEM_BACK) + HEM_W;
      if (y < hemCut) return ZONE.CUFF;
      return ZONE.BODY;
    },
  }),

  /* ============================== SWEATER ============================== */
  "sweater.glb": () => ({
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      if (y > 0.70 && bandField(p, NECK_SWEATER) > 0) return ZONE.COLLAR;
      // Armhole: bahu (0,40; 0,82) -> ketiak (0,50; 0,10); di bawah ketiak
      // batas x ≈ 0,53.
      const armhole = [
        [-0.95, 0.535],
        [0.10, 0.50],
        [0.82, 0.40],
        [0.88, 0.30],
      ];
      if (y < 0.88 && sleeveCustom(p, armhole)) {
        if (y < -0.755) return ZONE.CUFF; // rib manset
        return ZONE.SLEEVE;
      }
      if (y < -0.68) return ZONE.CUFF; // rib hem
      return ZONE.BODY;
    },
  }),

  /* ============================== HOODIE ============================== */
  "hoodie.glb": () => ({
    patchZone(p) {
      // Hood + rim: patch terpisah di area kepala/leher atas.
      if (p.area < 1 && p.centroid[1] > 0.62 && p.maxAbsX < 0.37) return ZONE.COLLAR;
      // Tali hoodie: dua pita tipis di depan dada (terpecah jadi banyak
      // patch kecil karena lipatan; ambil semua patch kecil di area tali).
      const axC = Math.abs(p.centroid[0]);
      if (
        axC > 0.045 && axC < 0.17 &&
        p.centroid[1] > 0.02 && p.centroid[1] < 0.78 &&
        p.centroid[2] > 0.12 && p.area < 0.03
      ) return ZONE.COLLAR;
      return null;
    },
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      // Hood: area atas dekat kepala yang menyatu di patch utama.
      if (y > 0.64 && ax < 0.36 && z < 0.18) return ZONE.COLLAR;
      // Armhole: bahu (0,34; 0,66) -> ketiak (0,47; 0,02); bawah ketiak
      // batas x ≈ 0,47.
      const armhole = [
        [-0.95, 0.47],
        [0.02, 0.47],
        [0.66, 0.34],
        [0.72, 0.40],
      ];
      const sleeve = y < 0.72 && sleeveCustom(p, armhole);
      if (sleeve) {
        if (y < -0.795) return ZONE.CUFF; // rib manset
        return ZONE.SLEEVE;
      }
      if (y < -0.685) return ZONE.CUFF; // rib hem
      // Kantong kangaroo depan: trapesium permukaan depan.
      if (z > 0.12 && y > -0.69 && y < -0.32) {
        const hw = lerp(0.24, 0.33, (-0.32 - y) / 0.37);
        if (ax < hw) return ZONE.CUFF;
      }
      return ZONE.BODY;
    },
  }),

  /* ============================ KAOS SYARI ============================ */
  "kaos-syari.glb": () => ({
    vertexZone(p) {
      const [x, y, z] = p;
      const ax = Math.abs(x);
      if (y > 0.55 && bandField(p, NECK_SYARI) > 0) return ZONE.COLLAR;
      const armhole = [
        [0.0, 0.34],
        [0.78, 0.24],
        [0.84, 0.20],
        [0.9, 0.4],
      ];
      if (y < 0.9 && sleeveCustom(p, armhole)) {
        if (y < -0.76) return ZONE.CUFF;
        return ZONE.SLEEVE;
      }
      if (y < -0.88) return ZONE.CUFF;
      return ZONE.BODY;
    },
  }),
};

/* --------------------------------- bake --------------------------------- */

function lerpPos(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Cari parameter t (0..1) di tepi A-B tempat klasifikasi vertex berubah
 * dari za ke zb. Memakai bisection langsung pada predikat vertexZone
 * (bukan interpolasi field linear) supaya akurat untuk batas lengkung
 * seperti annulus kerah. Arah tepi dikanonikalisasi agar perhitungan dari
 * kedua segitiga bertetangga menghasilkan t yang identik.
 */
function edgeCrossT(spec, pa, pb, za, zb) {
  const swap = pa[0] > pb[0] || (pa[0] === pb[0] && (pa[1] > pb[1] || (pa[1] === pb[1] && pa[2] > pb[2])));
  const a = swap ? pb : pa, b = swap ? pa : pb;
  const zStart = swap ? zb : za;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (spec.vertexZone(lerpPos(a, b, mid)) === zStart) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) / 2;
  return swap ? 1 - t : t;
}

function bakePrimitiveGeometry(prim, json, bin, spec) {
  const attrNames = Object.keys(prim.attributes);
  const attrData = {};
  for (const name of attrNames) {
    const acc = json.accessors[prim.attributes[name]];
    attrData[name] = {
      values: readAccessor(json, bin, prim.attributes[name]),
      componentType: acc.componentType,
      type: acc.type,
      normalized: acc.normalized,
      itemSize: TYPE_COUNT[acc.type],
    };
  }
  const idx = readAccessor(json, bin, prim.indices);
  const pos = attrData.POSITION.values;
  const ctx = spec.patchZone ? analyzePrimitive(pos, idx) : null;
  const tris = ctx ? ctx.tris : null;
  const triCount = Math.floor(idx.length / 3);
  const zCache = new Int8Array(pos.length).fill(-1);
  const vertexZone = (orig) => {
    if (zCache[orig] < 0) zCache[orig] = spec.vertexZone(pos[orig]);
    return zCache[orig];
  };

  // daftar vertex output (indeks vertex asli atau hasil interpolasi tepi)
  const outOrig = []; // {kind:"orig", orig} | {kind:"edge", a, b, t}
  const outZone = [];
  const outMap = new Map();
  const outIdx = [];

  const allocOrig = (orig, z) => {
    const key = `v${orig}_${z}`;
    let ni = outMap.get(key);
    if (ni === undefined) {
      ni = outOrig.length;
      outMap.set(key, ni);
      outOrig.push({ kind: "orig", orig });
      outZone.push(z);
    }
    return ni;
  };
  const allocEdge = (from, to, tFrom, z) => {
    // normalisasi ke arah vertex asli kecil -> besar supaya tepi bersama
    // antar segitiga memakai titik potong yang sama
    const lo = Math.min(from, to), hi = Math.max(from, to);
    const t = Math.round((from === lo ? tFrom : 1 - tFrom) * 10000) / 10000;
    const key = `e${lo}_${hi}_${t}_${z}`;
    let ni = outMap.get(key);
    if (ni === undefined) {
      ni = outOrig.length;
      outMap.set(key, ni);
      outOrig.push({ kind: "edge", a: lo, b: hi, t });
      outZone.push(z);
    }
    return ni;
  };
  const cutPoint = (za, zb, from, to, zTarget) => {
    const t = edgeCrossT(spec, pos[from], pos[to], vertexZone(from), vertexZone(to));
    return allocEdge(from, to, t, zTarget);
  };

  const emitTri = (a, b, c, z) => {
    outIdx.push(a, b, c);
  };
  const emitPoly = (verts, z) => {
    // fan triangulasi; pertahankan winding
    for (let k = 1; k + 1 < verts.length; k++) emitTri(verts[0], verts[k], verts[k + 1], z);
  };

  let cutTris = 0;
  for (let t = 0; t < triCount; t++) {
    const oa = idx[t * 3], ob = idx[t * 3 + 1], oc = idx[t * 3 + 2];
    const origs = [oa, ob, oc];

    // 1) override patch utuh
    let pz = null;
    if (spec.patchZone && !tris[t].degenerate) pz = spec.patchZone(tris[t].patch, tris[t]);
    if (pz !== null && pz !== undefined) {
      emitTri(allocOrig(oa, pz), allocOrig(ob, pz), allocOrig(oc, pz), pz);
      continue;
    }

    // 2) klasifikasi per vertex
    const zv = [vertexZone(oa), vertexZone(ob), vertexZone(oc)];
    if (zv[0] === zv[1] && zv[1] === zv[2]) {
      const z = zv[0];
      emitTri(allocOrig(oa, z), allocOrig(ob, z), allocOrig(oc, z), z);
      continue;
    }

    // 3) segitiga terpotong batas zona -> pecah di titik potong tepi
    cutTris++;
    const uniq = [...new Set(zv)];
    if (uniq.length === 2) {
      let m = 0;
      if (zv[0] === zv[1]) m = 2;
      else if (zv[0] === zv[2]) m = 1;
      // vertex dalam urutan winding asli: (m, n1, n2) tetap CCW
      const n1 = (m + 1) % 3, n2 = (m + 2) % 3;
      const zm = zv[m], zn = zv[n1];
      const vm = allocOrig(origs[m], zm);
      const vn1 = allocOrig(origs[n1], zn);
      const vn2 = allocOrig(origs[n2], zn);
      // titik potong pada tepi m-n1 dan m-n2
      const p1 = cutPoint(zm, zn, origs[m], origs[n1], zm);
      const p2 = cutPoint(zm, zn, origs[m], origs[n2], zm);
      const q1 = cutPoint(zm, zn, origs[m], origs[n1], zn);
      const q2 = cutPoint(zm, zn, origs[m], origs[n2], zn);
      emitTri(vm, p1, p2, zm);
      emitPoly([vn1, vn2, q2, q1], zn);
    } else {
      // 3 zona berbeda dalam satu segitiga: pecah sudut-sudut + tengah
      const v0 = allocOrig(origs[0], zv[0]);
      const v1 = allocOrig(origs[1], zv[1]);
      const v2 = allocOrig(origs[2], zv[2]);
      const e01a = cutPoint(zv[0], zv[1], origs[0], origs[1], zv[0]);
      const e01b = cutPoint(zv[0], zv[1], origs[0], origs[1], zv[1]);
      const e12b = cutPoint(zv[1], zv[2], origs[1], origs[2], zv[1]);
      const e12c = cutPoint(zv[1], zv[2], origs[1], origs[2], zv[2]);
      const e20c = cutPoint(zv[2], zv[0], origs[2], origs[0], zv[2]);
      const e20a = cutPoint(zv[2], zv[0], origs[2], origs[0], zv[0]);
      emitTri(v0, e01a, e20a, zv[0]);
      emitTri(v1, e12b, e01b, zv[1]);
      emitTri(v2, e20c, e12c, zv[2]);
      const c = [
        (pos[oa][0] + pos[ob][0] + pos[oc][0]) / 3,
        (pos[oa][1] + pos[ob][1] + pos[oc][1]) / 3,
        (pos[oa][2] + pos[ob][2] + pos[oc][2]) / 3,
      ];
      const zc = spec.vertexZone(c);
      outOrig.push({ kind: "centroid", verts: [oa, ob, oc] });
      outZone.push(zc);
      // tepi tengah memakai titik potong (proyeksi) dengan zona tengah
      const mc01 = cutPoint(vertexZone(oa), vertexZone(ob), origs[0], origs[1], zc);
      const mc12 = cutPoint(vertexZone(ob), vertexZone(oc), origs[1], origs[2], zc);
      const mc20 = cutPoint(vertexZone(oc), vertexZone(oa), origs[2], origs[0], zc);
      emitTri(mc01, mc12, mc20, zc);
    }
  }

  // susun atribut output
  const newCount = outOrig.length;
  const newAttrs = {};
  for (const name of attrNames) {
    const attr = attrData[name];
    const itemSize = attr.itemSize;
    const compSize = COMPONENT_SIZE[attr.componentType];
    const out = Buffer.alloc(newCount * itemSize * compSize);
    const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
    const put = (ni, row) => {
      const vals = itemSize === 1 ? [row] : row;
      for (let c = 0; c < itemSize; c++) {
        const v = vals[c];
        const o = (ni * itemSize + c) * compSize;
        if (attr.componentType === 5126) dv.setFloat32(o, v, true);
        else if (attr.componentType === 5125) dv.setUint32(o, Math.round(v), true);
        else if (attr.componentType === 5123) dv.setUint16(o, Math.round(v), true);
        else if (attr.componentType === 5122) dv.setInt16(o, Math.round(v), true);
        else if (attr.componentType === 5121) dv.setUint8(o, clamp(Math.round(v), 0, 255));
        else if (attr.componentType === 5120) dv.setInt8(o, clamp(Math.round(v), -128, 127));
      }
    };
    for (let ni = 0; ni < newCount; ni++) {
      const entry = outOrig[ni];
      if (entry.kind === "orig") {
        put(ni, attr.values[entry.orig]);
      } else if (entry.kind === "edge") {
        const va = attr.values[entry.a], vb = attr.values[entry.b];
        let row;
        if (itemSize === 1) row = lerp(va, vb, entry.t);
        else {
          row = new Array(itemSize);
          for (let c = 0; c < itemSize; c++) row[c] = lerp(va[c], vb[c], entry.t);
          if (name === "NORMAL") {
            const l = Math.hypot(...row) || 1;
            row = row.map((v) => v / l);
          }
        }
        put(ni, row);
      } else {
        // centroid
        const [a, b, c] = entry.verts;
        let row;
        if (itemSize === 1) row = (attr.values[a] + attr.values[b] + attr.values[c]) / 3;
        else {
          row = new Array(itemSize);
          for (let k = 0; k < itemSize; k++) row[k] = (attr.values[a][k] + attr.values[b][k] + attr.values[c][k]) / 3;
          if (name === "NORMAL") {
            const l = Math.hypot(...row) || 1;
            row = row.map((v) => v / l);
          }
        }
        put(ni, row);
      }
    }
    newAttrs[name] = { data: out, componentType: attr.componentType, type: attr.type, normalized: !!attr.normalized, itemSize, count: newCount };
  }
  // atribut zona: FLOAT SCALAR
  const zoneBuf = Buffer.alloc(newCount * 4);
  for (let i = 0; i < newCount; i++) zoneBuf.writeFloatLE(outZone[i], i * 4);
  newAttrs._ZONE = { data: zoneBuf, componentType: 5126, type: "SCALAR", normalized: false, itemSize: 1, count: newCount };

  // index
  const indexComponentType = newCount <= 65535 ? 5123 : 5125;
  const indexCompSize = COMPONENT_SIZE[indexComponentType];
  const indexBuf = Buffer.alloc(outIdx.length * indexCompSize);
  for (let i = 0; i < outIdx.length; i++) {
    if (indexComponentType === 5123) indexBuf.writeUInt16LE(outIdx[i], i * 2);
    else indexBuf.writeUInt32LE(outIdx[i], i * 4);
  }
  return {
    newAttrs,
    index: { data: indexBuf, componentType: indexComponentType, type: "SCALAR", normalized: false, itemSize: 1, count: outIdx.length },
    stats: {
      oldVerts: pos.length,
      newVerts: newCount,
      tris: triCount,
      outTris: outIdx.length / 3,
      cutTris,
      zones: countZones(outZone),
    },
  };
}

function countZones(newZone) {
  const c = [0, 0, 0, 0];
  for (const z of newZone) c[z]++;
  return c;
}

export function bakeGlbZones(inputFile, outputFile = inputFile, { force = false } = {}) {
  const name = basename(inputFile);
  const specFactory = SPECS[name];
  if (!specFactory) return { skipped: true, reason: `tidak ada spesifikasi zona untuk ${name}` };
  const buf = readFileSync(inputFile);
  const { json: srcJson, bin: srcBin } = parseGlb(buf);
  const firstPrim = srcJson.meshes?.[0]?.primitives?.[0];
  if (!force && firstPrim?.attributes?._ZONE !== undefined) {
    return { skipped: true, reason: "sudah punya atribut _ZONE" };
  }
  const spec = specFactory();

  const json = JSON.parse(JSON.stringify(srcJson));
  const chunks = [];
  let offset = 0;
  const pushView = (data, target) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    const byteOffset = offset;
    chunks.push(data); offset += data.length;
    const view = { buffer: 0, byteOffset, byteLength: data.length };
    if (target) view.target = target;
    json.bufferViews.push(view);
    return json.bufferViews.length - 1;
  };
  json.bufferViews = [];
  json.accessors = [];

  // 1) salin bufferView gambar apa adanya
  for (const img of json.images ?? []) {
    if (img.bufferView === undefined) continue;
    const oldView = srcJson.bufferViews[img.bufferView];
    const start = oldView.byteOffset || 0;
    const data = srcBin.subarray(start, start + oldView.byteLength);
    img.bufferView = pushView(Buffer.from(data), oldView.target);
  }

  const addAccessor = (attr, target) => {
    const view = pushView(attr.data, target);
    const acc = { bufferView: view, componentType: attr.componentType, count: attr.count, type: attr.type };
    if (attr.normalized) acc.normalized = true;
    if (attr.type === "VEC3" || attr.type === "VEC2" || attr.type === "SCALAR") {
      const itemSize = attr.itemSize;
      const n = attr.count;
      const min = new Array(itemSize).fill(Infinity);
      const max = new Array(itemSize).fill(-Infinity);
      const cs = COMPONENT_SIZE[attr.componentType];
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < itemSize; c++) {
          const o = (i * itemSize + c) * cs;
          let v;
          if (attr.componentType === 5126) v = attr.data.readFloatLE(o);
          else if (attr.componentType === 5123) v = attr.data.readUInt16LE(o);
          else if (attr.componentType === 5125) v = attr.data.readUInt32LE(o);
          else if (attr.componentType === 5121) v = attr.data.readUInt8(o);
          else if (attr.componentType === 5122) v = attr.data.readInt16LE(o);
          else v = 0;
          if (v < min[c]) min[c] = v;
          if (v > max[c]) max[c] = v;
        }
      }
      acc.min = min;
      acc.max = max;
    }
    json.accessors.push(acc);
    return json.accessors.length - 1;
  };

  let totalStats = null;
  json.meshes = json.meshes.map((mesh) => ({
    ...mesh,
    primitives: mesh.primitives.map((prim) => {
      const baked = bakePrimitiveGeometry(prim, srcJson, srcBin, spec);
      totalStats = baked.stats;
      const attributes = {};
      for (const [attrName, attr] of Object.entries(baked.newAttrs)) {
        attributes[attrName] = addAccessor(attr, 34962);
      }
      const indices = addAccessor(baked.index, 34963);
      return { ...prim, attributes, indices };
    }),
  }));

  json.buffers = [{ byteLength: offset }];
  const outBin = Buffer.concat(chunks);
  const glb = writeGlb(json, outBin);
  mkdirSync(dirname(outputFile), { recursive: true });
  writeFileSync(outputFile, glb);
  return { skipped: false, bytes: glb.length, stats: totalStats };
}

/* --------------------------------- CLI --------------------------------- */

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  let outDir = null;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--force") continue;
    if (a === "--out-dir") { outDir = args[++i]; continue; }
    files.push(a);
  }
  const inputs = files.length
    ? files.map((f) => (isAbsolute(f) ? f : resolve(process.cwd(), f)))
    : FILES.map((f) => join(MODELS_DIR, f));

  let changed = 0;
  for (const input of inputs) {
    if (!existsSync(input)) { console.error(`GAGAL ${input}: file tidak ditemukan`); process.exitCode = 1; continue; }
    const output = outDir ? join(resolve(process.cwd(), outDir), basename(input)) : input;
    try {
      const res = bakeGlbZones(input, output, { force });
      if (res.skipped) {
        console.log(`SKIP  ${basename(input)} (${res.reason})`);
      } else {
        const s = res.stats;
        console.log(
          `OK    ${basename(input)} -> ${output}\n` +
          `      tris ${s.tris} -> ${s.outTris} (dipotong ${s.cutTris}), vertex ${s.oldVerts} -> ${s.newVerts}, ` +
          `zona [badan ${s.zones[0]}, lengan ${s.zones[1]}, kerah ${s.zones[2]}, manset ${s.zones[3]}], ` +
          `${(res.bytes / 1024).toFixed(0)} KB`,
        );
        changed++;
      }
    } catch (err) {
      console.error(`GAGAL ${basename(input)}: ${err.stack || err.message}`);
      process.exitCode = 1;
    }
  }
  console.log(`\nSelesai: ${changed} file di-bake.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
