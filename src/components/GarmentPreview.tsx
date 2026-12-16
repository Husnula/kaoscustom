"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CollarType, DesignLayer, GarmentType, PatternType, Side, ZoneColors } from "@/lib/types";
import { MODEL_FILE } from "@/lib/types";

interface Props {
  garment: GarmentType; colorHex: string; layers: DesignLayer[];
  angle: number; zoom?: number; onAngle?: (a: number) => void;
  onZoom?: (z: number) => void; showPrintArea?: boolean; heightClass?: string;
  /** Warna per zona + pola + kerah (kit creator ringkas). Kosong = semua
   *  zona mengikuti colorHex, pola polos, kerah bawaan model. */
  zoneColors?: ZoneColors; pattern?: PatternType; patternColor?: string;
  collar?: CollarType;
  /** "texture" menampilkan pola 2D datar depan/belakang. */
  viewMode?: "3d" | "texture";
  /** Studio mengisi ref ini untuk tombol Unduh Preview (PNG). */
  snapshotRef?: { current: (() => void) | null };
}

const GARMENT_INDEX: Record<GarmentType, number> = {
  kaos_pendek: 0, kaos_panjang: 1, sweater: 2, hoodie: 3, kaos_syari: 4,
};
const PATTERN_INDEX: Record<PatternType, number> = {
  polos: 0, garis_horizontal: 1, garis_vertikal: 2, blok: 3, gradasi: 4, titik: 5, bintang: 6,
};

/* Zona warna prosedural: model CC0 satu material tanpa UV atlas/zona,
 * jadi badan/lengan/kerah/manset diklasifikasikan di fragment shader
 * dari posisi lokal model ternormalisasi (x ±0,87, y ±0,95; syar'i hasil
 * reshape y ±1,14). Batas zona dihaluskan smoothstep mengikuti bentuk
 * pakaian. Pola dasar juga prosedural di badan, di bawah patch desain
 * sehingga tidak menimpa artwork/logo di dada. */
const ZONE_GLSL = /* glsl */ `
uniform vec3 uBody; uniform vec3 uSleeve; uniform vec3 uCollar;
uniform vec3 uCuff; uniform vec3 uPatternColor;
uniform int uPattern; uniform int uGarment;
varying vec3 vLocalPos;
float zss(float a, float b, float x) { return smoothstep(a, b, x); }
vec3 applyPattern(vec3 col, vec3 p, float mask) {
  if (uPattern == 0 || mask <= 0.001) return col;
  float m = 0.0;
  if (uPattern == 1) m = step(fract(p.y * 5.0), 0.42);
  else if (uPattern == 2) m = step(fract(p.x * 5.0), 0.42);
  else if (uPattern == 3) m = 1.0 - zss(-0.02, 0.10, p.y);
  else if (uPattern == 4) m = clamp((p.y + 0.95) / 1.9, 0.0, 1.0);
  else if (uPattern == 5) {
    vec2 g = fract(vec2(p.x, p.y) * 7.0) - 0.5;
    m = 1.0 - zss(0.16, 0.22, length(g));
  } else if (uPattern == 6) {
    vec2 g = abs(fract(vec2(p.x, p.y) * 5.0) - 0.5);
    m = 1.0 - zss(0.20, 0.28, g.x + g.y);
  }
  float strength = uPattern == 4 ? 0.85 : 0.92;
  return mix(col, uPatternColor, clamp(m, 0.0, 1.0) * mask * strength);
}
vec3 zoneColor(vec3 p) {
  float ax = abs(p.x);
  float syari = uGarment == 4 ? 1.0 : 0.0;
  float sleeve = zss(0.44, 0.55, ax);
  // Kerah: area leher tengah atas. Hoodie: hood di belakang atas.
  float collar = zss(mix(0.68, 0.88, syari), mix(0.80, 1.0, syari), p.y)
               * (1.0 - zss(0.22, 0.34, ax));
  if (uGarment == 3) {
    float hood = zss(0.55, 0.75, p.y) * (1.0 - zss(-0.02, 0.16, p.z))
               * (1.0 - zss(0.30, 0.44, ax));
    collar = max(collar, hood);
  }
  // Manset: ujung lengan. Hem bawah badan memakai warna manset juga.
  float cuff = 0.0;
  if (uGarment == 0) cuff = zss(0.68, 0.78, ax) * zss(0.10, 0.28, p.y);
  else cuff = sleeve * (1.0 - zss(mix(-0.80, -1.02, syari), mix(-0.66, -0.86, syari), p.y));
  float hem = (1.0 - zss(mix(-0.90, -1.10, syari), mix(-0.80, -0.98, syari), p.y)) * (1.0 - sleeve);
  cuff = max(cuff, hem * 0.9);
  if (uGarment == 3) {
    // Kantong kangaroo hoodie memakai warna manset.
    float pocket = zss(0.16, 0.28, p.z) * (1.0 - zss(0.27, 0.36, ax))
                 * zss(-0.84, -0.72, p.y) * (1.0 - zss(-0.44, -0.32, p.y));
    cuff = max(cuff, pocket);
  }
  vec3 col = uBody;
  col = mix(col, uSleeve, sleeve);
  col = applyPattern(col, p, 1.0 - sleeve);
  col = mix(col, uCuff, clamp(cuff, 0.0, 1.0));
  col = mix(col, uCollar, clamp(collar, 0.0, 1.0));
  return col;
}
`;

const ZOOM_MIN = 0.7;
const ZOOM_MAX = 2.4;
const clampZoom = (z: number) => THREE.MathUtils.clamp(z, ZOOM_MIN, ZOOM_MAX);

/* Area cetak di ruang model (model CC0 Mint ternormalisasi, y kira-kira
 * -0.95..0.95). Nilai sama dengan prototype: patch grid di area ini
 * diraycast ke segitiga mesh, jadi desain menempel mengikuti permukaan
 * dada/punggung dan ter-foreshorten alami saat kaos diputar, bukan
 * overlay HTML datar. */
/* Patch syar'i memakai nilai prototype. Basisnya bukan lagi GLB kurta
 * ramping berwarna mustard (itu yang tampil seperti gamis dan menggeser
 * warna), melainkan model lengan panjang yang dibentuk ulang di bawah
 * menjadi kaos longgar A-line sampai di atas lutut, persis pendekatan
 * prototype yang mengolah model kurta putih menjadi kaos syar'i. */
