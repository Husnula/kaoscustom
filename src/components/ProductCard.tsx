"use client";
import Link from "next/link";
import GarmentPreview from "./GarmentPreview";
import { discountPercent, priceRangeLabel, rupiah } from "@/lib/pricing";
import { productKind, type Product } from "@/lib/types";
import { normalizePhotoUrl } from "@/lib/photo-url";

export default function ProductCard({ product, sold }: { product: Product; sold: number }) {
  const kind = productKind(product);
  const disc = discountPercent(product);
  const photo = normalizePhotoUrl(product.photos?.[0]);
  return (
    <Link href={`/produk?id=${encodeURIComponent(product.id)}`}
      className="card min-w-0 p-2.5 transition hover:border-brand/40 hover:shadow-card sm:p-3">
      <div className="relative">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt={product.name} className="h-36 w-full rounded-2xl bg-slate-50 object-contain sm:h-52" />
        ) : (
          <GarmentPreview garment={product.garment} colorHex="#173f7a" layers={[]} angle={-14} heightClass="h-36 sm:h-52" />
        )}
        <span className="badge absolute left-2 top-2">{kind === "jadi" ? "Produk Jadi" : "Custom 3D"}</span>
        {disc > 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-red-600 px-2 py-1 text-xs font-black text-white">-{disc}%</span>
        )}
      </div>
      <b className="mt-2 line-clamp-2 block min-h-10 text-sm leading-snug sm:text-base">{product.name}</b>
      <p className="truncate text-xs text-slate-600 sm:text-sm">{product.category ?? product.material}</p>
      {disc > 0 && product.compareAtPrice && (
        <div className="text-xs text-slate-400 line-through">{rupiah(product.compareAtPrice)}</div>
      )}
      <div className="text-sm font-black text-brand sm:text-base">{priceRangeLabel(product)}</div>
      <div className="mt-0.5 text-xs text-slate-500">
        {sold > 0 ? `${sold.toLocaleString("id-ID")} terjual` : kind === "jadi" ? "Baru" : "Desain sendiri di Studio"}
        {product.shipFrom ? ` · ${product.shipFrom}` : ""}
      </div>
    </Link>
  );
}
