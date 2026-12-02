import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify, notifyAdmins } from "@/lib/notify";

// PATCH /api/payments/:id
//  - siswa pemilik booking: { action: "submit", bukti: "nama pengirim / no. referensi" }
//  - admin: { action: "confirm" | "reject" }   (pending -> paid | failed)
//  - admin: { action: "refund" }               (refund_pending -> refunded)
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { action?: string; bukti?: string };

    const pay = await db
      .prepare(
        "SELECT p.*, b.student_id, b.mapel FROM payments p JOIN bookings b ON p.booking_id = b.id WHERE p.id = ?",
      )
      .get(id) as { id: string; status: string; student_id: string; mapel: string } | undefined;
    if (!pay) return NextResponse.json({ error: "Pembayaran tidak ditemukan" }, { status: 404 });
    if (body.action === "refund") {
      if (session.user.role !== "admin") return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
      if (pay.status !== "refund_pending") {
        return NextResponse.json({ error: `Pembayaran berstatus "${pay.status}", bukan menunggu refund` }, { status: 409 });
      }
      await db.prepare("UPDATE payments SET status = 'refunded' WHERE id = ? AND status = 'refund_pending'").run(id);
      await notify(pay.student_id, "Refund diproses", `Pembayaran sesi ${pay.mapel} sudah dikembalikan.`, "/student/bookings");
      return NextResponse.json({ ok: true });
    }
    if (pay.status !== "pending") {
      return NextResponse.json({ error: `Pembayaran sudah berstatus "${pay.status}"` }, { status: 409 });
    }

    if (body.action === "submit") {
      if (session.user.role !== "student" || pay.student_id !== session.user.id) {
        return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
      }
      const bukti = String(body.bukti ?? "").trim().slice(0, 300);
      if (bukti.length < 3) {
        return NextResponse.json({ error: "Isi nama pengirim atau nomor referensi transfer" }, { status: 400 });
      }
      await db.prepare("UPDATE payments SET bukti = ? WHERE id = ? AND status = 'pending'").run(bukti, id);
      await notifyAdmins("Bukti pembayaran masuk", `${session.user.name ?? "Siswa"} melaporkan transfer (${pay.mapel}).`, "/admin/bookings");
      return NextResponse.json({ ok: true });
    }

    if (session.user.role !== "admin") return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
    if (body.action !== "confirm" && body.action !== "reject") {
      return NextResponse.json({ error: "Aksi tidak valid" }, { status: 400 });
    }

    const paid = body.action === "confirm";
    await db.prepare("UPDATE payments SET status = ?, paid_at = ? WHERE id = ? AND status = 'pending'").run(
      paid ? "paid" : "failed",
      paid ? new Date().toISOString() : null,
      id,
    );
    await notify(
      pay.student_id,
      paid ? "Pembayaran dikonfirmasi" : "Pembayaran ditolak",
      paid ? `Pembayaran sesi ${pay.mapel} sudah diterima.` : `Pembayaran sesi ${pay.mapel} ditolak admin. Hubungi admin untuk bantuan.`,
      "/student/bookings",
    );
    return NextResponse.json(await db.prepare("SELECT * FROM payments WHERE id = ?").get(id));
  } catch (error) {
    console.error("[payment update]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
