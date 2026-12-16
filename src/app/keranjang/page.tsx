"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import { useStore } from "@/lib/store";
import { cartTotals, layerSummary, rupiah, sizeSummary } from "@/lib/pricing";
import { GARMENT_LABEL } from "@/lib/types";

export default function Keranjang() {
  const { state, removeCart, clearCart, createOrder, toast } = useStore();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", wa: "", address: "" });
  const [voucher, setVoucher] = useState("");
  const [agree, setAgree] = useState(false);
  const found = state.vouchers.find((v) => v.active && v.code.toUpperCase() === voucher.trim().toUpperCase());
  const totals = cartTotals(state.cart, state.settings, found?.percent ?? 0);

  const checkout = async () => {
    if (!state.cart.length) return toast("Keranjang masih kosong");
    if (!form.name.trim() || !form.wa.trim()) return toast("Isi nama dan nomor WhatsApp dulu");
    if (!agree) return toast("Centang pernyataan desain dulu ya");
    // Harga dihitung ulang di server
    try {
      const res = await fetch("/api/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: state.cart, voucherPercent: found?.percent ?? 0 }),
      });
      if (!res.ok) throw new Error("server");
    } catch { /* demo lokal tetap jalan */ }
    const order = createOrder({
      buyerName: form.name, wa: form.wa, address: form.address || "-",
      source: "online", items: state.cart,
      discount: totals.voucherDiscount, shipping: totals.shipping,
    });
    clearCart();
    toast(`Pesanan ${order.number} dibuat — faktur ${order.invoiceNumber}`);
    router.push("/pesanan");
  };

  return (
    <BuyerChrome>
      <h1 className="text-3xl font-black">Keranjang</h1>
      <div className="mt-4 grid gap-3">
        {state.cart.map((i) => (
          <div key={i.id} className="card flex items-center gap-3">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-3xl" style={{ background: i.colorHex }}>👕</span>
            <div className="flex-1">
              <b>{i.productName}</b>
              <div className="text-sm text-slate-500">
                {GARMENT_LABEL[i.garment]} • {i.colorName} • {sizeSummary(i)} • {i.qty} pcs<br />
                Desain: {layerSummary(i)}
              </div>
              <div className="font-black text-brand">{rupiah(i.total)}</div>
            </div>
            <button className="btn-ghost" onClick={() => removeCart(i.id)}>Hapus</button>
          </div>
        ))}
        {!state.cart.length && (
          <div className="card text-center text-slate-500">
            <div className="text-4xl">🛒</div>Keranjang masih kosong.<br />
            <Link href="/studio" className="btn-primary mt-3">Mulai Desain</Link>
          </div>
        )}
      </div>

      <div className="card mt-4">
        <h2 className="text-xl font-black">Checkout</h2>
        <label className="label">Nama</label>
        <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <label className="label">No. WhatsApp</label>
        <input className="input" value={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.value })} placeholder="0812-xxxx-xxxx" />
        <label className="label">Alamat pengiriman</label>
        <textarea className="input" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <label className="label">Kode voucher</label>
        <input className="input uppercase" value={voucher} onChange={(e) => setVoucher(e.target.value)} placeholder="HEMAT5" />
        {voucher && <p className="mt-1 text-sm">{found ? `✅ Voucher ${found.percent}% aktif` : "Voucher tidak ditemukan"}</p>}
        <label className="mt-4 flex items-start gap-2 font-semibold">
          <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          Desain ini milik saya / saya punya izinnya, dan saya paham pakaian custom hanya bisa diretur bila cacat produksi.
        </label>
        <div className="mt-4 rounded-2xl bg-blue-50 p-4 leading-7">
          <div className="flex justify-between"><span>Subtotal</span><b>{rupiah(totals.subtotal)}</b></div>
          {totals.voucherDiscount > 0 && <div className="flex justify-between text-green-700"><span>Voucher</span><b>−{rupiah(totals.voucherDiscount)}</b></div>}
          <div className="flex justify-between"><span>Ongkir</span><b>{rupiah(totals.shipping)}</b></div>
          <div className="flex justify-between border-t border-dashed pt-2 text-lg"><span>Total bayar</span><b>{rupiah(totals.total)}</b></div>
        </div>
        <button className="btn-primary mt-4 w-full" onClick={checkout}>Buat Pesanan</button>
        <p className="mt-2 text-sm text-slate-500">Pembayaran & ongkir otomatis menyusul; saat ini instruksi bayar dikirim admin via WhatsApp.</p>
      </div>
    </BuyerChrome>
  );
}
