import { NextResponse } from "next/server";
import { recalcOrder } from "@/lib/server-pricing";
import type { CartItem } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { items: CartItem[]; voucherPercent?: number };
    return NextResponse.json(recalcOrder(body.items ?? [], body.voucherPercent ?? 0));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal" }, { status: 400 });
  }
}
