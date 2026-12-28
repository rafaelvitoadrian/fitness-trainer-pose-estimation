# Formlab 1.2 · Audit latihan

Pengguna memilih gerakan, meletakkan HP, lalu memantau hitungan dari jarak beberapa langkah. Saat kamera terbuka, tampilkan gerakan dan progres set terlebih dahulu. Setelah sesi, berikan akses ke sudut sendi dan laporan per repetisi.

## Keputusan tampilan

| Temuan | Perubahan | Cara memeriksa |
| --- | --- | --- |
| Pengguna perlu tahu model aktif sebelum berlatih | Tiga radio dalam satu grup bernama Model pose. Tampilkan satu kalimat kebutuhan daya dan ukuran di web atau status offline di APK. | Gunakan keyboard, pindah dari kamera ke galeri lalu muat ulang. |
| Ponsel digunakan sambil bergerak | Layar kamera Compose memakai angka besar, satu petunjuk, sakelar pose dan tombol Selesai di bawah. Pratinjau kamera depan seperti cermin. | Pegang HP tegak dan mendatar sebelum memulai. Gunakan tombol kembali untuk menyelesaikan sesi. |
| Angka dan petunjuk berubah cepat | Posisi kontrol tetap. Pengumuman pembaca layar hanya untuk petunjuk. Gunakan transisi opasitas 100–140 ms untuk pose dan ikuti skala animasi Android. | Uji TalkBack, font besar, dan animasi sistem nonaktif. |
| Formulir dapat lebih panjang dari tinggi layar | Dialog dapat digulir. Label konteks dipisahkan dari nilai. Area tindakan primer minimal 48 px di web dan 52 dp di kamera Compose. | Periksa kontrol dengan nama gerakan panjang di layar kecil. |
| Data sensitif | Pilihan sinkronisasi ada di Profil dan Riwayat, terpisah dari izin kamera. Perekaman berlangsung tanpa mikrofon. | Uji mode pesawat dan pantau permintaan jaringan saat sinkronisasi nonaktif. |

## Identitas dan referensi

Repositori ini memuat logo Formlab, Manrope, Space Grotesk, aksen hijau limau dan permukaan gelap kehijauan. Gunakan tipografi Material pada kontrol native dan pertahankan aksen merek. Nama dan aset Hijarah tidak ditemukan di repositori. Formlab tetap menjadi nama aplikasi.

Panduan Impeccable untuk hierarki dan tata letak, UI UX Pro Max untuk aksesibilitas, Animate Expo untuk prinsip gerak di Compose, serta No AI Design Slop untuk pengecekan akhir. Hindari pengulangan kartu, penghitung dekoratif, animasi tiap frame pada teks, atau efek yang berebut perhatian dengan kamera. Aplikasi tidak menggunakan Expo atau React Native.

Referensi yang dapat diakses secara publik mencakup [Apple Books](https://www.apple.com/apple-books/) untuk pola progres terhadap target, [Pillars](https://www.thepillarsapp.com/) untuk konfigurasi satu tugas, [Brilliant](https://brilliant.org/) untuk pembelajaran visual, [Quranly](https://www.quranly.app/) dan [Finch](https://finchcare.com/) untuk kebiasaan, [Headspace](https://www.headspace.com/) untuk bahasa yang sederhana, [Samsung One UI](https://design.samsung.com/global/contents/one-ui/) untuk jangkauan tangan, [Material Expressive](https://design.google/library/expressive-material-design-google-research) untuk pembeda tindakan dan [Compose](https://developer.android.com/develop/ui/compose/accessibility/api-defaults) untuk semantik. Halaman publik Wabi, Athan, Muslim Pro dan Quran.com memberi konteks tambahan. Akses Calm ditolak dan konten publik Duolingo serta Tarteel yang terbaca terbatas. MCP Appllama tidak tersedia. Tidak ada penggunaan kredit atau penyalinan aset referensi.

## Pengujian sebelum pemasangan luas

- Chromium pada lebar 320, 390, 740 (lanskap), dan 1280 px. Pilihan Heavy dan Mountain Climber tidak melebihi lebar dialog. Preferensi bertahan setelah muat ulang.
- Uji kamera web dengan video contoh melalui masing-masing model. Uji konsistensi skor untuk titik pose yang sama di dua konteks penyimpanan terpisah.
- Tes Android di `OfflineTest.kt` membaca video melalui tiga model, memulai latihan melalui CameraX dan memeriksa riwayat lokal. Lihat status pekerjaan Android di GitHub Actions untuk hasil tiap commit.
- Uji HP fisik diperlukan untuk menilai keterbacaan dari jauh, ketepatan kerangka pada kamera depan/belakang, suhu, FPS, TalkBack, ekspor dan daya tahan baterai. Belum ada pengukuran 60 fps atau validasi pelatih untuk semua gerakan.
