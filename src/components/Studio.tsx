"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GarmentPreview, { type FullPrintConfig } from "./GarmentPreview";
import { useStore } from "@/lib/store";
import { errorText } from "@/lib/db";
import { calcItemPrice, rupiah } from "@/lib/pricing";
import type { CartItem, CollarType, DesignLayer, DesignTemplate, GarmentType, PatternType, Preset, Size, ZoneColors } from "@/lib/types";
import { artUriById } from "@/lib/template-art";
import { COLLAR_LABEL, GARMENT_LABEL, PATTERN_LABEL, PRESETS, SIZES, SIZE_GUIDE, uid } from "@/lib/types";

const ANGLES: [string, number, number][] = [["Depan", 0, 1], ["Belakang", 180, 1], ["Kiri", -55, 1], ["Kanan", 55, 1], ["Detail", 0, 1.4]];

export default function Studio({ mode }: { mode: "buyer" | "admin" }) {
  const { state, addToCart, createOrder, toast } = useStore();
  const router = useRouter();
  const activeProducts = state.products.filter((p) => p.active && (p.kind ?? "custom") === "custom");
  const [productId, setProductId] = useState(activeProducts[0]?.id ?? "");
  // Dari halaman detail produk: /studio?garment=hoodie memilih model yang sama.
  useEffect(() => {
    const g = new URLSearchParams(window.location.search).get("garment");
    if (!g) return;
    const match = state.products.find((p) => p.active && (p.kind ?? "custom") === "custom" && p.garment === g);
    if (match) setProductId(match.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.products.length]);
  const product = activeProducts.find((p) => p.id === productId) ?? activeProducts[0];
  const [colorName, setColorName] = useState("Navy");
  const [colorHex, setColorHex] = useState("#173f7a");
  const [hexInput, setHexInput] = useState("#173f7a");
  const [angle, setAngle] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [tab, setTab] = useState<"model" | "zona" | "gambar" | "teks" | "layer" | "ukuran">("model");
  // Kit creator ringkas: warna per zona, pola dasar, pilihan kerah,
  // mode Texture 2D, unduh snapshot PNG.
  const [zoneColors, setZoneColors] = useState<ZoneColors>({
    body: "#173f7a", sleeves: "#173f7a", collar: "#173f7a", cuff: "#173f7a",
  });
  const [pattern, setPattern] = useState<PatternType>("polos");
  const [patternColor, setPatternColor] = useState("#ffffff");
  const [collar, setCollar] = useState<CollarType>("crew");
  const [viewMode, setViewMode] = useState<"3d" | "texture">("3d");
  const [showGuides, setShowGuides] = useState(true);
  const [fullPrint, setFullPrint] = useState<FullPrintConfig>({
    front: null, back: null, scale: 1, offsetX: 0, offsetY: 0,
  });
  const [fpGuideOpen, setFpGuideOpen] = useState(false);
  const [fpPendingSide, setFpPendingSide] = useState<"front" | "back" | null>(null);
  const [fpDontShow, setFpDontShow] = useState(false);
  const fpFrontRef = useRef<HTMLInputElement>(null);
  const fpBackRef = useRef<HTMLInputElement>(null);
  const snapshotRef = useRef<(() => void) | null>(null);

  const openFullPrintPicker = (side: "front" | "back") => {
    const ref = side === "front" ? fpFrontRef : fpBackRef;
    const hidden = typeof window !== "undefined" && localStorage.getItem("kc_hide_fp_guide") === "1";
    if (hidden) {
      ref.current?.click();
      return;
    }
    setFpPendingSide(side);
    setFpGuideOpen(true);
  };

  const handleFullPrintFile = (side: "front" | "back", file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast("Format tidak didukung. Gunakan PNG, JPG, atau WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("Ukuran file maksimal 5 MB per sisi.");
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const src = String(r.result);
      const img = new Image();
      img.onload = () => {
        if (Math.min(img.naturalWidth, img.naturalHeight) < 800) {
          toast("Resolusi agak kecil — rekomendasi minimal 1000×1000 px agar tajam.");
        }
      };
      img.src = src;
      setFullPrint((fp) => ({ ...fp, [side]: src }));
      setAngle(side === "back" ? 180 : 0);
      setViewMode("3d");
      toast(`Desain full-print ${side === "front" ? "depan" : "belakang"} diterapkan`);
    };
    r.readAsDataURL(file);
  };
  // Default bersih: SATU elemen artwork template tengah (ilustrasi +
  // lettering jadi satu gambar), tanpa elemen bawaan lain yang bertumpuk.
  const [layers, setLayers] = useState<DesignLayer[]>([
    { id: uid(), side: "front", kind: "template", image: artUriById("kelas-angkatan"), label: "Kelas / Angkatan", text: "", color: "#ffffff", preset: "tengah_depan", x: 50, y: 48, scale: 1, rotation: 0, visible: true },
  ]);
  const [activeLayer, setActiveLayer] = useState<string>(layers[0].id);
  const [sizeMatrix, setSizeMatrix] = useState<Record<Size, number>>({ S: 0, M: 0, L: 1, XL: 0, XXL: 0 });
  const [walkin, setWalkin] = useState({ name: "", wa: "" });
  const [present, setPresent] = useState(false);
  const [adminItems, setAdminItems] = useState<CartItem[]>([]);
  const [placingWalkin, setPlacingWalkin] = useState(false);

  // Produk dari Supabase dimuat setelah render pertama. Pastikan pilihan produk
  // tetap menunjuk produk yang ada.
  useEffect(() => {
    if (activeProducts.length && !activeProducts.some((p) => p.id === productId)) {
      setProductId(activeProducts[0].id);
    }
  }, [activeProducts, productId]);

  const price = useMemo(
    () => (product ? calcItemPrice(product, layers, sizeMatrix, state.settings) : null),
    [product, layers, sizeMatrix, state.settings],
  );
  if (!product || !price) return <p className="p-6">Belum ada produk aktif. Aktifkan produk di menu seller.</p>;

  const layer = layers.find((l) => l.id === activeLayer) ?? layers[0];
  const patchLayer = (id: string, patch: Partial<DesignLayer>) =>
    setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const applyPreset = (preset: Preset) => {
    const p = PRESETS.find((x) => x.id === preset);
    if (!p || !layer) return;
    patchLayer(layer.id, { preset, side: p.side, x: p.x, y: p.y, scale: p.scale });
    setAngle(p.side === "back" ? 180 : 0); setZoom(1);
  };
  const addLayer = (kind: DesignLayer["kind"], extra: Partial<DesignLayer> = {}) => {
    const l: DesignLayer = {
      id: uid(), side: "front", kind, text: kind === "text" ? "TEKS BARU" : "",
      color: "#ffffff", preset: "tengah_depan", x: 50, y: 48, scale: 1, rotation: 0, visible: true, ...extra,
    };
    setLayers((ls) => [...ls, l]); setActiveLayer(l.id); setTab("layer");
  };
  // Template MENGGANTI elemen tengah yang ada (bukan menumpuk layer baru di
  // posisi yang sama — itu penyebab teks dobel bertumpang tindih).
  const applyTemplate = (t: DesignTemplate) => {
    const image = artUriById(t.artwork);
    const patch: Partial<DesignLayer> = image
      ? { kind: "template", image, label: t.name, icon: undefined, text: "" }
      : { kind: "template", icon: t.icon, text: t.text, image: undefined, label: t.name };
    const existing = layers.find((l) => l.side === "front" && (l.preset === "tengah_depan" || l.kind === "template"));
    if (existing) {
      patchLayer(existing.id, { ...patch, side: "front", preset: "tengah_depan", x: 50, y: 48, scale: 1, visible: true });
      setActiveLayer(existing.id);
    } else {
      addLayer("template", patch);
      return;
    }
    setAngle(0); setZoom(1); setTab("layer");
  };
  // Upload logo mengganti logo dada yang sudah ada bila ada; logo baru
  // ditaruh kecil proporsional di Dada Kiri (ukuran diatur preview per preset).
  const applyUpload = (image: string) => {
    const existing = layers.find((l) => l.kind === "image");
    if (existing) {
      patchLayer(existing.id, { image, visible: true });
      setActiveLayer(existing.id); setTab("layer");
    } else {
      addLayer("image", { image, preset: "dada_kiri", x: 66, y: 30, scale: 1 });
    }
  };
  // V-neck & Polo memakai aset 3D sendiri dan hanya tersedia untuk kaos
  // lengan pendek; lengan panjang/sweater crew-neck bawaan model.
  const effectiveCollar: CollarType =
    product.garment === "kaos_syari" ? "mandarin"
    : product.garment === "hoodie" ? "hood"
    : product.garment === "kaos_pendek" ? collar : "crew";
  const designSummary =
    `Zona badan ${zoneColors.body} lengan ${zoneColors.sleeves} kerah ${zoneColors.collar} manset ${zoneColors.cuff}` +
    `, pola ${PATTERN_LABEL[pattern]}${pattern !== "polos" ? ` ${patternColor}` : ""}, kerah ${COLLAR_LABEL[effectiveCollar]}`;
  const buildItem = (): CartItem => ({
    id: uid(), productId: product.id, productName: product.name, garment: product.garment,
    colorName, colorHex, sizeMatrix, qty: price.qty, unitPrice: price.unit, total: price.total, layers,
    zoneColors, pattern, patternColor, collar: effectiveCollar, designSummary,
  });
  const garments = [...new Set(activeProducts.map((p) => p.garment))] as GarmentType[];

  return (
    <div>
      {mode === "admin" && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <b>Mode Admin: membuat pesanan untuk pelanggan di toko.</b>
          <p className="text-sm text-slate-600">Tunjukkan preview ke pelanggan, bantu desain, lalu buat pesanan atas namanya. Harga sama dengan online.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <input aria-label="Nama pelanggan walk-in" className="input" placeholder="Nama pelanggan walk-in" value={walkin.name} onChange={(e) => setWalkin({ ...walkin, name: e.target.value })} />
            <input aria-label="Nomor WhatsApp pelanggan" className="input" placeholder="No. WhatsApp pelanggan" value={walkin.wa} onChange={(e) => setWalkin({ ...walkin, wa: e.target.value })} />
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <GarmentPreview garment={product.garment} colorHex={colorHex} layers={layers} angle={angle} zoom={zoom} onAngle={setAngle} onZoom={setZoom} showPrintArea={showGuides} heightClass={present ? "h-[440px] sm:h-[520px]" : "h-[330px] sm:h-[390px]"} zoneColors={zoneColors} pattern={pattern} patternColor={patternColor} collar={effectiveCollar} viewMode={viewMode} fullPrint={fullPrint} snapshotRef={snapshotRef} />
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {ANGLES.map(([label, a, z]) => (
              <button key={label} className={`chip ${angle === a && zoom === z ? "chip-active" : ""}`} onClick={() => { setAngle(a); setZoom(z); }}>{label}</button>
            ))}
            {mode === "admin" && (
              <button className="chip" onClick={() => setPresent(!present)}>{present ? "Keluar Presentasi" : "Mode Presentasi"}</button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className={`chip ${viewMode === "3d" ? "chip-active" : ""}`} onClick={() => setViewMode("3d")}>Mode 3D</button>
            <button className={`chip ${viewMode === "texture" ? "chip-active" : ""}`} onClick={() => setViewMode("texture")}>Mode Texture</button>
            <button className="chip" aria-pressed={showGuides} onClick={() => setShowGuides((v) => !v)}>
              {showGuides ? "Sembunyikan Garis Bantu" : "Tampilkan Garis Bantu"}
            </button>
            <button className="chip" onClick={() => {
              setViewMode("3d");
              // Beri satu frame agar canvas 3D tampil sebelum capture.
              requestAnimationFrame(() => snapshotRef.current?.());
              toast("Preview PNG diunduh");
            }}>Unduh Preview</button>
          </div>
          <p className="mt-2 text-sm text-slate-500">
            {showGuides ? "Garis putus-putus adalah batas area cetak. " : ""}
            Seret untuk memutar 360°, roda mouse / pinch / tombol + − untuk zoom.
          </p>
          <div className="mt-2 text-sm text-slate-600">
            <div><b className="text-ink">{product.name}</b></div>
            <div>{GARMENT_LABEL[product.garment]}, warna {colorName}, {price.qty} pcs</div>
            <div className="break-words text-xs">{designSummary}</div>
            {product.garment === "kaos_syari" && <div>Saran penempatan untuk kaos syar'i: Bawah Kanan atau Bawah Kiri.</div>}
            {product.garment === "hoodie" && <div>Desain depan ditaruh di atas kantong kangaroo.</div>}
          </div>
          {present && <div className="mt-2 rounded-2xl bg-brand p-4 text-center text-white"><div className="text-sm">Total untuk pelanggan</div><div className="text-3xl font-black">{rupiah(price.total)}</div></div>}
        </div>

        <div className="card min-w-0">
          <div className="mb-4 grid grid-cols-6 gap-1 sm:gap-1.5">
            {([["model", "Model"], ["zona", "Zona"], ["gambar", "Gambar"], ["teks", "Teks"], ["layer", "Layer"], ["ukuran", "Ukuran"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} className={`min-h-11 min-w-0 truncate rounded-xl px-0.5 text-[11px] font-extrabold sm:text-xs ${tab === id ? "bg-brand text-white" : "bg-slate-100"}`}>{label}</button>
            ))}
          </div>

          {tab === "model" && (
            <div>
              <label className="label">Jenis pakaian</label>
              <div className="grid grid-cols-2 gap-2">
                {garments.map((g) => {
                  const first = activeProducts.find((p) => p.garment === g)!;
                  return (
                    <button key={g} onClick={() => setProductId(first.id)}
                      className={`rounded-2xl border p-3 text-left ${product.garment === g ? "border-brand bg-brand text-white" : "border-slate-200 bg-slate-50"}`}>
                      <b className="block text-sm">{GARMENT_LABEL[g]}</b>
                      <span className="text-xs opacity-80">mulai {rupiah(Math.min(...activeProducts.filter((p) => p.garment === g).map((p) => p.basePrice)))}</span>
                    </button>
                  );
                })}
              </div>
              <label className="label">Model pakaian</label>
              <select className="input" value={product.id} onChange={(e) => setProductId(e.target.value)}>
                {activeProducts.filter((p) => p.garment === product.garment).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({rupiah(p.basePrice)})</option>
                ))}
              </select>
              <p className="mt-2 text-sm text-slate-600">{product.material}</p>
              <p className="text-sm text-slate-600">{product.description}</p>

              <label className="label">Pilih warna pakaian</label>
              <div className="flex flex-wrap gap-2">
                {state.colors.filter((c) => c.active).map((c) => (
                  <button key={c.id} onClick={() => { setColorName(c.name); setColorHex(c.hex); setHexInput(c.hex); setZoneColors({ body: c.hex, sleeves: c.hex, collar: c.hex, cuff: c.hex }); }}
                    className={`flex w-[68px] flex-col items-center gap-1 rounded-2xl border p-2 text-[11px] font-bold ${colorHex === c.hex ? "border-brand bg-brand-soft" : "border-slate-200"}`}>
                    <span className="h-9 w-9 rounded-full border-2 border-white shadow ring-1 ring-slate-300" style={{ background: c.hex }} />
                    {c.name}
                  </button>
                ))}
              </div>
              <label className="label">Warna custom (hex)</label>
              <div className="flex items-center gap-2">
                <input type="color" value={colorHex} className="h-12 w-14 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                  onChange={(e) => { setColorHex(e.target.value); setHexInput(e.target.value); setColorName(e.target.value.toUpperCase()); setZoneColors({ body: e.target.value, sleeves: e.target.value, collar: e.target.value, cuff: e.target.value }); }} />
                <input className="input flex-1 uppercase" value={hexInput} onChange={(e) => setHexInput(e.target.value)} placeholder="#4287F5" />
                <button className="btn-primary" onClick={() => {
                  if (/^#[0-9A-Fa-f]{6}$/.test(hexInput.trim())) {
                    setColorHex(hexInput.trim()); setColorName(hexInput.trim().toUpperCase()); setZoneColors({ body: hexInput.trim(), sleeves: hexInput.trim(), collar: hexInput.trim(), cuff: hexInput.trim() }); toast("Warna custom diterapkan");
                  } else toast("Kode hex tidak valid, contoh #4287F5");
                }}>Terapkan</button>
              </div>
              <p className="mt-2 text-xs text-slate-500">Warna di luar palet stok perlu konfirmasi ketersediaan kain oleh admin. Warna layar bisa sedikit berbeda dari kain asli.</p>
            </div>
          )}


          {tab === "zona" && (
            <div>
              <p className="text-sm text-slate-500">Warna tiap bagian pakaian bisa beda. Pilih dari palet atau kode hex.</p>
              {([
                ["body", "Badan"],
                ["sleeves", "Lengan"],
                ["collar", product.garment === "hoodie" ? "Hood & Kerah" : "Kerah"],
                ["cuff", product.garment === "hoodie" ? "Manset, Hem & Kantong" : "Manset & Hem"],
              ] as [keyof ZoneColors, string][]).map(([key, label]) => (
                <div key={key}>
                  <label className="label">{label}</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {state.colors.filter((c) => c.active).map((c) => (
                      <button key={c.id} aria-label={`${label} ${c.name}`} title={c.name}
                        onClick={() => setZoneColors({ ...zoneColors, [key]: c.hex })}
                        className={`h-9 w-9 rounded-full border-2 border-white shadow ring-1 ${zoneColors[key] === c.hex ? "ring-4 ring-brand" : "ring-slate-300"}`}
                        style={{ background: c.hex }} />
                    ))}
                    <input type="color" aria-label={`Hex ${label}`} value={zoneColors[key]}
                      className="h-10 w-12 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                      onChange={(e) => setZoneColors({ ...zoneColors, [key]: e.target.value })} />
                    <span className="text-xs font-bold uppercase text-slate-500">{zoneColors[key]}</span>
                  </div>
                </div>
              ))}

              <label className="label">Pola dasar badan</label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(Object.keys(PATTERN_LABEL) as PatternType[]).map((pt) => (
                  <button key={pt} onClick={() => setPattern(pt)}
                    className={`min-h-11 rounded-2xl border px-2 text-[13px] font-extrabold ${pattern === pt ? "border-brand bg-brand text-white" : "border-slate-200 bg-slate-50"}`}>
                    {PATTERN_LABEL[pt]}
                  </button>
                ))}
              </div>
              {pattern !== "polos" && (
                <>
                  <label className="label">Warna pola</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {state.colors.filter((c) => c.active).map((c) => (
                      <button key={c.id} aria-label={`Pola ${c.name}`} title={c.name}
                        onClick={() => setPatternColor(c.hex)}
                        className={`h-9 w-9 rounded-full border-2 border-white shadow ring-1 ${patternColor === c.hex ? "ring-4 ring-brand" : "ring-slate-300"}`}
                        style={{ background: c.hex }} />
                    ))}
                    <input type="color" aria-label="Hex warna pola" value={patternColor}
                      className="h-10 w-12 cursor-pointer rounded-xl border border-slate-300 bg-white p-1"
                      onChange={(e) => setPatternColor(e.target.value)} />
                    <span className="text-xs font-bold uppercase text-slate-500">{patternColor}</span>
                  </div>
                </>
              )}

              <label className="label">Pilihan kerah</label>
              {product.garment === "kaos_syari" ? (
                <p className="text-sm text-slate-600">Kaos syar'i memakai kerah mandarin tertutup.</p>
              ) : product.garment === "hoodie" ? (
                <p className="text-sm text-slate-600">Hoodie memakai hood bawaan, warna hood diatur di zona Hood &amp; Kerah.</p>
              ) : product.garment !== "kaos_pendek" ? (
                <p className="text-sm text-slate-600">Model ini memakai kerah crew-neck bawaan. Pilihan V-neck dan Kerah Polo tersedia untuk kaos lengan pendek.</p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {(["crew", "vneck", "polo"] as CollarType[]).map((ct) => (
                    <button key={ct} onClick={() => setCollar(ct)}
                      className={`min-h-11 rounded-2xl border px-2 text-[13px] font-extrabold ${collar === ct ? "border-brand bg-brand text-white" : "border-slate-200 bg-slate-50"}`}>
                      {COLLAR_LABEL[ct]}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-slate-500">Pilihan zona, pola, dan kerah ikut tercatat di ringkasan pesanan untuk produksi.</p>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <b className="block text-sm text-slate-900">Desain Full-Print (Depan &amp; Belakang)</b>
                    <span className="text-xs text-slate-500">Proyeksikan gambar desain sendiri langsung ke model 3D.</span>
                  </div>
                  <button type="button" className="shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-slate-900"
                    onClick={() => { setFpPendingSide(null); setFpGuideOpen(true); }}>
                    Panduan
                  </button>
                </div>

                <input ref={fpFrontRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                  onChange={(e) => { handleFullPrintFile("front", e.target.files?.[0]); e.target.value = ""; }} />
                <input ref={fpBackRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
                  onChange={(e) => { handleFullPrintFile("back", e.target.files?.[0]); e.target.value = ""; }} />

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["front", "back"] as const).map((side) => {
                    const src = fullPrint[side];
                    const label = side === "front" ? "Depan" : "Belakang";
                    return (
                      <div key={side} className="rounded-xl border border-slate-200 bg-white p-2 text-center">
                        {src ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src} alt={`Full-print ${label}`} className="mx-auto h-16 w-full rounded-lg object-contain bg-slate-50" />
                            <div className="mt-1.5 flex gap-1">
                              <button type="button" className="btn-ghost flex-1 py-1 text-[11px]" onClick={() => openFullPrintPicker(side)}>Ganti</button>
                              <button type="button" className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-600"
                                onClick={() => setFullPrint((fp) => ({ ...fp, [side]: null }))}>Hapus</button>
                            </div>
                          </>
                        ) : (
                          <button type="button" className="flex h-24 w-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs font-bold text-slate-600 hover:border-brand hover:text-brand"
                            onClick={() => openFullPrintPicker(side)}>
                            <span>+ Upload {label}</span>
                            <span className="mt-0.5 text-[10px] font-medium text-slate-400">PNG / JPG / WebP</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {(fullPrint.front || fullPrint.back) && (
                  <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                    <div>
                      <div className="flex justify-between text-[11px] font-bold text-slate-600">
                        <span>Skala</span><span>{Math.round(fullPrint.scale * 100)}%</span>
                      </div>
                      <input type="range" min={0.5} max={1.6} step={0.02} value={fullPrint.scale}
                        className="w-full" onChange={(e) => setFullPrint((fp) => ({ ...fp, scale: Number(e.target.value) }))} />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[11px] font-bold text-slate-600">
                          <span>Geser X</span><span>{Math.round(fullPrint.offsetX * 100)}</span>
                        </div>
                        <input type="range" min={-0.3} max={0.3} step={0.01} value={fullPrint.offsetX}
                          className="w-full" onChange={(e) => setFullPrint((fp) => ({ ...fp, offsetX: Number(e.target.value) }))} />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] font-bold text-slate-600">
                          <span>Geser Y</span><span>{Math.round(fullPrint.offsetY * 100)}</span>
                        </div>
                        <input type="range" min={-0.3} max={0.3} step={0.01} value={fullPrint.offsetY}
                          className="w-full" onChange={(e) => setFullPrint((fp) => ({ ...fp, offsetY: Number(e.target.value) }))} />
                      </div>
                    </div>
                    <button type="button" className="btn-ghost w-full py-1.5 text-xs"
                      onClick={() => setFullPrint({ front: null, back: null, scale: 1, offsetX: 0, offsetY: 0 })}>
                      Reset Full-Print
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "gambar" && (
            <div>
              <label className="label">Upload logo / gambar (elemen baru)</label>
              <input type="file" accept="image/png,image/jpeg,image/webp" className="input"
                onChange={(e) => {
                  const f = e.target.files?.[0]; if (!f) return;
                  const r = new FileReader();
                  r.onload = () => applyUpload(String(r.result));
                  r.readAsDataURL(f);
                }} />
              <p className="mt-2 text-sm text-slate-500">Disarankan PNG transparan. Logo baru otomatis ditaruh di Dada Kiri, bisa dipindah lewat preset.</p>
              <label className="label">Template siap pakai</label>
              <p className="mb-2 text-sm text-slate-500">Artwork desain utuh siap cetak. Klik untuk memasang di tengah depan, mengganti desain tengah yang ada. Teks tambahan bisa ditambah lewat tab Teks.</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {state.templates.filter((t) => t.active).map((t) => {
                  const uri = artUriById(t.artwork);
                  return (
                    <button key={t.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-left font-extrabold transition hover:border-brand"
                      onClick={() => applyTemplate(t)}>
                      {uri ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={uri} alt={`Artwork ${t.name}`} className="aspect-square w-full bg-[#173f7a] object-contain p-1.5" />
                      ) : (
                        <span className="grid aspect-square w-full place-items-center bg-[#173f7a] text-4xl font-black text-white">{t.name.slice(0, 1).toUpperCase()}</span>
                      )}
                      <span className="block px-2 py-1.5 text-[13px] leading-tight">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "teks" && layer && (
            <div>
              <button className="btn-ghost mb-2" onClick={() => addLayer("text")}>+ Tambah teks baru</button>
              <label className="label">Teks elemen aktif</label>
              <input className="input" value={layer.text ?? ""} maxLength={48} onChange={(e) => patchLayer(layer.id, { text: e.target.value })} />
              <label className="label">Warna teks</label>
              <div className="flex gap-2">
                {["#ffffff", "#111827", "#f59e0b", "#173f7a", "#dc2626", "#0f766e"].map((c) => (
                  <button key={c} aria-label={c} onClick={() => patchLayer(layer.id, { color: c })}
                    className={`h-10 w-10 rounded-full border-2 border-white shadow ring-1 ${layer.color === c ? "ring-4 ring-brand" : "ring-slate-300"}`} style={{ background: c }} />
                ))}
              </div>
            </div>
          )}

          {tab === "layer" && (
            <div>
              <label className="label">Elemen desain (layer)</label>
              <div className="grid gap-2">
                {layers.map((l, i) => (
                  <div key={l.id} className={`flex items-center gap-2 rounded-2xl border p-3 ${l.id === activeLayer ? "border-brand bg-brand-soft" : "border-slate-200"}`}>
                    <button className="flex-1 text-left" onClick={() => { setActiveLayer(l.id); setAngle(l.side === "back" ? 180 : 0); }}>
                      <b className="block text-sm">{l.label || l.text || (l.image ? "Gambar upload" : "Elemen")}</b>
                      <span className="text-xs text-slate-600">{l.side === "front" ? "Depan" : "Belakang"}, {PRESETS.find((p) => p.id === l.preset)?.label ?? "Manual"}</span>
                    </button>
                    <button className="chip" onClick={() => patchLayer(l.id, { visible: !l.visible })}>{l.visible ? "Sembunyikan" : "Tampilkan"}</button>
                    <button className="chip" disabled={i === 0} onClick={() => { const ls = [...layers]; [ls[i - 1], ls[i]] = [ls[i], ls[i - 1]]; setLayers(ls); }}>↑</button>
                    <button className="chip" disabled={i === layers.length - 1} onClick={() => { const ls = [...layers]; [ls[i + 1], ls[i]] = [ls[i], ls[i + 1]]; setLayers(ls); }}>↓</button>
                    <button className="chip" onClick={() => { const copy = { ...l, id: uid(), label: l.label ? `${l.label} (salinan)` : l.label }; setLayers([...layers.slice(0, i + 1), copy, ...layers.slice(i + 1)]); setActiveLayer(copy.id); }}>Duplikat</button>
                    <button className="chip" onClick={() => setLayers(layers.filter((x) => x.id !== l.id))}>Hapus</button>
                  </div>
                ))}
              </div>
              {layer && (
                <>
                  <label className="label">Preset posisi elemen aktif</label>
                  <div className="flex flex-wrap gap-2">
                    {PRESETS.map((p) => (
                      <button key={p.id} className={`chip ${layer.preset === p.id ? "chip-active" : ""}`} onClick={() => applyPreset(p.id)}>
                        {p.label}{product.garment === "kaos_syari" && (p.id === "bawah_kiri" || p.id === "bawah_kanan") ? " (disarankan)" : ""}
                      </button>
                    ))}
                  </div>
                  <label className="label">Geser horizontal</label>
                  <input type="range" min={18} max={82} value={layer.x} className="w-full accent-[#173f7a]" onChange={(e) => patchLayer(layer.id, { x: +e.target.value, preset: "manual" })} />
                  <label className="label">Geser vertikal</label>
                  <input type="range" min={16} max={86} value={layer.y} className="w-full accent-[#173f7a]" onChange={(e) => patchLayer(layer.id, { y: +e.target.value, preset: "manual" })} />
                  <label className="label">Besar elemen</label>
                  <input type="range" min={25} max={160} value={Math.round(layer.scale * 100)} className="w-full accent-[#173f7a]" onChange={(e) => patchLayer(layer.id, { scale: +e.target.value / 100 })} />
                </>
              )}
            </div>
          )}

          {tab === "ukuran" && (
            <div>
              <label className="label">Jumlah per ukuran</label>
              <div className="grid gap-2">
                {SIZES.map((s) => (
                  <div key={s} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
                    <div className="flex-1"><b>{s}</b><div className="text-xs text-slate-600">{SIZE_GUIDE[s]}{s === "XXL" ? `, tambahan ${rupiah(state.settings.xxlFee)}/pcs` : ""}</div></div>
                    <button className="qty-btn" onClick={() => setSizeMatrix({ ...sizeMatrix, [s]: Math.max(0, sizeMatrix[s] - 1) })}>−</button>
                    <b className="w-8 text-center">{sizeMatrix[s]}</b>
                    <button className="qty-btn" onClick={() => setSizeMatrix({ ...sizeMatrix, [s]: Math.min(999, sizeMatrix[s] + 1) })}>+</button>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Diskon otomatis mulai {state.settings.tier1Qty} pcs sebesar {state.settings.tier1Percent}%, mulai {state.settings.tier2Qty} pcs sebesar {state.settings.tier2Percent}%.
              </p>
            </div>
          )}

          <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-4 leading-7">
            <div className="flex justify-between"><span>Polos</span><b>{rupiah(price.base)}</b></div>
            <div className="flex justify-between"><span>Cetak depan</span><b>{rupiah(price.printFront)}</b></div>
            <div className="flex justify-between"><span>Cetak belakang</span><b>{rupiah(price.printBack)}</b></div>
            <div className="flex justify-between"><span>Per pcs × {price.qty}</span><b>{rupiah(price.subtotal)}</b></div>
            {price.discount > 0 && <div className="flex justify-between text-green-700"><span>Diskon {price.discountPercent}%</span><b>−{rupiah(price.discount)}</b></div>}
            <div className="mt-1 flex justify-between border-t border-dashed border-blue-200 pt-2 text-lg"><span>Total</span><b>{rupiah(price.total)}</b></div>
          </div>

          {mode === "buyer" ? (
            <button className="btn-primary mt-4 w-full" disabled={price.qty === 0}
              onClick={() => { addToCart(buildItem()); toast("Masuk keranjang"); router.push("/keranjang"); }}>
              Masuk Keranjang
            </button>
          ) : (
            <div className="mt-4 grid gap-2">
              <button className="btn-ghost w-full" disabled={price.qty === 0}
                onClick={() => { setAdminItems([...adminItems, buildItem()]); toast(`Item ditambah (${adminItems.length + 1} item untuk pelanggan ini)`); }}>
                + Tambah Item untuk Pelanggan Ini ({adminItems.length})
              </button>
              <button className="btn-primary w-full" disabled={placingWalkin || (price.qty === 0 && adminItems.length === 0)}
                onClick={async () => {
                  if (placingWalkin) return;
                  if (!walkin.name.trim()) { toast("Isi nama pelanggan dulu"); return; }
                  const items = adminItems.length ? adminItems : [buildItem()];
                  setPlacingWalkin(true);
                  try {
                    const order = await createOrder({
                      buyerName: walkin.name, wa: walkin.wa, address: "Ambil di toko",
                      source: "admin_toko", items, shipping: 0, paymentStatus: "Lunas",
                    });
                    setAdminItems([]);
                    toast(`Pesanan ${order.number} dibuat. Faktur ${order.invoiceNumber}.`);
                    router.push("/admin/faktur");
                  } catch (e) {
                    toast(`Pesanan gagal dibuat: ${errorText(e)}`);
                  } finally {
                    setPlacingWalkin(false);
                  }
                }}>
                {placingWalkin ? "Menyimpan pesanan" : "Buat Pesanan & Faktur (Pesan lewat Admin)"}
              </button>
            </div>
          )}
        </div>
      </div>

      {fpGuideOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="fp-guide-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 id="fp-guide-title" className="text-lg font-black tracking-tight text-slate-900">Panduan Desain Full-Print</h3>
            <p className="mt-1 text-xs text-slate-500">Agar motif menempel pas di model 3D, gunakan gambar dengan spesifikasi berikut:</p>
            <ul className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              <li>• <b>Format:</b> PNG (disarankan background transparan), JPG, atau WebP.</li>
              <li>• <b>Resolusi:</b> minimal 1000 × 1000 px (rekomendasi 1500 × 1800 px), maks. 5 MB/sisi.</li>
              <li>• <b>Komposisi:</b> tampak lurus 2D (bukan foto miring/dipakai orang), baju di tengah dari bahu hingga hem.</li>
              <li>• <b>Pisah sisi:</b> unggah gambar <b>Depan</b> dan <b>Belakang</b> terpisah (rasio 1:1 atau 4:5).</li>
              <li>• <b>Tips:</b> hindari bayangan mockup tebal; gunakan slider Skala/Geser setelah upload bila perlu penyesuaian.</li>
            </ul>
            {fpPendingSide && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input type="checkbox" checked={fpDontShow} onChange={(e) => setFpDontShow(e.target.checked)} />
                Jangan tampilkan info ini lagi
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => { setFpGuideOpen(false); setFpPendingSide(null); }}>
                Tutup
              </button>
              {fpPendingSide && (
                <button type="button" className="btn-primary" onClick={() => {
                  if (fpDontShow && typeof window !== "undefined") localStorage.setItem("kc_hide_fp_guide", "1");
                  const target = fpPendingSide === "front" ? fpFrontRef : fpBackRef;
                  setFpGuideOpen(false);
                  setFpPendingSide(null);
                  target.current?.click();
                }}>
                  Mengerti, Pilih Gambar
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
