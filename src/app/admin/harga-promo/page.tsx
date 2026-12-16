"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import type { Settings } from "@/lib/types";

export default function HargaPromo() {
  const { state, saveSettings, saveVoucher, setVoucherActive, deleteVoucher, toast } = useStore();
  const [s, setS] = useState<Settings>(state.settings);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(5);

  // Pengaturan dari Supabase datang setelah render pertama.
  useEffect(() => { setS(state.settings); }, [state.settings]);

  const num = (label: string, key: keyof Settings) => (
    <div>
      <label className="label">{label}</label>
      <input className="input" type="number" value={Number(s[key])} onChange={(e) => setS({ ...s, [key]: +e.target.value })} />
    </div>
  );

  const voucherLabel = (v: { percent: number; nominal?: number }) =>
    v.percent ? `${v.percent}%` : v.nominal ? `potongan ${rupiah(v.nominal)}` : "-";

  return (
    <div>
      <h1 className="text-3xl font-black">Harga & Promo</h1>
      <div className="card mt-4">
        <h2 className="font-black">Biaya cetak & tambahan</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {num("Cetak depan (Rp)", "printFront")}
          {num("Cetak belakang (Rp)", "printBack")}
          {num("Tambahan XXL /pcs (Rp)", "xxlFee")}
          {num("Ongkir dasar (Rp)", "shipping")}
        </div>
        <h2 className="mt-6 font-black">Diskon tier jumlah</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {num("Tier 1 mulai (pcs)", "tier1Qty")}
          {num("Tier 1 diskon (%)", "tier1Percent")}
          {num("Tier 2 mulai (pcs)", "tier2Qty")}
          {num("Tier 2 diskon (%)", "tier2Percent")}
        </div>
        <button className="btn-primary mt-5" onClick={() => { void saveSettings(s); }}>
          Simpan Harga
        </button>
        <p className="mt-2 text-sm text-slate-500">Harga dasar per produk diatur di menu Produk. Pesanan lama tidak berubah.</p>
      </div>
      <div className="card mt-4">
        <h2 className="font-black">Voucher</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <input aria-label="Kode voucher" className="input !w-44 uppercase" placeholder="KODE" value={code} onChange={(e) => setCode(e.target.value)} />
          <input aria-label="Potongan voucher dalam persen" className="input !w-28" type="number" value={percent} onChange={(e) => setPercent(+e.target.value)} />
          <button className="btn-primary" onClick={async () => {
            if (!code.trim()) return toast("Isi kode voucher");
            if (percent <= 0 || percent > 100) return toast("Potongan voucher harus antara 1 dan 100 persen.");
            const ok = await saveVoucher({ code, percent });
            if (ok) setCode("");
          }}>Buat Voucher</button>
        </div>
        <div className="mt-3 grid gap-2">
          {state.vouchers.map((v) => (
            <div key={v.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
              <b className="flex-1">{v.code} ({voucherLabel(v)})</b>
              <span className="badge">{v.active ? "Aktif" : "Nonaktif"}</span>
              <button className="btn-ghost" onClick={() => { void setVoucherActive(v.id, !v.active); }}>
                {v.active ? "Nonaktifkan" : "Aktifkan"}
              </button>
              <button className="btn-ghost !text-red-600" onClick={() => { void deleteVoucher(v.id); }}>Hapus</button>
            </div>
          ))}
          {!state.vouchers.length && <p className="text-sm text-slate-500">Belum ada voucher.</p>}
        </div>
      </div>
    </div>
  );
}
