# Formlab Android 1.15.0 · Uji di HP

## Sebelum memasang

Uji tombol Batal pada dialog Sebelum analisis. Kamera atau pemrosesan video tidak boleh dimulai. Tekan Setuju dan lanjut hanya bila menyetujui penjelasan metrik MediaPipe. Buka Profil → Privasi dan data untuk membacanya kembali.

- Android 9 ke atas menggunakan Formlab-1.15.0-release.apk. Android 8.0 dan 8.1 menggunakan Formlab-1.15.0-Android8.apk. Gunakan hanya satu APK sesuai versi Android. Sediakan ruang untuk berkas sekitar 127 MiB dan proses pemasangan.
- Jika memakai 1.2 dan perlu menjaga riwayat, lakukan sinkronisasi dari 1.2 ke server pribadi, cek sesi di web, lalu pasang 1.15.0. Buka **Riwayat → Sinkronisasi** dan hubungkan lagi. Model pilihan dan profil perlu diatur ulang. Jika belum dapat mencadangkan riwayat penting, tunda pembaruan di HP itu.
- Uji pelacakan dengan video berizin, acuan panjang dan satu stiker magenta. Uji pula titik bertekstur, kehilangan objek, urungkan dan koreksi manual dalam mode pesawat.
- Setelah memasang, nonaktifkan lagi izin pemasangan dari sumber luar. Formlab tidak membutuhkan izin mikrofon. Berikan izin kamera hanya saat diperlukan.

## Sprint 25 · Acuan pribadi

Buka sesi sendiri di mode pesawat, pilih repetisi stabil lalu Acuan pribadi. Periksa posisi awal dan titik balik. Coba mengisi hanya satu panjang, lalu kedua panjang. Simpan, muat ulang, dan bandingkan sisi yang sama. Ganti acuan. Nonaktifkan, aktifkan, lalu hapus melalui Profil. Pastikan skor dan grade tetap serta tidak ada acuan tersisa setelah aplikasi ditutup dan dibuka kembali. Untuk plank, bandingkan posisi tahan tanpa memasukkan panjang.

## Sprint 24 · Catatan HP fisik

Status awal semua kategori belum diuji di HP fisik. Isi satu baris per model Lite, Full dan Heavy selama 3–10 menit di mode pesawat. Pisahkan APK Android 8 dan APK utama. Ulangi untuk HP kelas bawah, menengah, atas dan perangkat 16 KiB. Catat sumber pengukuran dan tulis “tidak tersedia” untuk sensor yang tidak dapat dibaca.

| HP, kelas, Android, ABI, ukuran halaman | Versi lama → baru, APK | Model, menit | FPS, latensi ms | Suhu °C dan baterai % awal → akhir | Hasil dan langkah reproduksi |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

Periksa izin ditolak dan diterima, pembatalan persetujuan, jeda bersuara, ekspor, cadangan dan riwayat sesudah pembaruan. Buka rincian repetisi → Bandingkan sisi tubuh. Coba tampilan cermin dan satu sisi tertutup. Pastikan tidak ada selisih palsu ketika sendi tertutup. Jangan lampirkan video pribadi atau kunci.

## Uji penerimaan

