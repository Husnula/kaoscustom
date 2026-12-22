import { getSupabase } from "./supabase";
import type { CartItem, ColorPreset, GarmentType, Order, OrderStatus, Product, Settings, Size, Voucher } from "./types";
import { uid } from "./types";
import { normalizeProductPhotos } from "./photo-url";

/**
 * Semua akses Supabase untuk data toko: pengaturan, voucher, warna, stok,
 * keranjang, dan pesanan. Aplikasi berjalan sebagai static export, jadi
 * pemanggilan terjadi langsung dari browser dan dilindungi Row Level Security.
 *
 * Fungsi baca melempar Error berisi pesan siap tampil; pemanggil di store
 * menangkapnya lalu menampilkan toast.
 */

export const errorText = (e: unknown): string => {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return "Kesalahan tidak dikenal.";
};

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : v == null ? fallback : String(v);
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function client() {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase belum dikonfigurasi.");
  return sb;
}

function fail(error: { message?: string } | null, fallback: string): never {
  throw new Error(error?.message ?? fallback);
}

// ---------------------------------------------------------------------------
// Pengaturan toko
// ---------------------------------------------------------------------------

/** Tier diskon di luar dua tier yang bisa diedit di panel disimpan apa adanya. */
let cachedExtraTiers: { min_qty: number; percent: number }[] = [];

function settingsFromRow(row: Record<string, unknown>): Settings {
  const pricing = (row.pricing ?? {}) as Record<string, unknown>;
  const tiers = Array.isArray(row.discount_tiers)
    ? (row.discount_tiers as { min_qty?: unknown; percent?: unknown }[]).map((t) => ({
        min_qty: num(t.min_qty),
        percent: num(t.percent),
      }))
    : [];
  cachedExtraTiers = tiers.slice(2);
  return {
    storeName: str(row.nama_toko, "KaosCustom.id"),
    address: str(row.alamat),
    wa: str(row.no_wa),
    productionDays: str(row.estimasi_produksi),
    printFront: num(pricing.print_front),
    printBack: num(pricing.print_back),
    xxlFee: num(pricing.xxl_surcharge),
    shipping: num(pricing.shipping_flat),
    tier1Qty: tiers[0]?.min_qty ?? 12,
    tier1Percent: tiers[0]?.percent ?? 10,
    tier2Qty: tiers[1]?.min_qty ?? 24,
    tier2Percent: tiers[1]?.percent ?? 15,
    waTemplate: str(row.teks_wa_faktur),
    returnPolicy: str(row.aturan_retur),
  };
}

export async function loadSettings(): Promise<Settings | null> {
  const sb = client();
  const { data, error } = await sb.from("store_settings").select("*").eq("id", 1).maybeSingle();
  if (error) fail(error, "Gagal membaca pengaturan toko.");
  return data ? settingsFromRow(data as Record<string, unknown>) : null;
}

export async function saveSettings(s: Settings): Promise<void> {
  const sb = client();
  const { data, error } = await sb.from("store_settings").select("pricing, discount_tiers").eq("id", 1).maybeSingle();
  if (error) fail(error, "Gagal membaca pengaturan lama.");
  const current = (data ?? {}) as Record<string, unknown>;
  const pricing = { ...((current.pricing ?? {}) as Record<string, unknown>) };
  pricing.print_front = s.printFront;
  pricing.print_back = s.printBack;
  pricing.xxl_surcharge = s.xxlFee;
  pricing.shipping_mode = "flat";
  pricing.shipping_flat = s.shipping;

  const extra = Array.isArray(current.discount_tiers)
    ? (current.discount_tiers as { min_qty: number; percent: number }[]).slice(2)
    : cachedExtraTiers;

  const { error: upError } = await sb.from("store_settings").upsert({
    id: 1,
    nama_toko: s.storeName,
    alamat: s.address,
    no_wa: s.wa,
    estimasi_produksi: s.productionDays,
    aturan_retur: s.returnPolicy,
    teks_wa_faktur: s.waTemplate,
    pricing,
    discount_tiers: [
      { min_qty: s.tier1Qty, percent: s.tier1Percent },
      { min_qty: s.tier2Qty, percent: s.tier2Percent },
      ...extra,
    ],
  });
  if (upError) fail(upError, "Gagal menyimpan pengaturan toko.");
}

// ---------------------------------------------------------------------------
// Voucher
// ---------------------------------------------------------------------------

