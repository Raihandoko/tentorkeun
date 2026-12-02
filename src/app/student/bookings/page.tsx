import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Container } from "@/components/ui";
import { db } from "@/lib/db";
import { expireStaleBookings } from "@/lib/maintenance";
import { format } from "@/lib/format";
import Link from "next/link";
import { ReviewForm } from "@/components/review-form";
import { BookingActions } from "@/components/booking-actions";
import { PaymentProofForm } from "@/components/payment-proof-form";
import type { Row } from "@/lib/types";

export default async function StudentBookingsPage() {
  const session = await auth();
  if (!session || session.user.role !== "student") redirect("/");

  await expireStaleBookings();

  const bookings = await db.prepare(`
    SELECT b.*, 
           t.nama as tutor_nama,
           t.gelar as tutor_gelar,
           p.status as payment_status,
           p.id as payment_id,
           p.bukti as payment_bukti,
           (SELECT rating FROM reviews r WHERE r.tutor_id = b.tutor_id AND r.student_id = b.student_id) as my_rating
    FROM bookings b
    LEFT JOIN tutors t ON b.tutor_id = t.id
    LEFT JOIN payments p ON b.id = p.booking_id
    WHERE b.student_id = ?
    ORDER BY b.created_at DESC
  `).all(session.user.id) as Row[];

  return (
    <section className="py-12">
      <Container>
        <h1 className="font-display text-3xl font-semibold text-ink mb-2">Booking Saya</h1>
        <p className="text-muted mb-8">Riwayat & jadwal belajar</p>

        {bookings.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-muted mb-4">Belum ada booking</p>
            <Link href="/ajukan" className="inline-block px-5 py-3 bg-accent text-accent-ink font-semibold rounded-md hover:opacity-90">
              Cari Tentor Sekarang
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => (
              <div key={b.id} className="bg-card border border-line rounded-xl p-6">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        b.status === "confirmed" ? "bg-lulus-soft text-lulus" :
                        b.status === "completed" ? "bg-accent-soft text-accent" :
                        b.status === "cancelled" ? "bg-koreksi-soft text-koreksi" :
                        "bg-peringatan-soft text-peringatan"
                      }`}>
                        {b.status}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-ink">{b.tutor_nama}</h3>
                    <p className="text-sm text-muted">{b.tutor_gelar}</p>
                    <p className="text-sm text-muted mt-2">
                      {b.mapel} • {b.jenjang} • {b.session_type}
                    </p>
                    <p className="text-sm text-muted">
                      {new Date(b.tanggal).toLocaleDateString("id-ID", { 
                        weekday: "long", 
                        day: "numeric", 
                        month: "long", 
                        year: "numeric" 
                      })} • {b.durasi} menit
                    </p>
                    <p className="text-sm font-semibold text-accent mt-1">Rp {format.rupiah(b.harga)}</p>
                    {b.payment_status && (
                      <p className="text-xs text-muted mt-1">
                        Pembayaran:{" "}
                        {b.payment_status === "paid" ? "sudah dikonfirmasi"
                          : b.payment_status === "failed" ? "ditolak"
                          : b.payment_status === "cancelled" ? "dibatalkan"
                          : b.payment_status === "refund_pending" ? "menunggu pengembalian dana"
                          : b.payment_status === "refunded" ? "dana sudah dikembalikan"
                          : b.payment_bukti ? "bukti terkirim, menunggu konfirmasi admin"
                          : "belum dibayar"}
                      </p>
                    )}
                    {b.payment_status === "pending" && !b.payment_bukti && b.status !== "cancelled" && (
                      <PaymentProofForm paymentId={b.payment_id} info={process.env.PAYMENT_INFO} />
                    )}
                  </div>
                  {(b.status === "pending" || b.status === "confirmed") && (
                    <BookingActions bookingId={b.id} actions={["cancel"]} cancelLabel="Batalkan" />
                  )}
                </div>
                
                {b.status === "completed" && b.my_rating ? (
                  <p className="mt-4 text-sm text-muted">Ulasanmu untuk tentor ini sudah terkirim ({b.my_rating}/5). Terima kasih!</p>
                ) : null}
                {b.status === "completed" && !b.my_rating && (
                  <details className="mt-4" open>
                    <summary className="cursor-pointer text-sm font-semibold text-accent hover:underline">
                      Beri rating & ulasan untuk {b.tutor_nama}
                    </summary>
                    <div className="mt-4">
                      <ReviewForm tutorId={b.tutor_id} tutorNama={b.tutor_nama} bookingId={b.id} />
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}
