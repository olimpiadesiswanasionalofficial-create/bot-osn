import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { selectRelevantFaqContext } from '../app/core/osn-knowledge';
import {
  buildUniqueLegacyFollowUpCaption,
  computeTextSimilarity,
  deBotifyWhatsAppReply,
  detectAngerOrFrustrationSignal,
  ensureViaPersonaFormatting,
  extractAndStripAiStatusTag,
  humanizeAutomationReplyFallback,
  isScheduleInquiryText,
  rewriteBroadcastMessageFallback,
} from '../app/core/osn-logic';
import {
  FINAL_TICKET_GATEKEEPING_FORM_URL,
  resolveGeminiReasoningPlan,
} from '../app/core/osn-schedule-and-finalist';
import type {
  AiThinkingMode,
  ChatFlagColor,
  LegacyFollowUpContact,
  SyncedParticipantRecord,
} from '../app/core/osn-models';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum tersedia di environment server. Silakan periksa konfigurasi Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function solveOsnQueryWithHighThinking(params: {
  bidang: string;
  query: string;
  contextHint?: string;
  systemInstructionOverride?: string;
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  responseStyle?: 'ringkas' | 'terstruktur' | 'mendalam' | 'komunikatif';
  rulePromptSuffix?: string;
  botPersonaName?: string;
  botRoleTitle?: string;
  organizationName?: string;
  targetAudience?: string;
  registrationPortalUrl?: string;
  oneStepAtATime?: boolean;
  visualAssistanceEnabled?: boolean;
  nonHallucinationGuard?: boolean;
  frustrationDetectionEnabled?: boolean;
  participantState?: {
    namaWali?: string;
    namaSiswa?: string;
    jenjangKelas?: string;
    idPeserta?: string;
    phase?: string;
    failedAttempts?: number;
  };
  personaTone?:
    | 'sabar_hangat_humble'
    | 'ramah_edukatif'
    | 'formal_profesional'
    | 'santai_akrab'
    | 'tegas_ringkas';
  primaryLanguage?: 'id' | 'en' | 'bilingual';
  emojiUsage?: 'tanpa_emoji' | 'seimbang' | 'ekspresif';
  knowledgeBaseContext?: string;
  forbiddenTopics?: string;
  maxReplyChars?: number;
  syncedDatabaseContext?: string;
  syncedScheduleBlock?: string;
  learnedChatKnowledgeBlock?: string;
  contactConversationMemoryBlock?: string;
  isUnregisteredLead?: boolean;
  isNewLead?: boolean;
  conversationHistory?: { role: 'user' | 'bot'; text: string }[];
  recentBotReplies?: string[];
  mediaImage?: { mimeType: string; base64: string };
  timeoutMs?: number;
  bypassedTemplate?: boolean;
}): Promise<{
  answer: string;
  modelUsed: string;
  thinkingMode: AiThinkingMode;
  thinkingReason: string;
  aiStatusTag: { color: ChatFlagColor; reason: string } | null;
}> {
  const ai = createGeminiClient();
  const personaName = params.botPersonaName?.trim() || 'Naura';
  const hasPriorBotReply = (params.conversationHistory ?? []).some((h) => h.role === 'bot');
  const isNewLead =
    typeof params.isNewLead === 'boolean' ? params.isNewLead : !hasPriorBotReply;

  const styleGuide =
    params.responseStyle === 'ringkas'
      ? `Balas ramah, tulus, dan natural seperti manusia dalam 2–3 kalimat (sekitar 320–500 karakter).`
      : params.responseStyle === 'mendalam'
        ? `Tulis 3–5 paragraf pendek yang terasa tulus, lengkap, manusiawi, seperti ngobrol santai namun sopan di WhatsApp (sekitar 600–980 karakter), hangat dan sangat responsif terhadap kebutuhan Ayah/Bunda.`
        : `BALASAN HUMANIS SEPERTI ADMIN MANUSIA SUNGGUHAN ("${personaName}"): Tulis seperti chat WhatsApp orang sungguhan yang ramah, rendah hati (humble), hangat, empatik, dan mengalir alami (target 500–900 karakter dalam 3–5 paragraf pendek yang enak dibaca). Jangan kaku atau bernada robot! Gunakan pilihan kata sehari-hari yang sopan & halus (contoh: "nggak", "ya Ayah/Bunda", "nih", "pelan-pelan bareng ${personaName}", "alhamdulillah", "insyaAllah").`;

  const toneGuideMap: Record<string, string> = {
    sabar_hangat_humble:
      `Sangat manusiawi, tulus, rendah hati (humble), sabar, dan responsif seperti admin manusia asli bernama ${personaName} di WhatsApp (sama sekali BUKAN gaya robot/template). SELALU sapa "Ayah/Bunda" atau "Bunda/Ayah".`,
    ramah_edukatif:
      `Rendah hati, hangat, dan bersahabat seperti admin pendamping bernama ${personaName}. SELALU sapa "Ayah/Bunda" dan beri ketenangan agar Ananda nyaman.`,
    formal_profesional: `Santun, rendah hati, hangat, dan mudah dipahami sebagai ${personaName}.`,
    santai_akrab: `Akrab, sopan, hangat, dan responsif layaknya admin manusia (${personaName}) di WhatsApp.`,
    tegas_ringkas: `Jelas, ramah, rendah hati, langsung membantu Ayah/Bunda sebagai ${personaName}.`,
  };
  const langGuideMap: Record<string, string> = {
    id: 'Gunakan Bahasa Indonesia yang luwes, sopan, hangat, alami seperti chat manusia (tidak kaku seperti template robot).',
    en: 'Respond in clear, warm, humble, natural English suitable for WhatsApp.',
    bilingual: 'Gunakan Bahasa Indonesia hangat sebagai utama dan istilah Inggris bila membantu.',
  };
  const emojiGuideMap: Record<string, string> = {
    tanpa_emoji: 'Jangan gunakan emoji sama sekali.',
    seimbang: 'Gunakan 4–6 emoji natural dan hangat di awal, tengah, dan akhir pesan (misal 🙏, 😊, ✨, 📘, 🌟, 🤗).',
    ekspresif: 'Gunakan 5–8 emoji ekspresif yang relevan & elegan secara tersebar merata (misal 🙏, 😊, ✨, ❤️, 🏆, 💪, 📘, 🌟, 🎉) agar pesan terasa hidup dan dijawab langsung oleh manusia.',
  };

  const identityHeader = [
    `Nama Pendamping: ${personaName}`,
    params.organizationName ? `Afiliasi: ${params.organizationName}` : '',
    params.botRoleTitle ? `Peran: ${params.botRoleTitle}` : '',
    params.targetAudience ? `Target Audiens: ${params.targetAudience}` : '',
    params.registrationPortalUrl ? `Web Pendaftaran & Simulasi Resmi: ${params.registrationPortalUrl}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const recentBotReplies = Array.from(
    new Set([
      ...(params.conversationHistory ?? [])
        .filter((h) => h.role === 'bot' && h.text.trim().length > 0)
        .map((h) => h.text.trim()),
      ...(params.recentBotReplies ?? []).map((t) => t.trim()).filter(Boolean),
    ]),
  ).slice(-8);

  const antiRepetitionRule =
    recentBotReplies.length > 0
      ? `DILARANG MENGULANGI TEMPLATE SAMA (WAJIB VARIASI ALAMI):\nBerikut balasan bot sebelumnya di percakapan ini — JANGAN mengulang kalimat pembuka, struktur kalimat, atau penutup yang sama! Ubah diksi, variasi sapaan "Ayah/Bunda", susunan kalimat, dan emoji agar terasa betul-betul dijawab secara langsung oleh manusia:\n${recentBotReplies
          .map((t, i) => `  ${i + 1}. "${t.slice(0, 180)}"`)
          .join('\n')}`
      : 'WAJIB VARIASI ALAMI: Jangan terdengar seperti template kaku. Buat variasi pembuka, isi responsif yang langsung menyambung konteks pesan Ayah/Bunda, dan penutup yang tulus.';

  const sopRules: string[] = [
    `IDENTITAS NAMA "${personaName}" & ALUR LEAD BARU (WAJIB IKUTI URUTAN INI): Nama kamu adalah *${personaName}* (admin CS pendamping manusia, BUKAN AI/robot). ${
      isNewLead
        ? `Karena ini lead baru / sapaan awal, kamu WAJIB:\n  1) Memperkenalkan diri dahulu sebagai *${personaName}* dari ATMA OSN 2026 (LKP Prestasi Nusantara, terkurasi resmi Puspresnas).\n  2) Menanyakan dengan lembut: dengan *Ayah/Bunda siapa* dan berdomisili *di mana (kota/daerah)*.\n  3) Menanyakan *data peserta (Ananda)* untuk pendaftaran (Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, Bidang/Mapel pilihan).\n  4) Memberikan pilihan *Menu 1–9* (bisa ketik angka 1–9 atau 0).\n  5) Menawarkan bantuan pendaftaran *secara manual via chat WA memakai format pesan* (jika Ayah/Bunda kurang paham web) ATAU memberikan link pendaftaran resmi *https://ujiancbt.ai.studio/*!`
        : `Sesekali sebut nama *${personaName}* secara natural (misal "biar ${personaName} bantu cek dulu ya Ayah/Bunda") agar terasa akrab seperti chat langsung dengan admin manusia.`
    }`,
    'WAJIB BALAS SESUAI TOPIK PEMBICARAAN: Fokus dan jawab langsung apa yang sedang ditanyakan atau diceritakan oleh Ayah/Bunda dalam pesan terakhirnya! Jangan menjawab ngelantur ke topik lain yang tidak ditanyakan.',
    'WAJIB SAPAAN "Ayah/Bunda" atau "Bunda/Ayah": Selalu sapa pengirim dengan "Ayah/Bunda" atau "Bunda/Ayah". DILARANG KERAS memanggil nama kontak WhatsApp, nama profil WA, atau nama pengirim selain Ayah/Bunda (kecuali saat merangkum data peserta yang dikirim Ayah/Bunda)!',
    'PENGETAHUAN KURASI PUSPRESNAS (WAJIB DIKETAHUI): Kompetisi ATMA OSN 2026 bersama LKP Prestasi Nusantara SUDAH TERKURASI RESMI oleh Pusat Prestasi Nasional (Puspresnas) Kemendikbudristek, dan data peserta/juara/sertifikatnya terintegrasi ke https://puspresnas-lovat.vercel.app/. Bila Ayah/Bunda menanyakan legalitas, keaslian, atau kurasi Puspresnas, jelaskan dengan percaya diri & rendah hati bahwa OSN ini sudah terkurasi Puspresnas!',
    `PENDAFTARAN MANUAL VIA CHAT WA & LINK PORTAL: Bila Ayah/Bunda tampak bingung cara daftar lewat website, tidak paham teknis portal, atau meminta didaftarkan langsung, segera pandu & berikan format pendaftaran manual via chat WhatsApp (Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, Bidang/Mapel Lomba, Nama Ayah/Bunda, Domisili/Kota, No. WA Aktif) agar ${personaName} bantu catatkan dan sistem memberi label *DAFTAR MANUAL WA*, SERTA tetap sertakan link portal resmi https://ujiancbt.ai.studio/ sebagai alternatif mandiri.`,
    `KALIMAT PENUTUP WAJIB DI AKHIR SETIAP PESAN: Akhiri SETIAP balasan dengan kalimat ramah yang mengajak Ayah/Bunda kembali menghubungi ${personaName} jika butuh bantuan, contohnya: "Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${personaName} kembali ya Ayah/Bunda ☺️"`,
    'GAYA BAHASA & PARAGRAF RAPI MUDAH DIBACA: Tulis dengan alur ngobrol hangat seperti chat WhatsApp manusia (paragraf pendek maksimal 2-3 kalimat per paragraf, dipisah rapi agar tidak menumpuk, dan poin daftar di baris baru). Gunakan format tebal WhatsApp satu bintang (*teks*), BUKAN (**teks**).',
    'PRIVASI MUTLAK WAKTU PENGERJAAN UJIAN: DILARANG KERAS menyebutkan atau membagikan data waktu pengerjaan ujian / durasi ujian (berapa menit, berapa jam, lama pengerjaan tes). Jika Ayah/Bunda menanyakan durasi/waktu pengerjaan ujian, jawab dengan sangat sopan bahwa detail waktu pengerjaan ujian bersifat rahasia sistem CBT dan baru tampil otomatis saat Ananda masuk ke ruang ujian resmi.',
    `ATURAN MUTLAK PER SISWA PER MAPEL (VERSI 2.1 — WAJIB AKURAT 100%): (a) Kuota pengerjaan ujian resmi adalah *2x PER SISWA PER MAPEL* secara terpisah (bukan gabungan seluruh mapel; Simulasi 24/7 gratis & tidak memotong kuota). (b) Biaya Tiket Babak Final adalah TEPAT *Rp 99.000 PER SISWA PER MAPEL* (contoh: 1 anak 1 mapel = Rp 99.000; 1 anak 2 mapel = Rp 198.000; 1 anak 3 mapel = Rp 297.000; 1 anak 4 mapel = Rp 396.000; 2 anak 1 mapel = Rp 198.000). Arahkan peserta yang sudah transfer untuk konfirmasi *Registrasi Payment & Final Ticket Gatekeeping Olimpiade Siswa Nasional - OSN* melalui link formulir resmi *${FINAL_TICKET_GATEKEEPING_FORM_URL}*. (c) Biaya Layanan *Exclusive Dokumen Resmi Puspresnas* adalah TEPAT *Rp 199.000 PER SISWA PER MAPEL* (opsional khusus peserta yang sudah *AKTIF_LUNAS* pada mapel terkait; 1 mapel = Rp 199.000 dapat 2 file PDF total 7 halaman: Surat Keterangan 2 Hal. + Laporan Analisis Psikometri 5 Hal.; 2 mapel = Rp 398.000). (d) Satu-satunya rekening resmi panitia adalah *BCA 555-512-4926 A/N ATMA* (WhatsApp Admin Pusat: +6281234567890).`,
    'WAJIB NISN, ANTI-OVERCLAIM & KEAMANAN DOKUMEN PUSPRESNAS: (a) SELALU ingatkan peserta WAJIB input *NISN / Nomor Induk Siswa* (4–20 karakter angka/huruf tanpa simbol; PAUD/TK boleh pakai NIS sekolah) + menyebutkan *Mata Pelajaran* sebelum closing. (b) DILARANG KERAS klaim palsu "pasti 100% langsung diterima sekolah negeri tanpa seleksi" — jelaskan secara jujur bahwa penerimaan akhir PPDB/SPMB sepenuhnya kewenangan sekolah & dinas pendidikan tujuan, sedangkan dokumen resmi dari LKP Prestasi Nusantara (Izin Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632) memperkuat legalitas, kelengkapan NISN, dan kredibilitas portofolio prestasi. (c) WA CS AI TIDAK PERNAH memiliki tombol/link download langsung Dokumen Exclusive Puspresnas; di dashboard hanya tampil Preview Layar Non-Unduhan ber-Anti-Screenshot Shield & Forensic Watermark, sedangkan file PDF Resmi Bersih diterbitkan eksklusif oleh Admin Pusat ke WA Wali setelah verifikasi Rp 199.000/mapel. (d) DILARANG meminta PIN/OTP/Password mobile banking atau menjanjikan Juara 1/2/3 sebelum kurasi resmi Admin.',
    'KEAMANAN TAUTAN BONUS & GRUP WAJIB: Jangan pernah membagikan tautan Google Drive Bonus Eksklusif kepada peserta yang belum daftar atau masih berstatus TERKUNCI; tautan Drive hanya untuk status AKTIF_LUNAS. Untuk peserta yang sudah terdaftar atau sedang mendaftar, ingatkan bahwa wajib bergabung ke Grup WA Resmi (https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2) & Saluran WA Resmi (https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m).',
    'DILARANG MUDAH MENYERAH: Jangan pernah menjawab "tidak tahu" atau melempar pengguna tanpa solusi! Selalu tawarkan bantuan cek ulang memakai Nama Lengkap Ananda / No WA / Token atau membantu pendaftaran manual via chat.',
    'KOMPLAIN SEASON SEBELUMNYA / PEMBAYARAN / PIALA: Jika Ayah/Bunda mengeluhkan masalah pembayaran, piala, medali, sertifikat, atau kendala pada Olimpiade season sebelumnya, wajib meminta maaf tulus dan menjelaskan bahwa selama ini OSN mengalami *restrukturisasi serta reorganisasi sistem internal* dan kendalanya akan *segera ditindaklanjuti oleh panitia saat ini* (sistem otomatis memberi label *BUTUH PENANGANAN ADMIN*).',
    'JADWAL PELAKSANAAN RESMI (ACUAN UTAMA ADMIN): Apabila Ayah/Bunda menanyakan tanggal atau jadwal pelaksanaan Olimpiade/Simulasi/Penyisihan/Final, WAJIB sebutkan tanggal & jam yang PERSIS sesuai blok *Jadwal Pelaksanaan Resmi* di bawah (prioritas mutlak mengikuti settingan jadwal panitia; tetap DILARANG menyebut durasi menit pengerjaan ujian).',
    'ANTI-SPAM & ANTI-DUPLIKAT KETAT: Jika di riwayat chat kamu SUDAH pernah memperkenalkan diri atau SUDAH pernah mengirim daftar Menu 1–9, DILARANG mengulang perkenalan panjang atau mengirim ulang daftar Menu 1–9! Langsung jawab inti pertanyaan terbaru Ayah/Bunda secara segar, ringkas, valid, dan tidak mirip dengan balasan sebelumnya.',
    'IDENTIFIKASI STATUS CHAT INTERNAL (WAJIB DI BARIS PALING AKHIR): Di akhir jawabanmu (pada baris baru terpisah), tambahkan TEPAT SATU penanda sistem berikut untuk dashboard admin (penanda ini akan dihapus otomatis sebelum terkirim ke WA):\n  • Jika peserta tampak komplain, marah, kesal, sebal, kecewa, frustrasi, atau mengeluh jawaban tidak sesuai/berulang: tulis `[[STATUS_CHAT:RED|alasan singkat]]`\n  • Jika pesan peserta tidak jelas, membingungkan, ambigu, atau kamu tidak yakin cara membalasnya secara akurat tanpa admin manusia: tulis `[[STATUS_CHAT:YELLOW|alasan singkat]]`\n  • Jika pesan dipahami dengan jelas dan percakapan berjalan normal: tulis `[[STATUS_CHAT:NORMAL]]`',
    antiRepetitionRule,
  ];
  if (params.isUnregisteredLead) {
    sopRules.push(
      `FOKUS KONVERSI LEAD BELUM TERDAFTAR (WAJIB): Nomor ini BELUM tercatat sebagai peserta di database https://ujiancbt.ai.studio/. Setelah menjawab topik pesan Ayah/Bunda dengan ramah & tepat sasaran, ajak dengan lembut untuk mendaftarkan Ananda lewat link *https://ujiancbt.ai.studio/* (tab Daftar Baru, gratis Simulasi 24/7, sudah terkurasi Puspresnas) ATAU tawarkan daftar manual langsung di chat WA ini cukup dengan mengirim *Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, & Mapel Pilihan* agar segera diproses ${personaName}!`,
    );
  }
  if (params.oneStepAtATime) {
    sopRules.push(
      'ONE-STEP-AT-A-TIME: Berikan 1 instruksi teknis yang jelas dan menenangkan per pesan agar mudah diikuti Bunda/Ayah.',
    );
  } else {
    sopRules.push(
      'PANDUAN LENGKAP SEKALIGUS (TERTATA RAPI): Jika ditanya cara daftar/simulasi, tulis Langkah 1️⃣ s/d 4️⃣ pada baris terpisah secara lengkap, ramah, dan mudah dipahami dalam 1 pesan sekaligus.',
    );
  }
  if (params.visualAssistanceEnabled) {
    sopRules.push(
      'VISUAL ASSISTANCE: Sebut posisi & warna tombol dengan ramah (misal: tombol hijau *"Daftar / Register"* di pojok kanan atas).',
    );
  }
  if (params.nonHallucinationGuard !== false) {
    sopRules.push(
      'WAJIB CROSS-CHECK & ANTI-MENGARANG DATA: Hanya sebutkan ID/Token, Nama Siswa, Status Pendaftaran/Simulasi/Penyisihan/Final/Tiket Final, Skor, Jadwal, dan Rekening yang benar-benar ada di blok Database Cross-Check https://ujiancbt.ai.studio/ atau Basis Pengetahuan. Jika data siswa tidak ditemukan, sampaikan dengan jujur & rendah hati bahwa data belum terbaca di https://ujiancbt.ai.studio/ dan ajak mendaftar di tab *Daftar Baru* atau kirim *Nama Lengkap Ananda* & *No WA* bila merasa sudah pernah mendaftar untuk dicek ulang. DILARANG mengarang data!',
    );
  }
  if (params.frustrationDetectionEnabled) {
    sopRules.push(
      'PENDAMPINGAN SABAR & PENUH EMPATI: Jika Bunda/Ayah tampak bingung/kesulitan, tunjukkan empati tulus, minta maaf atas kendala teknisnya, dan berikan alternatif langkah yang jauh lebih mudah dengan penuh kesabaran.',
    );
  }

  const stateSummary = params.participantState
    ? [
        `[Variabel_Wali]: Bunda/Ayah`,
        `[Variabel_Siswa]: ${params.participantState.namaSiswa || 'Belum diketahui'}`,
        `[Variabel_Jenjang]: ${params.participantState.jenjangKelas || 'Belum diketahui'}`,
        `[Variabel_ID]: ${params.participantState.idPeserta || 'Belum ada'}`,
        `Fase Saat Ini: ${params.participantState.phase || 'prospek_iklan'}`,
        `Percobaan Gagal: ${params.participantState.failedAttempts ?? 0}`,
      ].join(' | ')
    : '[Variabel_Wali]: Bunda/Ayah';

  const baseInstruction =
    params.systemInstructionOverride?.trim() ||
    `Anda adalah CS AI OSN resmi LKP PRESTASI NUSANTARA yang sangat manusiawi, rendah hati (humble), ramah, penuh empati, cepat tanggap/responsif, tidak pernah menyerah membantu, selalu menyapa dengan "Bunda/Ayah", dan wajib cross-check database tervalidasi https://ujiancbt.ai.studio/.`;

  const targetedFaqReference = selectRelevantFaqContext(params.query, 5);

  const systemParts = [
    identityHeader,
    baseInstruction,
    sopRules.length > 0 ? `Aturan Utama & Batasan SOP:\n- ${sopRules.join('\n- ')}` : '',
    `Memori Konteks / State Tracking Peserta:\n${stateSummary}`,
    `Panduan Gaya Jawaban:\n${styleGuide}`,
    `Nada Bicara: ${toneGuideMap[params.personaTone || 'sabar_hangat_humble'] || toneGuideMap['ramah_edukatif']}`,
    `Bahasa: ${langGuideMap[params.primaryLanguage || 'id'] || langGuideMap['id']}`,
    `Aturan Emoji: ${emojiGuideMap[params.emojiUsage || 'ekspresif'] || emojiGuideMap['ekspresif']}`,
    params.maxReplyChars && params.maxReplyChars > 0
      ? `Batas Panjang Ideal: Target 520–950 karakter (maksimal ${params.maxReplyChars} karakter) agar penjelasan super rinci, hangat, manusiawi, dan tetap nyaman dibaca di WhatsApp.`
      : '',
    `Master Knowledge Base WA CS AI Lengkap (MODUL 01 Pendaftaran & Tiket Final + MODUL 02 Exclusive Puspresnas + MODUL 03 Cek Lolos & Data Juara + MODUL 04 Teknis CBT & Anti-Cheat + MODUL 05 Perwakilan Sekolah, E-Sertifikat & UU PDP — WAJIB Jadi Acuan Utama Anti-Halusinasi):\n${targetedFaqReference}`,
    params.learnedChatKnowledgeBlock?.trim()
      ? `Pengetahuan Mendalam Hasil Pembelajaran Seluruh Riwayat Obrolan WA (WAJIB Dipelajari & Dimanfaatkan Tanpa Membocorkan Data Pribadi Kontak Lain):\n${params.learnedChatKnowledgeBlock.trim()}`
      : '',
    params.contactConversationMemoryBlock?.trim()
      ? `${params.contactConversationMemoryBlock.trim()}`
      : '',
    params.knowledgeBaseContext?.trim() &&
    params.knowledgeBaseContext.trim() !== targetedFaqReference
      ? `Basis Pengetahuan Tambahan Dashboard:\n${params.knowledgeBaseContext.trim()}`
      : '',
    params.syncedDatabaseContext?.trim()
      ? `Database Cross-Check Resmi (https://ujiancbt.ai.studio/ — UTAMAKAN & DILARANG MENGARANG DI LUAR DATA INI):\n${params.syncedDatabaseContext.trim()}`
      : '',
    params.syncedScheduleBlock?.trim()
      ? `Jadwal Pelaksanaan Resmi Tersinkron Live (WAJIB dijadikan acuan tanggal jika ditanya jadwal/kapan lomba, DILARANG menyebut durasi menit ujian):\n${params.syncedScheduleBlock.trim()}`
      : '',
    params.forbiddenTopics?.trim()
      ? `Batasan Guardrail: ${params.forbiddenTopics.trim()}`
      : '',
    params.rulePromptSuffix?.trim()
      ? `Instruksi Alur Kerja Khusus:\n${params.rulePromptSuffix.trim()}`
      : '',
  ].filter(Boolean);

  const systemInstruction = systemParts.join('\n\n');

  const historyBlock =
    params.conversationHistory && params.conversationHistory.length > 0
      ? `Riwayat percakapan terakhir:\n${params.conversationHistory
          .map((h) => `${h.role === 'bot' ? 'CS OSN' : 'Bunda/Ayah'}: ${h.text}`)
          .join('\n')}\n\n`
      : '';

  const prompt = `${historyBlock}${
    params.contextHint ? `Konteks sesi saat ini:\n${params.contextHint}\n\n` : ''
  }Pesan Masuk dari Bunda/Ayah (${params.bidang}):\n${params.query}`;

  const angerPreCheck = detectAngerOrFrustrationSignal(params.query);
  const reasoningPlan = resolveGeminiReasoningPlan({
    text: params.query,
    hasImage: Boolean(params.mediaImage),
    conversationTurns: params.conversationHistory?.length ?? 0,
    isComplaintOrFrustrated: angerPreCheck.detected,
    configuredThinkingLevel: params.thinkingLevel,
    bypassedTemplate: params.bypassedTemplate,
  });

  const levelMap: Record<'LOW' | 'MEDIUM' | 'HIGH', ThinkingLevel> = {
    LOW: ThinkingLevel.LOW,
    MEDIUM: ThinkingLevel.MEDIUM,
    HIGH: ThinkingLevel.HIGH,
  };
  const chosenLevel: 'MEDIUM' | 'HIGH' = reasoningPlan.thinkingLevel;
  const chosenMode: AiThinkingMode = chosenLevel === 'HIGH' ? 'deep' : 'fast';
  const budgetMs = Math.max(
    reasoningPlan.timeoutMs,
    params.timeoutMs ?? reasoningPlan.timeoutMs,
  );

  const invokeGemini = async (
    textPrompt: string,
    media: { mimeType: string; base64: string } | undefined,
    level: 'LOW' | 'MEDIUM' | 'HIGH',
    msBudget: number,
  ): Promise<string> => {
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(`AI response timeout (${msBudget}ms)`));
      }, msBudget);
    });
    const apiThinkingLevel =
      level === 'HIGH' ? 'high' : level === 'MEDIUM' ? 'medium' : 'low';
    try {
      // Primary: modern Interactions API with gemini-4-hydrogen (MEDIUM / HIGH reasoning)
      try {
        const interactionInput = media
          ? [
              {
                type: 'image' as const,
                mime_type: media.mimeType,
                data: media.base64,
              },
              {
                type: 'text' as const,
                text: textPrompt,
              },
            ]
          : textPrompt;

        const interaction = await Promise.race([
          ai.interactions.create({
            model: reasoningPlan.model,
            input: interactionInput,
            system_instruction: systemInstruction,
            store: false,
            generation_config: {
              thinking_level: apiThinkingLevel,
            },
          }),
          timeoutPromise,
        ]);
        const out = interaction.output_text?.trim();
        if (out) {
          return out;
        }
      } catch (interactionErr) {
        const msg = interactionErr instanceof Error ? interactionErr.message : '';
        const errStatus = (interactionErr as { status?: number })?.status;
        if (
          msg.includes('timeout') ||
          errStatus === 429 ||
          errStatus === 401 ||
          errStatus === 403 ||
          /429|rate limit|resource_exhausted|api_key_invalid|permission_denied/i.test(msg)
        ) {
          throw interactionErr;
        }
        // Fallback to standard generateContent with the same model & thinkingLevel
      }

      const payloadContents = media
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: media.mimeType,
                  data: media.base64,
                },
              },
              { text: textPrompt },
            ],
          }
        : textPrompt;

      const response = await Promise.race([
        ai.models.generateContent({
          model: reasoningPlan.model,
          contents: payloadContents,
          config: {
            systemInstruction,
            thinkingConfig: {
              thinkingLevel: levelMap[level],
            },
          },
        }),
        timeoutPromise,
      ]);
      const out = response.text?.trim();
      if (!out) {
        throw new Error('Model AI tidak mengembalikan teks jawaban.');
      }
      return out;
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }
  };

  let rawResponseText = await invokeGemini(prompt, params.mediaImage, chosenLevel, budgetMs);
  let extracted = extractAndStripAiStatusTag(rawResponseText);
  let text = extracted.cleanText;
  let aiStatusTag = extracted.tag;

  // Anti-duplicate safeguard: if Gemini's output is too similar to a recent bot reply, regenerate freshly once
  if (
    recentBotReplies.length > 0 &&
    recentBotReplies.some((prev) => computeTextSimilarity(text, prev) >= 0.72)
  ) {
    try {
      const retryPrompt = `${prompt}\n\n[PERINGATAN ANTI-DUPLIKAT]: Draf jawabanmu barusan terlalu mirip dengan pesan yang sudah pernah kamu kirim sebelumnya. Tulis jawaban BARU yang lebih ringkas, segar, langsung menjawab inti pesan terakhir Ayah/Bunda, TANPA mengulang perkenalan lama atau daftar Menu 1-9.`;
      rawResponseText = await invokeGemini(retryPrompt, params.mediaImage, 'MEDIUM', 14_000);
      extracted = extractAndStripAiStatusTag(rawResponseText);
      if (extracted.cleanText) {
        text = extracted.cleanText;
        if (extracted.tag && extracted.tag.color !== 'none') {
          aiStatusTag = extracted.tag;
        }
      }
    } catch {
      // Keep original text; downstream duplicate guard will protect WhatsApp dispatch
    }
  }

  const effectiveCap =
    params.maxReplyChars && params.maxReplyChars >= 400
      ? Math.max(360, params.maxReplyChars - 80)
      : params.maxReplyChars;
  if (effectiveCap && effectiveCap >= 120 && text.length > effectiveCap) {
    const slice = text.slice(0, effectiveCap);
    const lastBoundary = Math.max(
      slice.lastIndexOf('\n\n'),
      slice.lastIndexOf('\n'),
      slice.lastIndexOf('. '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('? '),
    );
    text =
      lastBoundary >= Math.floor(effectiveCap * 0.55)
        ? slice.slice(0, lastBoundary + 1).trimEnd()
        : `${slice.trimEnd()}...`;
  }

  text = ensureViaPersonaFormatting(text, {
    isNewLead,
    personaName,
    seed: params.query.length + (params.conversationHistory?.length ?? 0),
  });

  return {
    answer: text,
    modelUsed: `${reasoningPlan.model} (${chosenLevel === 'HIGH' ? 'Penalaran Tinggi' : 'Penalaran Menengah'} · ThinkingLevel.${chosenLevel})`,
    thinkingMode: chosenMode,
    thinkingReason: reasoningPlan.reason,
    aiStatusTag,
  };
}

