"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";

export default function AdminDashboard() {
  const { state, demoMode } = useStore();
  const revenue = state.orders.filter((o) => o.paymentStatus === "Lunas").reduce((a, o) => a + o.total, 0);
  const needAction = state.orders.filter((o) => o.status === "Menunggu Pembayaran");
  const producing = state.orders.filter((o) => o.status === "Diproduksi");
  const byGarment = new Map<string, number>();
  state.orders.forEach((o) => o.items.forEach((i) => byGarment.set(i.productName, (byGarment.get(i.productName) ?? 0) + i.qty)));
  const top = [...byGarment.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = top[0]?.[1] ?? 1;
  return (
    <div>
      <h1 className="text-3xl font-black">Dashboard</h1>
      <p className="text-slate-500">{demoMode ? "Mode demo: data seed lokal." : "Terhubung Supabase. Semua pesanan pembeli tampil di sini."}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><b className="block text-2xl">{state.orders.length}</b><span className="text-sm text-slate-500">Total pesanan</span></div>
        <div className="card"><b className="block text-2xl">{needAction.length}</b><span className="text-sm text-slate-500">Menunggu pembayaran</span></div>
        <div className="card"><b className="block text-2xl">{producing.length}</b><span className="text-sm text-slate-500">Sedang produksi</span></div>
        <div className="card"><b className="block text-xl">{rupiah(revenue)}</b><span className="text-sm text-slate-500">Pendapatan lunas</span></div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-black">Perlu tindakan</h2>
          {needAction.length ? needAction.map((o) => (
            <div key={o.id} className="mb-2 flex items-center justify-between gap-3 rounded-2xl bg-amber-50 p-3">
              <div><b>#{o.number}</b><div className="text-sm text-slate-500">{o.buyerName}, {rupiah(o.total)}</div></div>
              <Link href="/admin/pesanan" className="chip">Proses</Link>
            </div>
          )) : <p className="text-slate-500">Tidak ada pesanan menunggu pembayaran.</p>}
          <Link href="/admin/studio" className="btn-primary mt-3 w-full">Studio Admin untuk pelanggan di toko</Link>
        </div>
        <div className="card">
          <h2 className="mb-3 font-black">Produk terlaris (pcs)</h2>
          {!top.length && <p className="text-slate-500">Belum ada pesanan untuk dihitung.</p>}
          {top.map(([name, qty]) => (            <div key={name} className="mb-3">
              <div className="flex justify-between text-sm"><span>{name}</span><b>{qty}</b></div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-brand" style={{ width: `${(qty / max) * 100}%` }} />
              </div>
            </div>
          ))}
          <h2 className="mb-2 mt-5 font-black">Sumber pesanan</h2>
          <p className="text-sm">Online: <b>{state.orders.filter((o) => o.source === "online").length}</b></p>
          <p className="text-sm">Pesan lewat Admin (Toko): <b>{state.orders.filter((o) => o.source === "admin_toko").length}</b></p>
        </div>
      </div>
    </div>
  );
}
