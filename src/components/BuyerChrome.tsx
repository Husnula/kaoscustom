"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";

const NAV = [
  ["/", "⌂", "Beranda"], ["/katalog", "▦", "Katalog"], ["/studio", "👕", "Studio"],
  ["/keranjang", "🛒", "Keranjang"], ["/pesanan", "🧾", "Pesanan"],
] as const;

export default function BuyerChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state } = useStore();
  return (
    <div className="mx-auto min-h-dvh max-w-6xl bg-[#fbfcfe] shadow-sm">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-lg text-white">👕</span>
            <span className="leading-tight">
              <b className="block tracking-tight">{state.settings.storeName}</b>
              <small className="font-semibold text-slate-500">Custom pakaian • Preview 3D</small>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login" className="chip">Masuk</Link>
            <Link href="/admin" className="chip">Seller</Link>
            <Link href="/keranjang" className="chip" aria-label="Keranjang">🛒{state.cart.length ? ` (${state.cart.length})` : ""}</Link>
          </div>
        </div>
      </header>
      <main className="px-4 pb-28 pt-5">{children}</main>
      <nav className="fixed bottom-0 left-1/2 z-40 grid w-full max-w-6xl -translate-x-1/2 grid-cols-5 border-t border-slate-200 bg-white/97 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur">
        {NAV.map(([href, icon, label]) => (
          <Link key={href} href={href}
            className={`rounded-xl px-1 py-1.5 text-center text-xs font-extrabold ${pathname === href ? "bg-brand-soft text-brand" : "text-slate-500"}`}>
            <span className="block text-lg leading-tight">{icon}</span>
            {label}{href === "/keranjang" && state.cart.length ? ` (${state.cart.length})` : ""}
          </Link>
        ))}
      </nav>
    </div>
  );
}
