"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { CartItem, ColorPreset, DesignTemplate, Order, Product, Settings, Size, Voucher } from "./types";
import { uid } from "./types";
import { seedColors, seedOrders, seedProducts, seedSettings, seedTemplates, seedVouchers } from "./seed";
import { getSupabase, supabaseConfigured } from "./supabase";
import { tierDiscountOf } from "./pricing";
import * as db from "./db";
import { normalizePhotoUrl, normalizeProductPhotos } from "./photo-url";
import { isDummyProduct, mergeDummyProducts } from "./dummy-products";

export interface StoreState {
  products: Product[]; colors: ColorPreset[]; templates: DesignTemplate[];
  settings: Settings; vouchers: Voucher[]; cart: CartItem[]; orders: Order[];
  stock: Record<string, number>; // key: productId|colorName|size
  invoiceSeq: number; orderSeq: number;
}

const initial: StoreState = {
  products: mergeDummyProducts(seedProducts), colors: seedColors, templates: seedTemplates,
  settings: seedSettings, vouchers: seedVouchers, cart: [], orders: seedOrders,
  stock: {}, invoiceSeq: 3, orderSeq: 123,
};

/** Data yang tetap disimpan di perangkat ini:
 *  - keranjang tamu (belum masuk akun)
 *  - salinan pesanan yang dibuat dari perangkat ini, supaya tamu tetap bisa
 *    melihat pesanannya tanpa akun (tabel orders tidak bisa dibaca publik). */
const CART_KEY = "kaoscustom-cart-v2";
const ORDERS_KEY = "kaoscustom-orders-v2";
/** Template desain belum dipindah ke Supabase, jadi disimpan di perangkat ini. */
const TEMPLATES_KEY = "kaoscustom-templates-v3";
const PRODUCTS_KEY = "kaoscustom-products-v1";
/** Cadangan produk lengkap di perangkat ini, dipakai hanya bila migrasi
 *  katalog Supabase belum di-Run sehingga foto/variasi tidak bisa disimpan
 *  ke server. Bertahan sesudah refresh; bukan pengganti migrasi. */
const PRODUCTS_BACKUP_KEY = "kaoscustom-products-backup-v1";
/** Dummy yang dihapus/diarsipkan admin di perangkat ini tidak dimunculkan lagi. */
const DUMMY_HIDDEN_KEY = "kaoscustom-dummy-hidden-v1";
const loadHiddenDummy = () => readArray<string>(DUMMY_HIDDEN_KEY);
function hideDummy(id: string) {
  writeArray(DUMMY_HIDDEN_KEY, [...new Set([...loadHiddenDummy(), id])]);
}
function loadProductBackup(): Product[] {
  return readArray<Product>(PRODUCTS_BACKUP_KEY).map((p) => normalizeProductPhotos(p));
}
function saveProductBackup(product: Product) {
  const rest = loadProductBackup().filter((p) => p.id !== product.id);
  writeArray(PRODUCTS_BACKUP_KEY, [...rest, normalizeProductPhotos(product)]);
}
/** Gabung cadangan lokal di atas data server (per id) agar foto/variasi
 *  yang belum bisa ke Supabase tidak hilang saat refresh. */
function mergeProductBackup(server: Product[]): Product[] {
  const backup = loadProductBackup();
  if (!backup.length) return server;
  const byId = new Map(backup.map((p) => [p.id, p]));
  const merged = server.map((p) => byId.get(p.id) ?? p);
  const serverIds = new Set(server.map((p) => p.id));
  return [...merged, ...backup.filter((p) => !serverIds.has(p.id))];
}
/** Produk demo tersimpan di perangkat; data lama dilengkapi field katalog baru
 *  dan contoh produk jadi ditambahkan bila belum ada. */
function loadLocalProducts(): Product[] {
  const saved = readArray<Product>(PRODUCTS_KEY);
  const base = saved.length ? saved : seedProducts;
  const merged: Product[] = base.map((p) => normalizeProductPhotos({
    ...p, kind: p.kind ?? "custom" as const,
    status: p.status ?? (p.active ? "aktif" as const : "arsip" as const),
    photos: p.photos ?? [], specs: p.specs ?? {},
    variantAxes: p.variantAxes ?? [], variants: p.variants ?? [],
  }));
  for (const seed of seedProducts) {
    if (!merged.some((p) => p.id === seed.id)) merged.push(seed);
  }
  return mergeDummyProducts(merged, loadHiddenDummy());
}
const TEMPLATES_KEY_V2 = "kaoscustom-templates-v2";
/** Migrasi template lama (emoji) ke galeri artwork: template bawaan lama
 *  diganti galeri baru, template custom buatan admin tetap dipertahankan. */
