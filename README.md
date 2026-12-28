# Formlab 1.1

Studio analisis gerakan berbahasa Indonesia. Server dan mesin penilaian ditulis dalam Go. Web dan Android menjalankan mesin yang sama sebagai WebAssembly. React 19 mengelola tampilan dan MediaPipe Pose Landmarker Lite membaca 33 titik tubuh. Model dan aset tersedia lokal. Aplikasi tidak mengirim video pengguna ke server.

## Catatan gym pribadi

Pilih latihan, beban tambahan, set dan target. **Riwayat** menampilkan perkembangan tujuh hari dan filter per gerakan. Android dapat digunakan sepenuhnya offline. Untuk memakai riwayat yang sama di web dan HP, ikuti [panduan sinkronisasi dengan Docker dan HTTPS](deploy/README.md). Kirim hanya data pose dan rincian sesi pribadi ke server yang Anda kelola. Sinkronisasi nonaktif secara bawaan. Setiap server memakai satu kunci pribadi untuk semua perangkat pemiliknya.

## Pasang di Android

1. Gunakan **Formlab-1.1-debug.apk** pada Android 8.0 atau yang lebih baru dengan Android System WebView terkini. Ini APK uji, belum rilis Play Store. Cocokkan hash SHA-256 dengan daftar dalam paket rilis.
2. Buka APK dan izinkan pemasangan dari aplikasi pengunduh bila diminta. Matikan lagi izin pemasangan setelah selesai.
3. Buka Formlab. Putar contoh, tekan salah satu repetisi, dan buka laporan. Izinkan kamera hanya ketika memakai kamera langsung. Menu unggah menggunakan pemilih berkas Android.
4. Uji kamera depan dan belakang, video pribadi, simpan CSV, cetak PDF, lalu buka Riwayat. Nonaktifkan koneksi data untuk mengecek aset lokal. Rekaman WebM memerlukan MediaRecorder dan captureStream pada WebView. Jika kamera ditolak, aktifkan di Setelan → Aplikasi → Formlab → Izin.

APK memakai WebView yang memuat aset internal HTTPS, dan izin internet untuk sinkronisasi opsional. Kunci debug tidak disertakan. Build dari kunci berbeda tidak dapat memperbarui APK yang sudah terpasang. Ekspor data sebelum menghapus aplikasi. Untuk rilis, gunakan kunci produksi milik pengembang, uji perangkat fisik, lalu buat AAB bertanda tangan di Android Studio.

## Pasang Docker dari arsip

Untuk Intel atau AMD 64-bit jalankan dua perintah berikut.

```sh
docker load -i formlab-1.1-linux-amd64.tar.gz
docker run --name formlab --restart unless-stopped --read-only --cap-drop ALL -d -p 127.0.0.1:8080:8080 formlab:1.1-amd64
```

Untuk ARM 64-bit seperti Apple Silicon gunakan berkas dan tag yang sesuai.

```sh
docker load -i formlab-1.1-linux-arm64.tar.gz
docker run --name formlab --restart unless-stopped --read-only --cap-drop ALL -d -p 127.0.0.1:8080:8080 formlab:1.1-arm64
```

Buka **http://localhost:8080**. Cek `http://localhost:8080/health`. Jalankan hanya satu varian. Kamera browser memerlukan localhost atau HTTPS tepercaya. IP LAN melalui HTTP biasanya tidak bisa memakai kamera. Perintah ini menjalankan mode lokal. Untuk akses HP gunakan [konfigurasi HTTPS](deploy/README.md). Docker tidak perlu akses ke kamera host.

## Gunakan Studio

