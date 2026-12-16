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
    if (!sb) return toast("Supabase belum dikonfigurasi — pakai mode demo");
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    toast(error ? `Gagal masuk: ${error.message}` : "Berhasil masuk. Selamat datang!");
  };
  const magic = async () => {
    const sb = getSupabase();
    if (!sb) return toast("Supabase belum dikonfigurasi — pakai mode demo");
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email });
    setBusy(false);
    toast(error ? `Gagal: ${error.message}` : "Link masuk dikirim ke email kamu");
  };

  return (
    <BuyerChrome>
      <div className="mx-auto max-w-md">
        <h1 className="text-3xl font-black">Masuk</h1>
        <p className="mt-1 text-slate-500">Untuk buyer dan admin toko. Role admin ditentukan di tabel profiles Supabase.</p>
        <div className="card mt-4">
          <label className="label">Email</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="label">Password</label>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn-primary mt-4 w-full" disabled={busy} onClick={signIn}>Masuk</button>
          <button className="btn-ghost mt-2 w-full" disabled={busy || !email} onClick={magic}>Kirim Magic Link</button>
        </div>
        <div className="card mt-4">
          <h2 className="font-black">Mode demo</h2>
          <p className="text-sm text-slate-500">
            {demoMode
              ? "Migrasi Supabase belum dijalankan, aplikasi memakai data seed lokal. Kamu tetap bisa mencoba buyer dan admin."
              : "Supabase terhubung. Mode demo tetap tersedia untuk melihat-lihat."}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link href="/studio" className="btn-ghost">Demo Buyer</Link>
            <Link href="/admin" className="btn-primary">Demo Admin</Link>
          </div>
        </div>
      </div>
    </BuyerChrome>
  );
}
