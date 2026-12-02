import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import type { Row } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session || session.user.role !== "tutor") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tutorProfile = await db.prepare("SELECT * FROM tutors WHERE user_id = ?").get(session.user.id) as Row;

    if (!tutorProfile) {
      return NextResponse.json({ error: "Tutor profile not found" }, { status: 404 });
    }

    const { bookingId, tanggal, durasi, catatan } = await req.json();

    if (!bookingId || !tanggal || !durasi) {
      return NextResponse.json({ error: "Data tidak lengkap" }, { status: 400 });
    }

    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(bookingId) as Row;

    if (!booking || booking.tutor_id !== tutorProfile.id) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (booking.status !== "confirmed") {
      return NextResponse.json(
        { error: booking.status === "completed" ? "Sesi untuk booking ini sudah dicatat" : "Booking harus berstatus confirmed" },
        { status: 409 },
      );
    }
    const dur = parseInt(durasi);
    if (!Number.isFinite(dur) || dur < 15 || dur > 240 || Number.isNaN(new Date(tanggal).getTime())) {
      return NextResponse.json({ error: "Tanggal atau durasi tidak valid" }, { status: 400 });
    }

    const sessionId = `s${Date.now()}`;
    
    await db.transaction(async (tx) => {
      await tx.prepare(`
        INSERT INTO sessions (id, booking_id, tutor_id, student_id, tanggal, durasi, catatan, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(sessionId, bookingId, tutorProfile.id, booking.student_id, new Date(tanggal).toISOString(), dur, catatan || "", new Date().toISOString());
      await tx.prepare("UPDATE bookings SET status = ? WHERE id = ?").run("completed", bookingId);
    });
    await notify(booking.student_id, "Sesi dicatat", `Tentor mencatat sesi ${booking.mapel}. Kamu bisa memberi ulasan.`, "/student/bookings");

    const session_record = await db.prepare("SELECT * FROM sessions WHERE id = ?").get(sessionId);

    return NextResponse.json(session_record);
  } catch (error) {
    console.error("[session create]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