| Langkah | Hasil yang diharapkan |
| --- | --- |
| Buka Lihat laporan → Analisis set. | Contoh menunjukkan 10 rep kanan dan 9 kiri. Tinjau #6 dan Acuan #2 memutar lengan kiri. |
| Buka Urutan gerakan pada contoh. | Bicep Curl terdeteksi. Ketuk bagian untuk memutar, lalu uji video berisi dua latihan berbeda. |
| Ukur barbel dan beri tiga tanda pada waktu berbeda setelah kalibrasi. | Periksa garis sambung, urungkan titik terakhir, simpan dan buka ulang. Laju dan jarak dihitung ulang. |
| Buka kembali sesi 1.14.0 di mode pesawat. | Riwayat tetap terbaca, termasuk analisis set dan CSV baru. |
| Coba plank lalu lepas dan ulangi. | Tampil dua set terpisah tanpa angka laju gerak. |
| Pilih rep ke-9 pada contoh. | Sisi kanan menampilkan target pribadi dan sinyal pose. CSV mencantumkan target. Sudut 3D boleh kosong. |
| Tutup sendi yang wajib terlihat pada kedua sisi di tengah rep. | Tidak ada skor untuk siklus yang terputus. Mulai ulang dari posisi awal. |
| Lakukan plank, lalu tinggalkan posisi. | Durasi utuh bertambah per detik. Hitungan aktif kembali ke nol saat posisi lepas. |
| Buka pertama kali dalam mode pesawat. | Studio memuat video contoh. Bicep Curl menunjukkan 19 rep, skor 91 dan A. |
| Perbarui 1.6.0 dengan sesi dan profil yang sudah diisi, lalu buka tanpa jaringan. | Riwayat lama, nilai dan ukuran tetap terbaca setelah migrasi dan buka ulang. |
| Aktifkan mode gelap, TalkBack atau pembaca layar serta ukuran teks besar. | Judul, fokus, isian, status kamera dan tombol dapat dijangkau. Coba lebar 320 dp dan mode lanskap. |
| Buat cadangan .flb di web, pulihkan di Android dan lakukan sebaliknya. Coba sandi salah, ubah satu byte lalu coba berkas asli dua kali. | Data yang rusak ditolak. Sesi, program dan ukuran lama dipertahankan tanpa duplikasi, kredensial tidak ikut. |
| Aktifkan penghitung kegagalan, ekspor laporan, lalu matikan. | Laporan hanya memuat platform dan jumlah. Penghitung dihapus saat fitur dimatikan. |
| Pilih tiga set 12 rep dan jeda 30 detik. Tutup sebagian sendi, lalu lakukan sesi lebih dari tiga menit. | Batas 5 menit, visibilitas berubah. Pastikan riwayat, nilai dan sinkronisasi sesuai. |
| Buka Program dan atur hari, tingkat serta fokus. Pilih hari latihan, ubah urutan gerakan dan buka kembali aplikasi tanpa internet. | Pilihan tersimpan. Hari lain tetap mengikuti jadwal. |
| Mulai dari jadwal lalu periksa layar kamera. | Gerakan, target, set dan beban dapat ditinjau dan diubah. |
| Pilih tanggal dengan sesi pribadi yang valid. | Titik kalender dan daftar sesi cocok. Video contoh tidak menambah rekor atau pencapaian. |
| Buka Progres lalu pilih 7, 28 dan 90 hari. Ketuk kelompok otot, gerakan lalu rekor. | Tabel membandingkan dua periode. Rekor membuka sesi asal. Tanpa data muncul tanda pisah atau keterangan. |
| Jalankan dua set, aktifkan suara jeda, coba lewati jeda lalu ulangi hingga suara terdengar. | Hitungan tetap saat istirahat, lanjut setelah jeda. Total putar ulang sesuai kamera. |
| Catat dua ukuran pada dua tanggal, buka ulang offline dan hapus satu. | Selisih benar. Ukuran tidak muncul di perangkat lain. |
| Bandingkan tiga sesi gerakan yang sama dengan rincian nilai. | Fokus pribadi menunjukkan indikator, jumlah sesi dan perubahan nilai. |
| Aktifkan sinkronisasi program di dua perangkat dan ubah jadwal saat offline pada keduanya. | Konfirmasi versi yang dipertahankan saat tersambung kembali. |
| Geser waktu, ketuk grafik siku, lutut atau badan. | Waktu video, pose dan penunjuk grafik mengikuti pilihan. |
| Pilih satu repetisi dan ketuk Putar ulang. | Video mulai dari awal repetisi dan berhenti di akhir. Lihat saran dan rincian nilai. |
| Ketuk Bandingkan tiga kali pada repetisi aktif. | Simulasi sasaran, lalu repetisi terbaik lain dari sisi yang sama jika tersedia, lalu kembali ke pose asli. |
| Ketuk Ukur, pilih panjang acuan, tandai dua ujung acuan, tandai posisi awal, majukan waktu, lalu tandai posisi akhir. | Muncul estimasi kecepatan dalam m/s pada bidang gambar. |
| Ketuk Mulai kamera, pilih Lite, satu set dan dua repetisi. Berdiri dengan tubuh masuk bingkai, lakukan dua gerakan penuh. | Periksa hitungan terhadap gerakan sebenarnya, lalu cek sesi di Riwayat. Untuk curl, tiap lengan dihitung terpisah. |
| Ulangi dengan Full dan Heavy. Catat perangkat, versi Android, kelancaran dan suhu. | Ketiganya bisa dimulai tanpa mengunduh model. Performa bergantung pada perangkat. |
| Pilih Plank atau Wall Sit. Atur dua set pendek dan lepaskan posisi di antara set. | Set berikutnya memerlukan pelepasan posisi. Total laporan menunjukkan jumlah detik valid. |
| Buka Unggah video dan pilih MP4 H.264 berdurasi paling lama 3 menit. | Analisis selesai tanpa koneksi. Coba ekspor PDF, CSV, GIF pose dan satu video sebelum mengganti sesi. |
| Tutup dan buka ulang aplikasi dalam mode pesawat. | Riwayat, nama profil dan model pilihan tersimpan. Putar ulang riwayat memakai kerangka pose. |
| Opsional, sambungkan internet dan sinkronkan sesi dengan server pribadi. | Periksa sesi yang sama di web. Video sumber dan profil tidak disalin ke server. |

Jika kamera dan perekaman tidak dapat aktif bersamaan, aplikasi menyimpan titik pose. Jika ekspor WebM tidak didukung encoder, coba MP4. Skor teknik adalah estimasi, terutama saat anggota tubuh terhalang atau pencahayaan kurang.

## Pelatih offline

1. Aktifkan mode pesawat, buka **Mulai kamera**, pilih model **Auto**, aktifkan suara dan tampilan performa.
2. Keluarkan kaki dari bingkai. Pastikan hitungan belum bertambah. Masuk kembali dan tahan posisi sebentar sampai panduan menyatakan siap. Periksa warna biru untuk pembingkaian, jingga untuk koreksi dan hijau untuk posisi terkendali.
3. Lakukan dua set. Pastikan ada saran setiap set. Jika latihan terdeteksi berbeda, periksa saran sebelum menekan **Hitung ulang**. Data sesi awal tetap tersimpan.
4. Catat model terpilih, FPS analisis, latensi dan memori pada menit pertama dan terakhir. Ulangi dengan Lite, Full dan Heavy pada kondisi kamera yang sama. Catat level baterai awal dan akhir, status termal jika tersedia serta apakah perangkat terasa panas. Hentikan pengujian jika perangkat terlalu panas.
5. Di web, buka situs melalui HTTPS atau localhost. Tunggu **Siap offline** di panel model sebelum memutus koneksi dan memuat ulang. Periksa kamera, analisis video, suara, ekspor dan riwayat. Sambungkan lagi untuk sinkronisasi.
