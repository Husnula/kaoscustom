"use client";
import { useState } from "react";
import type { Order } from "@/lib/types";
import { GARMENT_LABEL } from "@/lib/types";
import { layerSummary, rupiah, sizeSummary } from "@/lib/pricing";
import { useStore } from "@/lib/store";

export function waLink(order: Order, storeName: string, template: string, productionDays: string) {
  const digits = order.wa.replace(/[^0-9]/g, "").replace(/^0/, "62");
  const text = template
    .replaceAll("{nama}", order.buyerName).replaceAll("{toko}", storeName)
    .replaceAll("{faktur}", order.invoiceNumber).replaceAll("{pesanan}", order.number)
    .replaceAll("{total}", rupiah(order.total)).replaceAll("{status}", order.status)
    .replaceAll("{produksi}", productionDays)
    + "\n\nRincian:\n" + order.items.map((i) =>
      `- ${i.productName} (${GARMENT_LABEL[i.garment]}) ${i.kind === "jadi" ? `variasi ${i.variantLabel ?? i.colorName}` : i.colorName}, ${sizeSummary(i)}, ${i.qty} pcs = ${rupiah(i.total)}`).join("\n");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export default function Invoice({ order }: { order: Order }) {
  const { state } = useStore();
  const [format, setFormat] = useState<"a4" | "thermal80" | "thermal58">("a4");
  const s = state.settings;
  const thermal = format !== "a4";
  const print = (f: typeof format) => {
    setFormat(f);
    document.body.dataset.printFormat = f;
    window.setTimeout(() => window.print(), 60);
  };
  return (
    <div>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        <button className="chip" onClick={() => setFormat("a4")}>Pratinjau A4</button>
        <button className="chip" onClick={() => setFormat("thermal80")}>Thermal 80mm</button>
        <button className="chip" onClick={() => setFormat("thermal58")}>Thermal 58mm</button>
        <button className="btn-primary" onClick={() => print(format)}>Cetak {thermal ? "Thermal" : "A4"}</button>
        <a className="btn-primary" target="_blank" rel="noreferrer" href={waLink(order, s.storeName, s.waTemplate, s.productionDays)}>Kirim WA (teks)</a>
      </div>
      <div id="invoice-print" className={thermal ? `thermal ${format === "thermal58" ? "thermal58" : ""}` : "a4"}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xl font-black">{s.storeName}</div>
            <div className="text-sm text-slate-500">{s.address}<br />WA {s.wa}</div>
          </div>
          <div className="text-right">
            <div className="font-black">FAKTUR</div>
            <div className="text-sm">{order.invoiceNumber}</div>
            <div className="text-sm text-slate-500">{new Date(order.createdAt).toLocaleString("id-ID")}</div>
          </div>
        </div>
        <hr className="my-3 border-dashed" />
        <div className="text-sm leading-6">
          <div>Pelanggan: <b>{order.buyerName}</b> ({order.wa})</div>
          <div>Pesanan: <b>{order.number}</b> ({order.source === "admin_toko" ? "Pesan lewat Admin (Toko)" : "Online"})</div>
          <div>Alamat: {order.address}</div>
          <div>Status: {order.status}, pembayaran <b>{order.paymentStatus}</b></div>
        </div>
        <hr className="my-3 border-dashed" />
        {order.items.map((i) => (
          <div key={i.id} className="mb-2 flex justify-between gap-3 text-sm">
            <div>
              <b>{i.productName}</b>
              <div className="text-slate-500">
                {GARMENT_LABEL[i.garment]}, {i.kind === "jadi" ? `variasi ${i.variantLabel ?? i.colorName}` : `warna ${i.colorName}`}, ukuran {sizeSummary(i)}
              </div>
              <div className="text-slate-500">Desain: {layerSummary(i)}</div>
              <div className="text-slate-500">{i.qty} pcs × {rupiah(i.unitPrice)}</div>
            </div>
            <b>{rupiah(i.total)}</b>
          </div>
        ))}
        <hr className="my-3 border-dashed" />
        <div className="ml-auto w-full max-w-xs text-sm leading-7">
          <div className="flex justify-between"><span>Subtotal</span><b>{rupiah(order.subtotal)}</b></div>
          {order.discount > 0 && <div className="flex justify-between"><span>Diskon</span><b>−{rupiah(order.discount)}</b></div>}
          <div className="flex justify-between"><span>Ongkir</span><b>{rupiah(order.shipping)}</b></div>
          <div className="flex justify-between border-t pt-1 text-base"><span>Total</span><b>{rupiah(order.total)}</b></div>
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Estimasi produksi {s.productionDays} setelah pembayaran terkonfirmasi. {s.returnPolicy}
        </p>
      </div>
    </div>
  );
}