function voucherFromRow(row: Record<string, unknown>): Voucher {
  const jenis = str(row.jenis, "persen");
  return {
    id: str(row.id),
    code: str(row.kode),
    percent: jenis === "persen" ? num(row.nilai) : 0,
    nominal: jenis === "nominal" ? num(row.nilai) : undefined,
    active: row.aktif !== false,
  };
}

export async function loadVouchers(): Promise<Voucher[]> {
  const sb = client();
  const { data, error } = await sb.from("vouchers").select("*").order("created_at", { ascending: false });
  if (error) fail(error, "Gagal membaca voucher.");
  return ((data ?? []) as Record<string, unknown>[]).map(voucherFromRow);
}

export async function saveVoucher(v: { code: string; percent: number }): Promise<Voucher> {
  const sb = client();
  const { data, error } = await sb
    .from("vouchers")
    .upsert(
      { kode: v.code.trim().toUpperCase(), jenis: "persen", nilai: v.percent, aktif: true },
      { onConflict: "kode" },
    )
    .select()
    .single();
  if (error) fail(error, "Gagal menyimpan voucher.");
  return voucherFromRow(data as Record<string, unknown>);
}

export async function setVoucherActive(id: string, active: boolean): Promise<void> {
  const sb = client();
  const { error } = await sb.from("vouchers").update({ aktif: active }).eq("id", id);
  if (error) fail(error, "Gagal mengubah status voucher.");
}

export async function deleteVoucher(id: string): Promise<void> {
  const sb = client();
  const { error } = await sb.from("vouchers").delete().eq("id", id);
  if (error) fail(error, "Gagal menghapus voucher.");
}

export interface VoucherLookupResult {
  code: string; percent: number; nominal: number; minSpend: number;
}

/** Validasi kode voucher di server. null = kode tidak aktif/kedaluwarsa. */
export async function lookupVoucher(code: string): Promise<VoucherLookupResult | null> {
  const sb = client();
  const { data, error } = await sb.rpc("voucher_lookup", { p_kode: code.trim().toUpperCase() });
  if (error) fail(error, "Gagal mengecek voucher.");
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const jenis = str(row.jenis, "persen");
  return {
    code: str(row.kode),
    percent: jenis === "persen" ? num(row.nilai) : 0,
    nominal: jenis === "nominal" ? num(row.nilai) : 0,
    minSpend: num(row.min_belanja),
  };
}

// ---------------------------------------------------------------------------
// Katalog: produk & warna
// ---------------------------------------------------------------------------

export function productFromRow(row: Record<string, unknown>): Product {
  const aktif = row.aktif !== false;
  const status = str(row.status) as Product["status"];
  return normalizeProductPhotos({
    id: str(row.id),
    name: str(row.nama),
    garment: str(row.garment_type, "kaos_pendek") as GarmentType,
    material: str(row.bahan),
    description: str(row.deskripsi),
    basePrice: num(row.harga_dasar),
    active: aktif,
    kind: str(row.jenis) === "jadi" ? "jadi" : "custom",
    category: str(row.kategori) || undefined,
    brand: str(row.merek) || undefined,
    photos: Array.isArray(row.foto) ? (row.foto as unknown[]).map((x) => str(x)).filter(Boolean) : [],
    specs: row.spesifikasi && typeof row.spesifikasi === "object" ? (row.spesifikasi as Record<string, string>) : {},
    weightGram: row.berat_gram == null ? undefined : num(row.berat_gram),
    preorderDays: row.preorder_hari == null ? undefined : num(row.preorder_hari),
    shipFrom: str(row.dikirim_dari) || undefined,
    status: ["draft", "aktif", "arsip"].includes(status ?? "") ? status : aktif ? "aktif" : "arsip",
    compareAtPrice: row.harga_coret == null ? undefined : num(row.harga_coret),
    variantAxes: Array.isArray(row.sumbu_variasi) ? (row.sumbu_variasi as Product["variantAxes"]) : [],
    variants: Array.isArray(row.variasi) ? (row.variasi as Product["variants"]) : [],
  });
}

/** true bila kolom katalog baru (foto/variasi/…) belum ada: migrasi
 *  202612220003_katalog_shopee.sql belum di-Run user di Supabase. */
let catalogColumnsMissing = false;
export const isCatalogMigrationMissing = () => catalogColumnsMissing;

