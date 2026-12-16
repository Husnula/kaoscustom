"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { SIZES, uid } from "@/lib/types";

export default function WarnaStok() {
  const { state, set, toast } = useStore();
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#4287f5");
  const stockOf = (pid: string, color: string, size: string) => state.stock[`${pid}|${color}|${size}`] ?? 50;
  return (
    <div>
      <h1 className="text-3xl font-black">Warna & Stok</h1>
      <div className="card mt-4">
        <h2 className="font-black">Tambah warna preset (hex)</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input type="color" aria-label="Pilih warna" value={hex} onChange={(e) => setHex(e.target.value)} className="h-12 w-14 rounded-xl border p-1" />
          <input aria-label="Kode hex warna" className="input !w-40 uppercase" value={hex} onChange={(e) => setHex(e.target.value)} />
          <input aria-label="Nama warna" className="input flex-1" placeholder="Nama warna, mis. Biru Langit" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary" onClick={() => {
            if (!/^#[0-9A-Fa-f]{6}$/.test(hex) || !name.trim()) return toast("Isi nama dan hex valid, contoh #4287F5");
            set({ colors: [...state.colors, { id: uid(), name, hex, active: true }] });
            setName(""); toast("Warna preset ditambah dan muncul di Studio.");
          }}>Tambah Warna</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {state.colors.map((c) => (
            <span key={c.id} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pl-2 pr-3 font-bold">
              <span className="h-6 w-6 rounded-full ring-1 ring-slate-300" style={{ background: c.hex }} />
              {c.name} <small className="text-slate-500">{c.hex}</small>
              <button aria-label={`Hapus ${c.name}`} className="text-red-500" onClick={() => set({ colors: state.colors.filter((x) => x.id !== c.id) })}>×</button>
            </span>
          ))}
        </div>
      </div>

      <div className="card mt-4 overflow-x-auto">
        <h2 className="font-black">Stok per produk dan ukuran (contoh warna Navy)</h2>
        <table className="mt-2 w-full min-w-[560px]">
          <thead><tr><th className="th">Produk</th>{SIZES.map((s) => <th key={s} className="th">{s}</th>)}</tr></thead>
          <tbody>
            {state.products.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="td font-bold">{p.name}</td>
                {SIZES.map((s) => {
                  const key = `${p.id}|Navy|${s}`;
                  const val = stockOf(p.id, "Navy", s);
                  return (
                    <td key={s} className="td">
                      <input type="number" min={0} value={val}
                        className={`input !w-20 ${val <= 5 ? "!border-amber-400 bg-amber-50" : ""}`}
                        onChange={(e) => set({ stock: { ...state.stock, [key]: Math.max(0, +e.target.value) } })} />
                      {val <= 5 && <div className="text-xs font-bold text-amber-700">Menipis</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-sm text-slate-500">Di produksi, stok tercatat per produk × warna × ukuran di tabel inventory Supabase.</p>
      </div>
    </div>
  );
}
