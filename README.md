# Formlab 1.16.0 · Rilis stabil GitHub

[**Unduh APK stabil**](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/latest) · [Status pengujian](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/actions/workflows/docker-publish.yml) · [CI/CD dan rilis Android](release/README.md) · [Uji di HP](release/Checklist.md)

Studio analisis gerakan berbahasa Indonesia. Server dan mesin penilaian ditulis dalam Go. Android memakai Jetpack Compose dan memanggil mesin Go melalui JNI. Web memakai React 19 dan menjalankan mesin Go sebagai WebAssembly. MediaPipe Pose Landmarker Lite, Full atau Heavy membaca 33 titik tubuh. Model dan aset tersedia lokal. Aplikasi tidak mengirim video pengguna ke server.

## Sprint 26 · Saran jeda dan performa kamera

**Tempo pelan terencana** mengabaikan perlambatan disertai rentang yang lebih pendek selama teknik tetap stabil. Saran langsung tampil paling banyak sekali per set. Pilih **Lewati saran** untuk menutupnya atau matikan **Saran jeda saat teknik turun**. Pengaturan ini tidak mengubah grade.

Aktifkan **Tampilkan performa** untuk menyimpan ringkasan sesi kamera secara lokal. Buka Profil untuk membandingkan hasil per model atau menghapusnya. Lihat [protokol perbandingan perangkat](release/Performance.md) dan [uji pemulihan server](deploy/README.md).

## Sprint 25 · Acuan pribadi v1

Buka rincian repetisi di sesi Anda sendiri dan pilih **Acuan pribadi**. Pilih gerakan nyaman dengan sinyal minimal 80% tanpa bantuan atau tanda tinjauan. Simpan sudut awal dan titik balik sebagai pembanding untuk jenis latihan dan sisi yang sama. Untuk gerakan tahan, gunakan selisih sudut per detik. Gunakan posisi kamera yang konsisten.

**Kecocokan** menunjukkan kedekatan terhadap acuan aktif saat Anda membuka rincian. Ini bukan penilaian kesehatan atau teknik. Angka 100% berarti kedua ujung rentang sama setelah pembulatan tampilan atau sangat dekat. V1 mengurangi 100% dengan jumlah selisih absolut kedua ujung dibagi lebar rentang acuan, dalam persen, dengan batas bawah nol. Posisi awal memakai ekstensi siap yang terdeteksi pada siklus tersebut. Untuk gerakan ekstensi, mesin membalik orientasi sudut.

Secara opsional, masukkan dua panjang segmen yang sesuai dalam cm. Mesin menyimpan rasio r, lalu mengganti sudut θ dalam rumus di atas dengan jarak relatif antara ujung segmen menurut hukum cosinus, √(1 + r² − 2r cos θ) / (1 + r). Ini perkiraan berdasarkan proyeksi kamera. Acuan tersimpan lokal, tidak ikut ekspor cadangan atau sinkronisasi. Pilih **Ganti acuan** untuk mengulang, atau nonaktifkan dan hapus lewat **Profil → Kelola acuan pribadi**.

Skor standar versi 4, grade, hitungan dan riwayat tetap sama. Perubahan grade berdasarkan proporsi belum diaktifkan. Evaluasi pada kelompok proporsi berbeda dengan label independen diperlukan terlebih dahulu. Lihat [persiapan Google Play](release/play/Store.md).


## Sprint 24 · Bandingkan sisi tubuh

Pilih satu repetisi atau detik tahan lalu buka **Bandingkan sisi tubuh**. Sisi kiri dan kanan mengikuti tubuh pengguna, termasuk saat pratinjau dicerminkan. Laporan memakai sudut dalam antara pinggul–bahu–siku, bahu–siku–pergelangan tangan, bahu–pinggul–lutut dan pinggul–lutut–pergelangan kaki. Selisih absolut dihitung dalam derajat pada sampel puncak yang sama, atau sampel penutup untuk tiap detik tahan.

Estimasi 3D memakai kedalaman relatif MediaPipe dan skala lebar gambar. Jika satu sisi tidak memiliki kedalaman, komponen kedalaman melebihi dua kali panjang proyeksi, atau estimasi menyimpang lebih dari 30° dari proyeksi, kedua sisi memakai 2D. Visibilitas di bawah 65%, titik di luar layar atau segmen proyeksi di bawah 1% tinggi gambar menghasilkan tanda —. Posisi kamera memengaruhi hasil. Selisih saat gerakan bergantian wajar. Hasil ini tidak mengubah grade dan tidak digunakan untuk diagnosis.

Perbarui server lebih dulu. Data v1.10 mendukung 4 penanda, mulai v1.11 hingga 34. Server v1.14 menolak penulisan klien lama yang mengurangi lintasan panjang serta perubahan dari versi dasar yang kedaluwarsa pada klien baru. Jika terjadi konflik, putuskan sinkronisasi, pilih Profil → Buat cadangan pada kedua perangkat, perbarui aplikasi dan server, lalu sinkronkan ulang. Sesi terbaru berlaku dan penghapusan tetap diutamakan. Untuk melihat salinan lama, pulihkan berkas di profil peramban kosong yang belum terhubung. Pemulihan tidak menimpa ID yang sudah ada. Jangan hapus aplikasi sebelum memeriksa cadangan.

