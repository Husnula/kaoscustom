"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import type { GarmentType, Product } from "@/lib/types";
import { GARMENT_LABEL, uid } from "@/lib/types";

const blank = (): Product => ({ id: uid(), name: "", garment: "kaos_pendek", material: "", description: "", basePrice: 65000, active: true });

export default function AdminProduk() {
  const { state, set, toast } = useStore();
  const [form, setForm] = useState<Product | null>(null);
  const save = () => {
    if (!form || !form.name.trim()) return toast("Nama produk wajib diisi");
    const exists = state.products.some((p) => p.id === form.id);
    set({ products: exists ? state.products.map((p) => (p.id === form.id ? form : p)) : [...state.products, form] });
    setForm(null); toast(exists ? "Produk diperbarui dan langsung tampil di katalog." : "Produk ditambah dan langsung tampil di katalog.");
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Produk Pakaian</h1>
        <button className="btn-primary" onClick={() => setForm(blank())}>+ Tambah Produk</button>
      </div>
      {form && (
        <div className="card mt-4">
          <h2 className="font-black">{state.products.some((p) => p.id === form.id) ? "Edit" : "Tambah"} Produk</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nama</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className="label">Jenis pakaian</label>
              <select className="input" value={form.garment} onChange={(e) => setForm({ ...form, garment: e.target.value as GarmentType })}>
                {(Object.keys(GARMENT_LABEL) as GarmentType[]).map((g) => <option key={g} value={g}>{GARMENT_LABEL[g]}</option>)}
              </select></div>
            <div><label className="label">Bahan</label><input className="input" value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} /></div>
            <div><label className="label">Harga dasar (Rp)</label><input className="input" type="number" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: +e.target.value })} /></div>
          </div>
          <label className="label">Deskripsi</label>
          <textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <label className="mt-3 flex items-center gap-2 font-bold">
            <input type="checkbox" className="h-5 w-5" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Aktif di katalog
          </label>
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={save}>Simpan</button>
            <button className="btn-ghost" onClick={() => setForm(null)}>Batal</button>
          </div>
        </div>
      )}
      <div className="mt-4 grid gap-3">
        {state.products.map((p) => (
          <div key={p.id} className="card flex flex-wrap items-center gap-3">
            <span aria-hidden className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-sm font-black tracking-tight text-brand">KC</span>
            <div className="flex-1">
              <b>{p.name}</b> <span className="badge">{GARMENT_LABEL[p.garment]}</span>
              <div className="text-sm text-slate-500">{p.material}</div>
              <div className="text-sm text-slate-500">{p.description}</div>
              <div className="font-black text-brand">{rupiah(p.basePrice)}</div>
            </div>
            <span className="badge">{p.active ? "Aktif" : "Nonaktif"}</span>
            <button className="btn-ghost" onClick={() => setForm({ ...p })}>Edit</button>
            <button className="btn-ghost" onClick={() => set({ products: state.products.map((x) => x.id === p.id ? { ...x, active: !x.active } : x) })}>
              {p.active ? "Nonaktifkan" : "Aktifkan"}
            </button>
            <button className="btn-ghost !text-red-600" onClick={() => { set({ products: state.products.filter((x) => x.id !== p.id) }); toast("Produk dihapus"); }}>Hapus</button>
          </div>
        ))}
      </div>
    </div>
  );
}
