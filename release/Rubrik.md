# Sprint 23 · Usulan protokol dua pelatih, revisi 1

**Status draf.** Belum disetujui pelatih. Tetapkan kriteria ini sebelum membuka hasil Formlab. Tujuan uji ialah membandingkan hitungan dan skor teknik dengan penilaian manusia, tanpa membuat klaim medis.

## Rekaman dan pembagian tugas

Usulan uji awal per latihan ialah 30 klip dari sedikitnya 10 peserta berbeda, terdiri atas 20 klip positif dan 10 negatif. Total 540 klip untuk 18 latihan. Seimbangkan dua sudut di tabel dan bagi klip negatif secara merata. Variasikan tempo, sisi dominan, kondisi cahaya, pakaian dan perangkat. Sertakan istirahat, gerakan serupa, rep sebagian, anggota tubuh tertutup dan perubahan posisi. Rekaman uji campuran disimpan terpisah. Sisihkan peserta pengujian akhir dari data pelatihan dan penyetelan aturan. Laporkan kekurangan sampel. Uji awal belum cukup untuk generalisasi populasi.

Dapatkan izin tertulis peserta untuk penilaian oleh kedua pelatih, tujuan, penerima, lokasi penyimpanan, jangka simpan dan cara menarik persetujuan. Izin pelatihan model harus terpisah. Gunakan ID acak dan simpan daftar identitas terpisah dari media terenkripsi. Jangan masukkan video, label individu atau identitas ke Git, Jira maupun laporan publik. Bila peserta menarik izin, hentikan pemakaian, hapus rekaman, turunan, label dan salinan yang dapat diidentifikasi, beri tahu pengelola cadangan dan hitung ulang hasil terkait. Catat konfirmasi tanpa identitas.

## Aturan pengamatan

Tandai waktu akhir saat posisi awal kembali terlihat setelah titik balik yang jelas. Hitung lengan atau kaki bergantian per sisi. Jika kedua lengan curl selesai bersamaan, masukkan dua waktu akhir yang sama. Gerakan bilateral lain dihitung satu siklus. Untuk tahan, tandai awal dan akhir tiap interval stabil, hitung detik penuh per interval dan abaikan sisa pecahan. Jangan menjumlahkan pecahan dari dua interval. Untuk klip negatif yang terbaca, tandai nol dan kosongkan skor. Bila bukti kurang untuk menentukan fase, sisi atau akhir, tandai klip tidak dapat dinilai di log terpisah dan laporkan alasannya serta jumlahnya. Jangan mengubah klip yang tak terbaca menjadi negatif.

| Latihan | Siklus atau interval | Fokus teknik | Sudut |
|---|---|---|---|
| Bicep Curl | Lengan turun, tekuk, kembali turun | Siku stabil dan badan tidak mengayun | Samping dan serong depan |
| Hammer Curl | Genggaman netral, tekuk, kembali turun | Pergelangan netral dan siku stabil | Depan dan samping |
| Squat | Berdiri, turun, kembali berdiri | Arah lutut, tumit dan keseimbangan | Depan dan samping |
| Push Up | Lengan lurus, dada turun, kembali naik | Garis bahu, pinggul dan kaki | Samping dan serong depan |
| Deadlift | Berdiri, tekuk pinggul, kembali tegak | Kendali pinggul dan posisi punggung | Samping dan serong depan |
| Plank | Tahan garis tubuh stabil | Bahu di atas tumpuan dan pinggul stabil | Samping dan serong depan |
| Wall Sit | Tahan posisi duduk di dinding | Punggung tertopang dan paha stabil | Depan dan samping |
| Lunge | Turun dengan satu kaki di depan lalu naik | Kendali lutut dan badan | Depan dan samping |
| Side Lunge | Geser ke samping, tekuk satu lutut, kembali | Tumpuan kaki dan arah lutut | Depan dan serong depan |
| High Knees | Angkat satu lutut lalu turunkan | Badan tegak dan ritme terkendali | Depan dan samping |
| Mountain Climber | Dari plank tarik satu lutut dan luruskan | Bahu dan pinggul stabil | Samping dan serong depan |
| Jumping Jack | Buka kedua kaki dan lengan lalu rapatkan | Koordinasi dan pendaratan | Depan dan serong depan |
| Lateral Raise | Angkat kedua lengan ke samping lalu turun | Bahu stabil dan badan tidak mengayun | Depan dan serong depan |
| Shoulder Press | Dorong dari bahu ke atas lalu kembali | Kendali kedua siku dan punggung | Depan dan samping |
| Tricep Dip | Turunkan badan lalu luruskan siku | Arah siku dan kendali bahu | Samping dan serong depan |
| Glute Bridge | Angkat pinggul dari lantai lalu turun | Garis bahu, pinggul dan lutut | Samping dan serong depan |
| Leg Raise | Angkat kedua kaki lalu turunkan | Posisi pinggul dan kontrol lutut | Samping dan serong depan |
| Calf Raise | Angkat tumit lalu kembali ke tumpuan awal | Rentang dan kestabilan pergelangan | Samping dan serong belakang |

## Skor, perbedaan dan penerimaan

Untuk tiap unit yang lengkap, nilai rentang atau posisi tahan, postur, stabilitas dan kontrol. Tiap aspek bernilai 25 jika sesuai rubrik, 15 bila ada deviasi singkat, 5 bila berulang dan 0 bila gagal sepenuhnya. Jumlahkan empat aspek dan bulatkan rerata unit untuk skor klip. Grade A+ mulai 95, A 90, B+ 85, B 80, C+ 75, C 70, D 60 dan F di bawah 60. Tanpa unit yang dapat dinilai gunakan N/A.

1. Dua pelatih menilai secara terpisah dengan [formulir offline](play/field.html), tanpa melihat keluaran aplikasi atau label pasangan. Gunakan nama klip anonim dan sudut yang identik. Simpan dua ekspor asli terkunci, kemudian lakukan [pemeriksaan label](Play.md).
2. Target antarpenilai per latihan adalah kesamaan hitungan minimal 90%, MAE skor maksimal 5 poin dan MAE waktu akhir maksimal 0,25 detik pada pasangan yang jumlahnya sama. Tinjau setiap beda hitung, beda grade atau beda skor lebih dari 5. Catat konsensus terpisah dan minta penilai ketiga bila buntu. Tunda kesimpulan jika kesepakatan rendah.
3. Usulan batas per model, latihan, sudut dan pelatih adalah MAE hitung maksimal 0,5 rep atau 1 detik tahan, MAE skor maksimal 7, kesamaan grade minimal 80%, F1 waktu akhir minimal 0,90, cakupan skor minimal 95% dari klip positif dan alarm palsu maksimal 5% dari klip negatif. Laporkan nilai mentah, jumlah pasangan, definisi pencocokan waktu dari evaluator dan ketidakpastian. Metrik kosong tidak lulus otomatis.
4. Untuk sesi campuran ukur selisih awal dan akhir segmen terhadap anotasi manual, salah klasifikasi, bagian terlewat dan transisi palsu. Pisahkan hasil ini dari klasifikasi klip tunggal.

## Persetujuan sebelum evaluasi

Catat kode pelatih A dan B, tanggal, revisi, keputusan dan catatan perubahan di arsip privat. Keduanya harus menyetujui versi yang sama sebelum pengujian independen. Ulangi persetujuan jika protokol berubah.
