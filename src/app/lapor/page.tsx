import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReportForm } from "@/components/report-form";
import { Container } from "@/components/ui";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Laporan perkembangan" };
export const dynamic = "force-dynamic";

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ sessionId?: string }> }) {
  const session = await auth();
  if (!session) redirect("/auth/login?callbackUrl=/lapor");
  if (session.user.role !== "tutor" && session.user.role !== "admin") redirect("/");

  const { sessionId } = await searchParams;
  let defaults: { catatan: string; mapel: string; jenjang: string; namaSiswa: string; namaTentor: string } | undefined;
  if (sessionId) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = db.prepare(`
      SELECT s.catatan, b.mapel, b.jenjang, u.name AS siswa, t.nama AS tentor, t.user_id AS tutor_user
      FROM sessions s
      JOIN bookings b ON s.booking_id = b.id
      JOIN users u ON s.student_id = u.id
      JOIN tutors t ON s.tutor_id = t.id
      WHERE s.id = ?
    `).get(sessionId) as any;
    if (row && (row.tutor_user === session.user.id || session.user.role === "admin")) {
      defaults = { catatan: row.catatan ?? "", mapel: row.mapel, jenjang: row.jenjang, namaSiswa: row.siswa, namaTentor: row.tentor };
    }
  }

  return (
    <Container className="py-14 sm:py-20">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold text-ink sm:text-4xl">Catatan sesi jadi laporan untuk orang tua.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          Tentor cukup mengetik catatan atau merekam suara setelah sesi. Kami rapikan jadi laporan perkembangan yang jelas, netral, dan tidak bikin orang tua cemas.
        </p>
        {defaults ? (
          <p className="mt-3 text-sm text-accent">Laporan ini akan disimpan dan tampil di akun siswa.</p>
        ) : null}
      </div>

      <div className="mt-9">
        <ReportForm sessionId={defaults ? sessionId : undefined} defaults={defaults} />
      </div>
    </Container>
  );
}
