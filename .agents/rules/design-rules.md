---
description: Aturan kerja UI Stellar Express - discovery, token, komponen, gerak, aksesibilitas, teks, dan gerbang kualitas visual. Baca sebelum mengubah UI, lalu lanjut ke DESIGN.md.
globs: ["src/components/**", "src/layouts/**", "src/styles/**", "src/i18n.ts", "src/scripts/**", "public/brand/**", "design/**"]
---

# Stellar Express — Design Rules

**Berhenti dan buka `design/themes/stellar-express/DESIGN.md` sebelum menulis markup atau CSS.** File ini hanya mengatur cara bekerja; nama token, daftar komponen, dan angka gerak hanya ada di sana. Kalau berbeda, `DESIGN.md` yang berlaku.

## 1. Sebelum mengubah UI

1. Baca `DESIGN.md`.
2. Cari komponen dan token yang sudah ada di `global.css`. Jangan membuat varian baru untuk kebutuhan yang sudah tertutup.
3. Tentukan state yang terdampak: memuat, kosong, gagal, belum tiba, nonaktif, fokus.
4. Tentukan perilakunya di HP, tanpa WebGL, dan dengan reduced motion.
5. Perubahan arah visual besar diajukan dulu. Untuk beberapa pilihan, tunjukkan perbandingannya.

## 2. Token dan komponen

- Pakai token `:root`. Cari namanya di `global.css` sebelum menulis `var(--…)`: token yang tidak ada gagal tanpa pesan. Kebutuhan baru mendapat token peran baru, bukan nilai mentah.
- Tombol memakai salah satu class di `DESIGN.md` §6: `.btn`, `.btn-ghost`, `.linkbtn`, `.nudge`, `.close`, `.demo-arrow`. CSS tambahan untuk satu tombol hanya boleh mengatur posisi, bukan warna, font, border, atau padding.
- Token berubah → perbarui `global.css`, `DESIGN.md`, dan `tokens.json` di perubahan yang sama.
- Panel bersudut potong memakai daftar selector `:is(form, .ticket, …)` yang sudah ada. Tambahkan selector ke sana, jangan menyalin gayanya.
- Tidak menambah font, library ikon, warna aksen, atau set ornamen.

## 3. Yang tidak dipakai

- Emoji sebagai ikon, glassmorphism (`backdrop-blur`), teks gradien, badge pill di atas judul, deretan statistik, dan grid kartu ikon.
- Ungu sebagai warna aksi. Ungu hanya hidup di nebula, tepi panel, dan bayangan tipis; emas adalah satu-satunya aksen.
- Fade-in saat scroll dan `hover: scale`.
- `transition: all`.

## 4. Gerak

- Gerak harus punya tugas: umpan balik, perubahan state, atau kesinambungan ruang.
- Nilai durasi dan easing diambil dari `DESIGN.md` §7. Keluar lebih cepat daripada masuk.
- Setiap gerak baru punya perilaku `prefers-reduced-motion`, dan bisa disela di tengah jalan tanpa melompat.
- Kelancaran dinilai dari rekaman atau frame time di versi build, bukan dari membaca kode.

## 5. Aksesibilitas

Target WCAG 2.2 AA:

- Kontras teks ≥ 4.5:1 dan batas kontrol ≥ 3:1. Teks di atas foto atau video diukur terhadap bagian paling terang di belakangnya.
- Target sentuh minimal `--hit` (44px).
- `:focus-visible` selalu terlihat. Elemen dengan `clip-path` melepas potongannya saat fokus, karena potongan itu ikut memotong garis fokus.
- Kontrol ikon punya `aria-label`; SVG dekoratif `aria-hidden="true"`.
- Menu dan dialog menutup dengan Escape dan mengembalikan fokus ke pemicunya.
- Judul dan ringkasan APOD memakai `lang="en"` di kedua bahasa.

## 6. Teks

- Teks UI ditulis di `src/i18n.ts` untuk `id` dan `en` sekaligus.
- Pesan gagal menyebut apa yang terjadi dan langkah berikutnya.
- Tanggal di teks statis memakai `\u00A0` agar tidak patah baris.

## 7. Referensi

- Referensi luar menjawab satu keputusan konkret: catat apa yang diambil dan tidak.
- Kirim hanya query teks generik ke layanan luar. Jangan mengunggah screenshot, kode, atau aset tanpa izin.
- Gaya visualnya orisinal. Jangan menyalin aset, karakter, atau logo dari game atau penerbit mana pun, dan jangan memakai logo NASA.

## 8. Gerbang kualitas

Sebelum menyatakan selesai, periksa di browser:

- Beranda dan perjalanan, ID dan EN, di 390px, 820px, dan 1280px.
- Fokus keyboard, state yang terdampak, dan reduced motion.
- Tidak ada teks yang terpotong atau menabrak, dan tidak ada layout yang bergeser.
- Tidak ada nilai mentah baru di luar daftar `DESIGN.md` §10.

Review per bagian dulu, lalu layar utuh. Agent yang menulis kode tidak menilai hasilnya tanpa melihat render.
