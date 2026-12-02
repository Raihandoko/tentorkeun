import { NextResponse } from "next/server";
import { getApprovedTutor } from "@/lib/tutors-db";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const tutor = await getApprovedTutor(id);
  if (!tutor) {
    return NextResponse.json({ error: "Tentor tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json(tutor);
}
