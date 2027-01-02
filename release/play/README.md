# Uji HP dan validasi teknik Formlab 1.14.0

Unduh [alat uji offline](https://raw.githubusercontent.com/rafaelvitoadrian/fitness-trainer-pose-estimation/v1.14.0/release/play/field.html) sebagai berkas HTML. Buka file dengan Chrome di laptop atau HP kedua. Simpan hasil sebelum menutup halaman. Jika browser menghalangi pembukaan berkas lokal, jalankan `python3 -m http.server 8765 --bind 127.0.0.1 --directory release/play` dari root proyek, lalu buka http://127.0.0.1:8765/field.html di komputer yang sama. Alat ini menyimpan data sementara dalam memori. Hasil JSON tidak berisi video.

## Uji langsung dengan HP

1. Cadangkan riwayat di Profil. Untuk Android 9 ke atas unduh [APK utama](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/download/v1.14.0/Formlab-1.14.0-release.apk). Untuk Android 8.0 atau 8.1 gunakan [APK Android 8](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/download/v1.14.0/Formlab-1.14.0-Android8.apk). Jangan memasang AAB secara langsung.
2. Buka APK, izinkan instalasi dari sumber tersebut hanya bila diperlukan, lalu matikan kembali izin itu. Jangan menghapus instalasi lama bila muncul masalah tanda tangan. Aplikasi yang ditandatangani ulang oleh Play dapat memerlukan HP terpisah.
3. Aktifkan mode pesawat, matikan Wi-Fi, lalu buka aplikasi. Contoh seharusnya menunjukkan 19 rep dan 91 (A). Buka Profil → Privasi dan data.
4. Pilih Mulai kamera → Bicep Curl → Lite. Aktifkan Tampilkan performa. Pilih Mulai latihan lalu Batal dan pastikan kamera belum berjalan. Hanya jika setuju, ulangi dan pilih Setuju dan lanjut. Uji penolakan izin kamera dan pemulihannya melalui Pengaturan → Aplikasi → Formlab → Izin.
5. Topang HP di tempat stabil, cukup cahaya, tubuh terlihat penuh. Rekam gerakan nyaman tanpa memaksakan beban. Hitung tiap lengan terpisah. Gunakan beberapa set singkat dengan jeda agar dapat mengamati tiga menit. Tekan Selesai sebelum batas bila perlu. Berhenti jika ada rasa sakit atau peringatan panas.
6. Catat FPS dan latensi saat bergerak, jumlah manual dan hasil aplikasi, baterai sebelum dan sesudah, serta suhu hanya jika terukur. Periksa jeda, suara, riwayat setelah aplikasi dibuka ulang dan ekspor. Isi tab **Uji HP** dan pilih Simpan hasil HP. Ulangi untuk Full dan Heavy pada kondisi yang sama. Unduh **uji-hp.json**. Jangan menebak nilai yang hilang.
7. Lanjutkan [checklist perangkat](../Checklist.md) dengan sesi hingga sepuluh menit termasuk jeda, kamera depan dan belakang, cahaya redup, perangkat kelas berbeda dan Android 16 dengan halaman memori 16 KiB. Ulangi lewat pengujian internal Play. Untuk pengukuran ADB pilihan lihat [Play](../Play.md).

Boleh kirim uji-hp.json setelah menghapus informasi pribadi dari catatan. Untuk masalah spesifik sertakan model HP, versi Android, langkah reproduksi, hasil yang diharapkan dan aktual. Hindari berbagi video pribadi.

## Untuk pelatih

Minta izin penggunaan dari semua orang yang terlihat, sepakati tujuan, lokasi penyimpanan, akses dan kapan data dihapus. Gunakan nama file anonim dan folder privat di luar Git. Pisahkan orang yang digunakan saat pengaturan model dari peserta pengujian. Berikan video asli tanpa skor aplikasi ke pelatih. Gunakan MP4 H.264 maksimal tiga menit. Sertakan variasi arah kamera, tipe tubuh, tempo, kondisi pencahayaan dan contoh tanpa gerakan lengkap. Jangan meminta peserta melakukan gerakan berbahaya.

| Latihan | Penandaan akhir | Fokus penilaian |
|---|---|---|
| Bicep Curl | Setiap lengan kembali setelah menekuk. Dua lengan boleh bertanda sama. | Rentang siku, gerak lengan atas dan ayunan badan |
| Squat | Kembali berdiri setelah turun | Kedalaman, kestabilan batang tubuh dan kontrol |
| Push Up | Kembali ke posisi atas | Kedalaman dan keselarasan bahu, pinggul serta kaki |
| Deadlift | Kembali berdiri setelah menekuk pinggul | Kontrol pinggul dan lutut serta posisi batang tubuh |
| Plank | Tandai awal dan akhir tahan yang valid | Garis tubuh dan kestabilan. Hitung hanya detik penuh tiap tahan. |

Di tab **Penilaian pelatih**, pilih file, latihan dan sudut. Gunakan kode pelatih samaran, lalu tandai waktu sesuai tabel. Tetapkan rubrik sebelum melihat hasil aplikasi. Pelatih memberi skor teknik 0–100 untuk keseluruhan klip berdasarkan gerakan lengkap. Untuk nol repetisi pilih konfirmasi tanpa gerakan dan jangan isi skor. Jangan memberi skor bila sudut kamera tidak memadai, pisahkan sebagai kasus tak ternilai. Simpan setiap klip lalu unduh **labels.json**. Simpan penilaian dua pelatih secara terpisah dan bahas selisih sebelum membekukan label acuan.

Letakkan labels.json bersama berkas video yang namanya sama. Pengolahannya dilakukan lokal. Ikuti [petunjuk evaluasi](../Play.md). Pilihan persetujuan metrik SDK pada perintah evaluasi diperlukan untuk rekaman di luar contoh. Jangan unggah rekaman ke GitHub. Simpan hanya hasil agregat untuk dibagikan. Angka dari video contoh tidak menjadi bukti akurasi independen.

### Cakupan anotasi

Formulir mendukung seluruh 18 latihan. Wall Sit menggunakan aturan waktu Plank. Untuk gerakan satu sisi, tandai setiap sisi yang kembali ke posisi awal. Pada gerakan bilateral, tandai satu siklus lengkap. Untuk evaluasi dua penilai, gunakan nama file dan sudut yang sama dengan dua kode pelatih yang berbeda. Ikuti [protokol evaluasi](../Play.md).