- Pilih latihan yang sesuai sebelum merekam atau mengunggah. Mesin menilai latihan yang dipilih dan tidak mengenali jenis latihan secara otomatis. Durasi maksimal 180 detik. Untuk kompatibilitas gunakan MP4 H.264. Pengambilan sampel video dilakukan tiap 100 ms dengan waktu media. Kamera memakai jam monoton.
- Rekam satu orang dari posisi kamera tetap setinggi pinggul. Usahakan semua sendi terlihat. Mulai dengan ekstensi penuh untuk squat, curl, push up, dan deadlift. Deadlift dimulai berdiri, turun, lalu berdiri lagi. Shoulder press dimulai dengan siku menekuk. Latihan yang dilihat dari samping perlu satu sisi tubuh yang jelas.
- Ketuk kartu repetisi untuk menuju puncak gerak, melihat bagian skor, memutar ulang dan mengekspor GIF pose. Label sudut mengikuti sendi utama. Menu grafik memilih siku, lutut atau kemiringan badan terhadap vertikal. Punggung diwakili garis bahu–pinggul, bukan pengukuran kelengkungan tulang belakang.
- Tombol lapisan pertama menampilkan simulasi sudut sasaran 2D sepanjang repetisi. Tekanan kedua menampilkan repetisi lain dengan skor tertinggi pada sisi yang sama, bila tersedia. Tekanan ketiga menonaktifkan lapisan. Simulasi geometris ini belum dikalibrasi oleh pelatih dan tidak menyatakan postur ideal seseorang.
- Untuk kecepatan barbel, tekan ikon bidik dekat tombol layar penuh. Masukkan panjang benda acuan dalam cm. Tandai kedua ujungnya, lalu posisi pusat barbel saat mulai. Geser waktu dan tandai pusat yang sama saat selesai. Nilainya adalah jarak lurus terkalibrasi dibagi selisih waktu dalam m/s. Pilih benda acuan di bidang yang sama dan kamera diam. Ini pengukuran manual perpindahan 2D rata-rata, tanpa pelacakan barbel otomatis.
- Laporan dapat dicetak atau disimpan sebagai PDF. CSV memuat waktu, sisi, sudut utama, lutut, kemiringan badan, skor, grade dan saran. Ekspor video WebM tanpa suara berjalan selama pemutaran. Tunggu hingga selesai untuk menyimpan seluruh video.
- Video pribadi dan rekaman kamera hanya tersedia selama sesi aktif. Titik pose, metadata sesi dan penanda yang disimpan berada di IndexedDB lokal. Riwayat memutar kerangka tanpa berkas video pribadi. Profil hanya nama tampilan. Pengguna yang berbagi profil browser juga berbagi riwayat. Hapus sesi lewat ikon tempat sampah atau bersihkan data situs. Data SQLite versi Python tidak diimpor otomatis.

## Cara penilaian

Ada 18 aturan di `internal/pose/engine.go`. Squat, push up, deadlift, jumping jack, lateral raise, shoulder press, tricep dip, glute bridge, leg raise dan calf raise dihitung per siklus. Bicep curl, hammer curl, lunge, side lunge, high knees dan mountain climber dihitung per sisi. Kedua sisi yang selesai bersamaan dapat menghasilkan dua hitungan. Plank dan wall sit dihitung per detik utuh. Target kamera untuk tahan posisi memakai waktu berturut-turut, sedangkan laporan menjumlah semua detik valid.

Ambang visibilitas 0,5. Data hilang atau jeda lebih dari 0,75 detik memutus siklus yang terdampak. Gerakan harus melampaui ambang kedalaman dan kembali ke posisi awal dengan durasi minimum. Penghitungan menggunakan ekstensi awal yang teramati. Skor repetisi memakai rentang 30%, postur 25%, stabilitas 15%, tempo 15%, simetri 15%. Gerakan per sisi dan data satu sisi meniadakan simetri dan menormalisasi bobot. Untuk isometrik bobotnya 45%, 25%, 20%, 0%, 10%. Rerata skor unit dibulatkan satu kali untuk grade sesi.

| Skor | Grade |
|---|---|
| 95–100 | A+ |
| 90–94 | A |
| 85–89 | B+ |
| 80–84 | B |
| 75–79 | C+ |
| 70–74 | C |
| 60–69 | D |
| 0–59 | F |
| Belum ada unit valid | N/A |

Skor ini bersifat heuristik. Sudut kamera, perspektif, pakaian dan oklusi dapat mengubah hasil. Jangan gunakan sebagai penilaian medis atau jaminan teknik aman. Belum ada validasi independen oleh pelatih untuk 18 latihan.

## Build dan pengujian

Gunakan Go 1.24+, Node 24, npm, serta Chromium. Mesin produksi tidak membutuhkan Python. Direktori `legacy/` menyimpan aplikasi lama untuk referensi dan tidak masuk image atau APK.

```sh
go test -v ./...
go vet ./...
node --test web/core.test.mjs
./build.sh
docker compose up --build
```

Dockerfile menyalin binary dan web hasil build. Untuk menjalankan tanpa Docker, gunakan `bin/gerak` dari root. Uji UI dengan server aktif di port 8080 dari terminal lain.

