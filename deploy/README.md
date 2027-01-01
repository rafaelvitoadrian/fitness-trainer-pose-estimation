# Sinkronisasi Formlab 1.12.0

Di web, buka melalui HTTPS atau localhost dan tunggu **Siap offline** di pilihan model. Jika memperbarui instalasi, tutup semua tab lama lalu buka kembali saat terhubung. Android memuat model sejak pemasangan. Aktifkan sinkronisasi sesi di Riwayat dan, bila diinginkan, aktifkan sinkronisasi program secara terpisah di Program pada tiap perangkat. Saat jadwal bentrok, pilih versi yang ingin dipakai. Pengukuran tubuh tetap lokal. Progres dihitung dari sesi lokal sesuai tanggal setempat.

## Pakai hanya di HP

**Sebelum memperbarui dari 1.2**, buka **Riwayat → Sinkronisasi** pada aplikasi lama. Sambungkan ke server pribadi Formlab versi 1.2 atau lebih baru dan pastikan sesi muncul di web. Setelah memasang 1.12.0, sambungkan kembali ke server yang sama. Jika sudah menggunakan 1.3.x hingga 1.7.x, cukup perbarui APK tanpa menghapus aplikasi. Aplikasi native tidak dapat membaca IndexedDB milik versi lama secara langsung. Tanpa sinkronisasi, riwayat 1.2 tidak akan muncul di aplikasi native. Nama profil dan pilihan model perlu diatur ulang. Instalasi baru bisa langsung dipakai offline.

Pasang **Formlab-1.12.0-release.apk** di Android 9 atau yang lebih baru. Khusus Android 8.0 dan 8.1, pasang **Formlab-1.12.0-Android8.apk**. Pilih satu sesuai versi OS. Pilih **Mulai kamera**, gerakan, model (Lite, Full atau Heavy), beban tambahan (0 untuk latihan tanpa beban), set dan target. Izinkan kamera. Ketuk **Selesai** untuk menyimpan lebih awal. Gunakan **Unggah video** untuk menganalisis rekaman pribadi hingga tiga menit langsung di HP. Analisis tetap bekerja dalam mode pesawat. Riwayat memutar ulang kerangka. Simpan ekspor video sebelum meninggalkan sesi bila ingin menyimpan video beranotasi.

APK memuat seluruh model. Gunakan Lite dahulu dan coba Full atau Heavy jika HP tetap lancar. Perekaman kamera di Android memakai CameraX. Perangkat dengan batas aliran kamera dapat hanya menyimpan pose. APK release menggunakan ID terpisah dari debug 1.1. Untuk membawa sesi lama, hubungkan kedua aplikasi ke server versi 1.2 sebelum menghapus aplikasi lama.

## Hubungkan web dan Android

Satu server ditujukan untuk satu orang beserta perangkatnya. Langkah ini opsional. Siapkan server dengan Docker Compose, OpenSSL, DNS domain sendiri yang mengarah ke server serta port TCP 80 dan 443 terbuka untuk Caddy. Jalankan dari direktori yang berisi `compose.yaml` dan `Caddyfile`. Ganti nama domain di bawah. Gunakan nama tanpa https atau garis miring. Skrip membuat kunci acak sekali pada instalasi baru.

```sh
umask 077
if [ ! -e .env ]; then
  printf 'FORM_DOMAIN=gym.contoh.id\nFORMLAB_SYNC_KEY=%s\n' "$(openssl rand -hex 32)" > .env
fi
docker compose up -d
docker compose ps
```