## Sprint 23 · Pemulihan pose dan pengujian lintas platform

Jika titik balik sudah tampak pada setidaknya dua sampel, mesin dapat memulihkan satu jeda pada fase kembali. Sinyal harus memadai, posisi bahu dan pinggul harus konsisten dan sisi harus sama. Untuk curl, jeda di atas 0,75 hingga 1,2 detik hanya diterima setelah setidaknya lima sampel aktif dan saat lengan kembali ke posisi siap. Tanpa bukti cukup, ulangi dari posisi siap. Durasi tahan tidak diisi selama kehilangan sinyal.

Rep yang dipulihkan ikut dalam hitungan dan skor, diberi petunjuk tinjauan dan keyakinan paling tinggi 69%. Rep tersebut tidak menjadi acuan kalibrasi pribadi. Riwayat dengan titik pose dinilai ulang secara lokal pada versi penilaian 4. Cadangkan sebelum memperbarui. [Usulan rubrik pelatih](release/Rubrik.md) dan [privasi](release/Privacy.md).

## Sprint 22 · Pelacakan barbel offline

Di Studio, buka Ukur kecepatan barbel dan tandai dua ujung acuan. Pilih Lacak penanda magenta untuk satu stiker pada ujung barbel atau ketuk titik bertekstur lalu pilih Lacak dari titik terakhir. Periksa hasil dan koreksi manual saat jejak hilang. [Metode, batas pengukuran dan audit aset](release/Sprint22.md).


## Persiapan Google Play

Sejak 1.8.1, setiap analisis kamera atau video meminta persetujuan metrik MediaPipe. Pemrosesan gambar berjalan di perangkat. Metrik penggunaan dan performa SDK dapat dikirim ke Google. Lihat [privasi](release/Privacy.md), [panduan uji lapangan](release/play/README.md) dan [persiapan Play](release/Play.md).

## Sprint 18–21 · Sesi campuran, barbel dan program adaptif

- **Kamera dan Laporan sesi → Urutan gerakan** mengenali perubahan latihan dalam jendela enam detik. Ketuk bagian untuk memutar. Deteksi bagian membutuhkan setidaknya dua rep atau detik tahan dengan sinyal minimal 70%. Sesi yang sangat pendek, rep lambat dan variasi serupa seperti Bicep Curl dan Hammer Curl bisa terlewat atau tertukar. Deteksi memakai sampel pose sekitar 10 Hz. Waktu, hitungan dan grade setiap bagian merupakan estimasi. Target, skor utama dan riwayat tetap berdasarkan pilihan pengguna.
- **Ukur** menyambungkan 2–32 posisi barbel bertanda waktu setelah dua titik kalibrasi. Geser waktu maju minimal 0,03 detik antartitik. Urungkan jika salah. Gunakan kamera diam dan satu bidang gerak. Hasil menunjukkan jarak lintasan, laju rata-rata, segmen tercepat, serta rentang horizontal dan vertikal. Perbarui server dan semua klien sebelum sinkronisasi sesi dengan lebih dari empat penanda.
- **Program** mempertimbangkan dua hari latihan yang berbeda dalam 28 hari terakhir, dengan jumlah set, target dan beban yang sama. Target dapat diringankan jika skor dua sesi di bawah 75, jumlah di bawah 80% target atau ada komponen teknik rendah pada kedua sesi. Kenaikan memerlukan dua sesi selesai dengan skor minimal 85 dan komponen teknik memadai. Batas perubahan satu rep atau lima detik per set. Beban tidak naik otomatis. Pilih target awal bila diinginkan.
- [Formulir offline untuk 18 gerakan](release/play/field.html) dan [evaluasi dua pelatih](release/Play.md) menghasilkan laporan per model, latihan dan sudut. Tidak ada rekaman berlabel pelatih dalam rilis ini. Hasil uji perangkat lunak tidak membuktikan akurasi terhadap pelatih.

## Sprint 16 dan 17 · Perbandingan gerakan dan tinjauan set

1. Di **Studio**, buka **Lihat laporan → Analisis set**. Pilih set untuk melihat skor keseluruhan dan membandingkan sisi. Latihan dinamis mengikuti target jumlah rep. Tanpa target, jeda lebih dari lima detik memulai kelompok baru. Plank dan wall sit memerlukan pelepasan posisi untuk memulai set berikutnya.
2. Untuk setiap sisi, angka rentang, durasi dan laju merupakan median. Rentang mengukur selisih sudut dari posisi siap ke titik balik. Laju mengukur perubahan sudut kedua fase aktif dalam derajat per detik, tanpa jeda di puncak. Ini berbeda dari kecepatan barbel. Untuk gerakan bilateral, selisih adalah median perbedaan sudut maksimum per rep atau detik tahan dengan kedua sisi terlihat. Untuk gerakan bergantian, selisih membandingkan median rentang kiri dan kanan. Angka ini membutuhkan minimal tiga pengamatan per sisi.
3. Skor set mencakup semua rep atau detik yang dinilai. Perbandingan hanya memakai sinyal pose minimal 80%. Tren membandingkan tiga pengamatan terakhir dengan tiga pertama pada sisi yang sama. Sinyal lemah atau jeda lebih dari lima detik mengulang pengukuran tren. Angka skor menyatakan perubahan poin, laju dalam persen dan rentang dalam derajat.
4. Saran jeda muncul jika median laju turun minimal 20% sekaligus rentang memendek minimal 10°, atau jika tiga nilai teknik terakhir masing-masing minimal 12 poin di bawah rata-rata tiga repetisi awal. Tren memakai sisi yang sama dan sinyal minimal 80%. Nilai teknik memisahkan postur, stabilitas dan simetri dari tempo dan konsistensi. Ini indikasi perubahan teknik. Tempo yang sengaja diubah, perspektif atau sensor kamera juga bisa memengaruhinya. Saran ini belum divalidasi pelatih dan tidak mendiagnosis kelelahan.
5. **Tinjau** memutar gerakan dengan peringatan terakhir atau skor terendah yang sinyalnya memadai. **Acuan** memutar contoh dengan skor lebih baik dari sisi dan set yang sama jika ada. CSV memuat set, rentang, laju, selisih sudut bilateral dan peringatan. Nilai yang tidak relevan dikosongkan.

