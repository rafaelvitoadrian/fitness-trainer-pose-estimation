# Rilis Formlab

[Unduh versi stabil](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/latest) · [CI](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/actions/workflows/docker-publish.yml) · [CD](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/actions/workflows/android-release.yml)

## Kanal rilis

Push main menerbitkan image dengan SHA commit. Publikasi tag stabil latest, server dan web dilakukan setelah pengujian paket bertanda tangan dan pemeriksaan digest ketiga image multiarsitektur. Lihat [pengamanan](Security.md).

`release/channel` berisi `candidate` untuk prarilis GitHub tanpa memperbarui latest, server dan web stabil. Gunakan tag versi yang tepat untuk menguji. Setelah validasi, gunakan nomor versi baru, kode versi lebih tinggi dan kanal `stable` untuk rilis produksi. Lihat [persiapan Google Play](Play.md).

Build menghasilkan `unsigned-bundle` selain dua APK. Pada mesin lokal siapkan JDK 21 (java dan jarsigner di PATH), Python 3, zstd dan bundletool 1.18.2. Skrip akan mengambil dan memeriksa bundletool bila belum tersedia. Bila memakai CI_APKS, sediakan juga `bundle/formlab-unsigned.aab`. Hanya perbedaan biner publik dan checksum yang dipublikasikan untuk rekonstruksi APK dan AAB.

## Dari perubahan kode sampai APK

1. Pull request menjalankan pengujian Go, browser, Android 8 dan Android 15. Push ke `main` juga menerbitkan image Linux AMD64 dan ARM64. Gunakan artefak `formlab-android-35` atau `formlab-android-26` hanya untuk uji debug. File `unsigned-*` belum bisa dipasang.
2. Untuk versi baru perbarui `versionName` dan kedua `versionCode` di `android/app/build.gradle`. Gunakan angka lebih besar dari kedua kode sebelumnya. Kode Android 8 lebih rendah dari kode utama. Perbarui versi di README, checklist, panduan dan tag Compose. Jalankan `./release/check-version.sh`, push ke main dan tunggu semua pekerjaan CI sukses.
3. Pilih satu cara penandatanganan di bawah. Keduanya menggunakan berkas persis dari CI dan tag `vX.Y.Z` yang sesuai dengan versi aplikasi. Tag harus menunjuk commit terkini di main. Jangan pindahkan main selama rilis berjalan.
4. CD memeriksa tanda tangan, identitas paket, versi, alignment 16 KB dan ketiga model. Emulator menjalankan kedua APK tanpa koneksi data. Android 15 juga memeriksa pembaruan dari rilis stabil sebelumnya. Jika tes berhasil, CD memberi tag versi pada ketiga image yang diuji, lalu menerbitkan kedua APK, paket Compose, checklist dan SHA256SUMS.txt di GitHub Releases. GitHub menyediakan arsip kode sumber otomatis.

## Pilihan A · Kunci di mesin pemilik

Jalankan di Linux dengan GitHub CLI yang terhubung ke repositori, Git, zstd, JDK 21 dan Android SDK Build Tools 35.0.0. Gunakan direktori kerja tepercaya dan tinjau perubahan sebelum menandatangani. Pastikan `ANDROID_HOME` atau `BUILD_TOOLS` terpasang. Jangan masukkan kunci atau kata sandi ke Git, chat, log atau parameter baris perintah.

```bash
export FORMLAB_KEYSTORE=/lokasi/privat/formlab.p12
read -rs -p 'Kata sandi keystore ' FORMLAB_STORE_PASS
export FORMLAB_STORE_PASS
./release/local-sign.sh ID_RUN_CI
unset FORMLAB_STORE_PASS
```

Ganti ID_RUN_CI dengan angka terakhir pada URL run CI yang sukses. Skrip menandatangani di mesin lokal, lalu mendorong tag dan cabang kecil `apk-signatures/vX.Y.Z` sekaligus. Cabang ini hanya berisi perbedaan biner dari APK unsigned ke APK publik bertanda tangan, checksum dan nomor run. Simpan cabang selama rilis berlangsung. Jika artefak sudah diunduh dan diverifikasi dari run yang sama, atur `CI_APKS` ke direktori yang berisi `26/formlab-unsigned.apk` dan `35/formlab-unsigned.apk`. Atur `SIGNED_OUT` jika perlu salinan lokal.

## Pilihan B · Otomatis saat push tag

Pemilik repositori dapat memasang dua GitHub Actions repository secrets bernama `FORMLAB_KEYSTORE_BASE64` (isi PKCS12 dalam base64 satu baris) dan `FORMLAB_STORE_PASS` (kata sandi yang sama untuk keystore dan alias formlab). Hanya gunakan kunci rilis asli. Batasi hak push, lindungi main dan tag rilis, lalu tinjau setiap perubahan pada workflow sebelum mengaktifkan cara ini. Cadangkan keystore terpisah dan terenkripsi.

```bash
version=$(./release/check-version.sh)
git tag "v$version"
git push origin "refs/tags/v$version"
```

Tanpa cabang tanda tangan, CD mengambil kunci dari Secrets pada langkah penandatanganan. CI pull request tidak memerlukan kunci. Rilis berhenti bila sertifikat berbeda dari sidik jari yang ditentukan di `release/verify.sh`.

## Jika gagal

Periksa log di Actions. Jika gangguan berasal dari emulator atau jaringan, pilih **Re-run failed jobs** pada run yang sama. CD dapat mengisi kembali draft yang belum diterbitkan. Rilis publik tidak ditimpa. Jika perlu perubahan kode, gunakan nomor versi baru. Artefak CI mengikuti masa retensi GitHub, jadi selesaikan penandatanganan sebelum artefak kedaluwarsa. Untuk memeriksa unduhan, jalankan `sha256sum -c SHA256SUMS.txt` dari folder berisi seluruh berkas rilis.

## Prioritas selanjutnya

- Lakukan [pengujian HP fisik](Checklist.md) untuk setiap kelas perangkat. Ukur FPS, latensi, suhu dan pemakaian baterai untuk Lite, Full dan Heavy.
- Bandingkan repetisi, durasi dan penilaian teknik dengan rekaman berizin yang diberi label oleh pelatih. Pisahkan hasil per latihan dan sudut kamera.
- Sebelum rilis Play Store, uji AAB melalui jalur internal, lengkapi kebijakan privasi dan isi formulir keamanan data.

## Arsip Docker untuk pemasangan offline

Setelah rilis terbit, job **archives** mencocokkan digest image dengan commit versi tersebut dan menambahkan dua arsip beserta checksum Docker ke GitHub Release. Untuk versi lama yang sudah diterbitkan, jalankan **Attach offline Docker archives** dari Actions di main dan masukkan tag seperti `v1.10.0`. File yang sudah diterbitkan tidak ditimpa. Jika perlu mengulang unggahan, gunakan **Re-run failed jobs** pada run yang sama agar memakai arsip yang sama.

Untuk memeriksa kedua arsip jalankan `sha256sum -c Formlab-1.10.0-SHA256SUMS-Docker.txt` setelah mengunduh ketiga file. Pada server Linux x86-64 gunakan `docker load -i Formlab-1.10.0-docker-linux-amd64.tar.gz`. Pada ARM64 pilih berkas arm64. Setiap arsip berisi ketiga image aplikasi. Siapkan Caddy secara terpisah untuk HTTPS dan ikuti [panduan deploy](../deploy/README.md).
