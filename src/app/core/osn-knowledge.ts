import type { AutomationAutoReplyRule } from './osn-models';

export interface OsnMenuSeedEntry {
  id: string;
  menuNumber: number;
  menuTitle: string;
  priority: number;
  keywords: string;
  matchMode: 'contains' | 'exact';
  messageType: 'Text' | 'Template';
  replyTemplate: string;
}

/**
 * 10 Aturan Auto-Reply Resmi OSN 2026 (Menu 1–9 Prioritas Atas, Menu 0 Prioritas Bawah)
 * Sumber resmi: Rangkuman Lengkap Auto-Reply WhatsApp Bot OSN 2026 (Menu 0–9)
 * Format: Plain text bersih tanpa tanda bintang markdown (*).
 */
export const OSN_AUTOMATION_MENU_RULES_SEED: readonly OsnMenuSeedEntry[] = [
  {
    id: 'osn-menu-1',
    menuNumber: 1,
    menuTitle: 'Menu 1 — Informasi Pendaftaran Peserta',
    priority: 10,
    keywords: '1, informasi pendaftaran, daftar, pendaftaran, cara daftar',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi pendaftaran Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🎓

Pendaftaran Bisa Melalui Link Sebagai Berikut : https://ujiancbt.ai.studio/

Berikut informasi pendaftaran lengkap yang perlu Bunda/Ayah ketahui:

1. Jalur Pendaftaran Peserta
• Pendaftaran Individu / Kolektif Keluarga: Buka tab Daftar Baru pada portal CBT, isi Bagian A (Email Aktif, Nama Lengkap Wali, Nomor WhatsApp Aktif, Kota/Kabupaten, dan Alamat Domisili), lalu isi Bagian B (Nama Lengkap Anak, Nama Sekolah, Kategori Kelas A/B/C, dan centang minimal 1 mata pelajaran). Jika ingin mendaftarkan lebih dari 1 anak sekaligus, klik tombol + Tambah Anak Lainnya (Daftar Sekaligus), atau klik Hapus Blok pada blok anak ke-2 dst jika tidak jadi.
• Pendaftaran Perwakilan Sekolah: Klik tombol ungu Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus di panel kiri portal untuk mendaftarkan rombongan siswa oleh Kepala Sekolah, Guru Pembimbing, atau Koordinator/PIC dengan satu kontak penanggung jawab serta kemudahan administrasi dan rekap sekolah.
• Pendaftaran Multi-Mapel: Satu peserta dapat memilih lebih dari 1 mata pelajaran sekaligus (Bahasa Indonesia, Matematika, IPA / Sains, Bahasa Inggris) dalam satu profil.

2. Ketentuan Kategori Kelas & Nomor WA
• Kategori A: PAUD/TK/RA • Kategori B: SD/MI (Kelas 1–6) • Kategori C: SMP/MTs (Kelas 7–9).
• Format Nomor WA: Gunakan nomor WA aktif (contoh 081234567890 atau 6281234567890). Sistem otomatis menormalisasi awalan 08, 628, maupun +628, serta memproses nama secara case-insensitive. Satu nomor WA wali boleh dipakai untuk beberapa anak dengan nama lengkap berbeda.
• Pastikan ejaan Nama Lengkap Anak sudah benar karena dipakai untuk login ujian, Bukti Tanda Terima, dan pencetakan E-Sertifikat resmi.

3. Biaya, Tiket Final & Bukti Terdaftar
• Pendaftaran, Simulasi Ujian (buka 24/7), dan Babak Penyisihan dapat diikuti tanpa harus membuka kunci Tiket Final terlebih dahulu (status awal tiket adalah TERKUNCI).
• Aktivasi Tiket Final sebesar IDR 99.000 ditujukan ke rekening resmi BCA 555-512-4926 A/N ATMA (diperlukan untuk akses Babak Final dan pengunduhan E-Sertifikat resmi).
• Setelah klik DAFTARKAN PESERTA & GENERATE TOKEN, akan tampil pesan sukses dan Kartu Peserta Digital berisi ID Siswa (seperti OSN-...). Data juga tersinkron ke OSN Bot & Command Center. Jika ada salah ketik data setelah daftar, hubungi Admin Pusat untuk dibantu perbaiki.

Navigasi lanjutan: Menu 2–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 2 untuk INFORMASI Mapel Olimpiade.`,
  },
  {
    id: 'osn-menu-2',
    menuNumber: 2,
    menuTitle: 'Menu 2 — Informasi Mata Pelajaran, Silabus & Materi',
    priority: 20,
    keywords: '2, mapel, informasi mapel, mata pelajaran, silabus, kisi-kisi, materi',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi mata pelajaran Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟📚

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/
Portal Silabus, Kisi-Kisi & Materi Resmi : https://silabus-omega.vercel.app/
Portal Juknis Olimpiade Resmi : https://juknis-chi.vercel.app/

1. Bidang Mata Pelajaran yang Diujikan
• Terdapat 4 mata pelajaran utama di seluruh jenjang kategori kelas, yaitu Bahasa Indonesia, Matematika, Ilmu Pengetahuan Alam (IPA / Sains), dan Bahasa Inggris.
• Khusus mata pelajaran Bahasa Inggris, teks bacaan (stimulus), pertanyaan, dan pilihan jawaban disajikan dalam Bahasa Inggris sesuai jenjang kategori, sedangkan Bahasa Indonesia, Matematika, dan IPA disajikan dalam Bahasa Indonesia yang komunikatif.
• Peserta dapat mendaftar dan mengerjakan lebih dari 1 mata pelajaran (multi-mapel) dalam satu profil pendaftaran, serta menyelesaikan ujian per mapel secara berurutan setelah kembali ke halaman login siswa.

2. Jenjang Kategori Kelas & Isolasi Materi
• Kategori A (PAUD/TK/RA), Kategori B (SD/MI Kelas 1–6), dan Kategori C (SMP/MTs Kelas 7–9).
• Sistem mencocokkan secara ketat kombinasi Babak Ujian, Mata Pelajaran, dan Kategori Kelas sehingga soal tidak akan tertukar antarjenjang maupun antarbidang studi.

3. Silabus, Bank Soal & Fitur Pendukung Mapel
• Silabus, kisi-kisi, dan ruang lingkup materi dapat dipelajari melalui tautan resmi https://silabus-omega.vercel.app/ atau tombol biru langit Lihat Silabus, Kisi-Kisi & Materi di panel kiri portal CBT.
• Bank soal resmi memuat 1.750 butir soal terverifikasi dari 35 modul PDF (50 soal per kombinasi Babak, Mapel, dan Kategori), sedangkan pada setiap sesi ujian tampil 20 soal dalam waktu 20 menit dengan tipe Pilihan Ganda (PG) dan PG Kompleks (pilih lebih dari 1 opsi), lengkap dengan teks bacaan/gambar stimulus.
• Tersedia fitur Text-to-Speech (TTS) suara wanita untuk membantu membacakan nomor soal, stimulus, pertanyaan, dan opsi A–D (sangat membantu Kategori A PAUD/TK dan pengucapan Bahasa Inggris en-US), serta tombol Stop untuk menghentikannya kapan saja.

Navigasi lanjutan: Menu 1, 3–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 3 untuk INFORMASI JADWAL.`,
  },
  {
    id: 'osn-menu-3',
    menuNumber: 3,
    menuTitle: 'Menu 3 — Informasi Jadwal Tahapan, Durasi & Anti-Cheat',
    priority: 30,
    keywords: '3, jadwal, informasi jadwal, waktu ujian, tahapan, simulasi, penyisihan, anti cheat',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi jadwal dan pelaksanaan Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🗓️

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/ • Portal Juknis Olimpiade Resmi : https://juknis-chi.vercel.app/

1. Tiga Tahapan / Babak Ujian OSN 2026
• Simulasi Ujian (Buka 24/7): Selalu terbuka setiap hari selama 24 jam penuh tanpa batasan tanggal sehingga ananda bebas berlatih mengenal tampilan 20 soal, timer, serta fitur suara kapan saja sebelum menghadapi babak resmi.
• Babak Penyisihan: Dilaksanakan sesuai rentang tanggal dan jam mulai-selesai resmi yang ditetapkan oleh Panitia Pusat (acuan waktu server lokal Indonesia). Peserta terdaftar dapat langsung mengikuti babak ini tanpa membuka kunci Tiket Final terlebih dahulu, dengan ambang batas kelulusan (passing grade) minimal nilai 70 dari 100.
• Babak Final: Dilaksanakan sesuai jadwal nasional resmi dari Panitia Pusat khusus bagi peserta yang lolos Babak Penyisihan dan telah melunasi Tiket Babak Final (status AKTIF_LUNAS).

2. Ketentuan Waktu, Format Soal & Submit Ujian
• Durasi Pengerjaan: Setiap sesi ujian berdurasi standar 20 menit (1.200 detik) untuk menyelesaikan 20 butir soal yang tampil sekaligus dalam satu halaman gulir (rata-rata 1 menit per soal), dilengkapi timer hitung mundur di pojok kanan atas.
• Pengiriman Jawaban Otomatis: Apabila seluruh 20 soal sudah dijawab, muncul pop-up konfirmasi selesai ujian (ananda tetap bisa memilih Periksa Kembali). Jika timer mencapai 00:00 sebelum tombol kirim ditekan, sistem otomatis menghentikan sesi dan mengirimkan seluruh jawaban terakhir ke server sehingga hasil tetap aman.
• Bukti Tanda Terima Ujian: Setelah ujian dikirim, muncul modal Bukti Tanda Terima Ujian dan tombol Unduh Bukti Ujian (PDF) sebagai arsip resmi keikutsertaan ananda.

3. Sistem Pengawasan Anti-Cheat & Tata Tertib Ruang Ujian
• Deteksi Perpindahan Tab: Saat mode Anti-Cheat aktif ketat, sistem memantau fokus layar ujian. Jika peserta membuka tab lain, mencari jawaban di Google, beralih ke WhatsApp, split-screen, atau mengambil screenshot, layar ujian langsung diburamkan (blur) dan tercatat sebagai Pelanggaran Tab di laporan panitia.
• Tips Kenyamanan Saat Ujian di HP/Laptop: Aktifkan mode Jangan Ganggu (Do Not Disturb) agar notifikasi tidak memicu pindah layar, atur Screen Timeout minimal 10–30 menit agar layar tidak mati saat berhitung, matikan VPN/pemblokir pop-up, dan kerjakan pada 1 perangkat stabil (tanpa perlu kamera/mikrofon).

Navigasi lanjutan: Menu 1–2, 4–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 4 untuk INFORMASI LOGIN.`,
  },
  {
    id: 'osn-menu-4',
    menuNumber: 4,
    menuTitle: 'Menu 4 — Informasi Login, Kuota Ujian & Solusi Kendala',
    priority: 40,
    keywords: '4, login, informasi login, cara login, masuk ujian, kuota ujian, lupa akun, kendala login',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi login dan akses ruang ujian Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟💻

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/

1. Cara Login Siswa & Akses Ruang Ujian
• Tidak perlu mengunduh atau menginstal aplikasi tambahan (APK/EXE) dan tidak perlu memasukkan kode token acak saat login karena aplikasi berjalan langsung di browser modern (Chrome, Edge, Safari, atau Firefox) pada HP, tablet, laptop, maupun komputer.
• Buka portal utama lalu pilih tab Login Siswa, kemudian ikuti 5 langkah berikut: pilih Jenis/Babak Ujian (Simulasi Ujian buka 24/7, Babak Penyisihan, atau Babak Final), pilih Mata Pelajaran, pilih Kategori Kelas (A, B, atau C), ketik Nama Lengkap Anak persis seperti saat pendaftaran, dan ketik Nomor Telepon / WhatsApp Terdaftar, lalu klik MASUK & MULAI UJIAN SEKARANG.
• Sistem menormalisasi format nomor HP/WA (08..., 628..., atau +628...) dan mencocokkan nama secara case-insensitive. Jika ingin lanjut mengerjakan mapel lain setelah selesai satu mapel, keluar ke beranda lalu pilih Mata Pelajaran berikutnya pada form Login Siswa.

2. Aturan Kuota Ujian & Status Akun
• Setiap akun peserta memperoleh batas kuota ujian bawaan sebanyak 2 kali sesi ujian, dan pemakaian kuota bertambah saat jawaban ujian dikirim/disubmit pada babak resmi (bukan sekadar membuka portal).
• Jika kuota sudah habis, peserta tidak bisa memulai ujian lagi hingga Administrator Pusat melakukan Reset Kuota.
• Status awal Tiket Final adalah TERKUNCI, namun peserta tetap dapat masuk mengikuti Simulasi Ujian (24/7) dan Babak Penyisihan sesuai jadwal. Babak Final baru bisa diakses setelah pelunasan Tiket Final (IDR 99.000 ke BCA 555-512-4926 A/N ATMA) diverifikasi dan status menjadi AKTIF_LUNAS.

3. Solusi Kendala Login & Gangguan Saat Ujian
• Jika muncul pesan peserta tidak ditemukan atau data tidak cocok: periksa kembali ejaan Nama Lengkap Anak (hindari singkatan/nama panggilan berbeda dari data daftar) dan Nomor HP/WA terdaftar, atau hubungi panitia untuk pengecekan data di database.
• Jika muncul pesan jadwal belum dibuka atau sudah ditutup: berarti waktu saat ini berada di luar rentang jadwal resmi Babak Penyisihan/Final; ananda dapat berlatih terlebih dahulu pada Simulasi Ujian (Buka 24/7). Jika muncul pesan bank soal belum tersedia pada kombinasi tertentu, segera laporkan ke Admin Pusat.
• Jika halaman tidak sengaja ter-refresh atau koneksi internet terputus sesaat: jangan buru-buru menutup browser karena progres sesi tersimpan di browser; pastikan koneksi kembali stabil, periksa kembali jawaban di Penjelajah Soal, lalu tekan tombol kirim ujian setelah jaringan pulih atau hubungi Admin Pusat jika kuota/akun perlu dibantu.

Navigasi lanjutan: Menu 1–3, 5–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 5 untuk INFORMASI SERTIFIKAT.`,
  },
  {
    id: 'osn-menu-5',
    menuNumber: 5,
    menuTitle: 'Menu 5 — Informasi Nilai Kelulusan, Juara & E-Sertifikat',
    priority: 50,
    keywords: '5, sertifikat, e-sertifikat, nilai, kelulusan, juara, hasil ujian, piagam',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi kelulusan, daftar juara, dan E-Sertifikat Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🏅

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/

1. Sistem Penilaian & Ambang Batas Kelulusan
• Setiap 1 jawaban benar dari 20 soal ujian dikonversi ke skala 0–100 (setiap 1 soal benar bernilai 5 poin; nilai 100 berarti 20 soal benar, dan pada rekap tampil keterangan jumlah benar/salah seperti 18B / 2S). Untuk soal PG Kompleks, seluruh pilihan yang tepat harus dipilih tanpa ada opsi salah yang ikut dicentang.
• Ambang batas kelulusan (passing grade) Babak Penyisihan menuju Babak Final adalah nilai akhir minimal 70 (minimal 14 jawaban benar dari 20 soal). Peserta dengan nilai di bawah 70 tetap berstatus TERKUNCI untuk tiket Babak Final, dan bila ada nilai sama, urutan peringkat mempertimbangkan efisiensi pengerjaan di rekap internal panitia.
• Rincian pembahasan/kunci per butir soal tidak dibuka di halaman siswa demi menjaga kerahasiaan bank soal; untuk melihat peserta lolos dan daftar juara tanpa login, klik tombol kuning emas Cek Data Peserta Lolos & Data Juara di sisi kiri portal utama (bisa difilter berdasarkan nama, sekolah, kota, kategori, mapel, babak, dan status).

2. Syarat Aktivasi Tiket Final & Pengunduhan E-Sertifikat
• Pengunduhan E-Sertifikat resmi (format PDF landscape resolusi tinggi siap cetak) dilindungi Payment Guard dan baru dapat diakses setelah Tiket Babak Final berstatus AKTIF_LUNAS melalui pelunasan IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA.
• Khusus E-Sertifikat Babak Final, predikat juara resmi (seperti Juara 1, Juara 2, Juara 3, atau predikat lain) wajib ditetapkan terlebih dahulu oleh Admin Pusat sebelum PDF diunduh. Tombol Preview Sertifikat tidak muncul di dalam struk Bukti Tanda Terima pasca-ujian, melainkan mengikuti proses kelulusan, status tiket, dan penetapan admin.
• E-Sertifikat tersedia untuk seluruh babak (Simulasi, Penyisihan, dan Final) dengan nomor peserta format OSN-2026-[KodeKategori A/B/C]-[ID Siswa] serta nomor sertifikat unik OSN/[PYS atau FNL]/2026/[ID/Token Siswa]. Jika file PDF sertifikat terhapus, peserta dapat mengunduh ulang saat status aktif/lunas atau meminta bantuan pengiriman ulang ke Admin Pusat.

3. Keaslian & Legalitas E-Sertifikat Resmi
• E-Sertifikat berbingkai emas klasik memuat 6 logo institusi resmi (Tut Wuri Handayani, Puspresnas, Rumah Pendidikan, ATMA, OSN, dan LKP Prestasi Nusantara), mencantumkan Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, serta NPSN K9997632.
• Sertifikat dilengkapi QR Code dinamis dan lencana OSN 2026 VERIFIED untuk verifikasi keaslian dokumen (untuk keperluan sekolah, dinas, atau jalur PPDB prestasi), serta pengesahan tanda tangan dan stempel resmi Ketua Panitia Olimpiade OSN dan Direktur LKP Prestasi Nusantara.

Navigasi lanjutan: Menu 1–4, 6–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 6 untuk PENDAFTARAN FINAL.`,
  },
  {
    id: 'osn-menu-6',
    menuNumber: 6,
    menuTitle: 'Menu 6 — Informasi Pendaftaran Lanjut Babak Final',
    priority: 60,
    keywords: '6, pendaftaran final, tiket final, babak final, lanjut final, bayar final, bca final',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi pendaftaran lanjut Babak Final Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🏆

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/
Portal Juknis Olimpiade Resmi : https://juknis-chi.vercel.app/
Formulir Konfirmasi Tiket Final : https://forms.gle/rtYc4vscQ2vfKfpAA

1. Ketentuan Lolos & Syarat Akses Babak Final
• Ambang batas kelulusan (passing grade) Babak Penyisihan menuju Babak Final adalah nilai akhir minimal 70 dari skala 0–100 (minimal 14 jawaban benar dari 20 soal). Peserta dengan nilai di bawah 70 tetap berstatus TERKUNCI untuk tiket Babak Final.
• Babak Final diperuntukkan bagi peserta yang lolos Babak Penyisihan dan telah menyelesaikan aktivasi Tiket Babak Final sehingga status tiketnya berubah menjadi AKTIF_LUNAS.
• Untuk mengecek daftar peserta lolos maupun pemenang tanpa login, Bunda/Ayah dapat membuka tombol kuning emas Cek Data Peserta Lolos & Data Juara pada panel kiri portal utama.

2. Biaya Resmi & Rekening Pembayaran Tiket Final
• Biaya resmi aktivasi Tiket Babak Final adalah IDR 99.000 (mencakup pembukaan akses ruang ujian Babak Final serta hak akses pengunduhan E-Sertifikat resmi ber-verifikasi QR Code).
• Pembayaran resmi hanya ditujukan ke rekening bank panitia: BCA 555-512-4926 A/N ATMA (pastikan nama penerima ATMA sudah sesuai sebelum transfer).

3. Alur Konfirmasi Pembayaran & Pengisian Formulir Final
• Setelah melakukan transfer biaya Tiket Final sebesar IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA, silakan langsung mengisi formulir konfirmasi pendaftaran Babak Final melalui tautan berikut: https://forms.gle/rtYc4vscQ2vfKfpAA
• Pastikan data yang diisi pada formulir (seperti Nama Lengkap Anak sesuai pendaftaran, Nomor HP/WA terdaftar, dan bukti transfer) sudah lengkap dan akurat agar proses verifikasi berjalan lancar.
• Setelah data formulir dan bukti transfer diverifikasi oleh panitia, Admin Pusat akan mengaktifkan status peserta menjadi AKTIF_LUNAS sehingga akses ruang ujian Babak Final dan pengunduhan E-Sertifikat resmi dapat digunakan (dengan penetapan predikat juara oleh Admin Pusat untuk sertifikat Final).

Navigasi lanjutan: Menu 1–5, 7–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 7 untuk SOCIAL MEDIA.`,
  },
  {
    id: 'osn-menu-7',
    menuNumber: 7,
    menuTitle: 'Menu 7 — Informasi Social Media & Kanal Berkelanjutan',
    priority: 70,
    keywords: '7, social media, sosial media, sosmed, instagram, tiktok, youtube, facebook, informasi berkelanjutan',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi kanal resmi media sosial Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟📱

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/ • Portal Silabus : https://silabus-omega.vercel.app/ • Portal Juknis : https://juknis-chi.vercel.app/

1. Manfaat Mengikuti Kanal Informasi Resmi OSN 2026
• Mendapatkan pembaruan jadwal resmi setiap tahapan olimpiade (Simulasi 24/7, Babak Penyisihan, hingga Babak Final), pengumuman penting panitia, serta informasi teknis pelaksanaan ujian CBT.
• Memudahkan Bunda/Ayah dan ananda memantau pengumuman hasil seleksi, daftar peserta lolos, penetapan juara, serta panduan aktivasi Tiket Babak Final dan pengunduhan E-Sertifikat resmi.
• Memperoleh tips belajar, pengenalan kisi-kisi/materi, dan motivasi berprestasi untuk mendampingi ananda di jenjang Kategori A (PAUD/TK/RA), Kategori B (SD/MI Kelas 1–6), maupun Kategori C (SMP/MTs Kelas 7–9).

2. Panduan Pemantauan & Verifikasi Informasi Resmi
• Selalu pastikan informasi jadwal, aturan lomba, tautan portal CBT, maupun mekanisme pembayaran Tiket Final (IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA) mengacu pada kanal resmi Panitia Pusat OSN 2026 dan LKP Prestasi Nusantara.
• Jika Bunda/Ayah menemukan informasi yang kurang jelas atau membutuhkan kepastian lebih lanjut terkait akun peserta, silakan gunakan menu bantuan resmi atau hubungi Admin Pusat agar data ananda tercatat dengan tepat.

3. Tetap Terhubung dengan Layanan OSN 2026
• Simpan kontak layanan resmi ini dan manfaatkan portal CBT ATMA serta portal juknis/silabus resmi kapan saja saat ananda bersiap mengikuti tahapan olimpiade.
• Jangan ragu untuk mengecek kembali menu lain atau menghubungi layanan bantuan resmi jika ada hal yang ingin ditanyakan seputar keikutsertaan ananda.

Navigasi lanjutan: Menu 1–6, 8–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 8 untuk AKSES BONUS SPECIAL.`,
  },
  {
    id: 'osn-menu-8',
    menuNumber: 8,
    menuTitle: 'Menu 8 — Informasi Akses Bonus Spesial Peserta Final',
    priority: 80,
    keywords: '8, bonus, akses bonus special, bonus special, bonus peserta final, hadiah final, benefit final',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi akses bonus spesial peserta Babak Final Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🎁

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/ • Formulir Konfirmasi Tiket Final : https://forms.gle/rtYc4vscQ2vfKfpAA

1. Daftar Bonus Eksklusif Peserta Babak Final
• BONUS OSN Playbook 1 Million Special Free: Panduan eksklusif persiapan dan strategi belajar untuk memaksimalkan potensi prestasi akademik ananda.
• Bank Soal Strategi Juara Olimpiade: Kumpulan soal latihan terpilih lengkap dengan pola strategi pengerjaan untuk membiasakan ananda menghadapi soal-soal tingkat lanjut di Babak Final.

2. Hak Akses Utama & Apresiasi Prestasi Babak Final
• Kesempatan mengikuti ujian Babak Final nasional sesuai jadwal resmi setelah status Tiket Babak Final (IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA) terverifikasi menjadi AKTIF_LUNAS.
• Akses pengunduhan E-Sertifikat resmi ber-QR Code dan lencana OSN 2026 VERIFIED setelah predikat juara/keikutsertaan ditetapkan oleh Admin Pusat, serta kesempatan tampil pada rekap Cek Data Peserta Lolos & Data Juara di portal utama CBT ATMA.

3. Ketentuan & Cara Klaim Bonus Spesial Peserta Final
• Pastikan ananda telah lolos Babak Penyisihan (nilai minimal 70 dari 100), melunasi Tiket Babak Final sebesar IDR 99.000 ke BCA 555-512-4926 A/N ATMA, serta mengisi formulir konfirmasi pada tautan https://forms.gle/rtYc4vscQ2vfKfpAA
• Setelah verifikasi status AKTIF_LUNAS selesai, Bunda/Ayah dapat mengonfirmasi klaim akses bonus spesial (BONUS OSN Playbook 1 Million Special Free dan Bank Soal Strategi Juara Olimpiade) melalui layanan Admin Pusat pada menu 9.

Navigasi lanjutan: Menu 1–7, 9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 9 untuk ADMIN / LAYANAN BANTUAN.`,
  },
  {
    id: 'osn-menu-9',
    menuNumber: 9,
    menuTitle: 'Menu 9 — Layanan Bantuan Resmi Admin Pusat',
    priority: 90,
    keywords: '9, admin, layanan bantuan, cs, customer service, hubungi admin, bantuan, kendala',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah menghubungi layanan bantuan resmi Admin Pusat Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🤝

Portal Utama CBT ATMA : https://ujiancbt.ai.studio/ • Silabus : https://silabus-omega.vercel.app/ • Juknis : https://juknis-chi.vercel.app/ • Form Tiket Final : https://forms.gle/rtYc4vscQ2vfKfpAA

1. Jenis Layanan Bantuan Admin Pusat
• Perbaikan Data Peserta: Bantuan koreksi salah ketik Nama Lengkap Anak, salah pilih Kategori Kelas (A/B/C), perubahan/penambahan Mata Pelajaran, maupun pembaruan Nomor WhatsApp terdaftar untuk keperluan login dan pencetakan E-Sertifikat.
• Bantuan Teknis Ruang Ujian & Akun: Penanganan kendala login, Reset Kuota Ujian (jika kuota bawaan 2 kali sesi habis karena gangguan teknis/jaringan), serta pelaporan kombinasi bank soal apabila ditemukan kendala pada portal.
• Verifikasi Tiket Babak Final & Bonus: Konfirmasi aktivasi Tiket Babak Final (IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA), pengecekan status AKTIF_LUNAS, pengiriman ulang file PDF E-Sertifikat, serta klaim bonus spesial peserta Final.

2. Format Pesan Agar Cepat Diproses Admin
• Nama Lengkap Anak :
• Kategori Kelas (A / B / C) :
• Mata Pelajaran :
• Nomor WA Terdaftar :
• Kendala / Keperluan : (misalnya: Perbaikan Nama / Reset Kuota / Konfirmasi Tiket Final / Bantuan Login)

3. Jam Operasional & Ketentuan Layanan
• Pesan yang masuk akan ditangani secara berurutan oleh tim Admin Pusat Panitia OSN 2026 & LKP Prestasi Nusantara.
• Mohon pastikan Bunda/Ayah hanya melakukan konfirmasi pembayaran resmi ke rekening BCA 555-512-4926 A/N ATMA dan mengisi formulir konfirmasi resmi di https://forms.gle/rtYc4vscQ2vfKfpAA demi keamanan data peserta.

Navigasi lanjutan: Menu 1–8 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 1 untuk INFORMASI PENDAFTARAN.`,
  },
  {
    id: 'osn-menu-0',
    menuNumber: 0,
    menuTitle: 'Menu 0 — Salam Pembuka Lead Baru & Daftar Menu Utama',
    priority: 999,
    keywords: 'Halo! Bisa minta info lebih lanjut tentang ini?, info lebih lanjut, tanya osn, halo, hai, info, menu, 0',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Selamat datang di layanan informasi resmi Olimpiade Siswa Nasional (OSN) 2026 melalui platform ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🏆🎓

Dengan semangat Berani Mencoba Untuk Masa Depan Gemilang, kami dengan senang hati mendampingi langkah berprestasi ananda mulai dari pendaftaran, pelaksanaan ujian CBT berbasis web, hingga perolehan E-Sertifikat resmi ber-QR Code.

Informasi singkat seputar OSN 2026:
• Jenjang Kategori: Kategori A (PAUD/TK/RA), Kategori B (SD/MI Kelas 1–6), dan Kategori C (SMP/MTs Kelas 7–9)
• Mata Pelajaran: Bahasa Indonesia, Matematika, IPA / Sains, dan Bahasa Inggris (tersedia pendaftaran individu, kolektif keluarga, maupun perwakilan sekolah serta pilihan multi-mapel)
• Mekanisme Ujian: Berbasis web tanpa instal aplikasi (20 soal sekaligus dalam waktu 20 menit), Simulasi buka 24/7, batas lulus Penyisihan minimal nilai 70/100, serta Tiket Final IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA
• Legalitas Penyelenggara: Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632

Silakan pilih menu di bawah ini sesuai informasi yang Bunda/Ayah butuhkan 📱👇

1️⃣ INFORMASI PENDAFTARAN — Info Pendaftaran Individu, Kolektif Keluarga, Perwakilan Sekolah & Tiket Final
2️⃣ MAPEL — Informasi Mapel Olmpiade OSN
3️⃣ JADWAL — Informasi Jadwal Tahapan OLIMPIADE OSN (Simulasi 24/7, Penyisihan, Final), Durasi 20 Menit & Aturan Anti-Cheat
4️⃣ LOGIN — Informasi Cara Login Pakai Nama & No. WA Terdaftar, Kuota Ujian & Solusi Kendala
5️⃣ SERTIFIKAT — Nilai Kelulusan (Minimal 70), Tiket Final BCA, E-Sertifikat QR & Cek Juara Publik
6️⃣ PENDAFTARAN FINAL — Informasi Pendaftaran Lanjut Babak FInal Olimpiade OSN
7️⃣ Social Media — Informasi Follow Sosial Media OSN Untuk Informasi Berkelanjutan
8️⃣ Akses Bonus Special — Informasi Spesial Bonus Untuk Peserta Final
9️⃣ ADMIN — Hubungi Admin / Layanan Bantuan Resmi Panitia OSN 2026

Ketik menu atau 0 kapan saja untuk menampilkan daftar menu utama ini kembali 🔄😊
Cukup balas dengan angka menu yang di tuju Contoh ( 1 ) untuk mengetahui INFORMASI PENDAFTARAN jadi cukup balas angka 1 saja pada pesan tunggu hingga jawaban muncul`,
  },
] as const;