Seluruh analisis berjalan offline di mesin Go yang sama, melalui JNI Android atau WebAssembly. Data pose yang sudah tersimpan cukup untuk menghitung ulang laporan. Skala grade, model, format penyimpanan dan hitungan tetap kompatibel dengan 1.9.0.

## Sprint 14 dan 15 · Rentang pribadi dan sinyal pose

- **Studio → Detail repetisi** menampilkan target awal atau pribadi. Untuk latihan dinamis, tiga rep dengan sinyal, postur dan kontrol minimal 80 tanpa indikasi ayunan berbantuan menentukan median sudut puncak. Target rentang tetap untuk sisa set, maksimum 6° dari acuan. Curl dan latihan satu sisi punya target terpisah. Setelah kehilangan pelacakan atau istirahat lebih dari lima detik, kalibrasi dimulai kembali. Batas hitungan dan skala grade tetap berlaku.
- **Sinyal pose** mengukur keterlihatan sendi yang diperlukan. Pada laporan sesi, sampel tanpa pose bernilai nol untuk sinyal, termasuk jeda. Ini bukan persentase kebenaran teknik. Jika visibilitas sendi wajib di bawah 55%, sisi itu tidak dipakai. Perpindahan ke sisi berlawanan tanpa sisi yang terus terlihat memutus siklus bilateral. Satu sisi saja tidak menghasilkan skor simetri.
- **Sudut 3D** adalah perkiraan dari kedalaman MediaPipe. Jika data tidak ada atau berbeda lebih dari 30° dari proyeksi kamera, detail memakai 2D. Skor menggunakan sudut 2D yang dikoreksi rasio gambar. CSV menyertakan sinyal, target, status pribadi dan estimasi 3D bila tersedia.
- Koreksi teknik mencakup posisi siku, kemiringan badan, arah lutut dan tumpuan tumit pada squat serta garis pinggul saat plank atau push up. Beberapa petunjuk memerlukan sudut kamera tertentu. Peringatan tambahan berupa saran tanpa potongan skor tersendiri. Stabilitas rep diukur tiap 100 ms, sedangkan plank dan wall sit dihitung per detik dengan bobot waktu.
- Pada video contoh, 19 repetisi bernilai 91 (A). Pengurangan frekuensi sampel hingga seperempat menghasilkan 19 repetisi dan 92–93 (A). Ini pemeriksaan regresi dari satu rekaman. **Belum ada validasi pelatih** untuk akurasi populasi atau ambang koreksi.

## Sprint 12 dan 13 · Teknik dan penghitungan

- **Studio → Detail repetisi** menampilkan waktu menuju titik balik, jeda dan waktu kembali. Pada curl, perubahan kemiringan badan yang besar bersamaan dengan fase singkat ditandai sebagai kemungkinan ayunan. Rep lengkap tetap masuk hitungan.
- **Laporan sesi** merangkum kualitas dan alasan percobaan dikecualikan. Gerakan sebagian, siklus terlalu singkat atau terlalu lama dan pelacakan terputus tidak diberi nilai. Jika tiga skor terbaru pada sisi yang sama masing-masing turun minimal 12 poin dari rata-rata tiga rep awal, aplikasi menyarankan jeda. Ini petunjuk teknik, bukan diagnosis kelelahan.
- Saat dibuka, sesi lama dengan data pose dinilai ulang secara lokal. Tanggal dan ID tetap. Contoh Bicep Curl tetap 19 rep, kini 91 (A). **Buat cadangan** dan tutup tab lama sebelum memperbarui. Hasil bergantung pada sudut kamera dan kualitas titik pose. Validasi pelatih masih diperlukan.
- [Pengamanan dan panduan Claude Security](release/Security.md) · [Cara memasang](deploy/README.md)

## Sprint 10 dan 11 · Kamera dan privasi

[Unduh 1.16.0](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/tag/v1.16.0) · [Privasi](release/Privacy.md) · [Validasi gerakan dan rencana uji Play](release/Play.md)

