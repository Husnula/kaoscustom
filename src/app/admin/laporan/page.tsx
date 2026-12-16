"use client";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";
import { GARMENT_LABEL } from "@/lib/types";

export default function Laporan() {
  const { state } = useStore();
  const revenue = state.orders.reduce((a, o) => a + o.total, 0);
  const paid = state.orders.filter((o) => o.paymentStatus === "Lunas").reduce((a, o) => a + o.total, 0);
  const byGarment = new Map<string, { qty: number; total: number }>();
  state.orders.forEach((o) => o.items.forEach((i) => {
    const cur = byGarment.get(GARMENT_LABEL[i.garment]) ?? { qty: 0, total: 0 };
    cur.qty += i.qty; cur.total += i.total; byGarment.set(GARMENT_LABEL[i.garment], cur);
  }));
  const exportCsv = () => {
    const rows = [
      ["nomor_pesanan", "faktur", "tanggal", "pelanggan", "wa", "sumber", "status", "pembayaran", "total"],
      ...state.orders.map((o) => [o.number, o.invoiceNumber, o.createdAt, o.buyerName, o.wa, o.source, o.status, o.paymentStatus, String(o.total)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "laporan-pesanan.csv"; a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">Laporan</h1>
        <button className="btn-primary" onClick={exportCsv}>Ekspor CSV</button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card"><b className="block text-xl">{rupiah(revenue)}</b><span className="text-sm text-slate-500">Nilai pesanan</span></div>
        <div className="card"><b className="block text-xl">{rupiah(paid)}</b><span className="text-sm text-slate-500">Sudah lunas</span></div>
        <div className="card"><b className="block text-2xl">{state.orders.length}</b><span className="text-sm text-slate-500">Pesanan</span></div>
        <div className="card"><b className="block text-2xl">{state.orders.reduce((a, o) => a + o.items.reduce((x, i) => x + i.qty, 0), 0)}</b><span className="text-sm text-slate-500">Total pcs</span></div>
      </div>
      <div className="card mt-4 overflow-x-auto">
        <h2 className="font-black">Per jenis pakaian</h2>
        <table className="mt-2 w-full min-w-[420px]">
          <thead><tr><th className="th">Jenis</th><th className="th">Pcs</th><th className="th">Nilai</th></tr></thead>
          <tbody>
            {[...byGarment.entries()].map(([name, v]) => (
              <tr key={name} className="border-t border-slate-100">
                <td className="td font-bold">{name}</td><td className="td">{v.qty}</td><td className="td font-black text-brand">{rupiah(v.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2 className="mt-5 font-black">Per sumber pesanan</h2>
        <p className="mt-1">Online: <b>{state.orders.filter((o) => o.source === "online").length} pesanan</b></p>
        <p>Pesan lewat Admin (Toko): <b>{state.orders.filter((o) => o.source === "admin_toko").length} pesanan</b></p>
      </div>
    </div>
  );
}
