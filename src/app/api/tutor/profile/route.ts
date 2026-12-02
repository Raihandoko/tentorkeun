import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

const JENJANG = ["TK", "SD", "SMP", "SMA", "Mahasiswa", "Umum"];
const SESI = ["online", "offline"];
const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

const strList = (v: unknown, allowed?: string[]): string[] => {
  if (!Array.isArray(v)) return [];
  const out = v.map((x) => String(x).trim()).filter(Boolean).slice(0, 30);
  return allowed ? out.filter((x) => allowed.includes(x)) : out;
};
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const num = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));

export async function PATCH(req: Request) {
  try {
    const session = await auth();
    if (!session || session.user.role !== "tutor") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const tutor = await db.prepare("SELECT id, status FROM tutors WHERE user_id = ?").get(session.user.id) as
      | { id: string; status: string }
      | undefined;
    if (!tutor) return NextResponse.json({ error: "Profil tentor tidak ditemukan" }, { status: 404 });

    const b = await req.json();
    const gelar = text(b.gelar, 150);
    const kota = text(b.kota, 80);
    const mapel = strList(b.mapel);
    const jenjang = strList(b.jenjang, JENJANG);
    const sesi = strList(b.sesiTersedia, SESI);
    const hargaPerSesi = num(b.hargaPerSesi);
    if (!gelar || !kota || mapel.length === 0 || jenjang.length === 0 || sesi.length === 0 || hargaPerSesi < 10000) {
      return NextResponse.json(
        { error: "Lengkapi gelar, kota, mapel, jenjang, jenis sesi, dan tarif (minimal Rp10.000)." },
        { status: 400 },
      );
    }
    const hargaMin = Math.min(num(b.hargaMin) || hargaPerSesi, hargaPerSesi);
    const hargaMax = Math.max(num(b.hargaMax) || hargaPerSesi, hargaPerSesi);
    const abk = b.sertifikasiABK ? 1 : 0;

    // Profil yang pernah ditolak kembali ke antrean saat diperbarui.
    const status = tutor.status === "rejected" ? "pending" : tutor.status;

    await db.prepare(
      `UPDATE tutors SET gelar=?, gender=?, kota=?, bio=?, mapel=?, jenjang=?, harga_per_sesi=?, harga_min=?, harga_max=?,
         sesi_tersedia=?, pengalaman_tahun=?, sertifikasi_abk=?, kondisi_khusus=?, jadwal=?, keahlian=?, cv_url=?, portofolio_url=?, status=?
       WHERE id=?`,
    ).run(
      gelar, b.gender === "L" ? "L" : "P", kota, text(b.bio, 1500), JSON.stringify(mapel), JSON.stringify(jenjang),
      hargaPerSesi, hargaMin, hargaMax, JSON.stringify(sesi), Math.min(num(b.pengalamanTahun), 60), abk,
      JSON.stringify(abk ? strList(b.kondisiKhusus) : []), JSON.stringify(strList(b.jadwal, HARI)),
      JSON.stringify(strList(b.keahlian)), text(b.cvUrl, 500) || null, text(b.portofolioUrl, 500) || null, status, tutor.id,
    );
    return NextResponse.json({ ok: true, status });
  } catch (error) {
    console.error("[tutor profile]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
