// Uji asap (smoke) end-to-end: butuh aplikasi berjalan + `npm run db:setup` pada database KOSONG.
// Pemakaian: BASE_URL=http://localhost:3000 node scripts/e2e-smoke.mjs  (akan membuat data uji baru)
const BASE = process.env.BASE_URL || "http://localhost:3100";
const results = [];
const ok = (name, cond, detail = "") => {
  results.push({ name, pass: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  -> " + detail : ""}`);
};

class Client {
  jar = new Map();
  cookie() { return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
  store(res) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (v === "" || /Max-Age=0|expires=Thu, 01 Jan 1970/i.test(c)) this.jar.delete(k); else this.jar.set(k, v);
    }
  }
  async req(path, opts = {}) {
    const res = await fetch(BASE + path, { redirect: "manual", ...opts, headers: { cookie: this.cookie(), ...(opts.headers || {}) } });
    this.store(res);
    return res;
  }
  async json(method, path, body) {
    const res = await this.req(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    let data = null;
    try { data = await res.clone().json(); } catch {}
    return { status: res.status, data, res };
  }
  async login(email, password) {
    const csrf = await (await this.req("/api/auth/csrf")).json();
    await this.req("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, json: "true" }),
    });
    const sess = await (await this.req("/api/auth/session")).json();
    return sess?.user ?? null;
  }
}

const future = (days, hour = 10) => { const d = new Date(Date.now() + days * 864e5); d.setUTCHours(hour, 0, 0, 0); return d.toISOString(); };
const stamp = Date.now();

// ---- Publik / tanpa login
{
  const c = new Client();
  const r = await c.json("GET", "/api/tutors");
  ok("B01 katalog: 16 tentor approved", r.data?.jumlah === 16, `jumlah=${r.data?.jumlah}`);
  ok("tipe rating = number (REAL/DOUBLE)", typeof r.data?.tentor?.[0]?.rating === "number" && r.data.tentor[0].rating === 4.9, String(r.data?.tentor?.[0]?.rating));
  ok("sertifikasiABK boolean benar", r.data.tentor.filter((t) => t.sertifikasiABK).length === 6, `abk=${r.data.tentor.filter((t) => t.sertifikasiABK).length}`);
  const d = await c.json("GET", "/api/tutors/t1");
  ok("detail tentor t1", d.status === 200 && d.data?.nama === "Dina Maharani");
  const nf = await c.json("GET", "/api/tutors/xyz");
  ok("B10 tentor tidak ada -> 404", nf.status === 404);
  const d04 = await c.json("POST", "/api/bookings", {});
  ok("D04 POST /api/bookings tanpa login -> 401", d04.status === 401, `status=${d04.status}`);
  const pg = await c.req("/tentor/t1");
  ok("halaman /tentor/t1 render 200", pg.status === 200);
  const pg2 = await c.req("/tentor/xyz");
  ok("halaman /tentor/xyz -> 404", pg2.status === 404);
  const home = await c.req("/");
  ok("beranda render 200 (getApprovedTutors async)", home.status === 200);
}

// ---- Registrasi + login
const student = new Client();
{
  const email = `uji${stamp}@example.com`;
  let r = await student.json("POST", "/api/auth/register", { name: "Siswa Uji", email, password: "rahasia123", role: "student" });
  ok("A01 registrasi siswa", r.status === 200 && r.data?.email === email, `status=${r.status}`);
  r = await student.json("POST", "/api/auth/register", { name: "Siswa Uji", email, password: "rahasia123", role: "student" });
  ok("A02 email sudah terdaftar -> 400", r.status === 400 && /sudah terdaftar/i.test(r.data?.error ?? ""), `status=${r.status}`);
  r = await student.json("POST", "/api/auth/register", { name: "x", email: "a@b.c", password: "123" });
  ok("registrasi sandi < 6 -> 400", r.status === 400);
  const bad = await new Client().login(email, "salah-salah");
  ok("A07 login sandi salah ditolak", bad === null);
  const u = await student.login("student@example.com", "student123");
  ok("login siswa seed", u?.role === "student", JSON.stringify(u));
}

// ---- Booking
let bookingId;
{
  let r = await student.json("POST", "/api/bookings", { tutorId: "t1" });
  ok("D05 booking data tidak lengkap -> 400", r.status === 400, `status=${r.status}`);
  r = await student.json("POST", "/api/bookings", { tutorId: "t1", mapel: "Matematika", jenjang: "SMP", sessionType: "online", tanggal: future(3), durasi: 60, kebutuhan: "uji" });
  ok("booking dibuat (transaksi bookings+payments)", r.status === 200 && r.data?.id, `status=${r.status} ${JSON.stringify(r.data)?.slice(0, 120)}`);
  bookingId = r.data?.id;
  ok("harga dihitung server (180000)", r.data?.harga === 180000, String(r.data?.harga));
  r = await student.json("POST", "/api/bookings", { tutorId: "t1", mapel: "Matematika", jenjang: "SMP", sessionType: "online", tanggal: future(3), durasi: 60 });
  ok("booking bentrok siswa -> 409", r.status === 409, `status=${r.status}`);
  r = await student.json("GET", "/api/bookings");
  const b = r.data?.find?.((x) => x.id === bookingId);
  ok("GET /api/bookings alias camelCase (tutorNama, paymentStatus)", b?.tutorNama === "Dina Maharani" && b?.paymentStatus === "pending" && b?.paymentAmount === 180000, JSON.stringify(b)?.slice(0, 200));
  const pay = await (async () => { const pr = await student.req("/student/bookings"); return pr; })();
  ok("halaman /student/bookings render 200", pay.status === 200);
  const html = await pay.text();
  ok("halaman memuat nama tentor + status pembayaran", html.includes("Dina Maharani"));
  const dash = await student.req("/dashboard");
  ok("/dashboard siswa 200", dash.status === 200);
}

// ---- Tentor mengonfirmasi, mencatat sesi
const tutor = new Client();
let sessionId;
{
  const u = await tutor.login("dina.maharani@tentorkeun.id", "tutor123");
  ok("login tentor Dina", u?.role === "tutor");
  const e = await tutor.json("PATCH", `/api/bookings/${bookingId}`, { action: "xyz" });
  ok("aksi tidak valid -> 400", e.status === 400);
  let r = await tutor.json("PATCH", `/api/bookings/${bookingId}`, { action: "confirm" });
  ok("tentor konfirmasi booking", r.status === 200 && r.data?.status === "confirmed", `status=${r.status}`);
  r = await tutor.json("PATCH", `/api/bookings/${bookingId}`, { action: "confirm" });
  ok("konfirmasi ulang -> 409", r.status === 409);
  const pg = await tutor.req("/tutor/bookings");
  ok("/tutor/bookings render 200", pg.status === 200);
  r = await tutor.json("POST", "/api/sessions", { bookingId, tanggal: future(3), durasi: 60, catatan: "Siswa paham aljabar dasar dan lancar mengerjakan latihan." });
  ok("input sesi (transaksi sessions+bookings)", r.status === 200 && r.data?.id, `status=${r.status} ${JSON.stringify(r.data)?.slice(0, 100)}`);
  sessionId = r.data?.id;
  r = await tutor.json("POST", "/api/sessions", { bookingId, tanggal: future(3), durasi: 60 });
  ok("sesi ganda untuk booking sama -> 409", r.status === 409, `status=${r.status}`);
  const sp = await tutor.req("/tutor/sessions");
  ok("/tutor/sessions render 200", sp.status === 200);
  r = await tutor.json("POST", "/api/report", { sessionId, catatan: "Siswa paham aljabar dasar dan lancar mengerjakan latihan, perlu latihan geometri.", mapel: "Matematika", jenjang: "SMP", namaSiswa: "Budi", namaTentor: "Dina" });
  ok("laporan dibuat & tersimpan (reports)", r.status === 200 && r.data?.saved === true, `status=${r.status} saved=${r.data?.saved}`);
  const lp = await tutor.req(`/lapor?sessionId=${sessionId}`);
  ok("/lapor?sessionId render 200", lp.status === 200);
}

// ---- Ulasan & rating berbobot
{
  let r = await student.json("POST", "/api/reviews", { tutorId: "t1", rating: 9, komentar: "x" });
  ok("E06 rating di luar 1-5 -> 400", r.status === 400 && /tidak valid/i.test(r.data?.error ?? ""), `status=${r.status}`);
  r = await student.json("POST", "/api/reviews", { tutorId: "t1", rating: 5, komentar: "Mengajar dengan sabar." });
  ok("ulasan dibuat", r.status === 200, `status=${r.status}`);
  r = await student.json("POST", "/api/reviews", { tutorId: "t1", rating: 5, komentar: "lagi" });
  ok("ulasan ganda -> 409", r.status === 409);
  const t = await (await fetch(BASE + "/api/tutors/t1")).json();
  ok("rating berbobot: ulasan 214 -> 215, rating tetap ~4.9", t.ulasanCount === 215 && t.rating === 4.9, `rating=${t.rating} ulasan=${t.ulasanCount}`);
  const sr = await student.req("/student/reports");
  ok("/student/reports render 200", sr.status === 200);
  const detail = await (await student.req("/tentor/t1")).text();
  ok("detail tentor memuat ulasan baru", detail.includes("Mengajar dengan sabar"));
}

// ---- Pembayaran
const admin = new Client();
{
  const u = await admin.login("admin@tentorkeun.id", "admin123");
  ok("login admin", u?.role === "admin");
  // ambil id pembayaran dari booking (tanpa scraping)
  const list = await admin.json("GET", "/api/bookings");
  const b = list.data.find((x) => x.id === bookingId);
  ok("admin melihat booking (paymentStatus)", !!b);
  const sb = await new Client().json("GET", "/api/bookings");
  ok("GET /api/bookings tanpa login -> 401", sb.status === 401);
  // cari payment id lewat psql-independen: p<timestamp> tidak diketahui -> baca dari halaman admin
  const html = await (await admin.req("/admin/bookings")).text();
  ok("/admin/bookings render 200", html.length > 1000);
  const dm = await admin.req("/dashboard");
  const dh = await dm.text();
  ok("/dashboard admin menampilkan angka (COUNT bigint->number)", dm.status === 200 && /Total Booking/.test(dh));
  const au = await (await admin.req("/admin/users")).text();
  ok("/admin/users memuat 20+ user", /Total:\D*\d+\D*user/.test(au), (au.match(/Total:\D*\d+\D*user/) || [])[0]);
}

// ---- Alur tentor baru + approve profil tidak lengkap
{
  const email = `tentor${stamp}@example.com`;
  const t = new Client();
  let r = await t.json("POST", "/api/auth/register", { name: "Tentor Uji", email, password: "rahasia123", role: "tutor" });
  ok("registrasi tentor (transaksi users+tutors)", r.status === 200);
  const u = await t.login(email, "rahasia123");
  ok("login tentor baru", u?.role === "tutor");
  const prof = await t.req("/tutor/profile");
  ok("/tutor/profile render 200", prof.status === 200);
  const adm = new Client(); await adm.login("admin@tentorkeun.id", "admin123");
  const at = await (await adm.req("/admin/tutors")).text();
  const m = at.match(/\/api\/admin\/tutors\/(t-[0-9a-f]{8})\/approve/);
  ok("tentor pending muncul di /admin/tutors", !!m, m?.[1]);
  const res = await adm.req(`/api/admin/tutors/${m[1]}/approve`, { method: "POST" });
  const loc = res.headers.get("location") ?? "";
  ok("Approve profil kosong -> redirect dengan pesan error (bukan JSON)", [303, 307, 308].includes(res.status) && /error=/.test(loc), `${res.status} ${decodeURIComponent(loc).slice(0, 90)}`);
  const f = await t.json("PATCH", "/api/tutor/profile", { gelar: "S.Pd.", kota: "Bandung", mapel: ["Matematika"], jenjang: ["SMP"], sesiTersedia: ["online"], hargaPerSesi: 100000, jadwal: ["Senin"] });
  ok("tentor melengkapi profil", f.status === 200, `status=${f.status}`);
  const res2 = await adm.req(`/api/admin/tutors/${m[1]}/approve`, { method: "POST" });
  ok("Approve profil lengkap -> redirect /admin/tutors", [303, 307, 308].includes(res2.status) && !/error=/.test(res2.headers.get("location") ?? ""), `${res2.status} ${res2.headers.get("location")}`);
  const cat = await (await fetch(BASE + "/api/tutors")).json();
  ok("tentor baru muncul di katalog (17)", cat.jumlah === 17, `jumlah=${cat.jumlah}`);
  const f5 = await new Client().req(`/api/admin/tutors/${m[1]}/approve`, { method: "POST" });
  ok("F05 approve tanpa admin -> 401", f5.status === 401, `status=${f5.status}`);
  const nt = await t.req("/notifikasi");
  const nh = await nt.text();
  ok("notifikasi 'Profil disetujui' masuk", nt.status === 200 && nh.includes("Profil disetujui"));
  const rd = await t.json("POST", "/api/notifications", { action: "read_all" });
  ok("tandai notifikasi terbaca", rd.status === 200);
}

// ---- Pembayaran lewat API (cari id dari DB via halaman student)
{
  const email = `bayar${stamp}@example.com`;
  const s = new Client();
  await s.json("POST", "/api/auth/register", { name: "Siswa Bayar", email, password: "rahasia123", role: "student" });
  await s.login(email, "rahasia123");
  const b = await s.json("POST", "/api/bookings", { tutorId: "t2", mapel: "Fisika", jenjang: "SMA", sessionType: "online", tanggal: future(5), durasi: 90 });
  ok("booking t2 90 menit (harga 330000)", b.status === 200 && b.data?.harga === 330000, String(b.data?.harga));
  const html = await (await s.req("/student/bookings")).text();
  const m = html.match(/p\d{13}[a-z0-9]*/);
  ok("payment id terbaca dari halaman", !!m, m?.[0]);
  if (m) {
    const pid = m[0];
    const sub = await s.json("PATCH", `/api/payments/${pid}`, { action: "submit", bukti: "BCA a.n. Siswa Bayar ref 123" });
    ok("siswa kirim bukti bayar", sub.status === 200, `status=${sub.status} ${JSON.stringify(sub.data)}`);
    const adm = new Client(); await adm.login("admin@tentorkeun.id", "admin123");
    const nf = await (await adm.req("/notifikasi")).text();
    ok("admin menerima notifikasi bukti bayar (notifyAdmins)", nf.includes("Bukti pembayaran masuk"));
    const cf = await adm.json("PATCH", `/api/payments/${pid}`, { action: "confirm" });
    ok("admin konfirmasi pembayaran", cf.status === 200 && cf.data?.status === "paid" && !!cf.data?.paid_at, `status=${cf.status} ${cf.data?.status}`);
    const t2 = new Client(); await t2.login("rizky.pratama@tentorkeun.id", "tutor123");
    const cn = await t2.json("PATCH", `/api/bookings/${b.data.id}`, { action: "confirm" });
    ok("tentor t2 konfirmasi", cn.status === 200);
    const cc = await s.json("PATCH", `/api/bookings/${b.data.id}`, { action: "cancel" });
    ok("siswa batalkan booking berbayar -> payment refund_pending", cc.status === 200);
    const nf2 = await (await adm.req("/notifikasi")).text();
    ok("admin dapat notifikasi 'Perlu refund'", nf2.includes("Perlu refund"));
    const rf = await adm.json("PATCH", `/api/payments/${pid}`, { action: "refund" });
    ok("admin refund -> ok", rf.status === 200, `status=${rf.status}`);
  }
}

const fail = results.filter((r) => !r.pass);
console.log(`\n=== ${results.length - fail.length}/${results.length} lulus ===`);
if (fail.length) { console.log("GAGAL:"); fail.forEach((f) => console.log(" -", f.name, f.detail)); process.exitCode = 1; }
