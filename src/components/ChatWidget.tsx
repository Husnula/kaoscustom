"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { buildChatContext, waAdminLink } from "@/lib/chat-context";
import Icon from "./Icon";

interface Msg { role: "user" | "assistant"; content: string }
type Stage = "chat" | "ask-invoice" | "ask-phone";

const STORAGE_KEY = "kaoscustom-chat-v1";
const QUICK = ["Harga custom berapa?", "Cara desain sendiri", "Panduan ukuran", "Lacak pesanan"];

/** Tautan internal di balasan chatbot dibuat bisa diklik. */
function renderText(text: string) {
  const parts = text.split(/(\/(?:katalog|studio|pesanan|keranjang|produk\?id=[\w-]+))/g);
  return parts.map((part, i) =>
    part.startsWith("/") ? (
      <Link key={i} href={part} className="font-extrabold text-brand underline underline-offset-2">
        {part.startsWith("/produk") ? "lihat produk" : part}
      </Link>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export default function ChatWidget() {
  const { state } = useStore();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage>("chat");
  const [invoice, setInvoice] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const context = useMemo(
    () => buildChatContext(state.products, state.settings),
    [state.products, state.settings],
  );
  const waLink = waAdminLink(
    state.settings.wa,
    `Halo admin ${state.settings.storeName}, saya mau tanya soal produk/pesanan.`,
  );

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "[]") as Msg[];
      if (Array.isArray(saved)) setMessages(saved.slice(-30));
    } catch { /* riwayat sesi opsional */ }
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30))); } catch { /* abaikan */ }
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open, busy]);

  const push = (role: Msg["role"], content: string) =>
    setMessages((m) => [...m, { role, content }].slice(-30));

  async function ask(history: Msg[], orderCheck?: { invoice: string; phone: string }) {
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history.slice(-12), context, orderCheck }),
      });
      const data = (await res.json().catch(() => null)) as { reply?: string } | null;
      push("assistant", data?.reply ?? "Maaf, lagi ada gangguan. Coba lagi ya, atau chat admin via WhatsApp.");
    } catch {
      push("assistant", "Maaf, koneksinya lagi bermasalah. Coba lagi ya, atau chat admin via WhatsApp.");
    } finally {
      setBusy(false);
    }
  }

  function send(raw: string) {
    const text = raw.trim().slice(0, 800);
    if (!text || busy) return;
    setInput("");
    const history: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(history.slice(-30));

    if (stage === "ask-invoice") {
      setInvoice(text);
      setStage("ask-phone");
      push("assistant", "Siap. Sekarang masukkan nomor HP/WhatsApp yang dipakai saat pesan ya.");
      return;
    }
    if (stage === "ask-phone") {
      setStage("chat");
      void ask(history, { invoice, phone: text });
      return;
    }
    if (/^lacak pesanan$/i.test(text)) {
      setStage("ask-invoice");
      push("assistant", "Boleh. Masukkan nomor fakturnya dulu ya, contoh INV/2026/12/0001.");
      return;
    }
    void ask(history);
  }

  return (
    <>
      {open && (
        <section
          aria-label="Chat bantuan toko"
          className="fixed inset-x-3 bottom-36 z-50 flex max-h-[min(34rem,calc(100dvh-11rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:left-auto sm:right-4 sm:w-96 lg:bottom-24"
        >
          <header className="flex items-center gap-2.5 bg-brand px-4 py-3 text-white">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15">
              <Icon name="message" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <b className="block truncate text-sm">Asisten {state.settings.storeName}</b>
              <small className="text-white/80">Bantu pilih produk & cek pesanan</small>
            </span>
            <button type="button" aria-label="Tutup chat" onClick={() => setOpen(false)}
              className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/15">
              <Icon name="x" className="h-5 w-5" />
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50 px-3 py-3">
            <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed shadow-sm">
              Halo! Saya asisten toko. Mau dibantu pilih kaos jadi, desain custom sendiri, cek ukuran, atau lacak pesanan?
            </div>
            {messages.map((m, i) => (
              <div key={i}
                className={m.role === "user"
                  ? "ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2.5 text-sm leading-relaxed text-white"
                  : "max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed shadow-sm"}>
                <span className="whitespace-pre-line">{renderText(m.content)}</span>
              </div>
            ))}
            {busy && (
              <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm text-slate-500 shadow-sm">
                Lagi mikir…
              </div>
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK.map((q) => (
                <button key={q} type="button" disabled={busy} onClick={() => send(q)}
                  className="chip !min-h-9 !px-3 !text-xs disabled:opacity-40">
                  {q}
                </button>
              ))}
              {waLink && (
                <a href={waLink} target="_blank" rel="noreferrer"
                  className="chip !min-h-9 !border-emerald-600 !bg-emerald-600 !px-3 !text-xs !text-white">
                  Chat Admin via WA
                </a>
              )}
            </div>
          </div>

          <form
            className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5"
            onSubmit={(e) => { e.preventDefault(); send(input); }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={800}
              placeholder={stage === "ask-invoice" ? "Nomor faktur…" : stage === "ask-phone" ? "Nomor HP…" : "Tulis pertanyaan…"}
              aria-label="Pesan untuk asisten toko"
              className="input !min-h-11 flex-1 !rounded-full"
            />
            <button type="submit" disabled={busy || !input.trim()} aria-label="Kirim pesan"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-dark disabled:opacity-40">
              <Icon name="send" className="h-5 w-5" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Tutup chat bantuan" : "Buka chat bantuan"}
        aria-expanded={open}
        className="fixed bottom-36 right-3 z-50 flex min-h-12 items-center gap-2 rounded-full bg-brand px-4 py-3 font-extrabold text-white shadow-xl transition hover:bg-brand-dark sm:right-4 lg:bottom-6"
        style={open ? { visibility: "hidden" } : undefined}
      >
        <Icon name="message" className="h-5 w-5" />
        <span className="text-sm">Chat</span>
      </button>
    </>
  );
}
