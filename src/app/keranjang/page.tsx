"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import { useStore } from "@/lib/store";
import { errorText } from "@/lib/db";
import { cartTotals, layerSummary, rupiah, sizeSummary } from "@/lib/pricing";
import { GARMENT_LABEL } from "@/lib/types";
import { normalizePhotoUrl } from "@/lib/photo-url";

export default function Keranjang() {
  const { state, removeCart, clearCart, createOrder, lookupVoucher, toast } = useStore();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", wa: "", address: "" });
  const [voucher, setVoucher] = useState("");
  const [found, setFound] = useState<{ code: string; percent: number; minSpend: number } | null>(null);
  const [voucherNote, setVoucherNote] = useState("");
  const [agree, setAgree] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const baseTotals = cartTotals(state.cart, state.settings, 0);
  const belowMin = Boolean(found && baseTotals.subtotal < found.minSpend);
  const appliedVoucher = found && !belowMin ? found : null;
  const totals = cartTotals(state.cart, state.settings, appliedVoucher?.percent ?? 0);

  // Voucher dicek ke server: kode yang tampil di layar sama dengan yang dipakai saat simpan.
  useEffect(() => {
    const code = voucher.trim();
    if (!code) {
      setFound(null);
      setVoucherNote("");
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        const result = await lookupVoucher(code);
        if (!active) return;
        if (!result) {
          setFound(null);
          setVoucherNote("Kode voucher tidak aktif atau tidak ditemukan.");
          return;
        }
        if (!result.percent) {
          setFound(null);
          setVoucherNote(`Voucher ${result.code} berupa potongan nominal. Hubungi admin untuk memakainya.`);
          return;
        }
        setFound({ code: result.code, percent: result.percent, minSpend: result.minSpend });
        setVoucherNote(`Voucher ${result.code} aktif, potongan ${result.percent}%.`);
      })();
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [voucher, lookupVoucher]);

  const checkout = async () => {
    if (submitting) return;
    if (!state.cart.length) return toast("Keranjang masih kosong.");
    if (!form.name.trim() || !form.wa.trim()) return toast("Nama dan nomor WhatsApp wajib diisi.");
    if (!agree) return toast("Centang pernyataan izin desain sebelum memesan.");
    setSubmitting(true);
    try {
      const order = await createOrder({
        buyerName: form.name, wa: form.wa, address: form.address || "-",
        source: "online", items: state.cart,
        discount: totals.voucherDiscount, shipping: totals.shipping,
        voucher: appliedVoucher?.code ?? null,
      });
      clearCart();
      toast(`Pesanan ${order.number} dibuat. Faktur ${order.invoiceNumber}.`);
      router.push("/pesanan");
    } catch (e) {
      toast(`Pesanan gagal dibuat: ${errorText(e)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BuyerChrome>
      <h1 className="text-3xl font-black tracking-tight">Keranjang</h1>
      <div className="mt-4 grid gap-3">
        {state.cart.map((i) => (
          <div key={i.id} className="card flex items-start gap-3">
            {i.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={normalizePhotoUrl(i.photo)} alt="" className="h-16 w-16 shrink-0 rounded-2xl bg-slate-50 object-contain ring-1 ring-slate-200" />
            ) : (
              <span aria-hidden className="h-16 w-16 shrink-0 rounded-2xl ring-1 ring-slate-200" style={{ background: i.colorHex }} />
            )}
            <div className="min-w-0 flex-1">
              <b className="block">{i.productName}</b>
              <p className="text-sm text-slate-600">
                {GARMENT_LABEL[i.garment]}{i.kind === "jadi" ? `, variasi ${i.variantLabel ?? i.colorName}` : `, warna ${i.colorName}`}, {i.qty} pcs
              </p>
              <p className="text-sm text-slate-600">Ukuran {sizeSummary(i)}</p>
              {i.kind !== "jadi" && <p className="text-sm text-slate-600">Desain {layerSummary(i)}</p>}
              <div className="mt-1 font-black text-brand">{rupiah(i.total)}</div>
            </div>
            <button className="btn-ghost" onClick={() => removeCart(i.id)}>Hapus</button>
          </div>
        ))}
        {!state.cart.length && (
          <div className="card text-center">
            <b>Keranjang masih kosong.</b>
            <p className="mt-1 text-sm text-slate-600">Mulai dari studio desain, pilih model lalu tambahkan ke keranjang.</p>
            <Link href="/studio" className="btn-primary mt-3">Mulai Desain</Link>
          </div>
        )}
      </div>

      {state.cart.length > 0 && (
        <div className="card mt-4">
          <h2 className="text-xl font-black">Checkout</h2>
          <label htmlFor="nama" className="label">Nama</label>
          <input id="nama" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <label htmlFor="wa" className="label">No. WhatsApp</label>
          <input id="wa" className="input" value={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.value })} placeholder="0812-3456-7890" />
          <label htmlFor="alamat" className="label">Alamat pengiriman</label>
          <textarea id="alamat" className="input" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <label htmlFor="voucher" className="label">Kode voucher</label>
          <input id="voucher" className="input uppercase" value={voucher} onChange={(e) => setVoucher(e.target.value)} placeholder="HEMAT5" />
          {voucher.trim() && (
            <p className={`mt-1 text-sm ${appliedVoucher ? "text-brand" : "text-red-700"}`}>
              {belowMin && found
                ? `Voucher ${found.code} berlaku untuk belanja minimal ${rupiah(found.minSpend)}.`
                : voucherNote || "Memeriksa kode voucher."}
            </p>
          )}
          <label className="mt-4 flex items-start gap-2 font-semibold">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>Desain ini milik saya atau saya punya izinnya. Saya paham pakaian custom hanya bisa diretur bila cacat produksi.</span>
          </label>
          <div className="mt-4 rounded-2xl bg-slate-50 p-4 leading-7">
            <div className="flex justify-between"><span>Subtotal</span><b>{rupiah(totals.subtotal)}</b></div>
            {totals.voucherDiscount > 0 && <div className="flex justify-between text-brand"><span>Voucher</span><b>−{rupiah(totals.voucherDiscount)}</b></div>}
            <div className="flex justify-between"><span>Ongkir</span><b>{rupiah(totals.shipping)}</b></div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-lg"><span>Total bayar</span><b>{rupiah(totals.total)}</b></div>
          </div>
          <button className="btn-primary mt-4 w-full" disabled={submitting} onClick={checkout}>
            {submitting ? "Menyimpan pesanan" : "Buat Pesanan"}
          </button>
          <p className="mt-2 text-sm text-slate-600">Instruksi pembayaran dikirim admin lewat WhatsApp setelah pesanan dibuat.</p>
        </div>
      )}
    </BuyerChrome>
  );
}
