import { db } from "@/lib/db";

type Row = { id: string; tanggal: string; durasi: number };

/**
 * Mengembalikan booking yang jadwalnya bertumpuk dengan rentang [mulai, mulai + durasi).
 * `field` menentukan siapa yang dicek (tentor atau siswa), `statuses` status yang dianggap memblokir.
 */
export async function findOverlap(opts: {
  field: "tutor_id" | "student_id";
  value: string;
  startISO: string;
  durasiMenit: number;
  statuses: string[];
  excludeId?: string;
}): Promise<Row | undefined> {
  const start = new Date(opts.startISO).getTime();
  const end = start + opts.durasiMenit * 60_000;
  const marks = opts.statuses.map(() => "?").join(",");
  const rows = (await db
    .prepare(
      `SELECT id, tanggal, durasi FROM bookings
       WHERE ${opts.field} = ? AND status IN (${marks}) AND id != ?`,
    )
    .all(opts.value, ...opts.statuses, opts.excludeId ?? "")) as Row[];

  return rows.find((r) => {
    const s = new Date(r.tanggal).getTime();
    const e = s + Number(r.durasi) * 60_000;
    return s < end && start < e;
  });
}
