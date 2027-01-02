# Privasi Formlab 1.16.0

Dokumen kandidat untuk pengujian. Sebelum publikasi, operator harus menyediakan identitas pengelola, kontak dukungan, tanggal berlaku, URL publik dan kebijakan penyimpanan server yang sebenarnya.

## Data pada perangkat

Jika tampilan performa diaktifkan, ringkasan kamera terbaru per mode disimpan terenkripsi di perangkat. Ringkasan mencakup versi sistem atau browser, model, backend, resolusi, kecepatan, latensi, memori dan jika tersedia baterai serta suhu baterai. Hapus lewat Profil. Ringkasan ini tidak memuat video dan tidak disinkronkan.

Acuan pribadi bersifat opsional. Sudut dan rasio panjang segmen disimpan terenkripsi di perangkat. Panjang mentah hanya digunakan untuk menghitung rasio. Acuan tidak disertakan dalam sinkronisasi atau cadangan. Nonaktifkan untuk menghentikan perbandingan atau pilih Profil → Kelola acuan pribadi → Hapus acuan untuk menghapusnya.

Formlab menganalisis gambar kamera atau video yang Anda pilih untuk memperkirakan pose dan menghitung latihan. Kamera tidak memerlukan mikrofon. Video tidak diunggah oleh aplikasi. File asli tetap berada di lokasi asal. Rekaman kamera sementara di Android dibersihkan saat aplikasi dibuka kembali. Di web, tutup halaman untuk melepaskan rekaman. Berkas yang Anda ekspor dapat berisi data pribadi. Hapus salinannya secara terpisah.

Profil, sesi, titik pose, jadwal, ukuran tubuh dan kunci sinkronisasi disimpan terenkripsi di perangkat. Android memakai kunci acak untuk setiap catatan. Android Keystore melindungi kunci catatan tersebut. Web memakai kunci Web Crypto non-ekstraktabel yang disimpan di IndexedDB pada origin situs. Keduanya memakai AES-256-GCM. Identitas acak sesi dan preferensi antarmuka dapat terlihat pada penyimpanan. Enkripsi tidak melindungi perangkat terbuka atau kode situs yang disusupi. Formlab tidak menggantikan nasihat tenaga kesehatan.

## Pemrosesan oleh Google MediaPipe

Gambar dan video diproses di perangkat. MediaPipe dapat mengirim metrik penggunaan dan performa ke Google untuk mengukur dan meningkatkan layanan. Google tidak menerima gambar atau video melalui MediaPipe. Anda dapat membatalkan dan tetap memakai fitur tanpa analisis kamera atau video. Formlab meminta persetujuan pada setiap awal analisis. Lihat [penjelasan MediaPipe](https://github.com/google-ai-edge/mediapipe#readme) dan [kebijakan Google](https://policies.google.com/privacy).

Formlab bukan perangkat medis dan tidak mendiagnosis, mengobati, menyembuhkan atau mencegah penyakit. Untuk saran medis, hubungi tenaga kesehatan.

## Pilihan Anda

- Sambungan ke server pribadi bersifat opsional. HTTPS membawa koordinat pose, waktu, target, beban, parameter video, penanda pengukuran dan jenis latihan. Jadwal memerlukan persetujuan terpisah. Ukuran tubuh, nama profil, rekaman dan diagnostik tidak dikirim melalui sinkronisasi. Server pribadi menggunakan satu kunci akses untuk satu pemilik. Operator jaringan dapat melihat metadata koneksi.
- Hapus sesi melalui Riwayat dan ukuran melalui Progres. Untuk penghapusan tersinkron, tetap terhubung hingga proses selesai. Server menyimpan penanda penghapusan agar sesi tidak muncul lagi. Memutuskan koneksi menghapus kredensial lokal dan tidak menghapus server. Untuk menghapus seluruh program, penanda atau cadangan server hubungi operator. Untuk membersihkan seluruh perangkat, hapus data aplikasi atau data situs.
- Cadangan .flb dilindungi kata sandi pilihan Anda. FLB1 memakai PBKDF2-HMAC-SHA256 dengan 600.000 iterasi, salt acak 16 byte, AES-256-GCM, nonce 12 byte dan tag 16 byte. Tidak ada pemulihan kata sandi. Ekspor video, GIF, PDF dan CSV biasa tidak memakai perlindungan ini.
- Pencatatan kegagalan nonaktif secara bawaan. Jika diaktifkan, hanya penghitung galat tak tertangani yang disimpan. Laporan manual berisi platform dan jumlah kejadian. Matikan untuk menghapus penghitung. Tidak ada unggahan diagnostik otomatis dari aplikasi.

## Kontak dan penghapusan

Untuk pertanyaan teknis umum, gunakan [pelacak masalah Formlab](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/issues). Halaman ini bersifat publik. Jangan kirim data kesehatan, identitas, rekaman, token atau kunci. Kontak privat penerbit dan identitas operator layanan belum dikonfirmasi. Formlab mendukung server pribadi yang Anda konfigurasi sendiri. Jika server dikelola pihak lain, tanyakan kebijakan retensi dan saluran permintaan privat kepada pengelola sebelum mengaktifkan sinkronisasi.

1. Untuk menghapus satu sesi pada semua perangkat yang terhubung, hapus sesi dari Riwayat, sambungkan kembali perangkat bila offline, tunggu sinkronisasi dan periksa perangkat kedua. Penanda penghapusan mencegah pemulihan dari salinan lama.
2. Untuk menghapus data lokal, hapus pengukuran di Progres dan sesi di Riwayat. Bersihkan penyimpanan aplikasi atau data situs untuk menghapus seluruh data lokal termasuk kunci. Ini dapat menghilangkan akses ke data yang belum dicadangkan. Hapus ekspor dan cadangan secara terpisah.
3. Untuk meminta penghapusan lengkap dari server, hubungi pengelola melalui jalur privat. Operator perlu memastikan kepemilikan, menghentikan sinkronisasi, menghapus data aktif dan merencanakan penghapusan salinan cadangan, lalu mengonfirmasi hasil serta batas waktunya. Jangan mengandalkan pemutusan koneksi untuk menghapus data server.

## Catatan pengamanan operator

Pasang pada origin khusus melalui HTTPS. Jangan masukkan skrip pihak ketiga. Kebijakan konten mengunci sumber skrip ke origin sendiri, mengizinkan kompilasi WebAssembly untuk pemrosesan lokal dan membatasi koneksi web ke origin yang sama serta data lokal. Batasi akses volume sinkronisasi, aktifkan enkripsi disk dan cadangan pada host. Server menyimpan sesi dan program dalam JSON yang dapat dibaca operator. Jangan membagikan token atau mencatat header Authorization. Batasi permintaan melalui reverse proxy. Audit keamanan independen dan persetujuan dokumen ini masih diperlukan sebelum distribusi publik penuh.
