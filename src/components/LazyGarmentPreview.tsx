"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { DUMMY_PHOTOS } from "@/lib/dummy-photos";
import type { DesignLayer, GarmentType } from "@/lib/types";

/** Preview 3D malas: poster kaos beneran tampil instan, chunk Three.js +
 *  GLB baru dimuat sesudah halaman idle atau saat user menyentuh kartu.
 *  Poster memudar begitu model 3D siap, tanpa lompat layout. */
const GarmentPreview = dynamic(() => import("./GarmentPreview"), { ssr: false });

export default function LazyGarmentPreview({ garment, colorHex, layers, angle, onAngle, heightClass = "h-[330px] sm:h-[420px]", posterKey = "kelas-angkatan-0" }: {
  garment: GarmentType; colorHex: string; layers: DesignLayer[];
  angle: number; onAngle?: (a: number) => void; heightClass?: string; posterKey?: string;
}) {
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [posterBroken, setPosterBroken] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const start = () => setActive(true);
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) {
      const id = ric(start, { timeout: 2500 });
      return () => (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id);
    }
    timer.current = window.setTimeout(start, 1800);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, []);

  const poster = DUMMY_PHOTOS[posterKey];
  return (
    <div
      className={`relative w-full max-w-full ${heightClass} select-none overflow-hidden rounded-3xl border border-slate-200 bg-[radial-gradient(circle_at_50%_18%,#ffffff,#e8eef7_72%)]`}
      onPointerDown={() => setActive(true)}
    >
      {active && (
        <div className="absolute inset-0">
          <GarmentPreview garment={garment} colorHex={colorHex} layers={layers} angle={angle}
            onAngle={onAngle} heightClass="h-full" onReady={() => setReady(true)} />
        </div>
      )}
      {!ready && poster && !posterBroken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} alt="Kaos navy desain Kelas Angkatan" decoding="async" fetchPriority="high"
          onError={() => setPosterBroken(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity duration-500" />
      )}
      {!ready && (
        <>
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-extrabold text-brand">Sisi Depan</span>
          {onAngle && (
            <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white">
              Seret untuk memutar 360°
            </span>
          )}
        </>
      )}
    </div>
  );
}
