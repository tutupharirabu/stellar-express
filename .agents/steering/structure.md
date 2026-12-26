---
inclusion: always
---

# Stellar Express — Structure

Pohon direktori ada di `README.md` §Struktur proyek. File ini menjelaskan di mana kode baru diletakkan dan kontrak yang harus dijaga.

## Penempatan

| Yang ditambah | Tempat |
|---|---|
| Teks UI | `src/i18n.ts`, `id` dan `en` |
| Markup kedua bahasa | Komponen di `src/components/`, menerima `lang`. File di `src/pages/` hanya memilih bahasa dan metadata |
| Tombol di header kedua halaman | `HeaderControls.astro`, dibedakan dengan prop `page` |
| Perilaku beranda | `landing.ts`; galeri contoh `demo.ts`; menu `home-menu.ts` |
| Perilaku perjalanan | `app.ts` |
| Perpindahan halaman dan Back/Forward | `nav.ts` |
| Bintang transisi | `warp.ts` |
| Jeda video latar dan twinkle | `motion.ts` |
| Tanggal, pengambilan, dan cache APOD | `src/lib/apod.ts` |
| Adegan 3D | `train3d.ts` untuk kamera, jendela, dan loop; `train3d/` untuk bagian-bagiannya |
| Ukuran dunia 3D | `train3d/constants.ts` |
| Gaya | `global.css`, di bagian berkomentar yang sesuai |
| Aset merek | `public/brand/` |

## Siklus halaman

Beranda dan perjalanan bertukar isi `<body>` tanpa memuat dokumen baru, supaya warp tidak terputus. `nav.ts` mengatur keduanya lewat satu kontrak:

```ts
interface Page {
  enter(jumped: boolean): Promise<void>; // selesai saat halaman boleh diperlihatkan
  leave(): void;                         // melepas semua yang dipasang enter()
}
```

- `enter()` selesai berarti warp boleh memudar. Kalau tidak pernah selesai, pengunjung terjebak, jadi setiap penantian punya batas waktu: `PHOTOS_MS` di `app.ts`, 3 detik di `landing.ts`.
- `enter()` bisa dipanggil berkali-kali dalam satu dokumen.
- Listener global memakai `AbortSignal` milik kunjungan itu. Observer, timer, dan class di `<html>` dibersihkan di `leave()`.
- Hasil `await` diperiksa ulang sebelum dipakai, karena pengunjung bisa sudah pindah (`trip` di `nav.ts`, `ctl` dan `ctx` di `app.ts`, `buildSeq` di `train3d.ts`).
- DOM perjalanan disimpan dan dipakai lagi, jadi `app.ts` boleh mencari elemen sekali di tingkat modul. DOM beranda dibuat baru setiap kali, jadi `landing.ts` mencarinya di dalam `enter()`.
- `<script>` dari halaman tujuan tidak dijalankan saat bertukar. Perilaku baru dipanggil dari `enter()`.
- Kalau pengambilan gagal atau reduced motion aktif, `travel()` memuat halaman seperti biasa. Jalur itu harus tetap jalan.

## Ganti bahasa di perjalanan

`applyLang()` di `app.ts` mengambil halaman bahasa lain dan menyalin teksnya elemen demi elemen, sehingga kereta dan posisi scroll tidak berubah.

- Struktur `Journey.astro` harus sama di kedua bahasa. Jangan membuat cabang markup berdasarkan `lang`.
- Bagian baru di luar daftar `['.skip-link', '#strip', 'h1', '.results-head-wrap', '#to-top', '.foot', '#dlg']` harus ditambahkan ke daftar itu.
- Teks yang diisi script digambar ulang lewat `renderEntry()`, `when()`, `preEntry()`, dan `writeSummary()`.
- Beranda berganti bahasa dengan memuat halaman biasa; `se:lang` menjaga burger tetap terbuka.

## Batas adegan 3D

- `app.ts` hanya berbicara lewat interface `SkyTrain` (`setWindows`, `setWindow`, `focus`, `resize`, `setVisible`, `dispose`).
- Adegan dibangun sekali per dokumen. Kunjungan berikutnya hanya mengganti jendelanya, dan `leave()` mengosongkannya agar foto lepas dari memori.
- Kereta gagal dibuat atau konteks WebGL hilang → `fallbackToFlat()` mengganti ke daftar kartu.
- Tekstur jendela 384px di perangkat sentuh atau layar ≤ 820px, 1024px di lainnya. DPR dibatasi 1.5 di perangkat sentuh dan 2 di lainnya.
- `renderer.debug.checkShaderErrors` dimatikan demi frame pertama. Nyalakan sementara saat menyunting shader; tanpa itu kesalahan shader tidak dilaporkan.

## Class state di `<html>`

| Class | Dipasang oleh | Arti |
|---|---|---|
| `has-3d` / `no-3d` | `app.ts` | Kereta tampil / daftar kartu |
| `arriving` | `nav.ts` | Halaman baru masih tertutup warp |
| `motion-paused` | `motion.ts` | Video latar dan twinkle berhenti |
| `lang-changed` | `HeaderControls.astro`, `app.ts` | Pil bahasa sedang bergeser |
| `lang-live` | `app.ts` | Bahasa diganti tanpa muat ulang |

## File besar

`app.ts` (±1050 baris) dan `train3d.ts` (±720 baris) menampung banyak tanggung jawab. Logika baru yang berdiri sendiri masuk modul baru. Jangan memecah kode lama tanpa diminta.
