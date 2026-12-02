import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Container } from "@/components/ui";
import { db } from "@/lib/db";
import { expireStaleBookings } from "@/lib/maintenance";
import Link from "next/link";
import { BookingActions } from "@/components/booking-actions";
import type { Row } from "@/lib/types";

export default async function TutorBookingsPage() {
  const session = await auth();
  if (!session || session.user.role !== "tutor") redirect("/");

  const tutorProfile = await db.prepare("SELECT * FROM tutors WHERE user_id = ?").get(session.user.id) as Row;

  if (!tutorProfile) {
    return (
      <section className="py-12">
        <Container>
          <p className="text-muted">Profil tentor tidak ditemukan</p>
        </Container>
      </section>
    );
  }

  await expireStaleBookings();

  const bookings = await db.prepare(`
    SELECT b.*, u.name as student_name
    FROM bookings b
    LEFT JOIN users u ON b.student_id = u.id
    WHERE b.tutor_id = ?
    ORDER BY b.tanggal DESC
  `).all(tutorProfile.id) as Row[];

  return (
    <section className="py-12">
      <Container>
        <h1 className="font-display text-3xl font-semibold text-ink mb-2">Jadwal Saya</h1>
        <p className="text-muted mb-8">Booking & schedule mengajar</p>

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
                    </div>
                    <h3 className="font-semibold text-ink">{b.student_name}</h3>
                    <p className="text-sm text-muted">{b.mapel} • {b.jenjang}</p>
                    <p className="text-sm text-muted">
                      {new Date(b.tanggal).toLocaleDateString("id-ID", { 
                        weekday: "long", 
                        day: "numeric", 
                        month: "long" 
                      })} • {b.durasi} menit • {b.session_type}
                    </p>
                    {b.kebutuhan && (
                      <p className="text-sm text-muted mt-2 italic">&ldquo;{b.kebutuhan}&rdquo;</p>
                    )}
                  </div>
                  {b.status === "pending" && (
                    <BookingActions bookingId={b.id} actions={["confirm", "cancel"]} cancelLabel="Tolak" />
                  )}
                  {b.status === "confirmed" && (
                    <Link
                      href={`/tutor/sessions/new?bookingId=${b.id}`}
                      className="px-4 py-2 bg-accent text-accent-ink text-sm font-semibold rounded-md hover:opacity-90"
                    >
                      Input Sesi
                    </Link>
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
