# Performa kamera · Sprint 26

Aktifkan **Tampilkan performa** di pengaturan latihan. Setelah selesai, lihat Profil dan salin hasil ke [lembar uji lokal](play/field.html) sebelum menjalankan mode yang sama. Hanya hasil terakhir per mode yang dipertahankan. Gunakan kode perangkat tanpa nomor seri. Jangan sertakan video, profil atau ID pengguna.

## Protokol HP fisik

1. Catat kelas, tipe, RAM, versi OS, versi aplikasi, backend, resolusi dan model yang dipilih Auto. Bandingkan Android dan web secara terpisah. Tunggu web siap offline lalu aktifkan mode pesawat. Matikan penghemat daya dan cabut pengisi daya.
2. Samakan cahaya, posisi kamera, kecerahan, gerakan, suhu ruangan dan kondisi awal baterai. Jalankan Lite, Full, Heavy dan Auto masing-masing 5 menit tanpa jeda, tiga putaran dengan urutan dirotasi. Dinginkan HP ke kondisi awal sebelum tiap ulangan. Hentikan jika ada peringatan panas.
3. Catat hasil tiap putaran termasuk yang gagal. Bandingkan median antarulangan dan kasus terburuk. Biarkan sensor yang tidak ada kosong. Suhu baterai tidak mengukur suhu prosesor. Heap akhir hanya sebagian memori proses. Catat PSS lewat profiler bila tersedia.
4. FPS dihitung dari interval aktif. Median dan p95 memakai urutan terdekat ke atas. Setelah 60 sampel, kenaikan median latensi 30 sampel terakhir minimal 20% terhadap 30 pertama ditandai melambat. Periksa beban lain dan suhu sebelum menyimpulkan penyebab.

### Sasaran awal untuk Auto, perlu diuji

| Kelas | FPS minimum | p95 maksimum | Penurunan baterai per 5 menit | Kenaikan suhu baterai |
| --- | ---: | ---: | ---: | ---: |
| Bawah | 6 | 150 ms | 4 poin persentase | 5 °C |
| Menengah | 8 | 100 ms | 3 poin persentase | 4 °C |
| Atas | 9 | 60 ms | 3 poin persentase | 4 °C |

Ambang sementara untuk membandingkan versi. Jika ada perlambatan, uji ulang dengan model lebih ringan. Data kosong tidak dihitung lulus.

## Uji fungsional web offline

Chromium 156 headless, CPU WASM, video contoh berulang, input 920×556, satu putaran per mode. Baterai simulasi dan suhu tidak dinilai.

| Mode | Detik aktif | FPS | Median ms | p95 ms | Perubahan median | Heap JS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lite | 15,5 | 8,0 | 23,6 | 32,0 | −18% | 28 |
| Full | 15,5 | 7,4 | 32,5 | 50,6 | −10% | 24 |
| Heavy | 15,8 | 4,9 | 101,1 | 127,5 | −2% | 43 |
| Auto → Full | 15,6 | 7,5 | 29,6 | 42,0 | −2% | 25 |

Uji ini memeriksa jalur pengukuran. Perbandingan tiga kelas HP fisik masih menunggu SCRUM-14.
