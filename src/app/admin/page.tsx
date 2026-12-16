"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import Icon, { type IconName } from "@/components/Icon";

export default function AdminDashboard() {
  const { state, demoMode } = useStore();
  const revenue = state.orders.filter((o) => o.paymentStatus === "Lunas").reduce((a, o) => a + o.total, 0);
  const needAction = state.orders.filter((o) => o.status === "Menunggu Pembayaran");
  const producing = state.orders.filter((o) => o.status === "Diproduksi");
  const byGarment = new Map<string, number>();
  state.orders.forEach((o) => o.items.forEach((i) => byGarment.set(i.productName, (byGarment.get(i.productName) ?? 0) + i.qty)));
  const top = [...byGarment.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = top[0]?.[1] ?? 1;
  const recent = state.orders.slice(0, 5);

  const stats: { label: string; value: string; note: string; icon: IconName }[] = [
    { label: "Total pesanan", value: String(state.orders.length), note: "Semua sumber", icon: "clipboard" },
    { label: "Menunggu pembayaran", value: String(needAction.length), note: needAction.length ? "Perlu diproses" : "Tidak ada antrean", icon: "clock" },
    { label: "Sedang produksi", value: String(producing.length), note: "Pesanan berjalan", icon: "package" },
    { label: "Pendapatan lunas", value: rupiah(revenue), note: "Sudah dibayar penuh", icon: "banknote" },
  ];

  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight">Dashboard</h1>
      <p className="mt-1 text-slate-500">{demoMode ? "Mode demo: data seed lokal." : "Terhubung Supabase. Semua pesanan pembeli tampil di sini."}</p>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card flex items-start gap-3 p-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"><Icon name={s.icon} className="h-6 w-6" /></span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-bold uppercase tracking-wide text-slate-400">{s.label}</span>
              <b className="block truncate text-2xl leading-tight tracking-tight">{s.value}</b>
              <span className="block text-[13px] text-slate-500">{s.note}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="font-black">Perlu tindakan</h2>
          {needAction.length ? needAction.map((o) => (
            <div key={o.id} className="mt-3 flex items-center gap-3 rounded-2xl bg-amber-50 p-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700"><Icon name="clock" className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <b>#{o.number}</b>
                <div className="truncate text-sm text-slate-500">{o.buyerName}, {rupiah(o.total)}</div>
              </div>
              <Link href="/admin/pesanan" className="chip shrink-0">Proses</Link>
            </div>
          )) : (
            <p className="mt-3 flex items-center gap-2 text-slate-500">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Icon name="check" className="h-4 w-4" /></span>
              Tidak ada pesanan menunggu pembayaran.
            </p>
          )}
          <Link href="/admin/studio" className="btn-primary mt-4 w-full">
            <Icon name="pen" className="h-5 w-5" /> Studio Admin untuk pelanggan di toko
          </Link>
        </div>

        <div className="card p-5">
          <h2 className="font-black">Produk terlaris (pcs)</h2>
          {!top.length && <p className="mt-2 text-slate-500">Belum ada pesanan untuk dihitung.</p>}
          {top.map(([name, qty]) => (
            <div key={name} className="mt-3">
              <div className="flex justify-between text-sm"><span className="truncate">{name}</span><b>{qty}</b></div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-brand" style={{ width: `${(qty / max) * 100}%` }} />
              </div>
            </div>
          ))}
          <h2 className="mb-2 mt-6 font-black">Sumber pesanan</h2>
          <p className="text-sm leading-6">
            Online: <b>{state.orders.filter((o) => o.source === "online").length}</b><br />
            Pesan lewat Admin (Toko): <b>{state.orders.filter((o) => o.source === "admin_toko").length}</b>
          </p>
        </div>
      </div>

      <div className="card mt-5 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-black">Pesanan terakhir</h2>
          <Link href="/admin/pesanan" className="chip">Lihat semua <Icon name="arrowRight" className="ml-1 h-4 w-4" /></Link>
        </div>
        {recent.length ? (
          <div className="mt-3 divide-y divide-slate-100">
            {recent.map((o) => (
              <Link key={o.id} href="/admin/pesanan" className="flex items-center gap-3 py-3 transition hover:bg-slate-50">
                <span className="min-w-0 flex-1">
                  <b className="block truncate">#{o.number} <span className="font-bold text-slate-400">· {o.invoiceNumber}</span></b>
                  <span className="block truncate text-sm text-slate-500">{o.buyerName}, {o.items.reduce((a, i) => a + i.qty, 0)} pcs, {o.source === "admin_toko" ? "Pesan lewat Admin (Toko)" : "Online"}</span>
                </span>
                <b className="shrink-0 text-brand">{rupiah(o.total)}</b>
                <span className="badge hidden shrink-0 sm:inline-flex">{o.status}</span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-slate-500">Belum ada pesanan.</p>
        )}
      </div>
    </div>
  );
}