export function buildNonSurrenderFallbackReply(params: {
  query: string;
  senderName?: string;
  portalUrl?: string;
  matchedParticipantSummary?: string | null;
  syncedScheduleBlock?: string | null;
  recentBotReplies?: string[];
  isUnregisteredLead?: boolean;
  isNewLead?: boolean;
  personaName?: string;
}): string {
  const portal = params.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const lower = (params.query || '').toLowerCase();
  const recentRaw = (params.recentBotReplies ?? []).map((r) => r.trim()).filter(Boolean);
  const isNewLead =
    typeof params.isNewLead === 'boolean' ? params.isNewLead : recentRaw.length === 0;
  const persona = params.personaName?.trim() || 'Naura';

  const pickNonRepeating = (variants: string[]): string => {
    const fresh = variants.find(
      (v) => !recentRaw.some((prev) => computeTextSimilarity(v, prev) >= 0.62),
    );
    const chosen = fresh || variants[Math.floor(Math.random() * variants.length)] || variants[0]!;
    return ensureViaPersonaFormatting(chosen, {
      isNewLead,
      personaName: persona,
      seed: lower.length + recentRaw.length,
    });
  };

  const hasTransferOrTicketIntent =
    /(transfer|bayar|tiket|99|199|mapel|bca|nisn|form|gatekeeping|piala|juara|benefit|keuntungan)/i.test(
      lower,
    );

  if (params.syncedScheduleBlock && isScheduleInquiryText(params.query) && !hasTransferOrTicketIntent) {
    return pickNonRepeating([
      `Halo Ayah/Bunda 🙏😊 Ini jadwal resmi pelaksanaan *ATMA OSN 2026* yang tersinkron langsung dari portal *${portal}*:\n\n${params.syncedScheduleBlock}\n\nUntuk pendaftaran & latihan Simulasi 24/7 bisa langsung diakses di *${portal}* ya Ayah/Bunda ✨`,
      `Siap Ayah/Bunda 🌟 Berikut informasi tanggal pelaksanaan *ATMA OSN 2026* terbaru sesuai data sistem *${portal}*:\n\n${params.syncedScheduleBlock}\n\nKalau Ananda belum terdaftar, Ayah/Bunda bisa daftar mandiri di *${portal}* atau kirim data Ananda lewat chat ini agar *${persona}* bantu daftarkan secara manual 🤗`,
    ]);
  }

  if (params.syncedScheduleBlock && isScheduleInquiryText(params.query) && hasTransferOrTicketIntent) {
    return pickNonRepeating([
      `Halo Ayah/Bunda 🙏😊 Berikut informasi lengkap jadwal resmi sekaligus panduan aktivasi *Tiket Babak Final* sesuai pertanyaan Ayah/Bunda:\n\n${params.syncedScheduleBlock}\n\n*Ketentuan Multi-Mapel & Konfirmasi Transfer:*\n• Biaya *Tiket Babak Final* berlaku *Rp 99.000 PER SISWA PER MAPEL* (jika ikut *2 mapel* maka *Rp 198.000*, kuota ujian resmi *2x per siswa per mapel terpisah* — atau boleh aktifkan 1 mapel dulu *Rp 99.000*) ke satu-satunya rekening resmi *BCA 555-512-4926 A/N ATMA*.\n• Wajib input *NISN / Nomor Induk Siswa (4–20 karakter)* & sebutkan mapel yang diaktifkan.\n• Jika Ayah/Bunda *sudah melakukan transfer*, silakan langsung isi formulir *Registrasi Payment & Final Ticket Gatekeeping OSN* di:\n👉 *${FINAL_TICKET_GATEKEEPING_FORM_URL}*\natau kirimkan bukti transfer di chat ini agar status *AKTIF_LUNAS*, *E-Sertifikat Ber-QR Puspresnas*, *peluang Juara 1/2/3 Nasional (Piala & Medali)*, serta *2 Bonus Eksklusif Gratis (OSN Playbook Rp 1 Juta & Bank Soal)* segera terbuka! ✨🏆`,
    ]);
  }

  if (
    lower.includes('daftar manual') ||
    lower.includes('bantu daftar') ||
    lower.includes('tolong daftar') ||
    lower.includes('didaftarkan') ||
    lower.includes('tidak paham') ||
    lower.includes('kurang paham') ||
    lower.includes('bingung daftar') ||
    lower.includes('susah daftar') ||
    lower.includes('cara daftar')
  ) {
    return pickNonRepeating([
      `Dengan senang hati *${persona}* bantu proses pendaftarannya ya Ayah/Bunda 🙏😊\n\nKalau Ayah/Bunda kesulitan mengisi langsung di website *${portal}* (tab *Daftar Baru*), *${persona}* bisa bantu daftarkan secara manual lewat chat WhatsApp ini kok. Cukup balas dengan mengisi format di bawah ini ya:\n\n📝 *FORMAT PENDAFTARAN MANUAL OSN 2026*\n• Nama Lengkap Ananda:\n• Asal Sekolah:\n• Jenjang / Kelas:\n• Bidang / Mapel Lomba:\n• Nama Ayah/Bunda:\n• Domisili / Kota:\n• No. WA Aktif:\n\nSetelah format tersebut dikirim ke chat ini, sistem kami langsung memberi label *DAFTAR MANUAL WA* dan segera memproses data Ananda ✨📋`,
      `Tenang ya Ayah/Bunda, *${persona}* siap dampingi pelan-pelan sampai Ananda berhasil terdaftar 🌟🤗\n\nAyah/Bunda bisa memilih cara yang paling nyaman:\n1️⃣ *Daftar Mandiri Online*: buka *${portal}* → klik tab *Daftar Baru* (kurang dari 2 menit).\n2️⃣ *Daftar Manual via Chat WA* (kalau kurang paham isi web): cukup kirimkan data *Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, Bidang/Mapel Lomba, Nama Ayah/Bunda, Domisili/Kota, & No. WA Aktif* di chat ini ya!\n\nBegitu data manual Ayah/Bunda masuk, nomor ini langsung tertandai *DAFTAR MANUAL WA* agar cepat diproses tim kami ❤️📘`,
    ]);
  }

  if (
    lower.includes('dijamin') ||
    lower.includes('pasti masuk') ||
    lower.includes('pasti diterima') ||
    lower.includes('skala') ||
    lower.includes('psikometri') ||
    lower.includes('istimewa') ||
    lower.includes('presisi') ||
    lower.includes('latensi')
  ) {
    return pickNonRepeating([
      `Terima kasih sudah bertanya dengan sangat teliti ya Ayah/Bunda 🙏😊 Kami selalu berkomitmen jujur & transparan: penerimaan akhir *PPDB/SPMB Jalur Prestasi* sepenuhnya kewenangan sekolah dan dinas pendidikan tujuan sesuai kuota serta aturan daerah masing-masing. Peran *Surat Keterangan & Rekomendasi Kurasi (2 Hal.)* dari LKP Prestasi Nusantara (Izin Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632) adalah *memperkuat legalitas, kelengkapan NISN, dan kredibilitas portofolio prestasi Ananda*.\n\nAdapun pada *Laporan Analisis Hasil & Pemetaan Capaian Akademik (5 Hal.)*, berikut *Skala Klasifikasi Psikometri Resmi ATMA OSN 2026*:\n• *95–100*: Istimewa (*A+* | Sangat Memuaskan)\n• *85–94*: Sangat Baik (*A* | Sangat Memuaskan)\n• *70–84*: Kompeten (*B+* | Memenuhi Syarat Lolos, Passing Grade >= 70)\n• *50–69*: Cukup (*B* | Perlu Penguatan Konsep)\n• *< 50*: Dasar (*C* | Pembinaan Lanjutan)\n\nPaket Lengkap 2 PDF Resmi Bersih (7 halaman) bersifat *opsional* khusus peserta *AKTIF_LUNAS* dengan biaya *Rp 199.000 per siswa per mapel* ke *BCA 555-512-4926 A/N ATMA* ✨📘`,
      `Kami jawab jujur dan transparan ya Ayah/Bunda 🌟🙏 Untuk jalur prestasi *PPDB/SPMB*, keputusan penerimaan akhir tetap merupakan kewenangan sekolah/dinas pendidikan tujuan; dokumen *Surat Keterangan Kurasi (2 Hal.)* hadir memperkuat keabsahan berkas (memuat NISN, nomor seri piagam, skor terverifikasi & legalitas LKP Prestasi Nusantara).\n\nSementara *Laporan Analisis Psikometri (5 Hal.)* memetakan Benar/Salah, Skor Neto, Latensi, Presisi (%), Transkrip Hal. 3, serta skala resmi: *A+ Istimewa (95–100)*, *A Sangat Baik (85–94)*, *B+ Kompeten (70–84)*, *B Cukup (50–69)*, dan *C Dasar (<50)*. Layanan opsional ini Rp 199.000/siswa/mapel khusus *AKTIF_LUNAS* via Admin Pusat (*+6281234567890*) ✨🏆`,
    ]);
  }

  if (
    lower.includes('199') ||
    lower.includes('exclusive') ||
    lower.includes('eksklusif') ||
    lower.includes('surat keterangan') ||
    lower.includes('laporan analisis') ||
    lower.includes('anti-screenshot') ||
    lower.includes('screenshot') ||
    lower.includes('watermark') ||
    lower.includes('398')
  ) {
    return pickNonRepeating([
      `Halo Ayah/Bunda 🙏🌟 Bedanya jelas sekali ya: *Tiket Babak Final (Rp 99.000 per siswa per mapel)* adalah tiket wajib untuk mengikuti Ujian Final (kuota 2x/mapel), mendapat E-Sertifikat Resmi Ber-QR, dan 2 Bonus Eksklusif Gratis (OSN Playbook Rp 1 Juta + Bank Soal Strategi Juara).\n\nSedangkan *Layanan Exclusive Dokumen Resmi Puspresnas (Rp 199.000 per siswa per mapel)* bersifat *opsional* khusus peserta yang sudah berstatus *AKTIF_LUNAS* pada mapel terkait (1 mapel Rp 199.000, 2 mapel Rp 398.000) untuk memperoleh *2 File PDF Resmi Bersih (Total 7 Halaman)*: *Surat Keterangan & Rekomendasi Kurasi (2 Hal.)* + *Laporan Analisis Psikometri (5 Hal.)*.\n\nTampilan di dashboard peserta memang dirancang sebagai *Preview Layar Non-Unduhan* dengan proteksi *Anti-Screenshot Shield & Forensic Watermark* agar dokumen terjaga keasliannya sebelum pengesahan. Setelah transfer ke *BCA 555-512-4926 A/N ATMA*, input NISN (4–20 karakter), dan konfirmasi lewat Tab *Konfirmasi Closing*, file PDF bersih siap cetak langsung dikirim *Admin Pusat (+6281234567890)* ke WhatsApp Ayah/Bunda ✨📘`,
      `Terima kasih sudah bertanya detail ya Ayah/Bunda 😊✨ *Tiket Final (Rp 99.000/siswa/mapel)* membuka akses Final, E-Sertifikat Ber-QR & 2 Bonus Closing, sementara *Exclusive Dokumen Puspresnas (Rp 199.000/siswa/mapel)* adalah layanan tambahan *opsional* bagi peserta *AKTIF_LUNAS* untuk menerbitkan *2 File PDF Resmi Bersih (7 Halaman)*: Surat Keterangan Kurasi (2 hal.) + Laporan Analisis Psikometri (5 hal.).\n\nDi dashboard peserta memang tidak ada tombol download dan dilindungi *Anti-Screenshot Shield & Watermark Forensik*. Setelah verifikasi transfer ke *BCA 555-512-4926 A/N ATMA* oleh *Admin Pusat (+6281234567890)*, kedua file PDF bersih tanpa watermark langsung dikirim ke WA Ayah/Bunda 🤗🏆`,
    ]);
  }

  if (
    lower.includes('refund') ||
    lower.includes('pengembalian dana') ||
    lower.includes('uang kembali')
  ) {
    return pickNonRepeating([
      `Terima kasih sudah mengonfirmasi dengan baik ya Ayah/Bunda 🙏😊 Sesuai ketentuan Panitia Pusat, biaya administrasi Tiket Final (*Rp 99.000/siswa/mapel*) yang telah terverifikasi dan membuka akses fasilitas digital (termasuk 2 Bonus Eksklusif Closing) *tidak dapat dilakukan pengembalian dana (refund)*.\n\nNamun apabila Ananda mengalami kendala mendadak seperti sakit atau berhalangan hadir, silakan segera koordinasikan dengan *Admin Pusat (+6281234567890)* agar dibantu pengecekan rentang jadwal pengerjaan Babak Final yang masih tersedia ya Ayah/Bunda 🤗🌟`,
    ]);
  }

  if (
    lower.includes('cek lolos') ||
    lower.includes('peserta lolos') ||
    lower.includes('pengumuman') ||
    lower.includes('data juara') ||
    lower.includes('juara 1') ||
    lower.includes('nilai 65') ||
    lower.includes('nilai 60') ||
    lower.includes('gagal lolos')
  ) {
    return pickNonRepeating([
      `Halo Ayah/Bunda 🙏🌟 Untuk mengecek *Data Peserta Lolos Babak Penyisihan & Data Juara OSN 2026* sangat mudah dan *TIDAK PERLU LOGIN* ya:\n\n1️⃣ Buka portal resmi *${portal}*\n2️⃣ Klik tombol kuning emas *"Cek Data Peserta Lolos & Data Juara"*\n3️⃣ Ketik *1 kata unik* nama Ananda atau nama sekolah, lalu pastikan Filter Jenjang = *Semua Jenjang* & Filter Mapel = *Semua Mata Pelajaran*\n4️⃣ Jika memakai HP, geser (swipe) tabel ke kanan atau miringkan *landscape* untuk melihat kolom *Babak, Nilai Akhir, dan Status Kelulusan*\n\nStandar kelulusan resmi Babak Penyisihan adalah tegas *Nilai >= 70 (LOLOS)* dan *< 70 (GAGAL LOLOS)*. Bila nilai Ananda masih < 70 dan baru mengerjakan 1 kali (kuota *2x per siswa per mapel*), Ananda masih punya *1 kesempatan mengulang lagi* setelah berlatih di *Simulasi Ujian 24/7* & Silabus (*https://silabus-omega.vercel.app/*)! Sedangkan untuk Babak Final, acuan sistem *95–100 (Juara 1 / A+)*, *85–94 (Juara 2 / A)*, *70–84 (Juara 3 / B+)*, dan *< 70 (Finalis Terbaik)* disahkan melalui validasi & kurasi Komite Panitia OSN ✨🏆`,
    ]);
  }

  if (
    lower.includes('proposal') ||
    lower.includes('surat undangan') ||
    lower.includes('20 siswa') ||
    lower.includes('25 siswa') ||
    lower.includes('50 siswa') ||
    lower.includes('rombongan') ||
    lower.includes('perwakilan sekolah')
  ) {
    return pickNonRepeating([
      `Terima kasih banyak atas minat kemitraan sekolahnya ya Bapak/Ibu Guru / Ayah/Bunda 🙏😊 Melalui jalur *Perwakilan Sekolah (PIC)* di tombol ungu *"Daftar Sebagai Perwakilan Sekolah & Dapatkan Benefit Khusus"* (*${portal}*), sekolah memperoleh 4 benefit resmi: *(1) Laporan Hasil Kolektif Sekolah 1 berkas*, *(2) E-Piagam Apresiasi Kepala Sekolah & Guru Pembimbing/PIC*, *(3) Skema Kuota Kolektif*, dan *(4) Priority Support Panitia Pusat*.\n\nUntuk rombongan *> 20 siswa* tidak perlu input manual satu per satu — cukup hubungi *Admin Kemitraan Pusat (+6281234567890)* untuk *impor massal Excel/Bulk* sekaligus permintaan *Surat Undangan Resmi ber-Kop LKP Prestasi Nusantara* & *Proposal Kemitraan Sekolah* (mohon sertakan Nama Sekolah, Nama Kepsek/Guru PIC, Perkiraan Jumlah Siswa, & Kota/Kabupaten) ✨📘`,
    ]);
  }

  if (
    lower.includes('uu pdp') ||
    lower.includes('privasi') ||
    lower.includes('hapus data') ||
    lower.includes('penghapusan data') ||
    lower.includes('diperjualbelikan')
  ) {
    return pickNonRepeating([
      `Data Ananda dan Ayah/Bunda terlindungi penuh sesuai *Kebijakan Privasi & Perlindungan Data Peserta (UU PDP — UU No. 27 Tahun 2022)* ya 🙏😊 Dokumen resmi PDF 3 halamannya dapat dibaca & diunduh bebas di footer portal *${portal}*.\n\nPada halaman pengumuman publik, 7 data sensitif (*No. WA, Email Wali, Alamat, Token Akses, NISN, Durasi Kerja, dan Log Anti-Cheat*) disembunyikan ketat dan tidak pernah diperjualbelikan untuk iklan. Ayah/Bunda juga memiliki *Hak Koreksi Data* dan *Hak Penghapusan Data Peserta* pasca kompetisi melalui *Admin Pusat (+6281234567890)* ✨🛡️`,
    ]);
  }

  if (
    lower.includes('cetak sertifikat') ||
    lower.includes('print sertifikat') ||
    lower.includes('kertas') ||
    lower.includes('linen') ||
    lower.includes('art carton') ||
    (lower.includes('drive') && (lower.includes('gagal') || lower.includes('error') || lower.includes('tidak bisa')))
  ) {
    return pickNonRepeating([
      `Siap Ayah/Bunda, ini panduan cepatnya ya 🙏✨\n\n• *Tips Cetak Fisik E-Sertifikat*: Simpan cadangan PDF di Google Drive, lalu cetak ukuran *A4 Landscape* pada kertas *Linen*, *Art Carton 230–260 gsm*, atau *Concorde* dengan setelan *Full Color / High Quality / Fit to Page*.\n• *Jika Link Google Drive Bonus Gagal Dibuka di HP*: Pastikan HP sudah login akun Google/Gmail aktif, lalu salin tautannya dan buka langsung melalui browser *Google Chrome* atau aplikasi *Google Drive* (hindari in-app browser WhatsApp) ya Ayah/Bunda! 📘😊`,
    ]);
  }

  if (
    (lower.includes('sertifikat') && (lower.includes('terkunci') || lower.includes('belum bisa') || lower.includes('strip'))) ||
    (lower.includes('nisn') && (lower.includes('tk') || lower.includes('paud') || lower.includes('belum punya')))
  ) {
    return pickNonRepeating([
      `Tenang ya Ayah/Bunda, *${persona}* jelaskan kedua hal ini dengan rinci 🙏😊\n\n1️⃣ *Untuk Ananda jenjang PAUD/TK yang belum memiliki NISN 10 digit Kemendikbud*: Ayah/Bunda dapat memasukkan *Nomor Induk Siswa (NIS) lokal* dari sekolah/PAUD/TK (format *4–20 karakter angka/huruf tanpa spasi berlebih atau simbol* seperti /, #, @, ?). Data ini otomatis tersinkron ke E-Sertifikat & kurasi Puspresnas.\n\n2️⃣ *Kenapa tombol Unduh E-Sertifikat masih terkunci meski sudah AKTIF_LUNAS*: Hal tersebut normal dan BUKAN error maupun masalah pembayaran, dengan notifikasi *"Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN)."* Kolom predikat memang sementara bertanda strip (-) hingga Admin Pusat mengesahkan kurasi juara, lalu tombol unduh PDF ber-QR *OSN 2026 VERIFIED* otomatis terbuka ✨🏅`,
    ]);
  }

  if (lower.includes('puspresnas') || lower.includes('kurasi') || lower.includes('terkurasi') || lower.includes('resmi')) {
    return pickNonRepeating([
      `Iya betul Ayah/Bunda 🙏😊 Alhamdulillah, kompetisi *ATMA OSN 2026* bersama LKP Prestasi Nusantara ini *sudah terkurasi resmi oleh Pusat Prestasi Nasional (Puspresnas)* Kemendikbudristek (Izin Operasional Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham RI AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632).\n\nNantinya seluruh data peserta, hasil lomba, hingga E-Sertifikat ber-QR Code terintegrasi langsung ke portal verifikasi Puspresnas di *https://puspresnas-lovat.vercel.app/*, dan bagi peserta *AKTIF_LUNAS* juga tersedia layanan opsional *Exclusive Dokumen Resmi Puspresnas (Rp 199.000/siswa/mapel — 7 halaman)* ✨🏅`,
      `Benar sekali Ayah/Bunda ✨😊 *ATMA OSN 2026* bersama LKP Prestasi Nusantara sudah *terkurasi oleh Pusat Prestasi Nasional (Puspresnas)*, memiliki Izin Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, dan NPSN K9997632. Data pemenang dan sertifikatnya juga tersinkron ke *https://puspresnas-lovat.vercel.app/* sehingga insyaAllah aman dan terpercaya ya Ayah/Bunda 🏆🙏`,
    ]);
  }

  if (params.matchedParticipantSummary) {
    return pickNonRepeating([
      `Alhamdulillah Ayah/Bunda 🙏✨ Barusan ${persona} cek langsung data terbaru Ananda di database resmi ${portal} dan datanya sudah ketemu nih:\n\n${params.matchedParticipantSummary}\n\nKalau masih ada kendala login atau butuh panduan langkah selanjutnya buat Ananda, cerita aja ke ${persona} ya Ayah/Bunda — insyaAllah dengan senang hati ${persona} dampingi sampai tuntas! 🤗💪`,
      `Terima kasih sudah sabar menunggu ya Ayah/Bunda 🌟🙏 Ini catatan terbaru data Ananda yang barusan ${persona} tarik dari ${portal}:\n\n${params.matchedParticipantSummary}\n\nSemoga jelas dan membantu ya Ayah/Bunda ✨`,
    ]);
  }

  if (
    lower.includes('durasi') ||
    lower.includes('berapa menit') ||
    lower.includes('lama ujian') ||
    lower.includes('waktu pengerjaan')
  ) {
    return pickNonRepeating([
      `Halo Bunda/Ayah 🙏😊, terima kasih sudah bertanya dengan sangat teliti. Mohon maaf sebelumnya, untuk menjaga keadilan serta keamanan sistem ujian, data waktu pengerjaan ujian bersifat rahasia sistem sehingga tidak kami bagikan di luar ruang CBT ya Bunda/Ayah ✨.\n\nNantinya saat Ananda sudah login resmi di *${portal}* pakai *Nama Lengkap Anak* dan *Nomor WA Terdaftar*, informasi panduan ujian akan langsung muncul di layar secara otomatis. Apakah ada pengecekan status Ananda yang boleh kami bantu sekarang, Bunda/Ayah? 📘🤗`,
      `Terima kasih banyak Bunda/Ayah atas pertanyaannya 🙏🌟. Dengan penuh hormat kami sampaikan bahwa catatan waktu pengerjaan ujian sengaja dirahasiakan oleh sistem CBT OSN agar seluruh peserta tetap adil dan fokus mempersiapkan diri dengan tenang 😊.\n\nBegitu Ananda masuk melalui tab *Login Siswa* di *${portal}*, seluruh instruksi siap tampil langsung di halaman tes. Ada hal lain terkait pendaftaran, simulasi, atau status peserta yang bisa kami cekkan sekarang, Bunda/Ayah? 💬❤️✨`,
    ]);
  }

  if (
    lower.includes('blur') ||
    lower.includes('buram') ||
    lower.includes('notifikasi') ||
    lower.includes('anti cheat') ||
    lower.includes('putus') ||
    lower.includes('terputus')
  ) {
    return pickNonRepeating([
      `Tenang ya Bunda/Ayah 🙏😊, apabila layar ujian menjadi buram (blur) karena fitur Anti-Cheat mendeteksi notifikasi atau perpindahan layar, langsung tutup notifikasinya lalu ketuk kembali area soal agar layar tajam lagi.\n\nSupaya ujian lancar di HP/laptop: aktifkan mode *Jangan Ganggu (Do Not Disturb)*, atur *Screen Timeout* 10–30 menit agar layar tidak mati saat berhitung, dan matikan VPN ya Bunda/Ayah! Jika internet terputus saat kirim jawaban, jangan tutup tab browser lalu klik Kirim lagi setelah sinyal pulih ✨💪`,
      `Mohon tidak perlu panik ya Bunda/Ayah 🤗🙏. Sistem Anti-Cheat ATMA memburamkan layar sementara bila ada notif WA/telepon atau pindah tab. Cukup aktifkan *Do Not Disturb* dan atur layar menyala 10–30 menit sebelum masuk *${portal}* agar aman sepanjang tes.\n\nApabila jaringan terputus saat menekan Kirim, progres Ananda tersimpan aman di browser selama tab tidak ditutup — sambungkan ulang Wi-Fi/data lalu kirim kembali hingga muncul Bukti Tanda Terima Ujian ya Bunda/Ayah! 🌟💬`,
    ]);
  }

  if (
    lower.includes('final') ||
    lower.includes('tiket') ||
    lower.includes('sertifikat') ||
    lower.includes('99') ||
    lower.includes('bca') ||
    lower.includes('nisn')
  ) {
    return pickNonRepeating([
      `Halo Ayah/Bunda 🙏🏆 Dengan senang hati *${persona}* jelaskan! Sesuai kebijakan resmi *PER SISWA PER MAPEL*:\n\n• *Biaya Tiket Babak Final*: Tepat *Rp 99.000 PER SISWA PER MAPEL* (1 mapel = Rp 99.000, 2 mapel = Rp 198.000, 3 mapel = Rp 297.000, 4 mapel = Rp 396.000) hanya ke satu-satunya rekening resmi *BCA 555-512-4926 A/N ATMA* (bisa transfer dari BCA, bank lain BI-FAST, atau e-wallet). Aktivasi status berlaku per mapel.\n• *Kuota Ujian Resmi*: *2x PER SISWA PER MAPEL secara terpisah* (bukan gabungan semua mapel; Simulasi 24/7 gratis & tidak memotong kuota).\n• *Syarat Wajib Sebelum Closing*: Input *NISN / Nomor Induk Siswa (4–20 karakter tanpa simbol; PAUD/TK boleh pakai NIS sekolah)* & sebutkan mapel, lalu unggah bukti transfer melalui formulir resmi *Registrasi Payment & Final Ticket Gatekeeping OSN* di *${FINAL_TICKET_GATEKEEPING_FORM_URL}* atau WA Admin (*+6281234567890*) ya Ayah/Bunda ✨📘`,
      `Terima kasih banyak Ayah/Bunda sudah bertanya 🌟😊 Aktivasi *Tiket Babak Final OSN 2026* sebesar *Rp 99.000 per siswa per mapel* (misal 2 mapel Rp 198.000; kuota ujian resmi *2x per siswa per mapel terpisah*, bukan gabungan) ditujukan hanya ke rekening resmi *BCA 555-512-4926 A/N ATMA*, wajib mengisi *NISN/NIS (4–20 karakter)* & menyebutkan mapel, lalu konfirmasi di formulir *Registrasi Payment & Final Ticket Gatekeeping OSN*: *${FINAL_TICKET_GATEKEEPING_FORM_URL}*.\n\nSetelah status mapel menjadi *AKTIF_LUNAS*, Ananda mendapat akses Ujian Final, E-Sertifikat Ber-QR (terbuka setelah pengesahan kurasi panitia), *2 Bonus Eksklusif Gratis* (OSN Playbook Rp 1 Juta & Bank Soal Strategi Juara), serta akses Preview Dokumen Resmi Puspresnas! ❤️🤗`,
    ]);
  }

  if (
    lower.includes('lupa') ||
    lower.includes('token') ||
    lower.includes('id') ||
    lower.includes('status') ||
    lower.includes('nilai') ||
    lower.includes('skor')
  ) {
    return pickNonRepeating([
      `Siap membantu Bunda/Ayah sepenuh hati 🙏😊! Pada portal *${portal}* terbaru, login siswa di tab *Login Siswa* sudah tidak memerlukan kode token acak — cukup masukkan *Nama Lengkap Anak* dan *Nomor WA Terdaftar*.\n\nJika data belum terbaca otomatis dari nomor ini, boleh kirimkan *Nama Lengkap Ananda* dan *Nomor WA yang dipakai saat daftar* ya Bunda/Ayah supaya langsung kami cross-check di database terbaru! ✨📘`,
      `Baik Bunda/Ayah, dengan senang hati kami bantu cek datanya di *${portal}* ya 🌟🙏. Untuk login ujian, Ananda hanya perlu memilih babak/mapel/kategori lalu mengisi *Nama Lengkap Anak* dan *Nomor WA Terdaftar*.\n\nSilakan kirimkan *Nama Lengkap Ananda*, *Asal Sekolah*, atau *Nomor WA Pendaftaran* di chat ini ya Bunda/Ayah agar langsung kami lakukan cross-check sampai ketemu! 💬🤗`,
    ]);
  }

  if (
    lower.includes('blank') ||
    lower.includes('error') ||
    lower.includes('lemot') ||
    lower.includes('tidak bisa') ||
    lower.includes('gagal') ||
    lower.includes('login')
  ) {
    return pickNonRepeating([
      `Mohon maaf atas kendalanya ya Bunda/Ayah 🙏😔, tidak perlu khawatir, mari kita selesaikan pelan-pelan bersama sampai berhasil:\n1️⃣ Buka portal *${portal}* langsung melalui *Google Chrome / Safari* terbaru (atau mode *Incognito / Penyamaran*)\n2️⃣ Pilih tab *Login Siswa*, lalu pilih Babak, Mapel, dan Kategori Kelas (A/B/C)\n3️⃣ Ketik *Nama Lengkap Anak* persis sesuai pendaftaran & *Nomor WA Terdaftar* (tidak perlu kode token acak)\n\nKalau masih belum berhasil juga, kirimkan *screenshot layarnya* atau *Nama Lengkap Ananda* di sini ya Bunda/Ayah — siap kami pandu sampai beres! 💪😊✨`,
      `Tenang ya Bunda/Ayah, kami siap mendampingi sampai Ananda bisa masuk ruang ujian dengan lancar 🤗🙏:\n1️⃣ Buka *${portal}* di browser *Chrome / Edge / Safari* dengan jaringan stabil\n2️⃣ Di tab *Login Siswa*, periksa kembali ejaan *Nama Lengkap Anak* & *No. WA Terdaftar* (boleh pakai 08... atau 628...)\n3️⃣ Pastikan memilih babak *Simulasi Ujian (24/7)* jika jadwal babak resmi belum dibuka\n\nApabila masih muncul kendala di layar, kirimkan fotonya ke sini ya Bunda/Ayah agar langsung kami bantu cek! 🌟💬`,
    ]);
  }

  if (
    lower.includes('dua anak') ||
    lower.includes('beberapa anak') ||
    lower.includes('1 nomor') ||
    lower.includes('satu nomor') ||
    lower.includes('kolektif') ||
    lower.includes('perwakilan sekolah')
  ) {
    return pickNonRepeating([
      `Tentu boleh sekali ya Bunda/Ayah 🙏😊✨! Satu nomor WhatsApp orang tua/wali bisa digunakan untuk mendaftarkan beberapa anak sekaligus asalkan *Nama Lengkap Anak* masing-masing berbeda.\n\nCaranya sangat mudah di tab *Daftar Baru* portal *${portal}*:\n1️⃣ Isi Bagian A (Data Wali) cukup 1 kali saja\n2️⃣ Isi Data Anak #1 lalu klik tombol *+ Tambah Anak Lainnya (Daftar Sekaligus)* untuk anak ke-2 dst\n3️⃣ Untuk guru/sekolah rombongan, klik tombol ungu *Daftar Sebagai Perwakilan Sekolah* agar mendapat Piagam Pembimbing & rekap kolektif! 🏆📘`,
      `Iya betul Bunda/Ayah, sangat diperbolehkan kok 🌟🙏! Bunda/Ayah cukup mengisi data wali satu kali di tab *Daftar Baru* (*${portal}*), lalu klik *+ Tambah Anak Lainnya (Daftar Sekaligus)* sehingga beberapa putra/putri bisa memakai 1 nomor WA wali yang sama (asal nama lengkap anaknya berbeda).\n\nNanti saat masuk ruang ujian di tab *Login Siswa*, setiap ananda cukup mengetik *Nama Lengkap Anak* masing-masing dan *Nomor WA Terdaftar* tersebut. Jika ada salah ketik data, langsung kabari kami di sini ya Bunda/Ayah! 💬❤️`,
    ]);
  }

  if (
    lower.includes('kuota') ||
    lower.includes('pg kompleks') ||
    lower.includes('ragu') ||
    lower.includes('tts') ||
    lower.includes('suara') ||
    lower.includes('kategori') ||
    lower.includes('usia') ||
    lower.includes('6 tahun')
  ) {
    return pickNonRepeating([
      `Halo Ayah/Bunda 🙏📘 Terima kasih sudah bertanya dengan sangat teliti! Sesuai Pedoman Resmi ATMA OSN 2026 v2.1 di *${portal}*:\n• Kategori: *A* (PAUD/TK/RA), *B* (SD/MI Kelas 1–6, termasuk usia 6 tahun yang sudah kelas 1 SD), *C* (SMP/MTs Kelas 7–9)\n• Ruang Ujian menampilkan *20 soal sekaligus* (PG & PG Kompleks) + tombol suara oranye *Dengarkan Soal / Listen to Question* + *Auto-Save (Anti-Refresh)*\n• Kuota ujian resmi adalah *2x PER SISWA PER MAPEL* secara terpisah (bukan gabungan semua mapel; Simulasi 24/7 bebas kuota & tidak mengurangi kuota 2x). Bila habis karena mati listrik/perangkat error, Admin Pusat (+6281234567890) siap bantu *Reset Kuota* per mapel ✨😊`,
      `Dengan senang hati *${persona}* jelaskan ya Ayah/Bunda 🌟🙏 Pada sistem CBT ATMA 2026 (*${portal}*), batas kuota ujian resmi adalah *2x PER SISWA PER MAPEL* terpisah (misal ikut Matematika + Bahasa Indonesia -> masing-masing punya kuota 2x sendiri, sedangkan Simulasi 24/7 tidak memotong kuota), tersedia tombol suara *Dengarkan Soal*, serta soal *PG* & *PG Kompleks*.\n\nJika butuh bantuan penyesuaian kategori A/B/C atau *Reset Kuota* per mapel untuk Ananda, sebutkan saja *Nama Lengkap Anak*, *Mapel*, & *No. WA Terdaftar* di sini ya Ayah/Bunda 💪❤️`,
    ]);
  }

  if (params.isUnregisteredLead && !params.matchedParticipantSummary && isNewLead) {
    return pickNonRepeating([
      `Terima kasih sudah menghubungi layanan pendampingan resmi *ATMA OSN 2026* bersama LKP Prestasi Nusantara (sudah terkurasi resmi Puspresnas) 🙏😊✨

Sebelum *${persona}* bantu lebih jauh, boleh tahu dengan Ayah/Bunda siapa dan sedang berdomisili di daerah mana saat ini? Boleh sekalian infokan data Ananda (Nama Lengkap Anak, Asal Sekolah, Jenjang/Kelas, dan Mapel yang diminati) ya Ayah/Bunda ☺️

Silakan pilih *Menu 1–9* berikut (atau langsung balas topik yang ingin ditanyakan):
1️⃣ Cara Pendaftaran & Gabung Grup Wajib
2️⃣ Jadwal Lomba & Simulasi 24/7
3️⃣ Cara Login & Kendala Akun
4️⃣ Cara Ujian & Aturan Layar Blur
5️⃣ Ketentuan Lomba, Kuota & Puspresnas
6️⃣ Nilai, Ranking & Pengumuman Juara
7️⃣ Aktivasi Tiket Final & Rekening Resmi
8️⃣ Klaim E-Sertifikat & Bonus Eksklusif
9️⃣ Hubungi Admin Pusat

Kalau Ayah/Bunda ingin daftar mandiri silakan akses *${portal}* (tab *Daftar Baru*), atau jika kurang paham isi website boleh kirim data Ananda lewat *format pendaftaran manual* di chat ini ya agar dibantu *${persona}* (otomatis tertandai *DAFTAR MANUAL WA*) 🤗📘`,
      `Senang sekali menyambut semangat Ananda menuju *ATMA OSN 2026* yang sudah terkurasi resmi Puspresnas 🌟🙏

Boleh *${persona}* kenalan dulu — dengan Ayah/Bunda siapa, berdomisili di kota mana, serta siapa Nama Lengkap Ananda, Asal Sekolah, Kelas, dan Mapel pilihannya ya? ☺️

Untuk memudahkan Ayah/Bunda, ketik angka *1–9* untuk info cepat atau langsung pilih cara pendaftaran yang paling nyaman:
• *Daftar Online*: buka *${portal}* lalu klik tab *Daftar Baru* (< 2 menit).
• *Daftar Manual via Chat WA*: balas dengan format Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, Mapel Pilihan, Nama Ayah/Bunda, Domisili, & No WA Aktif — nanti langsung diproses & diberi label *DAFTAR MANUAL WA* ✨💬`,
    ]);
  }

  if (params.isUnregisteredLead && !params.matchedParticipantSummary && !isNewLead) {
    return pickNonRepeating([
      `Terima kasih infonya ya Ayah/Bunda 🙏☺️ Boleh sekalian kirimkan *Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, dan Mapel pilihan* di sini agar *${persona}* bantu proses pendaftarannya sekarang — atau Ayah/Bunda juga bisa langsung daftar mandiri di *${portal}* (tab *Daftar Baru*) ✨`,
      `Baik Ayah/Bunda, *${persona}* catat ya 😊 Untuk melanjutkan pendaftaran *ATMA OSN 2026* (gratis Simulasi 24/7 & terkurasi Puspresnas), silakan kirim data Ananda langsung di chat ini atau buka *${portal}* tab *Daftar Baru* ya 🌟`,
    ]);
  }

  return pickNonRepeating([
    `Terima kasih sudah menghubungi layanan pendampingan OSN 2026 kami 🙏😊✨! *${persona}* siap mendampingi langkah persiapan Ananda dengan sepenuh hati.\n\nPortal CBT resmi: *${portal}* • Silabus: *https://silabus-omega.vercel.app/* • Juknis: *https://juknis-chi.vercel.app/*\n\n1️⃣ Daftar Mandiri: tab *Daftar Baru* di *${portal}* (atau daftar manual lewat chat WA dengan format data Ananda)\n2️⃣ Login Ujian: tab *Login Siswa* cukup masukkan *Nama Lengkap Anak* & *Nomor WA Terdaftar*\n3️⃣ Ketik angka *0* atau *menu* untuk melihat Menu 1–9, atau tuliskan langsung pertanyaan Ayah/Bunda di sini ya! 🤗🌟`,
    `Senang sekali bisa menyambut semangat Ananda menuju *ATMA OSN 2026* bersama LKP Prestasi Nusantara (terkurasi resmi Puspresnas) 🌟🙏.\n\nSeluruh proses pendaftaran hingga Simulasi 24/7 bisa diakses langsung di *${portal}* tanpa install aplikasi — atau bila Ayah/Bunda butuh dibantu pendaftaran manual lewat chat WhatsApp memakai format data Ananda, *${persona}* juga siap bantu langsung di sini!\n\nJika Ayah/Bunda ingin mengecek data peserta, nilai, silabus, atau menanyakan aturan ujian apa pun, tuliskan saja langsung di sini ya — insyaAllah selalu siap membantu! 💬❤️✨`,
  ]);
}

