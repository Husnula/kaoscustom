"use client";
import Link from "next/link";
import { useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import { getSupabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";

export default function Login() {
  const { toast, demoMode } = useStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const signIn = async () => {
    const sb = getSupabase();
    if (!sb) return toast("Supabase belum dikonfigurasi. Aplikasi memakai mode demo.");
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    toast(error ? `Gagal masuk: ${error.message}` : "Berhasil masuk.");
  };
  const magic = async () => {
    const sb = getSupabase();
    if (!sb) return toast("Supabase belum dikonfigurasi. Aplikasi memakai mode demo.");
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email });
    setBusy(false);
    toast(error ? `Gagal: ${error.message}` : "Tautan masuk sudah dikirim ke email kamu.");
  };

  return (
    <BuyerChrome>
      <div className="mx-auto max-w-md">
        <h1 className="text-3xl font-black tracking-tight">Masuk</h1>
        <p className="mt-1 text-slate-600">Untuk pembeli dan admin toko.</p>
        <div className="card mt-4">
          <label htmlFor="email" className="label">Email</label>
          <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="password" className="label">Password</label>
          <input id="password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn-primary mt-4 w-full" disabled={busy} onClick={signIn}>Masuk</button>
          <button className="btn-ghost mt-2 w-full" disabled={busy || !email} onClick={magic}>Kirim tautan masuk</button>
        </div>
        <div className="card mt-4">
          <h2 className="font-black">Mode demo</h2>
          <p className="text-sm text-slate-600">
            {demoMode
              ? "Migrasi Supabase belum dijalankan, aplikasi memakai data seed lokal. Kamu tetap bisa mencoba sisi pembeli dan admin."
              : "Supabase terhubung. Mode demo tetap tersedia untuk melihat-lihat."}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/studio" className="btn-ghost">Demo pembeli</Link>
            <Link href="/admin" className="btn-primary">Demo admin</Link>
          </div>
        </div>
      </div>
    </BuyerChrome>
  );
}
