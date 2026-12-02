import { db } from "@/lib/db";
import { notify } from "@/lib/notify";

type Row = { id: string; student_id: string; mapel: string; tanggal: string };

/**
 * Booking berstatus pending yang jadwalnya sudah lewat otomatis dibatalkan
 * (beserta pembayaran pending-nya). Dipanggil saat halaman booking dibuka.
 */
export async function expireStaleBookings(): Promise<number> {
  const now = Date.now();
  const stale = ((await db.prepare("SELECT id, student_id, mapel, tanggal FROM bookings WHERE status = 'pending'").all()) as Row[]).filter(
    (b) => new Date(b.tanggal).getTime() < now,
  );
  if (stale.length === 0) return 0;
  await db.transaction(async (tx) => {
    for (const b of stale) {
      await tx.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'pending'").run(b.id);
      await tx.prepare("UPDATE payments SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'").run(b.id);
    }
  });
  // Notifikasi dikirim setelah transaksi selesai (memakai koneksi terpisah).
  for (const b of stale) {
    await notify(b.student_id, "Booking kedaluwarsa", `Booking ${b.mapel} dibatalkan karena tidak dikonfirmasi sebelum jadwal.`, "/student/bookings");
  }
  return stale.length;
}
