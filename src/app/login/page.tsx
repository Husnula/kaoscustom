"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import BuyerChrome from "@/components/BuyerChrome";
import { getSupabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";

export default function Login() {
  const { toast, demoMode, session, isAdmin, userEmail, signOut } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // Admin yang baru masuk langsung diarahkan ke panel.
  useEffect(() => {
    if (session && isAdmin) router.replace("/admin");
  }, [session, isAdmin, router]);

  const signIn = async () => {
    const sb = getSupabase();
    if (!sb) return toast("Supabase belum dikonfigurasi. Aplikasi memakai mode demo.");
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return toast(`Gagal masuk: ${error.message}`);
    setPassword("");
    toast("Berhasil masuk.");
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
          {session ? (
            <>
              <p className="font-bold">Masuk sebagai {userEmail}</p>
              <p className="mt-1 text-sm text-slate-600">
                {isAdmin ? "Akun ini punya akses panel admin." : "Akun ini terdaftar sebagai pembeli. Pesananmu tersimpan di akun ini."}
              </p>
              <div className="mt-3 grid gap-2">
                {isAdmin && <Link href="/admin" className="btn-primary">Buka panel admin</Link>}
                <Link href="/pesanan" className="btn-ghost">Pesanan saya</Link>
                <button className="btn-ghost" disabled={busy} onClick={() => { void signOut(); }}>Keluar</button>
              </div>
            </>
          ) : (
            <>
              <label htmlFor="email" className="label">Email</label>
              <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <label htmlFor="password" className="label">Password</label>
              <input id="password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="btn-primary mt-4 w-full" disabled={busy} onClick={() => { void signIn(); }}>Masuk</button>
              <button className="btn-ghost mt-2 w-full" disabled={busy || !email} onClick={() => { void magic(); }}>Kirim tautan masuk</button>
              <p className="mt-3 text-sm text-slate-600">Belum punya akun? Buat akun lewat tautan masuk di atas, lalu masuk dengan password yang dikirim Supabase.</p>
            </>
          )}
        </div>
        {demoMode && (
          <div className="card mt-4">
            <h2 className="font-black">Mode demo</h2>
            <p className="text-sm text-slate-600">
              Env Supabase belum diisi, aplikasi memakai data seed lokal. Kamu tetap bisa mencoba sisi pembeli dan admin.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/studio" className="btn-ghost">Demo pembeli</Link>
              <Link href="/admin" className="btn-primary">Demo admin</Link>
            </div>
          </div>
        )}
      </div>
    </BuyerChrome>
  );
}
