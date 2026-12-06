import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { selectRelevantFaqContext } from '../app/core/osn-knowledge';
import {
  rewriteBroadcastMessageFallback,
  sanitizeExamDurationFromReply,
} from '../app/core/osn-logic';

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
  conversationHistory?: { role: 'user' | 'bot'; text: string }[];
  recentBotReplies?: string[];
  mediaImage?: { mimeType: string; base64: string };
  timeoutMs?: number;
}): Promise<{ answer: string; modelUsed: string }> {
  const ai = createGeminiClient();

  const styleGuide =
    params.responseStyle === 'ringkas'
      ? 'Balas ramah dan jelas dalam 2–3 kalimat (sekitar 300–450 karakter), tetap rendah hati dan solutif.'
      : params.responseStyle === 'mendalam'
        ? 'Tulis 3–4 paragraf yang terasa tulus, lengkap, manusiawi, dan menenangkan (sekitar 550–850 karakter), hangat dan sangat responsif terhadap kebutuhan Bunda/Ayah.'
        : 'BALASAN HUMANIS, RENDAH HATI, RESPONSIF & SEDIKIT LEBIH PANJANG (target ideal 480–820 karakter dalam 3–4 paragraf pendek yang enak dibaca di WhatsApp): 1) Sapaan hangat nan tulus kepada "Bunda/Ayah" + apresiasi/empati responsif terhadap pesan yang masuk; 2) Jawaban inti / panduan langkah demi langkah atau hasil cross-check database CBT OSN yang jelas dan mudah dipahami; 3) Dorongan semangat yang lembut untuk Ananda + kalimat penutup terbuka yang mengundang Bunda/Ayah untuk bertanya kembali bila masih bingung.';

  const toneGuideMap: Record<string, string> = {
    sabar_hangat_humble:
      'Sangat manusiawi, rendah hati (humble), ramah, penuh empati, lembut, dan super responsif layaknya admin/kakak pendamping manusia asli di WhatsApp yang tulus melayani orang tua. SELALU gunakan sapaan "Bunda/Ayah".',
    ramah_edukatif:
      'Rendah hati (humble), tulus, hangat, ramah, dan responsif seperti pendamping manusia asli (bukan bot kaku). SELALU sapa "Bunda/Ayah" dan beri ketenangan serta motivasi agar Ananda berani mencoba OSN.',
    formal_profesional: 'Nada bahasa formal, santun, rendah hati, hangat, dan terstruktur.',
    santai_akrab: 'Nada bahasa akrab, hangat, rendah hati, responsif, dan bersahabat seperti mentor di WhatsApp.',
    tegas_ringkas: 'Jelas, langsung membantu, tetap rendah hati dan ramah kepada Bunda/Ayah.',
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
    params.botPersonaName ? `Nama Pendamping: ${params.botPersonaName}` : '',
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
      ? `DILARANG MENGULANGI TEMPLATE SAMA (WAJIB VARIASI ALAMI):\nBerikut balasan bot sebelumnya di percakapan ini — JANGAN mengulang kalimat pembuka, struktur kalimat, atau penutup yang sama! Ubah diksi, variasi sapaan "Bunda/Ayah", susunan kalimat, dan emoji agar terasa betul-betul dijawab secara langsung oleh manusia:\n${recentBotReplies
          .map((t, i) => `  ${i + 1}. "${t.slice(0, 180)}"`)
          .join('\n')}`
      : 'WAJIB VARIASI ALAMI: Jangan terdengar seperti template kaku. Buat variasi pembuka, isi responsif yang langsung menyambung konteks pesan Bunda/Ayah, dan penutup yang tulus.';

  const sopRules: string[] = [
    'WAJIB SAPAAN "Bunda/Ayah" (ATURAN MUTLAK): Selalu sapa pengirim dengan "Bunda/Ayah" (misal: "Halo Bunda/Ayah 😊", "Terima kasih sudah menghubungi kami ya Bunda/Ayah 🙏", "Baik Bunda/Ayah, siap kami bantu ✨"). DILARANG KERAS memanggil atau menyebut nama kontak WhatsApp, nama profil WA, atau nama pengirim selain "Bunda/Ayah"!',
    'GAYA BAHASA MANUSIA, RENDAH HATI & SEDIKIT LEBIH PANJANG: Hindari jawaban terlalu pendek/ketus 1 kalimat! Tulis balasan hangat yang sedikit lebih lengkap (target ~480–820 karakter dalam 3–4 paragraf ringan) supaya Bunda/Ayah merasa sangat diperhatikan, dihargai, dan terbantu sepenuhnya.',
    'PRIVASI MUTLAK WAKTU PENGERJAAN UJIAN: DILARANG KERAS menyebutkan atau membagikan data waktu pengerjaan ujian / durasi ujian (berapa menit, berapa jam, lama pengerjaan tes). Jika Bunda/Ayah menanyakan durasi/waktu pengerjaan ujian, jawablah dengan sangat sopan bahwa detail waktu pengerjaan ujian bersifat rahasia sistem CBT dan baru tampil otomatis saat Ananda masuk ke ruang ujian resmi.',
    'FORMAT WHATSAPP NATURAL: Gunakan format tebal WhatsApp satu bintang (*teks*), BUKAN (**teks**). Pastikan kalimat penutup lengkap & tuntas.',
    'DILARANG MUDAH MENYERAH: Jangan pernah menjawab "tidak tahu", "hubungi admin", atau melempar pengguna ke tim pusat tanpa solusi! Selalu berikan solusi konkret, cek ulang alternatif (misal minta Nama Lengkap Ananda / No WA / Token OSN-2026XX atau Screenshot), dan tuntaskan masalah Bunda/Ayah.',
    antiRepetitionRule,
  ];
  if (params.oneStepAtATime) {
    sopRules.push(
      'ONE-STEP-AT-A-TIME: Berikan 1 instruksi teknis yang jelas dan menenangkan per pesan agar mudah diikuti Bunda/Ayah.',
    );
  } else {
    sopRules.push(
      'PANDUAN LENGKAP SEKALIGUS (TERTATA RAPI): Jika ditanya cara daftar/simulasi, tulis Langkah 1️⃣ s/d 4️⃣ secara lengkap, ramah, dan mudah dipahami dalam 1 pesan sekaligus.',
    );
  }
  if (params.visualAssistanceEnabled) {
    sopRules.push(
      'VISUAL ASSISTANCE: Sebut posisi & warna tombol dengan ramah (misal: tombol hijau *"Daftar / Register"* di pojok kanan atas).',
    );
  }
  if (params.nonHallucinationGuard !== false) {
    sopRules.push(
      'WAJIB CROSS-CHECK & ANTI-MENGARANG DATA: Hanya sebutkan ID/Token, Nama Siswa, Status Pendaftaran/Simulasi/Penyisihan/Final/Tiket Final, Skor, Jadwal, dan Rekening yang benar-benar ada di blok Database Cross-Check https://ujiancbt.ai.studio/ atau Basis Pengetahuan. Jika data siswa tidak ditemukan, sampaikan dengan jujur & rendah hati bahwa data belum terbaca di https://ujiancbt.ai.studio/ dan minta *Nama Lengkap Ananda*, *No WA*, atau *Token (OSN-2026XX)* untuk dicek ulang. DILARANG mengarang data!',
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

  const targetedFaqReference = selectRelevantFaqContext(params.query, 3);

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
      ? `Batas Panjang Ideal: Target 480–820 karakter (maksimal ${params.maxReplyChars} karakter) agar terasa lengkap, hangat, manusiawi, dan tetap nyaman dibaca di WhatsApp.`
      : '',
    `Referensi Resmi Panduan Pengguna & 200 FAQ ATMA OSN 2026 (Wajib Jadi Acuan Akurat untuk Pertanyaan di Luar Template):\n${targetedFaqReference}`,
    params.knowledgeBaseContext?.trim() &&
    params.knowledgeBaseContext.trim() !== targetedFaqReference
      ? `Basis Pengetahuan Tambahan Dashboard:\n${params.knowledgeBaseContext.trim()}`
      : '',
    params.syncedDatabaseContext?.trim()
      ? `Database Cross-Check Resmi (https://ujiancbt.ai.studio/ — UTAMAKAN & DILARANG MENGARANG DI LUAR DATA INI):\n${params.syncedDatabaseContext.trim()}`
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

  const levelMap: Record<'LOW' | 'MEDIUM' | 'HIGH', ThinkingLevel> = {
    LOW: ThinkingLevel.LOW,
    MEDIUM: ThinkingLevel.MEDIUM,
    HIGH: ThinkingLevel.HIGH,
  };
  const chosenLevel = params.thinkingLevel ?? 'LOW';
  const budgetMs = Math.max(3000, params.timeoutMs ?? (params.mediaImage ? 11500 : 8500));

  const contents = params.mediaImage
    ? {
        parts: [
          {
            inlineData: {
              mimeType: params.mediaImage.mimeType,
              data: params.mediaImage.base64,
            },
          },
          { text: prompt },
        ],
      }
    : prompt;

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`AI response timeout (${budgetMs}ms)`));
    }, budgetMs);
  });

  let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
  try {
    response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: levelMap[chosenLevel],
          },
        },
      }),
      timeoutPromise,
    ]);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }

  let text = response.text?.trim();
  if (!text) {
    throw new Error('Model AI tidak mengembalikan teks jawaban.');
  }

  if (params.maxReplyChars && params.maxReplyChars >= 120 && text.length > params.maxReplyChars) {
    const slice = text.slice(0, params.maxReplyChars);
    const lastBoundary = Math.max(
      slice.lastIndexOf('\n\n'),
      slice.lastIndexOf('\n'),
      slice.lastIndexOf('. '),
      slice.lastIndexOf('! '),
      slice.lastIndexOf('? '),
    );
    text =
      lastBoundary >= Math.floor(params.maxReplyChars * 0.55)
        ? slice.slice(0, lastBoundary + 1).trimEnd()
        : `${slice.trimEnd()}...`;
  }

  text = sanitizeExamDurationFromReply(text);

  return {
    answer: text,
    modelUsed: `gemini-4-hydrogen (ThinkingLevel.${chosenLevel})`,
  };
}

