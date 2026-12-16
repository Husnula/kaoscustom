"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { uid, type DesignTemplate } from "@/lib/types";

export default function AdminTemplate() {
  const { state, set, toast } = useStore();
  const [form, setForm] = useState<DesignTemplate | null>(null);
  const save = () => {
    if (!form || !form.name.trim()) return toast("Nama template wajib diisi");
    const exists = state.templates.some((t) => t.id === form.id);
    set({ templates: exists ? state.templates.map((t) => (t.id === form.id ? form : t)) : [...state.templates, form] });
    setForm(null); toast("Template tersimpan di perangkat ini dan muncul di Studio.");
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Template Desain</h1>
        <button className="btn-primary" onClick={() => setForm({ id: uid(), name: "", icon: "⭐", text: "", active: true })}>+ Tambah</button>
      </div>
      {form && (
        <div className="card mt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className="label">Ikon/emoji</label><input className="input" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} /></div>
            <div><label className="label">Nama</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className="label">Teks bawaan</label><input className="input" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></div>
          </div>
          <div className="mt-4 flex gap-2">
            <button className="btn-primary" onClick={save}>Simpan</button>
            <button className="btn-ghost" onClick={() => setForm(null)}>Batal</button>
          </div>
        </div>
      )}
      <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
        Template desain masih tersimpan di perangkat ini, belum di Supabase. Kalau ingin dipakai bersama di semua perangkat, bilang saja untuk dipindah berikutnya.
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        {state.templates.map((t) => (
          <div key={t.id} className="card text-center">
            <div className="text-5xl">{t.icon}</div>
            <b className="mt-1 block">{t.name}</b>
            <div className="text-sm text-slate-500">{t.text}</div>
            <span className="badge mt-2">{t.active ? "Aktif" : "Nonaktif"}</span>
            <div className="mt-3 flex justify-center gap-2">
              <button className="btn-ghost" onClick={() => setForm({ ...t })}>Edit</button>
              <button className="btn-ghost" onClick={() => set({ templates: state.templates.map((x) => x.id === t.id ? { ...x, active: !x.active } : x) })}>
                {t.active ? "Nonaktifkan" : "Aktifkan"}
              </button>
              <button className="btn-ghost !text-red-600" onClick={() => set({ templates: state.templates.filter((x) => x.id !== t.id) })}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
