---
inclusion: always
---

# Stellar Express — Project Conventions

## Produk

Pengunjung mengisi tanggal lahir, lalu menaiki kereta malam yang tiap jendela gerbongnya menampilkan foto APOD NASA dari satu ulang tahunnya.

| Halaman | Rute ID | Rute EN | Tugas |
|---|---|---|---|
| Beranda | `/` | `/en/` | Memperkenalkan ide dan meminta tanggal lahir |
| Perjalanan | `/perjalanan/` | `/en/perjalanan/` | Menampilkan ulang tahun `?lahir=YYYY-MM-DD` |

`README.md` adalah halaman promosi untuk calon pengunjung. Pohon direktori dan alur data ada di `structure.md`; perintah, env, dan deploy ada di `tech.md`.

## Istilah

| Konsep | ID | EN | Di kode |
|---|---|---|---|
| Foto harian NASA | APOD | APOD | `Apod` |
| Tempat foto di kereta | jendela gerbong | carriage window | `Win`, `WindowInfo` |
| Halaman hasil | perjalanan | journey | `journey` |
| Kartu per tahun | — | — | `.ticket` di dalam `.entry` |
| Deretan tahun di atas | — | — | `.strip` |
| Transisi bintang antar-halaman | — | — | `warp` |
| Tahun sebelum 16 Juni 1995 | sebelum arsip | before the archive | `pre` |

## Aturan tanggal

- Arsip APOD dimulai `ARCHIVE_START` (1995-06-16). Ulang tahun sebelum itu dikelompokkan dalam satu kartu.
- 29 Februari menjadi 28 Februari di tahun bukan kabisat, dan diberi catatan.
- Kalau APOD hari itu kosong, dicari hari terdekat sampai 3 hari (`GAP_OFFSETS`), dan diberi catatan.
- Tanggal dihitung dalam UTC supaya zona waktu tidak menggeser hari. "Hari ini" memakai tanggal perangkat pengunjung.
- Pengunjung menulis `DD-MM-YYYY`; URL dan data memakai `YYYY-MM-DD`.

## Bahasa

- `src/i18n.ts` adalah satu-satunya sumber teks UI, rute, dan nama bulan. `en` bertipe `typeof id`, jadi key yang tertinggal membuat typecheck gagal.
- Judul, ringkasan, dan kredit APOD tetap berbahasa Inggris.
- Teks tombol Bagikan bisa ditimpa lewat `PUBLIC_SHARE_*`; kalau kosong, dipakai teks dari `i18n.ts`.

## Nilai yang harus diubah bersamaan

Nilai berikut ditulis di beberapa tempat. Mengubah satu saja menimbulkan bug yang tidak tertangkap build.

| Nilai | Tempat |
|---|---|
| Durasi larut warp 1100ms | `FADE` di `warp.ts`, `.warp.cover` di `global.css` |
| Batas burger beranda 700px | `global.css` (dua `@media`), `home-menu.ts`, script inline `HeaderControls.astro` |
| Batas tampilan HP perjalanan 820px | `global.css` (dua `@media`), `app.ts` (`coarseSnap`, `sizes`), `train3d.ts` (`computeFraming`, `loadTexture`) |
| Tahun lahir paling awal 1900 | `landing.ts` (`minDate`, `parseBirth`), `app.ts` (`enter`), `i18n.ts` (`invalidOld`, dua bahasa) |
| Awal arsip 16 Juni 1995 | `ARCHIVE_START` di `apod.ts`, enam teks di `i18n.ts` |
| Contoh lahir 14 Maret 1995 | `Landing.astro` (`DEMO` dan `demo-cta`), `i18n.ts` (`eyebrow`, `heroCap`, dua bahasa), `README.md` |
| Warna latar `#070A15` | `--bg` di `global.css`, `theme-color` di `Base.astro` |
| Email kontak | Tiga tempat di `HeaderControls.astro` |
| Key `se:lang` | `home-menu.ts`, script inline `HeaderControls.astro` |
| Class `.arriving` | `nav.ts`, dua aturan di `global.css` |
