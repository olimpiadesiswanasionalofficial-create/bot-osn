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
 * Diselaraskan penuh dengan Master RAG Knowledge Base Versi 2.1:
 * - MODUL 01 (KB-CSAI/OSN-FINAL/2026/01): Pendaftaran, Kuota 2x & Tiket Final Rp 99.000 Per Siswa Per Mapel
 * - MODUL 02 (KB-CSAI/PUSPRESNAS-EXC/2026/02): Layanan Exclusive Dokumen Resmi Puspresnas Rp 199.000 Per Siswa Per Mapel
 * Format: Plain text bersih tanpa tanda bintang ganda markdown (**).
 */
export const OSN_AUTOMATION_MENU_RULES_SEED: readonly OsnMenuSeedEntry[] = [
  {
    id: 'osn-menu-1',
    menuNumber: 1,
    menuTitle: 'Menu 1 — Informasi Pendaftaran Peserta & Grup Wajib',
    priority: 10,
    keywords: '1, informasi pendaftaran, daftar, pendaftaran, cara daftar',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi pendaftaran Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA (Asesmen Talenta Muda Akademik) bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🎓

Portal Pendaftaran & Simulasi Resmi:
https://ujiancbt.ai.studio/

1. Jalur Pendaftaran Peserta (6 Langkah Mudah & Perwakilan Sekolah)
• Jalur Mandiri / Kolektif Keluarga (Multi-Anak & Multi-Mapel): Buka tab hijau Daftar Baru di portal ATMA -> isi Bagian A Data Wali 1x saja (Email Aktif, Nama Lengkap Wali, Nomor WA Aktif 08/628, Kota/Kabupaten, Alamat Lengkap) -> isi Bagian B Data Peserta #1 (Nama Lengkap Anak teliti untuk Kartu/E-Sertifikat, Nama Sekolah, Kategori A/B/C) -> centang 1 hingga 4 mata pelajaran sekaligus -> klik + Tambah Anak Lainnya (Daftar Sekaligus) bila mendaftarkan kakak-adik -> klik tombol hijau DAFTARKAN PESERTA & GENERATE TOKEN -> simpan Kartu Tanda Peserta Digital (ID STU-xxxxxx & Token OSN-xxxxxx).
• Jalur Kolektif Perwakilan Sekolah (Guru Pembimbing / PIC): Klik tombol ungu Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus di panel kiri portal untuk memperoleh 4 benefit: Laporan Hasil Kolektif 1 berkas, E-Piagam Apresiasi Kepala Sekolah & Guru Pembimbing/PIC, Kuota & Diskon Kolektif (>15 siswa koordinasi Admin Pusat), serta Priority Support.

2. Ketentuan Kategori Kelas, Mapel & Kuota Per Siswa Per Mapel
• Kategori A: PAUD / TK / RA (dilengkapi fitur suara Text-to-Speech Dengarkan Soal)
• Kategori B: SD / MI (Kelas 1–6, berbasis literasi & numerasi HOTS)
• Kategori C: SMP / MTs (Kelas 7–9, penalaran analitis & pemecahan masalah)
• 4 Mata Pelajaran: Bahasa Indonesia, Matematika, IPA, Bahasa Inggris (boleh pilih 1–4 mapel sekaligus).
• Kuota Ujian Resmi: 2x PER SISWA PER MAPEL terpisah (Babak Simulasi 24/7 gratis & tidak mengurangi kuota 2x).

3. Biaya Resmi (Per Siswa Per Mapel) & Kewajiban Mutlak Grup/Saluran WA
• Pendaftaran, Simulasi 24/7, dan Babak Penyisihan dapat diikuti gratis tanpa membuka kunci Tiket Final terlebih dahulu (status awal TERKUNCI).
• Biaya Tiket Babak Final (Closing): TEPAT Rp 99.000 PER SISWA PER MAPEL (1 anak 1 mapel = Rp 99.000, 1 anak 2 mapel = Rp 198.000) hanya ke satu-satunya rekening resmi panitia: BCA 555-512-4926 A/N ATMA (WAJIB input NISN / Nomor Induk Siswa 4–20 karakter sebelum closing).
• WAJIB GABUNG GRUP & SALURAN WA RESMI (untuk jadwal, panduan teknis, kurasi juara & E-Sertifikat):
• Grup WhatsApp Resmi: https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2
• Saluran WhatsApp Resmi: https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m

Navigasi lanjutan: Menu 2–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 2 untuk INFORMASI Mapel Olimpiade.`,
  },
  {
    id: 'osn-menu-2',
    menuNumber: 2,
    menuTitle: 'Menu 2 — Informasi Mata Pelajaran, Silabus & Bank Soal',
    priority: 20,
    keywords: '2, mapel, informasi mapel, mata pelajaran, silabus, kisi-kisi, materi',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi mata pelajaran Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟📚

Portal Utama CBT ATMA: https://ujiancbt.ai.studio/
Portal Silabus & Kisi-Kisi Resmi: https://silabus-omega.vercel.app/
Portal Juknis Olimpiade Resmi: https://juknis-chi.vercel.app/

1. Empat Bidang Mata Pelajaran Utama
• Bahasa Indonesia
• Matematika
• Ilmu Pengetahuan Alam (IPA / Sains)
• Bahasa Inggris (teks bacaan, soal, dan pilihan jawaban berbahasa Inggris sesuai jenjang; sedangkan mapel lain berbahasa Indonesia)

2. Jenjang Kategori & Kebijakan Multi-Mapel
• Kategori A (PAUD/TK/RA), Kategori B (SD/MI Kelas 1–6), dan Kategori C (SMP/MTs Kelas 7–9).
• Bank soal multi-kategori berjumlah 720+ butir soal resmi terverifikasi (hingga 1.750 soal di 35 modul PDF) yang diisolasi ketat sesuai kombinasi Babak Ujian, Mata Pelajaran, dan Kategori Kelas agar soal tidak tertukar antarjenjang.
• Satu peserta boleh memilih 1 hingga seluruh 4 mata pelajaran sekaligus dalam satu pendaftaran; kuota ujian 2x & biaya Tiket Final Rp 99.000 berlaku terpisah PER SISWA PER MAPEL.

3. Ruang Ujian 20 Soal, PG Kompleks, Auto-Save & Suara TTS
• Setiap sesi menampilkan 20 soal sekaligus dalam 1 halaman gulir dilengkapi Sidebar Penjelajah Soal 1–20 serta fitur Auto-Save (Anti-Refresh) bila HP mati, sinyal putus, atau browser tertutup.
• Mendukung tipe Pilihan Ganda (PG) Tunggal dan PG Kompleks (pilih lebih dari 1 opsi yang tepat).
• Tersedia tombol suara oranye Text-to-Speech (Dengarkan Soal / Listen to Question beraksen en-US khusus Bahasa Inggris dan id-ID untuk mapel lain) yang ramah anak PAUD/TK & SD awal.

Navigasi lanjutan: Menu 1, 3–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 3 untuk INFORMASI JADWAL.`,
  },
  {
    id: 'osn-menu-3',
    menuNumber: 3,
    menuTitle: 'Menu 3 — Informasi Jadwal Tahapan & Anti-Cheat',
    priority: 30,
    keywords: '3, jadwal, informasi jadwal, waktu ujian, tahapan, simulasi, penyisihan, anti cheat',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi jadwal dan tata tertib Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🗓️

Portal Utama CBT ATMA: https://ujiancbt.ai.studio/
Portal Juknis Olimpiade Resmi: https://juknis-chi.vercel.app/

1. Tiga Tahapan / Babak Ujian OSN 2026
• Babak 1 — Simulasi Ujian (Buka 24/7): Gratis, terbuka setiap hari 24 jam penuh, dan TIDAK mengurangi kuota 2x per mapel agar Ananda bebas berlatih mengenal 20 soal, Penjelajah Soal 1–20, serta tombol suara TTS.
• Babak 2 — Babak Penyisihan: Gratis, terjadwal sesuai pengumuman Panitia Pusat (WIB), batas kuota 2x PER SISWA PER MAPEL. Standar kelulusan nasional Passing Grade >= 70 untuk dinyatakan LOLOS ke Babak Final pada mapel terkait.
• Babak 3 — Babak Final: Khusus peserta dengan status Tiket Final AKTIF_LUNAS pada mapel terkait (Rp 99.000 per siswa per mapel, kuota 2x per siswa per mapel), memperebutkan Juara 1, Juara 2, dan Juara 3 Nasional + E-Sertifikat Resmi Ber-QR + 2 Bonus Eksklusif Closing.

2. Pengiriman Jawaban & Bukti Tanda Terima (Blind Score Receipt)
• Seluruh 20 soal dilengkapi Auto-Save (Anti-Refresh) serta pop-up konfirmasi saat soal ke-20 terjawab (klik KIRIM & SELESAI UJIAN -> Kirim Sekarang).
• Setelah ujian dikirim, server menerbitkan Bukti Tanda Terima Ujian dengan Nomor Referensi unik (RES-xxxxxx) dan tombol Unduh Bukti Ujian (PDF).

3. Sistem Pengawasan Anti-Cheat & Tips Kenyamanan di HP
• Dilarang berpindah tab browser, split-screen, membuka WhatsApp/aplikasi lain, atau screenshot saat ujian karena Anti-Cheat akan mengaburkan layar (blur) dan mencatat Pelanggaran Tab.
• Sebelum ujian di HP/Laptop, aktifkan mode Jangan Ganggu (Do Not Disturb), atur Screen Timeout 10–30 menit, matikan VPN/AdBlocker, dan gunakan 1 perangkat stabil saja.

Navigasi lanjutan: Menu 1–2, 4–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 4 untuk INFORMASI LOGIN.`,
  },
  {
    id: 'osn-menu-4',
    menuNumber: 4,
    menuTitle: 'Menu 4 — Informasi Login, Mismatch Helper & Kendala',
    priority: 40,
    keywords: '4, login, informasi login, cara login, masuk ujian, kuota ujian, lupa akun, kendala login',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi login dan akses ruang ujian Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟💻

Portal Utama CBT ATMA: https://ujiancbt.ai.studio/

1. Cara Login Siswa Tanpa Ribet Token & Mismatch Helper
• Tidak perlu mengunduh APK/EXE dan TIDAK perlu menghafal atau mengetik kode token acak saat login karena berjalan langsung di browser (Chrome, Edge, Safari, Firefox).
• Buka portal utama -> pilih tab Login Siswa -> pilih Jenis/Babak Ujian (Simulasi 24/7, Penyisihan, atau Final), Mata Pelajaran, dan Kategori Kelas (A/B/C) -> ketik Nama Lengkap Anak & Nomor WA Terdaftar (awalan 08..., 628..., atau +628... dikenali otomatis) -> klik MASUK & MULAI UJIAN SEKARANG.
• Jika tidak sengaja salah pilih Kelas/Mapel, sistem memunculkan Deteksi Ketidaksesuaian Otomatis (Mismatch Helper) dengan tombol Sesuaikan Pilihan Terdaftar Otomatis agar langsung cocok.

2. Aturan Kuota Ujian: 2x PER SISWA PER MAPEL
• Batas kuota pengerjaan ujian resmi (non-simulasi) adalah maksimal 2x PER SISWA PER MAPEL secara terpisah (bukan gabungan semua mapel). Contoh: jika ikut Bahasa Indonesia + Matematika, Ananda mendapat kuota 2x Bahasa Indonesia DAN kuota 2x terpisah untuk Matematika.
• Babak Simulasi 24/7 bebas latihan dan TIDAK memotong kuota 2x per mapel.
• Jika kuota salah satu mapel habis (2/2x) akibat kendala teknis berat (mati listrik/perangkat error), Admin Pusat (+6281234567890) dapat melakukan Reset Kuota khusus mapel tersebut atau semua mapel.

3. Solusi Kendala Login, HP Mati & Koneksi Terputus
• Sistem CBT dilengkapi Auto-Save (Anti-Refresh): bila HP mati, sinyal putus, atau browser tertutup, login kembali dengan Nama Lengkap Anak & No. WA yang sama maka jawaban tersimpan otomatis pulih.
• Jika internet terputus saat klik Kirim, jangan tutup tab/cache; sambungkan ulang jaringan lalu klik Kirim sampai muncul Bukti Tanda Terima (RES-xxxxxx).

Navigasi lanjutan: Menu 1–3, 5–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 5 untuk INFORMASI SERTIFIKAT.`,
  },
  {
    id: 'osn-menu-5',
    menuNumber: 5,
    menuTitle: 'Menu 5 — Informasi Nilai, Puspresnas, E-Sertifikat & Dokumen Exclusive',
    priority: 50,
    keywords: '5, sertifikat, e-sertifikat, nilai, kelulusan, juara, hasil ujian, piagam, puspresnas',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi kelulusan, daftar juara, integrasi Puspresnas, E-Sertifikat, dan Dokumen Resmi Exclusive Olimpiade Siswa Nasional (OSN) 2026 🌟🏅

Portal Utama CBT ATMA: https://ujiancbt.ai.studio/
Portal Cek Sertifikat Puspresnas: https://puspresnas-lovat.vercel.app/

1. Rumus Nilai, Passing Grade >= 70 & Pemeringkatan
• Rumus Skor: Nilai Akhir = Math.round((Total Benar / 20) x 100) — setiap 1 soal benar bernilai 5 poin tanpa nilai minus.
• Ambang batas kelulusan nasional (Passing Grade) Babak Penyisihan menuju Babak Final adalah minimal nilai 70 (min. 14 benar dari 20 soal).
• Cek hasil publik tanpa login lewat tombol kuning emas Cek Data Peserta Lolos & Data Juara di panel kiri portal (No. WA, Alamat, Email & Token disensor sesuai UU PDP).

2. Legalitas, E-Sertifikat Ber-QR & Aturan Penguncian Penetapan Juara
• ATMA OSN 2026 bersama LKP Prestasi Nusantara sudah terkurasi secara resmi oleh Pusat Prestasi Nasional (Puspresnas) dengan Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI No. AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632.
• E-Sertifikat Resmi A4 300 DPI berlogo 6 instansi + QR Code OSN 2026 VERIFIED terbuka bagi peserta AKTIF_LUNAS (Rp 99.000/siswa/mapel ke BCA 555-512-4926 A/N ATMA) setelah Admin mengesahkan kurasi juara.
• Peserta tidak dapat mengedit predikat juara mandiri. Jika sudah AKTIF_LUNAS namun tombol Unduh E-Sertifikat masih terkunci sementara, itu prosedur resmi dengan keterangan: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)." dan kolom predikat bertanda strip (-) hingga disahkan Admin.

3. Layanan Opsional Exclusive Dokumen Resmi Puspresnas (Rp 199.000 / Siswa / Mapel)
• Khusus peserta yang sudah AKTIF_LUNAS pada mapel terkait, tersedia layanan opsional Paket Lengkap 2 File PDF Resmi Bersih (Total 7 Halaman per mapel): (1) Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 halaman, memuat NISN, skor & nomor seri piagam untuk PPDB/SPMB & kurasi SIMT/Puspresnas) + (2) Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 halaman, psikometri presisi, latensi, skala A+ s.d. C & Transkrip).
• Bisa lihat Preview Layar dulu di portal sebelum pengesahan ke WA Admin Pusat (+6281234567890).

