"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import LazyGarmentPreview from "@/components/LazyGarmentPreview";
import ProductCard from "@/components/ProductCard";
import { useStore } from "@/lib/store";
import { discountPercent, priceRange, priceRangeLabel, rupiah } from "@/lib/pricing";
import { GARMENT_LABEL, isProductVisible, productKind, uid } from "@/lib/types";
import { normalizePhotoUrl } from "@/lib/photo-url";

function Detail() {
  const params = useSearchParams();
  const router = useRouter();
  const { state, addToCart, toast } = useStore();
  const product = state.products.find((p) => p.id === params.get("id"));
  const [photoIdx, setPhotoIdx] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [qty, setQty] = useState(1);

  const sold = useMemo(() => !product ? 0 : state.orders.reduce(
    (a, o) => a + o.items.filter((i) => i.productId === product.id).reduce((x, i) => x + i.qty, 0), 0),
  [state.orders, product]);

  if (!product || !isProductVisible(product)) {
    return (
      <BuyerChrome>
        <div className="card text-center">
          <b>Produk tidak ditemukan atau sedang tidak aktif.</b>
          <div className="mt-3"><Link href="/katalog" className="btn-primary">Kembali ke Katalog</Link></div>
        </div>
      </BuyerChrome>
    );
  }

  const kind = productKind(product);
  const axes = product.variantAxes ?? [];
  const combo = axes.map((axis, i) => selected[i] ?? axis.options[0]?.name ?? "");
  const variant = (product.variants ?? []).find(
    (v) => v.combo.length === combo.length && v.combo.every((c, i) => c === combo[i]));
  const unitPrice = variant?.price ?? priceRange(product).min;
  const stock = variant ? variant.stock : null;
  const outOfStock = stock != null && stock <= 0;
  const disc = discountPercent(product);
  const photos = (product.photos ?? []).map(normalizePhotoUrl).filter(Boolean);
  const activePhoto = photos[Math.min(photoIdx, Math.max(0, photos.length - 1))];
  const related = state.products.filter((p) => p.id !== product.id && isProductVisible(p)
    && (p.category === product.category || productKind(p) === kind)).slice(0, 4);
  const specs: [string, string][] = [
    ["Kategori", product.category ?? GARMENT_LABEL[product.garment]],
    ["Stok", stock == null ? "Selalu tersedia" : `${stock} pcs`],
    ...(product.brand ? [["Merek", product.brand] as [string, string]] : []),
    ["Bahan", product.material],
    ...Object.entries(product.specs ?? {}).filter(([k]) => !["Kategori", "Merek", "Bahan", "Produk Custom", "Dikirim Dari", "Stok"].includes(k)),
    ["Produk Custom", kind === "custom" ? "Ya, desain sendiri" : "Tidak, desain tetap"],
    ...(product.shipFrom ? [["Dikirim Dari", product.shipFrom] as [string, string]] : []),
  ];

  const add = (goCheckout: boolean) => {
    if (kind === "custom") { router.push(`/studio?garment=${product.garment}`); return; }
    if (outOfStock) return toast("Variasi ini stoknya habis.");
    const sizeAxis = axes.findIndex((a) => /ukuran|size/i.test(a.name));
    const sizeLabel = sizeAxis >= 0 ? combo[sizeAxis] : "L";
    addToCart({
      id: uid(), productId: product.id, productName: product.name, garment: product.garment,
      colorName: combo[0] ?? "Sesuai foto", colorHex: "#f8fafc",
      sizeMatrix: { [sizeLabel]: qty }, qty, unitPrice, total: unitPrice * qty, layers: [],
      kind: "jadi", variantLabel: combo.join(" / "), photo: activePhoto, sku: variant?.sku,
      designSummary: combo.join(" / "),
    });
    toast("Masuk keranjang.");
    if (goCheckout) router.push("/keranjang");
  };

  return (
    <BuyerChrome>
      <nav className="mb-3 text-sm text-slate-500">
        <Link href="/katalog" className="font-bold text-brand">Katalog</Link>
        {product.category ? <> / {product.category}</> : null} / <span className="text-slate-700">{product.name}</span>
      </nav>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="relative">
            {activePhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={activePhoto} alt={product.name}
                className="aspect-square w-full rounded-3xl border border-slate-200 bg-slate-50 object-contain" />
            ) : (
              <LazyGarmentPreview garment={product.garment} colorHex="#173f7a" layers={[]} angle={-10} heightClass="h-[340px] sm:h-[440px]" />
            )}
            <span className="badge absolute left-3 top-3">{kind === "jadi" ? "Produk Jadi" : "Custom 3D"}</span>
            {disc > 0 && <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-sm font-black text-white">-{disc}%</span>}
          </div>
          {photos.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {photos.map((src, i) => (
                <button key={i} onClick={() => setPhotoIdx(i)} aria-label={`Foto ${i + 1}`}
                  className={`shrink-0 rounded-xl border-2 ${i === photoIdx ? "border-brand" : "border-transparent"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-16 w-16 rounded-[10px] bg-slate-50 object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0">
          <h1 className="text-xl font-black leading-snug sm:text-2xl">{product.name}</h1>
          <div className="mt-1 text-sm text-slate-500">
            {sold > 0 ? `${sold.toLocaleString("id-ID")} terjual` : "Produk baru"}
            {product.brand ? ` · ${product.brand}` : ""}
          </div>
          <div className="mt-3 rounded-2xl bg-brand-soft px-4 py-3">
            {disc > 0 && product.compareAtPrice && (
              <span className="mr-2 text-sm text-slate-400 line-through">{rupiah(product.compareAtPrice)}</span>
            )}
            <span className="text-2xl font-black text-brand">
              {axes.length ? rupiah(unitPrice) : priceRangeLabel(product)}
            </span>
            {axes.length > 0 && priceRange(product).min !== priceRange(product).max && (
              <div className="text-xs text-slate-500">Rentang harga {priceRangeLabel(product)}, mengikuti variasi terpilih.</div>
            )}
          </div>

          <div className="mt-3 grid gap-1 text-sm text-slate-600">
            <div>Pengiriman: {product.shipFrom ? `dari ${product.shipFrom}` : "dari toko"}
              {product.weightGram ? ` · berat ${product.weightGram} gram` : ""}</div>
            <div>{product.preorderDays ? `Pre-order ${product.preorderDays} hari` : "Ready, diproses setelah pembayaran"}</div>
            <div>Stok: {stock == null ? "selalu tersedia" : outOfStock ? "habis untuk variasi ini" : `tersisa ${stock} pcs`}</div>
          </div>

          {axes.map((axis, ai) => (
            <div key={axis.name} className="mt-4">
              <b className="text-sm uppercase tracking-wide text-slate-500">{axis.name}</b>
              <div className="mt-2 flex flex-wrap gap-2">
                {axis.options.map((opt) => (
                  <button key={opt.name}
                    className={`chip !min-h-11 ${combo[ai] === opt.name ? "chip-active" : ""}`}
                    onClick={() => {
                      const next = [...combo]; next[ai] = opt.name; setSelected(next);
                      if (opt.photo) {
                        const idx = photos.indexOf(normalizePhotoUrl(opt.photo));
                        if (idx >= 0) setPhotoIdx(idx);
                      }
                    }}>
                    {opt.photo && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={normalizePhotoUrl(opt.photo)} alt="" className="h-7 w-7 rounded-md bg-white object-contain" />
                    )}
                    {opt.name}
                  </button>
                ))}
              </div>
            </div>
          ))}

          {kind === "jadi" && (
            <div className="mt-4 flex items-center gap-3">
              <b className="text-sm uppercase tracking-wide text-slate-500">Kuantitas</b>
              <button className="qty-btn" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
              <b className="w-10 text-center">{qty}</b>
              <button className="qty-btn" onClick={() => setQty(Math.min(stock ?? 999, qty + 1))}>+</button>
              <span className="text-sm text-slate-500">Subtotal {rupiah(unitPrice * qty)}</span>
            </div>
          )}

          <div className="mt-5 hidden gap-2 sm:flex">
            {kind === "jadi" ? (
              <>
                <button className="btn-ghost flex-1" disabled={outOfStock} onClick={() => add(false)}>Masukkan Keranjang</button>
                <button className="btn-primary flex-1" disabled={outOfStock} onClick={() => add(true)}>Beli Sekarang</button>
                <Link href={`/studio?garment=${product.garment}`} className="btn-ghost flex-1">Desain Sendiri</Link>
              </>
            ) : (
              <Link href={`/studio?garment=${product.garment}`} className="btn-primary flex-1">Desain di Studio</Link>
            )}
          </div>
        </div>
      </div>

      <section className="card mt-6">
        <h2 className="text-lg font-black">Spesifikasi Produk</h2>
        <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
          {specs.map(([k, v]) => (
            <div key={k} className="flex gap-3 border-b border-slate-100 py-2 text-sm">
              <dt className="w-32 shrink-0 text-slate-500">{k}</dt>
              <dd className="min-w-0 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card mt-4">
        <h2 className="text-lg font-black">Deskripsi Produk</h2>
        <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-700">{product.description}</p>
      </section>

      {related.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-black">Produk Terkait</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {related.map((p) => <ProductCard key={p.id} product={p} sold={0} />)}
          </div>
        </section>
      )}

      {/* Bar bawah lengket khusus mobile, di atas bottom navigation */}
      <div className="fixed inset-x-0 bottom-16 z-40 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-6xl gap-2">
          {kind === "jadi" ? (
            <>
              <button className="btn-ghost min-w-0 flex-1 !px-2 text-sm" disabled={outOfStock} onClick={() => add(false)}>Keranjang</button>
              <button className="btn-primary min-w-0 flex-1 !px-2 text-sm" disabled={outOfStock} onClick={() => add(true)}>Beli Sekarang</button>
              <Link href={`/studio?garment=${product.garment}`} className="btn-ghost min-w-0 flex-1 !px-2 text-sm">Desain Sendiri</Link>
            </>
          ) : (
            <Link href={`/studio?garment=${product.garment}`} className="btn-primary flex-1">Desain di Studio</Link>
          )}
        </div>
      </div>
      <div className="h-20 sm:hidden" />
    </BuyerChrome>
  );
}

export default function ProdukDetail() {
  return (
    <Suspense fallback={<BuyerChrome><div className="card">Memuat produk…</div></BuyerChrome>}>
      <Detail />
    </Suspense>
  );
}