- Di Android dan web, **Visibilitas sendi** menunjukkan rata-rata visibilitas MediaPipe terbaik dari kedua sisi pada enam pasang sendi. Sendi hilang dihitung nol. Nilai ini membantu pembingkaian dan tidak mengukur peluang repetisi benar. Kalibrasi memeriksa perubahan rasio proyeksi kaki terhadap batang tubuh. Perubahan jarak besar setelah kalibrasi memicu pengingat. Tidak ada asumsi tinggi badan standar atau perubahan ambang grade.
- Kamera memperkirakan batas sesi **3–10 menit** dari jumlah set, target, dan jeda. Tiap set mendapat 15 detik persiapan dan 4 detik per repetisi atau 1 detik per detik tahan. Durasi dibulatkan ke atas per menit. Saat jeda, inferensi berhenti dan frekuensi pembaruan berkurang. Android 10+ mengurangi frekuensi analisis saat status termal mencapai tingkat sedang. Rekaman tetap berjalan, perhatikan ruang penyimpanan.
- Di **Profil** pilih mode gelap, pencatatan kegagalan lokal atau cadangan lintas platform. Data lokal lama dimigrasikan saat dibuka. Gunakan HTTPS atau localhost di web. Tutup semua tab versi lama sebelum pembaruan. Jangan menghapus aplikasi atau data situs sebelum menyimpan cadangan.
- **Buat cadangan** menghasilkan berkas .flb hingga 16 MiB data. Pakai frasa sandi unik 12–128 karakter. Putuskan sinkronisasi sebelum memilih **Pulihkan cadangan**. Sesi dengan ID baru dan tanggal ukuran baru ditambahkan. Program dipulihkan hanya jika belum ada program tersimpan. Bila ruang habis saat pemulihan, kosongkan ruang lalu ulangi. Video, kredensial, profil, data contoh dan status penghapusan tidak disalin. Sesi hasil pemulihan dapat tersinkron setelah server dihubungkan kembali.

## Sprint 9 · Personalisasi offline

- **Progres → Pelatih pribadi** mempelajari 3–8 sesi valid terakhir per gerakan dan komponen melalui regresi linier berbobot. Model memprioritaskan komponen yang diperkirakan paling perlu perhatian. Nilai yang ditampilkan adalah rerata berbobot hasil observasi, disertai selisih nilai terbaru dan terlama. Dengan data terbatas, aplikasi menampilkan panduan dasar. Model tidak mengubah grade atau beban.
- **Progres → Ukuran tubuh** mencatat berat, lingkar pinggang, dada, lengan dan paha secara manual. Buka tanggal yang sama untuk memperbarui. Delta tiap ukuran memakai dua entri terakhir yang memuat nilai itu. Data hanya tersimpan lokal dan dapat dihapus per tanggal.
- **Program → Sinkronkan program** tersedia sesudah menghubungkan server di Riwayat. Aktifkan pada setiap perangkat. Salinan lokal tetap berfungsi saat offline. Jika dua versi berubah, pilih versi perangkat atau server. API `/api/sessions/plan` memeriksa nomor revisi agar perubahan bersamaan tidak tertimpa tanpa konfirmasi. Gunakan server 1.16.0 di kedua sisi.
- **Kamera** untuk dua set atau lebih menyediakan jeda 15, 30, 45 atau 60 detik dan pilihan tanpa jeda. Waktu awal 15 detik. Jeda menghentikan penghitungan. Kamera tetap merekam. Pilih **Lewati jeda** untuk melanjutkan lebih awal. Suara saat jeda selesai dapat dimatikan. Batas kamera adaptif mencakup jeda.
- **Distribusi** meliputi dua APK dan AAB untuk pengujian internal. [Kesiapan Play Store dan validasi pelatih](release/Play.md). Versi ini belum diverifikasi pada HP fisik atau terhadap data pelatih independen.

## Catatan gym pribadi

Pilih latihan, beban tambahan, set dan target. **Riwayat** menampilkan perkembangan tujuh hari dan filter per gerakan. Android dapat digunakan sepenuhnya offline. Untuk memakai riwayat yang sama di web dan HP, ikuti [panduan sinkronisasi dengan Docker dan HTTPS](deploy/README.md). Kirim hanya data pose dan rincian sesi pribadi ke server yang Anda kelola. Sinkronisasi nonaktif secara bawaan. Setiap server memakai satu kunci pribadi untuk semua perangkat pemiliknya.

## Program dan progres · Sprint 8

Android dan web memakai mesin Go yang sama untuk mengolah ringkasan sesi di perangkat. **Program** dan **Progres** tetap tersedia tanpa jaringan. Sinkronisasi sesi dan program bersifat opsional. Preferensi kamera tetap lokal. Hindari menghapus data aplikasi atau data situs bila belum memiliki cadangan.