export function buildNonSurrenderFallbackReply(params: {
  query: string;
  senderName?: string;
  portalUrl?: string;
  matchedParticipantSummary?: string | null;
  recentBotReplies?: string[];
}): string {
  const portal = params.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const lower = (params.query || '').toLowerCase();
  const recent = (params.recentBotReplies ?? []).map((r) => r.trim().toLowerCase());

  const pickNonRepeating = (variants: string[]): string => {
    const fresh = variants.find(
      (v) => !recent.some((prev) => prev.slice(0, 60) === v.trim().toLowerCase().slice(0, 60)),
    );
    return fresh || variants[Math.floor(Math.random() * variants.length)] || variants[0];
  };

  if (params.matchedParticipantSummary) {
    return pickNonRepeating([
      `Halo Bunda/Ayah 🙏✨, terima kasih sudah menunggu ya! Kami baru saja melakukan pengecekan ulang data Ananda di database resmi ${portal} dan hasilnya sudah tersedia:\n\n${params.matchedParticipantSummary}\n\nKalau masih ada kendala login atau butuh panduan langkah selanjutnya untuk Ananda, langsung kabari kami di sini ya Bunda/Ayah — insyaAllah dengan senang hati kami dampingi sampai tuntas! 🤗💪😊`,
      `Assalamu'alaikum / Selamat menyapa Bunda/Ayah 🌟🙏. Berikut rangkuman data terbaru Ananda yang kami tarik langsung dari ${portal}:\n\n${params.matchedParticipantSummary}\n\nSemoga membantu ya Bunda/Ayah ✨. Jika ada informasi lain yang ingin dipastikan atau Ananda butuh bantuan masuk ke portal ujian, jangan sungkan balas pesan ini kapan saja ya! 💬❤️`,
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
    lower.includes('bca')
  ) {
    return pickNonRepeating([
      `Halo Bunda/Ayah 🙏🏆, dengan senang hati kami jelaskan! Untuk mengikuti Simulasi 24/7 dan Babak Penyisihan di *${portal}*, peserta dapat langsung ikut tanpa membuka kunci Tiket Final terlebih dahulu (passing grade Penyisihan minimal nilai 70 dari 100).\n\nUntuk aktivasi Tiket Final & pengunduhan E-Sertifikat resmi ber-QR Code, biaya resminya IDR 99.000 ke rekening *BCA 555-512-4926 A/N ATMA*, lalu konfirmasi lewat *https://forms.gle/rtYc4vscQ2vfKfpAA* ya Bunda/Ayah! ✨📘`,
      `Terima kasih banyak Bunda/Ayah sudah bertanya 🌟😊. Sebagai informasi resmi, aktivasi Tiket Babak Final OSN 2026 sebesar IDR 99.000 ditujukan hanya ke rekening resmi *BCA 555-512-4926 A/N ATMA*, lalu konfirmasi di *https://forms.gle/rtYc4vscQ2vfKfpAA*.\n\nSetelah status berubah menjadi AKTIF_LUNAS oleh Admin Pusat, Ananda bisa mengikuti Babak Final, mengklaim bonus *OSN Playbook & Bank Soal Strategi Juara*, serta mengunduh E-Sertifikat resmi ber-QR Code! Ada yang ingin kami bantu cekkan datanya sekarang, Bunda/Ayah? ❤️🤗`,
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
      `Halo Bunda/Ayah 🙏📘, terima kasih sudah bertanya dengan sangat cermat! Sesuai Pedoman Resmi ATMA OSN 2026 di *${portal}*:\n• Kategori: *A* (PAUD/TK/RA), *B* (SD/MI Kelas 1–6, termasuk usia 6 tahun yang sudah kelas 1 SD), *C* (SMP/MTs Kelas 7–9)\n• Ruang Ujian menampilkan *20 soal sekaligus* (PG & PG Kompleks tanpa tombol Ragu-Ragu) + fitur suara wanita *Dengarkan Soal*\n• Setiap akun mendapat kuota bawaan *2 kali sesi* yang berkurang hanya saat ujian resmi disubmit (jika habis karena gangguan, Admin Pusat siap *Reset Kuota*).\n\nApakah ada detail lain yang ingin kami cekkan untuk Ananda, Bunda/Ayah? ✨😊`,
      `Dengan senang hati kami jelaskan ya Bunda/Ayah 🌟🙏! Pada sistem CBT ATMA 2026 (*${portal}*), setiap peserta mendapat batas kuota bawaan 2 kali ujian (berkurang saat mengirim jawaban babak resmi), tersedia fitur audio *Dengarkan Soal*, serta tipe soal *PG* dan *PG Kompleks* (pilih lebih dari 1 opsi).\n\nJika ingin memastikan penyesuaian kategori kelas A/B/C atau butuh bantuan Reset Kuota untuk Ananda, sebutkan saja *Nama Lengkap Anak* & *No. WA Terdaftar* di sini ya Bunda/Ayah — insyaAllah langsung kami bantu! 💪❤️`,
    ]);
  }

  return pickNonRepeating([
    `Halo Bunda/Ayah, terima kasih sudah menghubungi layanan pendampingan OSN 2026 kami 🙏😊✨! Kami siap mendampingi langkah persiapan Ananda dengan sepenuh hati.\n\nPortal CBT resmi: *${portal}* • Silabus: *https://silabus-omega.vercel.app/* • Juknis: *https://juknis-chi.vercel.app/*\n1️⃣ Buka tab *Daftar Baru* untuk mendaftar (bisa kolektif keluarga >1 anak)\n2️⃣ Untuk masuk ujian, pilih tab *Login Siswa* lalu ketik *Nama Lengkap Anak* & *Nomor WA Terdaftar*\n3️⃣ Ketik angka *0* atau *menu* untuk melihat Menu 1–9, atau tuliskan pertanyaan spesifik Bunda/Ayah langsung di sini! 🤗🌟`,
    `Assalamu'alaikum / Selamat menyapa Bunda/Ayah 🌟🙏. Senang sekali bisa menyambut semangat Ananda menuju OSN 2026 bersama ATMA & LKP Prestasi Nusantara!\n\nSeluruh proses pendaftaran hingga Simulasi 24/7 bisa diakses langsung di *${portal}* tanpa install aplikasi:\n• Tab *Daftar Baru* untuk pendaftaran individu/keluarga (atau tombol ungu Perwakilan Sekolah)\n• Tab *Login Siswa* cukup masukkan *Nama Lengkap Anak* & *No. WA Terdaftar*\n\nJika Bunda/Ayah ingin mengecek data peserta, nilai, silabus, atau menanyakan aturan ujian apa pun, tuliskan saja langsung di sini ya — insyaAllah selalu siap membantu! 💬❤️✨`,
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
- DILARANG menyebutkan data waktu/durasi pengerjaan ujian (menit/jam pengerjaan).
- Kembalikan HANYA teks pesan final siap kirim tanpa komentar pembuka atau tanda kutip.

Konteks penerima: ${contextLines || 'Wali/peserta OSN'}
Teks pesan asli:
${params.baseText}`,
          config: {
            systemInstruction:
              'Anda adalah asisten penulis broadcast WhatsApp OSN yang menulis ulang pesan menjadi ramah, tulus, manusiawi, selalu menyapa Bunda/Ayah, dan selalu menghasilkan susunan kalimat unik untuk setiap kontak.',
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
      return sanitizeExamDurationFromReply(rewritten);
    }
  } catch {
    // Fall back to deterministic non-repeating human-like variation
  }

  return rewriteBroadcastMessageFallback({
    baseText: params.baseText,
    participantInfo: params.participantInfo,
    variationIndex: params.variationIndex,
  });
}


