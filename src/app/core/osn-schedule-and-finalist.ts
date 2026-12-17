import type {
  AiThinkingMode,
  AiThinkingPreset,
  FinalistClosingFollowUpRecord,
  FinalistClosingFollowUpStatus,
  OsnOlympiadScheduleConfig,
  SyncedGeneralInfoItem,
  SyncedParticipantRecord,
} from './osn-models';

/**
 * Official Google Form URL for Registrasi Payment & Final Ticket Gatekeeping
 * Olimpiade Siswa Nasional - OSN (requested by admin).
 */
export const FINAL_TICKET_GATEKEEPING_FORM_URL =
  'https://forms.gle/8BAsef2ox2wKDDM2A';

export const DEFAULT_OLYMPIAD_SCHEDULE: OsnOlympiadScheduleConfig = {
  penyisihanStart: '2026-12-01T00:00',
  penyisihanEnd: '2026-12-24T23:59',
  finalStart: '2026-12-25T00:00',
  finalEnd: '2026-12-28T23:59',
  simulasiNote: 'Buka 24/7 (Gratis & Bebas Kuota)',
};

export const DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES = [10, 720, 2160];

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Accepts ISO local ("2026-12-01T00:00"), ISO full, or Indonesian DD/MM/YYYY HH.mm
 * and returns canonical "YYYY-MM-DDTHH:mm" for HTML datetime-local inputs & persistence.
 */
export function normalizeOlympiadDateTimeInput(
  raw: string | null | undefined,
  fallback: string,
): string {
  const clean = String(raw ?? '').trim();
  if (!clean) return fallback;

  const isoMatch = clean.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2})[:.](\d{2}))?/,
  );
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const hour = isoMatch[4] !== undefined ? Number(isoMatch[4]) : 0;
    const minute = isoMatch[5] !== undefined ? Number(isoMatch[5]) : 0;
    if (
      year >= 2020 &&
      year <= 2099 &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      hour >= 0 &&
      hour <= 23 &&
      minute >= 0 &&
      minute <= 59
    ) {
      return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
    }
  }

  const idMatch = clean.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[\s,]+(\d{1,2})[:.](\d{2}))?/,
  );
  if (idMatch) {
    const day = Number(idMatch[1]);
    const month = Number(idMatch[2]);
    const year = Number(idMatch[3]);
    const hour = idMatch[4] !== undefined ? Number(idMatch[4]) : 0;
    const minute = idMatch[5] !== undefined ? Number(idMatch[5]) : 0;
    if (
      year >= 2020 &&
      year <= 2099 &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      hour >= 0 &&
      hour <= 23 &&
      minute >= 0 &&
      minute <= 59
    ) {
      return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
    }
  }

  return fallback;
}

export function normalizeOlympiadScheduleConfig(
  raw?: Partial<OsnOlympiadScheduleConfig> | null,
): OsnOlympiadScheduleConfig {
  return {
    penyisihanStart: normalizeOlympiadDateTimeInput(
      raw?.penyisihanStart,
      DEFAULT_OLYMPIAD_SCHEDULE.penyisihanStart,
    ),
    penyisihanEnd: normalizeOlympiadDateTimeInput(
      raw?.penyisihanEnd,
      DEFAULT_OLYMPIAD_SCHEDULE.penyisihanEnd,
    ),
    finalStart: normalizeOlympiadDateTimeInput(
      raw?.finalStart,
      DEFAULT_OLYMPIAD_SCHEDULE.finalStart,
    ),
    finalEnd: normalizeOlympiadDateTimeInput(
      raw?.finalEnd,
      DEFAULT_OLYMPIAD_SCHEDULE.finalEnd,
    ),
    simulasiNote: raw?.simulasiNote?.trim() || DEFAULT_OLYMPIAD_SCHEDULE.simulasiNote,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
  };
}

/**
 * Formats "2026-12-01T00:00" -> "01/12/2026 00.00" (matches UI screenshot format).
 */