- Compose menarik image Linux AMD64 atau ARM64 dari GHCR. Untuk memperbarui dari arsip 1.2, hapus pengaturan lama `FORMLAB_IMAGE` dari `.env` agar Compose memakai v1.12.0. Pertahankan domain, kunci dan volume yang sudah ada. Caddy memerlukan internet untuk mengambil sertifikat.
- Buka `https://gym.contoh.id/health` menggunakan domain Anda hingga muncul status ok. Jika gagal cek DNS, firewall dan `docker compose logs https`. Lalu buka alamat utama dari browser, pilih **Riwayat → Sinkronisasi**. Masukkan nilai setelah `FORMLAB_SYNC_KEY=` dari file `.env` di server pribadi. Pilih **Hubungkan dan gabungkan**.
- Buka menu yang sama di APK. Isi alamat lengkap seperti `https://gym.contoh.id` dan kunci yang sama. Jangan gunakan localhost pada HP untuk menunjuk komputer. Periksa alamat sebelum menyetujui pengiriman. Kunci memberi akses baca dan hapus seluruh riwayat. Jangan bagikan atau masukkan kunci ke Git.
- Mulai sesi pribadi di HP. Buka **Riwayat** di web dan cek jumlah, beban dan skor. Sesi contoh dikecualikan. Ketuk sesi untuk memutar pose. Ringkasan tujuh hari menghitung sesi pribadi, repetisi, detik tahan dan rerata skor sesi yang memiliki nilai.
- Sinkronisasi berjalan saat dibuka, setelah menyimpan atau menghapus, ketika kembali online, dan setiap menit saat aplikasi terlihat. Tombol **Sinkronkan sekarang** memulai ulang secara manual. Tanpa sinyal, perubahan menunggu di perangkat. Tunggu status **Tersinkron** sebelum menghapus data aplikasi atau memutus koneksi.
- Server menyimpan titik tubuh, pengukuran, waktu, jenis latihan, target dan beban dalam volume Docker `workouts`. Skor dihitung pada perangkat dari pose yang sama. Rekaman asli, nama file, profil, serta ekspor tetap di masing-masing perangkat. Data pose pribadi bersifat sensitif. Sambungan memakai HTTPS. Berkas server dan penyimpanan lokal tidak memiliki enkripsi tambahan dari aplikasi. Lindungi akses server dan perangkat. Kunci disimpan di localStorage pada web dan di preferensi privat aplikasi pada Android. Jangan gunakan browser bersama.
- Aktifkan waktu otomatis pada perangkat. Untuk penyuntingan sesi yang sama, waktu simpan terbaru berlaku. Penghapusan mengalahkan perubahan lama dan menyisakan ID untuk mencegah sesi muncul kembali. **Putuskan koneksi** menghapus kunci lokal dan mempertahankan data. Menghubungkan ke server lain akan menggabungkan seluruh sesi pribadi yang tersedia.
- Cadangkan volume dan `.env` dengan aman. Hindari `docker compose down -v` yang menghapus volume. Untuk mengganti kunci ubah `.env`, jalankan `docker compose up -d` lalu hubungkan ulang tiap perangkat. Jalankan satu proses server per volume.

## Menjalankan Go langsung

Dari root repositori setelah `./build.sh`, jalankan perintah berikut untuk pengujian lokal. Variabel direktori dan kunci minimal 32 karakter harus tersedia agar API aktif.

```sh
export FORMLAB_SYNC_KEY="$(openssl rand -hex 32)"
export FORMLAB_SYNC_DIR="$PWD/sync-data"
ADDR=127.0.0.1:8080 bin/gerak
```

Akses web dari komputer itu melalui `http://localhost:8080`. APK memerlukan HTTPS tepercaya. Endpoint `GET /api/sessions` memberikan indeks. Gunakan `GET`, `PUT` atau `DELETE` pada `/api/sessions/{id}` dengan header `Authorization: Bearer <kunci>`. Batas 8 MiB per sesi. Server menolak bidang tambahan, termasuk video. Perangkat membaca indeks terlebih dahulu dan hanya bertukar sesi berbeda.


## Image gabungan atau terpisah

Image `ghcr.io/rafaelvitoadrian/fitness-trainer-pose-estimation:v1.12.0` memuat web dan server Go dalam satu container. Paket ini paling sederhana untuk pemakaian pribadi. Untuk pengguna 1.1, perbarui juga Caddyfile agar permintaan Full dan Heavy diizinkan.

Jika ingin memperbarui backend dan web secara terpisah, gunakan file tambahan `split.yaml` pada setiap perintah Compose. Caddy meneruskan `/api/sessions`, `/api/exercises` dan `/health` ke tag `server-v1.12.0` dan permintaan aset ke tag `web-v1.12.0`. Keduanya berada pada satu domain HTTPS. Volume sesi tetap sama.

```sh
docker compose -f compose.yaml -f split.yaml pull
docker compose -f compose.yaml -f split.yaml up -d
```

## Cache web 1.4

Gunakan Caddyfile dari paket ini. Instalasi lama perlu mengizinkan /sw.js dan /coach/*, lalu memuat ulang konfigurasi Caddy. Buka situs menggunakan HTTPS atau localhost saat online. Buka **Mulai kamera**, tunggu **Siap offline**, lalu uji dengan memuat ulang tanpa jaringan. Browser menyimpan aplikasi, tiga model, video contoh, suara dan pustaka inferensi dalam Cache Storage. Sediakan setidaknya 120 MB di luar riwayat. API sesi tetap memerlukan jaringan dan tidak masuk cache. Mode privat, penghapusan data situs serta pembersihan otomatis oleh browser dapat menghilangkan akses offline. Tutup semua tab Formlab dan buka kembali saat terhubung untuk mengaktifkan pembaruan yang selesai diunduh.