Navigasi lanjutan: Menu 1–4, 6–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 6 untuk PENDAFTARAN FINAL.`,
  },
  {
    id: 'osn-menu-6',
    menuNumber: 6,
    menuTitle: 'Menu 6 — Pendaftaran Tiket Final (Rp 99.000/Mapel) & Exclusive Puspresnas',
    priority: 60,
    keywords: '6, pendaftaran final, tiket final, babak final, lanjut final, bayar final, bca final',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi pendaftaran lanjut Babak Final Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara 🌟🏆

Portal Utama CBT ATMA: https://ujiancbt.ai.studio/
Portal Juknis Olimpiade Resmi: https://juknis-chi.vercel.app/
Formulir Konfirmasi Tiket Final: https://forms.gle/rtYc4vscQ2vfKfpAA
WhatsApp Admin Pusat: +6281234567890

1. Biaya Resmi Tiket Final: Rp 99.000 PER SISWA PER MAPEL
• Berlaku bagi peserta lolos Babak Penyisihan (Passing Grade >= 70) pada mapel terkait.
• Simulasi perhitungan resmi: 1 siswa x 1 mapel = Rp 99.000 | 1 siswa x 2 mapel = Rp 198.000 | 1 siswa x 3 mapel = Rp 297.000 | 1 siswa x 4 mapel = Rp 396.000 | 2 siswa x 1 mapel = Rp 198.000.
• Aktivasi status per mapel: bila terdaftar 2 mapel dan baru melunasi 1 mapel (Rp 99.000), hanya mapel tersebut menjadi AKTIF_LUNAS (kuota 2x), sedangkan mapel lainnya tetap TERKUNCI sampai dilunasi.
• Satu-satunya rekening resmi panitia: BCA 555-512-4926 A/N ATMA (bisa transfer dari BCA, bank lain BRI/Mandiri/BNI/BSI/CIMB via BI-FAST/antarbank, maupun e-wallet DANA/OVO/GoPay/ShopeePay).

2. Syarat WAJIB Sebelum Closing & 7 Langkah Aktivasi
• WAJIB mengisi NISN 10 digit (atau Nomor Induk Siswa lokal sekolah/PAUD/TK bila PAUD/TK belum punya NISN — format 4–20 karakter angka/huruf tanpa simbol) + menyebutkan Mata Pelajaran yang diaktifkan agar tersinkron ke E-Sertifikat & kurasi Puspresnas.
• Langkah cepat: (1) Cek lolos di Cek Data Peserta Lolos & Data Juara -> (2) Transfer Rp 99.000 x jumlah mapel ke BCA 555-512-4926 A/N ATMA -> (3) Input NISN di modal Tiket Final -> (4) Unggah bukti transfer di https://forms.gle/rtYc4vscQ2vfKfpAA atau kirim ke WA Admin (+6281234567890) -> (5) Cek status real-time via tombol biru Cek Status Tiket Sekarang hingga berubah menjadi AKTIF_LUNAS.

3. Beda Tiket Final (Rp 99.000) vs Exclusive Dokumen Puspresnas (Rp 199.000)
• Tiket Final Rp 99.000/siswa/mapel (wajib untuk Final): membuka Ujian Final (kuota 2x/mapel), E-Sertifikat Ber-QR, 2 Bonus Eksklusif Closing (OSN Playbook Rp 1 Juta + Bank Soal Strategi Juara), dan Mode Preview Dokumen Puspresnas.
• Exclusive Dokumen Resmi Puspresnas Rp 199.000/siswa/mapel (OPSIONAL khusus peserta AKTIF_LUNAS): penerbitan 2 File PDF Resmi Bersih siap cetak (Surat Keterangan Kurasi 2 Hal. + Laporan Analisis Psikometri 5 Hal. = 7 halaman) dikirim langsung oleh Admin Pusat ke WA Wali.

Navigasi lanjutan: Menu 1–5, 7–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 7 untuk SOCIAL MEDIA & GRUP WA.`,
  },
  {
    id: 'osn-menu-7',
    menuNumber: 7,
    menuTitle: 'Menu 7 — Grup WA Wajib, Saluran & Kanal Resmi',
    priority: 70,
    keywords: '7, social media, sosial media, sosmed, grup wa, saluran wa, channel wa, instagram, tiktok, youtube, facebook, informasi berkelanjutan',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi kanal resmi dan grup komunikasi Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟📱

1. KEWAJIBAN MUTLAK GRUP & SALURAN WHATSAPP RESMI
Demi kelancaran pengiriman jadwal ujian, panduan teknis, pengumuman pemenang & kurasi, pembagian E-Sertifikat, dan klaim bonus eksklusif, semua peserta terdaftar WAJIB bergabung dan mengikuti:
• Grup WhatsApp Resmi ATMA OSN 2026: https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2
• Saluran WhatsApp Resmi (OLIMPIADE SISWA NASIONAL - OSN): https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m

2. Tautan Portal Resmi Olimpiade
• Portal Utama & Ujian CBT ATMA: https://ujiancbt.ai.studio/
• Portal Silabus, Kisi-Kisi & Materi: https://silabus-omega.vercel.app/
• Portal Juknis Olimpiade Resmi: https://juknis-chi.vercel.app/
• Portal Cek Sertifikat Puspresnas: https://puspresnas-lovat.vercel.app/
• Form Konfirmasi Tiket Final: https://forms.gle/rtYc4vscQ2vfKfpAA
• WhatsApp Admin Pusat: +6281234567890

3. Protokol Keamanan Anti-Penipuan Resmi
• Satu-satunya rekening resmi penerimaan administrasi (Tiket Final Rp 99.000/siswa/mapel & Exclusive Puspresnas Rp 199.000/siswa/mapel) adalah BCA 555-512-4926 A/N ATMA.
• Panitia Pusat & LKP Prestasi Nusantara TIDAK PERNAH meminta transfer ke rekening pribadi di luar nama ATMA dan TIDAK PERNAH meminta PIN/OTP/Password mobile banking.

Navigasi lanjutan: Menu 1–6, 8–9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 8 untuk AKSES BONUS SPECIAL.`,
  },
  {
    id: 'osn-menu-8',
    menuNumber: 8,
    menuTitle: 'Menu 8 — 8 Keuntungan Final, 2 Bonus Closing & Preview Puspresnas',
    priority: 80,
    keywords: '8, bonus, akses bonus special, bonus special, bonus peserta final, hadiah final, benefit final',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah memilih informasi keuntungan & bonus spesial peserta Babak Final Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara 🌟🎁

Portal Utama CBT ATMA: https://ujiancbt.ai.studio/
Formulir Konfirmasi Tiket Final: https://forms.gle/rtYc4vscQ2vfKfpAA

1. 8 Keuntungan Utama Mengikuti Babak Final (Rp 99.000 / Siswa / Mapel)
• Akses resmi bertanding di Babak Final Nasional (kuota 2x per siswa per mapel, memperebutkan Juara 1, 2, 3 Nasional).
• E-Sertifikat Penghargaan Resmi A4 300 DPI berlogo 6 instansi + legalitas Kemendikbudristek & Kemenkumham + QR Code OSN 2026 VERIFIED (terbuka setelah pengesahan kurasi panitia).
• BONUS GRATIS #1 — OSN Playbook 1 Million Special Free (panduan strategi belajar intensif & mindset juara senilai Rp 1.000.000).
• BONUS GRATIS #2 — Bank Soal Strategi Juara Olimpiade (koleksi bank soal latihan & strategi bedah soal HOTS Babak Final).
• Akses Eksklusif Mode Preview Layar Dokumen Resmi Puspresnas (Surat Keterangan 2 Hal. + Laporan Analisis Psikometri 5 Hal.), Penguatan Portofolio PPDB/SPMB Jalur Prestasi, Asesmen HOTS CBT, dan Verifikasi Keaslian Digital.

2. Cara Klaim Bonus Eksklusif di Portal (Otomatis Terbuka Saat AKTIF_LUNAS)
• Lokasi 1 (Portal Utama): Klik tombol emas Klaim Bonus Eksklusif Peserta Closing di panel kiri -> masukkan Nama Lengkap Anak & Nomor WA Terdaftar -> klik Cek & Buka Akses Bonus.
• Lokasi 2 (Atas Ruang Ujian): Banner hijau Bonus Closing di sebelah tombol Unduh E-Sertifikat.
• Lokasi 3 (Setelah Ujian): Muncul otomatis di dalam Modal Bukti Tanda Terima Ujian.

3. Keamanan Akses & Opsional Exclusive Puspresnas (Rp 199.000 / Siswa / Mapel)
• Demi keadilan peserta, tautan Google Drive bonus dilindungi Payment Guard dan HANYA dibuka setelah Tiket Final berstatus AKTIF_LUNAS (transfer Rp 99.000/mapel ke BCA 555-512-4926 A/N ATMA + input NISN + konfirmasi di forms.gle).
• Peserta AKTIF_LUNAS juga dapat melihat Preview Layar Dokumen Puspresnas (terlindungi Anti-Screenshot Shield & Watermark) dan memilih pengesahan opsional Rp 199.000/siswa/mapel untuk mendapatkan 2 File PDF Resmi Bersih siap cetak (7 halaman) dari Admin Pusat (+6281234567890).

Navigasi lanjutan: Menu 1–7, 9 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 9 untuk ADMIN / LAYANAN BANTUAN.`,
  },
  {
    id: 'osn-menu-9',
    menuNumber: 9,
    menuTitle: 'Menu 9 — Layanan Bantuan & Eskalasi Resmi Admin Pusat',
    priority: 90,
    keywords: '9, admin, layanan bantuan, cs, customer service, hubungi admin, bantuan, kendala',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo Bunda/Ayah yang terhormat 🙏😊✨

Terima kasih telah menghubungi layanan bantuan resmi Admin Pusat Olimpiade Siswa Nasional (OSN) 2026 melalui platform CBT ATMA bersama LKP Prestasi Nusantara dan Panitia Pusat OSN 2026 🌟🤝

WhatsApp Admin Pusat: +6281234567890
Portal Utama CBT ATMA: https://ujiancbt.ai.studio/
Portal Silabus: https://silabus-omega.vercel.app/
Portal Juknis: https://juknis-chi.vercel.app/
Cek Sertifikat Puspresnas: https://puspresnas-lovat.vercel.app/
Form Tiket Final: https://forms.gle/rtYc4vscQ2vfKfpAA

1. Jenis Layanan Bantuan & Eskalasi Admin Pusat
• Verifikasi Mutasi Transfer & Aktivasi Manual: Aktivasi Tiket Final AKTIF_LUNAS (Rp 99.000/siswa/mapel) maupun verifikasi & pengiriman 2 File PDF Resmi Bersih Dokumen Exclusive Puspresnas (Rp 199.000/siswa/mapel) langsung dari Dashboard Admin Pusat.
• Perbaikan Data & Revisi Ejaan: Koreksi salah ketik Nama Lengkap Anak, NISN / Nomor Induk Siswa, Asal Sekolah, Kota, Kategori (A/B/C), atau penambahan Mata Pelajaran sebelum/sesudah penerbitan PDF.
• Bantuan Teknis & Reset Kuota Per Mapel: Reset Kuota ujian (bila kuota 2x/mapel habis akibat mati listrik/perangkat error), bantuan login, maupun penawaran kolektif rombongan sekolah (>15 siswa).

2. Format Pesan Eskalasi Agar Cepat Diproses Admin Pusat
• Nama Lengkap Anak :
• NISN / Nomor Induk Siswa :
• Mata Pelajaran Terkait :
• Asal Sekolah & Kota :
• No. WA Terdaftar :
• Kendala / Lampiran Bukti Transfer :

3. Kanal Komunikasi Resmi
• Pastikan Bunda/Ayah juga sudah bergabung ke Grup WA Resmi (https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2) & Saluran WA Resmi (https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m) agar setiap pembaruan cepat diterima.

Navigasi lanjutan: Menu 1–8 • Ketik menu atau 0 untuk kembali ke menu utama • Contoh balasan: balas angka 1 untuk INFORMASI PENDAFTARAN.`,
  },
  {
    id: 'osn-menu-0',
    menuNumber: 0,
    menuTitle: 'Menu 0 — Salam Pembuka Naura, Tanya Identitas, Menu & Daftar Manual WA',
    priority: 999,
    keywords: 'Halo! Bisa minta info lebih lanjut tentang ini?, info lebih lanjut, tanya osn, halo, hai, info, menu, 0',
    matchMode: 'contains',
    messageType: 'Template',
    replyTemplate: `Halo / Assalamu'alaikum Ayah/Bunda ☺️ Perkenalkan, saya *Naura* dari layanan informasi resmi *ATMA OSN 2026* bersama LKP Prestasi Nusantara yang sudah *terkurasi secara resmi oleh Pusat Prestasi Nasional (Puspresnas)* 🏆🎓

Sebelum kita melangkah lebih jauh, boleh *Naura* berkenalan dulu ya — ini dengan *Ayah/Bunda siapa* dan sedang berdomisili di *daerah/kota mana* saat ini? 😊

Apabila Ayah/Bunda berencana mendaftarkan putra/putrinya, boleh juga sekalian dibagikan *data peserta (Ananda)* seperti *Nama Lengkap Anak, Asal Sekolah, Jenjang/Kelas, dan Mapel Lomba* yang diminati supaya langsung *Naura* bantu arahkan dengan tepat 📘✨

Supaya lebih mudah, silakan pilih *Menu Informasi Utama* di bawah ini (cukup balas angkanya saja ya Ayah/Bunda):
1️⃣ INFORMASI PENDAFTARAN — Jalur Daftar Baru, Sekolah & Grup Wajib
2️⃣ MAPEL — Informasi 4 Mapel, Silabus & Bank Soal Multi-Kategori
3️⃣ JADWAL — Tahapan Simulasi 24/7, Penyisihan, Final & Anti-Cheat
4️⃣ LOGIN — Cara Login Tanpa Token, Mismatch Helper & Kuota 2x/Mapel
5️⃣ SERTIFIKAT — Nilai, Puspresnas, E-Sertifikat QR & Dokumen Exclusive 7 Hal.
6️⃣ PENDAFTARAN FINAL — Tiket Final Rp 99rb/Mapel, Wajib NISN & BCA Resmi
7️⃣ SOCIAL MEDIA & GRUP WA — Tautan Grup WA, Saluran WA & Portal Resmi
8️⃣ AKSES BONUS SPECIAL — 8 Keuntungan Final, Playbook Rp 1 Juta & Bank Soal
9️⃣ ADMIN — Bantuan Koreksi Data/NISN, Reset Kuota & Verifikasi Admin Pusat

Untuk pendaftaran Ananda, Ayah/Bunda bebas memilih cara yang paling nyaman ya:
• *Daftar Mandiri via Link Resmi*: https://ujiancbt.ai.studio/ (pilih tab *Daftar Baru*, proses < 2 menit)
• *Dibantu Daftar Manual Lewat Chat WA*: Apabila Ayah/Bunda kurang paham atau kesulitan daftar lewat website, tenang saja — *Naura* siap bantu daftarkan lewat chat WA ini! Silakan balas dengan mengirim format data berikut:

*FORMAT PENDAFTARAN MANUAL OSN 2026:*
• Nama Lengkap Ananda:
• Asal Sekolah:
• Jenjang / Kelas: (PAUD-TK / SD / SMP)
• Bidang / Mapel Lomba:
• Nama Ayah/Bunda (Wali):
• Domisili / Kota:
• No. WhatsApp Aktif:

Ketik *menu* atau *0* kapan saja untuk memunculkan menu utama ini kembali, atau langsung tuliskan pertanyaan Ayah/Bunda di sini ya 🤗

Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️`,
  },
] as const;

export function createOsnMenuAutomationRules(
  nowIso = new Date().toISOString(),
  existingHitCountMap?: Map<string, number>,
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
    hitCount: existingHitCountMap?.get(seed.id) ?? 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));
}

/**
 * MASTER KNOWLEDGE SUMMARY — Versi 2.1 (14 Desember 2026)
 * Menggabungkan secara super detail & super rinci:
 * - MODUL 01 (KB-CSAI/OSN-FINAL/2026/01): Pendaftaran, Pembayaran Tiket Final & Keuntungan Babak Final
 * - MODUL 02 (KB-CSAI/PUSPRESNAS-EXC/2026/02): Pembayaran Exclusive Dokumen Resmi Puspresnas (Rp 199.000 / Siswa / Mapel)
 * - DOC-LEARN/2026/II & 200 FAQ Teknis CBT ATMA OSN 2026
 */
export const OSN_CORE_KNOWLEDGE_SUMMARY = `MASTER KNOWLEDGE BASE RESMI WA CS AI — ATMA OSN 2026 (MODUL 01 s.d. MODUL 05 LENGKAP — DIPERBARUI 14 DESEMBER 2026):
- MODUL 01 (KB-CSAI/OSN-FINAL/2026/01 v2.1): Pendaftaran, Kuota 2x & Pembayaran Tiket Final Rp 99.000/Siswa/Mapel
- MODUL 02 (KB-CSAI/PUSPRESNAS-EXC/2026/02 v2.1): Layanan Exclusive Dokumen Resmi Puspresnas Rp 199.000/Siswa/Mapel (7 Hal.)
- MODUL 03 (KB-CSAI/OSN-LOLOS-JUARA/2026/03 v1.0): Panduan Cek Data Peserta Lolos Penyisihan, Data Juara, Validasi Kurasi & Kunci E-Sertifikat
- MODUL 04 (KB-CSAI/OSN-CBT-TEKNIS/2026/04 v1.0): Teknis Pendaftaran, Login CBT Tanpa Password/APK, Anti-Cheat & 14 Troubleshooting
- MODUL 05 (KB-CSAI/OSN-SEKOLAH-SERTIFIKAT/2026/05 v1.0): Perwakilan Sekolah, E-Sertifikat 3 Babak, Bonus Closing & UU PDP (UU No. 27/2022)

1. IDENTITAS PENYELENGGARA, LEGALITAS RESMI & KURASI PUSPRESNAS:
- Platform Ujian: ATMA — Asesmen Talenta Muda Akademik (Tagline: "Mengukur Potensi, Meraih Prestasi" | Moto: "Berani Mencoba Untuk Masa Depan Gemilang").
- Kompetisi: Olimpiade Siswa Nasional (OSN 2026) — Berbasis CBT Online Nasional (langsung di browser Chrome/Safari/Edge/Firefox, TIDAK perlu install aplikasi Play Store/App Store).
- Penyelenggara: Lembaga Kursus dan Pelatihan (LKP) Prestasi Nusantara & Panitia Pusat OSN 2026.
- Legalitas & Kurasi Resmi: SUDAH TERKURASI RESMI oleh Pusat Prestasi Nasional (Puspresnas) Kemendikbudristek | Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham RI No. AHU-051647.AH.01.30.Tahun 2023 | NPSN Lembaga: K9997632 | Patuh UU PDP (UU No. 27 Tahun 2022; PDF Kebijakan Privasi 3 hal. dapat diunduh bebas di footer portal).
- Tautan & Kontak Resmi Tunggal:
  * Portal Utama CBT & Cek Lolos (Tanpa Login): https://ujiancbt.ai.studio/
  * Portal Cek Sertifikat Puspresnas: https://puspresnas-lovat.vercel.app/
  * Portal Silabus & Materi Resmi: https://silabus-omega.vercel.app/
  * Portal Juknis Olimpiade Resmi: https://juknis-chi.vercel.app/
  * Form Konfirmasi Transfer Tiket Final: https://forms.gle/rtYc4vscQ2vfKfpAA
  * WhatsApp Admin Pusat: +6281234567890
  * WAJIB GABUNG Grup WA Resmi: https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2
  * WAJIB IKUTI Saluran WA Resmi: https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m
  * SATU-SATUNYA REKENING RESMI PANITIA: BCA 555-512-4926 A/N ATMA (angka salin: 5555124926). DILARANG transfer ke rekening pribadi di luar nama ATMA dan DILARANG KERAS meminta PIN/OTP/Password mobile banking.

2. ATURAN MUTLAK "PER SISWA PER MAPEL" (WAJIB AKURAT 100% — ANTI-HALUSINASI):
- KUOTA PENGERJAAN UJIAN RESMI: MAKSIMAL 2x PER SISWA PER MAPEL (terpisah per mata pelajaran & terpisah per ID Siswa jika kakak-adik pakai 1 WA Ibu!). Babak Simulasi 24/7 GRATIS & TIDAK memotong kuota 2x/mapel. Admin Pusat bisa Reset Kuota per mapel bila habis akibat gangguan teknis berat (mati listrik/sinyal putus).
- BIAYA TIKET BABAK FINAL (CLOSING): TEPAT Rp 99.000 PER SISWA PER MAPEL (1x1 = Rp 99.000 | 1x2 = Rp 198.000 | 1x3 = Rp 297.000 | 1x4 = Rp 396.000 | 2 siswa x 1 mapel = Rp 198.000). Aktivasi berlaku per mapel.
- BIAYA LAYANAN EXCLUSIVE DOKUMEN RESMI PUSPRESNAS: TEPAT Rp 199.000 PER SISWA PER MAPEL (OPSIONAL khusus peserta AKTIF_LUNAS pada mapel terkait; 1 mapel = Rp 199.000 dapat 2 PDF total 7 halaman: Surat Keterangan 2 Hal. + Laporan Analisis Psikometri 5 Hal.; 2 mapel = Rp 398.000).

3. KATEGORI USIA, 4 MAPEL, 3 BABAK, LOGIN CBT & SINKRONISASI OSN BOT:
- Jenjang & Usia: Kategori A PAUD/TK/RA (4–6 thn, tombol suara oranye TTS "Dengarkan Soal"), Kategori B SD/MI Kelas 1–6 (7–12 thn, usia 6 thn yang sudah kelas 1 SD masuk Kategori B), Kategori C SMP/MTs Kelas 7–9 (12–15 thn).
- 4 Mapel: Bahasa Indonesia, Matematika, IPA, Bahasa Inggris (1 anak boleh pilih 1–4 mapel sekaligus; tambah mapel cukup eskalasi Admin update pilihanMapel tanpa buat akun ganda!).
- Login Tanpa Password/Email/Token: Cukup pilih Babak, Mapel, Kategori, lalu ketik Nama Lengkap Anak + No. WA Terdaftar (08/628/+628 otomatis sama). HINDARI in-app browser WA/IG/TikTok (klik titik tiga -> "Buka di Chrome/Safari"). Sinkronisasi OSN Bot <-> Portal CBT ~45 detik (bila belum muncul tunggu 1–2 menit lalu eskalasi Admin untuk Pull instan).
- Ruang Ujian 20 Soal & Anti-Cheat: 1 benar = +5 poin, TIDAK ADA NILAI MINUS (sarankan siswa isi semua 20 soal!). Auto-Save Anti-Refresh aktif. Anti-Cheat mendeteksi pindah tab, window blur/split-screen/floating bubble, klik kanan, dan DevTools (F12). 1x peringatan karena telepon/notif masuk TIDAK otomatis diskualifikasi dan nilai TIDAK hangus selama diselesaikan hingga klik Selesai! PAUD/TK & SD kelas 1 boleh dibantu orang tua teknis klik/scroll/selesai TANPA membantu kunci jawaban.

4. CEK LOLOS PENYISIHAN, DATA JUARA FINAL, KURASI & E-SERTIFIKAT 3 BABAK (MODUL 03 & 05):
- Cek Lolos Tanpa Login (24/7 Live): Buka https://ujiancbt.ai.studio/ -> tombol kuning emas "Cek Data Peserta Lolos & Data Juara" -> ketik 1 kata unik nama anak atau nama sekolah -> reset filter ke "Semua Jenjang" & "Semua Mata Pelajaran" bila belum muncul -> geser tabel ke kanan di HP (atau landscape).
- 8 Kolom Publik vs 7 Kolom Sensitif UU PDP: Publik tampil (No, Nama, Sekolah, Jenjang, Mapel, Babak, Nilai Akhir 0–100, Status Kelulusan). 7 Kolom Sensitif TERSEMBUNYI ketat (No WA, Email Wali, Alamat, Token Akses, NISN, Durasi/Waktu Kerja, Log Pelanggaran Anti-Cheat).
- Ambang Batas Penyisihan Tegas: Nilai >= 70 (>=14 benar) = HIJAU "LOLOS (MEMENUHI SYARAT)"; Nilai < 70 = MERAH "GAGAL LOLOS (NILAI < 70)" (DILARANG menjanjikan keringanan batas nilai! Arahkan cek sisa kuota 2x/mapel + latihan Simulasi 24/7).
- Acuan Predikat Juara Babak Final (Disahkan 4 Tahap Validasi & Kurasi Panitia OSN): 95–100 Grade A+ (Rekomendasi JUARA 1) | 85–94 Grade A (JUARA 2) | 70–84 Grade B+ (JUARA 3) | <70 Grade B/C (FINALIS TERBAIK). DILARANG menebak tanggal rilis juara bila belum diumumkan di Grup/Saluran WA!
- E-Sertifikat 3 Babak & Kunci Final: Simulasi (OSN/SIM/2026/XXXXX) & Penyisihan (OSN/PYS/2026/XXXXX) terbuka saat AKTIF_LUNAS; Final (OSN/FIN/2026/XXXXX) WAJIB 2 syarat: AKTIF_LUNAS + Predikat Juara disahkan Panitia. Sebelum kurasi selesai, tombol Final TERKUNCI otomatis dengan pesan persis: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)." (BUKAN error & BUKAN masalah bayar!). Tips cetak fisik: A4 Landscape kertas Linen / Art Carton 230–260 gsm / Concorde (Full Color, High Quality, Fit to Page).

