# Stellar Express — Agent Rules

Aturan yang mengikat semua agent di repo ini, melengkapi `AGENTS.md` dan `.agents/steering/**`. Kalau bertentangan, ikuti `engineering-rules.md` §Rule precedence.

| File | Kapan dibaca |
|---|---|
| `engineering-rules.md` | Setiap task |
| `design-rules.md` | Menyentuh UI, gerak, atau teks UI |
| `security-rules.md` | Menyentuh data luar, URL, storage, embed, atau dependensi |

`description` dan `globs` di frontmatter membuat omp menampilkan aturan ini otomatis di daftar aturannya. Agent lain menemukannya lewat `AGENTS.md`.

## Skills routing

Pilih satu skill yang paling khusus. Tabel ini titik awal, bukan daftar larangan.

| Tugas | Skill |
|---|---|
| Penyebab bug belum jelas | `investigate-first` |
| Perbaikan bug terarah | `surgical-patch` |
| Fitur baru | `lean-build` |
| Refactor tanpa mengubah perilaku | `safe-refactor` |
| Validasi akhir | `verify-and-stop` |
| Review kode | `code-review-expert` |
| Audit UI/UX | `emil-ui-review`, `better-interface` |
| Tipografi | `emil-typography`, `better-typography` |
| Warna, kontras, token | `emil-color`, `better-colors` |
| Membuat atau memperbaiki gerak | `emil-animate`, `emil-animations` |
| Mengaudit gerak yang ada | `emil-improve-animations` |
| Swipe, scroll, dan gestur | `emil-gestures`, `emil-mobile-native` |
| Kalender dan form tanggal | `emil-forms-and-inputs` |
| Layout bergeser | `emil-fix-layout-shift` |
| FPS, beban halaman, ukuran bundle | `emil-performance`, `web-perf`, `tbt-profiling` |
| Menulis ulang teks UI | `better-writing`, `emil-unslop-writing` |
| Mencatat koreksi desain dari user | `emil-learn-taste` |
| Persiapan rilis | `emil-prep-for-prod` |

Untuk pertanyaan Three.js/WebGL, cek dokumentasi versi yang terpasang di `package.json`, bukan ingatan.

## Agents routing

| Agent | Kapan dipakai |
|---|---|
| `scout` | Lokasi kode belum diketahui |
| `ui-ux-expert` | Desain, implementasi, dan review UI |
| `task` | Implementasi multi-langkah |
| `sonic` | Perubahan mekanis dengan hasil yang sudah pasti |
| `performance-engineer` | Diagnosis FPS dan waktu muat |
| `reviewer` | Review perubahan sebelum commit |
| `qa-verifier` | Uji di browser |

Saat mendelegasikan:

- Beri setiap agent file yang tidak beririsan. `global.css`, `i18n.ts`, dan `nav.ts` dipakai kedua halaman, jadi hanya satu pemilik per putaran.
- Agent utama menjalankan build dan uji browser terakhir. Laporan agent bukan bukti sebelum dicek.