export async function loadProducts(): Promise<Product[]> {
  const sb = client();
  const { data, error } = await sb.from("products").select("*").order("urutan").order("nama");
  if (error) fail(error, "Gagal membaca katalog produk.");
  const rawRows = (data ?? []) as Record<string, unknown>[];
  catalogColumnsMissing = rawRows.length > 0 && !("foto" in rawRows[0]);
  const rows = ((data ?? []) as Record<string, unknown>[]).map(productFromRow);
  // Sebelum migrasi katalog dijalankan, produk jadi contoh tetap tampil dari seed lokal.
  const { seedReadyProduct } = await import("./seed");
  if (!rows.some((p) => p.id === seedReadyProduct.id || p.name === seedReadyProduct.name)) {
    rows.push(seedReadyProduct);
  }
  return rows;
}

export interface SaveProductResult {
  product: Product;
  /** true bila hanya kolom lama yang tersimpan karena migrasi katalog
   *  belum di-Run; foto/variasi TIDAK ikut ke Supabase. Pemanggil wajib
   *  memperingatkan admin dan menyimpan cadangan lokal, jangan diam. */
  catalogColumnsMissing: boolean;
}

export async function saveProduct(raw: Product): Promise<SaveProductResult> {
  const p = normalizeProductPhotos(raw);
  const sb = client();
  const status = p.status ?? (p.active ? "aktif" : "arsip");
  const legacy = {
    nama: p.name, garment_type: p.garment, bahan: p.material,
    deskripsi: p.description, harga_dasar: p.basePrice, aktif: status === "aktif",
  };
  const full = {
    ...legacy,
    jenis: p.kind ?? "custom", kategori: p.category ?? null, merek: p.brand ?? null,
    foto: p.photos ?? [], spesifikasi: p.specs ?? {},
    berat_gram: p.weightGram ?? null, preorder_hari: p.preorderDays ?? 0,
    dikirim_dari: p.shipFrom ?? null, status,
    harga_coret: p.compareAtPrice ?? null,
    sumbu_variasi: p.variantAxes ?? [], variasi: p.variants ?? [],
  };
  const run = (row: Record<string, unknown>) =>
    isUuid(p.id)
      ? sb.from("products").upsert({ id: p.id, ...row }).select().single()
      : sb.from("products").insert(row).select().single();
  let { data, error } = await run(full);
  if (error && /column|schema cache/i.test(error.message ?? "")) {
    // Migrasi katalog belum dijalankan user: kolom lama tersimpan, tetapi
    // foto/variasi tidak. Laporkan apa adanya lewat catalogColumnsMissing.
    ({ data, error } = await run(legacy));
    if (!error) {
      catalogColumnsMissing = true;
      return { product: { ...p, id: str((data as Record<string, unknown>).id) }, catalogColumnsMissing: true };
    }
  }
  if (error) fail(error, "Gagal menyimpan produk. Jalankan migrasi katalog Shopee bila kolom baru belum ada.");
  catalogColumnsMissing = false;
  return { product: productFromRow(data as Record<string, unknown>), catalogColumnsMissing: false };
}

export async function setProductActive(id: string, active: boolean): Promise<void> {
  const sb = client();
  let { error } = await sb.from("products").update({ aktif: active, status: active ? "aktif" : "arsip" }).eq("id", id);
  if (error && /column|schema cache/i.test(error.message ?? "")) {
    ({ error } = await sb.from("products").update({ aktif: active }).eq("id", id));
  }
  if (error) fail(error, "Gagal mengubah status produk.");
}

export async function deleteProduct(id: string): Promise<void> {
  const sb = client();
  const { error } = await sb.from("products").delete().eq("id", id);
  if (error) fail(error, "Gagal menghapus produk.");
}

/** Unggah foto produk ke bucket product-photos, kembalikan URL publik. */
export async function uploadProductPhoto(file: File): Promise<string> {
  const sb = client();
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from("product-photos").upload(path, file, { contentType: file.type || undefined });
  if (error) fail(error, "Unggah foto gagal. Pastikan bucket product-photos sudah dibuat.");
  return sb.storage.from("product-photos").getPublicUrl(path).data.publicUrl;
}

export async function loadColors(): Promise<ColorPreset[]> {
  const sb = client();
  const { data, error } = await sb.from("product_colors").select("*").order("urutan");
  if (error) fail(error, "Gagal membaca warna.");
  return ((data ?? []) as Record<string, unknown>[])
    .map((r) => ({
      id: str(r.id),
      name: str(r.nama),
      hex: str(r.hex, "#173f7a"),
      active: r.aktif !== false,
    }))
    .filter((c) => c.active);
}

