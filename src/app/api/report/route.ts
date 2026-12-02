import { NextResponse } from "next/server";
import { generateReport } from "@/lib/ai";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session || (session.user.role !== "tutor" && session.user.role !== "admin")) {
      return NextResponse.json({ error: "Hanya tentor yang dapat membuat laporan" }, { status: 403 });
    }
    const body = (await req.json()) as {
      sessionId?: string;
      catatan?: string;
      mapel?: string;
      jenjang?: string;
      namaSiswa?: string;
      namaTentor?: string;
    };
    const catatan = (body.catatan ?? "").trim();
    if (catatan.length < 20) {
      return NextResponse.json(
        { error: "Catatan sesi masih terlalu pendek. Ceritakan apa yang terjadi di sesi." },
        { status: 400 },
      );
    }
    const result = await generateReport({
      catatan,
      mapel: (body.mapel ?? "Matematika").trim(),
      jenjang: (body.jenjang ?? "SD").trim(),
      namaSiswa: (body.namaSiswa ?? "siswa").trim(),
      namaTentor: (body.namaTentor ?? "tentor").trim(),
    });

    // Jika terkait sesi milik tentor ini, simpan ke tabel reports (satu laporan per sesi).
    let reportId: string | null = null;
    if (body.sessionId) {
      const sess = await db.prepare(
        "SELECT s.id FROM sessions s JOIN tutors t ON s.tutor_id = t.id WHERE s.id = ? AND (t.user_id = ? OR ? = 'admin')",
      ).get(body.sessionId, session.user.id, session.user.role);
      if (!sess) return NextResponse.json({ error: "Sesi tidak ditemukan" }, { status: 404 });
      const old = await db.prepare("SELECT id FROM reports WHERE session_id = ?").get(body.sessionId) as { id: string } | undefined;
      reportId = old?.id ?? `rp${Date.now()}`;
      const vals = [
        result.judul, result.ringkasan, JSON.stringify(result.capaian), JSON.stringify(result.perluPerhatian),
        JSON.stringify(result.materiDibahas), JSON.stringify(result.rekomendasi), result.penilaian, result.tren,
      ];
      if (old) {
        await db.prepare(
          "UPDATE reports SET judul=?, ringkasan=?, capaian=?, perlu_perhatian=?, materi_dibahas=?, rekomendasi=?, penilaian=?, tren=? WHERE id=?",
        ).run(...vals, reportId);
      } else {
        await db.prepare(
          "INSERT INTO reports (id, session_id, judul, ringkasan, capaian, perlu_perhatian, materi_dibahas, rekomendasi, penilaian, tren, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        ).run(reportId, body.sessionId, ...vals, new Date().toISOString());
        const stu = await db.prepare("SELECT student_id FROM sessions WHERE id = ?").get(body.sessionId) as { student_id: string } | undefined;
        await notify(stu?.student_id, "Laporan perkembangan baru", result.judul, "/student/reports");
      }
    }
    return NextResponse.json({ ...result, saved: !!reportId });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Gagal membuat laporan." }, { status: 500 });
  }
}