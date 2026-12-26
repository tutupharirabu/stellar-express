# Stellar Express

**Siap menjelajah bintang di hari spesialmu.**

Stellar Express adalah situs web statis interaktif yang mengubah tanggal lahir menjadi sebuah perjalanan kereta malam melintasi arsip **Astronomy Picture of the Day (APOD)** NASA. Setiap ulang tahun menjadi satu jendela gerbong yang menampilkan foto APOD yang terbit pada hari itu, dari tahun kelahiran sampai tahun berjalan.

Dibangun dengan **Astro**, **Three.js**, dan **TypeScript**, tanpa framework UI tambahan. Situs ini mendukung dua bahasa (Indonesia dan Inggris), ramah aksesibilitas, serta tetap berfungsi tanpa WebGL atau saat animasi dimatikan.

## Fitur

- **Perjalanan ulang tahun APOD** — masukkan tanggal lahir, lalu setiap ulang tahun ditampilkan sebagai foto APOD NASA untuk tanggal tersebut.
- **Kereta malam 3D** — semua tahun bergerak sebagai rangkaian gerbong kereta di luar angkasa; setiap gerbong memiliki jendela dengan foto tahunnya. Jika WebGL tidak tersedia atau `prefers-reduced-motion` aktif, daftar kartu foto biasa dipakai sebagai fallback.
- **Contoh perjalanan di halaman depan** — galeri empat jendela APOD dari contoh kelahiran 14 Maret 1995, lengkap dengan tautan ke perjalanan contoh.
- **Panel detail APOD** — dialog berisi foto atau video APOD, judul, tanggal, ringkasan, kredit, tautan sumber NASA, dan resolusi penuh.
- **Pencarian tanggal cerdas** — menangani tanggal yang tidak ada di arsip APOD (dicari sampai 3 hari ke kiri/kanan), tahun kabisat (29 Februari digeser ke 28 Februari di tahun bukan kabisat), ulang tahun yang belum tiba, dan tahun sebelum arsip APOD dimulai.
- **Berbagi perjalanan** — bagikan tautan via X, WhatsApp, Instagram, atau salin tautan. Tanggal lahir ikut di URL `/perjalanan/?lahir=YYYY-MM-DD`.
- **Dua bahasa** — Indonesia di `/` dan `/perjalanan/`, Inggris di `/en/` dan `/en/perjalanan/`, lengkap dengan pemilih bendera di header.
- **Aksesibilitas** — skip link, landmark `main`, label ARIA, dialog native (`<dialog>`), fokus yang terjaga, atribut `lang`, live region, pengumuman status, dan kontrol "Jeda gerak".
- **Animasi latar** — video loop ASCII di hero dan footer, grain halus yang bisa diatur, serta transisi warp saat berpindah halaman.
- **Tampilan responsif** — navigasi tahun yang bisa di-swipe di ponsel, menu halaman untuk layar kecil, dan tombol kembali ke atas.

## Cara kerja

1. Pengunjung mengisi tanggal lahir di landasan (`/`) dengan format `DD-MM-YYYY` atau memilih lewat kalender. Validasi rentang: 1900 sampai hari ini.
2. Sistem menghitung tanggal ulang tahun dari tahun lahir sampai tahun berjalan. Tahun lahir ditampilkan sebagai usia 0 / "baru lahir".
3. Untuk setiap tanggal, situs meminta APOD ke NASA Science WordPress REST API (`/wp-json/wp/v2/apod-basic/YYMMDD`) langsung dari browser pengunjung.
4. Jika tanggal tidak tersedia, kandidat hari terdekat sampai 3 hari dicari dan diberi catatan. Tahun sebelum 16 Juni 1995 (awal arsip APOD) dikelompokkan sebagai satu kartu pra-arsip.
5. Hasil APOD disimpan di `localStorage` sehingga kunjungan berikutnya tidak meminta ulang data arsip yang sama.
6. Foto dimuat melalui endpoint transformasi gambar NASA (`dynamicimage/assets?w=...`) agar ukurannya lebih ringan. Tekstur jendela kereta disimpan selama sesi, jadi gulir cepat dari tahun awal ke akhir tidak membuat foto menghilang.
7. Di perjalanan, pengunjung dapat mengklik jendela atau kartu untuk membuka dialog detail, lalu berbagi tautan perjalanan.

## Rute

