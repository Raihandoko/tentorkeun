import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, Star, Users } from "lucide-react";
import { getApprovedTutor } from "@/lib/tutors-db";
import { formatHarga } from "@/lib/format";
import { Avatar } from "@/components/tutor-card";
import { Badge, Card, Container } from "@/components/ui";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { BookingForm } from "@/components/booking-form";
import { ReviewForm } from "@/components/review-form";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const tutor = await getApprovedTutor(id);
  if (!tutor) return { title: "Tentor tidak ditemukan" };
  return { title: `${tutor.nama}, tentor ${tutor.mapel[0]}` };
}

export default async function TutorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tutor = await getApprovedTutor(id);
  if (!tutor) notFound();

  const reviews = await db
    .prepare(
      `SELECT r.id, r.rating, r.komentar, u.name AS nama FROM reviews r
       JOIN users u ON r.student_id = u.id WHERE r.tutor_id = ? ORDER BY r.created_at DESC LIMIT 10`,
    )
    .all(tutor.id) as { id: string; rating: number; komentar: string; nama: string }[];

  const session = await auth();
  const isStudent = session?.user.role === "student";
  let canReview = false;
  let myRating: number | null = null;
  if (isStudent && session) {
    const done = await db
      .prepare("SELECT 1 FROM bookings WHERE tutor_id = ? AND student_id = ? AND status = 'completed' LIMIT 1")
      .get(tutor.id, session.user.id);
    const mine = await db
      .prepare("SELECT rating FROM reviews WHERE tutor_id = ? AND student_id = ?")
      .get(tutor.id, session.user.id) as { rating: number } | undefined;
    myRating = mine?.rating ?? null;
    canReview = Boolean(done) && !mine;
  }

  const teksPrefill = encodeURIComponent(
    `Saya sedang mencari tentor ${tutor.mapel[0]} untuk jenjang ${tutor.jenjang[0]}, seperti profil ${tutor.nama} yang ada di katalog TentorKeun.`,
  );

  return (
    <Container className="py-14 sm:py-20">
      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <Link href="/tentor" className="text-sm font-medium text-muted transition hover:text-ink">
            ← Kembali ke katalog
          </Link>

          <div className="mt-5 flex items-start gap-5">
            <Avatar nama={tutor.nama} size={64} />
            <div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">{tutor.nama}</h1>
              <p className="mt-1 text-muted">{tutor.gelar}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                <span className="inline-flex items-center gap-1">
                  <Star size={14} className="fill-peringatan text-peringatan" aria-hidden /> {tutor.rating.toFixed(1)}
                  <span className="text-xs">({tutor.ulasanCount} ulasan)</span>
                </span>
                <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden /> {tutor.kota}</span>
                <span className="inline-flex items-center gap-1"><Users size={13} aria-hidden /> {tutor.pengalamanTahun} tahun mengajar</span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-1.5">
            {tutor.mapel.map((m) => <Badge key={m} tone="neutral">{m}</Badge>)}
            {tutor.sertifikasiABK && <Badge tone="accent">Sertifikasi ABK</Badge>}
          </div>

          <Card className="mt-8">
            <p className="eyebrow">Tentang</p>
            <p className="mt-3 leading-relaxed text-ink">{tutor.bio}</p>
            <p className="eyebrow mt-6 block">Cara mengajar</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {tutor.keahlian.map((k) => <Badge key={k} tone="accent">{k}</Badge>)}
            </div>
            <p className="eyebrow mt-6 block">Jadwal ketersediaan</p>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink">
              <CalendarDays size={15} className="text-muted" aria-hidden />
              {tutor.jadwal.join(" · ")}
            </p>
            {tutor.sertifikasiABK && (
              <>
                <p className="eyebrow mt-6 block">Dukungan kebutuhan khusus</p>
                <p className="mt-3 text-sm text-ink">
                  Berpengalaman dengan: {tutor.kondisiKhusus.join(", ")}
                </p>
              </>
            )}
          </Card>

          {canReview && (
            <Card className="mt-6">
              <p className="eyebrow">Beri rating</p>
              <p className="mt-2 text-sm text-muted">Kamu sudah belajar dengan {tutor.nama}. Bagikan pengalamanmu.</p>
              <div className="mt-4">
                <ReviewForm tutorId={tutor.id} tutorNama={tutor.nama} />
              </div>
            </Card>
          )}
          {myRating !== null && (
            <p className="mt-6 text-sm text-muted">Ulasanmu sudah terkirim ({myRating}/5).</p>
          )}

          <Card className="mt-6">
            <p className="eyebrow">Ulasan siswa</p>
            {reviews.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Belum ada ulasan.</p>
            ) : (
              <ul className="mt-3 space-y-4">
                {reviews.map((r) => (
                  <li key={r.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                      {r.nama.split(" ")[0]}
                      <span className="inline-flex items-center gap-0.5 text-xs font-normal text-muted">
                        <Star size={12} aria-hidden /> {r.rating}/5
                      </span>
                    </p>
                    {r.komentar ? <p className="mt-1 text-sm text-ink">{r.komentar}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="h-fit lg:sticky lg:top-24">
          <Card>
            <p className="eyebrow">Tarif & jenis sesi</p>
            <div className="mt-3 flex items-end justify-between">
              <span className="font-display text-3xl font-semibold text-ink">{formatHarga(tutor.hargaPerSesi)}</span>
              <span className="text-sm text-muted">/ 60 menit</span>
            </div>
            <p className="mt-1 text-xs text-muted">
              Kisaran {formatHarga(tutor.hargaMin)}–{formatHarga(tutor.hargaMax)}
            </p>
            <div className="mt-4 flex gap-2">
              {tutor.sesiTersedia.map((s) => (
                <Badge key={s} tone={s === "online" ? "accent" : "neutral"}>{s === "online" ? "Online / daring" : "Offline / tatap muka"}</Badge>
              ))}
            </div>

            {isStudent ? (
              <div className="mt-6">
                <details className="group">
                  <summary className="block w-full cursor-pointer rounded-md bg-accent px-4 py-3 text-center text-sm font-semibold text-accent-ink transition hover:opacity-90">
                    Pesan Sesi Sekarang
                  </summary>
                  <div className="mt-4 rounded-md border border-line bg-paper p-4">
                    <BookingForm
                      tutorId={tutor.id}
                      tutorNama={tutor.nama}
                      tutorMapel={tutor.mapel}
                      tutorJenjang={tutor.jenjang}
                      tutorHarga={tutor.hargaPerSesi}
                      tutorSesi={tutor.sesiTersedia}
                    />
                  </div>
                </details>
              </div>
            ) : (
              <>
                <Link
                  href={session ? `/ajukan?teks=${teksPrefill}` : "/auth/login"}
                  className="mt-6 block w-full rounded-md bg-accent px-4 py-3 text-center text-sm font-semibold text-accent-ink transition hover:opacity-90"
                >
                  {session ? "Pesan sesi uji coba" : "Login untuk pesan"}
                </Link>
                <Link
                  href={`/ajukan`}
                  className="mt-2 block w-full rounded-md border border-ink/25 px-4 py-3 text-center text-sm font-semibold text-ink transition hover:border-ink/50"
                >
                  Cari tentor untuk kebutuhan lain
                </Link>
              </>
            )}

            <p className="mt-4 rounded-md border border-line bg-paper p-3 text-xs leading-relaxed text-muted">
              Tentor ini sudah lolos verifikasi dokumen TentorKeun. Kecocokan final tetap
              diminta lewat sesi uji coba pertama.
            </p>
          </Card>
        </aside>
      </div>
    </Container>
  );
}