```sh
export URL=http://127.0.0.1:8080 CHROMIUM=/usr/bin/chromium
node web/check.mjs
node web/live-test.mjs
node web/upload-test.mjs
```

Build Android setelah `./build.sh` dengan JDK 21, Android SDK Platform 35 dan Build Tools 35.0.0. Set `ANDROID_HOME` ke lokasi SDK dan jalankan `./android/build.sh`. APK dihasilkan di `bin/formlab-debug.apk`. Alternatif pengembangan tersedia di direktori `android/` untuk Android Studio dengan Gradle 8.11.1. Uji lokal memakai skrip SDK langsung.

API opsional tersedia di `GET /health`, `GET /api/exercises`, dan `POST /api/analyze`. Endpoint terakhir menerima JSON berisi `exercise`, `ratio` (lebar/tinggi), dan `frames`. Setiap frame berisi `t` dalam detik yang selalu naik serta `p` berupa maksimal 33 titik [x,y,visibility,z] ternormalisasi. Kirim daftar kosong untuk pose hilang. Batas server 8 MiB dan 4.000 frame. Browser menjalankan analisis lokal.

Untuk evaluasi pada data berlabel gunakan `go run ./cmd/evaluate labels.json`. Format contoh berikut memakai angka fiktif untuk menunjukkan skema, bukan acuan akurasi.

```json
[{"exercise":"squat","file":"squat-01.json","ratio":1.77778,"count":5,"score":82}]
```

File relatif terhadap manifest berisi array frame seperti `web/src/sample.json`. Gunakan hitungan dan nilai pelatih independen. Ukur galat absolut rata-rata, proporsi hitungan tepat, cakupan serta jumlah pasangan skor yang valid per latihan. Pisahkan subjek uji dari subjek untuk mengatur ambang.

Uji sinkronisasi pada server kosong sementara yang dijalankan dengan `FORMLAB_SYNC_DIR` dan `FORMLAB_SYNC_KEY`. Jalankan `node web/sync-test.mjs` dengan URL server loopback dan kunci uji yang sama. Tes menggunakan OpenSSL dan Chromium untuk menyimulasikan origin WebView, migrasi IndexedDB 1.0, transfer dua arah, pemutaran dan penghapusan offline. Uji fisik perangkat Android tetap diperlukan.

## Aset dan komponen

- affectUI Number Input Clean dari commit 3106265 untuk target dan panjang acuan. Lisensi MIT di web/AFFECT-LICENSE. Motion untuk dialog, Lottie Web untuk konfirmasi simpan, Anime.js untuk lingkaran nilai, Ola untuk kursor grafik.
- Konva untuk lapisan pose, Shifty untuk sinkronisasi pembanding, TweenJS untuk pengaturan waktu GIF, gifenc untuk encoding GIF. Two.js untuk diagram sendi dan Lume untuk titik 3D interaktif.
- Remotion dengan fungsi interpolasi Motion Canvas dan Manim Community menghasilkan tutorial senyap 12 detik di web/public/panduan.mp4. Sumber di tools/. Pembuatan ulang opsional memerlukan npm ci di tools, Remotion CLI, Chromium, FFmpeg dan Manim 0.19.0. Periksa ketentuan lisensi Remotion sebelum pemakaian komersial. Tidak ada proses rendering tutorial di ponsel.
- Video contoh diolah dari legacy/data/dumbel-workout.mp4 tanpa audio. Model lokal [MediaPipe Pose Landmarker Lite](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task). Teks lisensi dependensi disertakan pada /NOTICE.txt. Tinjau hak distribusi materi contoh sebelum publikasi toko aplikasi.

## Prioritas lanjutan

1. Validasi video berlabel dari beragam pengguna, kondisi cahaya, sudut dan perangkat, termasuk contoh yang tidak seharusnya dihitung. Bandingkan penilaian dua pelatih.
2. Uji perangkat Android kelas rendah dan menengah, konsumsi baterai, pemanasan, kamera depan/belakang, izin dan penyimpanan. Siapkan build rilis bertanda tangan.
3. Pelacakan piringan barbel otomatis dengan kalibrasi, grafik kecepatan fase angkat, dan rentang ketidakpastian.
4. Pustaka gerakan acuan berlabel pelatih, komentar berbasis waktu, laporan perkembangan dan berbagi terbatas atas persetujuan atlet.
