"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Settings } from "@/lib/types";

export default function Pengaturan() {
  const { state, set, toast, demoMode } = useStore();
  const [s, setS] = useState<Settings>(state.settings);
  const field = (label: string, key: keyof Settings, area = false) => (
    <div>
      <label className="label">{label}</label>
      {area
        ? <textarea className="input" rows={4} value={String(s[key])} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
        : <input className="input" value={String(s[key])} onChange={(e) => setS({ ...s, [key]: e.target.value })} />}
    </div>
  );
  return (
    <div>
      <h1 className="text-3xl font-black">Pengaturan Toko</h1>
      <div className="card mt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {field("Nama toko", "storeName")}
          {field("Nomor WA admin", "wa")}
          {field("Alamat toko", "address")}
          {field("Estimasi produksi", "productionDays")}
        </div>
        {field("Template pesan WhatsApp (variabel: {nama} {toko} {faktur} {pesanan} {total} {status} {produksi})", "waTemplate", true)}
        {field("Aturan retur", "returnPolicy", true)}
        <button className="btn-primary mt-5" onClick={() => { set({ settings: s }); toast("Pengaturan tersimpan dan dipakai di faktur serta pesan WhatsApp."); }}>
          Simpan Pengaturan
        </button>
      </div>
      <div className="card mt-4">
        <h2 className="font-black">Koneksi Supabase</h2>
        <p className="mt-1 text-sm text-slate-600">
          {demoMode
            ? "Mode demo aktif: katalog Supabase belum terbaca (migrasi/seed belum dijalankan atau tabel kosong). Ikuti docs/SUPABASE_SETUP.md."
            : "Terhubung ke Supabase: katalog dibaca dari tabel products."}
        </p>
        <p className="mt-2 text-sm text-slate-500">
          URL & publishable key dibaca dari <code>.env.local</code> (tidak di-commit). Jangan pernah menaruh service_role key di client.
        </p>
      </div>
    </div>
  );
}