export async function saveColor(c: { name: string; hex: string }, nextOrder: number): Promise<ColorPreset> {
  const sb = client();
  const { data, error } = await sb
    .from("product_colors")
    .upsert({ nama: c.name.trim(), hex: c.hex, urutan: nextOrder, aktif: true }, { onConflict: "nama" })
    .select()
    .single();
  if (error) fail(error, "Gagal menyimpan warna.");
  const row = data as Record<string, unknown>;
  return { id: str(row.id), name: str(row.nama), hex: str(row.hex), active: true };
}

/** Warna dinonaktifkan, bukan dihapus, agar stok historisnya tidak ikut hilang. */
export async function setColorActive(id: string, active: boolean): Promise<void> {
  const sb = client();
  const { error } = await sb.from("product_colors").update({ aktif: active }).eq("id", id);
  if (error) fail(error, "Gagal mengubah warna.");
}

// ---------------------------------------------------------------------------
// Stok
// ---------------------------------------------------------------------------

export type StockMap = Record<string, number>;

export async function loadStock(): Promise<StockMap> {
  const sb = client();
  const { data, error } = await sb
    .from("inventory")
    .select("product_id, ukuran, stok, product_colors(nama)");
  if (error) fail(error, "Gagal membaca stok.");
  const stock: StockMap = {};
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const color = row.product_colors as Record<string, unknown> | null;
    const colorName = str(color?.nama);
    if (!colorName) continue;
    stock[`${str(row.product_id)}|${colorName}|${str(row.ukuran)}`] = num(row.stok);
  }
  return stock;
}

export async function saveStock(productId: string, colorName: string, size: Size, qty: number): Promise<void> {
  const sb = client();
  if (!isUuid(productId)) throw new Error("Produk ini belum tersimpan di Supabase.");
  const { data: color, error: colorError } = await sb
    .from("product_colors")
    .select("id")
    .eq("nama", colorName)
    .maybeSingle();
  if (colorError) fail(colorError, "Gagal membaca warna.");
  if (!color) throw new Error(`Warna ${colorName} belum ada di Supabase.`);
  const { error } = await sb.from("inventory").upsert(
    { product_id: productId, color_id: (color as Record<string, unknown>).id, ukuran: size, stok: qty },
    { onConflict: "product_id,color_id,ukuran" },
  );
  if (error) fail(error, "Gagal menyimpan stok.");
}

// ---------------------------------------------------------------------------
// Keranjang (per akun; tamu memakai keranjang di perangkat ini)
// ---------------------------------------------------------------------------

async function cartIdFor(userId: string): Promise<string | null> {
  const sb = client();
  const { data, error } = await sb
    .from("carts")
    .upsert({ user_id: userId }, { onConflict: "user_id" })
    .select("id")
    .single();
  if (error) fail(error, "Gagal menyiapkan keranjang.");
  return data ? str((data as Record<string, unknown>).id) || null : null;
}

export async function loadCart(userId: string): Promise<CartItem[]> {
  const sb = client();
  const { data: cart, error: cartError } = await sb
    .from("carts")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (cartError) fail(cartError, "Gagal membaca keranjang.");
  if (!cart) return [];
  const { data, error } = await sb
    .from("cart_items")
    .select("payload")
    .eq("cart_id", (cart as Record<string, unknown>).id)
    .order("created_at");
  if (error) fail(error, "Gagal membaca isi keranjang.");
  return ((data ?? []) as Record<string, unknown>[])
    .map((r) => r.payload as CartItem | null)
    .filter((i): i is CartItem => Boolean(i && i.id));
}

/** Keranjang ditulis ulang utuh. Isinya kecil, jadi tidak perlu diff. */
export async function saveCart(userId: string, items: CartItem[]): Promise<void> {
  const sb = client();
  const cartId = await cartIdFor(userId);
  if (!cartId) throw new Error("Keranjang Supabase tidak terbentuk.");
  const { error: clearError } = await sb.from("cart_items").delete().eq("cart_id", cartId);
  if (clearError) fail(clearError, "Gagal memperbarui keranjang.");
  if (!items.length) return;
  const { error } = await sb.from("cart_items").insert(
    items.map((i) => ({
      cart_id: cartId,
      product_id: isUuid(i.productId) ? i.productId : null,
      garment_type: i.garment,
      color_hex: /^#[0-9a-fA-F]{6}$/.test(i.colorHex) ? i.colorHex : null,
      qty_per_ukuran: i.sizeMatrix,
      harga_satuan: i.unitPrice,
      payload: i,
    })),
  );
  if (error) fail(error, "Gagal menyimpan keranjang.");
}