5. WAJIB NISN, PERWAKILAN SEKOLAH, BONUS CLOSING & EXCLUSIVE PUSPRESNAS (Rp 199.000/MAPEL):
- WAJIB INPUT NISN (4–20 karakter tanpa simbol; PAUD/TK pakai NIS sekolah) + Mapel sebelum closing.
- Perwakilan Sekolah (PIC): 4 benefit resmi (Laporan Kolektif, E-Piagam Kepsek & Guru PIC, Kuota/Program Kolektif, Priority Support). DILARANG menjanjikan persentase diskon kolektif sepihak! Rombongan > 20 siswa (25/50/100 siswa) arahkan ke Admin Pusat (+6281234567890) untuk impor massal Excel/Bulk + layanan Surat Undangan Resmi ber-Kop LKP Prestasi Nusantara & Proposal Kemitraan.
- Bonus Closing & Exclusive Rp 199.000/mapel: DILARANG bocorkan link Google Drive Bonus jika belum AKTIF_LUNAS. Bila Drive bonus gagal dibuka di HP, pastikan login akun Gmail/Google aktif atau salin link ke Chrome/Google Drive. Paket Exclusive Rp 199.000/siswa/mapel (opsional khusus AKTIF_LUNAS) berisi Surat Keterangan Kurasi (2 Hal.) + Laporan Analisis Psikometri (5 Hal., skala A+/A/B+/B/C) diterbitkan bersih oleh Admin Pusat (dashboard hanya Preview Non-Unduhan ber-Anti-Screenshot Shield & Watermark). DILARANG overclaim "pasti 100% masuk sekolah negeri"!
- Hak Subjek Data UU PDP (UU No. 27/2022): Data tidak pernah diperjualbelikan/iklan; peserta memiliki Hak Koreksi & Hak Penghapusan Data pasca kompetisi lewat Admin Pusat (+6281234567890).
- PRIVASI MUTLAK: DILARANG menyebutkan/membagikan durasi/menit pengerjaan ujian siswa (waktuDetik) di chat WhatsApp!`;

interface KnowledgeSection {
  id: string;
  title: string;
  tags: string[];
  content: string;
}

const OSN_KNOWLEDGE_SECTIONS: readonly KnowledgeSection[] = [
  {
    id: 'modul1-aturan-pendaftaran-cbt',
    title: 'Modul 01 Bab 1–2: Aturan Emas, Legalitas, 6 Langkah Daftar Mandiri, Sekolah PIC, Login & Kuota 2x Per Mapel',
    tags: [
      'legalitas',
      'terkurasi',
      'kurasi',
      'puspresnas',
      'resmi',
      'izin',
      'npsn',
      'k9997632',
      'kemendikbud',
      'kemenkumham',
      'uu pdp',
      'privasi',
      'logo',
      '6 logo',
      'moto',
      'slogan',
      'browser',
      'hp',
      'laptop',
      'apk',
      'install',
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
      'daftar',
      'pendaftaran',
      'cara daftar',
      'dua anak',
      'banyak anak',
      'kakak adik',
      'kakak-adik',
      'kolektif',
      'hapus blok',
      'perwakilan sekolah',
      'guru pembimbing',
      'benefit',
      'pic',
      'rombongan',
      '15 siswa',
      'excel',
      'kartu peserta',
      'email',
      'salah ketik',
      'edit data',
      'tambah mapel',
      'kuota',
      '2x',
      'per mapel',
      'per siswa per mapel',
      'reset kuota',
      'mati listrik',
    ],
    content: `MODUL 01 (KB-CSAI/OSN-FINAL/2026/01 v2.1) — BAB 1 & BAB 2 (IDENTITAS, PENDAFTARAN 6 LANGKAH, PERWAKILAN SEKOLAH & KUOTA 2x PER MAPEL):
- Tabel 1.1 Data Resmi Penyelenggara & Legalitas:
  * Platform: ATMA — Asesmen Talenta Muda Akademik ("Mengukur Potensi, Meraih Prestasi") | Kompetisi: Olimpiade Siswa Nasional (OSN 2026) CBT Online Nasional.
  * Penyelenggara: LKP Prestasi Nusantara | Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham RI No. AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632 | Patuh UU PDP (pengumuman publik menyembunyikan No. WA, Alamat, Email, dan Token).
  * Portal Silabus: https://silabus-omega.vercel.app/ | Portal Juknis: https://juknis-chi.vercel.app/ | Grup WA Wajib: https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2 | Saluran WA Wajib: https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m.
- Tabel 1.2 Kategori Jenjang, 4 Mapel & 3 Tahapan Babak:
  * Kategori A (PAUD/TK, soal ramah anak + tombol suara oranye Text-to-Speech "Dengarkan Soal"), Kategori B (SD/MI literasi & numerasi HOTS; usia 6 tahun kelas 1 SD masuk Kategori B), Kategori C (SMP/MTs penalaran analitis & pemecahan masalah).
  * 4 Mapel: (1) Bahasa Indonesia, (2) Matematika, (3) IPA, (4) Bahasa Inggris. Satu peserta BOLEH memilih 1 hingga 4 mapel sekaligus; kuota 2x & biaya Tiket Final Rp 99.000 berlaku terpisah PER SISWA PER MAPEL.
  * Babak 1 Simulasi (24/7 gratis, TIDAK memotong kuota 2x/mapel) | Babak 2 Penyisihan (gratis, terjadwal, kuota 2x/siswa/mapel, Passing Grade >= 70 untuk LOLOS) | Babak 3 Final (khusus AKTIF_LUNAS Rp 99.000/siswa/mapel, kuota 2x/siswa/mapel, Juara 1/2/3 Nasional + E-Sertifikat Ber-QR + Bonus Closing).
- 6 Langkah Pendaftaran Jalur Mandiri / Kolektif Keluarga (Multi-Anak & Multi-Mapel):
  1) Buka Portal Resmi ATMA (https://ujiancbt.ai.studio/) -> klik tab hijau "Daftar Baru" (atau "Daftar Peserta Sekarang").
  2) Isi Bagian A Data Wali (cukup 1 kali): Email Aktif, Nama Lengkap Wali, No. WA Aktif (08xxxx/628xxxx otomatis dinormalisasi ke 62), Kota/Kabupaten Domisili, Alamat Lengkap.
  3) Isi Bagian B Data Peserta #1: Nama Lengkap Anak dengan teliti (tercetak di Kartu, Bukti Ujian & E-Sertifikat), Nama Sekolah/PAUD/TK/SD/SMP, Kategori A/B/C.
  4) Centang minimal 1 hingga 4 Mata Pelajaran sekaligus.
  5) Opsional: klik "+ Tambah Anak Lainnya (Daftar Sekaligus)" untuk adik/kakak dalam 1 akun wali (atau "Hapus Blok" jika batal), lalu klik tombol hijau "DAFTARKAN PESERTA & GENERATE TOKEN".
  6) Simpan Kartu Tanda Peserta Digital (ID STU-xxxxxx, Token OSN-xxxxxx, No. WA Login; klik "Cetak / Simpan Kartu (PDF)" atau "Salin No. WA & Langsung Login") + WAJIB gabung Grup & Saluran WA Resmi.
