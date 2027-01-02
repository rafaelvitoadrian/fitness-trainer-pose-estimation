# Formlab 1.16.0 · Materi Google Play Indonesia

**Status** Draf untuk pemeriksaan penerbit. Belum dikirim ke Play Console. Paket Android utama id.formlab.mobile, kode 36, min API 28 dan target API 36. APK Android 8 kode 35 hanya untuk distribusi terpisah.

## Listing

**Nama** Formlab

**Deskripsi singkat** Hitung repetisi, tinjau teknik, dan bandingkan rentang gerak secara offline.

**Deskripsi lengkap**

Letakkan ponsel agar tubuh terlihat utuh. Pilih satu dari 18 latihan, lalu gunakan kamera atau video yang sudah Anda rekam. Formlab memperkirakan pose untuk menghitung repetisi atau durasi tahan. Tinjau setiap gerakan untuk melihat tempo, sudut sendi dan bagian yang perlu diperhatikan.

Pilih satu gerakan yang terasa nyaman sebagai acuan pribadi. Bandingkan posisi awal dan titik balik pada sisi tubuh yang sama. Anda bisa mengganti, menonaktifkan, atau menghapus acuan kapan saja. Perbandingan ini terpisah dari grade standar.

Pilih model Lite, Full atau Heavy sesuai kemampuan perangkat. Analisis dapat berjalan tanpa internet. Simpan riwayat di perangkat, buat cadangan terenkripsi, atau sambungkan server pribadi jika ingin menyinkronkan latihan.

Hasil kamera dipengaruhi posisi tubuh, pencahayaan, dan bagian tubuh yang tertutup. Formlab bukan perangkat medis dan tidak memberikan diagnosis. Jangan memaksakan gerakan untuk mengejar angka. Konsultasikan masalah kesehatan dengan tenaga kesehatan.

**Catatan versi** Simpan rentang nyaman sebagai acuan pribadi. Lihat selisih sudut dan pilih perbandingan berdasarkan proporsi tubuh. Kelola acuan di Profil tanpa mengubah riwayat latihan.

## Pemeriksaan penerbit

- Usulan kategori Kesehatan dan Kebugaran. Deklarasikan aktivitas dan kebugaran fisik, pelacakan latihan dan ukuran tubuh. Periksa fitur tambahan sesuai formulir terkini. Tidak mengklaim terapi, diagnosis, pemantauan klinis atau validasi medis.
- Usulan audiens dewasa 18+ perlu keputusan penerbit. Isi kuesioner IARC berdasarkan build akhir dan konten contoh. Jangan menetapkan rating sendiri. Periksa status iklan, pembelian, akses pengguna, dan tautan luar pada formulir aktual.
- Peninjau dapat mencoba video contoh, latihan dan riwayat tanpa akun. Kamera memerlukan izin dan persetujuan metrik SDK. Server pribadi opsional memerlukan alamat HTTPS dan kunci milik pengguna. Jangan sertakan kredensial dalam listing.
- Gunakan tangkapan Android dari pengujian APK bertanda tangan untuk tag ini. Pilih layar tanpa wajah pribadi, kunci, informasi pengguna atau dialog sistem. Urutan yang disarankan ialah studio, laporan, program dan panduan. Verifikasi izin distribusi semua konten sebelum unggah.
- Konfirmasi kontak dukungan, identitas penerbit, operator server, kebijakan retensi dan URL privasi publik. Tinjau hak model, suara, video dan ilustrasi serta persyaratan Play yang berlaku sebelum publikasi.

## Catatan pembaruan

Sesuaikan saran jeda untuk tempo pelan terencana, lewati saran saat latihan dan bandingkan performa kamera tiap model secara lokal.

## Matriks Data safety

Cocokkan jawaban akhir dengan [kebijakan privasi](../Privacy.md), manifest AAB gabungan, konfigurasi operator dan pengungkapan SDK. Bedakan pemrosesan setempat, pengiriman keluar perangkat dan pembagian kepada pihak lain. Jangan mengisi semua jawaban dengan “tidak” hanya karena analisis bekerja offline.

| Data | Penggunaan dan tujuan | Transfer, kontrol dan penghapusan |
| --- | --- | --- |
| Kamera dan video pilihan | Estimasi pose lokal setelah persetujuan. Kamera opsional, tanpa mikrofon. | Tidak dikirim oleh sinkronisasi. File asal dan ekspor dihapus oleh pemilik. |
| Nama profil, ukuran, rasio segmen dan acuan | Personalisasi lokal terenkripsi. Input panjang diubah menjadi rasio. | Acuan tidak masuk cadangan atau server. Hapus acuan melalui Profil. Cadangan ukuran tubuh yang dibuat pengguna perlu dihapus terpisah. |
| Titik pose, jenis latihan, waktu, parameter video, penanda, target, beban dan ID sesi | Riwayat kebugaran. Sinkronisasi opsional untuk fungsi aplikasi. | HTTPS ke server yang dipilih pengguna. Hapus sesi saat terhubung dan verifikasi server. Operator menetapkan retensi salinan. Pemutusan koneksi saja tidak menghapusnya. |
| Program latihan | Jadwal dan rencana kebugaran. | Kontrol pengiriman terpisah ke server pribadi. Tinjau retensi dan prosedur penghapusan dengan operator. |
| Kunci koneksi dan metadata jaringan | Autentikasi server dan koneksi HTTPS. | Kunci dikirim ke server pilihan pengguna. Tinjau log alamat IP dan masa simpannya dengan operator. Cabut akses melalui rotasi kunci. |
| Metrik SDK MediaPipe | Google dapat menerima metrik penggunaan dan performa. | Periksa versi SDK dan pengungkapan vendor untuk jenis data, pengenal, tujuan, retensi dan pembagian sebelum menjawab. Uji persetujuan dan pembatalan. |
| Diagnostik lokal, cadangan dan ekspor | Pencatatan opsional dan berkas pilihan pengguna. | Ekspor manual dapat berisi data pribadi. Pengguna memilih lokasi dan penerima. Hapus berkas di tujuan secara terpisah. |

Izin utama CAMERA untuk analisis langsung dan INTERNET untuk jaringan opsional serta SDK. Tinjau izin tambahan hasil penggabungan manifest. Pastikan transport terenkripsi untuk setiap SDK dan layanan sebelum mencentang deklarasi enkripsi. Tentukan apakah transfer ke operator termasuk pengumpulan atau pembagian sesuai kendali penerbit dan ketentuan Play terbaru.

## Jalur internal

1. Cocokkan aplikasi, kode 36, sertifikat unggah dan Play App Signing. Periksa hak distribusi dan pemilik akun. Simpan SHA-256 AAB untuk audit.
2. Unggah AAB ke pengujian internal, tinjau peringatan SDK, ABI, library native, model dan kompatibilitas 16 KiB. Batasi akses pada penguji berizin. Jangan mempromosikan ke produksi.
3. Uji instalasi baru dari tautan Play dan pembaruan dari build Play terdahulu dengan sertifikat yang sesuai. Verifikasi riwayat sebelum dan sesudah pembaruan. Pisahkan pengujian instalasi APK langsung.
4. Jalankan [checklist](../Checklist.md) dalam mode pesawat. Periksa pembatalan izin dan persetujuan, kamera, ekspor, tiga model, serta acuan lokal setelah proses aplikasi dimulai ulang.
5. Isi [lembar hasil](Internal.csv) per perangkat. Lampirkan ringkasan prapeluncuran yang tersedia, crash, ANR, reproduksi dan tindak lanjut tanpa identitas atau token penguji. Tandai hasil yang belum tersedia dengan jelas.