const PRINT_PATCH: Record<"normal" | "syari", { x: number; y0: number; y1: number }> = {
  normal: { x: 0.345, y0: -0.32, y1: 0.43 },
  syari: { x: 0.42, y0: -0.88, y1: 0.8 },
};
const patchFor = (g: GarmentType) => (g === "kaos_syari" ? PRINT_PATCH.syari : PRINT_PATCH.normal);
const vSpanOf = (g: GarmentType) => { const p = patchFor(g); return (p.y1 - p.y0) / (2 * p.x) / 2; };
const vTopOf = (g: GarmentType) => (1 - vSpanOf(g)) / 2;

function buildPrintPatch(geometry: THREE.BufferGeometry, garment: GarmentType, isBack: boolean) {
  const pp = patchFor(garment);
  const x0 = -pp.x, x1 = pp.x, y0 = pp.y0, y1 = pp.y1;
  const nx = 44, ny = garment === "kaos_syari" ? 76 : 54;
  const vTop = vTopOf(garment), vSpan = vSpanOf(garment);
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const index = geometry.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const vid = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  const tris: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const a = vid(t, 0), b = vid(t, 1), c = vid(t, 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const nz = nor ? (nor.getZ(a) + nor.getZ(b) + nor.getZ(c)) / 3 : isBack ? -1 : 1;
    if (cx < x0 - 0.05 || cx > x1 + 0.05 || cy < y0 - 0.05 || cy > y1 + 0.05) continue;
    if (isBack ? nz > -0.18 || cz > -0.2 : nz < 0.18 || cz < 0.05) continue;
    tris.push(t);
  }
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = x0 + ((x1 - x0) * i) / nx;
      const y = y1 - ((y1 - y0) * j) / ny;
      let best: { z: number; nx: number; ny: number; nz: number } | null = null;
      for (const t of tris) {
        const ia = vid(t, 0), ib = vid(t, 1), ic = vid(t, 2);
        const ax = pos.getX(ia), ay = pos.getY(ia), bx = pos.getX(ib), by = pos.getY(ib), cx2 = pos.getX(ic), cy2 = pos.getY(ic);
        const den = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2);
        if (Math.abs(den) < 1e-9) continue;
        const wa = ((by - cy2) * (x - cx2) + (cx2 - bx) * (y - cy2)) / den;
        const wb = ((cy2 - ay) * (x - cx2) + (ax - cx2) * (y - cy2)) / den;
        const wc = 1 - wa - wb;
        if (wa < -0.002 || wb < -0.002 || wc < -0.002) continue;
        const z = wa * pos.getZ(ia) + wb * pos.getZ(ib) + wc * pos.getZ(ic);
        if (!best || (isBack ? z < best.z : z > best.z)) {
          best = {
            z,
            nx: nor ? wa * nor.getX(ia) + wb * nor.getX(ib) + wc * nor.getX(ic) : 0,
            ny: nor ? wa * nor.getY(ia) + wb * nor.getY(ib) + wc * nor.getY(ic) : 0,
            nz: nor ? wa * nor.getZ(ia) + wb * nor.getZ(ib) + wc * nor.getZ(ic) : isBack ? -1 : 1,
          };
        }
      }
      if (!best) {
        best = garment === "kaos_syari"
          ? isBack ? { z: -0.385 + 0.62 * x * x, nx: 0, ny: 0, nz: -1 } : { z: 0.385 - 0.62 * x * x, nx: 0, ny: 0, nz: 1 }
          : isBack ? { z: -0.412 + 0.16 * x * x, nx: 0, ny: 0, nz: -1 } : { z: 0.355 - 0.34 * x * x - 0.1 * Math.max(0, y - 0.2), nx: 0, ny: 0, nz: 1 };
      }
      const nl = Math.hypot(best.nx, best.ny, best.nz) || 1;
      const off = 0.0075;
      positions.push(x + (best.nx / nl) * off, y + (best.ny / nl) * off, best.z + (best.nz / nl) * off);
      normals.push(best.nx / nl, best.ny / nl, best.nz / nl);
      uvs.push(isBack ? 1 - i / nx : i / nx, 1 - vTop - (j / ny) * vSpan);
    }
  }
  for (let jj = 0; jj < ny; jj++) {
    for (let ii = 0; ii < nx; ii++) {
      const p = jj * (nx + 1) + ii, q = p + 1, r = p + nx + 1, s = r + 1;
      if (isBack) indices.push(p, q, r, q, s, r);
      else indices.push(p, r, q, q, r, s);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

interface DesignPlane { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; material: THREE.MeshStandardMaterial; mesh: THREE.Mesh | null }
function makeDesignPlane(): DesignPlane {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 1024;
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, roughness: 0.95, metalness: 0,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    side: THREE.DoubleSide, alphaTest: 0.01,
  });
  return { canvas, tex, material, mesh: null };
}

/**
 * Bentuk ulang model lengan panjang menjadi kaos syar'i longgar:
 * dipanjangkan 1,20x (hem sampai di atas lutut, bounds akhir
 * x ±0,87, y ±1,14 — sama dengan GARMENT_BOUNDS syari prototype),
 * badan dilebarkan A-line ke bawah tanpa mengikuti lekuk pinggang,
 * lengan tetap panjang. GLB kaos-syari.glb lama tidak dipakai lagi
 * karena siluetnya gamis ramping (x ±0,51) bertekstur mustard.
 */
function reshapeSyariGeometry(geometry: THREE.BufferGeometry) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i), oy = pos.getY(i);
    let x = ox * 0.92;
    const y = oy * 1.2;
    const t = THREE.MathUtils.clamp((0.12 - oy) / 1.07, 0, 1);
    const body = THREE.MathUtils.clamp(1 - (Math.abs(ox) - 0.48) / 0.18, 0, 1);
    x *= 1 + 0.14 * t * body;
    pos.setXYZ(i, x, y, pos.getZ(i));
    if (nor) {
      const nx = nor.getX(i) / 0.92, ny = nor.getY(i) / 1.2, nz = nor.getZ(i);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.setXYZ(i, nx / nl, ny / nl, nz / nl);
    }
  }
  pos.needsUpdate = true;
  if (nor) nor.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/* Kerah sebagai patch permukaan, bukan geometri melayang.
 *
 * Versi lama membangun pipa V / band / placket dari koordinat tetap
 * (z ~0,34) padahal permukaan dada model hanya z ~0,12-0,27 di area
 * leher, jadi kerah melayang jauh di depan dada dan terlihat seperti
 * syal/tali (V-neck) atau bergeser (polo). Sekarang semua bagian
 * kerah adalah patch datar yang tiap titiknya diproyeksikan ke mesh
 * dengan raycast barycentric yang sama seperti patch desain: trim V
 * rata mengikuti lengkung dada, placket tepat di x=0 menempel dada,
 * flap polo rata di bahu/dada atas. Karena patch jadi child model,
 * kerah ikut berputar/zoom dan tertutup badan dari belakang. */