function loadTemplates(): DesignTemplate[] {
  const current = readArray<DesignTemplate>(TEMPLATES_KEY);
  if (current.length) return current;
  const legacy = readArray<DesignTemplate>(TEMPLATES_KEY_V2);
  if (!legacy.length) return seedTemplates;
  const seedIds = new Set(seedTemplates.map((t) => t.id));
  const legacySeedIds = new Set(["t-kelas", "t-gunung", "t-kopi", "t-event", "t-kantor", "t-musik"]);
  const custom = legacy.filter((t) => !seedIds.has(t.id) && !legacySeedIds.has(t.id));
  return [...seedTemplates, ...custom];
}

function readArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeArray(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* penyimpanan penuh atau diblokir: abaikan */
  }
}

export interface CreateOrderInput {
  buyerName: string; wa: string; address: string;
  source: "online" | "admin_toko"; items: CartItem[];
  /** Potongan voucher untuk tampilan/total lokal. Diskon tier dihitung dari
   *  item bila tidak diisi, lalu dikirim ke server sebagai p_diskon. */
  discount?: number; tierDiscount?: number; shipping?: number; voucher?: string | null;
  paymentStatus?: Order["paymentStatus"]; note?: string | null;
}

interface StoreCtx {
  state: StoreState;
  /** true bila aplikasi jalan tanpa Supabase (data seed lokal). */
  demoMode: boolean;
  /** true bila data toko berhasil dimuat dari Supabase. */
  dataReady: boolean;
  /** Pesan kegagalan baca/tulis Supabase terakhir, untuk ditampilkan di panel admin. */
  syncError: string;
  /** true bila migrasi katalog Supabase belum di-Run: foto/variasi produk
   *  hanya tersimpan sebagai cadangan di perangkat ini. */
  catalogMigrationMissing: boolean;
  session: Session | null;
  isAdmin: boolean;
  userEmail: string;
  set: (patch: Partial<StoreState>) => void;
  addToCart: (item: CartItem) => void;
  removeCart: (id: string) => void;
  clearCart: () => void;
  createOrder: (input: CreateOrderInput) => Promise<Order>;
  updateOrder: (id: string, patch: Partial<Order>) => Promise<boolean>;
  saveSettings: (next: Settings) => Promise<boolean>;
  saveVoucher: (input: { code: string; percent: number }) => Promise<boolean>;
  setVoucherActive: (id: string, active: boolean) => Promise<void>;
  deleteVoucher: (id: string) => Promise<void>;
  lookupVoucher: (code: string) => Promise<db.VoucherLookupResult | null>;
  addColor: (input: { name: string; hex: string }) => Promise<boolean>;
  removeColor: (id: string) => Promise<void>;
  setStock: (productId: string, colorName: string, size: Size, qty: number) => Promise<void>;
  saveProduct: (product: Product) => Promise<boolean>;
  toggleProduct: (product: Product) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  toast: (msg: string) => void; toastMsg: string;
}

const Ctx = createContext<StoreCtx | null>(null);

