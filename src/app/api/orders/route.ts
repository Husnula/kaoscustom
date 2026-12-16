import { NextResponse } from "next/server";
import { recalcOrder } from "@/lib/server-pricing";
import type { CartItem } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { items: CartItem[]; voucherPercent?: number };
    if (!Array.isArray(body.items) || !body.items.length) {
      return NextResponse.json({ error: "Item pesanan kosong" }, { status: 400 });
    }
    const result = recalcOrder(body.items, body.voucherPercent ?? 0);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal menghitung pesanan" }, { status: 400 });
  }
}
