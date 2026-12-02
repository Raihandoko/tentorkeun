import { NextResponse } from "next/server";
import * as bcrypt from "bcrypt";
import { db, type Tx } from "@/lib/db";

/**
 * Akun tentor baru langsung dibuatkan profil `tutors` berstatus pending (kosong, diisi lewat
 * /tutor/profile). Admin baru bisa menyetujui setelah profilnya lengkap.
 */
async function createTutorProfile(tx: Tx, userId: string, nama: string) {
  await tx.prepare(
    `INSERT INTO tutors (id, user_id, nama, gelar, gender, kota, bio, mapel, jenjang,
       harga_per_sesi, harga_min, harga_max, sesi_tersedia, kondisi_khusus, jadwal, keahlian, status)
     VALUES (?, ?, ?, '', 'P', '', '', '[]', '[]', 0, 0, 0, '[]', '[]', '[]', '[]', 'pending')`,
  ).run("t-" + crypto.randomUUID().slice(0, 8), userId, nama);
}

export async function POST(req: Request) {
  try {
    const { name, email, password, phone, role } = await req.json();

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Data tidak lengkap" }, { status: 400 });
    }
    if (typeof password !== "string" || password.length < 6) {
      return NextResponse.json({ error: "Kata sandi minimal 6 karakter" }, { status: 400 });
    }

    // Hanya dua peran yang boleh dipilih sendiri; admin tidak pernah lewat sini.
    const safeRole = role === "tutor" ? "tutor" : "student";

    const exists = await db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (exists) {
      return NextResponse.json({ error: "Email sudah terdaftar" }, { status: 400 });
    }

    const hash = await bcrypt.hash(password, 10);
    const userId = "user-" + crypto.randomUUID();

    await db.transaction(async (tx) => {
      await tx.prepare("INSERT INTO users (id, email, name, password, role, phone) VALUES (?, ?, ?, ?, ?, ?)").run(
        userId, email, name, hash, safeRole, phone || null,
      );
      if (safeRole === "tutor") await createTutorProfile(tx, userId, name);
    });

    return NextResponse.json({ id: userId, email });
  } catch (error) {
    console.error("[register]", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