const mergeOrders = (server: Order[], local: Order[], localWins = false): Order[] => {
  const localById = new Map(local.map((o) => [o.id, o]));
  const merged = server.map((o) => (localWins ? localById.get(o.id) ?? o : o));
  const serverIds = new Set(server.map((o) => o.id));
  return [...merged, ...local.filter((o) => !serverIds.has(o.id))];
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(initial);
  const [toastMsg, setToastMsg] = useState("");
  const [dataReady, setDataReady] = useState(false);
  const [syncError, setSyncError] = useState("");
  const [catalogMigrationMissing, setCatalogMigrationMissing] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const localOrders = useRef<Order[]>([]);
  /** User yang keranjang servernya sudah digabung di sesi ini. Mencegah efek
   *  keranjang menimpa keranjang server sebelum penggabungan selesai dibaca. */
  const cartSyncedFor = useRef<string | null>(null);
  const demoMode = !supabaseConfigured;

  const set = useCallback((patch: Partial<StoreState>) => setState((s) => ({ ...s, ...patch })), []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(""), 3200);
  }, []);

  /** Pesanan yang tampil = isi Supabase (semua, bila admin) + salinan lokal
   *  pesanan yang dibuat dari perangkat ini (supaya tamu tetap bisa melacak). */
  const loadUserData = useCallback(async (userId: string | null) => {
    let serverOrders: Order[] = [];
    try {
      serverOrders = await db.loadOrders();
    } catch (e) {
      setSyncError(db.errorText(e));
    }

    let cart = readArray<CartItem>(CART_KEY);
    if (userId) {
      try {
        const remote = await db.loadCart(userId);
        if (remote.length) {
          const remoteIds = new Set(remote.map((i) => i.id));
          cart = [...remote, ...cart.filter((i) => !remoteIds.has(i.id))];
        }
        if (cart.length > remote.length) await db.saveCart(userId, cart);
      } catch {
        /* keranjang di perangkat ini tetap dipakai */
      }
    }

    cartSyncedFor.current = userId;
    setState((s) => ({ ...s, cart, orders: mergeOrders(serverOrders, localOrders.current) }));
  }, []);

  /** Baca ulang katalog, pengaturan, voucher, warna, dan stok dari Supabase. */
  const loadStoreData = useCallback(async () => {
    try {
      const snapshot = await db.loadStore();
      setCatalogMigrationMissing(snapshot.catalogMigrationMissing);
      setState((s) => ({
        ...s,
        products: mergeDummyProducts(snapshot.catalogMigrationMissing ? mergeProductBackup(snapshot.products) : snapshot.products, loadHiddenDummy()),
        colors: snapshot.colors,
        vouchers: snapshot.vouchers,
        settings: snapshot.settings ?? s.settings,
        stock: snapshot.stock,
      }));
    } catch (e) {
      setSyncError(db.errorText(e));
    } finally {
      setDataReady(true);
    }
  }, []);

  const boot = useCallback(async () => {
    localOrders.current = readArray<Order>(ORDERS_KEY);
    const savedTemplates = loadTemplates();
    const savedCart = readArray<CartItem>(CART_KEY);

    if (!supabaseConfigured) {
      setState((s) => ({
        ...s,
        products: loadLocalProducts(),
        templates: savedTemplates,
        cart: savedCart,
        orders: mergeOrders(seedOrders, localOrders.current, true),
      }));
      setDataReady(true);
      return;
    }

    const sb = getSupabase();
    if (!sb) {
      setDataReady(true);
      return;
    }

    setState((s) => ({
      ...s,
      templates: savedTemplates,
      cart: savedCart,
    }));

    // Sesi dibaca lebih dulu supaya permintaan data memakai token yang benar.
    const { data } = await sb.auth.getSession();
    setSession(data.session);
    setIsAdmin(await db.isAdminUser(data.session?.user.id ?? null));
    await loadStoreData();
    await loadUserData(data.session?.user.id ?? null);
  }, [loadStoreData, loadUserData]);

  useEffect(() => {
    void boot();
  }, [boot]);

  // Ikuti perubahan sesi login (masuk, keluar, token diperbarui).
  useEffect(() => {
    if (!supabaseConfigured) return;
    const sb = getSupabase();
    if (!sb) return;
    const { data } = sb.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "TOKEN_REFRESHED") return;
      // Ditunda agar tidak memanggil Supabase di dalam callback auth.
      window.setTimeout(() => {
        void (async () => {
          const { data: current } = await sb.auth.getSession();
          setSession(current.session);
          setIsAdmin(await db.isAdminUser(current.session?.user.id ?? null));
          await loadStoreData();
          await loadUserData(current.session?.user.id ?? null);
        })();
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [loadStoreData, loadUserData]);

  // Keranjang: cermin lokal selalu, dan tersimpan di Supabase bila sudah masuk akun.
  useEffect(() => {
    if (!dataReady) return;
    writeArray(CART_KEY, state.cart);
    if (!session || cartSyncedFor.current !== session.user.id) return;
    const timer = window.setTimeout(() => {
      void db.saveCart(session.user.id, state.cart).catch((e) => setSyncError(db.errorText(e)));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [state.cart, dataReady, session]);

  // Produk demo lokal: simpan tiap perubahan agar edit admin tidak hilang.
  useEffect(() => {
    if (dataReady && demoMode) writeArray(PRODUCTS_KEY, state.products);
  }, [state.products, dataReady, demoMode]);

  // Template desain masih lokal (belum ada tabelnya di aplikasi ini).
  useEffect(() => {
    if (dataReady) writeArray(TEMPLATES_KEY, state.templates);
  }, [state.templates, dataReady]);

  const addToCart = useCallback((item: CartItem) => {
    const normalized = item.photo ? { ...item, photo: normalizePhotoUrl(item.photo) } : item;
    setState((s) => ({ ...s, cart: [...s.cart, normalized] }));
  }, []);
  const removeCart = useCallback((id: string) => {
    setState((s) => ({ ...s, cart: s.cart.filter((i) => i.id !== id) }));
  }, []);
  const clearCart = useCallback(() => setState((s) => ({ ...s, cart: [] })), []);

  const rememberLocalOrder = useCallback((order: Order) => {
    localOrders.current = [order, ...localOrders.current.filter((o) => o.id !== order.id)];
    writeArray(ORDERS_KEY, localOrders.current);
  }, []);

  const createOrder = useCallback(async (input: CreateOrderInput): Promise<Order> => {
    const subtotal = input.items.reduce((a, i) => a + i.total, 0);
    const discount = input.discount ?? 0;
    const shipping = input.shipping ?? state.settings.shipping;
    const now = new Date();

    if (supabaseConfigured) {
      const result = await db.placeOrder({
        buyerName: input.buyerName, wa: input.wa, address: input.address,
        source: input.source, items: input.items, subtotal, shipping,
        discount: input.tierDiscount ?? tierDiscountOf(input.items, state.settings),
        voucher: input.voucher ?? null, note: input.note ?? null,
        paid: input.paymentStatus === "Lunas",
      });
      const order: Order = {
        id: result.orderId,
        number: result.number,
        invoiceNumber: result.invoiceNumber,
        source: input.source,
        buyerName: input.buyerName,
        wa: input.wa,
        address: input.address,
        items: input.items,
        subtotal,
        discount: result.discount || discount,
        shipping,
        total: result.total,
        status: result.paymentStatus === "Lunas" ? "Dibayar" : "Menunggu Pembayaran",
        paymentStatus: result.paymentStatus,
        createdAt: now.toISOString(),
        note: input.note ?? undefined,
      };
      rememberLocalOrder(order);
      setState((s) => ({ ...s, orders: [order, ...s.orders] }));
      return order;
    }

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
      note: input.note ?? undefined,
    };
    rememberLocalOrder(order);
    setState((s) => ({
      ...s, orders: [order, ...s.orders],
      invoiceSeq: s.invoiceSeq + 1, orderSeq: s.orderSeq + 1,
    }));
    return order;
  }, [rememberLocalOrder, state.settings, state.invoiceSeq, state.orderSeq]);

  const updateOrder = useCallback(async (id: string, patch: Partial<Order>): Promise<boolean> => {
    const apply = (o: Order) => (o.id === id ? { ...o, ...patch } : o);
    if (!supabaseConfigured) {
      setState((s) => ({ ...s, orders: s.orders.map(apply) }));
      const current = state.orders.find((o) => o.id === id);
      if (current) {
        localOrders.current = [apply(current), ...localOrders.current.filter((o) => o.id !== id)];
        writeArray(ORDERS_KEY, localOrders.current);
      }
      return true;
    }
    try {
      if (patch.status) await db.updateOrderStatus(id, patch.status);
      if (patch.paymentStatus) await db.updatePaymentStatus(id, patch.paymentStatus);
      setState((s) => ({ ...s, orders: s.orders.map(apply) }));
      return true;
    } catch (e) {
      toast(`Gagal mengubah pesanan: ${db.errorText(e)}`);
      return false;
    }
  }, [state.orders, toast]);

  const saveSettings = useCallback(async (next: Settings): Promise<boolean> => {
    const previous = state.settings;
    setState((s) => ({ ...s, settings: next }));
    if (!supabaseConfigured) {
      toast("Tersimpan di perangkat ini. Mode demo tanpa Supabase.");
      return true;
    }
    try {
      await db.saveSettings(next);
      toast("Pengaturan tersimpan di Supabase.");
      return true;
    } catch (e) {
      setState((s) => ({ ...s, settings: previous }));
      toast(`Gagal menyimpan pengaturan: ${db.errorText(e)}`);
      return false;
    }
  }, [state.settings, toast]);

  const saveVoucher = useCallback(async (input: { code: string; percent: number }): Promise<boolean> => {
    if (!supabaseConfigured) {
      const voucher: Voucher = { id: uid(), code: input.code.trim().toUpperCase(), percent: input.percent, active: true };
      setState((s) => ({ ...s, vouchers: [voucher, ...s.vouchers] }));
      toast("Voucher tersimpan di perangkat ini. Mode demo tanpa Supabase.");
      return true;
    }
    try {
      const saved = await db.saveVoucher(input);
      setState((s) => ({ ...s, vouchers: [saved, ...s.vouchers.filter((v) => v.id !== saved.id)] }));
      toast("Voucher tersimpan di Supabase.");
      return true;
    } catch (e) {
      toast(`Gagal menyimpan voucher: ${db.errorText(e)}`);
      return false;
    }
  }, [toast]);

  const setVoucherActive = useCallback(async (id: string, active: boolean) => {
    if (supabaseConfigured) {
      try {
        await db.setVoucherActive(id, active);
      } catch (e) {
        toast(`Gagal mengubah voucher: ${db.errorText(e)}`);
        return;
      }
    }
    setState((s) => ({ ...s, vouchers: s.vouchers.map((v) => (v.id === id ? { ...v, active } : v)) }));
  }, [toast]);

  const deleteVoucher = useCallback(async (id: string) => {
    if (supabaseConfigured) {
      try {
        await db.deleteVoucher(id);
      } catch (e) {
        toast(`Gagal menghapus voucher: ${db.errorText(e)}`);
        return;
      }
    }
    setState((s) => ({ ...s, vouchers: s.vouchers.filter((v) => v.id !== id) }));
    toast("Voucher dihapus.");
  }, [toast]);

  const lookupVoucher = useCallback(async (code: string): Promise<db.VoucherLookupResult | null> => {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return null;
    if (supabaseConfigured) {
      try {
        return await db.lookupVoucher(normalized);
      } catch (e) {
        setSyncError(db.errorText(e));
        return null;
      }
    }
    const local = state.vouchers.find((v) => v.active && v.code.toUpperCase() === normalized);
    return local
      ? { code: local.code, percent: local.percent, nominal: local.nominal ?? 0, minSpend: 0 }
      : null;
  }, [state.vouchers]);

  const addColor = useCallback(async (input: { name: string; hex: string }): Promise<boolean> => {
    if (!supabaseConfigured) {
      const color: ColorPreset = { id: uid(), name: input.name, hex: input.hex, active: true };
      setState((s) => ({ ...s, colors: [...s.colors, color] }));
      toast("Warna tersimpan di perangkat ini. Mode demo tanpa Supabase.");
      return true;
    }
    try {
      const saved = await db.saveColor(input, state.colors.length + 1);
      setState((s) => ({
        ...s,
        colors: [...s.colors.filter((c) => c.name !== saved.name), saved],
      }));
      toast("Warna preset tersimpan di Supabase.");
      return true;
    } catch (e) {
      toast(`Gagal menyimpan warna: ${db.errorText(e)}`);
      return false;
    }
  }, [state.colors.length, toast]);

  const removeColor = useCallback(async (id: string) => {
    if (supabaseConfigured) {
      try {
        await db.setColorActive(id, false);
      } catch (e) {
        toast(`Gagal menonaktifkan warna: ${db.errorText(e)}`);
        return;
      }
    }
    setState((s) => ({ ...s, colors: s.colors.filter((c) => c.id !== id) }));
    toast("Warna dinonaktifkan. Riwayat stok dan pesanan tetap utuh.");
  }, [toast]);

  const setStock = useCallback(async (productId: string, colorName: string, size: Size, qty: number) => {
    const key = `${productId}|${colorName}|${size}`;
    const previous = state.stock[key] ?? 0;
    setState((s) => ({ ...s, stock: { ...s.stock, [key]: qty } }));
    if (!supabaseConfigured) return;
    try {
      await db.saveStock(productId, colorName, size, qty);
    } catch (e) {
      setState((s) => ({ ...s, stock: { ...s.stock, [key]: previous } }));
      toast(`Stok gagal disimpan: ${db.errorText(e)}`);
    }
  }, [state.stock, toast]);

  const saveProduct = useCallback(async (raw: Product): Promise<boolean> => {
    const status = raw.status ?? (raw.active ? "aktif" : "arsip");
    const product: Product = normalizeProductPhotos({ ...raw, status, active: status === "aktif" });
    if (!supabaseConfigured) {
      setState((s) => ({
        ...s,
        products: s.products.some((p) => p.id === product.id)
          ? s.products.map((p) => (p.id === product.id ? product : p))
          : [...s.products, product],
      }));
      toast("Produk tersimpan di perangkat ini. Mode demo tanpa Supabase.");
      return true;
    }
    try {
      const { product: saved, catalogColumnsMissing } = await db.saveProduct(product);
      setCatalogMigrationMissing(catalogColumnsMissing);
      if (catalogColumnsMissing) saveProductBackup(saved);
      setState((s) => ({
        ...s,
        products: s.products.some((p) => p.id === product.id)
          ? s.products.map((p) => (p.id === product.id ? saved : p))
          : [...s.products, saved],
      }));
      toast(catalogColumnsMissing
        ? "Migrasi katalog belum di-Run: foto & variasi baru tersimpan cadangan di perangkat ini, belum permanen di Supabase."
        : "Produk tersimpan di Supabase.");
      return true;
    } catch (e) {
      toast(`Gagal menyimpan produk: ${db.errorText(e)}`);
      return false;
    }
  }, [toast]);

  const toggleProduct = useCallback(async (product: Product) => {
    const next = !product.active;
    if (isDummyProduct(product) && !next) hideDummy(product.id);
    setState((s) => ({ ...s, products: s.products.map((p) => (p.id === product.id ? { ...p, active: next, status: next ? "aktif" as const : "arsip" as const } : p)) }));
    if (!supabaseConfigured) return;
    try {
      await db.setProductActive(product.id, next);
    } catch (e) {
      setState((s) => ({ ...s, products: s.products.map((p) => (p.id === product.id ? { ...p, active: !next, status: !next ? "aktif" as const : "arsip" as const } : p)) }));
      toast(`Gagal mengubah produk: ${db.errorText(e)}`);
    }
  }, [toast]);

  const deleteProduct = useCallback(async (id: string) => {
    if (id.startsWith("dummy-")) {
      hideDummy(id);
      if (supabaseConfigured) { try { await db.deleteProduct(id); } catch { /* dummy seed kode: cukup disembunyikan */ } }
      setState((s) => ({ ...s, products: s.products.filter((p) => p.id !== id) }));
      toast("Produk dummy dihapus dari perangkat ini.");
      return;
    }
    if (supabaseConfigured) {
      try {
        await db.deleteProduct(id);
      } catch (e) {
        toast(`Gagal menghapus produk: ${db.errorText(e)}`);
        return;
      }
    }
    setState((s) => ({ ...s, products: s.products.filter((p) => p.id !== id) }));
    toast("Produk dihapus.");
  }, [toast]);

  const refresh = useCallback(async () => {
    setSyncError("");
    await boot();
  }, [boot]);

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) {
      toast("Mode demo tanpa akun.");
      return;
    }
    await sb.auth.signOut();
    setSession(null);
    setIsAdmin(false);
    await loadUserData(null);
    toast("Sudah keluar.");
  }, [loadUserData, toast]);

  const value = useMemo<StoreCtx>(() => ({
    state, demoMode, dataReady, syncError, catalogMigrationMissing,
    session, isAdmin, userEmail: session?.user.email ?? "",
    set, addToCart, removeCart, clearCart, createOrder, updateOrder,
    saveSettings, saveVoucher, setVoucherActive, deleteVoucher, lookupVoucher,
    addColor, removeColor, setStock, saveProduct, toggleProduct, deleteProduct,
    refresh, signOut, toast, toastMsg,
  }), [
    state, demoMode, dataReady, syncError, catalogMigrationMissing, session, isAdmin,
    set, addToCart, removeCart, clearCart, createOrder, updateOrder,
    saveSettings, saveVoucher, setVoucherActive, deleteVoucher, lookupVoucher,
    addColor, removeColor, setStock, saveProduct, toggleProduct, deleteProduct,
    refresh, signOut, toast, toastMsg,
  ]);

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
