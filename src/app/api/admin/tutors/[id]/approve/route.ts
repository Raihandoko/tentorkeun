import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import { NextResponse } from "next/server";
import type { Row } from "@/lib/types";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const t = await db.prepare("SELECT * FROM tutors WHERE id = ?").get(id) as Row;
  if (!t) redirect("/admin/tutors?error=" + encodeURIComponent("Tentor tidak ditemukan."));
  let mapel: unknown[] = [];
  try { mapel = JSON.parse(t.mapel); } catch { /* kosong */ }
  if (!t.gelar || !t.kota || mapel.length === 0 || !(t.harga_per_sesi > 0)) {
    redirect("/admin/tutors?error=" + encodeURIComponent(`Profil ${t.nama ?? "tentor"} belum lengkap (gelar, kota, mapel, tarif). Minta tentor melengkapinya dulu.`));
  }

  await db.prepare("UPDATE tutors SET status = ? WHERE id = ?").run("approved", id);
  await notify(t.user_id, "Profil disetujui", "Kamu sekarang tampil di katalog tentor.", "/tutor/profile");

  redirect("/admin/tutors");
}
