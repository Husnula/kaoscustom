"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";

export default function Login() {
  const { state, toast, demoMode, session, isAdmin, userEmail, signOut } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  // Admin yang baru masuk langsung diarahkan ke panel.
  useEffect(() => {
    if (session && isAdmin) router.replace("/admin");
  }, [session, isAdmin, router]);

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const sb = getSupabase();
    if (!sb) {
      setNotice({ kind: "error", text: "Supabase belum dikonfigurasi. Aplikasi memakai mode demo." });
      return;
    }
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) {
      setNotice({ kind: "error", text: error.message === "Invalid login credentials" ? "Email atau password salah." : error.message });
      return;
    }
    setPassword("");
    toast("Berhasil masuk.");
  };

  const magic = async () => {
    setNotice(null);
    const sb = getSupabase();
    if (!sb) {
      setNotice({ kind: "error", text: "Supabase belum dikonfigurasi. Aplikasi memakai mode demo." });
      return;
    }
    setBusy(true);
    const { error } = await sb.auth.signInWithOtp({ email: email.trim() });
    setBusy(false);
    if (error) setNotice({ kind: "error", text: error.message });
    else setNotice({ kind: "ok", text: "Tautan masuk sudah dikirim. Silakan cek kotak masuk email kamu." });
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2.5 text-center">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand text-sm font-black tracking-tight text-white shadow-sm">
            KC
          </span>
          <span className="text-left leading-tight">
            <b className="block text-base tracking-tight text-slate-900">{state.settings.storeName}</b>
            <small className="font-semibold text-slate-500">Custom pakaian &amp; preview 3D</small>
          </span>
        </Link>

        <div className="card p-6 sm:p-7">
          {session ? (
            <>
              <h1 className="text-xl font-black tracking-tight">Sudah masuk</h1>
              <p className="mt-1 text-sm text-slate-600">
                Masuk sebagai <b className="text-slate-900">{userEmail}</b>.{" "}
                {isAdmin ? "Akun ini memiliki akses panel admin." : "Akun ini terdaftar sebagai pembeli."}
              </p>
              <div className="mt-5 grid gap-2">
                {isAdmin && <Link href="/admin" className="btn-primary text-center">Buka panel admin</Link>}
                <Link href="/pesanan" className="btn-ghost text-center">Pesanan saya</Link>
                <button className="btn-ghost" disabled={busy} onClick={() => { void signOut(); }}>Keluar</button>
              </div>
            </>
          ) : (
            <form onSubmit={(e) => { void signIn(e); }}>
              <div className="mb-5">
                <h1 className="text-2xl font-black tracking-tight text-slate-900">Masuk</h1>
                <p className="mt-1 text-sm text-slate-500">Gunakan akun pembeli atau admin toko.</p>
              </div>

              {notice && (
                <div
                  role="alert"
                  className={`mb-4 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                    notice.kind === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-700"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {notice.text}
                </div>
              )}

              <label htmlFor="email" className="label mt-0">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <label htmlFor="password" className="label mt-4">Password</label>
              <div className="relative">
                <input
                  id="password"
                  className="input pr-20"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  {showPass ? "Tutup" : "Lihat"}
                </button>
              </div>

              <button type="submit" className="btn-primary mt-5 w-full" disabled={busy || !email || !password}>
                {busy ? "Memproses…" : "Masuk"}
              </button>
              <button
                type="button"
                className="btn-ghost mt-2 w-full"
                disabled={busy || !email}
                onClick={() => { void magic(); }}
              >
                Kirim tautan masuk ke email
              </button>

              <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">
                Belum punya akun? Masukkan email lalu klik <b>Kirim tautan masuk ke email</b> untuk masuk tanpa password.
              </p>
            </form>
          )}
        </div>

        {demoMode && (
          <div className="card mt-4 p-5">
            <h2 className="text-sm font-black">Mode demo</h2>
            <p className="mt-1 text-xs text-slate-600">
              Env Supabase belum diisi, aplikasi memakai data seed lokal. Kamu tetap bisa mencoba sisi pembeli dan admin.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/studio" className="btn-ghost text-center">Demo pembeli</Link>
              <Link href="/admin" className="btn-primary text-center">Demo admin</Link>
            </div>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link href="/" className="text-sm font-semibold text-slate-500 hover:text-slate-900">
            ← Kembali ke toko
          </Link>
        </div>
      </div>
    </main>
  );
}
