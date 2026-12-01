import { db } from "@/lib/db";
import type { Tutor } from "@/lib/types";

function arr(v: unknown): string[] {
  try {
    const x = JSON.parse(String(v ?? "[]"));
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function rowToTutor(t: any): Tutor {
  return {
    id: t.id,
    nama: t.nama,
    gelar: t.gelar,
    gender: t.gender,
    kota: t.kota,
    bio: t.bio ?? "",
    mapel: arr(t.mapel),
    jenjang: arr(t.jenjang) as Tutor["jenjang"],
    hargaPerSesi: t.harga_per_sesi, // rupiah penuh
    hargaMin: t.harga_min,
    hargaMax: t.harga_max,
    sesiTersedia: arr(t.sesi_tersedia) as Tutor["sesiTersedia"],
    rating: t.rating ?? 0,
    ulasanCount: t.ulasan_count ?? 0,
    pengalamanTahun: t.pengalaman_tahun ?? 0,
    sertifikasiABK: t.sertifikasi_abk === 1,
    kondisiKhusus: arr(t.kondisi_khusus) as Tutor["kondisiKhusus"],
    jadwal: arr(t.jadwal),
    keahlian: arr(t.keahlian),
  };
}

export function getApprovedTutor(id: string): Tutor | null {
  const row = db.prepare("SELECT * FROM tutors WHERE id = ? AND status = 'approved'").get(id);
  return row ? rowToTutor(row) : null;
}

export function getApprovedTutors(): Tutor[] {
  return (db.prepare("SELECT * FROM tutors WHERE status = 'approved'").all() as unknown[]).map(rowToTutor);
}
