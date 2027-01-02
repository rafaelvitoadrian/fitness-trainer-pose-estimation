# Persiapan Google Play · Formlab

Lihat [materi toko dan matriks Data safety](play/Store.md) serta [lembar pengujian internal](play/Internal.csv).
## Paket dan status

Gunakan AAB bertanda tangan dari varian utama untuk jalur pengujian internal. AAB memerlukan Android 9 atau lebih baru. APK Android 8 mempunyai runtime MediaPipe lama dan hanya didistribusikan terpisah. Jangan memasang AAB langsung di HP. Gunakan APK atau instalasi dari jalur uji Google Play.

Paket menggunakan ID `id.formlab.mobile`, target API 36 dan tiga model lokal. Proses rilis memeriksa manifest, sertifikat setiap entri, model, audio, validasi bundletool dan perataan segmen ELF 64-bit untuk halaman 16 KiB. Hasil ini belum membuktikan kompatibilitas runtime di semua perangkat. Sebelum unggah, periksa persyaratan terbaru Play Console, ketersediaan ID paket, versionCode dan sertifikat upload yang terdaftar. Putuskan konfigurasi Play App Signing dengan mempertimbangkan kesinambungan sertifikat bagi pengguna APK lama. Jangan membagikan kunci privat dalam paket rilis.

## Pemeriksaan sebelum produksi

- Uji di HP fisik kelas bawah, menengah dan atas, termasuk perangkat 16 KiB. Dari checkout bertag, set `ANDROID_SERIAL` dan `BUILD_TOOLS` lalu jalankan `./release/device-test.sh /lokasi/Formlab-1.16.0-release.apk`. Skrip memasang pembaruan, meluncurkan aplikasi, dan mencatat versi serta memori awal. Selesaikan pengujian kamera, sesi 3–10 menit, panas, baterai, suara dan ekspor di [checklist](Checklist.md). Uji juga instalasi melalui Internal testing.
- Siapkan URL kebijakan privasi yang dapat diakses publik, informasi kontak serta prosedur penghapusan. Tinjau izin kamera, data kesehatan/kebugaran, pengungkapan sinkronisasi dan formulir Data safety berdasarkan perilaku aplikasi serta SDK yang benar-benar dirilis. Jangan mengklaim tidak ada transfer data bila sinkronisasi aktif.
- Ukuran manual disimpan di perangkat. Video kamera dan video pilihan diproses di perangkat. Sesi termasuk titik pose dapat dikirim ke server pribadi HTTPS bila sinkronisasi diaktifkan. Program memiliki kontrol terpisah. Memutuskan koneksi tidak menghapus salinan di server. Atur kebijakan retensi, pencadangan dan perlindungan akses server. Jangan membagikan kunci sinkronisasi.
- Lengkapi deklarasi aplikasi kesehatan, rating konten, target audiens, detail toko dan tangkapan layar. Lakukan pemeriksaan hak distribusi model, rekaman contoh, suara dan lisensi. Tinjau laporan prapeluncuran, crash, ANR dan pengujian tertutup sesuai persyaratan akun. Belum ada publikasi ke Play Store.

## Validasi independen

Gunakan video yang diizinkan. Pelatih menilai tanpa melihat keluaran aplikasi. Simpan kode pelatih anonim, sudut, ID latihan, repetisi atau detik tahan dan skor 0–100. Untuk latihan lengan, hitung tiap lengan sesuai definisi aplikasi. Simpan berkas di luar Git. Contoh format berikut hanya untuk menjelaskan kolom.

```json
[{"video":"latihan-01.mp4","consent":true,"coach":"P01","angle":"samping","exercise":"squat","count":3,"ends":[2.4,5.6,8.3],"score":84}]
```

Baca [privasi](Privacy.md) bersama peserta. Gunakan opsi `--accept-mediapipe-metrics` hanya bila setuju dengan pemrosesan metrik SDK. Jalankan `./build.sh`, lalu `ADDR=127.0.0.1:8429 bin/gerak`. Di terminal lain jalankan `node web/evaluate-videos.mjs /direktori/labels.json --accept-mediapipe-metrics > metrik.json`. Gunakan Chromium dengan variabel `CHROMIUM` jika tidak tersedia di /usr/bin/chromium. Proses memuat aplikasi lokal lalu menonaktifkan jaringan untuk analisis, memutar ulang video per model, dan menghapus berkas pose sementara setelah selesai. Mode `--smoke` hanya menguji integrasi dengan data contoh.

Periksa jumlah klip dan pasangan skor, rata-rata galat absolut, bias hitungan bertanda, proporsi hitungan tepat, kecocokan grade, pengenalan dan kasus tanpa skor per latihan, model serta sudut. Periksa ulang video yang gagal, selisih pelatih dan pola kesalahan. Gunakan subjek pengujian terpisah dari subjek penyetelan. Evaluator tidak memverifikasi identitas pelatih atau izin penggunaan secara otomatis. Hindari klaim akurasi populasi sebelum validasi selesai.

