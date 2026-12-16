"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import type { Settings } from "@/lib/types";

export default function Pengaturan() {
  const { state, saveSettings, demoMode, dataReady, syncError, session, isAdmin, userEmail, refresh } = useStore();
  const [s, setS] = useState<Settings>(state.settings);

  // Pengaturan dari Supabase datang setelah render pertama.
  useEffect(() => { setS(state.settings); }, [state.settings]);

  const field = (label: string, key: keyof Settings, area = false) => (
    <div>
      <label htmlFor={key} className="label">{label}</label>
      {area
        ? <textarea id={key} className="input" rows={4} value={String(s[key])} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
        : <input id={key} className="input" value={String(s[key])} onChange={(e) => setS({ ...s, [key]: e.target.value })} />}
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
        <button className="btn-primary mt-5" onClick={() => { void saveSettings(s); }}>
          Simpan Pengaturan
        </button>
      </div>
      <div className="card mt-4">
        <h2 className="font-black">Koneksi Supabase</h2>
        <p className="mt-1 text-sm text-slate-600">
          {demoMode
            ? "Mode demo: env Supabase belum diisi, data disimpan di perangkat ini. Ikuti docs/SUPABASE_SETUP.md."
            : dataReady
              ? "Terhubung ke Supabase. Pengaturan, voucher, warna, stok, keranjang, dan pesanan dibaca dari database."
              : "Menghubungkan ke Supabase."}
        </p>
        <p className="mt-2 text-sm text-slate-600">
          {session ? `Masuk sebagai ${userEmail}${isAdmin ? " (admin)" : " (bukan admin)"}.` : "Belum masuk. Perubahan data hanya bisa disimpan oleh akun admin."}
        </p>
        {syncError && <p className="mt-2 text-sm font-semibold text-red-700">Kesalahan terakhir: {syncError}</p>}
        <button className="btn-ghost mt-3" onClick={() => { void refresh(); }}>Muat ulang data</button>
        <p className="mt-2 text-sm text-slate-500">
          URL & publishable key dibaca dari environment saat build. Jangan pernah menaruh service_role key di client.
        </p>
      </div>
    </div>
  );
}