export function formatOlympiadDateTimeCompact(raw: string): string {
  const norm = normalizeOlympiadDateTimeInput(raw, '');
  const m = norm.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return raw || '-';
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}.${m[5]}`;
}

/**
 * Formats "2026-12-25T00:00" -> "25 Desember 2026 pukul 00.00 WIB".
 */
export function formatOlympiadDateTimeIndonesian(raw: string): string {
  const norm = normalizeOlympiadDateTimeInput(raw, '');
  const m = norm.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return raw || '-';
  const year = m[1];
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  const day = Number(m[3]);
  const monthName = INDONESIAN_MONTHS[monthIdx] || m[2];
  return `${day} ${monthName} ${year} pukul ${m[4]}.${m[5]} WIB`;
}

export interface OfficialOlympiadScheduleSummary {
  hasSyncedDates: boolean;
  isAdminConfigured: boolean;
  source: 'admin_setting' | 'cbt_live';
  schedule: OsnOlympiadScheduleConfig;
  penyisihanWindow: string;
  finalWindow: string;
  penyisihanReadable: string;
  finalReadable: string;
  promptBlock: string;
  formattedReply: string;
  formattedBlock: string;
}

/**
 * Builds the canonical Olympiad schedule block used by WA CS AI, /jadwal, and follow-ups.
 * Admin-configured schedule settings always take top priority so AI answers match exact settings.
 */
export function buildOfficialOlympiadScheduleSummary(
  configuredSchedule?: Partial<OsnOlympiadScheduleConfig> | null,
  cbtInfoItems?: SyncedGeneralInfoItem[],
  sourceUrl = 'https://ujiancbt.ai.studio/',
): OfficialOlympiadScheduleSummary {
  const hasExplicitConfig = Boolean(
    configuredSchedule &&
      (configuredSchedule.penyisihanStart ||
        configuredSchedule.penyisihanEnd ||
        configuredSchedule.finalStart ||
        configuredSchedule.finalEnd),
  );
  const schedule = normalizeOlympiadScheduleConfig(configuredSchedule);

  const penyisihanWindow = `${formatOlympiadDateTimeCompact(schedule.penyisihanStart)} s.d. ${formatOlympiadDateTimeCompact(schedule.penyisihanEnd)} WIB`;
  const finalWindow = `${formatOlympiadDateTimeCompact(schedule.finalStart)} s.d. ${formatOlympiadDateTimeCompact(schedule.finalEnd)} WIB`;

  const penyisihanReadable = `${formatOlympiadDateTimeIndonesian(schedule.penyisihanStart)} s.d. ${formatOlympiadDateTimeIndonesian(schedule.penyisihanEnd)}`;
  const finalReadable = `${formatOlympiadDateTimeIndonesian(schedule.finalStart)} s.d. ${formatOlympiadDateTimeIndonesian(schedule.finalEnd)}`;

  const extraCbtNotes = (cbtInfoItems ?? [])
    .filter((item) => /pengumuman|daftar|registrasi|kuota/i.test(`${item.judul} ${item.konten}`))
    .slice(0, 2)
    .map((item) => `• ${item.judul}: ${item.konten.slice(0, 140)}`)
    .join('\n');

  const promptBlock = [
    `JADWAL PELAKSANAAN OLIMPIADE RESMI (PRIORITAS UTAMA — PENGATURAN PANITIA PUSAT & PORTAL ${sourceUrl}):`,
    `1. BABAK SIMULASI UJIAN: ${schedule.simulasiNote || 'Buka 24/7 (Gratis, fleksibel, tidak memotong kuota ujian resmi)'}.`,
    `2. JADWAL BABAK PENYISIHAN (SIMULASI BUKA 24/7): ${penyisihanReadable} (${penyisihanWindow}).`,
    `3. JADWAL BABAK FINAL: ${finalReadable} (${finalWindow}).`,
    `ATURAN KETAT JADWAL: Jika Ayah/Bunda menanyakan kapan jadwal Simulasi, Babak Penyisihan, atau Babak Final, WAJIB gunakan tanggal dan jam persis di atas. DILARANG mengarang tanggal lain atau menyebut durasi menit pengerjaan ujian.`,
    extraCbtNotes ? `Catatan Tambahan Portal CBT:\n${extraCbtNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const formattedReply = [
    `Berikut *Jadwal Resmi Pelaksanaan Olimpiade Siswa Nasional (ATMA OSN 2026)* yang aktif saat ini ya Ayah/Bunda 📅✨:`,
    ``,
    `1️⃣ *Babak Simulasi Ujian*`,
    `Buka *24/7* (Gratis & tidak memotong kuota ujian resmi, bisa langsung dicoba kapan saja).`,
    ``,
    `2️⃣ *Babak Penyisihan*`,
    `🗓️ *${penyisihanReadable}*`,
    `_(${penyisihanWindow})_`,
    ``,
    `3️⃣ *Babak Final Nasional*`,
    `🏆 *${finalReadable}*`,
    `_(${finalWindow})_`,
    ``,
    `Seluruh akses pendaftaran, latihan simulasi, dan ujian dapat dibuka melalui portal resmi *${sourceUrl}* ya Ayah/Bunda 😊`,
  ].join('\n');

  return {
    hasSyncedDates: true,
    isAdminConfigured: hasExplicitConfig,
    source: hasExplicitConfig ? 'admin_setting' : 'cbt_live',
    schedule,
    penyisihanWindow,
    finalWindow,
    penyisihanReadable,
    finalReadable,
    promptBlock,
    formattedReply,
    formattedBlock: formattedReply,
  };
}

