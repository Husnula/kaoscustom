import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "KaosCustom.id — Desain Kaos, Sweater, Hoodie & Syar'i dalam 3D",
  description: "Toko custom pakaian satuan & jumlah banyak dengan preview 3D, warna hex, logo dada, faktur otomatis.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
