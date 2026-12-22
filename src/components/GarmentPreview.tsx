"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CollarType, DesignLayer, GarmentType, PatternType, Side, ZoneColors } from "@/lib/types";
import { MODEL_FILE, SHORT_SLEEVE_MODEL_FILE } from "@/lib/types";

export interface FullPrintConfig {
  front: string | null;
  back: string | null;
  scale: number;
  offsetX: number;
  offsetY: number;
}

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
  /** Proyeksi planar full-print depan/belakang di atas model 3D. */
  fullPrint?: FullPrintConfig;
  /** Studio mengisi ref ini untuk tombol Unduh Preview (PNG). */
  snapshotRef?: { current: (() => void) | null };
  /** Dipanggil saat model 3D siap / gagal, untuk memudarkan poster. */
  onReady?: () => void;
}

const GARMENT_INDEX: Record<GarmentType, number> = {
  kaos_pendek: 0, kaos_panjang: 1, sweater: 2, hoodie: 3, kaos_syari: 4,
};
const PATTERN_INDEX: Record<PatternType, number> = {
  polos: 0, garis_horizontal: 1, garis_vertikal: 2, blok: 3, gradasi: 4, titik: 5, bintang: 6,
};

/* Zona warna dibaca dari atribut `_zone` yang di-bake ke GLB oleh
 * scripts/bake-zones.mjs (0 badan, 1 lengan, 2 kerah, 3 manset/hem).
 * Segitiga di batas zona sudah dipotong di sana, jadi tiap segitiga satu
 * zona dan tidak ada gradasi/rembes antar bagian. Untuk GLB lama tanpa
 * `_zone`, dipakai klasifikasi prosedural posisi sebagai fallback.
 * Pola dasar hanya di badan, di bawah patch desain sehingga tidak menimpa
 * artwork/logo di dada. */