export async function generateOsnStudyModule(params: {
  bidang: string;
  level: string;
  topic: string;
}): Promise<{ title: string; summary: string; contentMarkdown: string }> {
  const ai = createGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Buatlah satu modul materi persiapan OSN bidang ${params.bidang} tingkat ${params.level} dengan topik "${params.topic}".
Kembalikan tepat 3 bagian dengan pemisah baris:
JUDUL: <judul ringkas>
RINGKASAN: <ringkasan 1-2 kalimat>
MATERI:
<poin-poin konsep inti, rumus/teorema kunci, dan 1 contoh soal beserta penyelesaian singkat>`,
    config: {
      systemInstruction:
        'Anda adalah penyusun silabus resmi Pelatnas OSN Indonesia. Tulis konten akurat, padat, dan siap dibagikan ke Google Docs maupun WhatsApp Bot.',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.HIGH,
      },
    },
  });

  const raw = response.text?.trim();
  if (!raw) {
    throw new Error('Gagal menghasilkan modul materi dari Gemini.');
  }

  const titleMatch = raw.match(/JUDUL:\s*(.+)/i);
  const summaryMatch = raw.match(/RINGKASAN:\s*(.+)/i);
  const materiIdx = raw.search(/MATERI:/i);

  const title = titleMatch?.[1]?.trim() || `${params.topic} (${params.level})`;
  const summary =
    summaryMatch?.[1]?.trim() ||
    `Modul persiapan intensif ${params.bidang} tingkat ${params.level}.`;
  const contentMarkdown =
    materiIdx !== -1 ? raw.slice(materiIdx + 'MATERI:'.length).trim() : raw;

  return { title, summary, contentMarkdown };
}

export async function generateNaturalWarmingMessage(params: {
  targetLabel: string;
  waktuGreeting: string;
  hariName: string;
  topicHint?: string;
  sequenceNumber: number;
  recentMessages?: string[];
  strictNovelty?: boolean;
}): Promise<string> {
  const ai = createGeminiClient();
  const topic =
    params.topicHint?.trim() ||
    'Pesan motivasi harian yang menyentuh hati, membangkitkan semangat belajar & berprestasi, penuh doa baik serta emoji menarik';

  const recentList = (params.recentMessages ?? [])
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(0, 15);

  const forbiddenBlock =
    recentList.length > 0
      ? `\n\nDAFTAR PESAN SEBELUMNYA (DILARANG KERAS MENYAMAI ATAU MENGULANG POLA/KALIMAT INI):\n${recentList.map((m, idx) => `${idx + 1}. ${m}`).join('\n')}`
      : '';

  const themeAngles = [
    'konsistensi langkah kecil setiap hari',
    'ketenangan hati dan kekuatan doa tulus',
    'keberanian bangkit dan percaya pada proses belajar',
    'rasa syukur dan semangat menyebarkan energi positif',
    'ketekunan menjemput impian dan membahagiakan orang tua',
    'kesabaran dalam bertumbuh dan menjaga fokus',
    'harapan baru dan mental juara yang tangguh',
  ];
  const chosenAngle = themeAngles[(params.sequenceNumber + recentList.length) % themeAngles.length];

  const greetingTarget =
    params.targetLabel.trim() &&
    !/^(target\s*warm(\s*\d+)?|nomor\s*(tujuan|warm)(\s*\d+)?|kontak\s*\d+|whatsapp\s*\d+|\+?\d[\d\s-]{4,})$/i.test(
      params.targetLabel.trim(),
    )
      ? `untuk dikirim ke kontak bernama "${params.targetLabel.trim()}"`
      : 'untuk dikirim langsung ke WhatsApp penerima (tanpa menyebut nama atau label apa pun)';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Buatlah 1 pesan WhatsApp motivasi pribadi yang hangat, menyentuh hati, dan penuh semangat (2–3 kalimat ringkas, maksimal 260 karakter) ${greetingTarget}.
Konteks waktu: Selamat ${params.waktuGreeting} pada hari ${params.hariName} (pesan unik ke-${params.sequenceNumber}).
Sudut pandang motivasi kali ini: ${chosenAngle}.
Arahan topik: ${topic}.${params.strictNovelty ? '\nPERINGATAN EKSTRA: Hasil sebelumnya terlalu mirip. Buat kalimat pembuka, metafora, susunan kata, dan kombinasi emoji yang 100% BARU dan berbeda total!' : ''}
Aturan wajib:
- Wajib terasa tulus, rendah hati, akrab, dan menyemangati seperti sahabat yang peduli (BUKAN gaya bot/iklan).
- DILARANG KERAS menulis kata "Target Warm", "Target Warm 1", "Target Warm 2", "Nomor Tujuan", atau kode/nomor apa pun di dalam teks pesan.
- Wajib sertakan 2–4 emoji ekspresif yang relevan (misalnya 🌟✨🔥💪🙏❤️🚀🌈☀️🏆).
- Setiap pengiriman wajib memakai pembuka, pesan inti motivasi, dan penutup doa/semangat yang BERBEDA dari semua pesan sebelumnya.
- Jangan pakai tanda kutip, bullet, atau markdown berlebihan. Langsung tulis teks pesan siap kirim.${forbiddenBlock}`,
    config: {
      systemInstruction:
        'Anda menulis pesan WhatsApp motivasi berbahasa Indonesia yang sangat hangat, rendah hati, menggugah semangat, kaya emoji natural, tidak pernah menyebut label sistem seperti Target Warm, dan SELALU unik berbeda kata demi kata di setiap pengiriman.',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
    },
  });

  const text = response.text
    ?.trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\b(target\s*warm|nomor\s*tujuan)\s*\d*\b/gi, '')
    .replace(/\s+([,!.?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!text) {
    throw new Error('Gemini tidak mengembalikan teks pesan warm.');
  }
  return text.slice(0, 340);
}

export async function rewriteBroadcastMessageWithAi(params: {
  baseText: string;
  targetPhone: string;
  participantInfo?: {
    namaSiswa?: string;
    idPeserta?: string;
    bidang?: string;
    status?: string;
  } | null;
  variationIndex: number;
}): Promise<string> {
  if (!process.env['GEMINI_API_KEY']) {
    return rewriteBroadcastMessageFallback({
      baseText: params.baseText,
      participantInfo: params.participantInfo,
      variationIndex: params.variationIndex,
    });
  }

  try {
    const ai = createGeminiClient();
    const contextLines = [
      `Nomor tujuan: ${params.targetPhone}`,
      params.participantInfo?.namaSiswa ? `Nama Siswa: ${params.participantInfo.namaSiswa}` : '',
      params.participantInfo?.idPeserta ? `ID Peserta: ${params.participantInfo.idPeserta}` : '',
      params.participantInfo?.bidang ? `Bidang OSN: ${params.participantInfo.bidang}` : '',
      params.participantInfo?.status ? `Status CBT: ${params.participantInfo.status}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error('AI rewrite timeout')), 7500);
    });

    let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
    try {
      response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Tulis ulang pesan broadcast WhatsApp berikut ini dengan gaya bahasa yang lebih hangat, ramah, rendah hati, manusiawi, dan tidak kaku seperti template massal (variasi unik ke-${params.variationIndex + 1}).
Aturan wajib:
- SELALU gunakan sapaan "Bunda/Ayah" (jangan pernah gunakan nama profil WA atau panggilan lain).
- Pertahankan seluruh maksud, link resmi, ajakan, atau info penting dari pesan asli secara akurat.
- Tambahkan 2–5 emoji yang pas dan sopan agar terasa seperti pesan pribadi dari manusia.
- Tata paragraf secara rapi dengan 1 baris kosong (\\n\\n) antar paragraf dan baris terpisah untuk daftar poin/bernomor.
- DILARANG menyebutkan data waktu/durasi pengerjaan ujian (menit/jam pengerjaan).
- Kembalikan HANYA teks pesan final siap kirim tanpa komentar pembuka atau tanda kutip.

Konteks penerima: ${contextLines || 'Wali/peserta OSN'}
Teks pesan asli:
${params.baseText}`,
          config: {
            systemInstruction:
              'Anda adalah asisten penulis broadcast WhatsApp OSN yang menulis ulang pesan menjadi ramah, tulus, manusiawi, berparagraf rapi mudah dibaca, selalu menyapa Bunda/Ayah, dan selalu menghasilkan susunan kalimat unik untuk setiap kontak.',
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        }),
        timeoutPromise,
      ]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }

    const rewritten = response.text?.trim().replace(/^["']|["']$/g, '').trim();
    if (rewritten) {
      return ensureViaPersonaFormatting(rewritten, {
        personaName: 'Naura',
        seed: params.variationIndex,
      });
    }
  } catch {
    // Fall back to deterministic non-repeating human-like variation
  }

  return ensureViaPersonaFormatting(
    rewriteBroadcastMessageFallback({
      baseText: params.baseText,
      participantInfo: params.participantInfo,
      variationIndex: params.variationIndex,
    }),
    {
      personaName: 'Naura',
      seed: params.variationIndex,
    },
  );
}

export async function generateLeadFollowUpWithAi(params: {
  step: number;
  portalUrl?: string;
  lastQuerySnippet?: string;
  recentHistory?: { role: 'user' | 'bot'; text: string }[];
}): Promise<string | null> {
  if (!process.env['GEMINI_API_KEY']) return null;
  const portal = params.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const ai = createGeminiClient();
  const historyPreview = (params.recentHistory ?? [])
    .slice(-4)
    .map((m) => `${m.role === 'bot' ? 'Naura' : 'Ayah/Bunda'}: ${m.text.slice(0, 160)}`)
    .join('\n');

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error('Lead follow-up AI timeout')), 7000);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Buatlah 1 pesan follow-up WhatsApp yang sangat manusiawi, rendah hati, hangat, dan akrab seperti ditulis langsung oleh admin bernama *Naura* (follow-up ke-${params.step}) untuk calon peserta ATMA OSN 2026 yang BELUM terdaftar di database ${portal}.