### Protokol untuk 18 gerakan

Buat formulir kosong dari daftar gerakan dengan `go run ./cmd/evaluate --template > /direktori-pribadi/labels.json`. Siapkan rekaman positif dan negatif untuk setiap gerakan. Gandakan baris untuk tiap sudut, variasi kondisi cahaya dan kelompok peserta. Gunakan kode pseudonim untuk subjek. Pisahkan peserta kalibrasi dari peserta pengujian. Minta dua pelatih memberi label secara independen lalu selesaikan perbedaan sebelum menjalankan model. Jangan unggah klip, identitas, persetujuan atau titik tubuh ke Git maupun CI.

Isi `ends` dengan waktu akhir setiap repetisi dalam detik, berurutan sejak awal video. Dua lengan yang selesai bersamaan mendapat dua entri. Untuk plank dan wall sit, tandai setiap detik tahan lengkap. Pada kontrol negatif gunakan hitungan nol, array kosong dan skor null. Simpan klip yang sulit, termasuk gerak parsial dan jeda. Kolom TP, FP dan FN memakai pencocokan satu-ke-satu dalam toleransi ±0,5 detik. Nilai precision atau recall kosong saat penyebut nol. Hitungan yang sama bisa menyembunyikan satu kejadian terlewat dan satu kejadian berlebih. Metrik `TimedClips` memisahkan bukti berwaktu dari label lama. Tinjau FN dan FP per gerakan, sisi pandang dan model sebelum menetapkan ambang penerimaan bersama pelatih.

### Pengujian internal dan tertutup

1. Cocokkan sertifikat, package ID dan kode versi 36 di Play Console. Instal AAB melalui jalur internal pada perangkat milik penguji. Periksa pembaruan dari versi sebelumnya dan instalasi baru dalam mode pesawat. Simpan hasil laporan prapeluncuran tanpa data pribadi.
2. Jalankan checklist di ponsel kelas bawah, menengah dan atas. Gunakan `SAMPLES=23` pada skrip perangkat untuk mengambil sampel selama sekitar 11 menit. Bandingkan FPS analisis yang tampil di aplikasi dengan memori PSS, frame UI lambat, status termal, suhu baterai dalam sepersepuluh °C dan level baterai. Catat pengaruh USB yang mengisi daya. Uji tiap model dan Auto secara terpisah. Jangan menyamakan suhu baterai dengan suhu CPU.
3. Tinjau [draf kebijakan](Privacy.md) bersama penanggung jawab. Isi Data safety untuk video lokal, kesehatan/kebugaran, data sesi dan titik tubuh pada sinkronisasi sukarela, keamanan transmisi dan penghapusan sesuai konfigurasi operator. Tinjau SDK dan mekanisme ekspor manual. Lengkapi deklarasi Health apps untuk fungsi latihan dan pelacakan kebugaran. Hindari klaim diagnosis.
4. Undang penguji tertutup setelah hasil internal disetujui, catat masalah dan uji perbaikan. Ikuti ketentuan akun Play Console mengenai penguji dan lama uji. Persetujuan pemilik diperlukan untuk promosi produksi.

## Sprint 21 · Membandingkan dua penilai

Gunakan formulir offline untuk 18 gerakan di dua perangkat atau profil terpisah. Pilih satu jenis latihan per klip dan kode pelatih berbeda. Penilai bekerja mandiri tanpa melihat skor aplikasi atau label satu sama lain. Simpan dua ekspor sebagai `a.json` dan `b.json` di direktori video yang sama. Jangan kirim video, label atau nama pribadi ke Git. Jalankan perintah dari akar proyek setelah menyiapkan Go dan dependensi web.

```sh
node web/evaluate-videos.mjs /data/a.json --second /data/b.json --check-only > kecocokan.json
```

Pemeriksaan ini memvalidasi format, izin, jalur, pasangan klip dan urutan label tanpa melakukan inferensi. Tinjau selisih penilaian. Setelah menyiapkan server lokal dan membaca serta menyetujui pemberitahuan metrik SDK, jalankan evaluasi terpisah.

```sh
node web/evaluate-videos.mjs /data/a.json --second /data/b.json --accept-mediapipe-metrics > evaluasi.json
```

Keluaran `interCoach` membandingkan jumlah, skor dan waktu akhir berurutan hanya ketika jumlah cocok untuk metrik waktu. `models` dan `secondModels` membandingkan prediksi Lite, Full dan Heavy terhadap tiap penilai secara terpisah pada pose yang sama. Hasil per latihan dan sudut memuat F1 kejadian (toleransi 0,5 detik), galat waktu akhir absolut rata-rata untuk pasangan cocok, proporsi klip negatif dengan hitungan palsu dan jumlah klip positif yang terlewat seluruhnya. Nilai null berarti penyebut tidak tersedia. Jangan menggabungkan rep dengan detik tahan. Pengukuran ini belum memvalidasi lintasan barbel, program adaptif atau batas pergantian latihan. Gunakan pembanding independen tersendiri untuk masing-masing fitur.
