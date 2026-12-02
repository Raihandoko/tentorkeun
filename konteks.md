# Konteks Serah-Terima: Migrasi TentorKeun ke Supabase (PostgreSQL)

Dokumen ini ditulis agar pekerjaan bisa dilanjutkan oleh AI atau orang lain tanpa mengulang diskusi.
Terakhir diperbarui: **2 Desember 2026**. Deadline penilaian pengguna: **sekitar Rabu 9 Desember 2026**.

## 1. Proyek dan pengguna

- **Proyek:** TentorKeun (web pencarian tentor, Next.js 16 App Router + React 19, NextAuth v5 beta, Tailwind 4).
- **Repo:** https://github.com/Raihandoko/tentorkeun , proyek lokal pengguna: `D:\project_web\tentorkeun` (Windows, PowerShell).
- **Bahasa:** pengguna berbahasa Indonesia; jawab dalam bahasa Indonesia.
- **Konteks penilaian:** tugas kuliah pemrograman web. Dosen juga pernah mengajar Sistem Basis Data, jadi desain database kemungkinan ditanyakan.
- **Kendala pengguna:** tidak punya kartu kredit, jadi hosting harus gratis tanpa kartu. Pengguna mudah salah mengetik perintah git; berikan perintah per langkah dengan nama file asli (jangan placeholder) dan jelaskan hasil yang diharapkan.
- **LLM:** Gemini `gemini-3.5-flash-lite` (free tier) lewat endpoint OpenAI-compatible (`LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`). Batas free tier yang terlihat di AI Studio: 15 RPM, 250 ribu TPM, 500 RPD. Tanpa `LLM_API_KEY` aplikasi memakai mode demo (mock).

## 2. Keputusan yang sudah diambil

1. Hosting dengan disk permanen butuh kartu (Fly.io) atau data sementara (Render Free). Karena pengguna tanpa kartu dan deadline masih 7 hari, dipilih **migrasi database ke Supabase (PostgreSQL)** sehingga data permanen dan aplikasi bisa di-host gratis di **Vercel**.
2. **Rencana cadangan:** bila migrasi bermasalah sampai Minggu 6 Des, pakai versi SQLite (branch `main`) di Render Free (data sementara) atau jalankan di laptop dengan tunnel. Jangan memaksakan migrasi setengah jadi di hari-hari terakhir.
3. Migrasi dikerjakan di branch **`feat/supabase`**, bukan `main`.
4. Kolom daftar (mapel, jenjang, jadwal, dst.) tetap JSON dalam TEXT. Normalisasi ke tabel terpisah adalah opsional dan hanya dikerjakan bila waktu tersisa (lihat bagian 8).

## 3. Yang sudah dikerjakan di branch `feat/supabase`

Strategi: lapisan kompatibilitas async agar perubahan di kode pemanggil minimal (kebanyakan hanya menambah `await`).

| Berkas | Perubahan |
|---|---|
| `src/lib/db.ts` | Diganti total: pool `pg`, antarmuka `db.prepare(sql).get/all/run` (async), `db.exec`, `db.transaction(async (tx) => ...)`. Placeholder `?` otomatis menjadi `$1..$n` (mengabaikan `?` dalam literal string). `COUNT(*)` bigint diparse menjadi number. SSL otomatis untuk host non-lokal (`rejectUnauthorized: false`), `sslmode` di URL dibuang karena menimpa opsi ssl. Pool dibuat malas (lazy), bisa diatur `DB_POOL_MAX`. |
| `scripts/schema.sql` | Skema PostgreSQL baru (8 tabel + indeks). Kolom waktu tetap TEXT (default `to_char(now() AT TIME ZONE 'utc', ...)`). `rating` bertipe `DOUBLE PRECISION`. Kolom `payments.bukti` dan tabel `notifications` sudah masuk skema (tidak ada lagi migrasi runtime). **RLS diaktifkan tanpa policy** pada semua tabel agar anon key Supabase tidak bisa membaca data (aplikasi memakai koneksi server yang melewati RLS). |
| `scripts/setup-db.js` | Membuat tabel dari `schema.sql` dan seed (16 tentor, 1 admin, 1 siswa) dengan `ON CONFLICT DO NOTHING` sehingga aman dijalankan berulang. Membaca `DATABASE_URL` dari lingkungan atau `.env.local`. Password akun contoh bisa diganti lewat `SEED_ADMIN_PASSWORD`, `SEED_STUDENT_PASSWORD`, `SEED_TUTOR_PASSWORD` (default: `admin123`, `student123`, `tutor123`). |
| `src/lib/notify.ts`, `booking-conflict.ts`, `tutors-db.ts`, `maintenance.ts` | Semua fungsi menjadi `async`. `notifyAdmins` memakai `for...of` (bukan `forEach`). `expireStaleBookings` memakai transaksi lalu mengirim notifikasi setelah transaksi selesai. |
| ~30 halaman dan route API | Menambah `await` pada semua pemanggilan DB, helper async, dan `db.transaction(async (tx) => ...)` di `api/auth/register`, `api/sessions`, `api/bookings`. |
| `src/components/site-header.tsx`, `src/app/page.tsx` | Ikut menjadi async (`unreadCount`, `getApprovedTutors`). |
| `src/lib/ai.ts` | `MATCH_SYSTEM` menjadi async. |
| `package.json`, `package-lock.json` | `better-sqlite3` dan `@types/better-sqlite3` dihapus; `pg` dan `@types/pg` ditambah. `npm run db:setup` = `node scripts/setup-db.js`. |
| `.env.example`, `README.md` | Variabel lingkungan dan catatan Supabase. |
| `scripts/e2e-smoke.mjs` | Skrip uji end-to-end (64 pemeriksaan) untuk aplikasi yang sedang berjalan. |