1. Buka **Program → Atur program**. Pilih fokus, tingkat dan minimal satu hari. Jadwal awal menggunakan Senin, Rabu dan Jumat. **Ubah latihan** menyimpan urutan 1–6 gerakan khusus untuk hari tersebut. Pilih **Gunakan susunan otomatis** untuk kembali ke rekomendasi.
2. Ketuk **Mulai** untuk meninjau gerakan, set, target dan beban sebelum membuka kamera. Tanggal pencatatan mengikuti pelaksanaan. Lihat sesi per tanggal melalui kalender. Satu sesi valid pada hari terjadwal sudah dihitung sebagai hari aktif, meski gerakan lain belum selesai.
3. Setelah dua sesi terbaru pada hari berbeda dalam 28 hari terakhir mencapai target yang sama dengan skor masing-masing minimal 85 dan beban sama, aplikasi menyarankan tambahan satu repetisi (hingga 16) atau lima detik tahan per set (hingga 45). Set tahan memerlukan durasi tanpa putus. Beban tidak pernah dinaikkan otomatis. Sesuaikan target dengan kemampuan dan waktu pemulihan.
4. **Progres** membandingkan 7, 28 atau 90 hari terakhir dengan periode sebelumnya sepanjang durasi yang sama, per gerakan. Setiap sesi yang memiliki nilai indikator mendapat bobot sama. Data dari versi lama mungkin hanya memiliki skor total. Buka dan simpan lagi sesi tersebut untuk menghitung rincian. Ketuk rekor untuk membuka sesi asal.
5. Ketuk gambar atau nama kelompok otot untuk melihat gerakan yang melibatkannya. Warna menunjukkan frekuensi sesi dalam periode terpilih, bukan pengukuran aktivitas otot. Rekor dan enam pencapaian memakai seluruh riwayat. Hari beruntun tetap aktif jika sesi terakhir kemarin. Video contoh, sesi terhapus, dan sesi tanpa repetisi atau waktu tahan valid tidak dihitung.

## Pelatih offline · Sprint 6 dan 7

- **Kalibrasi seluruh tubuh** aktif secara bawaan pada kamera. Mesin memeriksa wajah, bahu, siku, pergelangan tangan, pinggul, lutut dan pergelangan kaki. Untuk tampilan samping, satu sisi yang terlihat cukup. Tahan posisi sekitar 0,6 detik di tengah bingkai. Kalibrasi menilai pembingkaian dan kestabilan pada awal sesi. Pengukuran panjang fisik tetap memerlukan acuan. Jika kamera hanya bisa menangkap tubuh bagian atas, matikan kalibrasi untuk latihan yang sesuai.
- **Auto** mengukur waktu pemrosesan Lite pada kamera atau video. Setelah satu sampel pemanasan, persentil ke-75 dari enam sampel menentukan Heavy hingga 16 ms, Full hingga 42 ms, atau Lite selebihnya. Pemilihan dilakukan sekali saat mulai. Pilih Lite manual jika HP panas. Opsi **Tampilkan performa** menampilkan FPS analisis, waktu inferensi, memori heap dan baterai jika didukung. Android 10+ juga menampilkan status termal sistem bila tersedia. Browser umumnya tidak menyediakan suhu.
- **Suara bahasa Indonesia** bersifat opsional. Aplikasi memutar 32 klip WAV lokal yang dibuat dengan eSpeak NG 1.52 bahasa Indonesia. Teks ada di `web/coach-lines.json`. Tidak perlu memasang suara sistem atau memberikan izin mikrofon. Koreksi warna dilengkapi teks. Saran setelah set menggunakan komponen teknik dengan nilai rata-rata terendah di bawah 80.
- **Pengenalan otomatis** membandingkan siklus gerakan dengan 18 aturan di perangkat. Hasilnya saran, tanpa mengganti target dan nilai secara diam-diam. Gerakan dengan pola sendi mirip, terutama dua jenis curl, bisa tertukar. Gunakan **Hitung ulang** bila saran sesuai lalu simpan sebagai sesi baru. Tidak ada jaminan klasifikasi untuk semua gerakan. Pengujian sampel dan data sintetis tidak mengukur akurasi pada populasi umum.
- **Web offline** memerlukan satu kali kunjungan melalui HTTPS atau localhost. Tunggu keterangan **Siap offline** di pilihan model. Cache hanya memuat aset statis. Pembaruan server perlu [Caddyfile terbaru](deploy/Caddyfile). Sinkronisasi lintas perangkat memerlukan koneksi. Android memiliki semua aset sejak instalasi.
- Evaluator menambahkan `Recognized`, `Uncertain` dan `RecognitionFraction` untuk mengukur kecocokan jenis latihan terhadap label independen. Gunakan [checklist pengujian fisik](release/Checklist.md) untuk validasi perangkat.

## Pasang di Android

**Sebelum memperbarui dari 1.2**, buka **Riwayat → Sinkronisasi** pada aplikasi lama. Sambungkan ke server pribadi Formlab versi 1.2 atau lebih baru dan pastikan sesi muncul di web. Setelah memasang 1.16.0, sambungkan kembali ke server yang sama. Jika sudah menggunakan 1.3.x, 1.4.x, 1.5.x atau 1.6.x, cukup perbarui APK tanpa menghapus aplikasi. Aplikasi native tidak dapat membaca IndexedDB milik versi lama secara langsung. Tanpa sinkronisasi, riwayat 1.2 tidak akan muncul di aplikasi native. Nama profil dan pilihan model perlu diatur ulang. Instalasi baru bisa langsung dipakai offline.