export function createOsnMenuAutomationRules(
  nowIso = new Date().toISOString(),
  existingHitsById?: Map<string, number>,
): AutomationAutoReplyRule[] {
  return OSN_AUTOMATION_MENU_RULES_SEED.map((seed) => ({
    id: seed.id,
    menuTitle: seed.menuTitle,
    priority: seed.priority,
    replyTemplate: seed.replyTemplate,
    keywords: seed.keywords,
    matchMode: seed.matchMode,
    messageType: seed.messageType,
    targetLabel: '',
    status: true,
    hitCount: existingHitsById?.get(seed.id) ?? 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

/**
 * Pengetahuan inti dari Buku Panduan Pengguna Resmi (PEDOMAN-USER/ATMA-OSN/2026/001)
 * dan Pedoman Resmi 200 FAQ ATMA CBT OSN 2026 (001/PANDUAN-CBT/ATMA-OSN/XII/2026).
 */
export const OSN_CORE_KNOWLEDGE_SUMMARY = `PEDOMAN RESMI ATMA CBT OSN 2026 (PANDUAN PENGGUNA + 200 FAQ RESMI):
- Penyelenggara & Legalitas: LKP Prestasi Nusantara & Panitia Pusat OSN 2026 (Platform ATMA — Asesmen Talenta Muda Akademik). Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632. Moto: "Berani Mencoba Untuk Masa Depan Gemilang" | Slogan: "Mengukur Potensi, Meraih Prestasi".
- Tautan Resmi: Portal Utama CBT ATMA https://ujiancbt.ai.studio/ | Silabus & Kisi-Kisi https://silabus-omega.vercel.app/ | Juknis Olimpiade https://juknis-chi.vercel.app/ | Formulir Konfirmasi Tiket Final https://forms.gle/rtYc4vscQ2vfKfpAA.
- Jenjang Kategori & Mapel: Kategori A (PAUD/TK/RA; kelas 1 SD usia 6 tahun masuk Kategori B), Kategori B (SD/MI Kelas 1–6), Kategori C (SMP/MTs Kelas 7–9). 4 Mapel: Bahasa Indonesia, Matematika, IPA/Sains, Bahasa Inggris (Bahasa Inggris stimulus & opsi pakai Inggris native en-US; peserta boleh Multi-Mapel dalam 1 profil).
- Pendaftaran (Tab "Daftar Baru" & "Perwakilan Sekolah"):
  * Individu / Kolektif Keluarga (Bab 2): Tab "Daftar Baru" -> Bagian A Data Wali (Email Aktif, Nama Wali, No WA Aktif, Kota/Kabupaten, Alamat Lengkap — diisi 1x saja) + Bagian B Data Peserta #1 (Nama Lengkap Anak kapital rapi, Nama Sekolah, Kategori A/B/C, centang minimal 1 Mapel). Tombol "+ Tambah Anak Lainnya (Daftar Sekaligus)" bisa mendaftarkan beberapa anak dengan 1 nomor WA wali (selama Nama Lengkap Anak berbeda); tombol "Hapus Blok" hapus anak ke-2 dst; klik "DAFTARKAN PESERTA & GENERATE TOKEN" -> muncul Modal Kartu Peserta Digital (ID Siswa STU-... / Token referensi OSN-..., No WA Login kotak kuning, tombol "Salin No. WA & Langsung Login" auto-fill ke tab Login Siswa, dan "Cetak / Simpan Kartu (PDF)").
  * Perwakilan Sekolah (Bab 4): Tombol ungu "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus" di panel kiri (data sekolah, Nama Guru Pembimbing/PIC + gelar akademik untuk piagam, No WA PIC — boleh sama utk siswa yg blm punya HP asal nama siswa beda, Email sekolah, "+ Tambah Siswa"). 4 Benefit Eksklusif: Laporan Hasil Kolektif 1 berkas, E-Piagam Kepala Sekolah & Guru Pembimbing, Kuota Khusus & Diskon Kolektif, Priority Support Panitia Pusat via PIC.
- LOGIN SISWA TERBARU (FAQ #033, #056-#058 — PENTING: TOKEN LOGIN SUDAH DIHAPUS):
  * Pada versi produksi ATMA 2026, kolom "Token Akses Ujian" saat login SUDAH DIHAPUS! Meskipun peserta tetap mendapat ID Siswa (STU-...) / Token referensi di kartu/database internal, siswa TIDAK perlu menghafal token acak saat login.
  * Cara Login (Tab "Login Siswa" di https://ujiancbt.ai.studio/, 100% browser web modern Chrome/Edge/Safari/Firefox tanpa install APK/EXE): 1) Pilih Jenis/Babak Ujian (Simulasi Ujian Buka 24/7, Babak Penyisihan, Babak Final); 2) Pilih Mata Pelajaran; 3) Pilih Kategori Kelas; 4) Ketik "Nama Lengkap Anak" (case-insensitive & otomatis trim spasi); 5) Ketik "Nomor Telepon / WhatsApp Terdaftar" (format 08..., 628..., atau +628... dinormalisasi otomatis); lalu klik "MASUK & MULAI UJIAN SEKARANG".
  * Jika salah pilih Kategori/Mapel saat login, muncul kotak dialog penyesuaian otomatis. Batas kuota bawaan: 2 kali sesi (berkurang saat submit jawaban pada babak resmi, bukan sekadar buka portal; Admin bisa Reset Kuota). Anti-Refresh: progres tersimpan di localStorage browser jika ter-refresh saat sesi aktif.
- Ruang Ujian & Penilaian (Bab 6-7, FAQ #063-#130):
  * 20 soal tampil sekaligus dalam 1 halaman gulir (dari 1.750 butir soal / 35 modul PDF x 50 soal). Tipe soal: Pilihan Ganda (PG) dan PG Kompleks (Pilih > 1 opsi, kunci harus tepat tanpa opsi salah tercentang). TIDAK ada tombol "Ragu-Ragu" (Penjelajah Soal pakai biru Terjawab vs abu-abu Belum Dijawab). Fitur Text-to-Speech (TTS) suara wanita "Dengarkan Soal" / "Listen to Question" + "Hentikan Suara". Pop-up konfirmasi otomatis saat 20/20 terjawab; timer 00:00 auto-submit. Tidak ada nilai minus. Nilai Akhir = Math.round((Benar / 20) * 100), Passing Grade Penyisihan >= 70 (min 14 benar).
  * Anti-Cheat ketat (vs Mode Uji Coba): blur layar & catat "Pelanggaran Tab" pada window blur / visibilitychange / split-screen / screenshot. Tips anti-blur HP: aktifkan Jangan Ganggu (Do Not Disturb), atur Screen Timeout 10–30 menit agar layar tak tidur saat berhitung Matematika, matikan VPN/AdBlocker, pakai 1 perangkat saja (tidak wajib webcam/mikrofon). Jika internet putus saat submit, JANGAN tutup tab browser/Incognito, pulihkan Wi-Fi/data lalu klik Kirim lagi sampai muncul modal "Bukti Tanda Terima Ujian" (RES-...) & tombol "Unduh Bukti Ujian (PDF)". Pembahasan kunci soal tidak dibuka di halaman siswa; cek hasil publik lewat tombol kuning emas "Cek Data Peserta Lolos & Data Juara" (PII No WA/Email/Token/Alamat terlindungi).
- Tiket Final, Bonus & E-Sertifikat (Bab 8-9, FAQ #110-#158):
  * Status awal TERKUNCI tetap bebas ikut Simulasi 24/7 & Penyisihan. Akses Babak Final & download E-Sertifikat resmi butuh status AKTIF_LUNAS dengan transfer IDR 99.000 hanya ke BCA 555-512-4926 A/N ATMA + konfirmasi https://forms.gle/rtYc4vscQ2vfKfpAA. Bonus Final (status AKTIF_LUNAS): "BONUS OSN Playbook 1 Million Special Free" & "Bank Soal Strategi Juara Olimpiade".
  * E-Sertifikat A4 Landscape (1123x794, 300 DPI, 6 logo, nomor OSN-2026-[A/B/C]-[ID] & OSN/[PYS|FNL]/2026/[ID], QR "OSN 2026 VERIFIED", Stempel & TTD Ketua Panitia OSN + Direktur LKP). Tombol Preview Sertifikat tidak muncul di struk Bukti Tanda Terima, dan untuk Babak Final predikat Juara 1/2/3/Harapan/Finalis WAJIB ditetapkan Admin Pusat (tidak otomatis oleh komputer).
- PRIVASI MUTLAK DATA WAKTU PENGERJAAN (FAQ #097, #152, #189, #199): Catatan waktu/durasi pengerjaan ujian masing-masing siswa (waktuDetik) hanya untuk evaluasi internal Admin Pusat dan DILARANG KERAS dibagikan/disebutkan ke luar atau di balasan AI.`;

interface KnowledgeSection {
  id: string;
  title: string;
  tags: string[];
  content: string;
}

const OSN_KNOWLEDGE_SECTIONS: readonly KnowledgeSection[] = [
  {
    id: 'bab1-portal-legalitas',
    title: 'Bab I & Bab 1: Legalitas, Tautan Resmi, Kategori Kelas & Pendaftaran Multi-Anak/Sekolah',
    tags: [
      'legalitas',
      'izin',
      'npsn',
      'kemendikbud',
      'kemenkumham',
      'logo',
      '6 logo',
      'moto',
      'slogan',
      'browser',
      'hp',
      'laptop',
      'apk',
      'install',
      'instal',
      'kategori',
      'paud',
      'tk',
      'sd',
      'smp',
      'usia',
      '6 tahun',
      'kelas 1',
      'mapel',
      'multi-mapel',
      'silabus',
      'juknis',
      'dua anak',
      'banyak anak',
      'kolektif',
      'hapus blok',
      'perwakilan sekolah',
      'guru pembimbing',
      'benefit',
      'pic',
      'excel',
      'luar kota',
      'provinsi',
      'kartu peserta',
      'email',
      'salah ketik',
      'edit data',
      'tambah mapel',
      'huruf kecil',
      'kapital',
      'tanda baca',
      'gelar',
    ],
    content: `DETAIL BAB I–II & PANDUAN BAB 1–4 (FAQ #001–#055):
- Legalitas & Logo (FAQ #002-#003, #019): Penyelenggara LKP Prestasi Nusantara & Panitia Pusat OSN 2026. Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632. 6 logo resmi pada kop/sertifikat: Tut Wuri Handayani, Puspresnas, Rumah Pendidikan, ATMA, OSN, LKP Prestasi Nusantara. Moto: "Berani Mencoba Untuk Masa Depan Gemilang" | Slogan ATMA: "Mengukur Potensi, Meraih Prestasi".
- Perangkat & Aplikasi (FAQ #004, #013, #015): Tidak perlu unduh APK/EXE; berjalan penuh di Chrome, Edge, Safari, Firefox terbaru di HP/tablet/laptop. Indikator "Sistem CBT Siap" berarti frontend terhubung backend memuat konfigurasi publik terbaru. Tab "Guru / Admin" hanya untuk panitia resmi (orang tua gunakan Login Siswa, Daftar Baru, dan Cek Data Peserta Lolos & Data Juara).
- Kategori & Usia (FAQ #006-#007, #054): Kategori A (PAUD/TK/RA), Kategori B (SD/MI Kelas 1–6 — anak kelas 1 SD usia 6 tahun masuk Kategori B), Kategori C (SMP/MTs Kelas 7–9). 4 Mapel: Bahasa Indonesia, Matematika, IPA/Sains, Bahasa Inggris (soal B. Inggris berbahasa Inggris; mapel lain Bahasa Indonesia). Satu peserta bisa daftar multi-mapel dan peserta seluruh provinsi Indonesia dapat ikut online.
- Daftar Kolektif Keluarga (Bab 2, FAQ #026-#032, #042, #046-#048, #053): Tab "Daftar Baru" -> Bagian A Data Wali diisi 1x (Email aktif untuk korespondensi cadangan, Nama Wali, No WA aktif, Kota/Kabupaten, Alamat) + Bagian B Data Peserta #1 -> tombol "+ Tambah Anak Lainnya (Daftar Sekaligus)" boleh memakai 1 nomor WA orang tua untuk beberapa anak asal Nama Lengkap Anak berbeda! Jika terlanjur klik tambah anak, tekan "Hapus Blok" merah muda. Penulisan nama saat daftar huruf kecil tetap bisa login (case-insensitive) tetapi usahakan tanpa simbol aneh agar mudah saat login dan rapi kapital di sertifikat. Setelah klik "DAFTARKAN PESERTA & GENERATE TOKEN", muncul Modal Kartu Peserta Digital berisi ID Siswa (STU-...), tombol biru "Salin No. WA & Langsung Login" (auto-fill form login), dan tombol merah "Cetak / Simpan Kartu (PDF)". Jika kartu peserta hilang, tidak perlu daftar ulang karena login hanya pakai Nama Lengkap Anak + No WA Terdaftar.
- Daftar Perwakilan Sekolah (Bab 4, FAQ #034-#036, #044, #051-#052): Klik tombol ungu "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus". Isi identitas Sekolah, Nama Guru/PIC lengkap dengan gelar akademik (untuk Piagam Apresiasi Guru Pembimbing), Jabatan, No WA PIC (boleh dipakai siswa yang belum punya HP asal nama siswa beda), Email sekolah, lalu tambah baris siswa (+ Tambah Siswa). 4 Benefit Eksklusif: Laporan Hasil Kolektif 1 berkas, E-Piagam Apresiasi Kepala Sekolah & Guru Pembimbing, Kuota Khusus & Diskon Kolektif, serta Priority Support Panitia Pusat via PIC. Sekolah juga bisa menyerahkan file Excel ke Admin untuk Import massal di Sub-Tab 2.
- Koreksi Salah Ketik / Salah Kategori / Tambah Mapel (FAQ #037-#038, #048): Peserta tidak bisa edit profil sendiri demi integritas sertifikat. Hubungi Admin Pusat untuk koreksi di Sub-Tab 2 ("Edit Data Peserta") sebelum kuota dipakai.`,
  },
  {
    id: 'bab3-login-ruang-ujian',
    title: 'Bab III & Bab 6–7: Login Tanpa Token, Kuota, 20 Soal, PG Kompleks, TTS & Submit',
    tags: [
      'login',
      'token',
      'kode token',
      '08',
      '628',
      '+628',
      'kuota',
      'habis',
      'reset kuota',
      'tidak ditemukan',
      'tidak cocok',
      'jadwal',
      '24/7',
      'simulasi',
      '20 soal',
      '50 soal',
      'ragu-ragu',
      'ragu',
      'penjelajah soal',
      'pg',
      'pg kompleks',
      'pilihan ganda',
      'stimulus',
      'gambar',
      'tts',
      'suara',
      'dengarkan soal',
      'listen to question',
      'hentikan suara',
      'pop-up',
      'popup',
      'kirim',
      'submit',
      'bukti',
      'tanda terima',
      'res-',
      'preview sertifikat',
      'double submit',
      'zoom',
      'mapel kedua',
      'ganti mapel',
      'anti-refresh',
      'ter-refresh',
    ],
    content: `DETAIL BAB III & PANDUAN BAB 1, 6, 7 (FAQ #022-#023, #033, #039-#040, #056-#085):
- Login Siswa Terbaru Tanpa Token (FAQ #033, #056-#058): Kolom Token Akses saat login sudah dihapus! Langkah masuk ujian pada Tab "Login Siswa": 1) Pilih Jenis/Babak Ujian (Simulasi Buka 24/7, Babak Penyisihan, Babak Final); 2) Pilih Mata Pelajaran; 3) Pilih Kategori Kelas; 4) Ketik Nama Lengkap Anak persis saat daftar (case-insensitive & spasi berlebih diabaikan); 5) Ketik No. HP / WhatsApp Terdaftar (awalan 08..., 628..., atau +628... dikenali sama persis); lalu klik "MASUK & MULAI UJIAN SEKARANG". Jika keliru memilih Kategori/Mapel, sistem menampilkan kotak dialog penyesuaian otomatis agar selaras dengan data daftar.
- Aturan Kuota & Jadwal (FAQ #014, #022, #039-#041, #060-#062): BATAS_KUOTA_UJIAN bawaan = 2 kali; kuota hanya berkurang saat jawaban disubmit pada babak resmi (bukan saat sekadar buka portal). Jika kuota habis, hubungi Admin untuk Reset Kuota. Jadwal Penyisihan & Final mengacu waktu server lokal Indonesia (WIB); jika muncul jadwal tutup, siswa tetap bisa berlatih di Simulasi 24/7. Status awal Tiket Final adalah TERKUNCI (tetap bebas ikut Simulasi & Penyisihan). Jika suatu kombinasi paket soal kosong saat login, laporkan segera ke Admin Pusat.
- Ruang Ujian 20 Soal & Fitur Pendukung (Bab 6, FAQ #063-#085): Bank soal menyimpan 50 soal per paket (35 modul = 1.750 soal), tetapi setiap sesi CBT menampilkan 20 soal sekaligus dalam 1 halaman gulir (vertical scroll). Tombol "Ragu-Ragu" telah dihapus; Sidebar Penjelajah Soal di kanan menunjukkan biru (Terjawab) vs abu-abu (Belum Dijawab) + penghitung "Terjawab: X / 20".
- PG & PG Kompleks (FAQ #067-#068): Untuk "PG Kompleks (Pilih > 1)", jawaban benar lebih dari satu opsi (klik untuk memilih hingga biru, klik ulang untuk batal). Teks stimulus & gambar di atas soal menjadi rujukan jawaban HOTS.
- Fitur Suara TTS (FAQ #070-#071): Setiap kartu soal punya tombol oranye "Dengarkan Soal" (atau "Listen to Question" untuk Bahasa Inggris pakai suara native en-US) serta tombol "Hentikan Suara" / Stop; suara otomatis berhenti jika pindah soal atau selesai ujian.
- Pop-up Otomatis, Anti-Double Submit & Bukti Tanda Terima (Bab 7, FAQ #072-#078, #082-#083): Saat mencapai 20/20 terjawab untuk pertama kali, otomatis muncul pop-up "Selesaikan Ujian Sekarang?" (bisa pilih "Periksa Kembali" lalu kirim lewat tombol hijau "KIRIM & SELESAI UJIAN"). Tidak ada nilai minus. Begitu submit berjalan, tombol terkunci (anti-double submit) lalu muncul modal "BUKTI TANDA TERIMA UJIAN" berisi No Referensi (RES-...) dan tombol biru "Unduh Bukti Ujian (PDF)". Tombol "Preview Sertifikat" memang tidak ada di dalam struk tanda terima. Jika ikut lebih dari 1 mapel, klik "Kembali ke Beranda" lalu login ulang pilih Mapel berikutnya.`,
  },
  {
    id: 'bab4-anticheat-kendala',
    title: 'Bab IV: Anti-Cheat, Layar Blur, Notifikasi HP, Screen Timeout, Koneksi Putus & Privasi',
    tags: [
      'anti cheat',
      'anti-cheat',
      'cheat',
      'curang',
      'blur',
      'buram',
      'pelanggaran',
      'pindah tab',
      'tab',
      'notifikasi',
      'notif',
      'wa masuk',
      'telepon',
      'do not disturb',
      'jangan ganggu',
      'screen timeout',
      'layar mati',
      'layar tidur',
      'mode uji coba',
      'aktif ketat',
      'timer habis',
      '00:00',
      'inspect element',
      'kunci jawaban',
      'api key',
      'putus',
      'terputus',
      'internet',
      'offline',
      'jaringan',
      'vpn',
      'adblocker',
      'dua perangkat',
      'hp dan laptop',
      'copy paste',
      'salin',
      'incognito',
      'penyamaran',
      'error server',
      'kamera',
      'webcam',
      'mikrofon',
      'refresh',
      'waktu pengerjaan',
      'durasi kerja',
    ],
    content: `DETAIL BAB IV PENGAWASAN & KENDALA TEKNIS (FAQ #086–#105):
- Cara Kerja Anti-Cheat (FAQ #086-#090, #100, #103): Saat ANTI_CHEAT_ENABLED = TRUE ("AKTIF KETAT", beda dengan "MODE UJI COBA"), browser memantau window blur & visibilitychange. Membuka tab baru/Google/WhatsApp, menekan tombol Home, split-screen, copy-paste ke aplikasi lain, atau screenshot memicu layar buram (blur-xl) dan menambah hitungan Pelanggaran Tab (violationCount) yang dikirim permanen ke laporan panitia (bisa berujung teguran hingga diskualifikasi pada pelanggaran berat). Ketuk kembali area ujian setelah menutup gangguan agar layar tajam kembali. Pengawasan juga aktif pada Simulasi agar siswa terbiasa disiplin.
- Tips Wajib di HP/Laptop (FAQ #089, #095, #096, #099, #104): Aktifkan mode "Jangan Ganggu" (Do Not Disturb) agar notif WA/telepon tidak memicu blur, atur Screen Timeout perangkat 10–30 menit (sentuh layar berkala saat berhitung soal Matematika agar layar tidak tidur/terkunci), matikan VPN dan AdBlocker agresif, dan kerjakan di 1 perangkat stabil saja (JANGAN login ujian yang sama di HP dan laptop sekaligus karena menghabiskan kuota ganda & konflik data). Aplikasi TIDAK mewajibkan izin kamera/webcam ataupun mikrofon.
- Koneksi Putus, Error Submit & Incognito (FAQ #023, #091, #094, #101-#102, #105): Jika timer mencapai 00:00, jawaban terakhir otomatis terkirim ke server. Jika internet terputus/error merah saat menekan Kirim, JANGAN tutup tab browser atau membersihkan cache; sambungkan kembali Wi-Fi/seluler lalu klik kirim ulang. Progres tersimpan di localStorage (Anti-Refresh), boleh memakai Mode Penyamaran/Incognito asal jendela TIDAK ditutup sebelum Bukti Tanda Terima muncul. Refresh browser tidak mereset timer 20:00 kembali ke awal.
- Keamanan & Privasi (FAQ #092-#093, #097): Kunci jawaban & pembahasan dibersihkan dari API siswa (tidak bisa diintip lewat Inspect Element, koreksi blind scoring di server). GEMINI_API_KEY hanya di server backend. Durasi waktu pengerjaan masing-masing siswa (waktuDetik) hanya disimpan untuk rekap internal Admin Pusat dan DILARANG dibagikan ke luar.`,
  },
  {
    id: 'bab5-nilai-final-sertifikat',
    title: 'Bab V & Bab 5, 8, 9: Rumus Skor, Passing Grade, Tiket Final BCA, Bonus & E-Sertifikat QR',
    tags: [
      'nilai',
      'skor',
      'rumus',
      '18b',
      '2s',
      'passing grade',
      '70',
      'lolos',
      'gagal lolos',
      'grade',
      'a+',
      'predikat',
      'tiket final',
      'final',
      '99.000',
      '99000',
      'bca',
      '555-512-4926',
      'rekening',
      'transfer',
      'konfirmasi',
      'forms.gle',
      'aktif_lunas',
      'terkunci',
      'payment guard',
      'sertifikat',
      'e-sertifikat',
      'piagam',
      'juara',
      'juara 1',
      'otomatis',
      'qr',
      'qr code',
      'verified',
      'stempel',
      'tanda tangan',
      'a4',
      'terhapus',
      'hilang',
      'pembahasan',
      'ranking',
      'peringkat',
      'nilai sama',
      'salah mapel',
      'bonus',
      'playbook',
    ],
    content: `DETAIL BAB V & PANDUAN BAB 5, 8, 9 (FAQ #106–#130):
- Rumus Nilai & Kelulusan (FAQ #106-#109, #112, #121, #127, #130): Nilai Akhir = Math.round((Jumlah Benar / 20) × 100), artinya 1 soal benar = 5 poin (contoh 18B / 2S = 90). Soal PG Kompleks harus memilih seluruh kunci yang tepat tanpa ada pilihan salah tercentang. Passing Grade Penyisihan >= 70 (min 14 benar). Peserta dengan nilai < 70 gagal lolos Penyisihan dan Tiket Final tetap TERKUNCI (pada simulasi data uji Admin, tepat 30% diatur < 70). Jika ada nilai sama, urutan mempertimbangkan efisiensi pengerjaan di rekap internal panitia. Nilai tercatat di mapel yang dipilih saat login (tidak otomatis pindah jika salah pilih mapel; harus login ulang memilih mapel yang benar). Pembahasan butir soal dirahasiakan untuk menjaga bank soal.
- Cek Hasil Publik (Bab 5, FAQ #010, #018, #128): Tanpa login, klik tombol kuning emas "Cek Data Peserta Lolos & Data Juara" di kiri portal. Bisa cari per Nama/Sekolah/Jenjang/Mapel; guru dapat mengetik nama sekolah untuk melihat semua siswa sekolahnya yang lolos. Data pribadi No WA/Email/Token/Alamat disembunyikan otomatis.
- Aktivasi Tiket Final BCA & Bonus Final (Bab 8, FAQ #110-#111, #123): Biaya aktivasi resmi HANYA IDR 99.000 ke rekening BANK BCA 555-512-4926 A/N ATMA (waspada penipuan atas nama rekening pribadi lain). Setelah transfer, isi form konfirmasi https://forms.gle/rtYc4vscQ2vfKfpAA (lengkapi Nama Anak, No WA terdaftar, dan bukti transfer) -> Admin verifikasi menjadi AKTIF_LUNAS -> terbuka akses Babak Final, unduh mandiri E-Sertifikat, dan klaim Bonus Final ("BONUS OSN Playbook 1 Million Special Free" & "Bank Soal Strategi Juara Olimpiade") lewat Admin.
- E-Sertifikat Resmi & Penetapan Juara (Bab 9, FAQ #113-#120, #125-#126, #129): Dilindungi Payment Guard (harus AKTIF_LUNAS). Tersedia untuk 3 babak (Simulasi, Penyisihan, Final) dengan format Nomor Peserta OSN-2026-[Kode A/B/C]-[ID Siswa] dan Nomor Sertifikat OSN/[PYS atau FNL]/2026/[ID/Token], resolusi cetak A4 Landscape (1123×794 px, 300 DPI), 6 logo resmi, legalitas Izin Operasional & SK Kemenkumham, QR Code dinamis + lencana "OSN 2026 VERIFIED" untuk validasi sekolah/PPDB prestasi, serta TTD & stempel ganda Ketua Panitia OSN + Direktur LKP Prestasi Nusantara. PENTING: Untuk Babak Final, komputer DILARANG menetapkan Juara 1/2/3 secara sepihak; Admin Pusat wajib menetapkan predikat resmi terlebih dahulu sebelum sertifikat Final bisa diunduh PDF. Jika PDF terhapus dari HP, unduh ulang lewat portal atau minta salinan ke Admin Pusat.`,
  },
  {
    id: 'bab6-7-admin-banksoal',
    title: 'Bab VI–VII: Dashboard Admin (Sub-Tab 1–4), Edit Nilai/Profil, Bank Soal 1.750 & Backup',
    tags: [
      'admin',
      'dashboard admin',
      'sub-tab',
      'sub tab',
      'rekap',
      'edit nilai',
      'edit skor',
      'edit peserta',
      'hapus hasil',
      'export pdf',
      'export excel',
      'reset kuota',
      'aktivasi massal',
      'kunci kembali',
      'duplikat',
      'komplain nilai',
      'bank soal',
      '1.750',
      '1750',
      '35 modul',
      'ai generator',
      'gambar stimulus',
      'backup',
      'restore',
      'reset database',
      'jadwal ujian',
      'latar belakang sertifikat',
    ],
    content: `DETAIL BAB VI & BAB VII DASHBOARD ADMIN & BANK SOAL (FAQ #131–#180):
- 5 Sub-Tab Dashboard Guru/Admin (FAQ #131-#160): (1) Rekapitulasi & Edit Hasil (filter babak/mapel/kelas, cari potongan 4 digit No HP, edit benar/nilai, hapus hasil uji coba tanpa menghapus profil peserta, Export PDF 6 Logo berperingkat Emas/Perak/Perunggu & Export Excel); (2) Peserta, Tiket Final, WA & Sertifikat (toggle tunggal/massal AKTIF_LUNAS atau TERKUNCI, Reset Kuota tunggal/massal ke 0, Edit Profil Anak/Sekolah/Kategori/Mapel/Wali/WA, Import Excel peserta massal, Hapus peserta duplikat, Generator notif WhatsApp resmi, dan Cetak Batch Sertifikat Massal); (3) Bank Soal, Excel & AI Generator (1.750 soal dari 35 modul PDF bebas duplikasi & karakter rusak, paginasi, tambah/edit manual PG/PG_Kompleks, import Excel, AI Generator Soal HOTS sesuai jenjang via GEMINI_API_KEY backend & Generator Gambar Stimulus AI); (4) Jadwal Ujian & Toggle Anti-Cheat (atur JADWAL_PENYISIHAN & JADWAL_FINAL, DURASI_UJIAN_MENIT, BATAS_KUOTA_UJIAN, WA_ADMIN_FINAL, REKENING_PEMBAYARAN); serta (5) Meta Pixel & HTML Meta + Sinkronisasi OSN Bot.
- Pengaman & Backup (FAQ #152, #174-#177): Admin dapat Download Full Backup JSON, Restore JSON, atau Reset Database. Catatan waktu pengerjaan peserta tampil eksklusif hanya di tabel & laporan internal Admin Pusat agar tidak bocor ke pihak eksternal.`,
  },
  {
    id: 'bab8-pixel-sync-bridge',
    title: 'Bab VIII: Meta Pixel (1813597179968233) & Sinkronisasi 2 Arah OSN Bot & Command Center',
    tags: [
      'meta pixel',
      'pixel',
      '1813597179968233',
      'viewcontent',
      'completeregistration',
      'initiatecheckout',
      'addtocart',
      'purchase',
      'pii',
      'html meta',
      'sinkronisasi',
      'sync',
      'scraping',
      'scrape',
      'cors',
      'webhook',
      'handover',
      'endpoint',
      'api',
      'cloud run',
      'auth bridge',
      'x-sync-token',
      'osn bot',
      'command center',
      '8a591da2',
    ],
    content: `DETAIL BAB VIII META PIXEL & INTEGRASI OSN BOT (FAQ #181–#200):
- Meta Pixel ID 1813597179968233 (FAQ #181-#185): 5 event standar otomatis: ViewContent (buka portal), CompleteRegistration (pendaftaran sukses), InitiateCheckout (buka modal Tiket Final terkunci), AddToCart (salin rekening BCA), dan Purchase IDR 99.000 (status AKTIF_LUNAS terdeduplikasi lewat buildPurchaseEventKey). Payload bebas PII (tanpa no HP/email mentah). Pengujian via Event Tester Sub-Tab 5.
- Sinkronisasi 2 Arah CBT ATMA <-> OSN Bot (FAQ #187-#200): App CBT (8a591da2-9b17-45c6-8274-ea1d5f924f88) & OSN Bot Command Center (57949ba7-42ed-4f68-a6a6-b5311e7d8fdc) terhubung real-time dengan Open CORS, X-Robots-Tag: all, /robots.txt Allow: /, dan izin read/scrape/search/export/webhookPush/writeHandover. Endpoint JSON tersedia: /api/external-app, /health, /export, /scrape, /data, /search (?q=, ?token=, ?wa=, ?jenisUjian=, ?mapel=, ?kategori=, ?status=), /participants, /results, /questions, /info, /schedules, /handover (/webhook).
- Privasi & Keamanan Integrasi: Data waktuDetik peserta, log jawaban mentah per butir, dan GEMINI_API_KEY disaring ketat sebelum keluar ke feed eksternal. Token x-sync-token hanya di memori/env, URL HTTPS publik divalidasi (blokir IP privat), dan preview ais-dev/ais-pre dapat diatasi lewat deployment Cloud Run (*.run.app) atau Salin/Impor Payload JSON.`,
  },
];

export function selectRelevantFaqContext(query: string, maxSections = 3): string {
  const lower = (query || '').trim().toLowerCase();
  const scored = OSN_KNOWLEDGE_SECTIONS.map((sec) => {
    let score = 0;
    if (lower) {
      for (const tag of sec.tags) {
        if (lower.includes(tag)) {
          score += tag.includes(' ') ? 3 : 2;
        }
      }
    }
    return { sec, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.filter((s) => s.score > 0).slice(0, maxSections).map((s) => s.sec);
  if (picked.length === 0) {
    // Default core operational sections when query is general
    return [
      OSN_CORE_KNOWLEDGE_SUMMARY,
      OSN_KNOWLEDGE_SECTIONS[0].content,
      OSN_KNOWLEDGE_SECTIONS[1].content,
    ].join('\n\n');
  }
  return [OSN_CORE_KNOWLEDGE_SUMMARY, ...picked.map((p) => p.content)].join('\n\n');
}