### Jebakan yang sudah ditangani (jangan diulang)

- **Alias kolom camelCase harus dikutip** di PostgreSQL (`AS "tutorNama"`). Tanpa kutip, nama menjadi huruf kecil. Sudah diperbaiki di `GET /api/bookings`. Alias lain di repo sudah snake_case.
- **`COUNT(*)` bigint** dikembalikan sebagai string oleh `pg` bila tidak diparse; sudah ditangani di `db.ts`.
- **`INSERT OR IGNORE`** (SQLite) menjadi `ON CONFLICT DO NOTHING`. `PRAGMA table_info` dihapus.
- **`.run().changes`** dipertahankan: `run` mengembalikan `{ changes: rowCount }`.
- Jangan memanggil `db.prepare` (koneksi lain) di dalam callback `db.transaction` untuk data yang bergantung pada transaksi itu; pakai `tx`.
- `notify()` harus di-`await` (di serverless, promise yang tidak ditunggu bisa terputus).

## 4. Hasil pengujian (di sandbox, bukan di komputer pengguna)

Lingkungan uji: PostgreSQL 16 lokal, aplikasi hasil `next build` + `next start`, skrip `scripts/e2e-smoke.mjs`.

- `npx tsc --noEmit`: bersih. `npm run lint`: 0 error, 0 warning.
- `npm run build`: lolos pada salinan uji. **Di sandbox font Google tidak bisa diunduh**, jadi build dijalankan dengan impor `next/font/google` di-stub pada salinan uji saja (kode asli tidak diubah). Di komputer pengguna build akan memakai font asli.
- E2E: **64 dari 64 pemeriksaan lulus** dengan skrip yang di-commit, pada database baru hasil `npm run db:setup` (satu pemeriksaan sempat gagal karena regex pada skrip, bukan karena aplikasi; sudah diperbaiki dan dijalankan ulang).
- Alur yang tercakup: registrasi (siswa/tentor, email duplikat, sandi pendek), login (benar/salah), katalog 16 tentor dan filter dasar, detail tentor (200/404), booking (valid, tidak lengkap, bentrok, harga dihitung server), konfirmasi tentor, input sesi (transaksi), laporan, ulasan dan **rating berbobot (214 ulasan menjadi 215, rating tetap 4.9)**, pembayaran (bukti, konfirmasi, refund), notifikasi, Approve tentor profil kosong (redirect dengan pesan error) lalu setelah profil lengkap, akses tanpa login (401), render semua halaman utama.
- Skenario laporan teman pengguna yang ikut tercakup secara implisit oleh uji ini: A01, A02, A07, B01, B10, D04, D05, E06, F05 dan sebagian alur lain. **Ini hanya bukti dari lingkungan uji saya**; pengguna tetap perlu menjalankan skenario laporan mereka sendiri di aplikasi mereka dan mencatat hasil aktualnya.

## 5. Yang BELUM diuji (jangan dianggap beres)

1. **Koneksi ke Supabase sungguhan** (SSL, pooler 6543 vs 5432, password dengan karakter khusus perlu di-URL-encode).
2. **Deploy Vercel** (env var, cold start, jumlah koneksi). Pool `max: 5` per instance; di Vercel gunakan Transaction pooler (port 6543). `pg` memakai prepared statement tanpa nama sehingga kompatibel dengan mode transaksi.
3. Perilaku **rollback transaksi** saat terjadi error di tengah (secara kode standar, tidak dipaksa gagal dalam uji).
4. **Mode LLM live** setelah migrasi (uji memakai mode demo karena tidak ada API key di sandbox). `matchTentor` dan `/api/match` jalur demo sudah dicoba dan membaca tentor dari Postgres.
5. Fitur suara (mikrofon, TTS, live caption), Mode Autisme, dan skenario UI lain yang butuh browser sungguhan.
6. `rate limit` di `proxy.ts` (20 request per 10 menit per IP untuk `/api/simplify`) tidak diuji ulang.

## 6. Langkah untuk pengguna (urut)