type SurfaceHit = { pos: THREE.Vector3; normal: THREE.Vector3 };
type SurfaceProjector = (x: number, y: number, offset: number, back?: boolean) => SurfaceHit;

function makeSurfaceProjector(geometry: THREE.BufferGeometry): SurfaceProjector {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const index = geometry.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const vid = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k);
  const front: number[] = [], backTris: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const a = vid(t, 0), b = vid(t, 1), c = vid(t, 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const nz = nor ? (nor.getZ(a) + nor.getZ(b) + nor.getZ(c)) / 3 : 0;
    if (Math.abs(cx) > 0.5 || cy < 0.3 || cy > 1.02) continue;
    if (nz > 0.12 && cz > 0) front.push(t);
    else if (nz < -0.12 && cz < 0) backTris.push(t);
  }
  return (x, y, offset, back = false) => {
    let best: { z: number; nx: number; ny: number; nz: number } | null = null;
    for (const t of back ? backTris : front) {
      const ia = vid(t, 0), ib = vid(t, 1), ic = vid(t, 2);
      const ax = pos.getX(ia), ay = pos.getY(ia), bx = pos.getX(ib), by = pos.getY(ib);
      const cx2 = pos.getX(ic), cy2 = pos.getY(ic);
      const den = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2);
      if (Math.abs(den) < 1e-9) continue;
      const wa = ((by - cy2) * (x - cx2) + (cx2 - bx) * (y - cy2)) / den;
      const wb = ((cy2 - ay) * (x - cx2) + (ax - cx2) * (y - cy2)) / den;
      const wc = 1 - wa - wb;
      if (wa < -0.002 || wb < -0.002 || wc < -0.002) continue;
      const z = wa * pos.getZ(ia) + wb * pos.getZ(ib) + wc * pos.getZ(ic);
      if (!best || (back ? z < best.z : z > best.z)) {
        best = {
          z,
          nx: nor ? wa * nor.getX(ia) + wb * nor.getX(ib) + wc * nor.getX(ic) : 0,
          ny: nor ? wa * nor.getY(ia) + wb * nor.getY(ib) + wc * nor.getY(ic) : 0,
          nz: nor ? wa * nor.getZ(ia) + wb * nor.getZ(ib) + wc * nor.getZ(ic) : back ? -1 : 1,
        };
      }
    }
    if (!best) {
      // Di atas lubang leher tidak ada permukaan dada; pakai lengkung
      // dada pendekatan supaya patch bukaan V tetap mengikuti badan.
      const z = 0.47 - 0.43 * y - 0.5 * x * x;
      best = { z: back ? -z : z, nx: 0, ny: 0, nz: back ? -1 : 1 };
    }
    const nl = Math.hypot(best.nx, best.ny, best.nz) || 1;
    const normal = new THREE.Vector3(best.nx / nl, best.ny / nl, best.nz / nl);
    return {
      pos: new THREE.Vector3(x, y, best.z).addScaledVector(normal, offset),
      normal,
    };
  };
}

function patchGeometry(positions: number[], normals: number[], indices: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/** Pita rata mengikuti garis tengah XY, diproyeksikan ke permukaan. */
function buildRibbon(project: SurfaceProjector, pts: [number, number][], width: number, offset: number, back = false) {
  const line: [number, number][] = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[s + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.02));
    for (let i = 0; i < steps; i++) line.push([ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps]);
  }
  line.push(pts[pts.length - 1]);
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  line.forEach(([x, y], i) => {
    const [px, py] = line[Math.max(0, i - 1)];
    const [qx, qy] = line[Math.min(line.length - 1, i + 1)];
    const dl = Math.hypot(qx - px, qy - py) || 1;
    const perpX = -(qy - py) / dl, perpY = (qx - px) / dl;
    [-1, 1].forEach((sgn) => {
      const hit = project(x + perpX * (width / 2) * sgn, y + perpY * (width / 2) * sgn, offset, back);
      positions.push(hit.pos.x, hit.pos.y, hit.pos.z);
      normals.push(hit.normal.x, hit.normal.y, hit.normal.z);
    });
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  return patchGeometry(positions, normals, indices);
}

/** Patch grid ter-clip poligon XY, diproyeksikan ke permukaan. */
function buildPolygonPatch(project: SurfaceProjector, outline: [number, number][], offset: number, step = 0.01) {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const inside = (x: number, y: number) => {
    let c = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, yi] = outline[i], [xj, yj] = outline[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const vmap = new Map<string, number>();
  const vid = (x: number, y: number) => {
    const key = `${x.toFixed(4)},${y.toFixed(4)}`;
    let id = vmap.get(key);
    if (id === undefined) {
      const hit = project(x, y, offset);
      id = positions.length / 3;
      positions.push(hit.pos.x, hit.pos.y, hit.pos.z);
      normals.push(hit.normal.x, hit.normal.y, hit.normal.z);
      vmap.set(key, id);
    }
    return id;
  };
  for (let y = y0; y < y1 - 1e-9; y += step) {
    for (let x = x0; x < x1 - 1e-9; x += step) {
      if (!inside(x + step / 2, y + step / 2)) continue;
      const a = vid(x, y), b = vid(x + step, y), c = vid(x + step, y + step), d = vid(x, y + step);
      indices.push(a, b, c, a, c, d);
    }
  }
  return patchGeometry(positions, normals, indices);
}

/** Patch persegi panjang grid (placket polo), tepat di tengah dada. */
function buildRectPatch(project: SurfaceProjector, x0: number, x1: number, y0: number, y1: number, offset: number) {
  const nx = 8, ny = 32;
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const hit = project(x0 + ((x1 - x0) * i) / nx, y0 + ((y1 - y0) * j) / ny, offset);
      positions.push(hit.pos.x, hit.pos.y, hit.pos.z);
      normals.push(hit.normal.x, hit.normal.y, hit.normal.z);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      indices.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
    }
  }
  return patchGeometry(positions, normals, indices);
}