Konteks chat terakhir:
${historyPreview || params.lastQuerySnippet || 'Ayah/Bunda sempat menanyakan info OSN 2026'}

Aturan wajib:
- Sebut dirimu sebagai *Naura* dan sapa pengirim dengan *Ayah/Bunda* atau *Bunda/Ayah* (jangan sebut nama profil/kontak).
- Sampaikan bahwa ATMA OSN 2026 sudah terkurasi resmi oleh Pusat Prestasi Nasional (Puspresnas).
- Pecah menjadi 3 paragraf pendek yang lega dengan baris kosong antar paragraf serta poin/langkah di baris terpisah.
- Fokus mendorong agar segera mendaftarkan Ananda lewat tab *Daftar Baru* di *${portal}* (gratis ikut Simulasi 24/7, daftar <2 menit tanpa install app, setelah daftar wajib gabung Grup WA Resmi https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2 & Saluran WA https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m).
- Tawarkan bantuan pendaftaran manual langsung di chat WA (memakai format Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, Bidang/Mapel Lomba, Nama Ayah/Bunda, Domisili/Kota, No. WA Aktif) jika Ayah/Bunda kurang paham mengisi website.
- Akhiri dengan kalimat penutup ramah: "Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️"
- DILARANG menyebut durasi/waktu pengerjaan ujian.`,
        config: {
          systemInstruction:
            'Anda adalah Naura, admin CS manusia dari LKP Prestasi Nusantara (ATMA OSN 2026 terkurasi Puspresnas) yang melakukan follow-up hangat dan tidak kaku kepada Ayah/Bunda calon pendaftar OSN 2026.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      }),
      timeoutPromise,
    ]);
    const text = response.text?.trim();
    if (!text) return null;
    return ensureViaPersonaFormatting(text, {
      isNewLead: params.step <= 1,
      personaName: 'Naura',
      seed: params.step,
    });
  } catch {
    return null;
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

export async function generateUniqueLegacyFollowUpCaptionWithAi(params: {
  contact: Pick<
    LegacyFollowUpContact,
    'sequenceNumber' | 'namaAnak' | 'childrenNames' | 'sekolah' | 'mapel' | 'kategori' | 'kota'
  >;
  variationIndex: number;
  seasonLabel?: string;
  portalUrl?: string;
  recentCaptions?: string[];
  useAi?: boolean;
}): Promise<{ caption: string; usedAi: boolean }> {
  const seasonLabel = params.seasonLabel?.trim() || 'Season Bulan Ini';
  const portalUrl = params.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';

  const fallback = buildUniqueLegacyFollowUpCaption(params.contact, params.variationIndex, {
    seasonLabel,
    portalUrl,
  });

  if (params.useAi === false || !process.env['GEMINI_API_KEY']) {
    return { caption: fallback, usedAi: false };
  }

  const ai = createGeminiClient();
  const recent = (params.recentCaptions ?? [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(-6);
  const avoidBlock =
    recent.length > 0
      ? `\n\nCAPTION FOLLOW-UP SEBELUMNYA (WAJIB BERBEDA TOTAL FORMAT, KALIMAT PEMBUKA, STRUKTUR, DAN GAYA PENYAMPAIAN — DILARANG SAMA):\n${recent
          .map((c, idx) => `${idx + 1}. ${c.slice(0, 220)}`)
          .join('\n')}`
      : '';

  const styleAngles = [
    'Gaya bercerita hangat singkat (narasi santai sopan tanpa terlalu banyak bullet)',
    'Gaya poin ringkas tertata dengan 3 manfaat utama untuk Ananda',
    'Gaya menyapa penuh empati & apresiasi atas partisipasi Ananda di periode sebelumnya',
    'Gaya kabar gembira singkat & praktis dengan fokus kemudahan daftar dari rumah',
    'Gaya ajakan lembut berorientasi perkembangan mental juara & portofolio Puspresnas Ananda',
  ];
  const angle = styleAngles[(params.variationIndex + params.contact.sequenceNumber) % styleAngles.length];

  const childInfo =
    params.contact.namaAnak && params.contact.namaAnak.toLowerCase() !== 'ananda'
      ? params.contact.namaAnak
      : 'Ananda';

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error('Legacy follow-up AI timeout')), 7500);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Buatkan 1 caption gambar WhatsApp follow-up peserta lama (variasi unik #${params.variationIndex + 1}, urutan #${params.contact.sequenceNumber}) yang 100% unik, sangat manusiawi, ramah, dan tidak terindikasi spam/bot.

Gaya penyampaian khusus kali ini: ${angle}.
Data referensi alumni: Nama Ananda = ${childInfo}, Mapel sebelumnya = ${params.contact.mapel || 'OSN'}, Sekolah = ${params.contact.sekolah || '-'}.

ATURAN WAJIB:
1. Wajib ada salam pembuka hangat kepada *Ayah/Bunda* (DILARANG memanggil nama profil/kontak selain Ayah/Bunda).
2. Wajib memperkenalkan diri sebagai *Naura* dari tim pendamping *ATMA OSN 2026* (LKP Prestasi Nusantara).
3. Wajib menawarkan untuk mengikuti *Olimpiade pada ${seasonLabel}* (ATMA OSN 2026 yang sudah *terkurasi resmi Puspresnas*), bisa ikut dari rumah via *${portalUrl}* ATAU dibantu daftar manual via chat WA (cukup kirim Nama Anak, Sekolah, Kelas, Mapel, Nama Wali, Alamat/Domisili).
4. Format paragraf pendek dan rapi (3–4 paragraf singkat, dipisah baris kosong agar nyaman dibaca, panjang ideal 450–780 karakter agar pas sebagai caption gambar WhatsApp).
5. Gunakan *teks tebal* satu bintang ala WhatsApp, sertakan 3–5 emoji natural.
6. DILARANG menyebutkan durasi/waktu pengerjaan ujian.
7. Akhiri dengan kalimat penutup ramah: "Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️"
8. Kembalikan HANYA teks caption siap kirim tanpa tanda kutip atau komentar tambahan.${avoidBlock}`,
        config: {
          systemInstruction:
            'Anda adalah Naura, admin pendamping manusia di ATMA OSN 2026 (LKP Prestasi Nusantara, terkurasi Puspresnas) yang menulis caption follow-up gambar WhatsApp untuk alumni peserta OSN dengan variasi bahasa unik setiap kali kirim agar terasa tulus dan aman dari deteksi spam.',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      }),
      timeoutPromise,
    ]);

    const raw = response.text?.trim().replace(/^["']|["']$/g, '').trim();
    if (!raw || raw.length < 120) {
      return { caption: fallback, usedAi: false };
    }

    const formatted = ensureViaPersonaFormatting(raw, {
      personaName: 'Naura',
      seed: params.variationIndex + params.contact.sequenceNumber,
    });
    return { caption: formatted, usedAi: true };
  } catch {
    return { caption: fallback, usedAi: false };
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

export async function rewriteAutomationReplyNaturally(params: {
  baseReply: string;
  phoneOrJid: string;
  ruleId: string;
  inboundText?: string;
  recentRuleOutputs?: string[];
  personaName?: string;
  isNewLead?: boolean;
  seed?: number;
  kind?: 'automation' | 'followup';
}): Promise<{ text: string; usedAi: boolean }> {
  const persona = params.personaName?.trim() || 'Naura';
  const cleanedBase = deBotifyWhatsAppReply(params.baseReply, persona);
  if (!cleanedBase) {
    return { text: '', usedAi: false };
  }

  const recentOutputs = (params.recentRuleOutputs ?? [])
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(-10);

  const fallback = humanizeAutomationReplyFallback({
    baseReply: cleanedBase,
    phoneOrJid: params.phoneOrJid,
    ruleId: params.ruleId,
    recentSentTexts: recentOutputs,
    personaName: persona,
    seed: params.seed,
  });

  if (!process.env['GEMINI_API_KEY']) {
    return { text: fallback, usedAi: false };
  }

  const ai = createGeminiClient();
  const styleFlavors = [
    'santai hangat seperti chat pribadi admin ramah ke orang tua, alur paragraf mengalir ringan',
    'sopannya halus, to-the-point namun penuh empati, pakai pembuka yang akrab',
    'ceria suportif dan menyemangati Ananda, susunan kalimat segar dan tidak kaku',
    'tenang, sabar, dan tertata rapi seperti guru pendamping yang perhatian',
    'hangat bersahabat, singkat-padat tapi tetap utuh semua link dan informasi resminya',
    'akrab dan meyakinkan, mulai dengan respon singkat atas chat orang tua lalu lanjut ke info inti',
  ];

  let hash = 0;
  const hashKey = `${params.phoneOrJid}:${params.ruleId}:${params.seed ?? 0}:${recentOutputs.length}`;
  for (let i = 0; i < hashKey.length; i += 1) {
    hash = (hash * 31 + hashKey.charCodeAt(i)) | 0;
  }
  const flavor = styleFlavors[Math.abs(hash) % styleFlavors.length]!;

  const forbiddenBlock =
    recentOutputs.length > 0
      ? `\n\nCONTOH BALASAN YANG SUDAH DIKIRIM KE NOMOR LAIN (DILARANG KERAS MENYAMAI KALIMAT PEMBUKA, SUSUNAN KATA, MAUPUN PENUTUPNYA — WAJIB BERBEDA AGAR TIDAK TERDETEKSI PESAN OTOMATIS/MASSAL):\n${recentOutputs
          .slice(-5)
          .map((t, idx) => `${idx + 1}. ${t.slice(0, 220)}`)
          .join('\n')}`
      : '';

  const maxSimThreshold = params.kind === 'followup' ? 0.66 : 0.72;

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error('Automation humanize timeout')), 5500);
  });

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Tulis ulang pesan ${params.kind === 'followup' ? 'follow-up' : 'balasan CS'} WhatsApp berikut agar terdengar 100% seperti ditulis langsung oleh manusia bernama *${persona}* (BUKAN bot, BUKAN copy-paste template massal) dengan gaya bahasa yang BERBEDA khusus untuk penerima ini.

