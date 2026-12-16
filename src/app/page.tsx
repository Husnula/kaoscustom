"use client";
import Link from "next/link";
import BuyerChrome from "@/components/BuyerChrome";
import GarmentPreview from "@/components/GarmentPreview";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import { GARMENT_LABEL } from "@/lib/types";
import { useState } from "react";

const STEPS = [
  { title: "Desain", body: "Pilih model pakaian, warna, lalu tempel logo atau teks di posisi yang kamu mau." },
  { title: "Pratinjau", body: "Putar model ke depan dan belakang. Cek besar dan letak desain sebelum memesan." },
  { title: "Pesan", body: "Isi jumlah per ukuran, lihat totalnya langsung, lalu terima faktur dan nomor pesanan." },
];

const REASONS = [
  { title: "Posisi desain terlihat", body: "Logo dan teks tampil di sisi depan atau belakang, sama seperti posisi cetaknya." },
  { title: "Warna bebas hex", body: "Di luar palet preset, masukkan kode hex apa pun. Admin mengonfirmasi ketersediaan kainnya." },
  { title: "Diskon dihitung otomatis", body: "Harga bertingkat muncul saat kamu mengisi matriks ukuran, bukan setelah bayar." },
  { title: "Faktur siap cetak", body: "Faktur A4 atau thermal terbit otomatis dan bisa dikirim lewat WhatsApp." },
];

export default function Home() {
  const { state } = useStore();
  const [angle, setAngle] = useState(-18);
  const { settings } = state;
  const products = state.products.filter((p) => p.active);
  const waNumber = settings.wa.replace(/[^0-9]/g, "").replace(/^0/, "62");

  return (
    <BuyerChrome>
      <section className="grid items-center gap-6 lg:grid-cols-[1.05fr_.95fr] lg:gap-10">
        <div>
          <h1 className="text-4xl font-black leading-[1.06] tracking-tight md:text-5xl">
            Desain kaos sendiri, lihat hasilnya dalam 3D
          </h1>
          <p className="mt-4 max-w-[46ch] leading-relaxed text-slate-600">
            Pilih model, warna bebas hex, tempel logo dan teks, lalu putar dari segala sisi. Bisa mulai satu pcs.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/studio" className="btn-primary">Mulai Desain</Link>
            <Link href="/katalog" className="btn-ghost">Lihat Katalog</Link>
          </div>
        </div>
        <GarmentPreview garment="kaos_pendek" colorHex="#173f7a" angle={angle} onAngle={setAngle} heightClass="h-[420px]"
          layers={[
            { id: "h1", side: "front", kind: "template", icon: "⭐", color: "#fff", preset: "dada_kiri", x: 38, y: 30, scale: 0.5, rotation: 0, visible: true },
            { id: "h2", side: "front", kind: "text", text: "KELAS 12 IPA 1", color: "#fff", preset: "tengah_depan", x: 50, y: 50, scale: 1, rotation: 0, visible: true },
          ]} />
      </section>

      <dl className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 sm:grid-cols-3">
        <div className="bg-white px-4 py-4">
          <dt className="text-sm font-semibold text-slate-500">Minimal order</dt>
          <dd className="text-xl font-black">1 pcs</dd>
        </div>
        <div className="bg-white px-4 py-4">
          <dt className="text-sm font-semibold text-slate-500">Diskon mulai {settings.tier1Qty} pcs</dt>
          <dd className="text-xl font-black">{settings.tier1Percent}%</dd>
        </div>
        <div className="bg-white px-4 py-4">
          <dt className="text-sm font-semibold text-slate-500">Diskon mulai {settings.tier2Qty} pcs</dt>
          <dd className="text-xl font-black">{settings.tier2Percent}%</dd>
        </div>
      </dl>

      <section className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
        <div>
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Cara kerja</h2>
          <p className="mt-3 max-w-[40ch] text-slate-600">
            Semua langkah terjadi di browser, tanpa instal aplikasi. Harga dan posisi desain langsung berubah saat kamu mengubahnya.
          </p>
        </div>
        <ol className="divide-y divide-slate-200 border-y border-slate-200">
          {STEPS.map((s) => (
            <li key={s.title} className="flex gap-4 py-4">
              <b className="w-16 shrink-0 pt-0.5 text-brand">{s.title}</b>
              <span className="text-slate-600">{s.body}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-black tracking-tight md:text-3xl">Pilih model</h2>
          <Link href="/katalog" className="chip">Lihat semua</Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <Link key={p.id} href="/studio" className="card p-3 transition hover:border-brand/40 hover:shadow-card">
              <GarmentPreview garment={p.garment} colorHex="#173f7a" layers={[]} angle={-14} heightClass="h-44" />
              <b className="mt-3 block">{p.name}</b>
              <span className="text-sm text-slate-500">{GARMENT_LABEL[p.garment]}</span>
              <div className="mt-1 font-black text-brand">mulai {rupiah(p.basePrice)}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-black tracking-tight md:text-3xl">Yang sudah otomatis</h2>
        <ul className="mt-4 grid gap-x-10 sm:grid-cols-2">
          {REASONS.map((r) => (
            <li key={r.title} className="border-t border-slate-200 py-4">
              <b className="block">{r.title}</b>
              <p className="mt-1 text-slate-600">{r.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12 rounded-2xl border border-slate-200 bg-white px-5 py-6">
        <h2 className="text-xl font-black">Sudah punya file desain atau pesanan besar?</h2>
        <p className="mt-2 max-w-[60ch] text-slate-600">
          Kirim file dan rincian ukuran lewat WhatsApp. Admin bantu cek ketersediaan kain dan hitung totalnya.
        </p>
        <a href={`https://wa.me/${waNumber}?text=${encodeURIComponent("Halo, saya mau tanya pesanan custom.")}`}
          target="_blank" rel="noreferrer" className="btn-primary mt-4">
          Chat admin di WhatsApp
        </a>
      </section>
    </BuyerChrome>
  );
}
