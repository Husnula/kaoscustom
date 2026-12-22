"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { uploadPhoto } from "@/lib/upload-photo";
import { normalizePhotoUrl } from "@/lib/photo-url";
import { isDummyProduct } from "@/lib/dummy-products";
import { priceRangeLabel, rupiah, totalStock } from "@/lib/pricing";
import type { GarmentType, Product, ProductKind, ProductStatus, ProductVariant, VariantAxis } from "@/lib/types";
import { ALL_SIZES, GARMENT_LABEL, SIZE_CHART_TEMPLATE, productKind, productStatus, uid } from "@/lib/types";

const CATEGORIES = ["Pakaian Custom", "Oleh-oleh", "Kaos", "Sweater & Hoodie", "Syar'i", "Komunitas", "Lainnya"];
const SPEC_FIELDS: { key: string; options: string[] }[] = [
  { key: "Motif", options: ["Polos", "Sablon", "Bordir", "Oleh-oleh daerah", "Lainnya"] },
  { key: "Asal Produk", options: ["Indonesia", "Impor"] },
  { key: "Panjang Lengan", options: ["Lengan Pendek", "Lengan Panjang", "Tanpa Lengan"] },
  { key: "Garis Leher", options: ["Kerah Bulat", "V-Neck", "Kerah Polo", "Kerah Tertutup", "Hood"] },
  { key: "Ukuran Jumbo", options: ["Ya", "Tidak"] },
  { key: "Musim", options: ["Musim Panas", "Musim Hujan", "Semua Musim"] },
];

const blank = (): Product => ({
  id: uid(), name: "", garment: "kaos_pendek", material: "", description: "",
  basePrice: 65000, active: true, kind: "jadi", category: "Oleh-oleh", brand: "",
  photos: [], specs: {}, weightGram: 200, preorderDays: 0, shipFrom: "",
  status: "draft", variantAxes: [
    { name: "Variasi Desain", options: [{ name: "Desain 1" }] },
    { name: "Ukuran", options: ALL_SIZES.filter((s) => s !== "XS").map((name) => ({ name })) },
  ], variants: [],
});

function combosOf(axes: VariantAxis[]): string[][] {
  return axes.reduce<string[][]>(
    (acc, axis) => acc.flatMap((c) => axis.options.map((o) => [...c, o.name])),
    [[]],
  ).filter((c) => c.length === axes.length && c.every(Boolean));
}

const SIZE_NAMES = new Set(["XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL", "5XL", "ANAK"]);
/** Sumbu ukuran tidak butuh foto opsi; kolom fotonya disembunyikan. */
function isSizeAxis(axis: VariantAxis): boolean {
  if (/ukuran|size/i.test(axis.name)) return true;
  return axis.options.length > 0 && axis.options.every((o) => SIZE_NAMES.has(o.name.trim().toUpperCase()));
}