/**
 * Determines whether a participant has closed / paid their Final Ticket (AKTIF_LUNAS).
 */
export function hasParticipantClosedFinalTicket(
  participant: SyncedParticipantRecord,
): boolean {
  const pay = `${participant.statusPembayaran || ''}`.toLowerCase();
  const sim = `${participant.statusSimulasi || ''}`.toLowerCase();
  const combined = `${pay} ${sim}`;

  const explicitUnpaid =
    pay.includes('belum') ||
    pay.includes('terkunci') ||
    pay.includes('menunggu') ||
    combined.includes('belum closing final');

  if (explicitUnpaid) return false;

  return (
    pay.includes('aktif_lunas') ||
    pay.includes('lunas') ||
    pay.includes('sudah closing') ||
    pay.includes('sudah bayar') ||
    pay.includes('terverifikasi') ||
    pay.includes('verified') ||
    pay.includes('aktif') ||
    combined.includes('sudah closing final') ||
    participant.finalDone === true
  );
}

/**
 * Determines whether a participant has completed the Final round.
 */
export function hasParticipantCompletedFinalRound(
  participant: SyncedParticipantRecord,
): boolean {
  if (participant.finalDone === true) return true;
  if (participant.finalDone === false) return false;

  const combined = `${participant.statusSimulasi || ''} ${participant.statusPendaftaran || ''}`.toLowerCase();
  if (
    combined.includes('belum final') ||
    combined.includes('belum mengerjakan final') ||
    combined.includes('belum mengerjakan babak final')
  ) {
    return false;
  }

  return (
    combined.includes('sudah mengerjakan babak final') ||
    combined.includes('sudah mengerjakan final') ||
    combined.includes('selesai final') ||
    combined.includes('selesai babak final') ||
    combined.includes('final selesai') ||
    combined.includes('final tuntas')
  );
}

/**
 * Determines whether a registered participant passed Babak Penyisihan (LOLOS, Passing Grade >= 70).
 */
export function isParticipantPassedPenyisihan(
  participant: SyncedParticipantRecord,
): boolean {
  const text = `${participant.statusSimulasi || ''} ${participant.statusPendaftaran || ''} ${participant.statusPembayaran || ''}`.toLowerCase();

  if (
    text.includes('gagal lolos') ||
    text.includes('tidak lolos') ||
    text.includes('belum lolos')
  ) {
    return false;
  }

  const explicitLolosText =
    /\blolos\b/.test(text) ||
    text.includes('finalis') ||
    text.includes('lanjut final') ||
    text.includes('lolos penyisihan');

  const donePenyisihan =
    participant.penyisihanDone === true ||
    text.includes('sudah mengerjakan babak penyisihan') ||
    text.includes('sudah penyisihan') ||
    text.includes('penyisihan selesai') ||
    explicitLolosText;

  if (typeof participant.skorTerakhir === 'number' && Number.isFinite(participant.skorTerakhir)) {
    if (donePenyisihan && participant.skorTerakhir >= 70) {
      return true;
    }
    if (participant.skorTerakhir < 70 && !explicitLolosText) {
      return false;
    }
  }

  return explicitLolosText;
}

export interface FinalistClosingEvaluation {
  shouldSend: boolean;
  shouldSendNow: boolean;
  nextStep: number;
  nextStepToSend: number | null;
  nextStatus: FinalistClosingFollowUpStatus;
  nextDueAt: string | null;
  reason: string;
}

export type EvaluateFinalistClosingInput =
  | {
      record: FinalistClosingFollowUpRecord;
      hasClosedFinal: boolean;
      hasCompletedFinal: boolean;
      nowMs?: number;
      autoEnabled: boolean;
      delaysMinutes?: number[];
    }
  | {
      enabled: boolean;
      status: FinalistClosingFollowUpStatus;
      step: number;
      eligibleSinceMs: number;
      lastFollowUpAtMs: number | null;
      hasClosedFinal: boolean;
      hasCompletedFinal: boolean;
      nowMs?: number;
      delaysMinutes?: number[];
    };