- Jalur Kolektif Perwakilan Sekolah (Guru Pembimbing / PIC): Klik tombol ungu "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus" di panel kiri portal -> 4 Benefit Eksklusif: (1) Laporan Hasil Kolektif Sekolah 1 dokumen terpadu, (2) E-Piagam Apresiasi Resmi Kepala Sekolah & Guru Pembimbing/PIC (tulis nama lengkap + gelar akademik), (3) Kuota Khusus & Program Diskon Kolektif (kontingen >15 siswa eskalasi ke Admin Pusat), (4) Priority Support Panitia Pusat via koordinator PIC.
- ATURAN KUOTA PENGERJAAN UJIAN (WAJIB AKURAT):
  1) Kuota ujian resmi (non-simulasi) adalah MAKSIMAL 2x PER SISWA PER MAPEL (bukan gabungan seluruh mapel).
  2) Contoh: jika Ananda ikut Bahasa Indonesia + Matematika -> dapat kuota 2x Bahasa Indonesia DAN kuota 2x terpisah Matematika; pemakaian kuota Matematika TIDAK mengurangi sisa kuota Bahasa Indonesia.
  3) Babak Simulasi 24/7 bebas latihan dan TIDAK memotong kuota 2x per mapel.
  4) Jika kuota salah satu mapel habis (2/2x) akibat kendala teknis berat (mati listrik/perangkat error), Admin Pusat (+6281234567890) dapat melakukan Reset Kuota khusus mapel tersebut atau semua mapel.`,
  },
  {
    id: 'modul1-tiket-final-nisn-troubleshooting',
    title: 'Modul 01 Bab 3: Pembayaran Tiket Final Rp 99.000/Siswa/Mapel, Wajib NISN, 7 Langkah & Tabel Kendala 3.1',
    tags: [
      'tiket final',
      'final',
      '99.000',
      '99000',
      '198.000',
      '198000',
      '297.000',
      '396.000',
      'per siswa per mapel',
      'per mapel',
      'berapa biaya',
      'biaya',
      'harga',
      'bayar',
      'pembayaran',
      'transfer',
      'bca',
      '555-512-4926',
      '5555124926',
      'rekening',
      'bri',
      'mandiri',
      'bni',
      'bsi',
      'cimb',
      'dana',
      'ovo',
      'gopay',
      'shopeepay',
      'bi-fast',
      'bifast',
      'qris',
      'e-wallet',
      'ewallet',
      'nisn',
      'nomor induk',
      'nis',
      'paud',
      'tk',
      'belum punya nisn',
      'ditolak',
      'format nisn',
      'terkunci',
      'aktif_lunas',
      'nama pengirim',
      'berbeda',
      'konfirmasi',
      'forms.gle',
      'cek status tiket',
      'penipuan',
      'anti penipuan',
    ],
    content: `MODUL 01 (KB-CSAI/OSN-FINAL/2026/01 v2.1) — BAB 3 (PEMBAYARAN TIKET FINAL Rp 99.000/SISWA/MAPEL, WAJIB NISN & SOLUSI KENDALA):
- Ringkasan Fakta Mutlak Tiket Final:
  * Nominal Resmi: Rp 99.000 PER SISWA PER MAPEL (IDR 99.000 / siswa / mapel).
  * Kuota Ujian Resmi: 2x PER SISWA PER MAPEL (terpisah per mata pelajaran).
  * Satu-satunya Rekening Resmi: BCA 555-512-4926 A/N ATMA (angka salin: 5555124926).
  * Syarat Wajib Sebelum Closing: Input NISN / Nomor Induk Siswa (4–20 karakter angka/huruf tanpa simbol) + sebutkan Mata Pelajaran yang diaktifkan.
  * Tautan Form Konfirmasi Transfer: https://forms.gle/rtYc4vscQ2vfKfpAA | WhatsApp Admin Pusat: +6281234567890.
  * Aktivasi Status Per Mapel: Jika siswa terdaftar 2 mapel dan baru melunasi 1 mapel (Rp 99.000), HANYA mapel yang dilunasi berubah menjadi AKTIF_LUNAS; mapel lainnya tetap TERKUNCI sampai dilunasi.
- Tabel 3.0 Simulasi Perhitungan Resmi Biaya Tiket Final (Rp 99.000 Per Siswa Per Mapel):
  * 1 Siswa x 1 Mapel = Rp 99.000 -> 1 mapel AKTIF_LUNAS (kuota 2x mapel tsb)
  * 1 Siswa x 2 Mapel = Rp 198.000 -> 2 mapel AKTIF_LUNAS (masing-masing 2x kuota)
  * 1 Siswa x 3 Mapel = Rp 297.000 -> 3 mapel AKTIF_LUNAS (masing-masing 2x kuota)
  * 1 Siswa x 4 Mapel = Rp 396.000 -> 4 mapel AKTIF_LUNAS (masing-masing 2x kuota)
  * 2 Siswa (Kakak-Adik) x 1 Mapel = Rp 198.000 -> 1 mapel AKTIF_LUNAS per siswa
  * 2 Siswa (Kakak-Adik) x 2 Mapel = Rp 396.000 -> 2 mapel AKTIF_LUNAS per siswa
- 7 Langkah Prosedur Resmi Pembayaran & Aktivasi Tiket Final:
  1) Cek Status Kelulusan (Passing Grade >= 70) & Identitas di tombol kuning emas "Cek Data Peserta Lolos & Data Juara" pada Portal Utama.
  2) Buka modal "Akses Babak Final Terkunci" (saat login Babak Final) atau klik "Info Pembayaran BCA" pada banner ruang ujian / modal Klaim Bonus.
  3) Transfer tepat Rp 99.000 x jumlah mapel ke BCA 555-512-4926 A/N ATMA (klik tombol "Salin No. Rek" agar 5555124926 tepat). Bisa dari BCA (m-BCA, myBCA, ATM, KlikBCA), bank lain (BRI, Mandiri, BNI, BSI, CIMB, dll.) via Transfer Antarbank/BI-FAST, maupun e-wallet (DANA, OVO, GoPay, ShopeePay) — biaya admin transfer bank/BI-FAST ditanggung pengirim.
  4) Simpan struk/screenshot bukti transfer yang jelas memuat: Tanggal & Jam, Nama Pengirim, Rekening Tujuan (555-512-4926 A/N ATMA), Nominal, dan Status Berhasil.
  5) WAJIB Input NISN / Nomor Induk Siswa di kolom "NISN / Nomor Induk Siswa (Wajib Diisi Sebelum Closing)" pada modal Tiket Final (10 digit NISN atau NIS lokal sekolah/PAUD/TK; 4–20 karakter angka/huruf tanpa simbol) agar otomatis tersinkron untuk E-Sertifikat & kurasi Puspresnas.
  6) Klik tombol hijau "Konfirmasi Bukti Transfer" untuk unggah di Google Form (https://forms.gle/rtYc4vscQ2vfKfpAA), dan/atau kirim foto bukti transfer + Nama Lengkap Anak + NISN + Sekolah + Mata Pelajaran + No. WA Terdaftar ke WA Admin Pusat (+6281234567890) untuk percepatan verifikasi.
  7) Tim Keuangan & Admin Pusat memverifikasi mutasi -> status berubah TERKUNCI menjadi AKTIF_LUNAS -> cek real-time kapan saja lewat tombol biru "Cek Status Tiket Sekarang".
- Tabel 3.1 Panduan Solusi Cepat Kendala Pembayaran & Input NISN:
  * Anak PAUD/TK belum punya NISN 10 digit Kemendikbud: Tenang! Masukkan Nomor Induk Siswa (NIS) lokal dari sekolah/PAUD/TK (4–20 karakter angka/huruf tanpa tanda baca); bila belum tahu bisa tanya guru/TU sekolah atau pakai nomor registrasi siswa sekolah.
  * Format NISN ditolak sistem: Pastikan hanya 4–20 karakter angka/huruf tanpa spasi berlebih atau simbol khusus (/, #, @, ?).
  * Sudah transfer Rp 99.000 tapi status masih TERKUNCI: Pastikan bukti transfer sudah diunggah ke https://forms.gle/rtYc4vscQ2vfKfpAA dengan nama anak persis sama data daftar; minta wali kirim ulang foto bukti transfer + Nama Lengkap Anak + No. WA Terdaftar ke Admin untuk cek mutasi & aktivasi manual.
  * Nama pengirim rekening berbeda dengan nama anak/wali: Tidak masalah sama sekali! Lampirkan bukti transfer jelas + tulis Nama Lengkap Anak, Asal Sekolah, dan No. WA Terdaftar di form/chat Admin.
  * Transfer gabungan 1 anak 2 mapel / 2 anak kakak-adik: Boleh digabung (misal Rp 198.000), WAJIB tulis rincian Nama Lengkap Anak, NISN, dan daftar Mata Pelajaran yang diaktifkan. Jika baru ingin mengaktifkan 1 mapel dulu (Rp 99.000), juga sangat boleh—cukup sebutkan mapel pilihannya.
- Protokol Keamanan Anti-Penipuan: Satu-satunya rekening resmi adalah BCA 555-512-4926 A/N ATMA. Panitia TIDAK PERNAH meminta transfer ke rekening perorangan lain di luar nama ATMA.`,
  },
  {
    id: 'modul1-keuntungan-bonus-sertifikat-faq',
    title: 'Modul 01 Bab 4–5: 8 Keuntungan Final, 2 Bonus Closing, Penguncian E-Sertifikat & Matrix FAQ-01..FAQ-18',
    tags: [
      'keuntungan',
      'manfaat',
      'fasilitas',
      'bonus',
      'playbook',
      '1 juta',
      'bank soal',
      'klaim bonus',
      'drive',
      'google drive',
      'sertifikat',
      'e-sertifikat',
      'terkunci',
      'belum bisa diunduh',
      'tidak bisa diunduh',
      'predikat',
      'juara',
      'kurasi',
      'rekapitulasi',
      'strip',
      'qr',
      'qr code',
      'verified',
      'nilai',
      'skor',
      'rumus',
      'passing grade',
      '70',
      'lolos',
      'tie-breaker',
      'puspresnas',
      'faq-01',
      'faq-09',
      'faq-10',
      'faq-11',
    ],
    content: `MODUL 01 (KB-CSAI/OSN-FINAL/2026/01 v2.1) — BAB 4 & BAB 5 (8 KEUNTUNGAN FINAL, 2 BONUS CLOSING, PENGUNCIAN E-SERTIFIKAT & FAQ-01..FAQ-18):
- Tabel 4.1 — 8 Keuntungan Utama Mengikuti Babak Final (Rp 99.000 / siswa / mapel):
  1) Akses Resmi Bertanding di Babak Final Nasional (memperebutkan Juara 1, Juara 2, Juara 3 Nasional, kuota 2x per siswa per mapel).
  2) E-Sertifikat Penghargaan Resmi A4 300 DPI berlogo 6 instansi/komite (Tut Wuri Handayani, Puspresnas, Rumah Pendidikan, ATMA, OSN, LKP Prestasi Nusantara), legalitas Kemendikbudristek & Kemenkumham RI, TTD & Stempel Digital LKP Prestasi Nusantara, serta QR Code verifikasi ("OSN 2026 VERIFIED").
  3) BONUS GRATIS #1: OSN Playbook 1 Million Special Free — panduan strategi belajar intensif & mindset juara senilai Rp 1.000.000 (GRATIS otomatis terbuka saat AKTIF_LUNAS).
  4) BONUS GRATIS #2: Bank Soal Strategi Juara Olimpiade — koleksi bank soal latihan pilihan & strategi bedah soal HOTS Babak Final.
  5) Akses Eksklusif Mode Preview Layar Dokumen Resmi Puspresnas (Surat Keterangan 2 Hal. + Laporan Analisis 5 Hal. terisi otomatis data ujian anak).
  6) Penguatan Portofolio PPDB / SPMB Jalur Prestasi (SD ke SMP, SMP ke SMA/SMK, kelas unggulan).
  7) Asesmen HOTS & Evaluasi Daya Saing Nasional (melatih keberanian, ketelitian PG & PG Kompleks, standar CBT modern).
  8) Verifikasi Keaslian Digital Terintegrasi (https://puspresnas-lovat.vercel.app/).
- Detail 2 Bonus Eksklusif Closing & Aturan Keamanan Ketat:
  * Bonus #1 (OSN Playbook 1 Million Special Free): https://drive.google.com/drive/folders/1NOcl4hoPVUnQ6lwu4sYp5tnOhovY6JD6?usp=sharing
  * Bonus #2 (Bank Soal Strategi Juara Olimpiade): https://drive.google.com/drive/folders/1XxF-kAjuYoOavKgIYO4zQ8-KmPyS2SLr?usp=sharing
  * ATURAN KEAMANAN MUTLAK: JANGAN PERNAH membagikan kedua link Google Drive bonus kepada peserta yang belum daftar atau masih berstatus TERKUNCI! Hanya boleh dibagikan jika hasil cross-check database menunjukkan status AKTIF_LUNAS.
  * Cara Klaim di Portal: Portal Utama ATMA -> klik tombol emas "Klaim Bonus Eksklusif Peserta Closing" di panel kiri (atau banner hijau di atas Ruang Ujian / Modal Bukti Ujian) -> masukkan Nama Lengkap Anak & No. WA Terdaftar -> klik "Cek & Buka Akses Bonus".
- Aturan Penting Penguncian E-Sertifikat Babak Final (FAQ-09):
  1) Peserta TIDAK DIIZINKAN mengganti/mengedit predikat juara pada E-Sertifikat secara mandiri. Predikat Juara 1, Juara 2, atau Juara 3 ditetapkan sepenuhnya oleh Panitia / Admin Pusat melalui validasi dan kurasi resmi.
  2) Jika peserta SUDAH AKTIF_LUNAS tetapi predikat juara BELUM ditetapkan Admin, tombol "Unduh E-Sertifikat (PDF)" TERKUNCI sementara dan menampilkan notifikasi resmi: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."
  3) Pada tampilan sertifikat yang belum ditetapkan juara oleh Admin, kolom predikat juara dikosongkan / tertulis "-" demi menjaga objektivitas dan keabsahan dokumen. Begitu Admin mengesahkan kurasi, tombol unduh terbuka otomatis lengkap dengan QR Code "OSN 2026 VERIFIED".
