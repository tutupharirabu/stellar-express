---
inclusion: always
---

# Stellar Express — Tech

## Stack

| Bagian | Pilihan |
|---|---|
| Framework | Astro 7, output statis, tanpa adapter dan tanpa integrasi UI |
| 3D | Three.js 0.187, geometri dan tekstur dibuat lewat kode |
| Kalender | flatpickr, digayakan ulang di `global.css` |
| Gaya | Satu file CSS biasa dengan token di `:root` |
| Font | Familjen Grotesk 400/500 lewat Astro Fonts API, di-host sendiri |
| Data | REST API publik `science.nasa.gov`, dipanggil dari browser |
| Runtime | Node ≥ 22.23.4, npm (`package-lock.json`) |

## Perintah

```sh
npm install
npx astro dev --background   # stop / status / logs untuk mengelola
npm run check                # cek aturan desain, di bawah satu detik
npm run build                # hasil ke dist/
npm run preview
```

Port bawaan 4321. Pakai `--port` kalau terpakai project lain, dan jangan mematikan proses yang bukan milik repo ini.

## Env

Semuanya opsional saat pengembangan lokal. Salin `.env.example` menjadi `.env`.

| Variabel | Arti |
|---|---|
| `PUBLIC_SHARE_TITLE`, `PUBLIC_SHARE_TEXT` | Judul dan teks berbagi untuk halaman Indonesia |
| `PUBLIC_SHARE_TITLE_EN`, `PUBLIC_SHARE_TEXT_EN` | Judul dan teks berbagi untuk halaman Inggris |
| `PUBLIC_SITE_URL` | Alamat publik tanpa `/` di akhir. Wajib di produksi: tanpa ini canonical, hreflang, `og:url`, dan `og:image` tidak dikeluarkan, jadi tautan yang dibagikan tidak punya gambar pratinjau |

Nilainya tertanam saat build: setelah diubah, dev server perlu di-restart. Nilai produksi diatur di Cloudflare Pages dan baru terlihat setelah deploy ulang (Deployments → Retry deployment).

## Verifikasi

Belum ada test, lint, atau CI. `npm run check` (`scripts/check-design.mjs`) menolak "·" di `i18n.ts`, ukuran font di luar skala token, dan `tokens.json` yang berbeda dari `:root`.

Typecheck memakai TypeScript sementara, tanpa menambah dependensi:

```sh
npm exec --yes --package=typescript@5.9 -- tsc --noEmit -p .
```

Hasil dasarnya dua error lama di `src/scripts/train3d/geometry.ts:42-43` (tipe `Path`/`Shape`). Perubahanmu tidak boleh menambahnya. `tsc` tidak memeriksa file `.astro`.

| Perubahan | Minimal yang dijalankan |
|---|---|
| Dokumen atau komentar | Tidak perlu build |
| `.ts` | Typecheck dan `npm run build` |
| Markup atau CSS | `npm run check`, `npm run build`, dan cek visual di 390px, 820px, 1280px |
| Teks UI | `npm run check`, `npm run build`, dan cek kedua bahasa |
| `nav.ts`, `warp.ts`, `enter()`/`leave()` | Bolak-balik dua kali, Back/Forward, muat ulang, reduced motion, dan jaringan gagal |
| `app.ts` | Klik tahun, roda mouse, trackpad, swipe, keyboard, ganti bahasa, dan dialog |
| Adegan 3D | Frame time, ubah ukuran jendela, dan fallback tanpa WebGL |
| `apod.ts` | Tanggal biasa, tanggal kosong, 29 Februari, sebelum 16 Juni 1995, dan hari ini |

Uji perilaku dan performa di versi build (`npm run preview`). Tunggu build selesai sebelum menguji, lalu matikan server ujinya.

Alamat uji: `/perjalanan/?lahir=1995-03-14`, sebagian tahunnya sebelum arsip.

## Deploy

- Produksi: https://stellarexpress.irfanzharauri.com, project Cloudflare Pages `stellar-express`.
- Setiap push ke `main` otomatis dibangun dan tayang. Tidak ada staging, jadi build lokal harus sukses sebelum push.
- Setelah push, tunggu deploy commit itu selesai, lalu cek di situs live bahwa perubahannya sudah terpasang.
