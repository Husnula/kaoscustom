"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { uid, type Settings } from "@/lib/types";

export default function HargaPromo() {
  const { state, set, toast } = useStore();
  const [s, setS] = useState<Settings>(state.settings);
  const [code, setCode] = useState("");
  const [percent, setPercent] = useState(5);
  const num = (label: string, key: keyof Settings) => (
    <div>
      <label className="label">{label}</label>
      <input className="input" type="number" value={Number(s[key])} onChange={(e) => setS({ ...s, [key]: +e.target.value })} />
    </div>
  );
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
        <button className="btn-primary mt-5" onClick={() => { set({ settings: s }); toast("Harga tersimpan dan langsung berlaku di Studio."); }}>
          Simpan Harga
        </button>
        <p className="mt-2 text-sm text-slate-500">Harga dasar per produk diatur di menu Produk. Pesanan lama tidak berubah.</p>
      </div>
      <div className="card mt-4">
        <h2 className="font-black">Voucher</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <input aria-label="Kode voucher" className="input !w-44 uppercase" placeholder="KODE" value={code} onChange={(e) => setCode(e.target.value)} />
          <input aria-label="Potongan voucher dalam persen" className="input !w-28" type="number" value={percent} onChange={(e) => setPercent(+e.target.value)} />
          <button className="btn-primary" onClick={() => {
            if (!code.trim()) return toast("Isi kode voucher");
            set({ vouchers: [...state.vouchers, { id: uid(), code: code.trim().toUpperCase(), percent, active: true }] });
            setCode(""); toast("Voucher dibuat");
          }}>Buat Voucher</button>
        </div>
        <div className="mt-3 grid gap-2">
          {state.vouchers.map((v) => (
            <div key={v.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
              <b className="flex-1">{v.code} ({v.percent}%)</b>
              <span className="badge">{v.active ? "Aktif" : "Nonaktif"}</span>
              <button className="btn-ghost" onClick={() => set({ vouchers: state.vouchers.map((x) => x.id === v.id ? { ...x, active: !x.active } : x) })}>
                {v.active ? "Nonaktifkan" : "Aktifkan"}
              </button>
              <button className="btn-ghost !text-red-600" onClick={() => set({ vouchers: state.vouchers.filter((x) => x.id !== v.id) })}>Hapus</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
