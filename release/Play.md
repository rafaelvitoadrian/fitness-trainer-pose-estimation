# Persiapan Google Play · Formlab

## Paket dan status

Gunakan AAB bertanda tangan dari varian utama untuk jalur pengujian internal. AAB memerlukan Android 9 atau lebih baru. APK Android 8 mempunyai runtime MediaPipe lama dan hanya didistribusikan terpisah. Jangan memasang AAB langsung di HP. Gunakan APK atau instalasi dari jalur uji Google Play.

Paket menggunakan ID `id.formlab.mobile`, target API 36 dan tiga model lokal. Proses rilis memeriksa manifest, sertifikat setiap entri, model, audio, validasi bundletool dan perataan segmen ELF 64-bit untuk halaman 16 KiB. Hasil ini belum membuktikan kompatibilitas runtime di semua perangkat. Sebelum unggah, periksa persyaratan terbaru Play Console, ketersediaan ID paket, versionCode dan sertifikat upload yang terdaftar. Putuskan konfigurasi Play App Signing dengan mempertimbangkan kesinambungan sertifikat bagi pengguna APK lama. Jangan membagikan kunci privat dalam paket rilis.

## Pemeriksaan sebelum produksi

- Uji di HP fisik kelas bawah, menengah dan atas, termasuk perangkat 16 KiB. Dari checkout bertag, set `ANDROID_SERIAL` dan `BUILD_TOOLS` lalu jalankan `./release/device-test.sh /lokasi/Formlab-1.6.0-release.apk`. Skrip memasang pembaruan, meluncurkan aplikasi, dan mencatat versi serta memori awal. Selesaikan pengujian kamera, sesi 3 menit, panas, baterai, suara dan ekspor di [checklist](Checklist.md). Uji juga instalasi melalui Internal testing.
- Siapkan URL kebijakan privasi yang dapat diakses publik, informasi kontak serta prosedur penghapusan. Tinjau izin kamera, data kesehatan/kebugaran, pengungkapan sinkronisasi dan formulir Data safety berdasarkan perilaku aplikasi serta SDK yang benar-benar dirilis. Jangan mengklaim tidak ada transfer data bila sinkronisasi aktif.
- Ukuran manual disimpan di perangkat. Video kamera dan video pilihan diproses di perangkat. Sesi termasuk titik pose dapat dikirim ke server pribadi HTTPS bila sinkronisasi diaktifkan. Program memiliki kontrol terpisah. Memutuskan koneksi tidak menghapus salinan di server. Atur kebijakan retensi, pencadangan dan perlindungan akses server. Jangan membagikan kunci sinkronisasi.
- Lengkapi deklarasi aplikasi kesehatan, rating konten, target audiens, detail toko dan tangkapan layar. Lakukan pemeriksaan hak distribusi model, rekaman contoh, suara dan lisensi. Tinjau laporan prapeluncuran, crash, ANR dan pengujian tertutup sesuai persyaratan akun. Belum ada publikasi ke Play Store.

## Validasi independen

Gunakan video yang diizinkan. Pelatih menilai tanpa melihat keluaran aplikasi. Simpan kode pelatih anonim, sudut, ID latihan, repetisi atau detik tahan dan skor 0–100. Untuk latihan lengan, hitung tiap lengan sesuai definisi aplikasi. Simpan berkas di luar Git. Contoh format berikut hanya untuk menjelaskan kolom.

```json
[{"video":"latihan-01.mp4","consent":true,"coach":"P01","angle":"samping","exercise":"squat","count":8,"score":84}]
```

Jalankan `./build.sh`, lalu `ADDR=127.0.0.1:8429 bin/gerak`. Di terminal lain jalankan `node web/evaluate-videos.mjs /direktori/labels.json > metrik.json`. Gunakan Chromium dengan variabel `CHROMIUM` jika tidak tersedia di /usr/bin/chromium. Proses memuat aplikasi lokal lalu menonaktifkan jaringan untuk analisis, memutar ulang video per model, dan menghapus berkas pose sementara setelah selesai. Mode `--smoke` hanya menguji integrasi dengan data contoh.

Periksa jumlah klip dan pasangan skor, rata-rata galat absolut, bias hitungan bertanda, proporsi hitungan tepat, kecocokan grade, pengenalan dan kasus tanpa skor per latihan, model serta sudut. Periksa ulang video yang gagal, selisih pelatih dan pola kesalahan. Gunakan subjek pengujian terpisah dari subjek penyetelan. Evaluator tidak memverifikasi identitas pelatih atau izin penggunaan secara otomatis. Hindari klaim akurasi populasi sebelum validasi selesai.