1. Gunakan [**Formlab-1.16.0-release.apk**](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/download/v1.16.0/Formlab-1.16.0-release.apk) untuk Android 9 ke atas. **Khusus Android 8.0 atau 8.1**, gunakan [Formlab-1.16.0-Android8.apk](https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/releases/download/v1.16.0/Formlab-1.16.0-Android8.apk). Kandidat uji ini tersedia langsung dari GitHub. Distribusi Play Store belum tersedia. Cocokkan hash SHA-256 dengan daftar dalam paket rilis.
2. Buka APK dan izinkan pemasangan dari aplikasi pengunduh bila diminta. Matikan lagi izin pemasangan setelah selesai.
3. Buka Formlab. Putar contoh, tekan salah satu repetisi, dan buka laporan. Izinkan kamera hanya ketika memakai kamera langsung. Menu unggah menggunakan pemilih berkas Android.
4. Uji kamera depan dan belakang, video pribadi, simpan CSV, cetak PDF, lalu buka Riwayat. Nonaktifkan koneksi data untuk mengecek aset lokal. Ekspor WebM atau MP4 memerlukan codec perangkat yang kompatibel. Jika kamera ditolak, aktifkan di Setelan → Aplikasi → Formlab → Izin.

Versi release menggunakan paket `id.formlab.mobile` dan bisa dipasang berdampingan dengan versi debug 1.1. Data kedua aplikasi terpisah. Hubungkan kedua versi ke server 1.2 dengan kunci yang sama jika ingin memindahkan riwayat. Perbarui server **sebelum** menyinkronkan sesi dari versi baru karena server 1.1 menolak atribut model. Nama berkas dan video asli tetap lokal.

## Android dan web

| Fungsi | Android | Web |
|---|---|---|
| Kamera langsung | Kotlin, CameraX, PreviewView dan Compose | MediaDevices dan React |
| Pemrosesan pose | MediaPipe Android SDK pada utas latar | MediaPipe Tasks Vision pada browser |
| Video galeri | Pemilih Android dan MediaMetadataRetriever | File API dan video HTML |
| Penilaian | Go native via JNI | Go WebAssembly |
| Sesi, putar ulang, laporan, pembanding, profil, riwayat, ekspor dan sinkronisasi | Compose, MediaPlayer, Canvas, MediaCodec, penyimpanan privat dan HTTPS | React, IndexedDB dan API browser |

Pilih model di **Mulai kamera** atau **Unggah video**. Aplikasi mengingat pilihan di perangkat. Ketiga model bisa digunakan untuk 18 gerakan. Lite paling ringan (5,8 MB), Full menengah (9,4 MB) dan Heavy paling besar (30,7 MB). Android memuat model dari APK. Browser mengambil model yang dipilih dari origin web. Performa dan skor dapat berbeda antar model, kamera dan perangkat. Penilaian identik bila titik, waktu, rasio video dan latihan yang masuk identik.

Kamera Android membatasi analisis hingga sekitar sepuluh sampel per detik. Kamera depan menampilkan pratinjau seperti cermin. Video disimpan sementara tanpa audio di cache privat untuk pemutaran sesi dan dibersihkan saat sesi berikutnya atau aplikasi ditutup/dibuka kembali. Jika perangkat hanya mendukung dua aliran kamera sekaligus, pose dan nilai tetap tersedia tanpa video. Putar ulang dari riwayat menggunakan titik pose. Gunakan Studio setelah sesi untuk perbandingan, detail repetisi dan ekspor. Lihat [catatan audit dan pengujian](DESIGN.md).

## Pasang Docker dari GitHub Container Registry

Untuk Linux AMD64 dan ARM64 gunakan image yang sama. Docker memilih arsitektur saat mengunduh.

```sh
docker run --name formlab --restart unless-stopped --read-only --cap-drop ALL -d -p 127.0.0.1:8080:8080 ghcr.io/rafaelvitoadrian/fitness-trainer-pose-estimation:v1.16.0
```

Buka **http://localhost:8080**. Cek `http://localhost:8080/health`. Jalankan hanya satu varian. Kamera browser memerlukan localhost atau HTTPS tepercaya. IP LAN melalui HTTP biasanya tidak bisa memakai kamera. Perintah ini menjalankan mode lokal. Untuk akses HP gunakan [konfigurasi HTTPS](deploy/README.md). Docker tidak perlu akses ke kamera host.

## Gunakan Studio

