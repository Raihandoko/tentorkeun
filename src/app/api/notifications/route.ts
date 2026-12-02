import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// POST { action: "read_all" } menandai semua notifikasi milik user sebagai terbaca.
export async function POST(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { action } = (await req.json().catch(() => ({}))) as { action?: string };
  if (action !== "read_all") return NextResponse.json({ error: "Aksi tidak valid" }, { status: 400 });
  await db.prepare("UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0").run(session.user.id);
  return NextResponse.json({ ok: true });
}