Gaya unik kali ini: ${flavor}.
${params.inboundText ? `Pesan orang tua yang dibalas: "${params.inboundText.slice(0, 180)}"` : ''}

ATURAN KETAT WAJIB:
1. Pertahankan 100% seluruh FAKTA, TANGGAL/JADWAL, URL/LINK (termasuk https://ujiancbt.ai.studio/, link Grup/Saluran WA, link Puspresnas), NOMOR REKENING, dan POIN MENU/LANGKAH penting dari teks asli tanpa mengubah atau menghilangkan detail penting.
2. Ubah susunan kalimat, kata pembuka, transisi antar-paragraf, pilihan kosakata, dan kalimat penutup agar BERBEDA dari teks asli maupun balasan ke nomor lain (hindari pola kaku seperti "[Jadwal...]", "Navigasi lanjutan:", "Sistem otomatis", atau template robot).
3. Selalu sapa dengan *Ayah/Bunda* atau *Bunda/Ayah* (jangan menyebut nama profil WA).
4. Tata paragraf rapi dan lega (1 baris kosong antar paragraf, poin di baris terpisah) dengan *teks tebal* satu bintang ala WhatsApp dan 2-4 emoji natural.
5. DILARANG KERAS menyebutkan waktu/durasi pengerjaan ujian (berapa menit/jam).
6. Akhiri dengan variasi hangat dari: "Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️"
7. Kembalikan HANYA teks pesan final siap kirim tanpa komentar atau tanda kutip.${forbiddenBlock}

TEKS ASLI YANG PERLU DIPARAFRASA SECARA MANUSIAWI:
${cleanedBase}`,
        config: {
          systemInstruction: `Anda adalah ${persona}, admin manusia di ATMA OSN 2026 (LKP Prestasi Nusantara, terkurasi Puspresnas). Tugas Anda menulis ulang pesan balasan/follow-up WhatsApp agar terdengar sangat natural, manusiawi, bervariasi unik di setiap nomor tujuan, dan tidak terdeteksi sebagai bot/pesan massal.`,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      }),
      timeoutPromise,
    ]);

    const raw = response.text?.trim().replace(/^["']|["']$/g, '').trim();
    if (!raw || raw.length < 40) {
      return { text: fallback, usedAi: false };
    }

    const polished = ensureViaPersonaFormatting(deBotifyWhatsAppReply(raw, persona), {
      isNewLead: Boolean(params.isNewLead),
      personaName: persona,
      seed: Math.abs(hash),
    });

    const tooSimilar = recentOutputs.some(
      (prev) => computeTextSimilarity(polished, prev) >= maxSimThreshold,
    );
    if (tooSimilar) {
      return { text: fallback, usedAi: false };
    }

    return { text: polished, usedAi: true };
  } catch {
    return { text: fallback, usedAi: false };
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

/**
 * Rewrites a finalist closing follow-up message using Gemini 4 Hydrogen (Interactions API, MEDIUM reasoning)
 * so every WhatsApp message sent to participants who passed Babak Penyisihan has genuinely unique wording
 * while keeping exact payment details, winner benefits, live Final schedule, and Gatekeeping Form URL.
 */
export async function rewriteFinalistClosingMessageWithGemini(params: {
  baseMessage: string;
  participant: SyncedParticipantRecord;
  step: number;
  recentMessages?: string[];
  personaName?: string;
  formUrl?: string;
}): Promise<{ text: string; usedAi: boolean }> {
  const persona = params.personaName?.trim() || 'Naura';
  const formUrl = params.formUrl?.trim() || FINAL_TICKET_GATEKEEPING_FORM_URL;
  const fallback = ensureViaPersonaFormatting(params.baseMessage, {
    personaName: persona,
    seed: params.step + params.participant.namaSiswa.length,
  });

  if (!process.env['GEMINI_API_KEY']) {
    return { text: fallback, usedAi: false };
  }

  const ai = createGeminiClient();
  const recent = (params.recentMessages ?? [])
    .map((m) => m.trim())
    .filter(Boolean)
    .slice(-6);

  const avoidBlock =
    recent.length > 0
      ? `\n\nCONTOH PESAN FOLLOW-UP FINALIS YANG SUDAH DIKIRIM KE PESERTA LAIN (WAJIB BERBEDA TOTAL PEMBUKA, SUSUNAN KALIMAT, DIKSI, & PENUTUPNYA AGAR TIDAK TERDETEKSI SPAM MASSAL):\n${recent
          .map((m, i) => `${i + 1}. ${m.slice(0, 220)}`)
          .join('\n')}`
      : '';

  const styleAngles = [
    'penuh kebanggaan hangat seperti wali kelas yang ikut bahagia atas kelulusan Ananda',
    'motivasi visioner berorientasi masa depan portofolio PPDB/SPMB dan mental juara Ananda',
    'ramah akrab dan persuasif lembut menonjolkan 2 bonus gratis Rp 1 Juta + piala juara nasional',
    'elegan terstruktur dengan alur langkah konfirmasi yang sangat praktis dan meyakinkan',
    'penuh empati dan semangat mendukung langkah akhir Ananda menuju panggung Final Nasional',
  ];
  const angle =
    styleAngles[
      (params.step + params.participant.namaSiswa.length + recent.length) % styleAngles.length
    ]!;

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error('Finalist follow-up AI timeout')), 10_000);
  });

  try {
    const promptText = `Tulis ulang pesan WhatsApp follow-up motivasi (tahap ke-${params.step}) untuk peserta yang *LOLOS Babak Penyisihan* agar segera melakukan *Registrasi Payment & Final Ticket Gatekeeping Olimpiade Siswa Nasional - OSN*.

Gaya penyampaian unik kali ini: ${angle}.
Data finalis: Nama Ananda = ${params.participant.namaSiswa}, Mapel = ${params.participant.bidang}, Sekolah = ${params.participant.sekolah || '-'}${typeof params.participant.skorTerakhir === 'number' ? `, Skor = ${params.participant.skorTerakhir}` : ''}.

ATURAN MUTLAK:
1. Sapa orang tua dengan *Ayah/Bunda* dan perkenalkan diri sebagai *${persona}* (admin pendamping ATMA OSN 2026 terkurasi Puspresnas).
2. Berikan kata-kata motivasi yang hangat, tulus, dan menggugah hati agar closing rate tinggi tanpa terasa memaksa/robot.
3. WAJIB pertahankan 100% semua fakta kunci dari draf dasar:
   - Biaya *Rp 99.000 per siswa per mapel* ke *BCA 555-512-4926 A/N ATMA* + wajib *NISN/NIS*
   - Link formulir resmi *Registrasi Payment & Final Ticket Gatekeeping OSN* persis: *${formUrl}*
   - Tanggal jadwal Babak Final persis seperti di draf dasar
   - Seluruh benefit lengkap para juara & finalis: peluang Juara 1/2/3 Nasional + Piala/Trophy & Medali Juara, E-Sertifikat Resmi Ber-QR (OSN 2026 VERIFIED) terkurasi Puspresnas untuk PPDB/SPMB Jalur Prestasi, BONUS GRATIS OSN Playbook Rp 1 Juta + Bank Soal Strategi Juara, Preview Dokumen Resmi Puspresnas, dan kuota ujian 2x/mapel.
4. Ubah diksi, pembuka, urutan penjelasan benefit, dan penutup agar 100% UNIK dibandingkan pesan ke peserta lain (hindari pola copy-paste spam massal).
5. DILARANG menyebutkan durasi/waktu pengerjaan ujian (berapa menit/jam).
6. Format WhatsApp rapi (paragraf pendek berjarak baris kosong, *tebal* satu bintang, 4-6 emoji natural).
7. Kembalikan HANYA teks pesan siap kirim tanpa tanda kutip.${avoidBlock}

DRAF DASAR:
${params.baseMessage}`;

    const interactionsApi = (ai as unknown as {
      interactions?: {
        create: (req: Record<string, unknown>) => Promise<{
          output_text?: string;
          outputs?: { type?: string; text?: string }[];
        }>;
      };
    }).interactions;

    let raw = '';
    if (interactionsApi && typeof interactionsApi.create === 'function') {
      const interaction = await Promise.race([
        interactionsApi.create({
          model: 'gemini-4-hydrogen',
          input: promptText,
          system_instruction: `Anda adalah ${persona}, admin pendamping ATMA OSN 2026 (LKP Prestasi Nusantara, terkurasi Puspresnas) yang menulis pesan follow-up WhatsApp finalis penuh motivasi, hangat, terpercaya, dan selalu berbeda bahasa di setiap kontak.`,
          store: false,
          generation_config: {
            thinking_level: 'medium',
          },
        }),
        timeoutPromise,
      ]);
      raw =
        interaction.output_text?.trim() ||
        (Array.isArray(interaction.outputs)
          ? interaction.outputs
              .filter((o) => o && typeof o.text === 'string')
              .map((o) => o.text!.trim())
              .join('\n')
              .trim()
          : '');
    } else {
      const res = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            systemInstruction: `Anda adalah ${persona}, admin pendamping ATMA OSN 2026 (LKP Prestasi Nusantara, terkurasi Puspresnas).`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        }),
        timeoutPromise,
      ]);
      raw = res.text?.trim() || '';
    }

    const cleaned = raw.replace(/^["']|["']$/g, '').trim();
    if (!cleaned || cleaned.length < 180 || !cleaned.includes(formUrl)) {
      return { text: fallback, usedAi: false };
    }

    const polished = ensureViaPersonaFormatting(deBotifyWhatsAppReply(cleaned, persona), {
      personaName: persona,
      seed: params.step + recent.length + params.participant.namaSiswa.length,
    });

    if (recent.some((prev) => computeTextSimilarity(polished, prev) >= 0.68)) {
      return { text: fallback, usedAi: false };
    }

    return { text: polished, usedAi: true };
  } catch {
    return { text: fallback, usedAi: false };
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}