/** Kerah crew/V/polo/mandarin. Crew, V, dan polo berupa patch permukaan
 *  (lihat catatan di atas); mandarin syar'i tetap band silinder tertutup
 *  mengelilingi leher karena memang bentuknya tegak. */
function makeCollar(collar: CollarType, garment: GarmentType, colorHex: string, geometry?: THREE.BufferGeometry) {
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex), roughness: 0.94, metalness: 0,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
  });
  // Bayangan bukaan V: warna zona kerah digelapkan. Faktor disimpan di
  // userData agar update warna zona ikut menggelapkannya.
  const darkMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex).multiplyScalar(0.38), roughness: 0.98, metalness: 0,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1,
  });
  darkMaterial.userData.darkFactor = 0.38;
  const group = new THREE.Group();
  const addPatch = (geo: THREE.BufferGeometry, mat: THREE.Material = material) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    group.add(mesh);
    return mesh;
  };

  if (collar === "mandarin" || !geometry) {
    const syari = garment === "kaos_syari";
    const neckY = syari ? 1.04 : 0.86;
    const neckR = syari ? 0.195 : 0.205;
    const h = collar === "mandarin" ? 0.2 : 0.07;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(neckR, neckR + 0.03, h, 48, 1, true), material);
    band.scale.set(1, 1, 0.72);
    band.position.set(0, neckY, -0.04);
    group.add(band);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(neckR, 0.02, 10, 48), material);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1, 0.72, 1);
    rim.position.set(0, neckY + h / 2, -0.04);
    group.add(rim);
    return { collar: group, material, materials: [material] };
  }

  const project = makeSurfaceProjector(geometry);
  // Garis leher belakang untuk semua kerah kaos: pita rata di punggung
  // atas mengikuti lengkung leher belakang model.
  const backPts: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const x = -0.21 + (0.42 * i) / 16;
    backPts.push([x, 0.9 + 0.8 * x * x]);
  }
  addPatch(buildRibbon(project, backPts, collar === "polo" ? 0.075 : 0.045, 0.011, true));

  if (collar === "crew") {
    // Trim leher depan mengikuti lengkung crew model (tengah y~0,82,
    // sisi leher y~0,90), rata menempel dada.
    const pts: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const x = -0.21 + (0.42 * i) / 16;
      pts.push([x, 0.795 + 1.9 * x * x]);
    }
    addPatch(buildRibbon(project, pts, 0.05, 0.011));
  }
  if (collar === "vneck") {
    // Bukaan V gelap di bawah trim, lalu dua trim simetris dari sisi
    // leher bertemu di tengah dada atas (0, 0,565).
    addPatch(buildPolygonPatch(project, [
      [-0.21, 0.91], [-0.12, 0.845], [0, 0.82], [0.12, 0.845], [0.21, 0.91], [0, 0.57],
    ], 0.008, 0.012), darkMaterial);
    addPatch(buildRibbon(project, [[-0.215, 0.915], [0, 0.565]], 0.05, 0.013));
    addPatch(buildRibbon(project, [[0.215, 0.915], [0, 0.565]], 0.05, 0.013));
  }
  if (collar === "polo") {
    // Placket rata tepat di tengah dada + kancing menempel permukaan.
    addPatch(buildRectPatch(project, -0.055, 0.055, 0.48, 0.8, 0.01));
    const buttonMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0 });
    [0.72, 0.62, 0.52].forEach((y) => {
      const hit = project(0, y, 0.014);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 12), buttonMat);
      b.scale.set(1, 1, 0.45);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), hit.normal);
      b.position.copy(hit.pos);
      b.renderOrder = 4;
      group.add(b);
    });
    // Dua flap kerah polo dilipat rata di bahu/dada atas, simetris,
    // ujungnya turun mendekati placket.
    addPatch(buildPolygonPatch(project, [
      [-0.035, 0.865], [-0.22, 0.925], [-0.275, 0.8], [-0.2, 0.735], [-0.055, 0.705], [-0.045, 0.79],
    ], 0.014, 0.008));
    addPatch(buildPolygonPatch(project, [
      [0.035, 0.865], [0.22, 0.925], [0.275, 0.8], [0.2, 0.735], [0.055, 0.705], [0.045, 0.79],
    ], 0.014, 0.008));
  }
  return { collar: group, material, materials: [material, darkMaterial] };
}

/** Preview 3D: GLB dari /models + desain sebagai tekstur canvas pada patch
 *  permukaan dada/punggung (seperti prototype), sehingga desain mengikuti
 *  putaran kaos. Zoom: roda mouse, pinch dua jari, tombol +/-.
 *  Bila model gagal dimuat, fallback ilustrasi SVG + overlay sederhana. */
