"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CartItem, ColorPreset, DesignTemplate, Order, Product, Settings, Voucher } from "./types";
import { uid } from "./types";
import { seedColors, seedOrders, seedProducts, seedSettings, seedTemplates, seedVouchers } from "./seed";
import { getSupabase, supabaseConfigured } from "./supabase";

export interface StoreState {
  products: Product[]; colors: ColorPreset[]; templates: DesignTemplate[];
  settings: Settings; vouchers: Voucher[]; cart: CartItem[]; orders: Order[];
  stock: Record<string, number>; // key: productId|colorName|size
  invoiceSeq: number; orderSeq: number;
}
const initial: StoreState = {
  products: seedProducts, colors: seedColors, templates: seedTemplates,
  settings: seedSettings, vouchers: seedVouchers, cart: [], orders: seedOrders,
  stock: {}, invoiceSeq: 3, orderSeq: 123,
};
const KEY = "kaoscustom-store-v1";

interface StoreCtx {
  state: StoreState; demoMode: boolean; supabaseReady: boolean;
  set: (patch: Partial<StoreState>) => void;
  addToCart: (item: CartItem) => void; removeCart: (id: string) => void; clearCart: () => void;
  createOrder: (input: { buyerName: string; wa: string; address: string; source: "online" | "admin_toko"; items: CartItem[]; discount?: number; shipping?: number; paymentStatus?: Order["paymentStatus"] }) => Order;
  updateOrder: (id: string, patch: Partial<Order>) => void;
  toast: (msg: string) => void; toastMsg: string;
}
const Ctx = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(initial);
  const [toastMsg, setToastMsg] = useState("");
  const [supabaseReady, setSupabaseReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setState({ ...initial, ...JSON.parse(raw) });
    } catch { /* abaikan */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (loaded.current) try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* abaikan */ }
  }, [state]);

  // Coba ambil katalog dari Supabase; bila tabel belum ada/kosong, tetap demo seed lokal.
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    (async () => {
      try {
        const { data, error } = await sb.from("products").select("*").eq("aktif", true).limit(50);
        if (!error && data && data.length) {
          setSupabaseReady(true);
          setState((s) => ({
            ...s,
            products: data.map((r: Record<string, unknown>) => ({
              id: String(r.id), name: String(r.nama), garment: r.garment_type as Product["garment"],
              material: String(r.bahan ?? ""), description: String(r.deskripsi ?? ""),
              basePrice: Number(r.harga_dasar ?? 0), active: Boolean(r.aktif),
            })),
          }));
        }
      } catch { /* mode demo */ }
    })();
  }, []);

  const set = useCallback((patch: Partial<StoreState>) => setState((s) => ({ ...s, ...patch })), []);
  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(""), 2800);
  }, []);

  const value = useMemo<StoreCtx>(() => ({
    state, demoMode: !supabaseReady, supabaseReady, set, toast, toastMsg,
    addToCart: (item) => setState((s) => ({ ...s, cart: [...s.cart, item] })),
    removeCart: (id) => setState((s) => ({ ...s, cart: s.cart.filter((i) => i.id !== id) })),
    clearCart: () => setState((s) => ({ ...s, cart: [] })),
    createOrder: (input) => {
      const subtotal = input.items.reduce((a, i) => a + i.total, 0);
      const discount = input.discount ?? 0;
      const shipping = input.shipping ?? state.settings.shipping;
      const now = new Date();
      const order: Order = {
        id: uid(),
        number: `K${now.getFullYear()}-${String(state.orderSeq).padStart(5, "0")}`,
        invoiceNumber: `INV/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${String(state.invoiceSeq).padStart(4, "0")}`,
        source: input.source, buyerName: input.buyerName, wa: input.wa, address: input.address,
        items: input.items, subtotal, discount, shipping,
        total: subtotal - discount + shipping,
        status: input.paymentStatus === "Lunas" ? "Dibayar" : "Menunggu Pembayaran",
        paymentStatus: input.paymentStatus ?? "Belum Bayar",
        createdAt: now.toISOString(),
      };
      setState((s) => ({ ...s, orders: [order, ...s.orders], invoiceSeq: s.invoiceSeq + 1, orderSeq: s.orderSeq + 1 }));
      // Catat ke Supabase bila tersedia (best-effort, tidak memblokir demo)
      const sb = getSupabase();
      if (sb && supabaseReady) {
        if (order.source === "online") {
          sb.from("orders").insert({
            source: order.source, nama_pelanggan: order.buyerName,
            no_wa_pelanggan: order.wa.replace(/[^0-9]/g, "").replace(/^0/, "62"),
            kontak: { nama: order.buyerName, no_wa: order.wa },
            alamat: { jalan: order.address }, subtotal: order.subtotal,
            diskon_jumlah: order.discount, ongkir: order.shipping, total: order.total,
            status: "menunggu_pembayaran",
          }).then(() => undefined, () => undefined);
        }
      }
      return order;
    },
    updateOrder: (id, patch) => setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
  }), [state, supabaseReady, set, toast, toastMsg]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {toastMsg && (
        <div className="fixed left-1/2 bottom-24 z-[70] -translate-x-1/2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-card max-w-[calc(100%-2rem)] text-center">
          {toastMsg}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useStore() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore harus di dalam StoreProvider");
  return ctx;
}
export { supabaseConfigured };
