# Stellar Express — Agent Entry Point

Situs statis Astro dua bahasa (ID/EN) yang mengubah tanggal lahir menjadi perjalanan kereta malam 3D melewati arsip APOD NASA. Tanpa backend: data APOD diambil langsung dari browser pengunjung. Repo ini publik.

## Baca dulu

Setiap task:

1. `.agents/steering/project-conventions.md` — produk, istilah, nilai yang harus diubah bersamaan
2. `.agents/steering/structure.md` — letak kode dan kontrak antar-modul
3. `.agents/steering/tech.md` — stack, perintah, env, verifikasi, deploy
4. `.agents/rules/engineering-rules.md` — scope, git, definisi selesai

Sesuai pekerjaan:

- Menyentuh UI, gerak, atau teks UI: buka **keduanya**, `design/themes/stellar-express/DESIGN.md` (token, komponen, angka) dan `.agents/rules/design-rules.md` (cara kerja)
- Menyentuh data luar, URL, storage, embed, atau dependensi: `.agents/rules/security-rules.md`

Routing skill dan agent: `.agents/rules/README.md`.

## Non-negotiables

- Semua teks UI ada di `src/i18n.ts`, selalu dalam `id` dan `en`.
- Data APOD adalah data luar: tampilkan sebagai teks (`h()` / `textContent`), jangan pernah `innerHTML` atau `set:html`.
- Setiap listener di `window`/`document`, timer, dan observer milik sebuah halaman dilepas di `leave()`-nya, karena beranda dan perjalanan bertukar tanpa memuat dokumen baru.
- Situs tetap berfungsi tanpa WebGL dan dengan `prefers-reduced-motion: reduce`.
- Warna, ukuran teks, jarak, dan radius memakai token yang benar-benar ada di `:root` `src/styles/global.css`. Tombol memakai class yang sudah ada (`.btn`, `.btn-ghost`, `.linkbtn`, dan lainnya di `DESIGN.md` §6), bukan gaya baru.
- Push ke `main` langsung ter-deploy ke produksi. Commit dan push hanya saat diminta.

## Dev server

Jalankan di background:

```sh
npx astro dev --background
```

Kelola dengan `npx astro dev status`, `npx astro dev logs`, dan `npx astro dev stop`.

## Dokumentasi Astro

Dokumentasi lengkap: https://docs.astro.build. Baca panduan terkait sebelum mengerjakan:

- [Halaman, rute dinamis, middleware](https://docs.astro.build/en/guides/routing/)
- [Komponen Astro](https://docs.astro.build/en/basics/astro-components/)
- [Komponen React, Vue, Svelte, dll.](https://docs.astro.build/en/guides/framework-components/)
- [Content collections](https://docs.astro.build/en/guides/content-collections/)
- [Styling dan Tailwind](https://docs.astro.build/en/guides/styling/)
- [Internasionalisasi](https://docs.astro.build/en/guides/internationalization/)