- Pilih latihan yang sesuai sebelum merekam atau mengunggah. Mesin mendeteksi pola gerak dan menawarkan hitung ulang jika ada pola lain yang lebih cocok. Jenis latihan yang Anda pilih tetap menjadi dasar penilaian sampai Anda mengonfirmasi perubahan. Durasi video unggahan maksimal 180 detik. Untuk kompatibilitas gunakan MP4 H.264. Pengambilan sampel video dilakukan tiap 100 ms dengan waktu media. Kamera memakai jam monoton.
- Rekam satu orang dari posisi kamera tetap setinggi pinggul. Usahakan semua sendi terlihat. Mulai dengan ekstensi penuh untuk squat, curl, push up, dan deadlift. Deadlift dimulai berdiri, turun, lalu berdiri lagi. Shoulder press dimulai dengan siku menekuk. Latihan yang dilihat dari samping perlu satu sisi tubuh yang jelas.
- Ketuk kartu repetisi untuk menuju puncak gerak, melihat bagian skor, memutar ulang dan mengekspor GIF pose. Label sudut mengikuti sendi utama. Menu grafik memilih siku, lutut atau kemiringan badan terhadap vertikal. Punggung diwakili garis bahu–pinggul, bukan pengukuran kelengkungan tulang belakang.
- Di Android gunakan **Bandingkan** di bawah video. Tombol lapisan pertama menampilkan simulasi sudut sasaran 2D sepanjang repetisi. Tekanan kedua menampilkan repetisi lain dengan skor tertinggi pada sisi yang sama, bila tersedia. Tekanan ketiga menonaktifkan lapisan. Simulasi geometris ini belum dikalibrasi oleh pelatih dan tidak menyatakan postur ideal seseorang.
- Untuk mengukur barbel, pilih **Ukur** di Android atau ikon bidik di web. Masukkan panjang benda acuan dalam cm dan tandai kedua ujungnya. Tandai pusat barbel pada beberapa waktu. Panjang lintasan dibagi durasi menghasilkan estimasi laju rata-rata dalam m/s. Gerak keluar bidang kamera, jarak antartitik dan kesalahan ketukan dapat memengaruhi hasil.
- Laporan dapat dicetak atau disimpan sebagai PDF. CSV memuat waktu, sisi, sudut utama, lutut, kemiringan badan, skor, grade dan saran. Di web, ekspor video WebM tanpa suara berjalan selama pemutaran. Android memakai MediaCodec untuk menulis anotasi WebM atau MP4 tanpa suara secara lokal. Tunggu hingga selesai untuk menyimpan seluruh video.
- Video pribadi dan rekaman kamera hanya tersedia selama sesi aktif. Titik pose, metadata sesi dan penanda yang disimpan berada di IndexedDB pada web atau berkas privat pada Android. Riwayat memutar kerangka tanpa berkas video pribadi. Profil hanya nama tampilan. Pengguna yang berbagi profil browser juga berbagi riwayat. Hapus sesi lewat tombol Hapus di HP atau ikon tempat sampah di web atau bersihkan data situs. Data SQLite versi Python tidak diimpor otomatis.

## Cara penilaian

Ada 18 aturan di `internal/pose/engine.go`. Squat, push up, deadlift, jumping jack, lateral raise, shoulder press, tricep dip, glute bridge, leg raise dan calf raise dihitung per siklus. Bicep curl, hammer curl, lunge, side lunge, high knees dan mountain climber dihitung per sisi. Kedua sisi yang selesai bersamaan dapat menghasilkan dua hitungan. Plank dan wall sit dihitung per detik utuh. Target kamera untuk tahan posisi memakai waktu berturut-turut, sedangkan laporan menjumlah semua detik valid.

Ambang visibilitas 0,5. Data hilang memutus siklus kecuali memenuhi syarat pemulihan di bagian Sprint 23. Gerakan harus melampaui ambang kedalaman dan kembali ke posisi awal dengan durasi minimum. Penghitungan menggunakan ekstensi awal yang teramati. Bobot persentase sebelum normalisasi mengikuti tabel berikut.

| Gerakan | Rentang | Postur | Kontrol | Stabilitas | Tempo | Simetri | Konsistensi |
|---|---:|---:|---:|---:|---:|---:|---:|
| Dinamis umum | 25 | 20 | 15 | 15 | 10 | 10 | 5 |
| Squat | 30 | 20 | 15 | 10 | 10 | 10 | 5 |
| Deadlift dan Push Up | 20 | 30 | 15 | 15 | 10 | 5 | 5 |
| Bicep Curl dan Hammer Curl | 25 | 25 | 20 | 15 | 10 | 0 | 5 |
| Plank dan Wall Sit | 45 | 25 | 0 | 20 | 0 | 10 | 0 |

