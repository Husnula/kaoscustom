"use client";
import { useState } from "react";
import { DUMMY_PHOTOS } from "@/lib/dummy-photos";
import { GARMENT_LABEL, type GarmentType } from "@/lib/types";

/** Poster statis pakaian: foto kaos beneran (render dummy-photos) untuk
 *  kaos pendek, siluet bersih untuk model lain. Dipakai kartu katalog &
 *  beranda agar tidak semua kartu memuat WebGL/GLB sekaligus. */
const POSTER_KEY: Partial<Record<GarmentType, string>> = {
  kaos_pendek: "kelas-angkatan-0",
};

const SILHOUETTE: Record<GarmentType, string> = {
  kaos_pendek: "M145 48 L105 62 L48 132 L104 164 L122 138 L122 345 L278 345 L278 138 L296 164 L352 132 L295 62 L255 48 Q240 82 200 82 Q160 82 145 48 Z",
  kaos_panjang: "M145 48 L105 62 L55 310 L92 320 L118 170 L122 345 L278 345 L282 170 L308 320 L345 310 L295 62 L255 48 Q240 82 200 82 Q160 82 145 48 Z",
  sweater: "M145 48 L105 62 L55 310 L92 320 L118 170 L122 345 L278 345 L282 170 L308 320 L345 310 L295 62 L255 48 Q240 82 200 82 Q160 82 145 48 Z",
  hoodie: "M145 60 L105 72 L55 310 L92 320 L118 175 L122 345 L278 345 L282 175 L308 320 L345 310 L295 72 L255 60 Q240 92 200 92 Q160 92 145 60 Z",
  kaos_syari: "M150 45 L110 60 L62 300 L78 312 L96 190 L104 360 L296 360 L304 190 L322 312 L338 300 L290 60 L250 45 Q235 78 200 78 Q165 78 150 45 Z",
};

export default function GarmentPoster({ garment, heightClass = "h-36 sm:h-52", label }: {
  garment: GarmentType; heightClass?: string; label?: string;
}) {
  const [broken, setBroken] = useState(false);
  const key = POSTER_KEY[garment];
  const src = key ? DUMMY_PHOTOS[key] : undefined;
  return (
    <div className={`relative w-full overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_18%,#ffffff,#e8eef7_72%)] ${heightClass}`}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={label ?? GARMENT_LABEL[garment]} loading="lazy" decoding="async"
          onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-contain" />
      ) : (
        <svg viewBox="0 0 400 400" className="absolute inset-0 m-auto h-[92%]" aria-label={label ?? GARMENT_LABEL[garment]}>
          <path d={SILHOUETTE[garment]} fill="#173f7a" stroke="rgba(0,0,0,.2)" strokeWidth="2" />
          <path d="M145 48 Q160 82 200 82 Q240 82 255 48" fill="none" stroke="rgba(0,0,0,.3)" strokeWidth="9" />
          {garment === "hoodie" && (
            <path d="M160 62 Q200 14 240 62 Q225 92 200 92 Q175 92 160 62Z" fill="#173f7a" stroke="rgba(0,0,0,.3)" strokeWidth="2" />
          )}
        </svg>
      )}
    </div>
  );
}