const ZONE_GLSL = /* glsl */ `
uniform vec3 uBody; uniform vec3 uSleeve; uniform vec3 uCollar;
uniform vec3 uCuff; uniform vec3 uPatternColor;
uniform int uPattern; uniform int uGarment;
uniform int uVariant; uniform float uHasZone;
uniform sampler2D uFullFront; uniform sampler2D uFullBack;
uniform float uHasFullFront; uniform float uHasFullBack;
uniform float uFullScale; uniform vec2 uFullOffset;
uniform vec3 uBoundsCenter; uniform vec3 uBoundsSize;
varying vec3 vLocalPos;
varying float vZone;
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
vec3 zoneColorHeuristic(vec3 p) {
  float ax = abs(p.x);
  float syari = uGarment == 4 ? 1.0 : 0.0;
  float sleeve = zss(0.44, 0.55, ax);
  // Kerah: area leher tengah atas. Hoodie: hood di belakang atas.
  float collar = zss(mix(0.68, 0.88, syari), mix(0.80, 1.0, syari), p.y)
               * (1.0 - zss(0.22, 0.34, ax));
  if (uVariant == 1) {
    // Trim V asli model V-neck: pita diagonal dari sisi leher
    // (±0,21, 0,92) bertemu di tengah dada (0, 0,57).
    float vline = 0.21 * clamp((p.y - 0.57) / 0.35, 0.0, 1.0);
    float vtrim = (1.0 - zss(0.028, 0.05, abs(ax - vline)))
                * zss(0.54, 0.60, p.y) * (1.0 - zss(0.90, 0.96, p.y));
    collar = max(collar * (1.0 - zss(0.60, 0.72, p.y)), vtrim);
  }
  if (uVariant == 2) {
    // Polo Mint: band kerah mengelilingi leher + dua flap lipat di dada
    // atas; placket dan kancing di tengah dada tetap warna badan.
    float band = zss(0.80, 0.86, p.y) * (1.0 - zss(0.21, 0.30, ax));
    float flap = zss(0.645, 0.705, p.y) * (1.0 - zss(0.17, 0.275, ax)) * zss(0.10, 0.19, p.z);
    collar = max(band, flap);
  }
  if (uGarment == 3) {
    float hood = zss(0.55, 0.75, p.y) * (1.0 - zss(-0.02, 0.16, p.z))
               * (1.0 - zss(0.30, 0.44, ax));
    collar = max(collar, hood);
  }
  // Manset: ujung lengan. Hem bawah badan memakai warna manset juga.
  float cuff = 0.0;
  if (uGarment == 0) cuff = zss(uVariant == 1 ? 0.60 : uVariant == 2 ? 0.61 : 0.68, uVariant == 1 ? 0.70 : uVariant == 2 ? 0.68 : 0.78, ax)
                       * zss(uVariant == 2 ? 0.0 : 0.10, uVariant == 2 ? 0.06 : 0.28, p.y);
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
vec3 applyFullPrint(vec3 col, vec3 p) {
  if (uHasFullFront < 0.5 && uHasFullBack < 0.5) return col;
  vec2 norm = vec2(
    (p.x - uBoundsCenter.x) / max(uBoundsSize.x, 0.001),
    (p.y - uBoundsCenter.y) / max(uBoundsSize.y, 0.001)
  );
  vec2 uv = (norm - uFullOffset) / max(uFullScale, 0.1) + 0.5;
  bool isFront = p.z >= uBoundsCenter.z;
  float hasSide = isFront ? uHasFullFront : uHasFullBack;
  if (hasSide < 0.5) return col;
  vec2 suv = isFront ? uv : vec2(1.0 - uv.x, uv.y);
  if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) return col;
  vec4 tex = isFront ? texture2D(uFullFront, suv) : texture2D(uFullBack, suv);
  return mix(col, tex.rgb, tex.a);
}
vec3 zoneColor(vec3 p, float zone) {
  vec3 col;
  if (uHasZone > 0.5) {
    float z = floor(zone + 0.5);
    if (z < 0.5) col = applyPattern(uBody, p, 1.0);
    else if (z < 1.5) col = uSleeve;
    else if (z < 2.5) col = uCollar;
    else col = uCuff;
  } else {
    col = zoneColorHeuristic(p);
  }
  return applyFullPrint(col, p);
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

/* Crew-neck, V-neck, dan Polo masing-masing memakai aset GLB Mint CC0
 * sendiri. Band mandarin tertutup untuk kaos syar'i tetap tambahan
 * geometri di atas model lengan panjang hasil reshape. */
function makeMandarinCollar(colorHex: string) {
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex), roughness: 0.94, metalness: 0,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const group = new THREE.Group();
  const neckY = 1.04, neckR = 0.195, h = 0.2;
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
  return { collar: group, materials: [material] };
}

type CollarMaterial = THREE.MeshStandardMaterial & { userData: { factor?: number; button?: boolean } };
export function applyCollarColor(materials: THREE.MeshStandardMaterial[], colorHex: string) {
  for (const m of materials as CollarMaterial[]) {
    if (m.userData.button) {
      const c = new THREE.Color(colorHex);
      const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      m.color.set(lum < 0.45 ? "#ece5d8" : "#5b6068");
    } else {
      m.color.set(colorHex).multiplyScalar(m.userData.factor ?? 1);
    }
  }
}

/** Preview 3D: GLB dari /models + desain sebagai tekstur canvas pada patch
 *  permukaan dada/punggung (seperti prototype), sehingga desain mengikuti
 *  putaran kaos. Zoom: roda mouse, pinch dua jari, tombol +/-.
 *  Bila model gagal dimuat, fallback ilustrasi SVG + overlay sederhana. */
function makeEmptyTex() {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export default function GarmentPreview({ garment, colorHex, layers, angle, zoom = 1, onAngle, onZoom, showPrintArea = false, heightClass = "h-[380px]", zoneColors, pattern = "polos", patternColor = "#ffffff", collar, viewMode = "3d", fullPrint, snapshotRef, onReady }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const matsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const collarMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const collarGroupRef = useRef<THREE.Group | null>(null);
  const renderRef = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } | null>(null);
  const emptyTexRef = useRef<THREE.Texture | null>(null);
  if (!emptyTexRef.current) emptyTexRef.current = makeEmptyTex();
  const fullTexRef = useRef<{ front: THREE.Texture | null; back: THREE.Texture | null }>({ front: null, back: null });
  const uniformsRef = useRef({
    uBody: { value: new THREE.Color(colorHex) },
    uSleeve: { value: new THREE.Color(colorHex) },
    uCollar: { value: new THREE.Color(colorHex) },
    uCuff: { value: new THREE.Color(colorHex) },
    uPatternColor: { value: new THREE.Color(patternColor) },
    uPattern: { value: PATTERN_INDEX[pattern] },
    uGarment: { value: GARMENT_INDEX[garment] },
    uVariant: { value: 0 },
    uFullFront: { value: emptyTexRef.current },
    uFullBack: { value: emptyTexRef.current },
    uHasFullFront: { value: 0 },
    uHasFullBack: { value: 0 },
    uFullScale: { value: 1 },
    uFullOffset: { value: new THREE.Vector2(0, 0) },
    uBoundsCenter: { value: new THREE.Vector3(0, 0, 0) },
    uBoundsSize: { value: new THREE.Vector3(1, 1, 1) },
  });
  const planesRef = useRef<Record<Side, DesignPlane> | null>(null);
  const imageCache = useRef(new Map<string, HTMLImageElement>());
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [variantMissing, setVariantMissing] = useState(false);
  const [zoomValue, setZoomValue] = useState(zoom);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; angle: number }>({ x: 0, angle: 0 });
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  // Varian kerah beraset sendiri hanya untuk kaos lengan pendek.
  const variant: "crew" | "vneck" | "polo" =
    garment === "kaos_pendek" && (collar === "vneck" || collar === "polo") ? collar : "crew";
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
    setLoaded(false); setFailed(false); setVariantMissing(false);
    // Syar'i memakai basis lengan panjang yang dibentuk ulang, bukan
    // GLB kurta ramping berwarna (lihat reshapeSyariGeometry). Kaos
    // pendek memuat aset varian kerahnya sendiri.
    const primaryUrl = garment === "kaos_syari" ? MODEL_FILE.kaos_panjang
      : garment === "kaos_pendek" ? SHORT_SLEEVE_MODEL_FILE[variant]
      : MODEL_FILE[garment];
    const loadModel = (url: string, allowFallback: boolean) => loader.load(
      url,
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
                /* Warna zona/pola via shader; diffuse dasar putih karena
                 * warna final dihitung zoneColor(). `_zone` hasil bake
                 * (glTF `_ZONE` di-lowercase GLTFLoader). */
                std.color.set("#ffffff");
                const hasZone = mesh.geometry.attributes._zone !== undefined;
                std.onBeforeCompile = (shader) => {
                  Object.assign(shader.uniforms, uniformsRef.current);
                  shader.uniforms.uHasZone = { value: hasZone ? 1 : 0 };
                  shader.vertexShader = shader.vertexShader
                    .replace("#include <common>", "#include <common>\nvarying vec3 vLocalPos;\nvarying float vZone;\nattribute float _zone;")
                    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocalPos = position;\nvZone = _zone;");
                  shader.fragmentShader = shader.fragmentShader
                    .replace("#include <common>", "#include <common>\n" + ZONE_GLSL)
                    .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = zoneColor(vLocalPos, vZone);");
                };
                std.customProgramCacheKey = () => (hasZone ? "zone-fullprint-v3-baked" : "zone-fullprint-v3-heur");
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
          bm.geometry.computeBoundingBox();
          const bb = bm.geometry.boundingBox;
          if (bb) {
            bb.getCenter(uniformsRef.current.uBoundsCenter.value);
            bb.getSize(uniformsRef.current.uBoundsSize.value);
          }
          (["front", "back"] as Side[]).forEach((side) => {
            const patch = new THREE.Mesh(buildPrintPatch(bm.geometry, garment, side === "back"), planes[side].material);
            patch.renderOrder = 2;
            planes[side].mesh = patch;
            bm.add(patch);
          });
        }
        group.add(model);
        setLoaded(true); setFailed(false); onReady?.();
        drawSideRef.current("front");
        drawSideRef.current("back");
      },
      undefined,
      () => {
        if (disposed) return;
        // File varian kerah adalah binary yang di-commit terpisah;
        // sebelum binary-nya masuk server, deploy tidak boleh rusak:
        // fallback ke model crew tanpa patch kerah, dengan badge jujur.
        if (allowFallback) {
          setVariantMissing(true);
          loadModel(SHORT_SLEEVE_MODEL_FILE.crew, false);
        } else { setFailed(true); setLoaded(false); onReady?.(); }
      },
    );
    loadModel(primaryUrl, garment === "kaos_pendek" && variant !== "crew");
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
  }, [garment, variant]);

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
    u.uVariant.value = variantMissing ? 0 : variant === "polo" ? 2 : variant === "vneck" ? 1 : 0;
    applyCollarColor(collarMatsRef.current, zoneColors?.collar ?? colorHex);
  }, [zoneColors, pattern, patternColor, garment, colorHex, loaded, variant, variantMissing]);

  // Tekstur full-print (planar projection depan & belakang).
  useEffect(() => {
    const u = uniformsRef.current;
    u.uFullScale.value = fullPrint?.scale ?? 1;
    u.uFullOffset.value.set(fullPrint?.offsetX ?? 0, fullPrint?.offsetY ?? 0);
  }, [fullPrint?.scale, fullPrint?.offsetX, fullPrint?.offsetY]);

  useEffect(() => {
    const u = uniformsRef.current;
    const loader = new THREE.TextureLoader();
    let cancelled = false;
    (["front", "back"] as const).forEach((side) => {
      const src = fullPrint?.[side] ?? null;
      const old = fullTexRef.current[side];
      if (!src) {
        if (old) { old.dispose(); fullTexRef.current[side] = null; }
        if (side === "front") { u.uFullFront.value = emptyTexRef.current!; u.uHasFullFront.value = 0; }
        else { u.uFullBack.value = emptyTexRef.current!; u.uHasFullBack.value = 0; }
        return;
      }
      loader.load(src, (tex) => {
        if (cancelled) { tex.dispose(); return; }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        if (old && old !== tex) old.dispose();
        fullTexRef.current[side] = tex;
        if (side === "front") { u.uFullFront.value = tex; u.uHasFullFront.value = 1; }
        else { u.uFullBack.value = tex; u.uHasFullBack.value = 1; }
      });
    });
    return () => { cancelled = true; };
  }, [fullPrint?.front, fullPrint?.back]);

  useEffect(() => () => {
    fullTexRef.current.front?.dispose();
    fullTexRef.current.back?.dispose();
    emptyTexRef.current?.dispose();
  }, []);

  // Kerah tambahan di atas model: hanya band mandarin syar'i.
  // Crew/V-neck/Polo/hoodie memakai kerah/hood bawaan aset GLB-nya.
  useEffect(() => {
    const model = modelRef.current;
    if (!model || !loaded) return;
    if (collarGroupRef.current) {
      model.remove(collarGroupRef.current);
      collarGroupRef.current = null;
      collarMatsRef.current = [];
    }
    if (garment === "kaos_syari") {
      const built = makeMandarinCollar(zoneColors?.collar ?? colorHex);
      collarGroupRef.current = built.collar;
      collarMatsRef.current = built.materials;
      model.add(built.collar);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garment, variant, loaded]);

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
      className={`relative w-full max-w-full ${heightClass} select-none overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_50%_18%,#ffffff,#e8eef7_72%)] ${onAngle ? "touch-none" : "touch-pan-y"}`}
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
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 rounded-full bg-white/85 px-3 py-1 text-xs font-bold text-slate-500">Menyiapkan 3D…</div>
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
                  <img src={l.image} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} className="w-full object-contain" style={{ height: "auto", maxHeight: chest ? 64 : bottom ? 96 : 150 }} />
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
          pattern={pattern} patternColor={patternColor} collar={collar} layers={layers} showPrintArea={showPrintArea} />
      )}
      {layers.length > 0 && viewMode === "3d" && (
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-extrabold text-brand">
          {side === "front" ? "Sisi Depan" : "Sisi Belakang"}
        </span>
      )}
      {onAngle && viewMode === "3d" && (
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
      {variantMissing && loaded && (
        <span className="absolute right-3 top-3 rounded-full bg-amber-100 px-3 py-1.5 text-[11px] font-bold text-amber-800">
          Model {variant === "polo" ? "Polo" : "V-neck"} belum tersedia di server, menampilkan crew-neck.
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
function TextureView({ garment, colorHex, zoneColors, pattern, patternColor, collar, layers, showPrintArea }: {
  garment: GarmentType; colorHex: string; zoneColors?: ZoneColors;
  pattern: PatternType; patternColor: string; collar?: CollarType; layers: DesignLayer[]; showPrintArea: boolean;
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
    const pw = W / panels.length;
    const long = garment !== "kaos_pendek";
    const syari = garment === "kaos_syari";
    const hoodie = garment === "hoodie";

    panels.forEach((side, pi) => {
      const cx = pi * pw + pw / 2;
      const topY = 76;
      const bw = hasBack ? 260 : 300;
      const bh = hasBack ? (syari ? 460 : 390) : (syari ? 490 : 410);
      const flare = syari ? 38 : 6;
      const shoulderY = topY + 28;
      const neckHalf = bw * 0.21;
      const neckDrop = side === "front" ? (collar === "vneck" ? 18 : 34) : 14;
      const armholeY = topY + (bw * 0.42);
      const hemY = topY + bh;
      const strokeCol = "rgba(15,23,42,.22)";

      // Koordinat siluet badan (proporsi kaos realistis).
      const bodyPath = new Path2D();
      bodyPath.moveTo(cx - neckHalf, topY);
      bodyPath.lineTo(cx - bw / 2, shoulderY);
      bodyPath.quadraticCurveTo(cx - bw / 2 + 12, armholeY * 0.72 + shoulderY * 0.28, cx - bw / 2 + 8, armholeY);
      bodyPath.lineTo(cx - bw / 2 - flare, hemY);
      bodyPath.quadraticCurveTo(cx, hemY + 10, cx + bw / 2 + flare, hemY);
      bodyPath.lineTo(cx + bw / 2 - 8, armholeY);
      bodyPath.quadraticCurveTo(cx + bw / 2 - 12, armholeY * 0.72 + shoulderY * 0.28, cx + bw / 2, shoulderY);
      bodyPath.lineTo(cx + neckHalf, topY);
      bodyPath.quadraticCurveTo(cx, topY + neckDrop, cx - neckHalf, topY);
      bodyPath.closePath();

      // Bayangan lembut di belakang baju.
      g.save();
      g.shadowColor = "rgba(15,23,42,.12)";
      g.shadowBlur = 24;
      g.shadowOffsetY = 12;

      // Lengan kiri & kanan dengan manset mengikuti kemiringan ujung lengan.
      [-1, 1].forEach((sgn) => {
        const sx = cx + sgn * (bw / 2);
        const ax = cx + sgn * (bw / 2 - 8);
        const outerX = sx + sgn * (long ? bw * 0.34 : bw * 0.30);
        const outerY = shoulderY + (long ? bh * 0.80 : bw * 0.38);
        const innerX = sx + sgn * (long ? bw * 0.16 : bw * 0.14);
        const innerY = armholeY + (long ? bh * 0.56 : bw * 0.20);

        const slv = new Path2D();
        slv.moveTo(sx, shoulderY);
        slv.lineTo(outerX, outerY);
        slv.lineTo(innerX, innerY);
        slv.lineTo(ax, armholeY);
        slv.closePath();

        g.fillStyle = z.sleeves;
        g.fill(slv);
        g.strokeStyle = strokeCol;
        g.lineWidth = 2;
        g.stroke(slv);

        // Manset sejajar ujung lengan (interpolasi sepanjang tepi lengan).
        const t = long ? 0.08 : 0.16;
        const cOuterX = outerX + (sx - outerX) * t;
        const cOuterY = outerY + (shoulderY - outerY) * t;
        const cInnerX = innerX + (ax - innerX) * t;
        const cInnerY = innerY + (armholeY - innerY) * t;

        const cuff = new Path2D();
        cuff.moveTo(outerX, outerY);
        cuff.lineTo(innerX, innerY);
        cuff.lineTo(cInnerX, cInnerY);
        cuff.lineTo(cOuterX, cOuterY);
        cuff.closePath();
        g.fillStyle = z.cuff;
        g.fill(cuff);
        g.strokeStyle = strokeCol;
        g.lineWidth = 1.5;
        g.stroke(cuff);
      });

      // Badan + pola ter-clip siluet.
      g.fillStyle = z.body;
      g.fill(bodyPath);
      g.restore();

      g.save();
      g.clip(bodyPath);
      g.fillStyle = patternColor;
      const left = cx - bw / 2 - flare, right = cx + bw / 2 + flare;
      if (pattern === "garis_horizontal") {
        for (let y = topY; y < hemY + 12; y += 34) g.fillRect(left, y, right - left, 14);
      } else if (pattern === "garis_vertikal") {
        for (let x = left; x < right; x += 34) g.fillRect(x, topY, 14, bh + 16);
      } else if (pattern === "blok") {
        g.fillRect(left, topY + bh * 0.52, right - left, bh * 0.52);
      } else if (pattern === "gradasi") {
        const grad = g.createLinearGradient(0, hemY, 0, topY);
        grad.addColorStop(0, z.body);
        grad.addColorStop(1, patternColor);
        g.fillStyle = grad;
        g.fillRect(left, topY, right - left, bh + 16);
      } else if (pattern === "titik") {
        for (let y = topY + 24; y < hemY; y += 38)
          for (let x = left + 22; x < right; x += 38) {
            g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill();
          }
      } else if (pattern === "bintang") {
        g.font = "24px sans-serif"; g.textAlign = "center";
        for (let y = topY + 34; y < hemY; y += 48)
          for (let x = left + 28; x < right; x += 48) g.fillText("★", x, y);
      }

      // Hem bawah mengikuti warna manset.
      g.fillStyle = z.cuff;
      g.fillRect(left, hemY - 18, right - left, 32);

      // Garis jahitan halus di area hem.
      g.strokeStyle = "rgba(15,23,42,.2)";
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(left, hemY - 18);
      g.lineTo(right, hemY - 18);
      g.stroke();
      g.setLineDash([]);
      g.restore();

      g.strokeStyle = strokeCol;
      g.lineWidth = 2;
      g.stroke(bodyPath);

      // Detail hoodie (kantong kangguru + tali).
      if (hoodie && side === "front") {
        const pTop = hemY - 118, pBot = hemY - 34;
        const pHalf = bw * 0.27;
        g.fillStyle = "rgba(0,0,0,.07)";
        g.strokeStyle = strokeCol;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(cx - pHalf * 0.72, pTop);
        g.lineTo(cx + pHalf * 0.72, pTop);
        g.lineTo(cx + pHalf, pTop + 42);
        g.lineTo(cx + pHalf, pBot);
        g.lineTo(cx - pHalf, pBot);
        g.lineTo(cx - pHalf, pTop + 42);
        g.closePath();
        g.fill();
        g.stroke();
      }

      // Kerah proporsional.
      g.fillStyle = z.collar;
      g.strokeStyle = strokeCol;
      g.lineWidth = 1.8;
      if (hoodie) {
        g.beginPath();
        g.moveTo(cx - neckHalf - 10, topY + 8);
        g.quadraticCurveTo(cx - neckHalf - 22, topY - 46, cx, topY - 52);
        g.quadraticCurveTo(cx + neckHalf + 22, topY - 46, cx + neckHalf + 10, topY + 8);
        g.quadraticCurveTo(cx, topY + 26, cx - neckHalf - 10, topY + 8);
        g.closePath();
        g.fill();
        g.stroke();
        if (side === "front") {
          g.strokeStyle = "#f8fafc";
          g.lineWidth = 4;
          g.lineCap = "round";
          [-1, 1].forEach((sgn) => {
            g.beginPath();
            g.moveTo(cx + sgn * 16, topY + 18);
            g.lineTo(cx + sgn * 18, topY + 72);
            g.stroke();
          });
          g.lineCap = "butt";
        }
      } else if (collar === "vneck" && side === "front") {
        g.beginPath();
        g.moveTo(cx - neckHalf, topY);
        g.lineTo(cx, topY + 62);
        g.lineTo(cx + neckHalf, topY);
        g.lineTo(cx + neckHalf - 13, topY + 4);
        g.lineTo(cx, topY + 46);
        g.lineTo(cx - neckHalf + 13, topY + 4);
        g.closePath();
        g.fill();
        g.stroke();
      } else if (collar === "polo" && side === "front") {
        // Leher dalam.
        g.beginPath();
        g.moveTo(cx - neckHalf, topY);
        g.quadraticCurveTo(cx, topY + 20, cx + neckHalf, topY);
        g.quadraticCurveTo(cx, topY + 8, cx - neckHalf, topY);
        g.closePath();
        g.fillStyle = "rgba(15,23,42,.2)";
        g.fill();

        // Placket vertikal rapi + 2 kancing.
        const plW = 24, plH = 82;
        g.fillStyle = z.collar;
        g.fillRect(cx - plW / 2, topY + 18, plW, plH);
        g.strokeStyle = strokeCol;
        g.lineWidth = 1.5;
        g.strokeRect(cx - plW / 2, topY + 18, plW, plH);
        g.fillStyle = "rgba(15,23,42,.6)";
        [44, 72].forEach((dy) => {
          g.beginPath();
          g.arc(cx, topY + dy, 3.8, 0, Math.PI * 2);
          g.fill();
        });

        // Daun kerah kiri & kanan melengkung natural.
        g.fillStyle = z.collar;
        g.strokeStyle = strokeCol;
        g.lineWidth = 1.6;
        [-1, 1].forEach((sgn) => {
          g.beginPath();
          g.moveTo(cx + sgn * 4, topY + 14);
          g.lineTo(cx + sgn * (neckHalf + 10), topY + 2);
          g.lineTo(cx + sgn * (neckHalf - 4), topY + 38);
          g.lineTo(cx + sgn * 10, topY + 46);
          g.closePath();
          g.fill();
          g.stroke();
        });
      } else {
        // Rib kerah bulat (crew neck) / belakang.
        g.beginPath();
        g.moveTo(cx - neckHalf, topY);
        g.quadraticCurveTo(cx, topY + neckDrop, cx + neckHalf, topY);
        g.lineTo(cx + neckHalf - 10, topY + 4);
        g.quadraticCurveTo(cx, topY + neckDrop + 12, cx - neckHalf + 10, topY + 4);
        g.closePath();
        g.fill();
        g.stroke();
      }

      // Garis jahitan bahu & area cetak tipis.
      if (showPrintArea) {
        g.save();
        g.strokeStyle = "rgba(15,23,42,.18)";
        g.lineWidth = 1.2;
        g.setLineDash([4, 4]);
        const printW = bw * 0.62, printH = bh * 0.48;
        const printY = topY + (collar === "polo" && side === "front" ? 118 : 96);
        g.strokeRect(cx - printW / 2, printY, printW, printH);
        g.restore();
      }

      // Elemen desain pada posisi preset (ruang pakaian 0-100).
      for (const l of layers) {
        if (!l.visible || l.side !== side) continue;
        const lx = cx + ((l.x - 50) / 100) * bw * 0.92;
        const ly = topY + 72 + (l.y / 100) * (bh - 130);
        g.save();
        g.translate(lx, ly);
        g.rotate((l.rotation * Math.PI) / 180);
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
            const box = (chest ? 64 : 150) * l.scale;
            const r = Math.min(box / img.naturalWidth, box / img.naturalHeight);
            g.drawImage(img, -img.naturalWidth * r / 2, -img.naturalHeight * r / 2, img.naturalWidth * r, img.naturalHeight * r);
          }
        } else if (l.icon) {
          g.font = `${Math.round((l.text ? 40 : 54) * l.scale)}px sans-serif`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(l.icon, 0, l.text ? -18 : 0);
        }
        if (l.text?.trim()) {
          g.fillStyle = l.color;
          g.font = `800 ${Math.round((chest ? 16 : 24) * l.scale)}px system-ui,sans-serif`;
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(l.text.trim().toUpperCase(), 0, l.image ? 76 * l.scale : l.icon ? 28 : 0);
        }
        g.restore();
      }

      // Label panel bawah (pill rapi).
      const label = side === "front" ? "DEPAN" : "BELAKANG";
      g.font = "800 15px system-ui,sans-serif";
      const tw = g.measureText(label).width + 28;
      const lyPill = H - 52;
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.roundRect(cx - tw / 2, lyPill, tw, 32, 16);
      g.fill();
      g.strokeStyle = "#cbd5e1";
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = "#334155";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, cx, lyPill + 16);
    });
  }, [garment, colorHex, zoneColors, pattern, patternColor, collar, layers, hasBack, showPrintArea]);

  return (
    <div className="absolute inset-0 grid place-items-center bg-[#eef2f8]">
      <canvas ref={canvasRef} width={960} height={640}
        className="h-full w-full object-contain" aria-label="Mode Texture pola 2D" />
    </div>
  );
}
