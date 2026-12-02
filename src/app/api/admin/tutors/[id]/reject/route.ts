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

  const t = await db.prepare("SELECT user_id FROM tutors WHERE id = ?").get(id) as { user_id: string } | undefined;
  await db.prepare("UPDATE tutors SET status = ? WHERE id = ?").run("rejected", id);
  await notify(t?.user_id, "Profil perlu diperbaiki", "Profil ditolak. Perbarui profil lalu simpan untuk diajukan ulang.", "/tutor/profile");

  redirect("/admin/tutors");
}
