-- Skema PostgreSQL (Supabase) untuk TentorKeun.
-- Aman dijalankan berulang (IF NOT EXISTS). Dijalankan oleh `npm run db:setup`.
--
-- Catatan desain:
--  * Kolom waktu bertipe TEXT berisi string ISO agar kompatibel dengan kode aplikasi yang sudah ada.
--  * Kolom daftar (mapel, jenjang, jadwal, dst.) menyimpan JSON sebagai TEXT.
--    Jika kelak dinormalisasi, pindahkan ke tabel terpisah (tutor_mapel, tutor_jadwal, ...).
--  * rating dan ulasan_count di tabel tutors adalah data turunan (denormalisasi) yang
--    sengaja disimpan agar katalog cepat dibaca.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password TEXT NOT NULL,
  role TEXT DEFAULT 'student',
  phone TEXT,
  avatar TEXT,
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS tutors (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL,
  nama TEXT NOT NULL,
  gelar TEXT NOT NULL,
  gender TEXT NOT NULL,
  kota TEXT NOT NULL,
  bio TEXT DEFAULT '',
  mapel TEXT NOT NULL,
  jenjang TEXT NOT NULL,
  harga_per_sesi INTEGER NOT NULL,
  harga_min INTEGER NOT NULL,
  harga_max INTEGER NOT NULL,
  sesi_tersedia TEXT NOT NULL,
  pengalaman_tahun INTEGER DEFAULT 0,
  sertifikasi_abk INTEGER DEFAULT 0,
  kondisi_khusus TEXT DEFAULT '[]',
  jadwal TEXT DEFAULT '[]',
  keahlian TEXT DEFAULT '[]',
  status TEXT DEFAULT 'pending',
  cv_url TEXT,
  portofolio_url TEXT,
  rating DOUBLE PRECISION DEFAULT 0,
  ulasan_count INTEGER DEFAULT 0,
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  tutor_id TEXT NOT NULL,
  mapel TEXT NOT NULL,
  jenjang TEXT NOT NULL,
  session_type TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  durasi INTEGER NOT NULL,
  harga INTEGER NOT NULL,
  status TEXT DEFAULT 'pending',
  kebutuhan TEXT DEFAULT '',
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'),
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (tutor_id) REFERENCES tutors(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  booking_id TEXT UNIQUE NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  paid_at TEXT,
  bukti TEXT,
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL,
  tutor_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  durasi INTEGER NOT NULL,
  catatan TEXT DEFAULT '',
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'),
  FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (tutor_id) REFERENCES tutors(id),
  FOREIGN KEY (student_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  session_id TEXT UNIQUE NOT NULL,
  judul TEXT NOT NULL,
  ringkasan TEXT NOT NULL,
  capaian TEXT NOT NULL,
  perlu_perhatian TEXT NOT NULL,
  materi_dibahas TEXT NOT NULL,
  rekomendasi TEXT NOT NULL,
  penilaian INTEGER NOT NULL,
  tren TEXT NOT NULL,
  sent_to_parent INTEGER DEFAULT 0,
  sent_at TEXT,
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'),
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  tutor_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  rating INTEGER NOT NULL,
  komentar TEXT NOT NULL,
  created_at TEXT DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD HH24:MI:SS'),
  FOREIGN KEY (tutor_id) REFERENCES tutors(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  href TEXT,
  read INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_bookings_tutor ON bookings(tutor_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_student ON bookings(student_id, status);
CREATE INDEX IF NOT EXISTS idx_reviews_tutor ON reviews(tutor_id);
CREATE INDEX IF NOT EXISTS idx_sessions_tutor ON sessions(tutor_id);

-- Keamanan Supabase: tabel di schema public terbuka lewat Data API (PostgREST) memakai anon key
-- bila RLS mati. Aplikasi ini hanya mengakses database lewat koneksi server (role postgres,
-- yang melewati RLS), jadi RLS diaktifkan TANPA policy agar anon key tidak bisa membaca apa pun.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE tutors ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
