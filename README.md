# Stellar Express

Siap menjelajah bintang di hari spesialmu.

Masukkan tanggal lahir, lalu situs ini menampilkan foto Astronomy Picture of the Day (APOD) NASA untuk setiap ulang tahunmu sebagai jendela gerbong kereta langit, dari tahun lahir sampai sekarang.

Status: **live di situs OpenBot** (versi Astro, menggantikan prototype lama; aktif sampai 13 Jan 2027). Untuk update: `npm run build`, salin `dist/` ke `OpenBot/Shared/web-prototype/projects/langit-ultah/site-astro/`, lalu replace situs dengan persetujuan Irfan. Cadangan versi lama ada di `archive/`.

## Menjalankan

```sh
npm install
npm run dev       # server pengembangan, http://localhost:4321
npm run build     # hasil statis ke dist/
npm run preview   # lihat hasil build
```

Butuh Node 22.23 atau lebih baru. Dependensi runtime: Astro, Three.js (dimuat terpisah hanya saat kereta 3D dibutuhkan), dan flatpickr (kalender pemilih tanggal bertema).

## Struktur

```text
src/
├── pages/index.astro     halaman: hero, strip tahun, perjalanan kereta, catatan, dialog detail
├── layouts/Base.astro    <head>, font, favicon
├── styles/global.css     token desain v2.1 dan semua komponen
├── lib/apod.ts           data: hitung tanggal, ambil APOD, rapikan teks, cache
└── scripts/
    ├── app.ts            perilaku halaman: form, strip tahun, status, dialog, sinkron kereta
    └── train3d.ts        adegan kereta 3D (Three.js): satu jendela per tahun
docs/screenshots/         tangkapan layar desktop, mobile, landscape, dialog
```

## Catatan teknis

- **Kereta 3D**: Three.js dimuat lewat `import()` dinamis setelah tanggal diisi. Setiap tahun menjadi satu jendela; gambar APOD dimuat sekali (lebar 640px di ponsel, 1024px di desktop) lalu teksturnya disimpan selama sesi, jadi foto tidak menghilang saat gulir cepat dari tahun awal ke akhir. Foto fallback juga tidak lazy-load. `prefers-reduced-motion` atau browser tanpa WebGL memakai daftar foto biasa.
- **Data**: `https://science.nasa.gov/wp-json/wp/v2/apod-basic/YYMMDD`, diambil langsung dari browser pengunjung. Hasilnya disimpan di `localStorage` (arsip APOD tidak berubah). Kalau hari itu kosong, dicari hari terdekat sampai 3 hari dan diberi tanda.
- **Foto lebih ringan**: URL `content/dam` NASA diganti ke `dynamicimage/assets?w=…` sehingga foto 1,46 MB jadi sekitar 84 KB. GIF lama tidak bisa diubah ukurannya, jadi dimuat apa adanya.
- **Font**: Familjen Grotesk untuk semua teks website lewat Fonts API bawaan Astro. Diunduh saat build dan di-host sendiri, tanpa request ke Google saat situs dibuka.
- **Bahasa**: Indonesia di `/` dan `/perjalanan/`, Inggris di `/en/` dan `/en/perjalanan/`. Semua teks UI ada di `src/i18n.ts`; judul dan ringkasan APOD tetap bahasa Inggris dan diberi `lang="en"`.
- **Aksesibilitas**: skip link ke konten utama, landmark `main`, tombol "Jeda gerak" untuk menghentikan video latar, twinkle, dan animasi kereta 3D, serta menghormati `prefers-reduced-motion`.
- **Desain**: mengikuti style tile v2.1 dan `DESIGN.md` di folder proyek bersama OpenBot (`web-prototype/projects/langit-ultah/design/`).
- Situs ini tidak berafiliasi dengan NASA. Gambar bertanda © milik pemotretnya.