| Rute | Bahasa | Isi |
| --- | --- | --- |
| `/` | Indonesia | Landing: hero, pemilih tanggal lahir, galeri contoh, catatan |
| `/perjalanan/` | Indonesia | Perjalanan kereta 3D / daftar kartu APOD (`?lahir=YYYY-MM-DD`) |
| `/en/` | Inggris | Versi bahasa Inggris halaman landing |
| `/en/perjalanan/` | Inggris | Versi bahasa Inggris halaman perjalanan (`?lahir=YYYY-MM-DD`) |

Contoh perjalanan: `/perjalanan/?lahir=1995-03-14`.

## Menjalankan

Butuh **Node 22.23 atau lebih baru**.

```sh
npm install
npm run dev       # server pengembangan, http://localhost:4321
npm run check     # cek aturan desain: token, ukuran font, teks UI
npm run build     # hasil statis ke dist/
npm run preview   # lihat hasil build
```

Dependensi utama: **Astro** (static site + Fonts API), **Three.js** (kereta 3D, dimuat dinamis), dan **flatpickr** (kalender tanggal lahir).

### Variabel lingkungan (opsional)

Salin `.env.example` menjadi `.env` lalu sesuaikan teks tombol Bagikan:

| Variabel | Keterangan |
| --- | --- |
| `PUBLIC_SHARE_TITLE` | Judul berbagi untuk halaman Indonesia |
| `PUBLIC_SHARE_TEXT` | Teks berbagi untuk halaman Indonesia |
| `PUBLIC_SHARE_TITLE_EN` | Judul berbagi untuk halaman Inggris |
| `PUBLIC_SHARE_TEXT_EN` | Teks berbagi untuk halaman Inggris |
| `PUBLIC_SITE_URL` | Alamat publik situs (tanpa `/` di akhir); mengaktifkan canonical, `og:url`, `og:image`, dan hreflang absolut. Kosongkan saat pengembangan lokal |

Nilainya di-inline saat build; restart dev server atau jalankan `npm run build` ulang setelah mengubahnya.

`PUBLIC_SITE_URL` wajib diisi saat deploy agar tautan yang dibagikan menampilkan pratinjau gambar; jika kosong, tag tersebut tidak dikeluarkan sama sekali.

## Struktur proyek

```text
src/
├── pages/
│   ├── index.astro             / (Indonesia)
│   ├── perjalanan.astro        /perjalanan/ (Indonesia)
│   └── en/
│       ├── index.astro         /en/
│       └── perjalanan.astro    /en/perjalanan/
├── layouts/Base.astro          <head>, font, skip link
├── components/
│   ├── Landing.astro           hero, form tanggal, galeri demo, catatan
│   ├── Journey.astro           kereta 3D, strip tahun, kartu, dialog, berbagi
│   ├── Footer.astro            catatan APOD dan kredit
│   ├── HeaderControls.astro    pemilih bahasa, jeda gerak, menu kontak
│   ├── Avatar.astro            avatar di tombol dan menu kontak
│   └── MotionIcon.astro        ikon jeda/lanjutkan
├── i18n.ts                     kamus ID/EN, rute, nama bulan
├── lib/apod.ts                 hitung tanggal, ambil APOD, normalisasi, cache
├── scripts/
│   ├── landing.ts              validasi form, flatpickr, warp ke perjalanan
│   ├── demo.ts                 galeri contoh: panah dan titik halaman
│   ├── app.ts                  logika perjalanan, berbagi, dialog, status
│   ├── motion.ts               kontrol jeda/lanjutkan gerak
│   ├── nav.ts                  pindah beranda ⇄ perjalanan tanpa muat ulang, Back/Forward
│   ├── home-menu.ts            menu kontak dan burger beranda
│   ├── warp.ts                 kanvas bintang untuk transisi warp
│   ├── train3d.ts              adegan kereta 3D (Three.js)
│   └── train3d/                lokomotif, gerbong, rel, langit, benda langit,
│                               material, geometri, shader noise
└── styles/global.css           token desain dan seluruh komponen
public/
├── favicon.png
└── brand/                      seal, wordmark, emblem, ornamen, grain,
                                video loop ASCII hero & footer
scripts/check-design.mjs        pemeriksaan `npm run check`
design/themes/stellar-express/  DESIGN.md (design system) dan tokens.json
.agents/
├── rules/                      aturan kerja, desain, dan keamanan untuk agent
└── steering/                   konvensi, struktur, dan teknologi proyek
AGENTS.md                       pintu masuk untuk agent
```

## Catatan teknis

