---
description: Aturan kerja Stellar Express - scope, kode, git, verifikasi, dan definisi selesai. Baca di setiap task.
---

# Stellar Express — Engineering Rules

## Hard rules

- Jangan mengarang hasil verifikasi. Laporkan hanya perintah dan uji yang benar-benar dijalankan.
- Jangan commit, push, atau deploy tanpa diminta. Push ke `main` langsung mengubah situs live.
- Jangan mencetak atau meng-commit isi `.env`. Repo ini publik.
- Jangan meninggalkan placeholder, stub, mock, `TODO`, atau fallback palsu. Selesaikan sampai ujung atau laporkan yang menghalangi.
- Jangan mematikan fallback tanpa WebGL, dukungan reduced motion, atau penanganan jaringan gagal demi meloloskan fitur.

## Rule precedence

1. Instruksi langsung user di sesi berjalan.
2. `.agents/steering/**` dan `design/themes/stellar-express/DESIGN.md`.
3. `.agents/rules/**`.
4. `AGENTS.md`, lalu `README.md`.

Aturan keamanan tidak kalah oleh preferensi gaya. Kalau kode dan dokumen berbeda, perbaiki salah satunya di perubahan yang sama.

## Sebelum mengubah kode

1. Baca file yang diubah dan semua pemanggilnya.
2. Cek tabel "Nilai yang harus diubah bersamaan" di `project-conventions.md`.
3. Cari pola yang sudah ada dan pakai ulang. Jangan membuat konvensi kedua.
4. Untuk bug yang penyebabnya belum terbukti, ukur atau reproduksi dulu sebelum menambal.

## Scope

- Kerjakan yang diminta saja. Masalah lain cukup dilaporkan.
- Hapus kode yang dibuat usang oleh perubahanmu, termasuk key i18n, selector CSS, dan komentar.
- Ajukan proposal dulu sebelum mengubah rute, format URL `?lahir=`, sumber data APOD, atau arah visual besar.

## Kode

- TypeScript strict. Hindari `any`; satu-satunya yang ada adalah respons mentah NASA di `normalize()`.
- Komponen `.astro` berisi markup, `src/scripts/` berisi perilaku, `src/lib/` berisi data tanpa akses DOM halaman.
- Tanpa framework UI, Tailwind, atau library animasi. Dependensi runtime hanya `astro`, `three`, dan `flatpickr`; dependensi baru butuh alasan konkret dan persetujuan user.
- `three` hanya diimpor dari `src/scripts/train3d*`, yang dimuat dinamis. Impor statis dari tempat lain memasukkannya ke muatan pertama halaman.
- Validasi dilakukan di tepi: form di `landing.ts`, parameter URL di `enter()` `app.ts`, respons NASA di `normalize()` `apod.ts`.
- Komentar satu baris, hanya untuk "mengapa" yang tidak terlihat dari kode.

## Performa

- Kerja per frame hanya di dalam `requestAnimationFrame`, dan berhenti saat tidak terlihat (`setVisible`, `IntersectionObserver`, `visibilitychange`).
- Handler `scroll` dan `resize` digabung ke satu frame.
- Animasikan `transform`, `opacity`, `scale`, `translate`, `filter`, warna, atau `clip-path`. Jangan `width`, `height`, `top`, atau `left`.
- Objek Three.js yang dibuat harus punya pasangan `dispose()`.
- Klaim "lebih cepat" harus disertai angka sebelum dan sesudah dari versi build.

## Git

- Branch: `main`.
- Format commit: `<type>(<scope>): <ringkas>` dalam bahasa Inggris. Tipe: `feat`, `fix`, `perf`, `style`, `refactor`, `docs`, `chore`. Scope yang sudah dipakai: `journey`, `landing`, `nav`, `ui`, `motion`, `train3d`, `i18n`, `typography`.
- **Satu commit untuk satu tema besar.** Perubahan yang tidak berkaitan tidak digabung.
  Alasan: riwayatnya mudah dibaca.
  <!-- 2026-12-17: "git push tapi pisahkan per tema besar yak" -->
- **Rencana dan catatan kerja agent (`plans/`, laporan audit, screenshot uji) tidak pernah masuk repo.** Simpan di luar repo atau hapus sebelum commit.
  Alasan: repo ini publik dan hanya berisi yang dipakai untuk merawat situs.
  <!-- 2026-12-25: "oh wait plans hilangkan dari repo dong" -->

## Definisi selesai

- Perilaku yang diminta jalan di kedua bahasa dan kedua halaman yang terdampak.
- Verifikasi sesuai `tech.md` §Verifikasi sudah dijalankan setelah edit terakhir.
- Tidak ada file sementara, server uji yang masih hidup, atau perubahan di luar scope.
- Dokumen yang terdampak ikut diperbarui: token atau komponen → `DESIGN.md` dan `tokens.json`; kontrak modul → `structure.md`; perintah, env, atau deploy → `tech.md`; fitur yang terlihat pengunjung → `README.md`.
- `README.md` ditulis untuk pengunjung, bukan pengembang: tanpa stack, perintah, env, atau struktur kode. Gambarnya hanya menampilkan foto buatan NASA, bukan foto bertanda ©.
  <!-- 2026-12-26: "perbaiki readme nya untuk marketing bukan untuk hal yang teknis pengembangan" -->

## Laporan akhir

Sebutkan hasil, file yang berubah, pemeriksaan yang dijalankan, dan yang belum diuji (Safari dan HP sungguhan bila memang belum).
