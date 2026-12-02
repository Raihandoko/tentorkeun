import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Container } from "@/components/ui";
import { db } from "@/lib/db";
import Link from "next/link";
import type { Row } from "@/lib/types";

export default async function TutorSessionsPage() {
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

  const sessions = await db.prepare(`
    SELECT s.*, u.name as student_name, r.id as report_id
    FROM sessions s
    LEFT JOIN users u ON s.student_id = u.id
    LEFT JOIN reports r ON r.session_id = s.id
    WHERE s.tutor_id = ?
    ORDER BY s.tanggal DESC
  `).all(tutorProfile.id) as Row[];

  return (
    <section className="py-12">
      <Container>
        <h1 className="font-display text-3xl font-semibold text-ink mb-2">Riwayat Sesi</h1>
        <p className="text-muted mb-8">Sesi mengajar yang sudah selesai</p>

        {sessions.length === 0 ? (
          <p className="text-muted">Belum ada sesi selesai</p>
        ) : (
          <div className="space-y-4">
            {sessions.map((s) => (
              <div key={s.id} className="bg-card border border-line rounded-xl p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="font-semibold text-ink">{s.student_name}</h3>
                    <p className="text-sm text-muted">
                      {new Date(s.tanggal).toLocaleDateString("id-ID")} • {s.durasi} menit
                    </p>
                    {s.catatan && (
                      <p className="text-sm text-muted mt-2">Catatan: {s.catatan.slice(0, 150)}{s.catatan.length > 150 ? "..." : ""}</p>
                    )}
                    <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
                      {s.report_id && <p className="text-xs font-semibold text-accent">✓ Laporan sudah dibuat</p>}
                      <Link href={`/lapor?sessionId=${s.id}`} className="text-xs font-semibold text-accent hover:underline">
                        {s.report_id ? "Buat ulang laporan" : "Buat laporan"}
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}
