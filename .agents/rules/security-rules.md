---
description: Aturan keamanan dan privasi Stellar Express - data NASA, tanggal lahir di URL, storage, embed, env publik, dependensi.
globs: ["src/lib/**", "src/scripts/**", "src/layouts/**", "src/components/**", "astro.config.mjs", "package.json", ".env.example"]
---

# Stellar Express — Security Rules

Situs ini statis: tidak ada server, akun, atau database. Risikonya ada di data luar yang ditampilkan, tanggal lahir pengunjung, dan isi repo yang publik.

## Rahasia dan env

- Semua variabel `PUBLIC_*` tertanam di file JavaScript yang bisa dibaca siapa pun. Jangan pernah menaruh API key atau token di sana.
- `.env` tidak di-commit. Variabel baru didokumentasikan di `.env.example` dan tabel env `README.md`.
- Jangan menulis kredensial, path lokal, atau data pribadi baru ke dokumen, commit, atau screenshot di repo.

## Data APOD (data luar)

- Teks dari NASA masuk ke DOM lewat `h()` atau `textContent`. `innerHTML`, `insertAdjacentHTML`, dan `set:html` dilarang untuk data ini.
- HTML dari API hanya di-parse dengan `DOMParser` di `src/lib/apod.ts` untuk diambil teks dan URL-nya, tidak pernah disisipkan ke halaman.
- URL dari API yang dipakai sebagai `href`, `src` gambar, atau `src` iframe berasal dari `Apod` hasil `normalize()`, bukan langsung dari respons mentah.
- YouTube disematkan lewat `youtube-nocookie.com`. Atribut `allow` iframe tetap terbatas pada `encrypted-media; picture-in-picture; fullscreen`.
- Tautan ke tab baru memakai `rel="noopener"`.

## Tanggal lahir pengunjung

- Tanggal lahir hanya boleh berada di URL `?lahir=YYYY-MM-DD` dan `history.state`. Jangan mengirimnya ke analitik, log, atau layanan lain.
- URL itu memuat tanggal lahir, jadi gambar pihak ketiga tetap memakai `referrerpolicy="no-referrer"`.
- Validasi berlaku di dua pintu: `parseBirth()` di `landing.ts` dan `enter()` di `app.ts`. Rentangnya 1900-01-01 sampai hari ini.

## Penyimpanan browser

- `localStorage` hanya untuk cache APOD dengan prefix `apod-v8:`. Naikkan versinya saat bentuk `Apod` berubah, karena cache lama dibaca tanpa validasi.
- `sessionStorage` hanya untuk `se:lang`.
- Setiap akses storage dibungkus `try/catch`: storage bisa diblokir atau penuh.

## Dependensi

- Jalankan `npm audit` sebelum menambah atau memperbarui paket, dan commit `package-lock.json` bersamanya.
- Jangan menjalankan `npm audit fix --force`: perintah itu boleh melompati versi mayor.

## Celah yang sudah diketahui

Belum diperbaiki. Jangan diperlebar, dan sebutkan kalau pekerjaanmu menyentuhnya.

- `absolute()` di `apod.ts` tidak memeriksa skema URL, sehingga URL `javascript:` lolos ke `src` iframe video. Hanya bisa dieksploitasi kalau respons NASA sendiri disusupi. Tautan `permalink` juga dipakai tanpa pemeriksaan.
- Situs live belum mengirim header Content-Security-Policy. Script `is:inline` di `HeaderControls.astro` perlu hash atau nonce kalau CSP dipasang.
