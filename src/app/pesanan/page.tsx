"use client";
import Link from "next/link";
import { useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import Invoice from "@/components/Invoice";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import type { Order } from "@/lib/types";

const STEPS = ["Menunggu Pembayaran", "Dibayar", "Diproduksi", "Dikirim", "Selesai"];

export default function Pesanan() {
  const { state, session } = useStore();
  const [selected, setSelected] = useState<Order | null>(null);
  return (
    <BuyerChrome>
      <h1 className="text-3xl font-black tracking-tight">Pesanan Saya</h1>
      <p className="mt-1 text-sm text-slate-600">
        {session
          ? "Semua pesanan yang tercatat di akunmu, dari perangkat mana pun."
          : "Pesanan yang dibuat tanpa masuk akun hanya tersimpan di perangkat ini. Masuk dengan akun supaya riwayat pesanan tersimpan di server."}
      </p>
      <div className="mt-4 grid gap-3">
        {state.orders.map((o) => {
          const step = STEPS.indexOf(o.status);
          return (
            <div key={o.id} className="card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <b>#{o.number}</b> <span className="badge">{o.source === "admin_toko" ? "Pesan lewat Admin (Toko)" : "Online"}</span>
                  <div className="text-sm text-slate-600">
                    {o.buyerName}, {new Date(o.createdAt).toLocaleDateString("id-ID")}
                  </div>
                </div>
                <span className="badge">{o.status}</span>
              </div>
              <p className="mt-2 text-sm">{o.items.map((i) => `${i.productName} ${i.qty} pcs`).join(" + ")}</p>
              <div className="font-black text-brand">{rupiah(o.total)}</div>
              <div className="mt-3 grid gap-1.5">
                {STEPS.map((s, i) => (
                  <div key={s} className={`flex items-center gap-2 text-sm ${i <= step ? "font-bold" : "text-slate-500"}`}>
                    <span className={`h-3 w-3 rounded-full ${i <= step ? "bg-brand" : "bg-slate-300"}`} />{s}
                  </div>
                ))}
              </div>
              <button className="btn-ghost mt-3 w-full" onClick={() => setSelected(selected?.id === o.id ? null : o)}>
                {selected?.id === o.id ? "Tutup Faktur" : `Lihat Faktur ${o.invoiceNumber}`}
              </button>
              {selected?.id === o.id && <div className="mt-3"><Invoice order={o} /></div>}
            </div>
          );
        })}
        {!state.orders.length && (
          <div className="card text-center">
            <b>Belum ada pesanan.</b>
            <p className="mt-1 text-sm text-slate-600">Pesanan yang kamu buat akan muncul di sini lengkap dengan fakturnya.</p>
            <Link href="/studio" className="btn-primary mt-3">Mulai Desain</Link>
          </div>
        )}
      </div>
    </BuyerChrome>
  );
}