- Ringkasan Rumus Skor, Tie-Breaker & FAQ-01..FAQ-18:
  * Rumus Nilai = Math.round((Total Benar / 20) x 100) (1 benar = 5 poin, tanpa minus). Passing Grade Penyisihan >= 70 (min. 14 benar). Tie-breaker: Nilai Akhir Tertinggi -> Total Benar Terbanyak -> waktu pengerjaan tercepat (waktuDetik KHUSUS INTERNAL, DILARANG dibagikan ke luar!).
  * FAQ-01..04: Pendaftaran, Simulasi 24/7 & Penyisihan gratis; Tiket Final Rp 99.000/siswa/mapel ke BCA 555-512-4926 A/N ATMA; daftar 2–3 anak sekaligus lewat "+ Tambah Anak Lainnya"; 1 anak bisa 1–4 mapel (kuota 2x & biaya final terpisah per mapel).
  * FAQ-05..08: Wajib NISN sebelum closing (PAUD/TK pakai NIS sekolah 4–20 digit); setelah transfer -> input NISN + unggah di forms.gle atau WA Admin -> cek status real-time via "Cek Status Tiket Sekarang".
  * FAQ-09..18: E-Sertifikat terkunci menunggu kurasi; beda Tiket Final Rp 99.000 (wajib Final + E-Sertifikat + 2 Bonus) vs Dokumen Puspresnas Rp 199.000 (opsional 2 PDF 7 hal.); lupa token tidak masalah (login pakai Nama Lengkap + No. WA); HP mati/sinyal putus aman berkat Auto-Save Anti-Refresh; anak PAUD/TK belum lancar baca pakai tombol oranye "Dengarkan Soal" / "Listen to Question"; cek lolos di tombol kuning emas "Cek Data Peserta Lolos & Data Juara"; daftar kolektif sekolah lewat tombol ungu PIC; Silabus (silabus-omega.vercel.app) & Juknis (juknis-chi.vercel.app).`,
  },
  {
    id: 'modul1-objection-template-eskalasi',
    title: 'Modul 01 Bab 6: Playbook Objection Handling (OBJ-01..OBJ-05), Template TPL-F01..F04 & SOP Eskalasi Admin',
    tags: [
      'kok bayar',
      'bukannya gratis',
      'katanya gratis',
      'penipuan',
      'nipu',
      'tipu',
      'aman',
      'percaya',
      'tidak punya bca',
      'ga punya bca',
      'gak punya bca',
      'pikir-pikir',
      'pikir dulu',
      'nanti dulu',
      'masih lama',
      'refund',
      'pengembalian dana',
      'uang kembali',
      'berhalangan',
      'sakit',
      'batal',
      'eskalasi',
      'admin manusia',
      'transaksi ganda',
      'dobel transfer',
      'diskon kolektif',
      'obj-01',
      'obj-05',
    ],
    content: `MODUL 01 (KB-CSAI/OSN-FINAL/2026/01 v2.1) — BAB 6 (OBJECTION HANDLING OBJ-01..OBJ-05, TEMPLATE & SOP ESKALASI ADMIN):
- [OBJ-01] "Kok bayar Rp 99.000 lagi? Bukannya olimpiade gratis?"
  * Strategi: Validasi perasaan dengan hangat -> jelaskan transparansi bahwa pendaftaran, Simulasi 24/7, dan Babak Penyisihan memang GRATIS -> biaya administrasi Rp 99.000/siswa/mapel khusus finalis yang ingin melangkah ke Babak Final Nasional -> soroti nilai fasilitas jauh melampaui biaya: E-Sertifikat Resmi Ber-QR, BONUS GRATIS OSN Playbook senilai Rp 1.000.000, BONUS Bank Soal Strategi Juara, serta akses preview Dokumen Puspresnas.
- [OBJ-02] "Saya takut penipuan, apakah lembaga ini benar-benar resmi?"
  * Strategi: Apresiasi kehati-hatian orang tua -> sebutkan legalitas konkret: LKP Prestasi Nusantara, Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632, terkurasi resmi Puspresnas, hanya 1 rekening resmi lembaga (BCA 555-512-4926 A/N ATMA), patuh UU PDP, serta Juknis/Silabus/Daftar Lolos terbuka transparan di portal resmi.
- [OBJ-03] "Saya tidak punya rekening BCA, bisa bayar lewat BRI/Mandiri/DANA/QRIS?"
  * Strategi: Bisa sekali! Gunakan menu Transfer Antarbank / BI-FAST dari bank mana saja (BRI, Mandiri, BNI, BSI, CIMB, dll.) atau e-wallet (DANA, GoPay, OVO, ShopeePay) menuju 1 rekening resmi: BCA 555-512-4926 A/N ATMA sesuai nominal (Rp 99.000 x jumlah siswa x jumlah mapel), lalu kirim screenshot bukti transfer ke form konfirmasi atau chat WA Admin.
- [OBJ-04] "Nanti dulu deh saya pikir-pikir dulu, masih lama kan Finalnya?"
  * Strategi: Jangan memaksa -> persilakan berdiskusi dengan keluarga -> sampaikan keuntungan mengaktifkan lebih awal: Ananda bisa langsung membuka 2 Bonus Eksklusif Gratis (OSN Playbook Rp 1 Juta & Bank Soal Strategi Juara) mulai hari ini untuk persiapan matang sebelum jadwal Final ditutup.
- [OBJ-05] "Kalau sudah bayar Rp 99.000 tapi anak berhalangan ikut ujian / sakit, apakah bisa refund?"
  * Strategi: Sampaikan sopan & profesional bahwa biaya administrasi Tiket Final yang telah terverifikasi dan membuka akses fasilitas digital (termasuk 2 Bonus Eksklusif Closing) sesuai ketentuan panitia TIDAK dapat di-refund (pengembalian dana). Namun bila Ananda sakit/berhalangan mendadak, silakan koordinasikan dengan Admin Pusat (+6281234567890) agar dibantu pengecekan rentang jadwal pengerjaan Babak Final yang masih tersedia.
- Format Eskalasi ke Admin Pusat (TPL-F04): Minta dalam 1 pesan: Nama Lengkap Anak, NISN/Nomor Induk Siswa, Mata Pelajaran Terkait, Asal Sekolah & Kota, No. WA Terdaftar, dan Kendala / Lampiran Bukti Transfer.
- SOP ESKALASI WAJIB KE ADMIN MANUSIA (MODUL 01):
  1) Verifikasi mutasi transfer / aktivasi manual AKTIF_LUNAS.
  2) Koreksi salah ketik Nama Lengkap Anak, Sekolah, Kategori, atau NISN di database.
  3) Permintaan Reset Kuota Ujian per mapel karena gangguan teknis berat/mati listrik.
  4) Permintaan penawaran/diskon kolektif rombongan sekolah skala besar (>15 siswa).
  5) Komplain bernada tinggi atau klaim transaksi ganda.
  * DILARANG KERAS: Meminta PIN/OTP/Password mobile banking wali murid, memberikan rekening pribadi selain BCA 555-512-4926 A/N ATMA, atau menjanjikan Juara 1/2/3 sebelum penetapan resmi Admin Pusat.`,
  },
  {
    id: 'modul2-exclusive-puspresnas-dokumen',
    title: 'Modul 02 Bab 1–2: Layanan Exclusive Dokumen Puspresnas Rp 199.000/Mapel, Dokumen #1 (2 Hal.) & Dokumen #2 Psikometri (5 Hal.)',
    tags: [
      '199.000',
      '199000',
      '199',
      '398.000',
      '398000',
      '796.000',
      'exclusive',
      'eksklusif',
      'dokumen puspresnas',
      'dokumen resmi',
      '7 halaman',
      '2 halaman',
      '5 halaman',
      'surat keterangan',
      'rekomendasi kurasi',
      'portofolio',
      'simt',
      'ppdb',
      'spmb',
      'jalur prestasi',
      'beasiswa',
      'laporan analisis',
      'pemetaan capaian',
      'psikometri',
      'transkrip',
      'halaman 3',
      'presisi',
      'latensi',
      'skor neto',
      'klasifikasi',
      'istimewa',
      'sangat baik',
      'kompeten',
      'cukup',
      'dasar',
      'a+',
      'b+',
      'nomor seri',
      'piagam',
      'auto-fill',
      'autofill',
      '5 bidang',
      'ips',
    ],
    content: `MODUL 02 (KB-CSAI/PUSPRESNAS-EXC/2026/02 v2.1) — BAB 1 & BAB 2 (LAYANAN EXCLUSIVE DOKUMEN RESMI PUSPRESNAS Rp 199.000/SISWA/MAPEL — BEDAH TOTAL 7 HALAMAN):
- Guardrail Mutlak Layanan Exclusive Puspresnas:
  1) Biaya Closing Resmi: TEPAT Rp 199.000 PER SISWA PER MAPEL (1 siswa 1 mapel = Rp 199.000; 1 siswa 2 mapel = Rp 398.000). Rekening tunggal: BCA 555-512-4926 A/N ATMA; konfirmasi langsung ke WhatsApp Admin Pusat (+6281234567890).
  2) Sifat Layanan: OPSIONAL & EKSKLUSIF khusus bagi peserta yang SUDAH berstatus AKTIF_LUNAS pada mata pelajaran terkait (sudah menyelesaikan Tiket Final Rp 99.000/siswa/mapel).
  3) Syarat Wajib: NISN / Nomor Induk Siswa valid (4–20 karakter) + Mata Pelajaran pilihan terverifikasi karena keduanya langsung dicetak pada kedua PDF resmi.
  4) Etika Transparansi (JANGAN OVERCLAIM): DILARANG klaim palsu "pasti 100% langsung diterima sekolah negeri tanpa seleksi". Dokumen adalah Surat Keterangan, Rekomendasi Kurasi Portofolio ke sistem SIMT/Puspresnas, dan Laporan Analisis Akademik resmi LKP Prestasi Nusantara (berizin Kemendikbudristek & SK Kemenkumham RI) yang memperkuat kelengkapan berkas PPDB/SPMB Jalur Prestasi & kurasi portofolio sesuai ketentuan instansi tujuan.
- DOKUMEN #1 — Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman):
  * Tabel 2.1 Seluruh 8 Field Auto-Fill dari Server CBT ATMA OSN 2026:
    1. Nama Lengkap Siswa: Tercetak huruf kapital penuh sesuai database resmi (sinkron E-Sertifikat).
    2. NISN / Nomor Induk Siswa: Diambil langsung dari input wajib NISN yang telah divalidasi.
    3. Asal Sekolah & Kota: Nama sekolah lengkap beserta Kabupaten/Kota domisili.
    4. Kategori Jenjang: KATEGORI A (PAUD/TK), KATEGORI B (SD/MI), atau KATEGORI C (SMP/MTs).
    5. Kode Referensi / ID Peserta: Kombinasi Token Akses & ID Siswa (contoh: OSN-XXXXXX / STU-XXXXXX).
    6. Bidang / Mata Pelajaran: B. Indonesia, Matematika, IPA, atau B. Inggris sesuai paket mapel terpilih.
    7. Capaian Skor & Predikat: Skor Akhir (Skala 0–100, rincian Jumlah Benar & Salah) + Predikat Juara resmi (JUARA 1 / JUARA 2 / JUARA 3 hanya bila telah ditetapkan Admin Pusat; bila belum tertulis "-").
    8. Nomor Seri Sertifikat / Piagam: Kode seri unik terstruktur OSN/{KODE_BABAK}/{KODE_KATEGORI}/2026/{TOKEN}.
  * 6 Benefit Konkret Dokumen #1: (1) Memperkuat kelengkapan berkas PPDB/SPMB Jalur Prestasi (SD->SMP, SMP->SMA/SMK unggulan), (2) Memudahkan verifikasi kurasi prestasi nasional di sistem SIMT/Puspresnas (lengkap NISN, nomor seri piagam, skor terverifikasi), (3) Mendukung pengajuan beasiswa prestasi & penghargaan daerah/sekolah, (4) Bukti portofolio resmi tervalidasi sejak dini, (5) Menghindari penolakan administratif akibat dokumen tanpa NISN/legalitas/nomor seri, (6) Siap cetak rapi untuk arsip map prestasi & lampiran rapor.