Simetri hanya dihitung untuk gerakan bilateral dengan kedua sisi terlihat. Konsistensi membandingkan durasi dan sudut puncak dengan rep sebelumnya pada sisi yang sama. Setelah jeda lebih dari 5 detik, pembanding direset. Bobot yang tersedia dinormalisasi. Skor sesi merupakan rerata skor unit yang dibulatkan. Label rep dinamis mengikuti skor 95 ke atas, 75–94 dan di bawah 75. Indikasi ayunan mengambil prioritas untuk curl.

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
node web/android-parity.mjs
node web/live-test.mjs
node web/upload-test.mjs
```

Untuk Android gunakan Go 1.24+, JDK 21, Android SDK Platform 36, Build Tools 35.0.0 dan NDK 27.2.12479018. Atur `ANDROID_HOME` serta `ANDROID_NDK_HOME` bila memakai lokasi khusus. Build Android mandiri memakai aset dari `web/public` dan `web/src/sample.json`. Jalankan `./android/build.sh` untuk membuat APK debug, APK tes dan APK release dan AAB utama tanpa tanda tangan di `bin/`. Untuk versi kompatibilitas Android 8, jalankan `ANDROID8=true ./android/build.sh`. Salin hasil build sebelum membangun varian berikutnya karena direktori keluaran sama. MediaPipe 0.10.21 mendukung Android 8 pada perangkat 4 KB, sedangkan 0.10.32 di APK utama mendukung halaman 16 KB dan memerlukan fungsi sistem dari API 28. Kedua varian menggunakan tiga model dan kode penilaian yang sama. Untuk Android Studio, jalankan `./android/native.sh` setelah clean atau perubahan pada Go. Gradle Wrapper memverifikasi checksum distribusinya.

Untuk menandatangani release, set `FORMLAB_KEYSTORE` ke path absolut PKCS12 milik Anda, set `FORMLAB_STORE_PASS` melalui penyimpanan rahasia dan `FORMLAB_ALIAS` ke alias kunci (bawaan `formlab`). Gunakan sandi kunci sama dengan sandi PKCS12. Jalankan `./android/sign.sh`. Verifikasi tanda tangan v2/v3 sebelum membagikan `bin/formlab-release.apk`. Simpan cadangan kunci di luar Git agar pemasangan versi berikutnya dapat memperbarui paket lama. Kunci penandatanganan tidak disertakan dalam repositori atau image.

Data uji sintetis di `android/app/src/androidTest/assets/web-scores.json` mencakup 18 gerakan lengkap. Tes WebAssembly dan JNI membaca urutan titik dan waktu yang identik lalu memeriksa jumlah, satuan, skor serta grade. Data sintetis menguji konsistensi dan belum membuktikan akurasi pada rekaman pengguna.

Tes Android pada emulator khusus yang boleh dinonaktifkan koneksinya dapat dijalankan melalui `./android/emulator.sh` setelah build. Skrip mematikan Wi-Fi dan data seluler emulator. Tes integrasi memakai OpenSSL, ADB reverse dan server Go lokal dengan sertifikat uji sekali pakai. Sertifikat hanya dipercaya dalam proses tes. Data dan kunci uji terpisah dari akun pengguna. Untuk uji web tiap model, jalankan `MODEL=full node web/live-test.mjs`, ganti dengan `lite` dan `heavy` sesuai kebutuhan.

API opsional tersedia di `GET /health`, `GET /api/exercises`, dan `POST /api/analyze`. Endpoint terakhir menerima JSON berisi `exercise`, `ratio` (lebar/tinggi), dan `frames`. Setiap frame berisi `t` dalam detik yang selalu naik serta `p` berupa maksimal 33 titik [x,y,visibility,z] ternormalisasi. Kirim daftar kosong untuk pose hilang. Batas server 16 MiB dan 6.600 frame. Browser menjalankan analisis lokal.

Untuk evaluasi pada data berlabel gunakan `go run ./cmd/evaluate labels.json`. Format contoh berikut memakai angka fiktif untuk menunjukkan skema, bukan acuan akurasi.

```json
[{"exercise":"squat","file":"squat-01.json","ratio":1.77778,"count":5,"score":82}]
```

File relatif terhadap manifest berisi array frame seperti `web/src/sample.json`. Gunakan hitungan dan nilai pelatih independen. Ukur galat absolut rata-rata, proporsi hitungan tepat, cakupan serta jumlah pasangan skor yang valid per latihan. Pisahkan subjek uji dari subjek untuk mengatur ambang.

Uji sinkronisasi pada server kosong sementara yang dijalankan dengan `FORMLAB_SYNC_DIR` dan `FORMLAB_SYNC_KEY`. Jalankan `node web/sync-test.mjs` dengan URL server loopback dan kunci uji yang sama. Tes menggunakan OpenSSL dan Chromium untuk menyimulasikan origin WebView, migrasi IndexedDB 1.0, transfer dua arah, pemutaran dan penghapusan offline. Uji fisik perangkat Android tetap diperlukan.

## Aset dan komponen

- affectUI Number Input Clean dari commit 3106265 untuk target dan panjang acuan. Lisensi MIT di web/AFFECT-LICENSE. Motion untuk dialog, Lottie Web untuk konfirmasi simpan, Anime.js untuk lingkaran nilai, Ola untuk kursor grafik.
- Konva untuk lapisan pose, Shifty untuk sinkronisasi pembanding, TweenJS untuk pengaturan waktu GIF, gifenc untuk encoding GIF. Two.js untuk diagram sendi dan SVG untuk proyeksi 3D interaktif.
- Remotion dengan fungsi interpolasi Motion Canvas dan Manim Community menghasilkan tutorial senyap 12 detik di web/public/panduan.mp4. Sumber di tools/. Pembuatan ulang opsional memerlukan npm ci di tools, Remotion CLI, Chromium, FFmpeg dan Manim 0.19.0. Periksa ketentuan lisensi Remotion sebelum pemakaian komersial. Tidak ada proses rendering tutorial di ponsel.
- Video contoh diolah dari legacy/data/dumbel-workout.mp4 tanpa audio. Model lokal dari [Google MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker#models), varian Lite, Full dan Heavy float16 revisi 1. Verifikasi aset dengan `sha256sum -c models.sha256`. Teks lisensi dependensi disertakan pada /NOTICE.txt. Tinjau hak distribusi materi contoh sebelum publikasi toko aplikasi.

## Prioritas lanjutan

1. Validasi video berlabel dari beragam pengguna, kondisi cahaya, sudut dan perangkat, termasuk contoh yang tidak seharusnya dihitung. Bandingkan penilaian dua pelatih.
2. Uji perangkat Android kelas rendah dan menengah, konsumsi baterai, pemanasan, kamera depan/belakang, izin dan penyimpanan. Ukur akurasi untuk tiap model.
3. Pelacakan piringan barbel otomatis dengan kalibrasi, grafik kecepatan fase angkat, dan rentang ketidakpastian.
4. Pustaka gerakan acuan berlabel pelatih, komentar berbasis waktu, laporan perkembangan dan berbagi terbatas atas persetujuan atlet.
