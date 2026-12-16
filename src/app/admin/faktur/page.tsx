"use client";
import { useEffect, useState } from "react";
import Invoice from "@/components/Invoice";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import type { Order } from "@/lib/types";

export default function AdminFaktur() {
  const { state, updateOrder } = useStore();
  const [selected, setSelected] = useState<Order | null>(null);

  // Pesanan dari Supabase datang setelah render pertama; jaga pilihan tetap valid.
  useEffect(() => {
    setSelected((current) => state.orders.find((o) => o.id === current?.id) ?? state.orders[0] ?? null);
  }, [state.orders]);

  return (
    <div>
      <h1 className="text-3xl font-black">Faktur & Pembayaran</h1>
      <p className="text-slate-500">Faktur terbit otomatis untuk setiap pesanan. Cetak A4/thermal atau kirim WA teks.</p>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[380px_1fr]">
        <div className="grid gap-2">
          {state.orders.map((o) => (
            <button key={o.id} onClick={() => setSelected(o)}
              className={`card text-left ${selected?.id === o.id ? "!border-brand bg-brand-soft" : ""}`}>
              <b>{o.invoiceNumber}</b>
              <div className="text-sm text-slate-500">{o.buyerName}, #{o.number}, {o.source === "admin_toko" ? "Admin (Toko)" : "Online"}</div>
              <div className="flex justify-between"><span className="font-black text-brand">{rupiah(o.total)}</span><span className="badge">{o.paymentStatus}</span></div>
            </button>
          ))}
        </div>
        <div className="card">
          {selected ? (
            <>
              <div className="no-print mb-3 flex items-center gap-2">
                <span className="font-bold">Status bayar:</span>
                <select className="input !w-auto" value={selected.paymentStatus}
                  onChange={(e) => {
                    const value = e.target.value as Order["paymentStatus"];
                    const nextStatus = value === "Lunas" && selected.status === "Menunggu Pembayaran" ? "Dibayar" : null;
                    void updateOrder(selected.id, nextStatus ? { paymentStatus: value, status: nextStatus } : { paymentStatus: value });
                  }}>
                  <option>Belum Bayar</option><option>DP</option><option>Lunas</option>
                </select>
              </div>
              <Invoice order={selected} />
            </>
          ) : <p className="text-slate-500">Belum ada faktur.</p>}
        </div>
      </div>
    </div>
  );
}