export default function AdminProduk() {
  const { state, saveProduct, toggleProduct, deleteProduct, toast, catalogMigrationMissing } = useStore();
  const [form, setForm] = useState<Product | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [bulkPrice, setBulkPrice] = useState("");
  const [bulkStock, setBulkStock] = useState("");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tambah")) setForm(blank());
  }, []);

  const set = (patch: Partial<Product>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const axes = form?.variantAxes ?? [];

  const regenerate = (nextAxes: VariantAxis[], base?: Product) => {
    const src = base ?? form;
    if (!src) return;
    const old = new Map((src.variants ?? []).map((v) => [v.combo.join("|"), v]));
    const variants: ProductVariant[] = combosOf(nextAxes).map((combo) => {
      const prev = old.get(combo.join("|"));
      return prev ?? { id: uid(), combo, price: src.basePrice, stock: null, sku: "" };
    });
    setForm({ ...src, variantAxes: nextAxes, variants });
  };

  const [uploading, setUploading] = useState<string | null>(null);

  const onPhotoFile = async (file: File) => {
    if (!form) return;
    setUploading("galeri");
    try {
      const { url, label } = await uploadPhoto(file);
      set({ photos: [...(form.photos ?? []), url] });
      toast(`${label} Klik Simpan Produk agar permanen.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unggah foto gagal.");
    } finally {
      setUploading(null);
    }
  };

  const onOptionPhoto = async (ai: number, oi: number, file: File) => {
    setUploading(`${ai}-${oi}`);
    try {
      const { url, label } = await uploadPhoto(file);
      setForm((f) => f ? {
        ...f,
        variantAxes: (f.variantAxes ?? []).map((a, x) => x === ai
          ? { ...a, options: a.options.map((o, y) => y === oi ? { ...o, photo: url } : o) } : a),
      } : f);
      toast(`${label} Klik Simpan Produk agar permanen.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unggah foto gagal.");
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    if (!form || !form.name.trim()) return toast("Nama produk wajib diisi.");
    const variants = form.variants ?? [];
    const minPrice = variants.length ? Math.min(...variants.map((v) => v.price)) : form.basePrice;
    const ok = await saveProduct({ ...form, basePrice: minPrice, active: form.status === "aktif" });
    if (ok) setForm(null);
  };

  const duplicate = async (p: Product) => {
    const copy: Product = {
      ...structuredClone(p), id: uid(), name: `${p.name} (Salinan)`,
      status: "draft", active: false,
      variants: (p.variants ?? []).map((v) => ({ ...v, id: uid() })),
    };
    if (await saveProduct(copy)) toast("Produk diduplikat sebagai draft.");
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black sm:text-3xl">Produk</h1>
        <button className="btn-primary" onClick={() => setForm(blank())}>+ Tambah Produk</button>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Dua jenis: <b>Produk Jadi</b> desain tetap ala marketplace, <b>Produk Custom</b> didesain buyer di Studio 3D.
      </p>

      {catalogMigrationMissing && (
        <div role="alert" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <b>Migrasi katalog belum di-Run di Supabase.</b> Foto, variasi, dan spesifikasi produk
          belum bisa disimpan permanen ke server; sementara tersimpan sebagai cadangan di perangkat
          ini saja dan tidak terlihat dari perangkat lain. Run file
          {" "}<code>supabase/migrations/202612220003_katalog_shopee.sql</code> di Supabase SQL Editor,
          lalu simpan ulang produknya.
        </div>
      )}

      {form && (
        <div className="card mt-4 grid gap-6">
          <h2 className="text-lg font-black">
            {state.products.some((p) => p.id === form.id) ? "Edit" : "Tambah"} Produk
          </h2>

          <section>
            <h3 className="font-black text-brand">1. Info Dasar</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {([["jadi", "Produk Jadi"], ["custom", "Produk Custom"]] as [ProductKind, string][]).map(([v, label]) => (
                <button key={v} className={`chip ${form.kind === v ? "chip-active" : ""}`} onClick={() => set({ kind: v })}>{label}</button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2"><label className="label">Nama produk</label>
                <input className="input" value={form.name} onChange={(e) => set({ name: e.target.value })}
                  placeholder="Misal: Kaos Oleh-Oleh Nusantara Putih Cotton 30s" /></div>
              <div><label className="label">Kategori</label>
                <select className="input" value={form.category ?? ""} onChange={(e) => set({ category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select></div>
              <div><label className="label">Merek</label>
                <input className="input" value={form.brand ?? ""} onChange={(e) => set({ brand: e.target.value })} /></div>
              <div><label className="label">Model pakaian (untuk Studio)</label>
                <select className="input" value={form.garment} onChange={(e) => set({ garment: e.target.value as GarmentType })}>
                  {(Object.keys(GARMENT_LABEL) as GarmentType[]).map((g) => <option key={g} value={g}>{GARMENT_LABEL[g]}</option>)}
                </select></div>
              <div><label className="label">Bahan</label>
                <input className="input" value={form.material} onChange={(e) => set({ material: e.target.value })} placeholder="Katun combed 30s" /></div>
              <div><label className="label">Harga dasar (Rp)</label>
                <input className="input" type="number" value={form.basePrice} onChange={(e) => set({ basePrice: +e.target.value })} /></div>
              <div><label className="label">Harga coret (Rp, opsional)</label>
                <input className="input" type="number" value={form.compareAtPrice ?? ""}
                  onChange={(e) => set({ compareAtPrice: e.target.value ? +e.target.value : undefined })} /></div>
            </div>
          </section>

          <section>
            <h3 className="font-black text-brand">2. Foto Produk</h3>
            <p className="text-sm text-slate-600">Foto pertama jadi sampul. Klik Unggah Foto (tersimpan di Cloudflare R2), atau tempel URL gambar sebagai cadangan. Foto baru permanen sesudah klik Simpan Produk di bawah.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(form.photos ?? []).map((src, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={normalizePhotoUrl(src)} alt="" className="h-20 w-20 rounded-xl border border-slate-200 bg-slate-50 object-contain" />
                  {i === 0 && <span className="badge absolute left-1 top-1 !px-1.5">Sampul</span>}
                  <div className="mt-1 flex gap-1">
                    <button className="chip !min-h-8 !px-2 text-xs" disabled={i === 0}
                      onClick={() => { const ph = [...(form.photos ?? [])]; [ph[i - 1], ph[i]] = [ph[i], ph[i - 1]]; set({ photos: ph }); }}>←</button>
                    <button className="chip !min-h-8 !px-2 text-xs !text-red-600"
                      onClick={() => set({ photos: (form.photos ?? []).filter((_, x) => x !== i) })}>Hapus</button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="btn-ghost cursor-pointer">
                {uploading === "galeri" ? "Mengunggah…" : "Unggah Foto"}
                <input type="file" accept="image/*" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void onPhotoFile(f); e.target.value = ""; }} />
              </label>
              <input className="input min-w-52 flex-1" placeholder="https://… URL gambar" value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)} />
              <button className="btn-ghost" onClick={() => {
                if (!photoUrl.trim()) return;
                set({ photos: [...(form.photos ?? []), normalizePhotoUrl(photoUrl)] }); setPhotoUrl("");
              }}>Tambah URL</button>
            </div>
          </section>

          <section>
            <h3 className="font-black text-brand">3. Spesifikasi</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              {SPEC_FIELDS.map(({ key, options }) => (
                <div key={key}><label className="label">{key}</label>
                  <select className="input" value={form.specs?.[key] ?? ""}
                    onChange={(e) => set({ specs: { ...form.specs, [key]: e.target.value } })}>
                    <option value="">—</option>
                    {options.map((o) => <option key={o}>{o}</option>)}
                  </select></div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="font-black text-brand">4. Variasi, Harga & Stok</h3>
            <p className="text-sm text-slate-600">
              Maksimal dua sumbu, misal Variasi Desain × Ukuran. Stok dikosongkan = selalu tersedia.
            </p>
            {axes.map((axis, ai) => (
              <div key={ai} className="mt-3 rounded-2xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input className="input max-w-52" value={axis.name} aria-label="Nama sumbu variasi"
                    onChange={(e) => regenerate(axes.map((a, x) => x === ai ? { ...a, name: e.target.value } : a))} />
                  <button className="chip" onClick={() => regenerate(axes.map((a, x) =>
                    x === ai ? { ...a, options: [...a.options, { name: `Opsi ${a.options.length + 1}` }] } : a))}>+ Opsi</button>
                  {ai === 1 && (
                    <button className="chip" onClick={() => regenerate(axes.map((a, x) =>
                      x === ai ? { ...a, options: ALL_SIZES.filter((s) => s !== "XS").map((name) => ({ name })) } : a))}>
                      Isi Ukuran S–5XL + Anak
                    </button>
                  )}
                  <button className="chip !text-red-600" onClick={() => regenerate(axes.filter((_, x) => x !== ai))}>Hapus Sumbu</button>
                </div>
                <div className="mt-2 grid gap-2">
                  {axis.options.map((opt, oi) => (
                    <div key={oi} className="flex flex-wrap items-center gap-2">
                      {opt.photo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={normalizePhotoUrl(opt.photo)} alt="" className="h-9 w-9 rounded-lg bg-slate-50 object-contain" />
                      )}
                      <input className="input max-w-44" value={opt.name} aria-label="Nama opsi"
                        onChange={(e) => regenerate(axes.map((a, x) => x === ai
                          ? { ...a, options: a.options.map((o, y) => y === oi ? { ...o, name: e.target.value } : o) } : a))} />
                      {!isSizeAxis(axis) && (
                        <>
                          <label className="chip cursor-pointer">
                            {uploading === `${ai}-${oi}` ? "Mengunggah…" : opt.photo ? "Ganti Foto" : "Unggah Foto"}
                            <input type="file" accept="image/*" className="hidden"
                              onChange={(e) => { const f = e.target.files?.[0]; if (f) void onOptionPhoto(ai, oi, f); e.target.value = ""; }} />
                          </label>
                          {opt.photo && (
                            <button className="chip !text-red-600" onClick={() => set({ variantAxes: axes.map((a, x) => x === ai
                              ? { ...a, options: a.options.map((o, y) => y === oi ? { ...o, photo: undefined } : o) } : a) })}>
                              Hapus Foto
                            </button>
                          )}
                          <details className="min-w-40 flex-1">
                            <summary className="cursor-pointer text-xs text-slate-500">atau tempel URL foto</summary>
                            <input className="input mt-1" placeholder="https://… URL foto opsi (cadangan)" value={opt.photo?.startsWith("http") ? opt.photo : ""}
                              onChange={(e) => set({ variantAxes: axes.map((a, x) => x === ai
                                ? { ...a, options: a.options.map((o, y) => y === oi ? { ...o, photo: e.target.value ? normalizePhotoUrl(e.target.value) : undefined } : o) } : a) })} />
                          </details>
                        </>
                      )}
                      <button className="chip !text-red-600" onClick={() => regenerate(axes.map((a, x) =>
                        x === ai ? { ...a, options: a.options.filter((_, y) => y !== oi) } : a))}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {axes.length < 2 && (
              <button className="chip mt-3" onClick={() => regenerate([...axes, { name: axes.length ? "Ukuran" : "Variasi", options: [{ name: "Opsi 1" }] }])}>
                + Tambah Sumbu Variasi
              </button>
            )}
            {(form.variants ?? []).length > 0 && (
              <>
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <div><label className="label">Isi massal harga (Rp)</label>
                    <input className="input max-w-40" type="number" value={bulkPrice} onChange={(e) => setBulkPrice(e.target.value)} /></div>
                  <div><label className="label">Isi massal stok</label>
                    <input className="input max-w-32" type="number" placeholder="kosong = selalu ada" value={bulkStock} onChange={(e) => setBulkStock(e.target.value)} /></div>
                  <button className="btn-ghost" onClick={() => set({
                    variants: (form.variants ?? []).map((v) => ({
                      ...v,
                      price: bulkPrice ? +bulkPrice : v.price,
                      stock: bulkStock === "" ? null : +bulkStock,
                    })),
                  })}>Terapkan ke Semua</button>
                </div>
                <div className="mt-3 max-h-96 overflow-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead className="bg-slate-50 text-left">
                      <tr><th className="p-2">Kombinasi</th><th className="p-2">Harga (Rp)</th><th className="p-2">Stok</th><th className="p-2">SKU</th></tr>
                    </thead>
                    <tbody>
                      {(form.variants ?? []).map((v, vi) => (
                        <tr key={v.id} className="border-t border-slate-100">
                          <td className="p-2 font-semibold">{v.combo.join(" / ")}</td>
                          <td className="p-2"><input className="input !min-h-10 max-w-32" type="number" value={v.price}
                            onChange={(e) => set({ variants: (form.variants ?? []).map((x, y) => y === vi ? { ...x, price: +e.target.value } : x) })} /></td>
                          <td className="p-2"><input className="input !min-h-10 max-w-24" type="number" placeholder="Selalu ada"
                            value={v.stock ?? ""}
                            onChange={(e) => set({ variants: (form.variants ?? []).map((x, y) => y === vi ? { ...x, stock: e.target.value === "" ? null : +e.target.value } : x) })} /></td>
                          <td className="p-2"><input className="input !min-h-10 max-w-36" value={v.sku ?? ""}
                            onChange={(e) => set({ variants: (form.variants ?? []).map((x, y) => y === vi ? { ...x, sku: e.target.value } : x) })} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section>
            <h3 className="font-black text-brand">5. Pengiriman & Deskripsi</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label className="label">Berat (gram)</label>
                <input className="input" type="number" value={form.weightGram ?? ""} onChange={(e) => set({ weightGram: +e.target.value })} /></div>
              <div><label className="label">Pre-order (hari, 0 = ready)</label>
                <input className="input" type="number" value={form.preorderDays ?? 0} onChange={(e) => set({ preorderDays: +e.target.value })} /></div>
              <div><label className="label">Dikirim dari</label>
                <input className="input" value={form.shipFrom ?? ""} onChange={(e) => set({ shipFrom: e.target.value })} placeholder="Kab. Bandung Barat" /></div>
            </div>
            <label className="label">Deskripsi produk</label>
            <textarea className="input" rows={6} value={form.description} onChange={(e) => set({ description: e.target.value })} />
            <button className="chip mt-2" onClick={() => set({
              description: `${form.description.trim()}\n\n${SIZE_CHART_TEMPLATE}`.trim(),
            })}>+ Sisipkan Template Size Chart</button>
          </section>

          <section className="flex flex-wrap items-end gap-3">
            <div><label className="label">Status</label>
              <select className="input" value={form.status ?? "draft"}
                onChange={(e) => set({ status: e.target.value as ProductStatus })}>
                <option value="draft">Draft</option>
                <option value="aktif">Aktif di katalog</option>
                <option value="arsip">Arsip</option>
              </select></div>
            <button className="btn-primary" onClick={() => { void save(); }}>Simpan Produk</button>
            <button className="btn-ghost" onClick={() => setForm(null)}>Batal</button>
          </section>
        </div>
      )}

      <div className="mt-4 grid gap-3">
        {state.products.map((p) => {
          const stock = totalStock(p);
          return (
            <div key={p.id} className="card flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="flex min-w-0 items-start gap-3 sm:flex-1 sm:items-center">
                {p.photos?.[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={normalizePhotoUrl(p.photos[0])} alt="" className="h-14 w-14 shrink-0 rounded-2xl bg-slate-50 object-contain" />
                ) : (
                  <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-brand-soft text-sm font-black text-brand">KC</span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <b className="min-w-0 break-words">{p.name}</b>
                    <span className="badge">{productKind(p) === "jadi" ? "Produk Jadi" : "Custom"}</span>
                    <span className="badge">{GARMENT_LABEL[p.garment]}</span>
                    {isDummyProduct(p) && <span className="badge !bg-amber-100 !text-amber-800">Dummy / Contoh</span>}
                  </div>
                  <div className="text-sm text-slate-500">{p.category ?? "-"} · {p.material}</div>
                  <div className="font-black text-brand">{priceRangeLabel(p)}</div>
                  <div className="text-sm text-slate-500">
                    {(p.variants ?? []).length} kombinasi variasi · stok {stock == null ? "selalu tersedia" : stock}
                    {p.compareAtPrice ? ` · coret ${rupiah(p.compareAtPrice)}` : ""}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge">{productStatus(p) === "aktif" ? "Aktif" : productStatus(p) === "draft" ? "Draft" : "Arsip"}</span>
                <button className="btn-ghost" onClick={() => setForm(structuredClone(p))}>Edit</button>
                <button className="btn-ghost" onClick={() => { void duplicate(p); }}>Duplikat</button>
                <button className="btn-ghost" onClick={() => { void toggleProduct(p); }}>
                  {p.active ? "Arsipkan" : "Aktifkan"}
                </button>
                <button className="btn-ghost !text-red-600" onClick={() => {
                  if (window.confirm(`Hapus produk "${p.name}"?`)) void deleteProduct(p.id);
                }}>Hapus</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