// ---------------------------------------------------------------------------
// Pesanan & faktur
// ---------------------------------------------------------------------------

const STATUS_TO_APP: Record<string, OrderStatus> = {
  menunggu_pembayaran: "Menunggu Pembayaran",
  dibayar: "Dibayar",
  diproduksi: "Diproduksi",
  dikirim: "Dikirim",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};
const STATUS_TO_DB: Record<OrderStatus, string> = {
  "Menunggu Pembayaran": "menunggu_pembayaran",
  Dibayar: "dibayar",
  Diproduksi: "diproduksi",
  Dikirim: "dikirim",
  Selesai: "selesai",
  Dibatalkan: "dibatalkan",
};
const PAYMENT_TO_APP: Record<string, Order["paymentStatus"]> = {
  belum: "Belum Bayar",
  sebagian: "DP",
  lunas: "Lunas",
  batal: "Belum Bayar",
};
const PAYMENT_TO_DB: Record<Order["paymentStatus"], string> = {
  "Belum Bayar": "belum",
  DP: "sebagian",
  Lunas: "lunas",
};

function itemsFromRows(rows: Record<string, unknown>[]): CartItem[] {
  const groups = new Map<string, { item: CartItem; sizes: Record<string, number> }>();
  for (const r of rows) {
    const payload = (r.payload && typeof r.payload === "object" ? r.payload : null) as CartItem | null;
    const key =
      payload?.id ??
      [str(r.nama_produk_snapshot), str(r.nama_warna_snapshot), num(r.harga_satuan)].join("|");
    let group = groups.get(key);
    if (!group) {
      const sizes: Record<string, number> = {};
      group = {
        sizes,
        item:
          payload ??
          {
            id: key,
            productId: str(r.product_id),
            productName: str(r.nama_produk_snapshot),
            garment: str(r.garment_type, "kaos_pendek") as GarmentType,
            colorName: str(r.nama_warna_snapshot),
            colorHex: str(r.color_hex, "#173f7a"),
            sizeMatrix: sizes,
            qty: 0,
            unitPrice: num(r.harga_satuan),
            total: 0,
            layers: [],
          },
      };
      groups.set(key, group);
    }
    const size = str(r.ukuran);
    if (size) group.sizes[size] = (group.sizes[size] ?? 0) + num(r.jumlah);
  }
  return [...groups.values()].map(({ item, sizes }) => {
    const qty = Object.values(sizes).reduce((a, b) => a + b, 0) || item.qty;
    return { ...item, sizeMatrix: { ...sizes }, qty, total: item.total || qty * item.unitPrice };
  });
}

function orderFromRow(row: Record<string, unknown>): Order {
  const embedded = row.invoices as Record<string, unknown> | Record<string, unknown>[] | null;
  const invoice = Array.isArray(embedded) ? embedded[0] : embedded;
  const alamat = (row.alamat ?? {}) as Record<string, unknown>;
  const kontak = (row.kontak ?? {}) as Record<string, unknown>;
  const items = itemsFromRows((row.order_items ?? []) as Record<string, unknown>[]);
  const subtotal = num(row.subtotal);
  return {
    id: str(row.id),
    number: str(row.nomor_pesanan),
    invoiceNumber: str(invoice?.nomor_faktur, "-"),
    source: str(row.source, "online") === "admin_toko" ? "admin_toko" : "online",
    buyerName: str(row.nama_pelanggan),
    wa: str(kontak.no_wa) || str(row.no_wa_pelanggan),
    address: str(alamat.jalan),
    items,
    subtotal,
    discount: num(row.diskon_voucher),
    shipping: num(row.ongkir),
    total: num(row.total),
    status: STATUS_TO_APP[str(row.status)] ?? "Menunggu Pembayaran",
    paymentStatus: PAYMENT_TO_APP[str(invoice?.status_bayar)] ?? "Belum Bayar",
    createdAt: str(row.created_at, new Date().toISOString()),
    note: str(row.catatan) || undefined,
  };
}