export default function GarmentPreview({ garment, colorHex, layers, angle, zoom = 1, onAngle, onZoom, showPrintArea = false, heightClass = "h-[380px]", zoneColors, pattern = "polos", patternColor = "#ffffff", collar, viewMode = "3d", snapshotRef }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const matsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const collarMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const collarGroupRef = useRef<THREE.Group | null>(null);
  const renderRef = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } | null>(null);
  const uniformsRef = useRef({
    uBody: { value: new THREE.Color(colorHex) },
    uSleeve: { value: new THREE.Color(colorHex) },
    uCollar: { value: new THREE.Color(colorHex) },
    uCuff: { value: new THREE.Color(colorHex) },
    uPatternColor: { value: new THREE.Color(patternColor) },
    uPattern: { value: PATTERN_INDEX[pattern] },
    uGarment: { value: GARMENT_INDEX[garment] },
  });
  const planesRef = useRef<Record<Side, DesignPlane> | null>(null);
  const imageCache = useRef(new Map<string, HTMLImageElement>());
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoomValue, setZoomValue] = useState(zoom);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; angle: number }>({ x: 0, angle: 0 });
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const zoomRef = useRef(zoomValue);
  zoomRef.current = zoomValue;

  const applyZoom = useCallback((z: number) => {
    const v = clampZoom(z);
    setZoomValue(v);
    onZoom?.(v);
  }, [onZoom]);

  // Tombol angle/Detail di Studio mengendalikan zoom lewat prop.
  useEffect(() => { setZoomValue(clampZoom(zoom)); }, [zoom]);

  const drawSide = useCallback((side: Side) => {
    const planes = planesRef.current;
    if (!planes) return;
    const plane = planes[side];
    const g = plane.canvas.getContext("2d");
    if (!g) return;
    const W = plane.canvas.width, H = plane.canvas.height;
    g.clearRect(0, 0, W, H);
    const vTop = vTopOf(garment), vSpan = vSpanOf(garment);
    const cyOf = (py: number) => (vTop + py * vSpan) * H;
    if (showPrintArea) {
      const hoodieFront = garment === "hoodie" && side === "front";
      const topPy = hoodieFront ? 0.05 : 0.035;
      const botPy = hoodieFront ? 0.71 : 0.965;
      g.save();
      g.strokeStyle = "rgba(255,90,60,.8)";
      g.lineWidth = 3;
      g.setLineDash([12, 9]);
      g.strokeRect(64, cyOf(topPy), 384, cyOf(botPy) - cyOf(topPy));
      g.restore();
    }
    for (const l of layers) {
      if (!l.visible || l.side !== side) continue;
      // x/y layer = persen ruang pakaian; area cetak menempati x 64..448
      // di kanvas, y dipetakan ke rentang area cetak (dada ~0.19, tengah
      // ~0.47, bawah ~0.88) seperti preset prototype.
      const cx = 64 + (l.x / 100) * 384;
      const py = THREE.MathUtils.clamp((l.y - 18) / 64, 0, 1);
      const cy = cyOf(py);
      const chest = l.preset === "dada_kiri" || l.preset === "dada_kanan";
      const bottom = l.preset === "bawah_kiri" || l.preset === "bawah_kanan";
      g.save();
      g.translate(cx, cy);
      g.rotate(THREE.MathUtils.degToRad(l.rotation || 0));
      let graphicH = 0;
      if (l.image) {
        let img = imageCache.current.get(l.image);
        if (!img) {
          img = new Image();
          img.onload = () => drawSideRef.current(side);
          img.src = l.image;
          imageCache.current.set(l.image, img);
        }
        if (img.complete && img.naturalWidth) {
          // Kotak contain proporsional: logo dada kecil, tengah tidak
          // melebihi area cetak, aspect ratio selalu terjaga.
          const box = (chest ? 150 : bottom ? 200 : l.kind === "template" ? 348 : 310) * l.scale;
          const r = Math.min(box / img.naturalWidth, box / img.naturalHeight);
          const w = img.naturalWidth * r, h = img.naturalHeight * r;
          g.drawImage(img, -w / 2, -h / 2, w, h);
          graphicH = h;
        }
      } else if (l.icon) {
        const size = (chest ? 84 : bottom ? 110 : 150) * l.scale;
        g.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(l.icon, 0, 0);
        graphicH = size;
      }
      if (l.text && l.text.trim()) {
        const size = (chest ? 36 : bottom ? 40 : 52) * Math.min(1.3, Math.max(0.5, l.scale));
        g.font = `800 ${size}px "Plus Jakarta Sans",system-ui,sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const maxW = chest || bottom ? 210 : 430;
        const words = l.text.trim().toUpperCase().split(/\s+/);
        const lines: string[] = [];
        let line = "";
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
        }
        if (line) lines.push(line);
        const startY = graphicH ? graphicH / 2 + size * 0.75 : -((lines.length - 1) * size * 1.18) / 2;
        g.fillStyle = l.color;
        g.shadowColor = "rgba(0,0,0,.18)";
        g.shadowBlur = 6;
        lines.forEach((ln, i) => g.fillText(ln, 0, startY + i * size * 1.18));
      }
      g.restore();
    }
    plane.tex.needsUpdate = true;
  }, [garment, layers, showPrintArea]);
  const drawSideRef = useRef(drawSide);
  drawSideRef.current = drawSide;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 100);
    camera.position.set(0, 0.1, 4.6);
    let fitH = 2.55;
    let fitW = 2.55;
    const fitCamera = () => {
      const aspect = mount.clientWidth / Math.max(1, mount.clientHeight);
      const vTan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const distH = fitH / 2 / vTan;
      const distW = fitW / 2 / (vTan * aspect);
      camera.position.set(0, 0.1, THREE.MathUtils.clamp(Math.max(distH, distW) * 1.05, 3, 14));
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    };
    fitCamera();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2.5, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xdbeafe, 0.8); fill.position.set(-3, 1, 2); scene.add(fill);
    const group = new THREE.Group(); scene.add(group); groupRef.current = group;
    renderRef.current = { renderer, scene, camera };
    const planes: Record<Side, DesignPlane> = { front: makeDesignPlane(), back: makeDesignPlane() };
    planesRef.current = planes;

    const loader = new GLTFLoader();
    loader.load(
      // Syar'i memakai basis lengan panjang yang dibentuk ulang, bukan
      // GLB kurta ramping berwarna (lihat reshapeSyariGeometry).
      garment === "kaos_syari" ? MODEL_FILE.kaos_panjang : MODEL_FILE[garment],
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        if (garment === "kaos_syari") {
          model.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh) reshapeSyariGeometry(mesh.geometry);
          });
        }
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const scale = 2.55 / Math.max(size.x, size.y, size.z);
        fitH = size.y * scale;
        fitW = Math.max(size.x, size.z) * scale;
        fitCamera();
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
        matsRef.current = [];
        let bodyMesh: THREE.Mesh | null = null;
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            if (!bodyMesh || mesh.geometry.attributes.position.count > bodyMesh.geometry.attributes.position.count) bodyMesh = mesh;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              const std = m as THREE.MeshStandardMaterial;
              if (std && "color" in std) {
                /* Lepas baseColorTexture: warna pilihan harus persis,
                 * bukan dikalikan tekstur asli model. Ini akar bug
                 * "klik Putih jadi kuning" (tekstur syar'i lama
                 * mustard) dan navy yang menggelap di model lain.
                 * Normal + roughness map dipertahankan untuk detail
                 * lipatan kain yang netral. */
                std.map = null;
                std.metalness = 0;
                std.roughness = 0.94;
                std.normalScale?.set(0.65, 0.65);
                std.side = THREE.DoubleSide;
                /* Warna zona/pola prosedural via shader; diffuse dasar
                 * putih karena warna final dihitung zoneColor(). */
                std.color.set("#ffffff");
                std.onBeforeCompile = (shader) => {
                  Object.assign(shader.uniforms, uniformsRef.current);
                  shader.vertexShader = shader.vertexShader
                    .replace("#include <common>", "#include <common>\nvarying vec3 vLocalPos;")
                    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocalPos = position;");
                  shader.fragmentShader = shader.fragmentShader
                    .replace("#include <common>", "#include <common>\n" + ZONE_GLSL)
                    .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = zoneColor(vLocalPos);");
                };
                std.customProgramCacheKey = () => "zone-pattern-v1";
                std.needsUpdate = true;
                matsRef.current.push(std);
              }
            });
          }
        });
        modelRef.current = model;
        if (bodyMesh) {
          const bm = bodyMesh as THREE.Mesh;
          if (!bm.geometry.attributes.normal) bm.geometry.computeVertexNormals();
          (["front", "back"] as Side[]).forEach((side) => {
            const patch = new THREE.Mesh(buildPrintPatch(bm.geometry, garment, side === "back"), planes[side].material);
            patch.renderOrder = 2;
            planes[side].mesh = patch;
            bm.add(patch);
          });
        }
        group.add(model);
        setLoaded(true); setFailed(false);
        drawSideRef.current("front");
        drawSideRef.current("back");
      },
      undefined,
      () => { if (!disposed) { setFailed(true); setLoaded(false); } },
    );
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { rootMargin: "200px" });
    io.observe(mount);
    const tick = () => { if (visible) renderer.render(scene, camera); raf = requestAnimationFrame(tick); };
    tick();
    const onResize = () => {
      fitCamera();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", onResize);
    return () => {
      disposed = true; cancelAnimationFrame(raf); io.disconnect();
      window.removeEventListener("resize", onResize);
      renderer.dispose(); mount.removeChild(renderer.domElement);
      groupRef.current = null; matsRef.current = []; collarMatsRef.current = [];
      modelRef.current = null; collarGroupRef.current = null;
      renderRef.current = null; planesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garment]);

  // Zona/pola: update uniform bersama, tanpa rebuild material/model.
  useEffect(() => {
    const u = uniformsRef.current;
    u.uBody.value.set(zoneColors?.body ?? colorHex);
    u.uSleeve.value.set(zoneColors?.sleeves ?? colorHex);
    u.uCollar.value.set(zoneColors?.collar ?? colorHex);
    u.uCuff.value.set(zoneColors?.cuff ?? colorHex);
    u.uPatternColor.value.set(patternColor);
    u.uPattern.value = PATTERN_INDEX[pattern];
    u.uGarment.value = GARMENT_INDEX[garment];
    collarMatsRef.current.forEach((m) => m.color.set(zoneColors?.collar ?? colorHex).multiplyScalar(m.userData.darkFactor ?? 1));
  }, [zoneColors, pattern, patternColor, garment, colorHex, loaded]);

  // Kerah prosedural dibangun ulang saat jenis kerah/pakaian berubah.
  // Syar'i selalu mandarin tertutup, hoodie tanpa band (hood bawaan).
  useEffect(() => {
    const model = modelRef.current;
    if (!model || !loaded) return;
    if (collarGroupRef.current) {
      model.remove(collarGroupRef.current);
      collarGroupRef.current = null;
      collarMatsRef.current = [];
    }
    const effective: CollarType | undefined =
      garment === "kaos_syari" ? "mandarin" : garment === "hoodie" ? undefined : collar;
    if (effective) {
      let bodyGeo: THREE.BufferGeometry | undefined;
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && (!bodyGeo || mesh.geometry.attributes.position.count > bodyGeo.attributes.position.count)) {
          bodyGeo = mesh.geometry;
        }
      });
      const built = makeCollar(effective, garment, zoneColors?.collar ?? colorHex, bodyGeo);
      collarGroupRef.current = built.collar;
      collarMatsRef.current = built.materials;
      model.add(built.collar);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collar, garment, loaded]);

  // Unduh snapshot PNG: render ulang sinkron lalu capture canvas,
  // tanpa preserveDrawingBuffer permanen.
  useEffect(() => {
    if (!snapshotRef) return;
    snapshotRef.current = () => {
      const r = renderRef.current;
      if (!r) return;
      r.renderer.setClearColor(0xe8eef7, 1);
      r.renderer.render(r.scene, r.camera);
      const url = r.renderer.domElement.toDataURL("image/png");
      r.renderer.setClearColor(0x000000, 0);
      const a = document.createElement("a");
      a.href = url;
      a.download = `preview-${garment}.png`;
      a.click();
    };
    return () => { snapshotRef.current = null; };
  }, [snapshotRef, garment, loaded]);
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.degToRad(angle);
      groupRef.current.scale.setScalar(zoomValue);
    }
  }, [angle, zoomValue, loaded]);
  useEffect(() => {
    if (loaded) { drawSide("front"); drawSide("back"); }
  }, [drawSide, loaded]);

  // Zoom roda mouse (non-passive supaya halaman tidak ikut scroll).
  useEffect(() => {
    const el = rootRef.current;
    if (!el || !onAngle) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      applyZoom(zoomRef.current * Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom, onAngle]);

  const norm = ((angle % 360) + 360) % 360;
  const side: Side = norm > 90 && norm < 270 ? "back" : "front";
  const squeeze = Math.max(0.08, Math.abs(Math.cos(THREE.MathUtils.degToRad(angle))));

  const pointerDist = () => {
    const pts = [...pointers.current.values()];
    return pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
  };

  return (
    <div
      ref={rootRef}
      className={`relative ${heightClass} select-none overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_50%_18%,#ffffff,#e8eef7_72%)] ${onAngle ? "touch-none" : "touch-pan-y"}`}
      onPointerDown={(e) => {
        if (!onAngle) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        if (pointers.current.size === 1) drag.current = { x: e.clientX, angle };
        if (pointers.current.size === 2) pinch.current = { dist: pointerDist(), zoom: zoomRef.current };
      }}
      onPointerMove={(e) => {
        if (!onAngle || !pointers.current.has(e.pointerId)) return;
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 2 && pinch.current && pinch.current.dist > 0) {
          applyZoom(pinch.current.zoom * (pointerDist() / pinch.current.dist));
        } else if (pointers.current.size === 1) {
          onAngle(drag.current.angle + (e.clientX - drag.current.x) * 0.6);
        }
      }}
      onPointerUp={(e) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinch.current = null; }}
      onPointerCancel={(e) => { pointers.current.delete(e.pointerId); pinch.current = null; }}
    >
      <div ref={mountRef} className="absolute inset-0" />
      {failed && <FallbackGarment garment={garment} colorHex={colorHex} angle={angle} />}
      {!loaded && !failed && (
        <div className="absolute inset-0 grid place-items-center text-sm font-bold text-slate-500">Menyiapkan preview 3D…</div>
      )}
      {/* Overlay HTML hanya untuk fallback tanpa model; saat model termuat
          desain dirender sebagai tekstur di permukaan mesh. */}
      {failed && (
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-[92%] w-[min(66%,360px)]"
          style={{ transform: `translate(-50%,-50%) scaleX(${squeeze})`, opacity: Math.max(0.15, squeeze) }}
        >
          {layers.filter((l) => l.visible && l.side === side).map((l) => {
            const chest = l.preset === "dada_kiri" || l.preset === "dada_kanan";
            const bottom = l.preset === "bawah_kiri" || l.preset === "bawah_kanan";
            const width = l.image ? (chest ? 64 : bottom ? 92 : 140) : chest ? 84 : bottom ? 120 : 168;
            return (
              <div
                key={l.id}
                className="absolute flex flex-col items-center text-center"
                style={{ left: `${l.x}%`, top: `${l.y}%`, transform: `translate(-50%,-50%) scale(${l.scale}) rotate(${l.rotation}deg)`, width }}
              >
                {l.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.image} alt="Desain" className="w-full object-contain" style={{ height: "auto", maxHeight: chest ? 64 : bottom ? 96 : 150 }} />
                ) : l.icon ? (
                  <div className={`${l.text ? "text-4xl" : "text-5xl"} leading-none`}>{l.icon}</div>
                ) : null}
                {l.text && (
                  <div className="font-black uppercase leading-tight tracking-wide" style={{ color: l.color, fontSize: chest ? 13 : 20, textShadow: "0 1px 8px rgba(0,0,0,.18)", textWrap: "balance" }}>
                    {l.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {viewMode === "texture" && (
        <TextureView garment={garment} colorHex={colorHex} zoneColors={zoneColors}
          pattern={pattern} patternColor={patternColor} collar={collar} layers={layers} />
      )}
      {layers.length > 0 && viewMode === "3d" && (
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-extrabold text-brand">
          {side === "front" ? "Sisi Depan" : "Sisi Belakang"}
        </span>
      )}
      {onAngle && (
        <>
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white">Seret untuk memutar 360°</span>
          <div className="absolute bottom-3 right-3 flex overflow-hidden rounded-full bg-white/95 shadow ring-1 ring-slate-200">
            <button type="button" aria-label="Perkecil preview" className="grid h-10 w-10 place-items-center text-xl font-black text-slate-700"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => applyZoom(zoomRef.current / 1.25)}>−</button>
            <button type="button" aria-label="Perbesar preview" className="grid h-10 w-10 place-items-center border-l border-slate-200 text-xl font-black text-slate-700"
              onPointerDown={(e) => e.stopPropagation()} onClick={() => applyZoom(zoomRef.current * 1.25)}>+</button>
          </div>
        </>
      )}
      {failed && (
        <span className="absolute bottom-3 right-3 rounded-full bg-amber-100 px-3 py-1.5 text-[11px] font-bold text-amber-800">
          Preview 3D belum siap. Jalankan npm run download-models.
        </span>
      )}
    </div>
  );
}

function FallbackGarment({ garment, colorHex, angle }: { garment: GarmentType; colorHex: string; angle: number }) {
  const long = garment !== "kaos_pendek";
  const syari = garment === "kaos_syari";
  const hoodie = garment === "hoodie";
  const body = syari
    ? "M150 45 L110 60 L62 300 L78 312 L96 190 L104 360 L296 360 L304 190 L322 312 L338 300 L290 60 L250 45 Q235 78 200 78 Q165 78 150 45 Z"
    : long
      ? "M145 48 L105 62 L55 310 L92 320 L118 170 L122 345 L278 345 L282 170 L308 320 L345 310 L295 62 L255 48 Q240 82 200 82 Q160 82 145 48 Z"
      : "M145 48 L105 62 L48 132 L104 164 L122 138 L122 345 L278 345 L278 138 L296 164 L352 132 L295 62 L255 48 Q240 82 200 82 Q160 82 145 48 Z";
  return (
    <svg viewBox="0 0 400 400" className="absolute inset-0 m-auto h-[92%]" style={{ transform: `rotateY(${angle}deg)`, filter: "drop-shadow(0 22px 20px rgba(15,23,42,.22))" }} aria-label="Ilustrasi pakaian">
      <path d={body} fill={colorHex} stroke="rgba(0,0,0,.2)" strokeWidth="2" />
      <path d="M145 48 Q160 82 200 82 Q240 82 255 48" fill="none" stroke="rgba(0,0,0,.3)" strokeWidth="9" />
      {hoodie && (
        <>
          <path d="M160 55 Q200 10 240 55 Q225 85 200 85 Q175 85 160 55Z" fill={colorHex} stroke="rgba(0,0,0,.3)" strokeWidth="2" />
          <path d="M185 82 L180 130 M215 82 L220 130" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          <path d="M155 275 L245 275 L232 335 L168 335 Z" fill="rgba(0,0,0,.12)" stroke="rgba(0,0,0,.25)" />
        </>
      )}
    </svg>
  );
}

/** Mode Texture: pola 2D datar depan (dan belakang bila ada desain
 *  belakang) berisi warna zona, pola, dan elemen desain pada posisi
 *  presetnya — untuk cek desain sebelum produksi. */
function TextureView({ garment, colorHex, zoneColors, pattern, patternColor, collar, layers }: {
  garment: GarmentType; colorHex: string; zoneColors?: ZoneColors;
  pattern: PatternType; patternColor: string; collar?: CollarType; layers: DesignLayer[];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [, setTick] = useState(0);
  const imgCache = useRef(new Map<string, HTMLImageElement>());
  const hasBack = layers.some((l) => l.visible && l.side === "back");

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const W = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#eef2f8"; g.fillRect(0, 0, W, H);
    const z = zoneColors ?? { body: colorHex, sleeves: colorHex, collar: colorHex, cuff: colorHex };
    const panels: Side[] = hasBack ? ["front", "back"] : ["front"];
    const pw = hasBack ? W / 2 : W;
    panels.forEach((side, pi) => {
      const ox = pi * pw + pw / 2, oy = 30;
      const sw = hasBack ? 210 : 260, sh = H - 90;
      const long = garment !== "kaos_pendek";
      const syari = garment === "kaos_syari";
      // Siluet pakaian datar.
      const bodyPath = new Path2D();
      const bw = sw * (syari ? 0.62 : 0.56), bh = sh * (syari ? 1 : 0.94);
      bodyPath.moveTo(ox - bw / 2, oy + 40);
      bodyPath.lineTo(ox - bw / 2 - 14, oy + bh);
      bodyPath.lineTo(ox + bw / 2 + 14, oy + bh);
      bodyPath.lineTo(ox + bw / 2, oy + 40);
      bodyPath.quadraticCurveTo(ox, oy + 78, ox - bw / 2, oy + 40);
      bodyPath.closePath();
      // Lengan.
      g.fillStyle = z.sleeves;
      [-1, 1].forEach((sgn) => {
        g.beginPath();
        const sx = ox + sgn * bw / 2;
        g.moveTo(sx, oy + 44);
        g.lineTo(sx + sgn * sw * 0.30, oy + (long ? sh * 0.78 : 120));
        g.lineTo(sx + sgn * sw * 0.16, oy + (long ? sh * 0.82 : 150));
        g.lineTo(sx - sgn * 6, oy + 150);
        g.closePath(); g.fill();
        // Manset ujung lengan.
        g.fillStyle = z.cuff;
        g.fillRect(Math.min(sx + sgn * sw * 0.16, sx + sgn * sw * 0.30),
          oy + (long ? sh * 0.78 : 118), sw * 0.14, 16);
        g.fillStyle = z.sleeves;
      });
      // Badan + pola ter-clip siluet.
      g.save();
      g.clip(bodyPath);
      g.fillStyle = z.body; g.fillRect(ox - sw / 2, oy, sw, sh);
      g.fillStyle = patternColor;
      if (pattern === "garis_horizontal") for (let y = oy; y < oy + sh; y += 36) g.fillRect(ox - sw / 2, y, sw, 15);
      else if (pattern === "garis_vertikal") for (let x = ox - sw / 2; x < ox + sw / 2; x += 36) g.fillRect(x, oy, 15, sh);
      else if (pattern === "blok") g.fillRect(ox - sw / 2, oy + sh * 0.52, sw, sh * 0.48);
      else if (pattern === "gradasi") {
        const grad = g.createLinearGradient(0, oy + sh, 0, oy);
        grad.addColorStop(0, z.body); grad.addColorStop(1, patternColor);
        g.fillStyle = grad; g.fillRect(ox - sw / 2, oy, sw, sh);
      } else if (pattern === "titik") {
        for (let y = oy + 24; y < oy + sh; y += 42)
          for (let x = ox - sw / 2 + 24; x < ox + sw / 2; x += 42) {
            g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
          }
      } else if (pattern === "bintang") {
        g.font = "26px sans-serif"; g.textAlign = "center";
        for (let y = oy + 36; y < oy + sh; y += 52)
          for (let x = ox - sw / 2 + 30; x < ox + sw / 2; x += 52) g.fillText("★", x, y);
      }
      // Hem bawah warna manset.
      g.fillStyle = z.cuff; g.fillRect(ox - sw / 2, oy + bh - 18, sw, 18);
      g.restore();
      g.strokeStyle = "rgba(15,23,42,.25)"; g.lineWidth = 2; g.stroke(bodyPath);
      // Kerah.
      g.fillStyle = z.collar;
      if (garment === "hoodie") {
        g.beginPath(); g.ellipse(ox, oy + 44, 52, 34, 0, Math.PI, 0); g.fill();
      } else if (collar === "vneck" && side === "front") {
        g.strokeStyle = z.collar; g.lineWidth = 13;
        g.beginPath(); g.moveTo(ox - 42, oy + 40); g.lineTo(ox, oy + 118); g.lineTo(ox + 42, oy + 40); g.stroke();
      } else if (collar === "polo" && side === "front") {
        g.fillRect(ox - 44, oy + 30, 88, 20);
        g.fillRect(ox - 10, oy + 48, 20, 74);
      } else {
        g.beginPath(); g.ellipse(ox, oy + 42, 44, garment === "kaos_syari" ? 20 : 15, 0, 0, Math.PI); g.fill();
      }
      // Elemen desain pada posisi preset (ruang pakaian 0-100).
      for (const l of layers) {
        if (!l.visible || l.side !== side) continue;
        const cx = ox + ((l.x - 50) / 100) * bw * 1.55;
        const cy = oy + 60 + (l.y / 100) * (bh - 110);
        g.save(); g.translate(cx, cy); g.rotate((l.rotation * Math.PI) / 180);
        const chest = l.preset === "dada_kiri" || l.preset === "dada_kanan";
        if (l.image) {
          let img = imgCache.current.get(l.image);
          if (!img) {
            img = new Image();
            img.onload = () => setTick((t) => t + 1);
            img.src = l.image;
            imgCache.current.set(l.image, img);
          }
          if (img.complete && img.naturalWidth) {
            const box = (chest ? 62 : 150) * l.scale;
            const r = Math.min(box / img.naturalWidth, box / img.naturalHeight);
            g.drawImage(img, -img.naturalWidth * r / 2, -img.naturalHeight * r / 2, img.naturalWidth * r, img.naturalHeight * r);
          }
        }
        if (l.text?.trim()) {
          g.fillStyle = l.color;
          g.font = `800 ${chest ? 17 : 26}px system-ui,sans-serif`;
          g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText(l.text.trim().toUpperCase(), 0, l.image ? 86 : 0);
        }
        g.restore();
      }
      g.fillStyle = "#334155";
      g.font = "800 17px system-ui,sans-serif"; g.textAlign = "center";
      g.fillText(side === "front" ? "DEPAN" : "BELAKANG", ox, H - 18);
    });
  }, [garment, colorHex, zoneColors, pattern, patternColor, collar, layers, hasBack]);

  return (
    <canvas ref={canvasRef} width={720} height={560}
      className="absolute inset-0 h-full w-full" aria-label="Mode Texture pola 2D" />
  );
}
