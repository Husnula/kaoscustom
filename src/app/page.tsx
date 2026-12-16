"use client";
import Link from "next/link";
import BuyerChrome from "@/components/BuyerChrome";
import GarmentPreview from "@/components/GarmentPreview";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import { GARMENT_LABEL } from "@/lib/types";
import { useState } from "react";

export default function Home() {
  const { state } = useStore();
  const [angle, setAngle] = useState(-18);
  return (
    <BuyerChrome>
      <section className="grid items-center gap-5 lg:grid-cols-2">
        <div className="rounded-3xl bg-gradient-to-br from-brand-dark to-teal2 p-6 text-white">
          <span className="rounded-full bg-white/15 px-3 py-1 text-sm font-bold">Satuan bisa • Jumlah banyak lebih hemat</span>
          <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight">Desain pakaianmu sendiri, lihat hasilnya dalam 3D.</h1>
          <p className="mt-3 leading-relaxed text-blue-100">
            Kaos lengan pendek/panjang, sweater, hoodie, sampai kaos syar'i. Ganti warna termasuk hex,
            tempel logo di dada, tambah teks, putar 360° — baru pesan dengan yakin. Satu pcs pun bisa.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/studio" className="btn-teal bg-white !text-brand">Mulai Desain</Link>
            <Link href="/katalog" className="btn-ghost">Lihat Katalog</Link>
          </div>
          <div className="mt-5 flex flex-wrap gap-2 text-sm font-bold">
            <span className="rounded-full bg-white/15 px-3 py-1.5">Diskon {state.settings.tier1Qty}+ pcs {state.settings.tier1Percent}%</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">Diskon {state.settings.tier2Qty}+ pcs {state.settings.tier2Percent}%</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">Produksi {state.settings.productionDays}</span>
          </div>
        </div>
        <GarmentPreview garment="kaos_pendek" colorHex="#173f7a" angle={angle} onAngle={setAngle} heightClass="h-[420px]"
          layers={[
            { id: "h1", side: "front", kind: "template", icon: "⭐", color: "#fff", preset: "dada_kiri", x: 38, y: 30, scale: 0.5, rotation: 0, visible: true },
            { id: "h2", side: "front", kind: "text", text: "KELAS 12 IPA 1", color: "#fff", preset: "tengah_depan", x: 50, y: 50, scale: 1, rotation: 0, visible: true },
          ]} />
      </section>

      <h2 className="mb-3 mt-8 text-2xl font-black">Cara kerja</h2>
      <div className="grid grid-cols-3 gap-3">
        {[["1", "Desain sendiri"], ["2", "Lihat preview 3D"], ["3", "Pesan & lacak"]].map(([n, t]) => (
          <div key={n} className="card text-center">
            <b className="mx-auto mb-2 grid h-8 w-8 place-items-center rounded-full bg-brand-soft text-brand">{n}</b>{t}
          </div>
        ))}
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-2xl font-black">Model populer</h2>
        <Link href="/katalog" className="chip">Lihat semua</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {state.products.filter((p) => p.active).map((p) => (
          <Link key={p.id} href="/studio" className="card p-3">
            <GarmentPreview garment={p.garment} colorHex="#173f7a" layers={[]} angle={-14} heightClass="h-40" />
            <b className="mt-2 block">{p.name}</b>
            <span className="text-sm text-slate-500">{GARMENT_LABEL[p.garment]}</span>
            <div className="font-black text-brand">mulai {rupiah(p.basePrice)}</div>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        <div className="card"><h3 className="font-black">👀 Tidak menebak hasil</h3><p className="text-slate-500">Posisi logo, warna, depan-belakang terlihat sebelum checkout.</p></div>
        <div className="card"><h3 className="font-black">🎨 Warna bebas hex</h3><p className="text-slate-500">Di luar palet preset, pilih warna apa pun dengan kode hex.</p></div>
        <div className="card"><h3 className="font-black">🧾 Faktur otomatis</h3><p className="text-slate-500">Faktur bisa dicetak dan dikirim lewat WhatsApp.</p></div>
      </div>
    </BuyerChrome>
  );
}