1. Buat project di https://supabase.com (gratis; cek apakah daftar meminta kartu). Catat **password database**.
2. Di Supabase: Project Settings > Database > Connection string. Salin "Session pooler" (port 5432) untuk lokal.
3. Di proyek lokal: salin berkas dari paket (lihat bagian 7), lalu `npm install`.
4. Buat `.env.local` dari `.env.example`; isi `DATABASE_URL` (ganti `[PASSWORD]`), `AUTH_SECRET`, dan `LLM_*`. **Jangan commit `.env.local`** dan jangan tempel password ke chat.
5. `npm run db:setup` (membuat tabel dan data awal; aman diulang).
6. `npm run dev`, login dengan akun contoh, uji alur utama. Opsional: `BASE_URL=http://localhost:3000 node scripts/e2e-smoke.mjs` pada database **kosong/baru** (skrip membuat data uji).
7. `npx tsc --noEmit`, `npm run lint`, `npm run build`.
8. Commit di branch `feat/supabase`, lalu uji sebelum merge ke `main`.
9. Deploy ke Vercel: import repo, tambahkan env var `DATABASE_URL` (Transaction pooler, port 6543), `AUTH_SECRET`, `AUTH_URL` (domain Vercel), `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `PAYMENT_INFO`. Setelah itu ganti password akun contoh (admin, siswa, tentor) lewat `SEED_*_PASSWORD` sebelum `db:setup` di database produksi, atau ubah hash langsung.

## 7. Cara memasang paket perubahan (Windows PowerShell)

Paket berisi berkas yang berubah dengan struktur folder yang sama. Dari `D:\project_web\tentorkeun`:

```powershell
git switch main
git pull
git switch -c feat/supabase
Expand-Archive -Path "$env:USERPROFILE\Downloads\tentorkeun-supabase.zip" -DestinationPath "C:\temp\tentorkeun-supabase" -Force
Copy-Item C:\temp\tentorkeun-supabase\* . -Recurse -Force
npm install
git status
```

Pastikan `git status` hanya menampilkan berkas yang dibahas di bagian 3. Jangan menyalin `node_modules`, `.env.local`, atau `*.db`. `tentorkeun.db` lama boleh dibiarkan (sudah di `.gitignore`) dan tidak dipakai lagi.

**Hati-hati:** paket dibuat dari `main` per commit `a68d84c` (Merge PR #5). Bila `main` sudah berubah, bandingkan dengan `git diff` sebelum menimpa.

## 8. Pekerjaan lanjutan yang disarankan (urut prioritas)

1. **Jalankan 36 skenario "Belum diuji"** pada laporan `LAPORAN_TENTORKEUN_PEMWEB_revisi_2.docx` milik teman pengguna (118 skenario: 81 Berhasil, 1 Sebagian, 36 Belum diuji). ID: A02, A07, A10, A11, B01-B05, B07, B08, B10, C02-C06, D02-D05, E02, E03, E06, F01, F05, F06, G02, H02, H03, I02, I03, J03, J08, J09, K03. Catat hasil asli (Berhasil/Gagal/Sebagian) dengan bukti; **jangan menandai Berhasil tanpa diuji**. K03: kolom `password` di tabel `users` harus berawalan `$2b$`.
2. Perbarui laporan: bagian database sekarang PostgreSQL (Supabase), tambah ERD (tabel: users, tutors, bookings, payments, sessions, reports, reviews, notifications).
3. Siapkan jawaban untuk dosen SBD: alasan memilih PostgreSQL/Supabase; kelemahan yang diakui (kolom JSON melanggar 1NF, `rating`/`ulasan_count` data turunan yang didenormalisasi sengaja, waktu disimpan sebagai TEXT); RLS aktif tanpa policy; transaksi pada registrasi, booking, dan input sesi; password di-hash bcrypt; query berparameter (anti SQL injection).
4. Opsional bila waktu tersisa: normalisasi (`tutor_mapel`, `tutor_jenjang`, `tutor_jadwal`), kolom waktu menjadi `timestamptz`, perhitungan rating dengan trigger atau query agregat. Ini perubahan besar; jangan dikerjakan mendekati deadline.
5. Ganti password akun contoh dan `AUTH_SECRET` sebelum situs publik.

## 9. Riwayat singkat sebelum migrasi

- Perbaikan hasil pengujian (PR #4 dan #5 sudah di-merge): rating berbobot, lint (0 error), Approve tentor dengan pesan error (bukan JSON), Mode Autisme tanpa baris kosong, saran tindak lanjut verifikasi (3 saran berbeda), integrasi Gemini, `TESTING_FINAL.md`.
- Hasil pengujian ulang pengguna: semua perbaikan berjalan baik di SQLite lokal. Mode demo (tanpa API key) dan rate limit belum diuji ulang.
- Hosting yang dipertimbangkan: Vercel (SQLite tidak cocok: filesystem sementara), Render Free (data sementara), Fly.io (butuh kartu), Supabase + Vercel (dipilih).

## 10. Catatan keamanan

- Jangan menaruh API key, password database, atau `.env.local` di Git, chat, atau screenshot. Pakai API key Gemini khusus untuk deploy dan pantau kuotanya.
- `PAYMENT_INFO` tampil ke siswa; gunakan nomor rekening contoh untuk demo.
- Di free tier Gemini, input dapat dipakai Google untuk meningkatkan produknya; gunakan data dummy.
