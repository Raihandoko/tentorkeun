import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Container } from "@/components/ui";
import { db } from "@/lib/db";
import { expireStaleBookings } from "@/lib/maintenance";
import { format } from "@/lib/format";
import { PaymentActions } from "@/components/payment-actions";
import type { Row } from "@/lib/types";

export default async function AdminBookingsPage() {
  const session = await auth();
  if (!session || session.user.role !== "admin") redirect("/");

  await expireStaleBookings();

  const bookings = await db.prepare(`
    SELECT b.*, 
           s.name as student_name,
           t.nama as tutor_nama,
           p.status as payment_status,
           p.id as payment_id,
           p.bukti as payment_bukti
    FROM bookings b
    LEFT JOIN users s ON b.student_id = s.id
    LEFT JOIN tutors t ON b.tutor_id = t.id
    LEFT JOIN payments p ON b.id = p.booking_id
    ORDER BY b.created_at DESC
  `).all() as Row[];

  return (
    <section className="py-12">
      <Container>
        <h1 className="font-display text-3xl font-semibold text-ink mb-2">Kelola Booking</h1>
        <p className="text-muted mb-8">Monitor booking dan konfirmasi pembayaran</p>

        {bookings.length === 0 ? (
          <p className="text-muted">Belum ada booking</p>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => (
              <div key={b.id} className="bg-card border border-line rounded-xl p-6">
                <div className="flex items-start justify-between gap-4">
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
                      {b.payment_status && (
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${
                          b.payment_status === "paid" ? "bg-lulus-soft text-lulus" :
                          b.payment_status === "failed" ? "bg-koreksi-soft text-koreksi" :
                          "bg-ink/10 text-ink/80"
                        }`}>
                          {b.payment_status}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-ink">{b.student_name} → {b.tutor_nama}</p>
                    <p className="text-sm text-muted">{b.mapel} • {b.jenjang} • {b.session_type}</p>
                    <p className="text-sm text-muted">Tanggal: {new Date(b.tanggal).toLocaleDateString("id-ID")} • {b.durasi} menit</p>
                    <p className="text-sm font-semibold text-accent mt-1">Rp {format.rupiah(b.harga)}</p>
                    {b.payment_status && (
                      <p className="text-xs text-muted mt-1">
                        Pembayaran: {b.payment_status}{b.payment_bukti ? ` • bukti: ${b.payment_bukti}` : " • belum ada bukti"}
                      </p>
                    )}
                  </div>
                  {b.payment_id && b.payment_status === "pending" && b.status !== "cancelled" && (
                    <PaymentActions paymentId={b.payment_id} />
                  )}
                  {b.payment_id && b.payment_status === "refund_pending" && (
                    <PaymentActions paymentId={b.payment_id} mode="refund" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}
