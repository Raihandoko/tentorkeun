import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import { NextResponse } from "next/server";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const t = db.prepare("SELECT * FROM tutors WHERE id = ?").get(id) as any;
  if (!t) return NextResponse.json({ error: "Tentor tidak ditemukan" }, { status: 404 });
  let mapel: unknown[] = [];
  try { mapel = JSON.parse(t.mapel); } catch { /* kosong */ }
  if (!t.gelar || !t.kota || mapel.length === 0 || !(t.harga_per_sesi > 0)) {
    return NextResponse.json({ error: "Profil tentor belum lengkap (gelar, kota, mapel, tarif)." }, { status: 409 });
  }

  db.prepare("UPDATE tutors SET status = ? WHERE id = ?").run("approved", id);
  notify(t.user_id, "Profil disetujui", "Kamu sekarang tampil di katalog tentor.", "/tutor/profile");

  redirect("/admin/tutors");
}