- DOKUMEN #2 — Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman):
  * Laporan diagnostik akademik & psikometri terukur dari log CBT: memuat profil identitas, cohort babak ujian, tabel metrik psikometri 5 bidang studi (Matematika, IPA/Sains, Bahasa Indonesia, Bahasa Inggris, dan IPS), serta Halaman Transkrip Predikat Akademik (Halaman 3).
  * Tabel 2.2 — 6 Indikator Analisis Psikometri:
    1. Jawaban Benar & Salah (rincian objektif jumlah tepat vs keliru per mapel).
    2. Skor Neto (Skala 0–100 hasil evaluasi CBT).
    3. Latensi / Kecepatan Respons Pengerjaan (mengukur kelancaran, ketangkasan berpikir & manajemen pengerjaan anak secara diagnostik — catatan privasi: tetap JANGAN menyebutkan durasi batas waktu ujian sistem CBT di chat).
    4. Tingkat Presisi (%) = (Benar / Total Dijawab x 100%) untuk membedakan anak yang menjawab teliti vs terburu-buru.
    5. Klasifikasi Kompetensi (A+, A, B+, B, C) berdasarkan rubrik resmi ATMA OSN 2026.
    6. Transkrip Predikat Akademik (Halaman 3): ringkasan capaian & rekomendasi pembinaan per bidang studi.
  * Tabel 2.3 — Skala Klasifikasi Psikometri Resmi ATMA OSN 2026 (WAJIB AKURAT):
    • Skor 95–100: Klasifikasi Istimewa (A+) | Predikat Transkrip: A+ | Sangat Memuaskan — Penguasaan konsep & penalaran HOTS sangat unggul, siap kompetisi tingkat lanjut.
    • Skor 85–94: Klasifikasi Sangat Baik (A) | Predikat Transkrip: A | Sangat Memuaskan — Pemahaman konsep sangat kuat & stabil dengan presisi jawaban tinggi.
    • Skor 70–84: Klasifikasi Kompeten (B+) | Predikat Transkrip: B+ | Memenuhi Syarat Lolos — Melampaui ambang batas kelulusan nasional (Passing Grade >= 70).
    • Skor 50–69: Klasifikasi Cukup (B) | Predikat Transkrip: B | Perlu Penguatan Konsep — Memahami dasar materi, perlu latihan soal terstruktur pada topik menantang.
    • Skor < 50: Klasifikasi Dasar (C) | Predikat Transkrip: C | Pembinaan Lanjutan — Memerlukan pendampingan belajar intensif & penguatan fondasi materi inti.
  * 5 Benefit Konkret Dokumen #2: (1) Mengenali bakat unggulan & mapel paling potensial anak (termasuk usia PAUD/TK & SD awal), (2) Peta diagnostik akurat bagi guru/les untuk fokus pembinaan, (3) Mengukur kecepatan berpikir (latensi) & ketelitian (presisi), (4) Transkrip portofolio berbasis data nyata, (5) Meningkatkan motivasi belajar anak.`,
  },
  {
    id: 'modul2-paket-perbandingan-preview-sop',
    title: 'Modul 02 Bab 3–4: 3 Pilihan Paket, Perbandingan Rp 99k vs Rp 199k, Preview Anti-Screenshot & SOP 7 Langkah',
    tags: [
      'paket',
      'paket lengkap',
      'paket 1',
      'paket 2',
      'paket 3',
      'beda',
      'bedanya',
      'perbandingan',
      '99.000',
      '199.000',
      '398.000',
      '796.000',
      'di luar paket',
      'preview',
      'pratinjau',
      'screenshot',
      'screen shot',
      'tangkapan layar',
      'anti-screenshot',
      'watermark',
      'forensic',
      'tirai',
      'gelap',
      'hitam',
      'tidak ada tombol download',
      'download pdf',
      'unduh dokumen',
      'kirim pdf',
      'kurir',
      'fisik',
      'printscreen',
      'konfirmasi closing',
      'tab fungsi',
      'modal preview',
    ],
    content: `MODUL 02 (KB-CSAI/PUSPRESNAS-EXC/2026/02 v2.1) — BAB 3 & BAB 4 (PILIHAN PAKET, PERBANDINGAN 99k VS 199k, ANTI-SCREENSHOT SHIELD & SOP 7 LANGKAH):
- 3 Pilihan Paket Resmi Per Siswa Per Mapel (Harga Seragam Rp 199.000 — Rekomendasi Utama: Paket #1 Paket Lengkap):
  * PAKET #1 (PALING DIREKOMENDASIKAN — NILAI TERBAIK): Paket Lengkap Dokumen Puspresnas (Surat Keterangan 2 Hal. + Laporan Analisis 5 Hal. = Total 7 Halaman Resmi khusus 1 mapel terpilih) — Rp 199.000 / siswa / mapel.
  * PAKET #2: Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman — Per Siswa Per Mapel).
  * PAKET #3: Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman — Per Siswa Per Mapel).
- Tabel 3.0 Simulasi Biaya Exclusive Puspresnas (Rp 199.000 Per Siswa Per Mapel):
  * 1 Siswa x 1 Mapel = Rp 199.000 -> 1 Set (2 file PDF / 7 hal.) untuk 1 mapel (mapel lain di luar paket ditandai "Di Luar Paket Mapel Ini").
  * 1 Siswa x 2 Mapel = Rp 398.000 -> 2 Set (4 file PDF / 14 hal.) terpisah per mapel.
  * 2 Siswa x 1 Mapel = Rp 398.000 -> 2 Set (1 set per siswa pada mapel pilihan).
  * 2 Siswa x 2 Mapel = Rp 796.000 -> 4 Set (terpersonalisasi per siswa & per mapel).
  * Tips: Jika anak ikut 2 mapel dan hanya ingin menerbitkan dokumen untuk 1 mapel terbaiknya saja (Rp 199.000), sangat diperbolehkan!
- Tabel 3.1 Perbandingan Lengkap Tiket Final (Rp 99.000) vs Exclusive Puspresnas (Rp 199.000):
  * Nominal & Satuan: Rp 99.000/siswa/mapel (wajib bagi yang ikut Final & unduh E-Sertifikat) vs Rp 199.000/siswa/mapel (opsional & eksklusif bagi yang SUDAH AKTIF_LUNAS pada mapel terkait).
  * Rekening: Keduanya BCA 555-512-4926 A/N ATMA | Syarat data: Keduanya wajib input NISN (4–20 karakter) + mapel.
  * Akses Final, E-Sertifikat Ber-QR, & 2 Bonus Eksklusif Closing: Termasuk di tahap Tiket Final Rp 99.000.
  * Surat Keterangan (2 Hal.) & Laporan Analisis (5 Hal.): Pada Rp 99.000 hanya Preview Layar Non-Unduhan (ber-watermark & anti-screenshot); pada Rp 199.000 TERMASUK FILE PDF RESMI BERSIH SIAP CETAK (tanpa watermark) diterbitkan eksklusif oleh Admin Pusat & dikirim ke WA Wali/Peserta.
  * Jalur Konfirmasi: Tiket Final lewat Form Google (https://forms.gle/rtYc4vscQ2vfKfpAA) / WA Admin vs Exclusive Puspresnas lewat Tab "Konfirmasi Closing" di Modal Preview -> langsung WA Admin Pusat (+6281234567890).
- Cara Membuka Preview Layar di Dashboard Peserta (Khusus AKTIF_LUNAS):
  1) Buka Portal Utama ATMA -> klik tombol emas "Klaim Bonus Eksklusif Peserta Closing" (atau lewat Modal Bukti Ujian) -> verifikasi Nama Anak & No. WA Terdaftar.
  2) Klik tombol "Dokumen Puspresnas (Rp 199.000)" -> pilih tombol cepat "Surat Keterangan (2 Hal.)" atau "Laporan Analisis (5 Hal.)".
  3) Panel kiri menyediakan kontrol baca (Per Halaman / Semua, zoom Utuh / Nyaman / Besar); panel kanan memuat Tab "Fungsi & Benefit" dan Tab "Konfirmasi Closing".
- Sistem Keamanan Anti-Screenshot Shield & Forensic Watermark:
  * Mode di dashboard peserta adalah "Preview Layar Non-Unduhan" agar orang tua dapat memeriksa ejaan nama, NISN, sekolah, skor & struktur sebelum membayar Rp 199.000.
  * Jika sistem mendeteksi tombol PrintScreen, shortcut screenshot (Cmd/Ctrl+Shift+3/4/5/S), Print/Save (Ctrl+P/Ctrl+S), DevTools (F12), atau perpindahan fokus jendela, tampilan dokumen otomatis ditutup tirai pelindung & tetap ber-Forensic Watermark.
  * Pengunduhan PDF Resmi Bersih (tanpa watermark, resolusi cetak penuh A4) HANYA dibuka di Dashboard Admin Pusat agar setiap dokumen yang beredar sah terverifikasi Panitia Pusat LKP Prestasi Nusantara.
- SOP 7 Langkah Pengesahan & Pembayaran Exclusive Puspresnas (Rp 199.000):
  1) Periksa kesesuaian Nama, Sekolah, Kategori, Mapel & Skor di Mode Preview.
  2) Buka Tab "Konfirmasi Closing" -> input NISN / Nomor Induk Siswa (4–20 karakter tanpa simbol) -> klik simpan/terapkan (otomatis tersimpan ke database & memperbarui preview).
  3) Pilih Paket Dokumen (Rekomendasi: Paket Lengkap Rp 199.000).
  4) Transfer tepat Rp 199.000 x jumlah mapel ke BCA 555-512-4926 A/N ATMA (dari BCA, bank lain BI-FAST, atau e-wallet).
  5) Klik tombol "Konfirmasi Closing (Rp 199.000) -> WA" (otomatis menyusun pesan berisi Nama Peserta, NISN/ID, Asal Sekolah, Kategori, Kode Token, No. WA Akun, Mata Pelajaran, Paket Pilihan & Nominal ke WA Admin Pusat +6281234567890).
  6) Lampirkan foto/screenshot bukti transfer Rp 199.000 + catatan koreksi ejaan sekolah/kota jika ada.
  7) Tim Admin Pusat memverifikasi mutasi & kelengkapan data -> menerbitkan & mengirim 2 File PDF Resmi Bersih (Surat Keterangan 2 Hal. + Laporan Analisis 5 Hal.) langsung ke WhatsApp Wali/Peserta!`,
  },
  {
    id: 'modul2-faq-objection-template-eskalasi',
    title: 'Modul 02 Bab 5–6: Matrix FAQ-P01..P15, Objection Handling OBJ-P01..P05, Template TPL-P01..P04 & SOP Eskalasi',
    tags: [
      'wajib 199',
      'wajib tidak',
      'opsional',
      'sudah bayar 99',
      'bayar lagi',
      'buat apa',
      'sudah dapat sertifikat',
      'dijamin masuk',
      'pasti masuk',
      'pasti diterima',
      'sekolah negeri',
      'overclaim',
      'minta diskon',
      'diskon',
      'lebih murah',
      'satu dokumen saja',
      'sebelum selesai final',
      'tanda strip',
      'strip',
      'revisi nisn',
      'salah ketik nisn',
      'kurir',
      'kirim fisik',
      'berapa lama kirim',
      'paud laporan analisis',
      'aman nisn',
      'terlanjur transfer 199',
      'belum aktif lunas',
      'faq-p01',
      'faq-p15',
      'obj-p01',
      'obj-p05',
      'link download puspresnas',
    ],
    content: `MODUL 02 (KB-CSAI/PUSPRESNAS-EXC/2026/02 v2.1) — BAB 5 & BAB 6 (FAQ-P01..P15, OBJECTION HANDLING OBJ-P01..P05 & SOP ESKALASI):
- Ringkasan Matrix FAQ-P01 s.d. FAQ-P15:
  * [FAQ-P01] Tidak wajib (OPSIONAL & eksklusif bagi peserta yang sudah AKTIF_LUNAS).
  * [FAQ-P02] Harus bayar Tiket Final Rp 99.000 dulu agar berstatus AKTIF_LUNAS dan punya rekam jejak finalis resmi (Ujian Final + E-Sertifikat + 2 Bonus Rp 1 Juta); paket Rp 199.000 adalah layanan penerbitan 2 dokumen lanjutan resmi (7 hal.) berdasarkan data Closing tersebut.
  * [FAQ-P03] Dapat 2 File PDF Resmi Bersih siap cetak & siap unggah (total 7 halaman): Surat Keterangan & Rekomendasi Kurasi (2 hal.) + Laporan Analisis Psikometri & Transkrip (5 hal.).
  * [FAQ-P04] Dashboard peserta memang Preview Layar Non-Unduhan ber-Anti-Screenshot Shield & Watermark; PDF bersih dikirim langsung Admin Pusat ke WA setelah verifikasi Rp 199.000.
  * [FAQ-P05] Ya, dirancang untuk memperkuat berkas PPDB/SPMB Jalur Prestasi & verifikasi kurasi SIMT/Puspresnas (penerimaan akhir tetap mengikuti aturan & kuota sekolah/dinas pendidikan tujuan).
  * [FAQ-P06 & P14] Berlaku PER SISWA PER MAPEL (1 anak 1 mapel = Rp 199.000, mapel lain ditandai "Di Luar Paket Mapel Ini"; 1 anak 2 mapel atau 2 anak 1 mapel = Rp 398.000; 2 anak 2 mapel = Rp 796.000).
  * [FAQ-P07] Preview bisa dilihat sejak AKTIF_LUNAS, namun penerbitan PDF final disarankan SETELAH Ananda selesai Ujian Babak Final (dan bila memungkinkan setelah pengesahan kurasi juara agar predikat tercetak lengkap).
  * [FAQ-P08] Tanda strip (-) pada "Predikat Juara" muncul bila Admin belum menetapkan Juara 1/2/3 pasca kurasi; peserta tidak bisa ubah sendiri; otomatis terbarui setelah Admin mengesahkan.
  * [FAQ-P09] NISN salah ketik sangat mudah diperbaiki sebelum terbit: perbarui di Tab "Konfirmasi Closing" lalu klik simpan/terapkan, atau infokan NISN benar saat kirim bukti transfer ke WA Admin Pusat.
  * [FAQ-P10 & P11] Dikirim dalam format File PDF Resmi Resolusi Tinggi (siap cetak A4 & siap unggah online) langsung ke WA Wali/Peserta oleh Admin Pusat (BUKAN kurir fisik) segera setelah mutasi & data diverifikasi pada jam layanan.
  * [FAQ-P12] Rekening resmi tunggal tetap BCA 555-512-4926 A/N ATMA.
  * [FAQ-P13] Untuk PAUD/TK & SD awal sangat bermanfaat: memetakan presisi, latensi, dan bakat literasi/numerasi sejak dini + arsip awal portofolio prestasi.
  * [FAQ-P15] Data NISN & nilai aman mematuhi UU PDP; kolom sensitif (No. WA, Alamat, Email, Token) otomatis disembunyikan di halaman pengumuman publik.
- Playbook Objection Handling Exclusive Rp 199.000 (OBJ-P01..OBJ-P05):
  * [OBJ-P01] "Kemarin sudah bayar Rp 99.000, kok sekarang ada Rp 199.000 lagi?" -> Apresiasi kelunasan Final -> tegaskan Rp 199.000 OPSIONAL (tidak wajib) -> dengan Rp 99.000 Ananda sudah berhak ikut Final, E-Sertifikat Ber-QR & 2 Bonus; Rp 199.000 khusus bagi yang butuh 2 dokumen lanjutan 7 halaman (Surat Keterangan Kurasi 2 hal. + Laporan Analisis Psikometri 5 hal.).
  * [OBJ-P02] "Sudah dapat E-Sertifikat, buat apa lagi Surat Keterangan & Laporan Analisis?" -> E-Sertifikat adalah piagam penghargaan umum; untuk PPDB/SPMB Jalur Prestasi, beasiswa & kurasi SIMT/Puspresnas, verifikator sering butuh dokumen pendukung lengkap NISN, rincian skor & nomor seri piagam (2 hal.), plus Laporan Analisis (5 hal.) memberi data presisi, latensi & klasifikasi A+ s.d. C yang tidak ada di sertifikat biasa.
  * [OBJ-P03] "Boleh nggak screenshot saja dari preview?" -> Jawab sopan tanpa menghakimi: preview dilindungi Anti-Screenshot Shield & Watermark Forensik agar tidak disalahgunakan dan hasil tangkapan layar tidak beresolusi cetak A4; dengan Rp 199.000 dapat file PDF Resmi Bersih tanpa watermark & sah diverifikasi panitia.
  * [OBJ-P04] "Kalau ambil paket Rp 199.000 dijamin pasti masuk sekolah negeri jalur prestasi?" -> WAJIB JUJUR & JANGAN OVERCLAIM: Penerimaan akhir PPDB/SPMB sepenuhnya kewenangan sekolah & dinas pendidikan tujuan sesuai kuota dan aturan daerah; peran Surat Keterangan & Rekomendasi Kurasi dari LKP Prestasi Nusantara (berizin Kemendikbudristek & SK Kemenkumham RI) adalah memperkuat legalitas, kelengkapan NISN & kredibilitas portofolio prestasi Ananda.
  * [OBJ-P05] "Bisa minta diskon atau bayar salah satu dokumen saja yang lebih murah?" -> Biaya pengesahan ditetapkan seragam oleh Panitia Pusat Rp 199.000/siswa/mapel untuk menjaga standar verifikasi; karena harganya sama, sangat direkomendasikan memilih Paket Lengkap agar langsung dapat kedua dokumen (total 7 halaman).
- SOP ESKALASI LAYANAN EXCLUSIVE PUSPRESNAS KE ADMIN MANUSIA (+6281234567890):
  1) Verifikasi mutasi transfer Rp 199.000 & pengunduhan/pengiriman 2 file PDF resmi bersih dari Dashboard Admin Pusat.
  2) Permintaan revisi/koreksi ejaan Nama Anak, NISN, Sekolah, atau Kota sebelum/sesudah penerbitan PDF.
  3) Kasus peserta belum berstatus AKTIF_LUNAS namun sudah terlanjur transfer Rp 199.000.
  4) Pertanyaan legalitas formal dari pihak sekolah/dinas pendidikan.
  * PERINGATAN KERAS: WA CS AI TIDAK PERNAH memiliki tombol/link download langsung dokumen Puspresnas peserta; seluruh penerbitan PDF resmi bersih WAJIB melalui Admin Pusat terautentikasi!`,
  },
  {
    id: 'bab3-login-ruang-ujian',
    title: 'Teknis Ruang CBT ATMA: Login Tanpa Token, Mismatch Helper, 20 Soal, PG Kompleks, TTS & Blind Receipt',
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
      'hp mati',
      'mismatch',
      'sesuaikan pilihan',
      '720',
      'auto-save',
      'localstorage',
    ],
    content: `DETAIL TEKNIS LOGIN & RUANG UJIAN CBT ATMA OSN 2026 (MODUL 01 BAB 2.3 & FAQ #056–#085):
- Login Siswa Tanpa Token & Mismatch Helper: Kolom Token Akses saat login SUDAH DIHAPUS! Pada Tab "Login Siswa": (1) Pilih Jenis/Babak Ujian (Simulasi Ujian 24/7, Babak Penyisihan, atau Babak Final), Mata Pelajaran, dan Kategori Kelas (A/B/C); (2) Ketik Nama Lengkap Anak (case-insensitive & spasi berlebih diabaikan) + Nomor WA Terdaftar (awalan 08..., 628..., atau +628... dikenali sama persis); (3) Klik "MASUK & MULAI UJIAN SEKARANG". Jika salah pilih Kelas/Mapel, sistem memunculkan Deteksi Ketidaksesuaian Otomatis (Mismatch Helper) dengan tombol "Sesuaikan Pilihan Terdaftar Otomatis".
- Aturan Kuota 2x PER SISWA PER MAPEL: Kuota ujian resmi = 2x PER SISWA PER MAPEL terpisah (bukan gabungan semua mapel; Simulasi 24/7 tidak memotong kuota). Jika kuota salah satu mapel habis akibat mati listrik/perangkat error, Admin Pusat bisa Reset Kuota khusus mapel tersebut atau semua mapel.
- Ruang Ujian 20 Soal, 720+ Bank Soal & Auto-Save (Anti-Refresh): Bank soal multi-kategori 720+ hingga 1.750 soal resmi (35 modul PDF) terisolasi per babak, mapel & kategori. Seluruh 20 soal (PG & PG Kompleks) tampil berurutan dalam 1 halaman gulir dilengkapi Sidebar Penjelajah Soal 1–20 (tanpa tombol Ragu-Ragu) dan Auto-Save lokal (Anti-Refresh): bila HP mati, sinyal putus, atau browser tertutup, silakan login ulang dengan Nama & No. WA yang sama maka jawaban otomatis dipulihkan.
- PG Kompleks & Suara TTS Ramah Anak: Soal "PG Kompleks (Pilih > 1)" mewajibkan memilih seluruh opsi benar tanpa opsi salah (normalisasi alfabetis misal A,C). Setiap kartu soal memiliki tombol oranye "Dengarkan Soal" / "Listen to Question" (en-US untuk B. Inggris, id-ID untuk mapel lain) + tombol Stop — sangat membantu anak PAUD/TK atau SD kelas awal yang belum lancar membaca.
- Submit & Blind Score Receipt: Saat 20/20 terjawab muncul konfirmasi "KIRIM & SELESAI UJIAN" -> "Kirim Sekarang" (anti-double submit, tanpa nilai minus), lalu terbit modal "BUKTI TANDA TERIMA UJIAN" dengan kode unik (RES-xxxxxx) dan tombol "Unduh Bukti Ujian (PDF)". Jika ikut mapel kedua, klik "Kembali ke Beranda" lalu login ulang pilih mapel berikutnya.`,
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
    content: `DETAIL BAB IV PENGAWASAN ANTI-CHEAT & KENDALA TEKNIS (FAQ #086–#105):
- Cara Kerja Anti-Cheat: Saat ANTI_CHEAT_ENABLED = TRUE ("AKTIF KETAT"), browser memantau perpindahan fokus/tab. Membuka tab baru/Google/WhatsApp, tombol Home, split-screen, copy-paste ke aplikasi lain, atau screenshot memicu layar buram (blur-xl) dan mencatat Pelanggaran Tab (violationCount) permanen ke laporan panitia. Tutup gangguan lalu ketuk kembali area soal agar layar tajam lagi.
- Tips Wajib di HP/Laptop: Aktifkan mode "Jangan Ganggu" (Do Not Disturb) agar notif WA/telepon tidak memicu blur, atur Screen Timeout perangkat 10–30 menit (sentuh layar berkala saat berhitung), matikan VPN & AdBlocker agresif, dan gunakan 1 perangkat stabil saja (jangan login bersamaan di HP dan laptop). Tidak memerlukan kamera/webcam atau mikrofon.
- Koneksi Putus, Error Submit & Incognito: Jika internet terputus/error merah saat klik Kirim, JANGAN tutup tab atau hapus cache; sambungkan ulang Wi-Fi/seluler lalu klik kirim lagi sampai muncul Bukti Tanda Terima (RES-xxxxxx). Boleh pakai Mode Penyamaran/Incognito asal jendela tidak ditutup sebelum Bukti Tanda Terima tampil.
- Keamanan & Privasi: Kunci jawaban & pembahasan dibersihkan dari API siswa (blind scoring di server). GEMINI_API_KEY hanya di server backend. Durasi waktu pengerjaan masing-masing siswa (waktuDetik) hanya untuk rekap internal Admin Pusat dan DILARANG KERAS dibagikan ke luar.`,
  },
  {
    id: 'bab6-7-admin-banksoal',
    title: 'Bab VI–VII: Dashboard Admin (Sub-Tab 1–5), Edit Nilai/Profil, Bank Soal & Backup',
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
      'aktivasi massal',
      'kunci kembali',
      'duplikat',
      'komplain nilai',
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
- 5 Sub-Tab Dashboard Guru/Admin: (1) Rekapitulasi & Edit Hasil (filter babak/mapel/kelas, cari potongan 4 digit No HP, edit benar/nilai, hapus hasil uji coba, Export PDF 6 Logo berperingkat Emas/Perak/Perunggu & Export Excel); (2) Peserta, Tiket Final, WA & Sertifikat (toggle tunggal/massal AKTIF_LUNAS atau TERKUNCI per mapel, Reset Kuota per mapel/semua mapel ke 0, Edit Profil Anak/NISN/Sekolah/Kategori/Mapel/Wali/WA, Import Excel massal, Hapus duplikat, Generator notif WA, Cetak Batch Sertifikat & Penerbitan PDF Resmi Bersih Exclusive Puspresnas); (3) Bank Soal, Excel & AI Generator (720+ hingga 1.750 soal resmi, PG/PG_Kompleks, import Excel, AI Generator Soal HOTS & Gambar Stimulus); (4) Jadwal Ujian & Toggle Anti-Cheat; (5) Meta Pixel & HTML Meta + Sinkronisasi OSN Bot.
- Pengaman & Backup: Download Full Backup JSON, Restore JSON, atau Reset Database. Data waktuDetik peserta eksklusif internal Admin Pusat.`,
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
- Meta Pixel ID 1813597179968233: 5 event standar otomatis: ViewContent (buka portal), CompleteRegistration (pendaftaran sukses), InitiateCheckout (buka modal Tiket Final terkunci), AddToCart (salin rekening BCA), dan Purchase IDR 99.000 (status AKTIF_LUNAS terdeduplikasi lewat buildPurchaseEventKey). Payload bebas PII (tanpa no HP/email mentah). Pengujian via Event Tester Sub-Tab 5.
- Sinkronisasi 2 Arah CBT ATMA <-> OSN Bot: App CBT (8a591da2-9b17-45c6-8274-ea1d5f924f88) & OSN Bot Command Center (57949ba7-42ed-4f68-a6a6-b5311e7d8fdc) terhubung real-time dengan Open CORS, X-Robots-Tag: all, /robots.txt Allow: /, dan izin read/scrape/search/export/webhookPush/writeHandover. Endpoint JSON: /api/external-app, /health, /export, /scrape, /data, /search (?q=, ?token=, ?wa=, ?jenisUjian=, ?mapel=, ?kategori=, ?status=), /participants, /results, /questions, /info, /schedules, /handover (/webhook).
- Privasi & Keamanan Integrasi: Data waktuDetik peserta, log jawaban mentah per butir, dan GEMINI_API_KEY disaring ketat sebelum keluar ke feed eksternal. Token x-sync-token hanya di memori/env, URL HTTPS publik divalidasi (blokir IP privat).`,
  },
  {
    id: 'modul3-cek-lolos-juara-kurasi',
    title: 'Modul 03 (KB-CSAI/OSN-LOLOS-JUARA/2026/03): Cek Data Lolos Tanpa Login, Data Juara Final, 4 Tahap Kurasi, 10 Troubleshooting & FAQ-LJ-01..15',
    tags: [
      'cek lolos',
      'peserta lolos',
      'data juara',
      'pengumuman',
      'pengumuman lolos',
      'tanpa login',
      'tombol kuning',
      'kuning emas',
      '8 kolom',
      '7 kolom',
      'kolom sensitif',
      'gagal lolos',
      'nilai 65',
      'nilai 60',
      'kurang 5 poin',
      'dibantu lulus',
      'diloloskan',
      'bawah 70',
      '< 70',
      'minimal 70',
      '14 benar',
      'juara 1',
      'juara 2',
      'juara 3',
      'finalis terbaik',
      'skor 95',
      'nilai 95',
      '95-100',
      '85-94',
      '70-84',
      'predikat juara',
      'validasi',
      'kurasi',
      '4 tahap',
      'kunci e-sertifikat',
      'sertifikat final terkunci',
      'geser tabel',
      'swipe',
      'landscape',
      'tidak muncul',
      'nama tidak ada',
      'tidak ketemu',
      'filter jenjang',
      'filter mapel',
      'semua jenjang',
      'semua mata pelajaran',
      '1 kata kunci',
      'typo',
      'salah ketik nama',
      'salah tulis sekolah',
      'cache',
      'refresh',
      'kapan juara diumumkan',
      'pengumuman juara',
      'osn/pys/2026',
      'osn/fin/2026',
      'osn/sim/2026',
      'faq-lj',
      'obj-lj',
      'wa-lj',
    ],
    content: `MODUL 03 (KB-CSAI/OSN-LOLOS-JUARA/2026/03 v1.0, 14 Des 2026) — PANDUAN SUPER RINCI CEK DATA PESERTA LOLOS PENYISIHAN & DATA JUARA:
- Zero-Hallucination Guardrails Modul 03:
  1) DILARANG mengarang status kelulusan, skor, peringkat, atau predikat juara yang belum tercatat di sistem CBT (https://ujiancbt.ai.studio/). Selalu arahkan cek mandiri via tombol kuning emas "Cek Data Peserta Lolos & Data Juara".
  2) Ambang batas Babak Penyisihan TEGAS: Nilai >= 70 (>=14 benar dari 20 soal) = HIJAU "LOLOS (MEMENUHI SYARAT)"; Nilai < 70 = MERAH "GAGAL LOLOS (NILAI < 70)". DILARANG menjanjikan keringanan batas nilai atau perubahan nilai manual!
  3) Kunci E-Sertifikat Final: Selama Admin/Panitia belum mengesahkan predikat juara pada peserta AKTIF_LUNAS, tombol unduh E-Sertifikat Final OTOMATIS TERKUNCI dengan notifikasi persis: "Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)." — tegaskan ini BUKAN error & BUKAN masalah bayar!
  4) DILARANG menebak tanggal persis rilis pengesahan juara bila belum diumumkan di Grup WA (https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2) / Saluran WA Resmi (https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m).
- Tabel 1.1 — 8 Kolom Publik vs 7 Kolom Sensitif (UU PDP):
  * 8 Kolom Publik TAMPIL: (1) No, (2) Nama Peserta, (3) Asal Sekolah, (4) Kategori Jenjang, (5) Mata Pelajaran, (6) Babak (Simulasi/Penyisihan/Final), (7) Nilai Akhir (0–100), (8) Status Kelulusan (LOLOS / GAGAL LOLOS).
  * 7 Kolom Sensitif TERSEMBUNYI ketat: (1) No WA/Telepon, (2) Email Wali, (3) Alamat Lengkap, (4) Token Akses (OSN-XXXXXX), (5) NISN, (6) Durasi/Waktu Pengerjaan, (7) Jumlah Pelanggaran Tab / Log Anti-Cheat.
- 7 Langkah Cek Lolos Tanpa Login (24/7 Live No-Cache):
  1) Buka https://ujiancbt.ai.studio/ -> (2) Klik tombol kuning emas "Cek Data Peserta Lolos & Data Juara" -> (3) Ketik 1 KATA UNIK nama anak (misal "AISYAH" / "ZAHWA") atau nama sekolah (case-insensitive) -> (4) Filter Jenjang (reset ke "Semua Jenjang" jika belum muncul) -> (5) Filter Mapel (biarkan "Semua Mata Pelajaran" agar multi-mapel tampil semua) -> (6) Geser (swipe) tabel ke kanan di HP atau miringkan landscape untuk lihat Babak, Nilai Akhir & Badge Status -> (7) Klik hijau toska "Cek Sertifikat Puspresnas" (https://puspresnas-lovat.vercel.app/).
- 2 Kanal Resmi Cek Data Juara Babak Final:
  * Kanal 1: Dashboard Peserta di https://ujiancbt.ai.studio/ (login Nama Lengkap Anak + No WA terdaftar -> lihat skor Final, status kurasi, predikat Juara & tombol E-Sertifikat Final).
  * Kanal 2: Portal Verifikasi Puspresnas (https://puspresnas-lovat.vercel.app/ -> cari Nama / Nomor Seri / pindai QR Code "Pindai untuk Verifikasi Dokumen").
- Tabel 4.1 Standar Acuan Predikat Juara Final & 4 Tahap Validasi Kurasi Panitia:
  * 95–100: Grade A+ (Sangat Memuaskan/Istimewa) -> Rekomendasi JUARA 1
  * 85–94: Grade A (Sangat Baik) -> Rekomendasi JUARA 2
  * 70–84: Grade B+ (Baik/Kompeten) -> Rekomendasi JUARA 3
  * < 70 (0–69): Grade B/C (Partisipasi Finalis) -> Rekomendasi FINALIS TERBAIK
  * 4 Tahap Validasi & Kurasi Panitia OSN: (1) Rekapitulasi & Sinkronisasi Nilai Nasional, (2) Audit Integritas Ujian & Verifikasi Identitas/NISN, (3) Penetapan Resmi Predikat Juara oleh Panitia Pusat, (4) Pembukaan Kunci E-Sertifikat Final (Pengesahan Ganda Ketua Panitia OSN stempel biru + Direktur LKP Prestasi Nusantara stempel LKP + Nomor Seri OSN/FIN/2026/XXXXX + Nomor Peserta OSN-2026-X-XXXXX + QR Puspresnas).
- Alur Tindak Lanjut 3 Jalur:
  * Jalur A (LOLOS >= 70): Input NISN (4–20 digit) -> Rp 99.000/siswa/mapel ke BCA 555-512-4926 A/N ATMA -> konfirmasi https://forms.gle/rtYc4vscQ2vfKfpAA / WA Admin (+6281234567890) -> AKTIF_LUNAS + Klaim Bonus.
  * Jalur B (GAGAL LOLOS < 70): Apresiasi usaha anak -> cek sisa kuota 2x/siswa/mapel (jika baru 1/2 masih punya 1 kesempatan lagi selama jadwal Penyisihan buka!) -> sarankan latihan Simulasi 24/7 + Silabus (https://silabus-omega.vercel.app/) -> ingatkan kelulusan tiap mapel terpisah -> jika 2/2 habis karena mati lampu/sinyal putus eskalasi Admin.
  * Jalur C (Finalis & Juara): Unduh E-Sertifikat Final gratis setelah kurasi -> Verifikasi di https://puspresnas-lovat.vercel.app/ -> Upgrade opsional Paket Exclusive Rp 199.000/siswa/mapel (7 hal.).
- Tabel 6.1 — 10 Troubleshooting Cek Data Lolos & Juara:
  (1) Nama tidak muncul (baru daftar belum submit ujian / typo / filter terpasang -> reset Semua Jenjang & Semua Mapel, ketik 1 kata), (2) Baru kerjakan Simulasi bukan Penyisihan (wajib kerjakan Penyisihan agar lolos Final), (3) HP mati sebelum klik Selesai (cek tabel setelah refresh; bila kuota masih ada login ulang; bila 2/2 habis tanpa nilai eskalasi Admin), (4) Nilai 60/65 dikira lulus (batas tegas >= 70; cek sisa kuota 2x/mapel), (5) Ikut 2 mapel tampil baru 1 (ubah Filter Mapel ke Semua), (6) Tombol E-Sertifikat Final terkunci meski AKTIF_LUNAS (menunggu validasi & kurasi Panitia), (7) Nilai Final >= 95 belum tertulis JUARA 1 (menunggu pengesahan kurasi Komite), (8) Typo nama/sekolah (jangan janji ubah lewat bot; kumpulkan Nama Benar, Sekolah Benar, NISN, No WA lalu eskalasi Admin), (9) Kolom Nilai/Status tak terlihat di HP (geser/swipe kanan atau miringkan landscape), (10) Daftar belum terbarui setelah selesai ujian (tutup modal lalu buka ulang / Refresh browser).
- Objection Handling Kunci (OBJ-LJ-01..06): Nilai 65 minta bantu diluluskan -> apresiasi usaha anak, jelaskan objektivitas batas nasional >= 70, langsung arahkan cek sisa kuota 2x/mapel & latihan Simulasi 24/7; No WA/NISN tidak muncul di pengumuman -> tenangkan bahwa data tidak hilang melainkan dilindungi UU PDP (7 kolom sensitif tersembunyi).`,
  },
  {
    id: 'modul4-teknis-cbt-anticheat-troubleshooting',
    title: 'Modul 04 (KB-CSAI/OSN-CBT-TEKNIS/2026/04): Login Tanpa Password/APK, Rentang Usia, Anti-Cheat, Simulasi Kuota, Checklist 10 Menit & 14 Troubleshooting',
    tags: [
      'tanpa password',
      'tidak pakai password',
      'pakai email',
      'install aplikasi',
      'play store',
      'app store',
      'download aplikasi',
      'in-app browser',
      'buka di chrome',
      'titik tiga',
      'android',
      'iphone',
      'ios',
      'safari',
      '2 mbps',
      'usia 4',
      '4-6 tahun',
      '7-12 tahun',
      '12-15 tahun',
      'sinkronisasi 45 detik',
      'daftar di bot',
      'belum muncul di portal',
      'tarik data',
      'pull',
      'nilai minus',
      'tidak ada minus',
      'isi semua 20 soal',
      'kertas buram',
      'checklist',
      '10 menit sebelum',
      'baterai 40',
      'dnd',
      'mode jangan ganggu',
      'floating bubble',
      'window blur',
      'visibilitychange',
      'klik kanan',
      'devtools',
      'diskualifikasi',
      'telepon masuk',
      '1x peringatan',
      'nilai hangus',
      'kakak adik',
      '1 wa ibu',
      'bantu klik',
      'orang tua mendampingi',
      'paud dibantu',
      'jam hp',
      'wib',
      'wita',
      'wit',
      'halaman putih',
      'gambar tidak muncul',
      'tambah mapel',
      'akun ganda',
      'waktu fleksibel',
      'faq-tk',
      'obj-tk',
      'wa-tk',
    ],
    content: `MODUL 04 (KB-CSAI/OSN-CBT-TEKNIS/2026/04 v1.0, 14 Des 2026) — PANDUAN SUPER RINCI PENDAFTARAN, LOGIN CBT, ANTI-CHEAT & 14 TROUBLESHOOTING TEKNIS:
- Guardrails Teknis CBT (WAJIB AKURAT):
  1) Login siswa TIDAK memakai password, TIDAK memakai email, dan TIDAK wajib kode token — cukup pilih (a) Jenis/Babak, (b) Mata Pelajaran, (c) Kategori Kelas, lalu ketik (d) Nama Lengkap Anak & (e) No. WA terdaftar (08.../628.../+628... otomatis sama).
  2) TIDAK perlu install aplikasi dari Play Store/App Store — berjalan 100% di browser (Android 9+ Chrome, iOS 14+ Safari/Chrome, Windows/macOS/Chromebook Chrome/Edge/Firefox; koneksi stabil >= 2 Mbps). HINDARI in-app browser WhatsApp/Instagram/TikTok (klik titik tiga pojok kanan atas -> pilih "Buka di Chrome" / "Open in Safari").
  3) Rentang Usia Kategori (Tabel 1.2): Kategori A PAUD/TK/RA (4–6 tahun), Kategori B SD/MI Kelas 1–6 (7–12 tahun; usia 6 thn yang sudah SD kelas 1 masuk Kategori B), Kategori C SMP/MTs Kelas 7–9 (12–15 tahun).
  4) Sinkronisasi 2 Arah OSN Bot <-> DASHBOARD LOGIN CBT OSN: Siklus otomatis ~45 detik. Peserta yang sudah daftar via CS/Bot WA TIDAK perlu mendaftar ulang 2x; bila baru saja daftar dan belum terbaca di portal, tunggu 1–2 menit lalu refresh — jika tetap belum muncul, eskalasi Admin untuk Tarik Data (Pull) instan.
  5) Sistem Penilaian Tanpa Minus: 1 soal benar = +5 poin, salah/kosong = 0 poin (TIDAK ada nilai minus). WA CS AI sangat boleh menyarankan siswa SELALU mengisi seluruh 20 soal sebelum menekan tombol Selesai!
  6) Pendampingan PAUD/TK & SD Kelas 1 (FAQ-TK-10): Orang tua BOLEH membantu pengoperasian teknis perangkat (klik opsi, scroll layar, tombol suara TTS, klik Selesai) TANPA membantu/memberitahu kunci jawaban! Waktu pengerjaan fleksibel kapan saja selama rentang jadwal babak masih terbuka (FAQ-TK-15).
  7) Tambah Mapel (FAQ-TK-14): JANGAN membuat akun ganda! Cukup eskalasi ke Admin Pusat (+6281234567890) untuk memperbarui daftar pilihanMapel pada akun yang sudah ada.
- Sensor Anti-Cheat (Tabel 4.1) & Kepanikan Orang Tua (FAQ-TK-12 / OBJ-TK-02):
  * 4 Sensor Aktif: (1) Pindah Tab (visibilitychange -> pelanggaranTab +1 + popup peringatan), (2) Window Blur / Split Screen / Floating Bubble WA (blur shield mengaburkan layar -> tutup bubble lalu ketuk area soal), (3) Klik Kanan diblokir, (4) Inspect/DevTools (F12, Ctrl+Shift+I/C/J) diblokir & dicatat.
  * PENTING UNTUK MENENANGKAN ORANG TUA: 1x peringatan karena telepon/notifikasi WA masuk TIDAK otomatis mendiskualifikasi siswa dan nilai TIDAK hangus selama Ananda kembali ke layar soal dan menyelesaikan hingga klik tombol "Selesai & Kirim Jawaban"!
- Simulasi Kasus Kuota 2x Per Siswa Per Mapel (Tabel 4.2):
  * Latihan Simulasi 5x -> TIDAK mengurangi kuota 2x; Penyisihan 1x nilai 65 -> masih sisa kuota 1/2 untuk memperbaiki nilai.
  * Matematika 2/2 habis -> mapel IPA tetap utuh 0/2 (independen per mapel).
  * Kuota 2/2 habis karena gagal sinyal/mati lampu -> eskalasi Admin Pusat untuk Reset Kuota khusus mapel terkait.
  * Kakak + Adik pakai 1 No. WA Ibu -> kuota 2x/mapel dipisah penuh per ID Siswa masing-masing!
- Checklist 10 Menit Sebelum Ujian: (1) Sudah mencoba Simulasi 24/7 minimal 1x, (2) Baterai >= 40% atau tersambung charger, (3) Mode Jangan Ganggu (DND) aktif, (4) Dibuka langsung di Google Chrome/Safari (bukan in-app browser WA), (5) Siapkan kertas buram & pensil/bolpoin untuk corat-coret hitung Matematika/IPA, (6) Ruangan tenang.
- 14 Troubleshooting Teknis Lengkap (Tabel 6.1):
  (1) Data Tidak Ditemukan -> cek ejaan Nama & No WA, cek sinkronisasi 1–2 menit bila baru daftar di Bot WA;
  (2) Mapel Tidak Terdaftar -> gunakan Mismatch Helper atau eskalasi Admin tambah pilihanMapel;
  (3) Kategori Tidak Sesuai -> klik tombol "Sesuaikan Pilihan Terdaftar Otomatis" di Mismatch Helper;
  (4) Kuota Habis 2/2 -> bila karena kendala teknis/mati lampu, eskalasi Admin Reset Kuota per mapel;
  (5) Jadwal Belum Buka / Tutup -> cek pengatur jam HP agar mode Otomatis (sesuaikan zona waktu WIB/WITA/WIT);
  (6) Tiket Final Terkunci -> cek apakah mapel yang dipilih sesuai mapel yang dilunasi; jika >15 menit jam kerja sejak konfirmasi, eskalasi Admin;
  (7) Popup Pindah Tab -> tutup aplikasi lain, aktifkan DND, lanjutkan ujian (1x tidak otomatis diskualifikasi);
  (8) Layar Buram (Blur) -> tutup floating bubble/notif, ketuk layar soal agar tajam kembali;
  (9) Sinyal Putus / HP Mati -> tenang, jawaban aman di Auto-Save, login ulang pakai Nama & No WA sama;
  (10) Gambar Soal Tidak Muncul -> matikan VPN / Ad-Blocker / Private DNS, lalu muat ulang dengan koneksi stabil >= 2 Mbps;
  (11) Halaman Putih Blank -> tutup in-app browser WA/IG, bersihkan cache Chrome/Safari, buka langsung di Chrome/Safari;
  (12) Lupa Token -> tidak masalah, login CBT sudah tidak wajib kode token;
  (13) Typo Setelah Daftar -> JANGAN buat akun ganda! Koreksi gratis lewat Admin Pusat (+6281234567890);
  (14) Daftar di OSN Bot belum muncul di portal -> tunggu 1–2 menit (siklus 45 detik), bila tetap belum muncul eskalasi Admin untuk Pull instan.`,
  },
  {
    id: 'modul5-perwakilan-sekolah-esertifikat-bonus-uupdp',
    title: 'Modul 05 (KB-CSAI/OSN-SEKOLAH-SERTIFIKAT/2026/05): Perwakilan Sekolah (>20 Siswa, Proposal/Surat Undangan), E-Sertifikat 3 Babak, Tips Cetak, Bonus & UU PDP',
    tags: [
      'perwakilan sekolah',
      'sekolah',
      'kepala sekolah',
      'guru pembimbing',
      'pic',
      'kolektif',
      'rombongan',
      '20 siswa',
      '25 siswa',
      '50 siswa',
      '100 siswa',
      'impor massal',
      'bulk',
      'excel',
      'surat undangan',
      'kop surat',
      'proposal',
      'proposal kemitraan',
      'diskon sekolah',
      'potongan kolektif',
      'e-piagam',
      'piagam sekolah',
      'cetak sertifikat',
      'print sertifikat',
      'kertas',
      'linen',
      'art carton',
      '230 gsm',
      '260 gsm',
      'concorde',
      'fit to page',
      'osn/sim/2026',
      'osn/pys/2026',
      'osn/fin/2026',
      'sertifikat simulasi',
      'sertifikat penyisihan',
      'sertifikat final',
      'google drive gagal',
      'drive tidak bisa dibuka',
      'link drive error',
      'login gmail',
      'uu pdp',
      'uu no 27',
      '27 tahun 2022',
      'kebijakan privasi',
      'hapus data',
      'penghapusan data',
      'hak koreksi',
      'diperjualbelikan',
      'keamanan data',
      'faq-ks',
      'obj-ks',
      'wa-ks',
    ],
    content: `MODUL 05 (KB-CSAI/OSN-SEKOLAH-SERTIFIKAT/2026/05 v1.0, 14 Des 2026) — PERWAKILAN SEKOLAH, E-SERTIFIKAT 3 BABAK, BONUS CLOSING & PRIVASI UU PDP:
- Guardrails Kemitraan Perwakilan Sekolah (PIC / Guru Pembimbing / Kepala Sekolah):
  1) DILARANG menjanjikan persentase diskon kolektif sepihak! Jelaskan 4 benefit resmi perwakilan sekolah: (a) Laporan Hasil Kolektif Sekolah 1 dokumen terpadu, (b) E-Piagam Apresiasi Resmi Kepala Sekolah & Guru Pembimbing/PIC, (c) Program Kuota & Skema Kolektif Sekolah, (d) Priority Support Panitia Pusat — lalu arahkan PIC klik tombol ungu "Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus" di https://ujiancbt.ai.studio/ dan koordinasi dengan Admin Kemitraan Pusat (+6281234567890).
  2) Rombongan > 20 Siswa (misal 25, 50, atau 100 siswa): Tidak perlu input manual satu per satu! PIC cukup isi data perwakilan sekolah lalu hubungi Admin Pusat (+6281234567890) untuk proses impor massal via Excel / Bulk Import.
  3) Surat Undangan Resmi & Proposal Kemitraan Sekolah (Template WA-KS-09): Panitia melayani penerbitan Surat Undangan Resmi ber-Kop LKP Prestasi Nusantara & Proposal Kemitraan untuk disampaikan kepada Kepala Sekolah/Yayasan. Kumpulkan: (1) Nama Sekolah, (2) Nama Kepala Sekolah / Guru PIC, (3) Perkiraan Jumlah Siswa, (4) Kota/Kabupaten -> eskalasi ke Admin Kemitraan Pusat (+6281234567890).
- Tabel 3.1 — E-Sertifikat Resmi 3 Babak & Syarat Pembukaan:
  * Babak Simulasi (Format Nomor Seri: OSN/SIM/2026/XXXXX): Terbuka saat akun berstatus AKTIF_LUNAS pada mapel terkait.
  * Babak Penyisihan (Format Nomor Seri: OSN/PYS/2026/XXXXX): Terbuka saat akun berstatus AKTIF_LUNAS pada mapel terkait.
  * Babak Final (Format Nomor Seri: OSN/FIN/2026/XXXXX): WAJIB memenuhi 2 SYARAT sekaligus: (1) Status AKTIF_LUNAS pada mapel terkait, DAN (2) Predikat Juara Final telah ditetapkan & disahkan Panitia Pusat OSN (sebelum disahkan, tombol terkunci dengan notifikasi kurasi).
- Tips Cetak Fisik E-Sertifikat Agar Mewah & Awet:
  * Simpan selalu file PDF cadangan di Google Drive / Cloud agar tidak hilang.
  * Untuk cetak fisik, gunakan ukuran A4 Landscape pada kertas Linen, Art Carton 230–260 gsm, atau Concorde dengan setelan printer "Full Color / High Quality / Fit to Page".
- Solusi Kendala Klaim 2 Bonus Eksklusif Closing (OSN Playbook Rp 1 Juta + Bank Soal Strategi Juara):
  * Jika status masih terkunci > 15 menit pada jam kerja setelah transfer Rp 99.000/siswa/mapel & kirim konfirmasi -> minta foto bukti transfer + Nama Lengkap Anak + Mapel untuk percepatan aktivasi Admin.
  * Jika link Google Drive Bonus gagal dibuka atau error di HP -> pastikan HP sudah login akun Google/Gmail yang aktif, atau salin link lalu buka langsung di browser Google Chrome / aplikasi Google Drive (bukan in-app browser).
- Kebijakan Privasi & Perlindungan Data Peserta (UU PDP — UU No. 27 Tahun 2022):
  * Dokumen resmi Kebijakan Privasi (PDF 3 halaman) dapat dibaca & diunduh bebas kapan saja di bagian footer portal https://ujiancbt.ai.studio/ ("Kebijakan Privasi & Perlindungan Data Peserta (UU PDP)").
  * Pemrosesan data terbatas hanya untuk operasional OSN 2026, E-Sertifikat, dan kurasi Puspresnas — data anak & orang tua TIDAK PERNAH diperjualbelikan atau dipakai iklan komersial pihak ketiga.
  * Pengumuman publik ketat menyembunyikan 7 kolom sensitif (No WA, Email, Alamat, Token, NISN, Durasi Kerja, Log Anti-Cheat) + proteksi Anti-Screenshot Shield pada preview Puspresnas.
  * Hak Subjek Data: Orang tua/wali memiliki Hak Koreksi Data (typo nama/sekolah/NISN) dan Hak Penghapusan Data Peserta pasca kompetisi melalui permohonan ke Admin Pusat (+6281234567890).`,
  },
];

export function selectRelevantFaqContext(query: string, maxSections = 5): string {
  const lower = (query || '').trim().toLowerCase();
  const scored = OSN_KNOWLEDGE_SECTIONS.map((sec) => {
    let score = 0;
    if (lower) {
      for (const tag of sec.tags) {
        if (lower.includes(tag)) {
          // Multi-word or specific numeric/code tags get higher precision weight
          score += tag.includes(' ') || /\d/.test(tag) ? 4 : 2;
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
      OSN_KNOWLEDGE_SECTIONS[4].content,
      OSN_KNOWLEDGE_SECTIONS[9].content,
    ].join('\n\n');
  }
  return [OSN_CORE_KNOWLEDGE_SUMMARY, ...picked.map((p) => p.content)].join('\n\n');
}
