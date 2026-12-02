# Alur Testing TentorKeun

Centang tiap langkah. Jalankan berurutan: hasil satu alur menjadi data untuk alur berikutnya.

## 0. Persiapan
```powershell
# Data bersih (opsional): hapus DB lama lalu seed ulang
Remove-Item tentorkeun.db -ErrorAction SilentlyContinue
node scripts/setup-db.js
Remove-Item .next -Recurse -Force -ErrorAction SilentlyContinue
npx tsc --noEmit
npm run lint
npm run dev
```
Akun: admin@tentorkeun.id / admin123 · student@example.com / student123 · dina.maharani@tentorkeun.id / tutor123.
Tips: pakai 3 profil/jendela browser berbeda (admin, siswa, tentor) agar tidak perlu logout terus.

Hasil yang diharapkan ditulis setelah tanda **->**.

## 1. Akses & keamanan
- [ ] Tanpa login buka `/lapor`, `/rencana`, `/verifikasi` -> diarahkan ke `/auth/login`.
- [ ] Tanpa login: `curl.exe -i http://localhost:3000/api/bookings` -> **401**.
- [ ] Tanpa login: `curl.exe -i -X POST http://localhost:3000/api/report -H "Content-Type: application/json" -d "{}"` -> **401**.
- [ ] Halaman publik tetap terbuka tanpa login: beranda, `/tentor`, `/ajukan`, `/aksesibilitas`.
- [ ] Daftar dengan role admin dicoba lewat API:
  `curl.exe -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Uji\",\"email\":\"uji@x.id\",\"password\":\"123456\",\"role\":\"admin\"}"` lalu login akun itu -> **dashboard siswa, bukan admin**.
- [ ] Siswa membuka `/admin/bookings` dan `/tutor/bookings` -> dialihkan ke beranda.
- [ ] Rate limit: kirim >20 kali `/api/simplify` dalam 10 menit tanpa login -> **429**.

## 2. Pendaftaran & onboarding tentor
- [ ] Daftar akun tentor baru (`/auth/register`, pilih tentor), password < 6 karakter -> ditolak.
- [ ] Login tentor baru, buka `/tutor/profile` -> form kosong, status "Menunggu persetujuan admin" (bukan "Profil tentor tidak ditemukan").
- [ ] Simpan form kosong -> pesan "Lengkapi gelar, kota, mapel, ...".
- [ ] Isi lengkap (tarif minimal Rp10.000) lalu simpan -> "Profil tersimpan".
- [ ] Admin: `/admin/tutors` -> tentor baru ada di antrean. Setujui sebelum profil lengkap -> ditolak 409; setelah lengkap -> disetujui.
- [ ] Tentor menerima notifikasi "Profil disetujui"; tentor tampil di `/tentor` dan halaman detailnya, harga benar (rupiah penuh, bukan x1000).
- [ ] Admin menolak tentor lain -> tentor itu mengedit profil lalu simpan -> status kembali pending.

## 3. Pencarian & katalog
- [ ] `/tentor`: filter harga maksimum (mis. 150 = Rp150.000) menyaring dengan benar.
- [ ] `/ajukan`: tulis "cari tentor matematika SMP budget 200 ribu online" -> hasil dengan alasan; teks anggaran terbaca Rp200rb.
- [ ] Beranda menampilkan jumlah tentor, ABK, rating dari DB (tentor baru yang pending tidak ikut terhitung).

## 4. Booking (siswa -> tentor)
- [ ] Siswa buka detail tentor, buat booking: estimasi harga benar untuk 60/90/120 menit.
- [ ] Tanggal lampau -> ditolak. Durasi aneh (ubah lewat devtools) -> ditolak. Harga yang dikirim klien diabaikan (harga tersimpan = tarif tentor x durasi).
- [ ] Booking di waktu yang sama untuk siswa yang sama -> 409 bentrok.
- [ ] Tentor: lonceng bernotifikasi, booking muncul di `/tutor/bookings` (pending).
- [ ] Tentor **Terima** -> status confirmed, siswa dapat notifikasi.
- [ ] Siswa lain booking jadwal yang sama dengan tentor itu -> 409 (tentor sudah terjadwal).
- [ ] Dua booking pending bertabrakan pada tentor yang sama: terima yang pertama, lalu terima yang kedua -> 409.
- [ ] Tentor **Tolak** booking lain -> status cancelled, siswa dapat notifikasi.
- [ ] Booking seed lama (4 Nov) yang masih pending -> otomatis cancelled saat halaman dibuka.
- [ ] Siswa **Batalkan** booking pending/confirmed miliknya -> cancelled; tentor dapat notifikasi. Siswa tidak bisa membatalkan booking orang lain (uji PATCH `/api/bookings/<id lain>` -> 403/404).

