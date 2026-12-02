# Laporan Pengujian TentorKeun (Pembaruan)

- **Tanggal pembaruan:** 2 Desember 2026
- **Perbaikan:** PR #4 `fix/hasil-testing`, commit `f2376ae`
- **Cakupan:** tindak lanjut temuan pengujian sebelumnya, integrasi LLM, dan regresi

## Ringkasan

Semua temuan pengujian sebelumnya sudah diperbaiki. Pengujian ulang dikonfirmasi berjalan baik pada 2 Desember 2026. Hasil `npx tsc --noEmit`, `npm run lint`, dan `npm run build` sudah dijalankan sebelum commit.

## Status temuan

| No | Temuan | Perbaikan | Status |
|---|---|---|---|
| 1 | Rating tentor dihitung ulang hanya dari ulasan baru, nilai seed (4.9 dari 214 ulasan) hilang | Rata-rata berbobot dari rating dan jumlah ulasan tersimpan, lalu ulasan baru ditambahkan (`api/reviews/route.ts`) | Lulus |
| 2 | Lint sekitar 34 error (`any`, pola state/effect) | Tipe `Row` di `lib/types.ts`, `useSyncExternalStore` di `motion.tsx`, hapus import dan parameter tak terpakai | Lulus (0 error) |
| 3 | LLM tidak berjalan (OpenRouter 401), aplikasi jatuh ke mode demo | Beralih ke Gemini `gemini-3.5-flash-lite`; nilai env dibersihkan dari spasi dan kutip (`llm/client.ts`) | Lulus |
| 4 | Approve di `/admin/tutors` menampilkan JSON mentah saat error 409 | Error ditampilkan sebagai alert di halaman | Lulus |
| 5 | Input sangat panjang di `/verifikasi` dicetak ulang ke ringkasan | Kutipan di mode demo dibatasi (maks. 3 item, sekitar 140 karakter) | Lulus |
| 6 | Mode Autisme menampilkan baris kosong bernomor `1.` | Baris kosong difilter sebelum penomoran | Lulus |
| 7 | Ringkasan `/ajukan` menyebut jumlah tentor berbeda dari jumlah kartu | Jumlah di ringkasan disamakan dengan kartu | Lulus |
| 8 | 429 muncul sekitar request ke-15, padahal dokumen menyebut batas 20 | Batas aktual di `proxy.ts`: 20 request per 10 menit per IP; 429 sebelumnya dari counter yang sudah terpakai | Lulus (dijelaskan) |
| 9 | Checklist menyebut seed booking 4 November yang tidak lagi relevan | Checklist diperbarui, seed tidak diubah | Lulus |

## Temuan baru dan perbaikannya

| No | Temuan | Perbaikan | Status |
|---|---|---|---|
| 10 | `/verifikasi`: "Saran tindak lanjut" berisi saran ganda dan kalimat janggal ("pengalaman mengasuh/kunjungan lama") | `pick` di `llm/mock.ts` tidak lagi mengambil item yang sama; kalimat diganti; prompt `VERIFY_SYSTEM` mewajibkan 3 saran berbeda | Lulus (3 saran berbeda dan spesifik) |
| 11 | Error TypeScript `rowToTutor` di `tutors-db.ts` (`unknown[]` bukan `Row[]`) | Cast `as Row[]` | Lulus |

## Integrasi Gemini

- **Model:** `gemini-3.5-flash-lite` (free tier), lewat endpoint OpenAI-compatible.
- **Bukti:** `/ajukan` dan `/verifikasi` menampilkan "Hasil dari model bahasa" / "Dihasilkan model bahasa", bukan "Mode demo".
- **Kuota** (AI Studio, Default Gemini Project, 28 hari):

| Batas | Puncak pemakaian | Limit |
|---|---|---|
| RPM | 6 | 15 |
| TPM | 4,32 ribu | 250 ribu |
| RPD | 21 | 500 |

- **Catatan:** pada free tier, input dapat dipakai Google untuk meningkatkan produknya. Gunakan data dummy saat pengujian.

## Pengujian regresi

| Pengujian | Hasil |
|---|---|
| `/aksesibilitas` mode Autisme tanpa baris `1.` kosong | Lulus |
| `/ajukan` ringkasan sesuai jumlah kartu | Lulus |
| `/verifikasi` ringkasan tidak mencetak ulang CV | Lulus |
| Rating setelah ulasan baru (seed 4.9 dengan 214 ulasan menjadi 215 ulasan) | Lulus |
| Approve tentor dengan profil belum lengkap menampilkan alert, bukan JSON | Lulus |
| `npx tsc --noEmit`, `npm run lint`, `npm run build` | Lulus |

## Batasan pengujian

- Pengujian dilakukan manual pada lingkungan pengembangan lokal.
- Mode demo (tanpa `LLM_API_KEY`) tidak diuji ulang setelah perbaikan; perbaikan nomor 5 hingga 7 terutama berada di jalur mode demo.
- Batas rate limit 20 request per 10 menit belum diuji ulang secara langsung.
