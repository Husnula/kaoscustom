"use client";
import Link from "next/link";
import BuyerChrome from "@/components/BuyerChrome";
import LazyGarmentPreview from "@/components/LazyGarmentPreview";
import GarmentPoster from "@/components/GarmentPoster";
import { normalizePhotoUrl } from "@/lib/photo-url";
import Icon, { type IconName } from "@/components/Icon";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import { GARMENT_LABEL } from "@/lib/types";
import { artUriById } from "@/lib/template-art";
import { useState } from "react";

const STEPS: { title: string; body: string; icon: IconName }[] = [
  { title: "Desain", body: "Pilih model pakaian, warna, lalu tempel logo atau teks di posisi yang kamu mau.", icon: "pen" },
  { title: "Pratinjau", body: "Putar model ke depan dan belakang. Cek besar dan letak desain sebelum memesan.", icon: "rotate" },
  { title: "Pesan", body: "Isi jumlah per ukuran, lihat totalnya langsung, lalu terima faktur dan nomor pesanan.", icon: "receipt" },
];

const REASONS = [
  { title: "Posisi desain terlihat", body: "Logo dan teks tampil di sisi depan atau belakang, sama seperti posisi cetaknya." },
  { title: "Warna bebas hex", body: "Di luar palet preset, masukkan kode hex apa pun. Admin mengonfirmasi ketersediaan kainnya." },
  { title: "Diskon dihitung otomatis", body: "Harga bertingkat muncul saat kamu mengisi matriks ukuran, bukan setelah bayar." },
  { title: "Faktur siap cetak", body: "Faktur A4 atau thermal terbit otomatis dan bisa dikirim lewat WhatsApp." },
];

export default function Home() {
  const { state } = useStore();
  const [angle, setAngle] = useState(-6);
  const { settings } = state;
  const products = state.products.filter((p) => p.active);
  const waNumber = settings.wa.replace(/[^0-9]/g, "").replace(/^0/, "62");

  return (
    <BuyerChrome>
      <section className="grid items-center gap-5 sm:gap-6 lg:grid-cols-[1.05fr_.95fr] lg:gap-10">
        <div>
          <h1 className="text-[28px] font-black leading-[1.12] tracking-tight sm:text-4xl sm:leading-[1.06] md:text-5xl">
            Desain kaos sendiri, lihat hasilnya dalam 3D
          </h1>
          <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-slate-600 sm:mt-4 sm:text-base">
            Pilih model, warna bebas hex, tempel logo dan teks, lalu putar dari segala sisi. Bisa mulai satu pcs.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
            <Link href="/studio" className="btn-primary min-w-[140px] flex-1 sm:flex-none">Mulai Desain</Link>
            <Link href="/katalog" className="btn-ghost min-w-[140px] flex-1 sm:flex-none">Lihat Katalog</Link>
          </div>
        </div>
        <LazyGarmentPreview garment="kaos_pendek" colorHex="#173f7a" angle={angle} onAngle={setAngle} heightClass="h-[330px] sm:h-[420px]"
          layers={[
            { id: "h1", side: "front", kind: "template", image: artUriById("kelas-angkatan"), label: "Kelas / Angkatan", text: "", color: "#fff", preset: "tengah_depan", x: 50, y: 45, scale: 1.3, rotation: 0, visible: true },
          ]} />
      </section>

      <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 sm:mt-8">
        {[
          { label: "Minimal order", value: "1 pcs", icon: "package" as IconName },
          { label: `Diskon mulai ${settings.tier1Qty} pcs`, value: `${settings.tier1Percent}%`, icon: "percent" as IconName },
          { label: `Diskon mulai ${settings.tier2Qty} pcs`, value: `${settings.tier2Percent}%`, icon: "percent" as IconName },
        ].map((s) => (
          <div key={s.label} className="flex min-w-0 items-center gap-2 bg-white px-2.5 py-3 sm:gap-3 sm:px-4 sm:py-4">
            <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand sm:grid"><Icon name={s.icon} className="h-5 w-5" /></span>
            <div>
              <dt className="text-[11px] font-semibold leading-tight text-slate-500 sm:text-sm">{s.label}</dt>
              <dd className="text-base font-black leading-tight sm:text-xl">{s.value}</dd>
            </div>
          </div>
        ))}
      </dl>

      <section className="mt-9 sm:mt-12">
        <h2 className="text-xl font-black tracking-tight sm:text-2xl md:text-3xl">Cara kerja</h2>
        <p className="mt-2 max-w-[60ch] text-slate-600">
          Semua langkah terjadi di browser, tanpa instal aplikasi. Harga dan posisi desain langsung berubah saat kamu mengubahnya.
        </p>
        <ol className="mt-5 grid gap-3 sm:grid-cols-3">
          {STEPS.map((s, idx) => (
            <li key={s.title} className="card relative p-4 sm:p-5">
              <span className="absolute right-4 top-4 text-4xl font-black text-slate-100" aria-hidden>{idx + 1}</span>
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand"><Icon name={s.icon} className="h-6 w-6" /></span>
              <b className="mt-3 block text-lg text-brand">{s.title}</b>
              <p className="mt-1 leading-relaxed text-slate-600">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-9 sm:mt-12">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-black tracking-tight sm:text-2xl md:text-3xl">Pilih model</h2>
          <Link href="/katalog" className="chip">Lihat semua</Link>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          {products.map((p) => (
            <Link key={p.id} href={`/produk?id=${encodeURIComponent(p.id)}`} className="card p-3 transition hover:border-brand/40 hover:shadow-card">
              {normalizePhotoUrl(p.photos?.[0]) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={normalizePhotoUrl(p.photos?.[0])} alt={p.name} loading="lazy" decoding="async" className="h-36 w-full rounded-2xl bg-slate-50 object-contain sm:h-44" />
              ) : (
                <GarmentPoster garment={p.garment} heightClass="h-36 sm:h-44" label={p.name} />
              )}
              <b className="mt-3 block">{p.name}</b>
              <span className="text-sm text-slate-500">{GARMENT_LABEL[p.garment]}</span>
              <div className="mt-1 font-black text-brand">mulai {rupiah(p.basePrice)}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-9 sm:mt-12">
        <h2 className="text-xl font-black tracking-tight sm:text-2xl md:text-3xl">Yang sudah otomatis</h2>
        <ul className="mt-4 grid gap-x-10 sm:grid-cols-2">
          {REASONS.map((r) => (
            <li key={r.title} className="flex gap-3 border-t border-slate-200 py-4">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-brand"><Icon name="check" className="h-4 w-4" /></span>
              <div>
                <b className="block">{r.title}</b>
                <p className="mt-1 text-slate-600">{r.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-9 rounded-3xl bg-brand px-5 py-6 text-white sm:mt-12 sm:px-6 sm:py-8">
        <h2 className="text-xl font-black md:text-2xl">Sudah punya file desain atau pesanan besar?</h2>
        <p className="mt-2 max-w-[60ch] leading-relaxed text-brand-soft">
          Kirim file dan rincian ukuran lewat WhatsApp. Admin bantu cek ketersediaan kain dan hitung totalnya.
        </p>
        <a href={`https://wa.me/${waNumber}?text=${encodeURIComponent("Halo, saya mau tanya pesanan custom.")}`}
          target="_blank" rel="noreferrer" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-5 font-extrabold text-brand transition hover:bg-brand-soft">
          Chat admin di WhatsApp <Icon name="arrowRight" className="h-5 w-5" />
        </a>
      </section>
    </BuyerChrome>
  );
}