- **Kereta 3D** — Three.js diimpor dinamis: diunduh saat kolom tanggal mulai diisi, dipakai di halaman perjalanan. Adegannya dibangun bertahap dan shader dikompilasi di latar belakang supaya halaman tidak membeku. Satu gerbong berisi beberapa jendela per tahun; tekstur foto APOD dimuat sekali lalu disimpan selama halaman perjalanan terbuka agar gulir cepat tidak menampilkan jendela kosong. Objek langit latar (planet, asteroid, dan komet berekor) bergerak ringan selama kereta melaju.
- **Fallback foto** — tanpa WebGL atau dengan `prefers-reduced-motion`, perjalanan dirender sebagai daftar kartu biasa. Foto tidak memakai lazy-loading agar seluruh ulang tahun tetap tampil saat digulir cepat.
- **Data APOD** — diambil langsung dari browser pengunjung melalui REST API NASA Science, bukan dari server perantara. Tidak ada gambar APOD yang disimpan di repo ini.
- **Penanganan tanggal** — tanggal kosong di arsip dicari sampai ±3 hari dan ditandai "tanggal terdekat"; 29 Februari di tahun bukan kabisat memakai 28 Februari; ulang tahun yang belum tiba menampilkan tanggal kapan bisa kembali.
- **Bahasa** — semua teks UI ada di `src/i18n.ts`. Judul dan ringkasan APOD tetap berbahasa Inggris dan diberi atribut `lang="en"`.
- **Tipografi** — Familjen Grotesk untuk seluruh teks situs lewat Astro Fonts API; font diunduh saat build dan di-host sendiri, tanpa request ke Google saat situs dibuka.
- **Aksesibilitas & gerak** — skip link, landmark, label ARIA, dialog native, fokus yang dikembalikan, live region, dan tombol jeda di halaman utama yang menghentikan video latar serta animasi twinkle. `prefers-reduced-motion: reduce` menghormati preferensi pengguna sejak awal; di halaman perjalanan preferensi ini mengganti kereta 3D dengan daftar kartu foto.
- **Grain & latar** — grain memakai tekstur `public/brand/grain.webp` dan dapat diatur lewat token CSS `--grain-opacity` dan `--grain-size` di `src/styles/global.css`.
- **Transisi halaman** — `src/scripts/nav.ts` memindahkan beranda ⇄ perjalanan tanpa memuat dokumen baru: HTML tujuan diambil, isi `<body>` ditukar di balik warp, lalu alamatnya diganti lewat History API. Karena itu satu kanvas di `src/scripts/warp.ts` berjalan dari awal sampai akhir. Tiap halaman punya `enter()` dan `leave()` (`landing.ts`, `app.ts`); warp memudar saat `enter()` selesai: di perjalanan setelah kereta 3D dan fotonya siap (paling lama `PHOTOS_MS`), di beranda setelah gambar hero siap. Elemen perjalanan dan kereta 3D disimpan untuk kunjungan berikutnya. Back/Forward memakai jalur yang sama tanpa warp. Kalau pengambilan gagal atau gerak dikurangi, halaman dimuat seperti biasa.
- **Ganti bahasa di perjalanan** — `src/scripts/app.ts` mengambil halaman bahasa lain lalu menukar teksnya di tempat, jadi kereta dan posisi gulir tidak dimuat ulang. Struktur `Journey.astro` harus sama di kedua bahasa; kalau pengambilan gagal, halaman dimuat seperti biasa.

## Status & deploy

Situs live: **[stellarexpress.irfanzharauri.com](https://stellarexpress.irfanzharauri.com/)**, di-host di Cloudflare Pages (project `stellar-express`).

Setiap push ke `main` otomatis dibangun dan tayang, tanpa staging. Jalankan `npm run check` dan `npm run build` sebelum push, lalu cek situs live setelah deploy selesai.

Variabel `PUBLIC_*` untuk produksi diatur di Cloudflare Pages. Nilainya tertanam saat build, jadi perubahan baru terlihat setelah deploy ulang (**Deployments → Retry deployment**).

## Kredit & lisensi

- Gambar dan data berasal dari [NASA Astronomy Picture of the Day (APOD)](https://science.nasa.gov/apod/). Situs ini **tidak berafiliasi dengan NASA**.
- Gambar berlabel © adalah milik pemotret yang tercantum di kreditnya; untuk memakai ulang, mintalah izin langsung kepada pemiliknya. Gambar buatan NASA umumnya bebas dipakai dengan mencantumkan NASA sebagai sumber, tetapi logo NASA tidak boleh digunakan. Lihat [FAQ APOD](https://science.nasa.gov/apod/apod-faq/) dan [pedoman media NASA](https://www.nasa.gov/nasa-brand-center/images-and-media/).
- Data APOD diambil melalui REST API publik `science.nasa.gov`; situs ini tidak menyimpan salinan gambar APOD.