export function evaluateFinalistClosingFollowUp(
  params: EvaluateFinalistClosingInput,
): FinalistClosingEvaluation {
  const step = 'record' in params ? params.record.followUpStep : params.step;
  const status: FinalistClosingFollowUpStatus =
    'record' in params ? params.record.followUpStatus : params.status;
  const enabled = 'record' in params ? params.autoEnabled : params.enabled;
  const eligibleSinceMs =
    'record' in params
      ? Date.parse(params.record.detectedPassedAt) || Date.now()
      : params.eligibleSinceMs;
  const lastFollowUpAtMs =
    'record' in params
      ? params.record.lastFollowUpAt
        ? Date.parse(params.record.lastFollowUpAt)
        : null
      : params.lastFollowUpAtMs;
  const nowMs = params.nowMs ?? Date.now();

  if (params.hasCompletedFinal) {
    return {
      shouldSend: false,
      shouldSendNow: false,
      nextStep: step,
      nextStepToSend: null,
      nextStatus: 'completed_final',
      nextDueAt: null,
      reason: 'Peserta sudah menyelesaikan Babak Final (label otomatis diperbarui).',
    };
  }

  if (params.hasClosedFinal) {
    return {
      shouldSend: false,
      shouldSendNow: false,
      nextStep: step,
      nextStepToSend: null,
      nextStatus: 'closed_final',
      nextDueAt: null,
      reason: 'Peserta sudah Closing Tiket Final (AKTIF_LUNAS).',
    };
  }

  if (status === 'paused') {
    return {
      shouldSend: false,
      shouldSendNow: false,
      nextStep: step,
      nextStepToSend: null,
      nextStatus: 'paused',
      nextDueAt: null,
      reason: 'Follow-up dijeda manual oleh admin.',
    };
  }

  const delays =
    params.delaysMinutes && params.delaysMinutes.length > 0
      ? params.delaysMinutes
      : DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES;

  if (step >= delays.length) {
    return {
      shouldSend: false,
      shouldSendNow: false,
      nextStep: step,
      nextStepToSend: null,
      nextStatus: 'completed_sequence',
      nextDueAt: null,
      reason: 'Seluruh tahap follow-up closing final sudah terkirim.',
    };
  }

  const requiredMinutes = delays[step] ?? delays[delays.length - 1] ?? 720;
  const anchorMs = step === 0 ? eligibleSinceMs : (lastFollowUpAtMs ?? eligibleSinceMs);
  const dueAtMs = anchorMs + requiredMinutes * 60_000;
  const nextDueAt = new Date(dueAtMs).toISOString();

  if (!enabled) {
    return {
      shouldSend: false,
      shouldSendNow: false,
      nextStep: step,
      nextStepToSend: null,
      nextStatus: 'active',
      nextDueAt: null,
      reason: 'Auto follow-up peserta lolos penyisihan sedang nonaktif.',
    };
  }

  if (nowMs < dueAtMs) {
    const waitMins = Math.max(1, Math.ceil((dueAtMs - nowMs) / 60_000));
    return {
      shouldSend: false,
      shouldSendNow: false,
      nextStep: step,
      nextStepToSend: null,
      nextStatus: 'active',
      nextDueAt,
      reason: `Menunggu jeda aman (${waitMins} menit lagi).`,
    };
  }

  const upcomingStep = step + 1;
  return {
    shouldSend: true,
    shouldSendNow: true,
    nextStep: upcomingStep,
    nextStepToSend: upcomingStep,
    nextStatus: 'active',
    nextDueAt,
    reason: `Siap kirim follow-up motivasi Tiket Final tahap ${upcomingStep}.`,
  };
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Generates a unique, high-converting motivational WhatsApp follow-up message for a participant
 * who passed Babak Penyisihan, explaining ALL winner & finalist benefits, BCA payment details,
 * live Final schedule dates, and directing transferred participants to the exact Gatekeeping Form URL.
 */
export function buildUniqueFinalistClosingMessage(params: {
  participant: SyncedParticipantRecord;
  step: number;
  schedule?: Partial<OsnOlympiadScheduleConfig> | null;
  formUrl?: string;
  portalUrl?: string;
  personaName?: string;
  variantOffset?: number;
}): string {
  const p = params.participant;
  const persona = params.personaName?.trim() || 'Naura';
  const formUrl = params.formUrl?.trim() || FINAL_TICKET_GATEKEEPING_FORM_URL;
  const schedSummary = buildOfficialOlympiadScheduleSummary(
    params.schedule,
    undefined,
    params.portalUrl || 'https://ujiancbt.ai.studio/',
  );
  const studentName = p.namaSiswa?.trim() || 'Ananda';
  const mapel = p.bidang?.trim() || 'OSN 2026';
  const sekolah = p.sekolah?.trim() || '';
  const scoreText =
    typeof p.skorTerakhir === 'number' && Number.isFinite(p.skorTerakhir)
      ? ` dengan capaian skor *${p.skorTerakhir}*`
      : '';
  const step = Math.max(1, Math.min(3, Math.floor(params.step || 1)));

  const seed = stableHash(
    `${p.nomorWa}|${studentName}|${mapel}|step-${step}|offset-${params.variantOffset ?? 0}`,
  );
  const pick = <T>(arr: T[], salt: number): T => arr[(seed + salt * 7) % arr.length]!;

  const openingsByStep: Record<number, string[]> = {
    1: [
      `Assalamu'alaikum / Halo Ayah/Bunda! 🎉🌟 Kabar membanggakan dari *${persona}* (Tim Pendamping ATMA OSN 2026). Alhamdulillah, *Ananda ${studentName}*${sekolah ? ` (${sekolah})` : ''} resmi dinyatakan *LOLOS Babak Penyisihan* bidang *${mapel}*${scoreText}! 🏆`,
      `Selamat pagi/siang/sore Ayah/Bunda yang luar biasa 😊✨ Saya *${persona}* dari Panitia Pendamping *ATMA OSN 2026* membawa berita gembira: *Ananda ${studentName}* berhasil menembus standar kelulusan nasional dan *LOLOS ke Babak Final* mapel *${mapel}*${scoreText}! 🎉`,
      `Halo Ayah/Bunda, izinkan *${persona}* mengucapkan selamat sebesar-besarnya atas perjuangan hebat *Ananda ${studentName}* 🌟👏 Ananda resmi *LOLOS Babak Penyisihan* bidang *${mapel}*${scoreText} dan berhak melangkah ke panggung *Babak Final Nasional OSN 2026*! 🏆`,
      `Kabar istimewa untuk Ayah/Bunda hari ini 🤗🏅 Saya *${persona}* dari *ATMA OSN 2026* mengabarkan bahwa *Ananda ${studentName}* sukses melewati Babak Penyisihan mapel *${mapel}*${scoreText} dan masuk jajaran finalis nasional! ✨`,
    ],
    2: [
      `Halo Ayah/Bunda, *${persona}* izin menyapa kembali dengan hangat ya ☺️🌟 Kesempatan emas *Ananda ${studentName}* di *Babak Final Nasional OSN 2026* (${mapel}) masih terbuka lebar, jangan sampai terlewat momentum berprestasinya! 🏆`,
      `Assalamu'alaikum / Halo Ayah/Bunda 🙏✨ *${persona}* kembali mengingatkan dengan penuh semangat bahwa tiket menuju *Babak Final* untuk *Ananda ${studentName}* bidang *${mapel}* belum diaktifkan. Sayang sekali jika capaian lolos penyisihan Ananda berhenti di tengah jalan! 💪`,
      `Halo Ayah/Bunda tersayang 😊🏅 *${persona}* dari *ATMA OSN 2026* ingin memastikan *Ananda ${studentName}* tidak ketinggalan persiapan *Babak Final* mapel *${mapel}*. Semakin cepat aktif, semakin cepat Ananda bisa berlatih lewat bonus persiapan juaranya! 📘`,
    ],
    3: [
      `Halo Ayah/Bunda 🙏⏳ Ini pengingat hangat terakhir dari *${persona}* agar *Ananda ${studentName}* bisa segera mengamankan kursi *Babak Final Nasional OSN 2026* bidang *${mapel}* sebelum jadwal Final ditutup! 🏆`,
      `Assalamu'alaikum / Halo Ayah/Bunda 😊🌟 *${persona}* benar-benar berharap *Ananda ${studentName}* bisa tampil membanggakan di *Babak Final* (${mapel}). Mari wujudkan pengalaman juara nasional yang akan dikenang Ananda seumur hidup! ✨`,
      `Halo Ayah/Bunda, kesempatan finalis untuk *Ananda ${studentName}* di bidang *${mapel}* tinggal selangkah lagi 🏅💪 Yuk segera selesaikan *Registrasi Payment & Final Ticket Gatekeeping* sebelum jendela ujian Final berakhir ya!`,
    ],
  };

  const motivations = [
    `Tidak semua peserta mampu melewati ketat dan tingginya standar Babak Penyisihan nasional. Pencapaian *Ananda ${studentName}* membuktikan potensi besar yang sangat layak diberi panggung terbaik di Babak Final agar rasa percaya diri dan portofolio prestasinya melesat jauh! 🚀`,
    `Langkah menuju Babak Final adalah investasi berharga untuk masa depan pendidikan *Ananda ${studentName}*. Pengalaman bertanding di level nasional melatih mental juara, ketangkasan berpikir HOTS, sekaligus membangun rekam jejak prestasi sejak dini! 🌟`,
    `Bayangkan betapa bangganya *Ananda ${studentName}* ketika namanya tercatat sebagai Finalis bahkan Juara Nasional OSN 2026. Momen seperti ini sangat jarang datang dua kali—mari dukung langkah emas Ananda sampai garis finish! 🏆❤️`,
    `Keberhasilan menembus Babak Penyisihan adalah bukti nyata kerja keras *Ananda ${studentName}*. Dengan dukungan penuh Ayah/Bunda di tahap Final ini, Ananda berpeluang besar membawa pulang predikat Juara Nasional dan portofolio akademik bergengsi! ✨`,
  ];

  const benefitBlocks = [
    [
      `*Semua Benefit & Apresiasi Lengkap untuk Finalis & Para Juara Babak Final:*`,
      `🏆 *Peluang Predikat Juara 1, Juara 2, dan Juara 3 Nasional* beserta apresiasi *Piala Marmer / Trophy Winner & Medali Juara* sesuai penetapan resmi panitia.`,
      `📜 *E-Sertifikat Penghargaan Resmi Ber-QR Code ("OSN 2026 VERIFIED")* berlegalitas LKP Prestasi Nusantara (Izin Kemendikbudristek & SK Kemenkumham RI) yang terkurasi Puspresnas untuk penguatan portofolio *PPDB/SPMB Jalur Prestasi* & pengajuan beasiswa.`,
      `🎁 *BONUS GRATIS #1: OSN Playbook 1 Million Special Free* (panduan strategi & mindset juara senilai *Rp 1.000.000*) langsung terbuka begitu status *AKTIF_LUNAS*.`,
      `📘 *BONUS GRATIS #2: Bank Soal Strategi Juara Olimpiade* untuk bekal latihan matang sebelum hari-H Babak Final.`,
      `🛡️ *Akses Eksklusif Preview Dokumen Resmi Puspresnas* (Surat Keterangan Kurasi & Laporan Analisis Capaian Akademik) + *kuota ujian 2x per siswa per mapel*.`,
    ].join('\n'),
    [
      `*Keuntungan Eksklusif yang Langsung Didapat Ananda & Para Juara:*`,
      `🥇 *Berebut Tahta Juara 1, Juara 2, dan Juara 3 Nasional* dengan penghargaan *Piala / Trophy Winner & Medali* tingkat nasional.`,
      `✅ *E-Sertifikat Resmi Ber-QR Verifikasi ("OSN 2026 VERIFIED")* terkurasi Puspresnas yang kredibel untuk melengkapi berkas *PPDB/SPMB Jalur Prestasi* maupun seleksi sekolah unggulan.`,
      `🔥 *LANGSUNG GRATIS 2 Bonus Eksklusif Closing*: *OSN Playbook 1 Million Special Free* (senilai *Rp 1 Juta*) + *Bank Soal Strategi Juara Olimpiade*.`,
      `📊 *Hak Akses Preview Dokumen Resmi Puspresnas* (Surat Keterangan Kurasi & Pemetaan Psikometri Akademik) serta *kuota pengerjaan 2x per mapel* di ruang CBT resmi.`,
    ].join('\n'),
    [
      `*Mengapa Sangat Rugi Melewatkan Babak Final OSN 2026?*`,
      `• *Prestasi & Penghargaan Juara*: Kesempatan meraih gelar *Juara 1, Juara 2, dan Juara 3 Nasional* + apresiasi *Piala Marmer/Trophy & Medali Juara*.`,
      `• *Portofolio Resmi PPDB/SPMB*: *E-Sertifikat Resmi Ber-QR Code Verifikasi* (terkurasi Puspresnas, Izin Kemendikbudristek & SK Kemenkumham RI) yang sah diverifikasi sekolah tujuan.`,
      `• *2 Bonus Premium Gratis*: Begitu *AKTIF_LUNAS*, langsung terbuka *OSN Playbook (senilai Rp 1.000.000)* + *Bank Soal Strategi Juara*.`,
      `• *Preview Dokumen Puspresnas & Kuota 2x/Mapel*: Pemetaan potensi anak secara objektif + 2x kesempatan ujian Babak Final per mapel.`,
    ].join('\n'),
  ];

  const scheduleNotes = [
    `📅 *Jadwal Resmi Babak Final*: *${schedSummary.finalReadable}* _(${schedSummary.finalWindow})_.`,
    `🗓️ *Catat Jadwal Babak Final*: *${schedSummary.finalReadable}* (${schedSummary.finalWindow}). Mengaktifkan tiket lebih awal membuat Ananda langsung bisa belajar dari 2 Bonus Eksklusif sejak hari ini!`,
  ];

  const paymentCtas = [
    [
      `*Langkah Mudah Registrasi Payment & Final Ticket Gatekeeping OSN:*`,
      `1. Transfer biaya Tiket Babak Final sebesar *Rp 99.000 per siswa per mapel* ke satu-satunya rekening resmi panitia: *BCA 555-512-4926 A/N ATMA* (bisa dari BCA, BRI, Mandiri, BNI, BSI, atau e-wallet via BI-FAST).`,
      `2. Pastikan menyiapkan *NISN / Nomor Induk Siswa* (4–20 karakter) serta rincian *Mata Pelajaran* yang diaktifkan.`,
      `3. Bagi Ayah/Bunda yang *sudah melakukan transfer*, silakan segera lengkapi konfirmasi *Registrasi Payment & Final Ticket Gatekeeping Olimpiade Siswa Nasional - OSN* melalui tautan formulir resmi berikut:`,
      `👉 ${formUrl}`,
    ].join('\n'),
    [
      `*Cara Cepat Aktivasi Tiket Final (AKTIF_LUNAS):*`,
      `• Transfer resmi *Rp 99.000 / siswa / mapel* ke rekening tunggal panitia *BCA 555-512-4926 A/N ATMA*.`,
      `• Siapkan *NISN / Nomor Induk Siswa* (PAUD/TK boleh pakai NIS sekolah) & nama mapel pilihan.`,
      `• Jika sudah transfer, langsung isi formulir *Registrasi Payment & Final Ticket Gatekeeping Olimpiade Siswa Nasional - OSN* di link resmi ini agar tiket & 2 bonus langsung diproses:`,
      `🔗 ${formUrl}`,
    ].join('\n'),
  ];

  const closings = [
    `Jika Ayah/Bunda sudah mengisi formulir atau masih ada pertanyaan seputar pembayaran, NISN, maupun jadwal Babak Final, boleh langsung balas chat ini ya—*${persona}* siap mendampingi sampai status *Ananda ${studentName}* resmi *AKTIF_LUNAS*! Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Yuk kita dukung langkah *Ananda ${studentName}* meraih podium juara nasional tahun ini! Jika ada kendala transfer atau pengisian form, tinggal kabari *${persona}* di sini ya. Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
  ];

  return [
    pick(openingsByStep[step] ?? openingsByStep[1]!, 1),
    pick(motivations, 2),
    pick(benefitBlocks, 3),
    pick(scheduleNotes, 4),
    pick(paymentCtas, 5),
    pick(closings, 6),
  ].join('\n\n');
}

/**
 * Determines whether an incoming customer message should bypass rigid keyword/fixed templates
 * and go directly to Gemini 4 Hydrogen so the answer truly matches the customer's question.
 */
export function shouldBypassTemplateForGeminiAi(params: {
  text: string;
  hasImage?: boolean;
  isComplaintOrFrustrated?: boolean;
  matchedRuleMatchMode?: 'exact' | 'contains' | null;
  matchedRuleKeywords?: string | null;
  isReplyAllMode?: boolean;
}): { bypassTemplate: boolean; reason: string } {
  if (params.hasImage) {
    return {
      bypassTemplate: true,
      reason: 'Pesan disertai gambar/screenshot — dianalisa langsung oleh Gemini 4 Hydrogen.',
    };
  }
  if (params.isComplaintOrFrustrated) {
    return {
      bypassTemplate: true,
      reason: 'Terindikasi kendala/keluhan — dianalisa empatik oleh Gemini 4 Hydrogen.',
    };
  }

  const trimmed = (params.text || '').trim();
  if (!trimmed) {
    return { bypassTemplate: false, reason: 'Pesan kosong.' };
  }

  if (/^\/[a-z]/i.test(trimmed)) {
    return { bypassTemplate: false, reason: 'Perintah slash ditangani command router.' };
  }

  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const words = lower.split(' ').filter(Boolean);

  if (/^[0-9]$/.test(lower)) {
    return { bypassTemplate: false, reason: 'Trigger angka menu singkat.' };
  }
  if (
    words.length <= 2 &&
    /^(halo|hai|hi|hello|assalamualaikum|assalamu'alaikum|pagi|siang|sore|malam|menu|bantuan|help|mau|sudah|gas|siap|oke|ok|ya)$/i.test(
      lower.replace(/[!?.,]/g, ''),
    )
  ) {
    return { bypassTemplate: false, reason: 'Sapaan atau trigger kata pendek.' };
  }

  if (
    params.matchedRuleMatchMode === 'exact' &&
    params.matchedRuleKeywords &&
    params.matchedRuleKeywords
      .split(',')
      .some((kw) => kw.trim().toLowerCase() === lower) &&
    words.length <= 3
  ) {
    return { bypassTemplate: false, reason: 'Kecocokan persis (exact) aturan template singkat.' };
  }

  const hasQuestionWords =
    /\b(kenapa|mengapa|bagaimana|gimana|apakah|bisa gak|bisa tidak|bedanya|perbedaan|kalau|jika|misalnya|hitung|total|berapa|kapan|solusi|kendala|masalah|error|gagal|terkunci|belum masuk|sudah transfer|salah ketik|nisn|puspresnas|ppdb|spmb|kurasi|refund|kuota|2 mapel|2 anak|kakak|adik|screenshot|watermark|sertifikat|piala|juara|jadwal)\b/i.test(
      lower,
    );

  const hasMultipleClauses =
    (lower.match(/\?/g) ?? []).length >= 1 ||
    words.length >= 7 ||
    trimmed.length >= 42 ||
    /\b(tapi|tetapi|namun|padahal|sedangkan|terus|lalu|dan juga|atau)\b/i.test(lower);

  if (params.isReplyAllMode && (hasQuestionWords || hasMultipleClauses)) {
    return {
      bypassTemplate: true,
      reason: 'Pertanyaan spesifik di mode Reply All dialihkan ke Gemini 4 Hydrogen.',
    };
  }

  if (hasQuestionWords && words.length >= 4) {
    return {
      bypassTemplate: true,
      reason: 'Pertanyaan spesifik pelanggan membutuhkan jawaban kontekstual Gemini 4 Hydrogen.',
    };
  }

  if (hasMultipleClauses) {
    return {
      bypassTemplate: true,
      reason: 'Pesan multi-klausa / kompleks di luar template — dianalisa Gemini 4 Hydrogen.',
    };
  }

  return { bypassTemplate: false, reason: 'Cocok dengan template standar.' };
}

export interface GeminiReasoningPlan {
  model: 'gemini-4-hydrogen';
  thinkingMode: AiThinkingMode;
  thinkingLevel: 'MEDIUM' | 'HIGH';
  interactionThinkingLevel: 'medium' | 'high';
  timeoutMs: number;
  reason: string;
}

/**
 * Selects Gemini 4 Hydrogen with adaptive MEDIUM–HIGH reasoning depth so WA CS AI
 * provides accurate, context-aware answers for questions outside static templates.
 */
export function resolveGeminiReasoningPlan(params: {
  text: string;
  hasImage?: boolean;
  conversationTurns?: number;
  isComplaintOrFrustrated?: boolean;
  bypassedTemplate?: boolean;
  configuredThinkingLevel?: AiThinkingPreset;
}): GeminiReasoningPlan {
  const trimmed = (params.text || '').trim();
  const lower = trimmed.toLowerCase();
  const questionMarks = (trimmed.match(/\?/g) ?? []).length;

  const isHardReasoningCase =
    Boolean(params.hasImage) ||
    Boolean(params.isComplaintOrFrustrated) ||
    params.configuredThinkingLevel === 'HIGH' ||
    questionMarks >= 2 ||
    trimmed.length >= 115 ||
    (params.conversationTurns ?? 0) >= 5 ||
    /\b(bandingkan|perbedaan|bedanya|hitung|total|2 mapel|3 mapel|4 mapel|2 anak|komplain|marah|kecewa|penipuan|legalitas|refund|terkunci|belum aktif|sudah transfer|anti-cheat|pelanggaran|error|gagal|salah ketik|revisi|reset kuota)\b/i.test(
      lower,
    );

  if (isHardReasoningCase) {
    return {
      model: 'gemini-4-hydrogen',
      thinkingMode: 'deep',
      thinkingLevel: 'HIGH',
      interactionThinkingLevel: 'high',
      timeoutMs: 26_000,
      reason: params.bypassedTemplate
        ? 'Analisa mendalam pesan pelanggan di luar template (Gemini 4 Hydrogen · HIGH)'
        : 'Penalaran tinggi untuk kasus kompleks/komplain/multi-pertanyaan (Gemini 4 Hydrogen · HIGH)',
    };
  }

  return {
    model: 'gemini-4-hydrogen',
    thinkingMode: 'deep',
    thinkingLevel: 'MEDIUM',
    interactionThinkingLevel: 'medium',
    timeoutMs: 18_000,
    reason: params.bypassedTemplate
      ? 'Penalaran menengah untuk menjawab pertanyaan spesifik pelanggan di luar template (Gemini 4 Hydrogen · MEDIUM)'
      : 'Penalaran menengah adaptif untuk jawaban presisi (Gemini 4 Hydrogen · MEDIUM)',
  };
}
