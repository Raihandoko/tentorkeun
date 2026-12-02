import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { findOverlap } from "@/lib/booking-conflict";
import { notify, tutorUserId } from "@/lib/notify";
import type { Row } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session || session.user.role !== "student") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { tutorId, mapel, jenjang, sessionType, tanggal, durasi, kebutuhan } = await req.json();

    if (!tutorId || !mapel || !jenjang || !tanggal || !durasi) {
      return NextResponse.json({ error: "Data tidak lengkap" }, { status: 400 });
    }

    const durasiMenit = parseInt(durasi);
    if (![60, 90, 120].includes(durasiMenit)) {
      return NextResponse.json({ error: "Durasi tidak valid" }, { status: 400 });
    }

    const jadwal = new Date(tanggal);
    if (Number.isNaN(jadwal.getTime()) || jadwal.getTime() <= Date.now()) {
      return NextResponse.json({ error: "Pilih tanggal dan waktu yang belum lewat" }, { status: 400 });
    }

    // Tentor harus ada dan sudah disetujui; harga dihitung di server dari data tentor,
    // bukan dari nilai kiriman klien.
    const tutor = await db.prepare("SELECT * FROM tutors WHERE id = ? AND status = ?").get(tutorId, "approved") as Row;
    if (!tutor) {
      return NextResponse.json({ error: "Tentor tidak tersedia" }, { status: 404 });
    }
    const harga = Math.round((tutor.harga_per_sesi * durasiMenit) / 60);

    // Tolak jika tentor sudah punya sesi terkonfirmasi di jam itu, atau siswa sudah punya booking bentrok.
    if (await findOverlap({ field: "tutor_id", value: tutorId, startISO: jadwal.toISOString(), durasiMenit: durasiMenit, statuses: ["confirmed"] })) {
      return NextResponse.json({ error: "Tentor sudah terjadwal pada waktu tersebut. Pilih jam lain." }, { status: 409 });
    }
    if (await findOverlap({ field: "student_id", value: session.user.id, startISO: jadwal.toISOString(), durasiMenit: durasiMenit, statuses: ["pending", "confirmed"] })) {
      return NextResponse.json({ error: "Kamu sudah punya booking di waktu yang bertabrakan." }, { status: 409 });
    }

    const bookingId = `b${Date.now()}`;
    const paymentId = `p${Date.now()}`;

    await db.transaction(async (tx) => {
      await tx.prepare(`
      INSERT INTO bookings (id, student_id, tutor_id, mapel, jenjang, session_type, tanggal, durasi, harga, kebutuhan, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        bookingId,
        session.user.id,
        tutorId,
        mapel,
        jenjang,
        sessionType || "online",
        jadwal.toISOString(),
        durasiMenit,
        harga,
        kebutuhan || "",
        "pending",
        new Date().toISOString()
      );

      await tx.prepare(`
      INSERT INTO payments (id, booking_id, amount, method, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(paymentId, bookingId, harga, "transfer", "pending", new Date().toISOString());
    });

    await notify(await tutorUserId(tutorId), "Permintaan booking baru", `${session.user.name ?? "Siswa"} meminta sesi ${mapel}.`, "/tutor/bookings");

    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(bookingId);

    return NextResponse.json(booking);
  } catch (error) {
    console.error("[booking create]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let bookings: unknown[];
    if (session.user.role === "student") {
      bookings = await db.prepare(`
        SELECT b.*, 
               u.name as "studentNama", u.email as "studentEmail",
               t.nama as "tutorNama", t.gelar as "tutorGelar",
               p.amount as "paymentAmount", p.status as "paymentStatus"
        FROM bookings b
        LEFT JOIN users u ON b.student_id = u.id
        LEFT JOIN tutors t ON b.tutor_id = t.id
        LEFT JOIN payments p ON b.id = p.booking_id
        WHERE b.student_id = ?
        ORDER BY b.created_at DESC
      `).all(session.user.id);
    } else if (session.user.role === "tutor") {
      const tutor = await db.prepare("SELECT * FROM tutors WHERE user_id = ?").get(session.user.id) as Row;
      if (tutor) {
        bookings = await db.prepare(`
          SELECT b.*, 
                 u.name as "studentNama", u.email as "studentEmail",
                 t.nama as "tutorNama", t.gelar as "tutorGelar",
                 p.amount as "paymentAmount", p.status as "paymentStatus"
          FROM bookings b
          LEFT JOIN users u ON b.student_id = u.id
          LEFT JOIN tutors t ON b.tutor_id = t.id
          LEFT JOIN payments p ON b.id = p.booking_id
          WHERE b.tutor_id = ?
          ORDER BY b.created_at DESC
        `).all(tutor.id);
      } else {
        bookings = [];
      }
    } else {
      bookings = await db.prepare(`
        SELECT b.*, 
               u.name as "studentNama", u.email as "studentEmail",
               t.nama as "tutorNama", t.gelar as "tutorGelar",
               p.amount as "paymentAmount", p.status as "paymentStatus"
        FROM bookings b
        LEFT JOIN users u ON b.student_id = u.id
        LEFT JOIN tutors t ON b.tutor_id = t.id
        LEFT JOIN payments p ON b.id = p.booking_id
        ORDER BY b.created_at DESC
      `).all();
    }

    return NextResponse.json(bookings);
  } catch (error) {
    console.error("[booking get]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
