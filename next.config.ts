import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Static export agar bisa di-host di Cloudflare Pages (tanpa server Node).
  // Semua halaman sudah dirender statis; data hidup di browser (localStorage) dan Supabase.
  output: "export",
};

export default nextConfig;
