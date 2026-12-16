"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { DesignLayer, GarmentType } from "@/lib/types";
import { MODEL_FILE } from "@/lib/types";

interface Props {
  garment: GarmentType; colorHex: string; layers: DesignLayer[];
  angle: number; zoom?: number; onAngle?: (a: number) => void; heightClass?: string;
}

/** Preview 3D: memuat GLB dari /models (hasil `npm run download-models`).
 *  Bila model belum ada, tampil fallback ilustrasi SVG yang tetap mengikuti warna & desain. */
export default function GarmentPreview({ garment, colorHex, layers, angle, zoom = 1, onAngle, heightClass = "h-[380px]" }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<THREE.Group | null>(null);
  const matsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const drag = useRef<{ down: boolean; x: number; angle: number }>({ down: false, x: 0, angle: 0 });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 100);
    camera.position.set(0, 0.1, 4.6);
    // Jarak kamera dihitung dari dimensi model agar pas di semua aspek wadah:
    // lebar efektif memakai sisi terlebar (termasuk saat model diputar).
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

    const loader = new GLTFLoader();
    loader.load(
      MODEL_FILE[garment],
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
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
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              const std = m as THREE.MeshStandardMaterial;
              if (std && "color" in std) { matsRef.current.push(std); std.color.set(colorHex); }
            });
          }
        });
        group.add(model);
        setLoaded(true); setFailed(false);
      },
      undefined,
      () => { if (!disposed) { setFailed(true); setLoaded(false); } },
    );
    let raf = 0;
    let visible = true;
    // Hentikan render saat preview di luar layar supaya beberapa preview di satu halaman tidak membebani GPU.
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
      groupRef.current = null; matsRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garment]);

  useEffect(() => { matsRef.current.forEach((m) => m.color.set(colorHex)); }, [colorHex, loaded]);
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y = THREE.MathUtils.degToRad(angle);
      groupRef.current.scale.setScalar(zoom);
    }
  }, [angle, zoom, loaded]);

  const norm = ((angle % 360) + 360) % 360;
  const side = norm > 90 && norm < 270 ? "back" : "front";
  const squeeze = Math.max(0.25, Math.abs(Math.cos(THREE.MathUtils.degToRad(angle))));

  return (
    <div
      className={`relative ${heightClass} select-none overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_50%_18%,#ffffff,#e8eef7_72%)] touch-pan-y`}
      onPointerDown={(e) => { drag.current = { down: true, x: e.clientX, angle }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current.down && onAngle) onAngle(drag.current.angle + (e.clientX - drag.current.x) * 0.6); }}
      onPointerUp={() => { drag.current.down = false; }}
      onPointerCancel={() => { drag.current.down = false; }}
    >
      <div ref={mountRef} className="absolute inset-0" />
      {failed && <FallbackGarment garment={garment} colorHex={colorHex} angle={angle} />}
      {!loaded && !failed && (
        <div className="absolute inset-0 grid place-items-center text-sm font-bold text-slate-500">Menyiapkan preview 3D…</div>
      )}
      {/* Lapisan desain: koordinat layer adalah ruang pakaian (0–100 melintasi
          badan), jadi overlay dibatasi kotak seukuran pakaian di tengah kartu —
          bukan seluruh kartu — agar preset dada/tengah/bawah akurat di badan. */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[92%] w-[min(66%,360px)]"
        style={{ transform: `translate(-50%,-50%) scaleX(${squeeze})` }}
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
                <img
                  src={l.image}
                  alt="Desain"
                  className="w-full object-contain"
                  style={{ height: "auto", maxHeight: chest ? 64 : bottom ? 96 : 150 }}
                />
              ) : l.icon ? (
                <div className={`${l.text ? "text-4xl" : "text-5xl"} leading-none`}>{l.icon}</div>
              ) : null}
              {l.text && (
                <div
                  className="font-black uppercase leading-tight tracking-wide"
                  style={{ color: l.color, fontSize: chest ? 13 : 20, textShadow: "0 1px 8px rgba(0,0,0,.18)", textWrap: "balance" }}
                >
                  {l.text}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {layers.length > 0 && (
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-extrabold text-brand">
          {side === "front" ? "Sisi Depan" : "Sisi Belakang"}
        </span>
      )}
      {onAngle && (
        <span className="absolute bottom-3 left-3 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white">Seret untuk memutar</span>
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
