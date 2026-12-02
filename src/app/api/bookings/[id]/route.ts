import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { findOverlap } from "@/lib/booking-conflict";
import { notify, notifyAdmins, tutorUserId } from "@/lib/notify";
import type { Row } from "@/lib/types";

type Action = "confirm" | "cancel";

const NEXT_STATUS: Record<Action, string> = {
  confirm: "confirmed",
  cancel: "cancelled",
};

// Status asal yang boleh dipakai untuk tiap aksi.
const ALLOWED_FROM: Record<Action, string[]> = {
  confirm: ["pending"],
  cancel: ["pending", "confirmed"],
};

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    const action = body.action as Action | undefined;

    if (action !== "confirm" && action !== "cancel") {
      return NextResponse.json({ error: "Aksi tidak valid" }, { status: 400 });
    }

    const booking = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(id) as Row;
    if (!booking) {
      return NextResponse.json({ error: "Booking tidak ditemukan" }, { status: 404 });
    }

    const { role, id: userId } = session.user;

    if (role === "tutor") {
      const tutor = await db.prepare("SELECT id FROM tutors WHERE user_id = ?").get(userId) as Row;
      if (!tutor || tutor.id !== booking.tutor_id) {
        return NextResponse.json({ error: "Booking tidak ditemukan" }, { status: 404 });
      }
    } else if (role === "student") {
      // Siswa hanya boleh membatalkan booking miliknya sendiri.
      if (booking.student_id !== userId || action !== "cancel") {
        return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
      }
    } else if (role !== "admin") {
      return NextResponse.json({ error: "Tidak diizinkan" }, { status: 403 });
    }

    if (!ALLOWED_FROM[action].includes(booking.status)) {
      return NextResponse.json(
        { error: `Booking berstatus "${booking.status}" tidak bisa diubah dengan aksi ini` },
        { status: 409 },
      );
    }

    if (action === "confirm" && new Date(booking.tanggal).getTime() < Date.now()) {
      return NextResponse.json({ error: "Jadwal booking sudah lewat, tidak bisa diterima" }, { status: 409 });
    }

    // Saat menerima, pastikan tidak bentrok dengan sesi lain yang sudah terkonfirmasi.
    if (action === "confirm") {
      const clash = await findOverlap({
        field: "tutor_id",
        value: booking.tutor_id,
        startISO: booking.tanggal,
        durasiMenit: Number(booking.durasi),
        statuses: ["confirmed"],
        excludeId: id,
      });
      if (clash) {
        return NextResponse.json({ error: "Jadwal bentrok dengan sesi lain yang sudah dikonfirmasi" }, { status: 409 });
      }
    }

    // WHERE status = ? mencegah balapan dua permintaan sekaligus.
    const result = await db
      .prepare("UPDATE bookings SET status = ? WHERE id = ? AND status = ?")
      .run(NEXT_STATUS[action], id, booking.status);

    if (result.changes === 0) {
      return NextResponse.json({ error: "Status booking sudah berubah, muat ulang halaman" }, { status: 409 });
    }

    if (action === "cancel") {
      await db.prepare("UPDATE payments SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'").run(id);
      // Pembayaran yang sudah diterima perlu dikembalikan: tandai untuk ditindaklanjuti admin.
      const refunded = await db.prepare("UPDATE payments SET status = 'refund_pending' WHERE booking_id = ? AND status = 'paid'").run(id);
      if (refunded.changes > 0) {
        await notifyAdmins("Perlu refund", `Booking ${booking.mapel} dibatalkan setelah dibayar.`, "/admin/bookings");
      }
    }

    if (action === "confirm") {
      await notify(booking.student_id, "Booking diterima", `Sesi ${booking.mapel} dikonfirmasi tentor.`, "/student/bookings");
    } else if (role === "student") {
      await notify(await tutorUserId(booking.tutor_id), "Booking dibatalkan siswa", `Sesi ${booking.mapel} dibatalkan.`, "/tutor/bookings");
    } else {
      await notify(booking.student_id, "Booking ditolak/dibatalkan", `Sesi ${booking.mapel} tidak dapat dilaksanakan.`, "/student/bookings");
    }

    const updated = await db.prepare("SELECT * FROM bookings WHERE id = ?").get(id);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("[booking update]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
