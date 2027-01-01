# Sprint 22 · Formlab 1.12.0

## SCRUM-5 dan SCRUM-6 · Pelacakan lokal

Pada video asli, buka pengukuran barbel. Gunakan kamera diam, satu bidang gerak dan dua titik dengan jarak diketahui. Contohnya, tandai kedua ujung penggaris dan masukkan panjang aktualnya dalam cm. Arahkan waktu ke awal gerakan.

- Mode penanda mendeteksi satu stiker magenta kontras di ujung barbel. Gunakan penanda yang jelas dan singkirkan objek magenta lain dari bingkai. Pada kisi 192 × 144, komponen harus memiliki minimal 9 piksel dan panjang sisi maksimal 30 piksel.
- Tanpa stiker, ketuk detail kontras pada ujung barbel dan pilih Lacak dari titik terakhir. Mesin membandingkan tekstur 13 × 13 dengan korelasi ternormalisasi minimal 0,84 dalam jarak 20 piksel per sumbu. Kandidat berbeda dengan selisih skor kurang dari 0,07 memutus pelacakan.
- Kedua metode berjalan lokal melalui Go, JNI atau WebAssembly. Tidak perlu mengunduh bobot baru. Titik dicari setiap 0,1 detik sampai batas 32 posisi. Untuk melanjutkan, periksa titik terakhir, urungkan posisi keliru, geser waktu dan ketuk posisi benar. Ulangi untuk memulai pengukuran terpisah setelah oklusi. Riwayat tanpa video hanya mendukung penanda manual.
- Penanda mengikuti warna atau pola pilihan. Objek serupa dapat tertukar dan kamera bergerak mengubah laju. Angka merupakan estimasi proyeksi 2D yang memakai waktu presentasi bingkai di Android dan waktu sampel yang diminta di web, bukan alat ukur kecepatan bersertifikat. Periksa lintasan sebelum menggunakan hasil. Jangan menyambungkan posisi dari objek yang berbeda.

### Acuan yang dapat diulang

Jalankan `go test ./internal/pose -run Bar -bench Bar`. Pola berpindah 3 piksel tiap 100 ms selama 20 posisi, skala 96 piksel/m. Target 0,3125 m/s dengan toleransi 0,00001 m/s dan galat pusat di bawah 0,01 piksel untuk input sintetis tanpa kompresi. Kedua metode harus menolak pola kosong, ambigu atau berpindah terlalu jauh. Waktu CPU lokal per pencocokan sekitar 0,025 ms untuk warna dan 0,53 ms untuk tekstur pada AMD EPYC 9V45. Angka ini tidak mencakup dekode video.

Klip buatan sendiri androidTest/assets/bar.mp4 berisi 12 bingkai persegi magenta 12 × 12 yang bergerak pada 10 Hz dan empat bingkai tanpa objek. Tes web dan Android mengharapkan 11–13 posisi sebelum jejak hilang. Simulasi ini tidak mengukur akurasi pada beban nyata. Untuk uji lapangan, gunakan video samping berizin dan acuan waktu serta posisi independen. Pisahkan klip tanpa barbel, oklusi, perubahan pencahayaan dan dua objek. Catat galat posisi, galat kecepatan, alarm palsu, pertukaran target, persentase jejak hilang serta latensi per perangkat. Tetapkan ambang uji lapangan bersama penguji sebelum pengukuran.

## SCRUM-7 · Inventaris distribusi

| Materi | Bukti dan tindakan |
| --- | --- |
| Kode Formlab dan komponen Affect | Pertahankan pemberitahuan MIT di LICENSE dan web/AFFECT-LICENSE. |
| Web, Manrope dan Space Grotesk | web/package-lock.json mengunci versi. web/notices.mjs menyertakan pemberitahuan paket dan lisensi font SIL OFL 1.1 dalam NOTICE.txt. Periksa ulang cakupan paket tanpa teks lisensi lokal. |
| MediaPipe Lite, Full dan Heavy | models.sha256 mengunci ketiga berkas. Tautan sumber di web/notices.mjs. Arsipkan syarat distribusi bobot dari penyedia sebelum persetujuan produksi. Lisensi SDK saja tidak membuktikan izin bobot. |
| Android | Lihat android/app/build.gradle untuk versi CameraX, Compose dan MediaPipe. Tinjau pemberitahuan dependensi transitif di kedua varian. |
| 32 klip WAV lokal | eSpeak NG 1.52 bahasa Indonesia, teks di web/coach-lines.json. Periksa kembali izin keluaran suara untuk distribusi. |
| sample.mp4 dan panduan.mp4 | Masuk melalui b42929e. Bukti lisensi media dan persetujuan subjek belum ditemukan. Minta bukti atau ganti dengan rekaman berizin dan perbarui fixture serta gambar toko. |
| bar.mp4 | Pola geometri sintetis khusus androidTest. Tidak disertakan dalam APK atau AAB rilis. |

Hak edar belum dinyatakan lengkap. Jangan mengunggah ke produksi Play sebelum bukti atau penggantian tersedia.

## SCRUM-8 · Verifikasi pemilik Play Console

Paket id.formlab.mobile. Kode 28 untuk AAB dan APK utama, 27 untuk APK Android 8. Sertifikat publik pembanding dari rilis GitHub 1.11.0 memiliki SHA-256 E4:22:06:BD:F0:25:C4:F7:B6:B9:8C:17:0F:50:E8:7B:12:16:8D:81:F1:A0:97:B5:52:85:06:5A:EF:C0:9D:5F.

Konfirmasikan pemilik aplikasi, ketersediaan paket, kode tertinggi yang pernah dipakai dan sidik jari upload melalui App integrity. Kunci penandatanganan Play yang berbeda dapat menggagalkan pembaruan langsung APK GitHub. Bila kode sudah digunakan, buat versi baru. Simpan hanya hasil verifikasi publik. Jangan unggah kunci privat, token atau sandi. Status akun belum diverifikasi.
