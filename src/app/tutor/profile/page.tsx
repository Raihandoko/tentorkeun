import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Container } from "@/components/ui";
import { db } from "@/lib/db";
import { TutorProfileForm } from "@/components/tutor-profile-form";

export const dynamic = "force-dynamic";

function list(v: unknown): string[] {
  try {
    const x = JSON.parse(String(v ?? "[]"));
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}

export default async function TutorProfilePage() {
  const session = await auth();
  if (!session || session.user.role !== "tutor") redirect("/");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = db.prepare("SELECT * FROM tutors WHERE user_id = ?").get(session.user.id) as any;
  if (!t) {
    return (
      <section className="py-12">
        <Container>
          <p className="text-muted">Profil tentor tidak ditemukan</p>
        </Container>
      </section>
    );
  }

  const statusLabel =
    t.status === "approved" ? "Disetujui, tampil di katalog" :
    t.status === "rejected" ? "Ditolak, perbarui profil lalu simpan untuk diajukan ulang" :
    "Menunggu persetujuan admin";

  return (
    <section className="py-12">
      <Container>
        <h1 className="font-display text-3xl font-semibold text-ink mb-2">Profil Saya</h1>
        <p className="text-muted mb-2">{t.nama}</p>
        <p className="mb-8 text-sm">
          <span className={`px-2 py-1 rounded text-xs font-semibold ${
            t.status === "approved" ? "bg-lulus-soft text-lulus" :
            t.status === "rejected" ? "bg-koreksi-soft text-koreksi" :
            "bg-peringatan-soft text-peringatan"
          }`}>{statusLabel}</span>
          <span className="ml-3 text-muted">Rating {t.rating} / 5 · {t.ulasan_count} ulasan</span>
        </p>
        <div className="max-w-3xl">
          <TutorProfileForm
            initial={{
              gelar: t.gelar ?? "", gender: t.gender ?? "P", kota: t.kota ?? "", bio: t.bio ?? "",
              mapel: list(t.mapel), jenjang: list(t.jenjang), hargaPerSesi: t.harga_per_sesi ?? 0,
              hargaMin: t.harga_min ?? 0, hargaMax: t.harga_max ?? 0, sesiTersedia: list(t.sesi_tersedia),
              pengalamanTahun: t.pengalaman_tahun ?? 0, sertifikasiABK: t.sertifikasi_abk === 1,
              kondisiKhusus: list(t.kondisi_khusus), jadwal: list(t.jadwal), keahlian: list(t.keahlian),
              cvUrl: t.cv_url ?? "", portofolioUrl: t.portofolio_url ?? "",
            }}
          />
        </div>
      </Container>
    </section>
  );
}
