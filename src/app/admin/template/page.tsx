"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { uid, type DesignTemplate } from "@/lib/types";
import { TEMPLATE_ART, artDataUri, artUriById } from "@/lib/template-art";

export default function AdminTemplate() {
  const { state, set, toast } = useStore();
  const [form, setForm] = useState<DesignTemplate | null>(null);
  const save = () => {
    if (!form || !form.name.trim()) return toast("Nama template wajib diisi");
    if (!form.artwork && !form.icon) return toast("Pilih artwork dari galeri dulu");
    const exists = state.templates.some((t) => t.id === form.id);
    set({ templates: exists ? state.templates.map((t) => (t.id === form.id ? form : t)) : [...state.templates, form] });
    setForm(null); toast("Template tersimpan di perangkat ini dan muncul di Studio.");
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Template Desain</h1>
        <button className="btn-primary" onClick={() => setForm({ id: uid(), name: "", artwork: TEMPLATE_ART[0].id, text: "", active: true })}>+ Tambah</button>
      </div>
      {form && (
        <div className="card mt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nama template</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Mis. Kelas / Angkatan" /></div>
            <div><label className="label">Artwork terpilih</label>
              <div className="flex items-center gap-3">
                {artUriById(form.artwork) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={artUriById(form.artwork)} alt="Artwork terpilih" className="h-16 w-16 rounded-xl bg-[#173f7a] object-contain p-1" />
                ) : (
                  <span className="grid h-16 w-16 place-items-center rounded-xl bg-[#173f7a] text-2xl font-black text-white">{(form.name || "?").slice(0, 1).toUpperCase()}</span>
                )}
                <span className="text-sm text-slate-600">{TEMPLATE_ART.find((a) => a.id === form.artwork)?.name ?? "Template lama, pilih artwork di bawah untuk menggantinya"}</span>
              </div>
            </div>
          </div>
          <label className="label">Pilih artwork dari galeri</label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
            {TEMPLATE_ART.map((a) => (
              <button key={a.id} type="button" title={`${a.name} (${a.category})`}
                onClick={() => setForm({ ...form, artwork: a.id, icon: undefined, name: form.name || a.name })}
                className={`overflow-hidden rounded-2xl border-2 bg-white text-left ${form.artwork === a.id ? "border-brand" : "border-slate-200"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artDataUri(a)} alt={`Artwork ${a.name}`} className="aspect-square w-full bg-[#173f7a] object-contain p-1" />
                <span className="block px-1.5 py-1 text-[11px] font-bold leading-tight">{a.name}</span>
              </button>
            ))}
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
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {state.templates.map((t) => {
          const uri = artUriById(t.artwork);
          return (
            <div key={t.id} className="card overflow-hidden !p-0 text-center">
              {uri ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={uri} alt={`Artwork ${t.name}`} className="aspect-square w-full bg-[#173f7a] object-contain p-2" />
              ) : (
                <span className="grid aspect-square w-full place-items-center bg-[#173f7a] text-5xl font-black text-white">{t.name.slice(0, 1).toUpperCase()}</span>
              )}
              <div className="p-3">
                <b className="block">{t.name}</b>
                <span className="badge mt-2">{t.active ? "Aktif" : "Nonaktif"}</span>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button className="btn-ghost" onClick={() => setForm({ ...t })}>Edit</button>
                  <button className="btn-ghost" onClick={() => set({ templates: state.templates.map((x) => x.id === t.id ? { ...x, active: !x.active } : x) })}>
                    {t.active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  <button className="btn-ghost !text-red-600" onClick={() => set({ templates: state.templates.filter((x) => x.id !== t.id) })}>Hapus</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
