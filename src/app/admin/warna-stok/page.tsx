"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { SIZES, type Size } from "@/lib/types";

export default function WarnaStok() {
  const { state, addColor, removeColor, setStock, toast } = useStore();
  const [name, setName] = useState("");
  const [hex, setHex] = useState("#4287f5");

  // Stok di Supabase dicatat per produk, warna preset, dan ukuran.
  const stockColor = state.colors.find((c) => c.name === "Navy") ?? state.colors[0];
  const stockOf = (productId: string, color: string, size: string) =>
    state.stock[`${productId}|${color}|${size}`] ?? 0;

  return (
    <div>
      <h1 className="text-3xl font-black">Warna & Stok</h1>
      <div className="card mt-4">
        <h2 className="font-black">Tambah warna preset (hex)</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input type="color" aria-label="Pilih warna" value={hex} onChange={(e) => setHex(e.target.value)} className="h-12 w-14 rounded-xl border p-1" />
          <input aria-label="Kode hex warna" className="input !w-40 uppercase" value={hex} onChange={(e) => setHex(e.target.value)} />
          <input aria-label="Nama warna" className="input flex-1" placeholder="Nama warna, mis. Biru Langit" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-primary" onClick={async () => {
            if (!/^#[0-9A-Fa-f]{6}$/.test(hex) || !name.trim()) return toast("Isi nama dan hex valid, contoh #4287F5");
            const ok = await addColor({ name: name.trim(), hex });
            if (ok) setName("");
          }}>Tambah Warna</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {state.colors.map((c) => (
            <span key={c.id} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pl-2 pr-3 font-bold">
              <span className="h-6 w-6 rounded-full ring-1 ring-slate-300" style={{ background: c.hex }} />
              {c.name} <small className="text-slate-500">{c.hex}</small>
              <button aria-label={`Nonaktifkan ${c.name}`} className="text-red-500" onClick={() => { void removeColor(c.id); }}>×</button>
            </span>
          ))}
          {!state.colors.length && <p className="text-sm text-slate-500">Belum ada warna preset.</p>}
        </div>
        <p className="mt-3 text-sm text-slate-500">Warna yang dihapus dinonaktifkan, bukan dihilangkan, supaya riwayat stok dan pesanan tetap utuh.</p>
      </div>

      <div className="card mt-4 overflow-x-auto">
        <h2 className="font-black">Stok per produk dan ukuran (warna {stockColor?.name ?? "belum ada"})</h2>
        {stockColor && (
          <table className="mt-2 w-full min-w-[560px]">
            <thead><tr><th className="th">Produk</th>{SIZES.map((s) => <th key={s} className="th">{s}</th>)}</tr></thead>
            <tbody>
              {state.products.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="td font-bold">{p.name}</td>
                  {SIZES.map((s) => {
                    const val = stockOf(p.id, stockColor.name, s);
                    return (
                      <td key={s} className="td">
                        <input type="number" min={0} value={val} aria-label={`Stok ${p.name} ukuran ${s}`}
                          className={`input !w-20 ${val <= 5 ? "!border-amber-400 bg-amber-50" : ""}`}
                          onChange={(e) => { void setStock(p.id, stockColor.name, s as Size, Math.max(0, +e.target.value)); }} />
                        {val <= 5 && <div className="text-xs font-bold text-amber-700">Menipis</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-sm text-slate-500">Stok tersimpan per produk, warna, dan ukuran di tabel inventory Supabase.</p>
      </div>
    </div>
  );
}