## 5. Pembayaran
- [ ] Siswa: kartu booking menampilkan "belum dibayar" + form bukti. Kirim bukti kosong/2 huruf -> ditolak.
- [ ] Kirim bukti valid -> status "bukti terkirim, menunggu konfirmasi admin"; form hilang.
- [ ] Admin: notifikasi "Bukti pembayaran masuk"; di `/admin/bookings` bukti terlihat; **Konfirmasi bayar** -> status paid; siswa dapat notifikasi.
- [ ] Booking lain: admin **Tolak** -> failed.
- [ ] Siswa tidak bisa mengonfirmasi pembayarannya sendiri (PATCH `/api/payments/<id>` body `{"action":"confirm"}` dari sesi siswa -> 403).
- [ ] Refund: booking paid + confirmed dibatalkan siswa -> status "menunggu pengembalian dana", admin dapat notifikasi, tombol **Tandai sudah refund** -> "dana sudah dikembalikan", siswa dapat notifikasi.

## 6. Sesi, laporan, rating
- [ ] Tentor: booking confirmed -> **Input Sesi**; isi catatan, simpan -> booking jadi completed. Input sesi kedua untuk booking yang sama -> ditolak.
- [ ] Booking yang belum confirmed tidak bisa dibuatkan sesi (uji POST `/api/sessions` -> 409).
- [ ] `/tutor/sessions`: sesi tampil, tombol **Buat laporan** membuka `/lapor?sessionId=...` dengan data terisi.
- [ ] Generate laporan -> label "Tersimpan di akun siswa"; siswa dapat notifikasi; `/student/reports` menampilkan laporan (tidak crash). Generate ulang -> laporan diperbarui, bukan dobel.
- [ ] Siswa tidak bisa membuka `/lapor` (dialihkan); tentor lain tidak bisa menyimpan laporan ke sesi tentor lain.
- [ ] Rating: siswa buka `/student/bookings` (booking completed) -> form terbuka; kirim rating -> pesan "sudah terkirim"; form tidak muncul lagi.
- [ ] Rating juga muncul di halaman detail tentor untuk siswa yang eligible; ulasan tampil di daftar "Ulasan siswa"; rating & jumlah ulasan tentor berubah.
- [ ] Siswa yang belum pernah selesai belajar dengan tentor itu tidak melihat form dan POST `/api/reviews` -> 403. Ulasan kedua ke tentor yang sama -> 409.

## 7. Fitur AI
- [ ] `/rencana`, `/verifikasi`, `/lapor` (login): hasil tampil; tanpa `LLM_API_KEY` ada label "Mode demo".
- [ ] `/aksesibilitas`: tiap mode (disleksia, tunanetra, tunarungu, ADHD, autisme) menghasilkan teks sederhana. Input < 20 karakter -> pesan error.
- [ ] Isi `LLM_API_KEY` di `.env.local`, restart: label berubah ke "Dihasilkan model bahasa".
- [ ] Input sangat panjang (>10.000 karakter di `/verifikasi`) tidak error dan terpotong aman.

## 8. Notifikasi & navigasi
- [ ] Lonceng menampilkan jumlah belum dibaca; buka `/notifikasi` -> semua jadi terbaca, angka hilang setelah refresh.
- [ ] Tautan di notifikasi membuka halaman yang tepat.
- [ ] Menu mobile (lebar < 768px) menampilkan Notifikasi dan Dashboard.
- [ ] Dashboard tentor: "Input Sesi" mengarah ke Jadwal Saya.

## 9. Aksesibilitas & responsif
- [ ] Navigasi keyboard (Tab/Enter/Esc) di menu Fitur dan menu mobile.
- [ ] Tombol Aksesibilitas (kanan bawah): font disleksia, kontras tinggi, kurangi animasi berfungsi di halaman baru (profil tentor, notifikasi).
- [ ] Cek lebar 360px: `/tutor/profile`, `/student/bookings`, `/admin/bookings`, `/notifikasi` tanpa scroll horizontal.

## 10. Regresi akhir
- [ ] `npx tsc --noEmit` dan `npm run lint` bersih; `npm run build` sukses.
- [ ] Tidak ada error merah di terminal `npm run dev` selama alur di atas.
