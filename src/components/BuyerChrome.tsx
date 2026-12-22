"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStore } from "@/lib/store";
import Icon, { type IconName } from "./Icon";
import ChatWidget from "./ChatWidget";

const NAV: [string, string, IconName][] = [
  ["/", "Beranda", "home"], ["/katalog", "Katalog", "grid"], ["/studio", "Studio", "pen"],
  ["/keranjang", "Keranjang", "cart"], ["/pesanan", "Pesanan", "package"],
];

export default function BuyerChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state } = useStore();
  const cartCount = state.cart.length;

  return (
    <div className="mx-auto min-h-dvh w-full max-w-6xl overflow-x-clip bg-[#fbfcfe] shadow-sm lg:border-x lg:border-slate-200">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
          <Link href="/" className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-sm sm:h-10 sm:w-10 font-black tracking-tight text-white">KC</span>
            <span className="min-w-0 leading-tight">
              <b className="block truncate text-sm tracking-tight min-[400px]:text-[15px] sm:text-base">{state.settings.storeName}</b>
              <small className="hidden whitespace-nowrap font-semibold text-slate-500 min-[480px]:block">Custom pakaian & preview 3D</small>
            </span>
          </Link>
          {/* Menu atas untuk layar lebar */}
          <nav aria-label="Navigasi utama" className="ml-2 hidden items-center gap-1 lg:flex">
            {NAV.map(([href, label, icon]) => {
              const active = href === "/" ? pathname === href : pathname.startsWith(href);
              return (
                <Link key={href} href={href} aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-extrabold transition ${active ? "bg-brand-soft text-brand" : "text-slate-600 hover:bg-slate-100 hover:text-ink"}`}>
                  <Icon name={icon} className="h-[18px] w-[18px]" />
                  {label}
                  {href === "/keranjang" && cartCount > 0 && (
                    <span className="rounded-full bg-brand px-1.5 text-[11px] font-black leading-5 text-white">{cartCount}</span>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link href="/keranjang" aria-label={`Keranjang, ${cartCount} item`} className="chip relative !px-2.5 sm:!px-3 lg:hidden">
              <Icon name="cart" className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-black text-white">{cartCount}</span>
              )}
            </Link>
            <Link href="/login" className="chip !px-2 !text-[13px] min-[400px]:!px-2.5 sm:!px-3.5 sm:!text-sm">Masuk</Link>
            <Link href="/admin" className="chip !px-2 !text-[13px] min-[400px]:!px-2.5 sm:!px-3.5 sm:!text-sm">Seller</Link>
          </div>
        </div>
      </header>
      <main className="px-3 pb-24 pt-4 sm:px-4 sm:pt-5 lg:pb-12">{children}</main>
      {/* Nav bawah hanya untuk layar kecil */}
      <nav aria-label="Navigasi utama" className="fixed bottom-0 left-1/2 z-40 grid w-full max-w-6xl -translate-x-1/2 grid-cols-5 border-t border-slate-200 bg-white/95 px-1 sm:px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur lg:hidden">
        {NAV.map(([href, label, icon]) => {
          const active = pathname === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              aria-label={href === "/keranjang" && cartCount ? `${label}, ${cartCount} item` : label}
              className={`grid min-h-11 min-w-0 place-items-center rounded-xl px-0.5 text-[11px] font-extrabold sm:text-xs ${active ? "bg-brand-soft text-brand" : "text-slate-600"}`}>
              <span className="relative flex max-w-full flex-col items-center gap-0.5 truncate">
                <Icon name={icon} className="h-5 w-5" />
                {label}
                {href === "/keranjang" && cartCount > 0 && (
                  <span className="absolute -right-3 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[10px] font-black text-white">{cartCount}</span>
                )}
              </span>
            </Link>
          );
        })}
      </nav>
      <ChatWidget />
    </div>
  );
}
