"use client";
import { useState } from "react";
import Invoice, { waLink } from "@/components/Invoice";
import { useStore } from "@/lib/store";
import { layerSummary, rupiah, sizeSummary } from "@/lib/pricing";
import type { Order, OrderStatus } from "@/lib/types";
import { GARMENT_LABEL } from "@/lib/types";

const STATUSES: OrderStatus[] = ["Menunggu Pembayaran", "Dibayar", "Diproduksi", "Dikirim", "Selesai", "Dibatalkan"];

export default function AdminPesanan() {
  const { state, updateOrder, toast } = useStore();
  const [filter, setFilter] = useState<string>("Semua");
  const [selected, setSelected] = useState<Order | null>(null);
  const orders = state.orders.filter((o) => filter === "Semua" || o.status === filter);
  return (
    <div>
      <h1 className="text-3xl font-black">Pesanan</h1>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {["Semua", ...STATUSES].map((s) => (
          <button key={s} className={`chip ${filter === s ? "chip-active" : ""}`} onClick={() => setFilter(s)}>{s}</button>
        ))}
      </div>
      <div className="mt-4 grid gap-3">
        {orders.map((o) => (
          <div key={o.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <b>#{o.number}</b> <span className="badge">{o.source === "admin_toko" ? "Pesan lewat Admin (Toko)" : "Online"}</span>
                <div className="text-sm text-slate-500">{o.buyerName}, {o.wa}, {new Date(o.createdAt).toLocaleString("id-ID")}</div>
              </div>
              <span className="badge">{o.status}</span>
            </div>
            {o.items.map((i) => (
              <div key={i.id} className="mt-1 text-sm">
                <div>{i.productName} ({GARMENT_LABEL[i.garment]}), warna {i.colorName}, {i.qty} pcs</div>
                <div className="text-slate-500">Ukuran {sizeSummary(i)}</div>
                <div className="text-slate-500">Desain {layerSummary(i)}</div>
              </div>
            ))}
            <div className="font-black text-brand">{rupiah(o.total)} <span className="text-sm font-bold text-slate-500">({o.paymentStatus})</span></div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select className="input !w-auto" value={o.status} onChange={async (e) => {
                const next = e.target.value as OrderStatus;
                const ok = await updateOrder(o.id, { status: next });
                if (ok) toast(`Status ${o.number} menjadi ${next}.`);
              }}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <select className="input !w-auto" value={o.paymentStatus} onChange={(e) => { void updateOrder(o.id, { paymentStatus: e.target.value as Order["paymentStatus"] }); }}>
                <option>Belum Bayar</option><option>DP</option><option>Lunas</option>
              </select>
              <button className="btn-ghost" onClick={() => toast("File siap cetak depan dan belakang diunduh (simulasi demo).")}>File siap cetak</button>
              <a className="btn-primary" target="_blank" rel="noreferrer" href={waLink(o, state.settings.storeName, state.settings.waTemplate, state.settings.productionDays)}>Kirim WA</a>
              <button className="btn-ghost" onClick={() => setSelected(selected?.id === o.id ? null : o)}>Faktur {o.invoiceNumber}</button>
            </div>
            {selected?.id === o.id && <div className="mt-3"><Invoice order={o} /></div>}
          </div>
        ))}
        {!orders.length && <div className="card text-center text-slate-500">Tidak ada pesanan pada filter ini.</div>}
      </div>
    </div>
  );
}
