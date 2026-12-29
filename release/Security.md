# Pengamanan Formlab 1.8.0

Dokumen ini adalah tinjauan defensif manual dengan acuan [Claude Security 0.13.1](https://github.com/anthropics/claude-plugins-official/tree/c9308d8f85c0dd11919e9c9620743e5246980241/plugins/claude-security). Pada verifikasi lokal, Claude Code 2.1.358 memuat plugin 0.13.1 dengan `--plugin-dir` dan status aktif untuk sesi itu. Konfigurasi terisolasi tidak masuk ke akun Anthropic. Tidak ada laporan otomatis atau sertifikasi keamanan dari Anthropic. Pengujian lokal dan CI memeriksa perilaku yang dijelaskan di bawah.

## Model ancaman dan asumsi

Formlab ditujukan untuk seorang pengguna dengan perangkat pribadi dan, jika diaktifkan, satu server pribadi. Jaga kerahasiaan video, titik pose, profil, ukuran tubuh, program, kunci sinkronisasi, cadangan dan kunci penandatangan. Pertahankan keutuhan riwayat, hasil penilaian serta paket distribusi.

| Batas kepercayaan | Pengamanan | Tanggung jawab yang tersisa |
|---|---|---|
| Kamera dan file pengguna → aplikasi | Model lokal. Data video tetap di perangkat. Mikrofon dinonaktifkan untuk web. Layanan analisis Go membatasi ukuran dan jumlah frame. | Periksa izin kamera dan lindungi hasil ekspor, PDF serta video yang dibagikan pengguna. |
| Aplikasi → perangkat | Riwayat dan profil terenkripsi. Pemulihan cadangan .flb memerlukan frasa sandi. API dikecualikan dari cache offline. | Perangkat yang terbuka, kode origin yang dipercaya, atau operator perangkat dapat melihat data saat digunakan. Terapkan penguncian layar. |
| Browser → origin Formlab | Konten aktif dan koneksi jaringan dibatasi ke origin sendiri. Kompilasi WebAssembly lokal diizinkan. Evaluasi string sebagai JavaScript dinonaktifkan. Panduan pose memakai SVG. | Host dengan HTTPS di origin khusus. Hindari skrip pihak ketiga. CSS inline masih diizinkan. |
| Perangkat → server opsional | Sinkronisasi dengan token pribadi. Caddy hanya meneruskan jalur yang terdaftar. API memakai no-store. Container dijalankan sesuai konfigurasi deploy. | Pemegang token bisa mengakses dan mengubah seluruh data tersinkron. Jangan gunakan satu token untuk banyak pengguna. Operator dapat membaca JSON. Enkripsi disk dan cadangan server. Ganti token yang terpapar, lalu sambungkan kembali perangkat. |
| Kode → paket | CI memeriksa hash model, pengujian web, Android, Go dan lint. Jalur lokal menandatangani paket di luar Actions. CD memeriksa sertifikat dan upgrade. Tag Docker stabil mengikuti pemeriksaan paket dan digest multiarsitektur. | Lindungi main, tag dan akses tulis. Simpan kunci asli di penyimpanan terpisah. Verifikasi sertifikat APK dan checksum rilis. Untuk pemasangan yang harus tetap, gunakan digest image. |

## Pengujian yang dapat diulang

- Jalankan `go test ./...`, `go vet ./...`, `node --test web/core.test.mjs` dan `sha256sum -c models.sha256` dari root. Uji server mencakup kebijakan browser dan privasi endpoint.
- Gunakan [CI](../.github/workflows/docker-publish.yml) untuk perangkat emulasi, sinkronisasi dengan server uji kosong, pemulihan cadangan, izin kamera, pemrosesan offline dan kesetaraan hasil 18 gerakan. Jangan hubungkan tes ke data produksi.
- Lihat [alur penandatanganan](README.md) dan [daftar pengujian HP](Checklist.md). Periksa kondisi server sebenarnya, pengelolaan akses, pemulihan setelah kehilangan perangkat dan kewajiban privasi sebelum distribusi Google Play.

## Menggunakan plugin pada Claude Code

Gunakan Claude Code 2.1.196 atau lebih baru, Python 3.9+ dan akun yang diizinkan. Pastikan pemilik kode menyetujui pengiriman konteks dan penggunaan kuota sebelum memulai sesi. Pakai checkout bersih tanpa data pengguna, .env, keystore, konfigurasi pribadi atau salinan cadangan.

Untuk mengikuti revisi yang dirujuk, ambil sumber resmi di luar repositori aplikasi. Contoh dari direktori yang memuat kedua proyek berikut memakai plugin hanya untuk satu sesi.

```sh
git clone --filter=blob:none --no-checkout https://github.com/anthropics/claude-plugins-official.git plugins-official
git -C plugins-official checkout --detach c9308d8f85c0dd11919e9c9620743e5246980241
claude plugin validate "$PWD/plugins-official/.claude-plugin/marketplace.json"
cd fitness-trainer-pose-estimation
claude --plugin-dir "$PWD/../plugins-official/plugins/claude-security"
```

Untuk mengikuti versi marketplace yang dapat berubah, gunakan perintah ini di Claude Code. Tambahkan marketplace hanya bila belum tersedia.

```text
/plugin marketplace add anthropics/claude-plugins-official
/plugin install claude-security@claude-plugins-official
/reload-plugins
```

Mulai percakapan bersih dengan `/claude-security:threat-model`. Jelaskan siapa yang dapat membuka layanan dan perangkat, pihak yang dipercaya, data yang diproses dan batas izin baca. Bedakan server pribadi dari instalasi publik. Tinjau sebelum mengizinkan penulisan `.claude-security/threat-model.md`. Pastikan tidak ada token, rahasia atau data pribadi yang ikut di-commit. Integrasi Claude berbayar tidak diaktifkan di CI proyek.
