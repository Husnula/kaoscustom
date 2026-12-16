"use client";
import { useStore } from "@/lib/store";
import { rupiah } from "@/lib/pricing";

export default function Pelanggan() {
  const { state } = useStore();
  const map = new Map<string, { name: string; wa: string; orders: number; spent: number; last: string }>();
  state.orders.forEach((o) => {
    const cur = map.get(o.wa) ?? { name: o.buyerName, wa: o.wa, orders: 0, spent: 0, last: o.createdAt };
    cur.orders += 1; cur.spent += o.total;
    if (o.createdAt > cur.last) cur.last = o.createdAt;
    map.set(o.wa, cur);
  });
  const customers = [...map.values()].sort((a, b) => b.spent - a.spent);
  return (
    <div>
      <h1 className="text-3xl font-black">Pelanggan</h1>
      <div className="card mt-4 overflow-x-auto">
        <table className="w-full min-w-[620px]">
          <thead><tr><th className="th">Nama</th><th className="th">WhatsApp</th><th className="th">Pesanan</th><th className="th">Total Belanja</th><th className="th">Terakhir</th><th className="th"></th></tr></thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.wa} className="border-t border-slate-100">
                <td className="td font-bold">{c.name}</td><td className="td">{c.wa}</td>
                <td className="td">{c.orders}</td><td className="td font-black text-brand">{rupiah(c.spent)}</td>
                <td className="td">{new Date(c.last).toLocaleDateString("id-ID")}</td>
                <td className="td">
                  <a className="btn-primary" target="_blank" rel="noreferrer"
                    href={`https://wa.me/${c.wa.replace(/[^0-9]/g, "").replace(/^0/, "62")}?text=${encodeURIComponent(`Halo ${c.name}, terima kasih sudah pesan di ${state.settings.storeName}.`)}`}>
                    WA
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
