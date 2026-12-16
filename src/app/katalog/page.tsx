"use client";
import Link from "next/link";
import { useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import GarmentPreview from "@/components/GarmentPreview";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import { GARMENT_LABEL, type GarmentType } from "@/lib/types";

export default function Katalog() {
  const { state } = useStore();
  const [filter, setFilter] = useState<"semua" | GarmentType>("semua");
  const [q, setQ] = useState("");
  const items = state.products.filter((p) => p.active
    && (filter === "semua" || p.garment === filter)
    && p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <BuyerChrome>
      <h1 className="text-3xl font-black">Katalog Pakaian</h1>
      <input className="input mt-4" placeholder="Cari model…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        <button className={`chip ${filter === "semua" ? "chip-active" : ""}`} onClick={() => setFilter("semua")}>Semua</button>
        {(Object.keys(GARMENT_LABEL) as GarmentType[]).map((g) => (
          <button key={g} className={`chip ${filter === g ? "chip-active" : ""}`} onClick={() => setFilter(g)}>{GARMENT_LABEL[g]}</button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {items.map((p) => (
          <div key={p.id} className="card p-3">
            <GarmentPreview garment={p.garment} colorHex="#173f7a" layers={[]} angle={-14} heightClass="h-52" />
            <div className="mt-2 flex gap-1">
              {state.colors.filter((c) => c.active).slice(0, 6).map((c) => (
                <span key={c.id} className="h-3.5 w-3.5 rounded-full ring-1 ring-slate-300" style={{ background: c.hex }} />
              ))}
            </div>
            <b className="mt-1 block">{p.name}</b>
            <p className="text-sm text-slate-500">{p.material} — {p.description}</p>
            <div className="mt-1 font-black text-brand">mulai {rupiah(p.basePrice)}</div>
            <Link href="/studio" className="btn-primary mt-3 w-full">Desain Ini</Link>
          </div>
        ))}
      </div>
      {!items.length && <div className="card mt-4 text-center text-slate-500">Tidak ada model yang cocok.</div>}
    </BuyerChrome>
  );
}
