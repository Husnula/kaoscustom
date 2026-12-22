"use client";
import { useMemo, useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import ProductCard from "@/components/ProductCard";
import { useStore } from "@/lib/store";
import { isProductVisible, productKind, type ProductKind } from "@/lib/types";

export default function Katalog() {
  const { state } = useStore();
  const [kind, setKind] = useState<"semua" | ProductKind>("semua");
  const [category, setCategory] = useState("semua");
  const [q, setQ] = useState("");
  const visible = state.products.filter(isProductVisible);
  const categories = useMemo(
    () => [...new Set(visible.map((p) => p.category).filter(Boolean))] as string[],
    [visible],
  );
  const soldBy = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of state.orders) for (const i of o.items) {
      map.set(i.productId, (map.get(i.productId) ?? 0) + i.qty);
    }
    return map;
  }, [state.orders]);
  const items = visible.filter((p) =>
    (kind === "semua" || productKind(p) === kind)
    && (category === "semua" || p.category === category)
    && p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <BuyerChrome>
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Katalog Produk</h1>
      <p className="mt-1 text-sm text-slate-600">
        Produk jadi siap pesan, atau pakaian custom yang kamu desain sendiri dengan preview 3D.
      </p>
      <label htmlFor="cari-produk" className="label">Cari produk</label>
      <input id="cari-produk" className="input" placeholder="Misal: oleh-oleh, hoodie" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {([["semua", "Semua"], ["jadi", "Produk Jadi"], ["custom", "Custom 3D"]] as const).map(([v, label]) => (
          <button key={v} className={`chip ${kind === v ? "chip-active" : ""}`} onClick={() => setKind(v)}>{label}</button>
        ))}
        {categories.map((c) => (
          <button key={c} className={`chip ${category === c ? "chip-active" : ""}`}
            onClick={() => setCategory(category === c ? "semua" : c)}>{c}</button>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {items.map((p) => <ProductCard key={p.id} product={p} sold={soldBy.get(p.id) ?? 0} />)}
      </div>
      {!items.length && (
        <div className="card mt-4 text-center">
          <b>Tidak ada produk yang cocok.</b>
          <p className="mt-1 text-sm text-slate-600">Coba kata kunci atau filter lain.</p>
        </div>
      )}
    </BuyerChrome>
  );
}
