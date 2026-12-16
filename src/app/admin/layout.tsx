"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";

const MENU = [
  ["/admin", "Dashboard"],
  ["/admin/studio", "Studio Admin"],
  ["/admin/pesanan", "Pesanan"],
  ["/admin/produk", "Produk"],
  ["/admin/warna-stok", "Warna & Stok"],
  ["/admin/harga-promo", "Harga & Promo"],
  ["/admin/template", "Template"],
  ["/admin/pelanggan", "Pelanggan"],
  ["/admin/faktur", "Faktur"],
  ["/admin/laporan", "Laporan"],
  ["/admin/pengaturan", "Pengaturan"],
] as const;

/** Layout admin: menu di SIDEBAR kiri persisten (desktop),
 *  menjadi drawer hamburger di HP. Bukan navbar atas. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, demoMode, dataReady, syncError, session, isAdmin, userEmail, signOut } = useStore();
  const [open, setOpen] = useState(false);

  // Data toko dan pesanan dilindungi Row Level Security, jadi panel ini hanya
  // bisa dibuka oleh akun admin. Mode demo (tanpa Supabase) tetap terbuka.
  if (!demoMode) {
    if (!dataReady) {
      return <Center><p className="text-slate-600">Memuat panel admin.</p></Center>;
    }
    if (!session) {
      return (
        <Center>
          <h1 className="text-2xl font-black tracking-tight">Panel admin perlu akun admin</h1>
          <p className="mt-2 text-slate-600">
            Masuk dulu supaya pesanan pembeli dan data toko bisa dibaca dari Supabase. Akun yang belum punya role admin
            hanya melihat pesanan miliknya sendiri.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/login" className="btn-primary">Masuk</Link>
            <Link href="/" className="btn-ghost">Lihat toko</Link>
          </div>
        </Center>
      );
    }
    if (!isAdmin) {
      return (
        <Center>
          <h1 className="text-2xl font-black tracking-tight">Akun ini belum admin</h1>
          <p className="mt-2 text-slate-600">
            Masuk sebagai {userEmail}. Untuk membuka panel, jadikan akun ini admin lewat SQL berikut di Supabase:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-3 text-left text-xs text-slate-100">
{`update public.profiles set role = 'admin'
where id = (select id from auth.users where email = '${userEmail}');`}
          </pre>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={() => { void signOut(); }}>Keluar</button>
            <Link href="/" className="btn-ghost">Lihat toko</Link>
          </div>
        </Center>
      );
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link href="/admin" className="flex items-center gap-2.5 px-4 py-4" onClick={() => setOpen(false)}>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-sm font-black tracking-tight text-white">KC</span>
        <span className="leading-tight">
          <b className="block tracking-tight">{state.settings.storeName}</b>
          <small className="font-semibold text-slate-500">Panel seller</small>
        </span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {MENU.map(([href, label]) => {
          const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <Link key={href} href={href} onClick={() => setOpen(false)}
              aria-current={active ? "page" : undefined}
              className={`mb-1 flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 font-extrabold ${active ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {label}
              {href === "/admin/pesanan" && (
                <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-xs font-black text-amber-800">
                  {state.orders.filter((o) => o.status === "Menunggu Pembayaran").length}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 p-4 text-sm">
        {demoMode ? (
          <p className="rounded-xl bg-amber-50 p-3 font-bold text-amber-800">
            Mode demo: data seed lokal. Isi env Supabase untuk data produksi.
          </p>
        ) : (
          <p className="rounded-xl bg-green-50 p-3 font-bold text-green-800">
            Terhubung ke Supabase sebagai {userEmail || "admin"}.
          </p>
        )}
        <Link href="/" className="btn-ghost mt-3 w-full">Lihat toko pembeli</Link>
        {session && <button className="btn-ghost mt-2 w-full" onClick={() => { void signOut(); }}>Keluar</button>}
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-slate-100 lg:flex">
      {/* Sidebar desktop */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 border-r border-slate-200 bg-white lg:block">
        {sidebar}
      </aside>
      {/* Drawer mobile */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Tutup menu" className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-card">{sidebar}</aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <button className="chip" onClick={() => setOpen(true)} aria-label="Buka menu admin">Menu</button>
          <b>{MENU.find(([h]) => (h === "/admin" ? pathname === h : pathname.startsWith(h)))?.[1] ?? "Admin"}</b>
        </div>
        <main className="mx-auto max-w-6xl px-4 py-5">
          {syncError && (
            <p className="mb-3 rounded-2xl bg-red-50 p-3 text-sm font-semibold text-red-700">
              Sebagian data gagal dibaca dari Supabase: {syncError}
            </p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-100 px-4">
      <div className="card w-full max-w-lg text-center">{children}</div>
    </div>
  );
}