export async function loadOrders(): Promise<Order[]> {
  const sb = client();
  const { data, error } = await sb
    .from("orders")
    .select("*, order_items(*), invoices(nomor_faktur, status_bayar)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) fail(error, "Gagal membaca pesanan.");
  return ((data ?? []) as Record<string, unknown>[]).map(orderFromRow);
}

export interface PlaceOrderInput {
  buyerName: string;
  wa: string;
  address: string;
  source: "online" | "admin_toko";
  items: CartItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  voucher?: string | null;
  note?: string | null;
  paid?: boolean;
}

export interface PlaceOrderResult {
  orderId: string;
  number: string;
  invoiceNumber: string;
  total: number;
  discount: number;
  status: string;
  paymentStatus: Order["paymentStatus"];
}

export async function placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const sb = client();
  const items = input.items.map((i) => {
    const front = i.layers.some((l) => l.side === "front" && l.visible);
    const back = i.layers.some((l) => l.side === "back" && l.visible);
    return {
      product_id: i.productId,
      nama_produk: i.productName,
      garment_type: i.garment,
      nama_warna: i.colorName,
      color_hex: i.colorHex,
      harga_satuan: i.unitPrice,
      sisi_cetak: front && back ? "depan_belakang" : back ? "belakang" : "depan",
      qty_per_ukuran: i.sizeMatrix,
      payload: i,
    };
  });

  const { data, error } = await sb.rpc("place_order", {
    p_kontak: { nama: input.buyerName, no_wa: input.wa },
    p_alamat: input.address,
    p_source: input.source,
    p_items: items,
    p_subtotal: input.subtotal,
    p_diskon: input.discount,
    p_ongkir: input.shipping,
    p_voucher: input.voucher ?? null,
    p_catatan: input.note ?? null,
    p_lunas: Boolean(input.paid),
  });
  if (error) fail(error, "Pesanan gagal disimpan ke Supabase.");

  const row = (data ?? {}) as Record<string, unknown>;
  return {
    orderId: str(row.order_id, uid()),
    number: str(row.nomor_pesanan),
    invoiceNumber: str(row.nomor_faktur, "-"),
    total: num(row.total),
    discount: num(row.diskon_voucher),
    status: str(row.status, "menunggu_pembayaran"),
    paymentStatus: PAYMENT_TO_APP[str(row.status_bayar)] ?? "Belum Bayar",
  };
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const sb = client();
  const { data, error } = await sb.from("orders").select("riwayat_status").eq("id", orderId).maybeSingle();
  if (error) fail(error, "Gagal membaca pesanan.");
  const history = Array.isArray((data as Record<string, unknown> | null)?.riwayat_status)
    ? ((data as Record<string, unknown>).riwayat_status as unknown[])
    : [];
  const { error: upError } = await sb
    .from("orders")
    .update({
      status: STATUS_TO_DB[status],
      riwayat_status: [...history, { status: STATUS_TO_DB[status], pada: new Date().toISOString() }],
    })
    .eq("id", orderId);
  if (upError) fail(upError, "Gagal mengubah status pesanan.");
}

export async function updatePaymentStatus(orderId: string, payment: Order["paymentStatus"]): Promise<void> {
  const sb = client();
  const { error } = await sb
    .from("invoices")
    .update({ status_bayar: PAYMENT_TO_DB[payment] })
    .eq("order_id", orderId);
  if (error) fail(error, "Gagal mengubah status pembayaran.");
}

// ---------------------------------------------------------------------------
// Akun
// ---------------------------------------------------------------------------

export async function isAdminUser(userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const sb = getSupabase();
  if (!sb) return false;
  const { data, error } = await sb.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (error) return false;
  return (data as Record<string, unknown> | null)?.role === "admin";
}

// ---------------------------------------------------------------------------
// Muat semua data toko sekaligus
// ---------------------------------------------------------------------------

export interface StoreSnapshot {
  catalogMigrationMissing: boolean;
  products: Product[];
  colors: ColorPreset[];
  vouchers: Voucher[];
  settings: Settings | null;
  stock: StockMap;
}

export async function loadStore(): Promise<StoreSnapshot> {
  const [products, colors, vouchers, settings, stock] = await Promise.all([
    loadProducts(),
    loadColors(),
    loadVouchers(),
    loadSettings(),
    loadStock(),
  ]);
  return { catalogMigrationMissing: catalogColumnsMissing, products, colors, vouchers, settings, stock };
}
