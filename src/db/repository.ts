import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { desc, eq } from 'drizzle-orm';
import type { Response } from 'express';
import {
  buildRankedLeaderboard,
  calculatePracticeScore,
  canPinItem,
  computeAutoLabelsForContact,
  detectFrustrationOrFailure,
  extractParticipantVariables,
  findSyncedParticipant,
  formatSyncedDatabaseContextForAi,
  inferNextFunnelPhase,
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
  normalizeWaPhoneDigits,
  parseWhatsAppCommand,
  sanitizeExamDurationText,
} from '../app/core/osn-logic';
import {
  createOsnMenuAutomationRules,
  OSN_CORE_KNOWLEDGE_SUMMARY,
} from '../app/core/osn-knowledge';
import {
  OSN_AUTO_LABELS,
  type AutomationAutoReplyMode,
  type AutomationSnapshot,
  type BotAiWorkflowConfig,
  type BotConfigState,
  type BotMessageItem,
  type BotWorkflowRule,
  type BroadcastAttachmentPayload,
  type BroadcastJobRecord,
  type BroadcastRecipientResult,
  type BroadcastSnapshot,
  type BroadcastTargetMode,
  type BroadcastTemplateItem,
  type CompetitionItem,
  type ContactLabelRecord,
  type DashboardSummary,
  type ExternalAppBridgeConfig,
  type ExternalDatabaseSnapshot,
  type LabelDefinition,
  type LabelsSnapshot,
  type MessageAnalyticsRecord,
  type NotificationLogItem,
  type OsnBidang,
  type OsnStage,
  type ParticipantConversationState,
  type PracticeQuestionItem,
  type ScheduledMessageItem,
  type ScheduledMessageStatus,
  type ScheduledRecurrence,
  type ScoreReportItem,
  type SimChatMetaSnapshot,
  type StudyMaterialItem,
  type SyncedGeneralInfoItem,
  type SyncedParticipantRecord,
  type WaAnalyticsSummary,
  type WaGroupWithMembers,
  type WaQueueStats,
  type WaWarmConfig,
  type WaWarmLogEntry,
  type WaWarmSnapshot,
  type WarmMessageMode,
  type WarmTargetItem,
  type WorkflowExecutionLog,
} from '../app/core/osn-models';
import { buildWaAnalyticsSummary } from '../app/core/wa-analytics';
import {
  DEFAULT_WARM_TEMPLATES,
  LEGACY_WARM_TEMPLATES_PREFIX,
  getWibClockInfo,
  normalizeTargetDailyCounters,
  normalizeWarmPhoneNumber,
  parseBulkWarmTargets,
} from '../app/core/wa-warming';
import { db, isSqlConfigured } from './index.js';
import {
  botMessages,
  competitions,
  notificationLogs,
  practiceQuestions,
  scoreReports,
  studyMaterials,
} from './schema.js';
import {
  SEED_COMPETITIONS,
  SEED_MATERIALS,
  SEED_QUESTIONS,
  buildSeedBotMessages,
  buildSeedNotifications,
  buildSeedScores,
} from './seed-data.js';
import {
  buildNonSurrenderFallbackReply,
  solveOsnQueryWithHighThinking,
} from '../lib/gemini.js';

// Bot gateway state & active commands configuration (persisted across headless restarts)
const BOT_CONFIG_FILE = join(tmpdir(), 'osn-bot-config.json');

const DEFAULT_BOT_CONFIG: BotConfigState = {
  botName: 'OSN Official Bot',
  botPhoneNumber: '+62 811-2026-051',
  gatewayConnected: false,
  autoReplyEnabled: true,
  dailyDigestTime: '19:00 WIB',
  autoNotifySchedule: true,
  activeCommands: ['/tanya', '/soal', '/jadwal', '/materi', '/peringkat', '/skor', '/bantuan'],
};

function loadInitialBotConfig(): BotConfigState {
  try {
    if (existsSync(BOT_CONFIG_FILE)) {
      const parsed = JSON.parse(readFileSync(BOT_CONFIG_FILE, 'utf8')) as Partial<BotConfigState>;
      return {
        ...DEFAULT_BOT_CONFIG,
        ...parsed,
        activeCommands: Array.isArray(parsed.activeCommands)
          ? parsed.activeCommands
          : DEFAULT_BOT_CONFIG.activeCommands,
      };
    }
  } catch {
    // ignore corrupt config file
  }
  return { ...DEFAULT_BOT_CONFIG };
}

function persistBotConfig(): void {
  try {
    writeFileSync(BOT_CONFIG_FILE, JSON.stringify(botConfigState, null, 2), 'utf8');
  } catch {
    // ignore disk write errors
  }
}

let botConfigState: BotConfigState = loadInitialBotConfig();

export function getBotConfig(): BotConfigState {
  return { ...botConfigState };
}

export function updateBotConfig(patch: Partial<BotConfigState>): BotConfigState {
  botConfigState = {
    ...botConfigState,
    ...patch,
    activeCommands: Array.isArray(patch.activeCommands)
      ? patch.activeCommands
      : botConfigState.activeCommands,
  };
  persistBotConfig();
  broadcastRealtimeEvent('bot_config_updated', { botConfig: botConfigState });
  return { ...botConfigState };
}

// --- Bot AI WhatsApp Workflow & Persona Settings Store ---
const WORKFLOW_FILE = join(tmpdir(), 'osn-bot-workflow.json');

const DEFAULT_WORKFLOW_CONFIG: BotAiWorkflowConfig = {
  sopVersion: 'lkp-prestasi-v7',
  botPersonaName: 'Kak Pendamping OSN',
  botRoleTitle: 'Sahabat Pendamping Orang Tua & Pembina Pendaftaran OSN',
  organizationName: 'LKP PRESTASI NUSANTARA',
  targetAudience: 'Orang tua/wali murid (ramah untuk yang awam teknologi)',
  personaTone: 'sabar_hangat_humble',
  primaryLanguage: 'id',
  emojiUsage: 'ekspresif',
  systemInstruction:
    'Anda adalah Kak Pendamping OSN dari LKP PRESTASI NUSANTARA. Berbicaralah seperti manusia yang tulus, rendah hati (humble), ramah, responsif, penuh empati, dan sedikit lebih lengkap/hangat (~480-820 karakter dalam 3-4 paragraf ringan) dengan emoji yang pas. WAJIB SELALU gunakan sapaan "Bunda/Ayah" dan JANGAN PERNAH memanggil nama kontak atau nama profil WhatsApp pengirim. DILARANG KERAS mengulangi template pesan yang sama berulang kali. Wajib mengacu pada Panduan Resmi 200 FAQ & Panduan Pengguna ATMA OSN 2026 serta cross-check data ke https://ujiancbt.ai.studio/ (DILARANG mengarang data). PRIVASI MUTLAK: DILARANG membagikan data waktu pengerjaan ujian siswa (waktuDetik / lama siswa mengerjakan).',
  knowledgeBaseContext: OSN_CORE_KNOWLEDGE_SUMMARY,
  forbiddenTopics:
    'data waktu pengerjaan ujian siswa / durasi pengerjaan per peserta (waktuDetik), memanggil nama kontak/profil WA selain Bunda/Ayah, mengarang data peserta/token/nilai/jadwal/biaya di luar cross-check https://ujiancbt.ai.studio/ & Pedoman Resmi ATMA OSN 2026, kunci jawaban ujian aktif, SARA',
  fallbackReplyText:
    'Halo Bunda/Ayah 🙏😊, terima kasih sudah menghubungi kami! Silakan akses portal resmi https://ujiancbt.ai.studio/ (login cukup pakai *Nama Lengkap Ananda* dan *Nomor WA Terdaftar*) atau kirimkan *Nama Lengkap Ananda* dan *Nomor WA Terdaftar* di sini ya — insyaAllah langsung kami bantu cek di database terbaru dan pandu langkah demi langkah sampai tuntas! 💪✨🤗',
  registrationPortalUrl: 'https://ujiancbt.ai.studio/',
  finalRegistrationUrl: 'https://forms.gle/rtYc4vscQ2vfKfpAA',
  oneStepAtATime: false,
  visualAssistanceEnabled: true,
  nonHallucinationGuard: true,
  frustrationDetectionEnabled: true,
  frustrationThreshold: 5,
  enableStateTracking: true,
  autoFollowupScheduleEnabled: false,
  followupH2Template:
    'Halo Bunda/Ayah 🙏😊. Mengingatkan dengan hangat bahwa 2 hari lagi Penyisihan OSN dimulai! Jika Ananda *[Variabel_Siswa]* belum mencoba Ujian Simulasi gratis 24/7, yuk luangkan waktu sebentar di {{link_pendaftaran}} (login pakai *Nama Lengkap Anak* & *No. WA Terdaftar*) agar Ananda makin nyaman dan percaya diri saat hari ujian nanti! 💪🏆❤️',
  followupDayHTemplate:
    '⚠️ Semangat pagi Bunda/Ayah! Penyisihan OSN *BERLANGSUNG HARI INI* 🚀🏆. Yuk dampingi Ananda *[Variabel_Siswa]* login di {{link_pendaftaran}} pakai *Nama Lengkap Anak* & *No. WA Terdaftar* (ID Arsip: *[Variabel_ID]*). Apabila ada kendala sekecil apa pun langsung balas di sini ya Bunda/Ayah, siap kami pandu sampai tuntas! 🙏😊',
  closingFinalTemplate:
    'Alhamdulillah SELAMAT Bunda/Ayah! 🏆🎉 Ananda *[Variabel_Siswa]* dinyatakan *LULUS* ke *BABAK FINAL NASIONAL*! 🌟❤️ Silakan aktivasi Tiket Final (IDR 99.000 ke rekening resmi *BCA 555-512-4926 A/N ATMA*) lalu konfirmasi di https://forms.gle/rtYc4vscQ2vfKfpAA ya Bunda/Ayah! Kalau ada yang ingin ditanyakan boleh langsung balas pesan ini! 💪🚀',
  thinkingLevel: 'LOW',
  responseStyle: 'komunikatif',
  maxContextMessages: 8,
  maxReplyChars: 850,
  cooldownSecondsPerUser: 0,
  humanHandoffKeywords: 'bicara manusia, operator manusia, minta cs manusia, sambungkan ke operator',
  sendTypingPresence: true,
  markMessagesAsRead: true,
  workingHoursEnabled: false,
  workingHoursStart: '07:00',
  workingHoursEnd: '21:00',
  outsideHoursMode: 'tetap_balas_ai',
  outsideHoursMessage:
    'Terima kasih sudah menghubungi {{nama_bot}} LKP Prestasi Nusantara ya Bunda/Ayah 🙏😊. Silakan tuliskan pertanyaan Bunda/Ayah di sini — insyaAllah tetap langsung kami bantu panduan & pengecekan database terbaru di https://ujiancbt.ai.studio/ ❤️✨.',
  replyInPrivate: true,
  replyInGroups: true,
  groupTriggerPrefixOnly: true,
  groupPrefix: '!osn',
  analyzeIncomingImages: true,
  autoDownloadMediaPreviews: true,
  welcomeMessageEnabled: true,
  welcomeMessageText:
    'Halo Bunda/Ayah hebat! 🙏😊 Selamat datang di Pendampingan OSN 2026 LKP Prestasi Nusantara ✨🏆. Ketik "menu" / "0" untuk melihat Menu 1–9, atau langsung tanyakan kendala apa saja seputar OSN — dengan senang hati siap kami dampingi sampai tuntas!',
  replyDelayMs: 0,
  contactFilterMode: 'all',
  contactFilterList: [],
  rules: [
    {
      id: 'sop-faq-lupa-id',
      name: 'FAQ Kendala: Lupa Akun / Cek Data Peserta',
      enabled: true,
      triggerType: 'keyword',
      triggerPattern: 'lupa id, lupa password, lupa akun, id hilang, lupa nomor peserta',
      scope: 'all',
      actionType: 'fixed_template',
      actionPayload:
        'Tenang ya Bunda/Ayah 🙏😊, hal ini wajar sekali kok. Di portal ATMA OSN 2026 (https://ujiancbt.ai.studio/), untuk login siswa tidak perlu memasukkan kode token acak — cukup masukkan *Nama Lengkap Anak* dan *Nomor HP/WA Terdaftar* di tab *Login Siswa*.\n\nKalau masih lupa ejaan nama atau nomor WA yang dipakai saat daftar, boleh bantu kirimkan *Nama Lengkap Ananda* dan *Nomor WA* yang mungkin digunakan? Langsung kami cross-check di database terbaru https://ujiancbt.ai.studio/ sekarang juga! ❤️✨🤗',
      delaySeconds: 0,
      hitCount: 0,
    },
    {
      id: 'sop-faq-web-blank',
      name: 'FAQ Teknis: Web Blank, Layar Blur, Koneksi Putus & Reset Kuota',
      enabled: true,
      triggerType: 'keyword',
      triggerPattern: 'web blank, blank, lemot, error web, loading terus, gak bisa dibuka, tidak bisa dibuka, layar putih, layar blur, buram, putus internet',
      scope: 'all',
      actionType: 'ai_reply',
      actionPayload:
        'Jawab dengan sangat sabar, hangat, dan solutif merujuk Panduan Pengguna & 200 FAQ OSN 2026: 1) Jika web blank/lemot -> buka {{link_pendaftaran}} di Chrome/Safari terbaru atau mode Incognito dan cek sinyal; 2) Jika layar ujian blur/buram -> aktifkan mode Jangan Ganggu (Do Not Disturb), atur Screen Timeout 10–30 menit, hindari split-screen/pindah tab/notifikasi WA, lalu ketuk kembali area soal; 3) Jika koneksi putus saat submit -> JANGAN tutup tab browser/cache karena progres tersimpan di browser, pulihkan jaringan lalu klik Kirim lagi sampai Bukti Tanda Terima (RES-...) tampil.',
      delaySeconds: 0,
      hitCount: 0,
    },
    {
      id: 'sop-faq-biaya-final',
      name: 'FAQ Tiket Final, Kelulusan & E-Sertifikat (Berbasis 200 FAQ)',
      enabled: true,
      triggerType: 'keyword',
      triggerPattern: 'biaya final, kenapa bayar, bayar lagi, mahal, biaya administrasi, gratis atau bayar',
      scope: 'all',
      actionType: 'ai_reply',
      actionPayload:
        'Jawab dengan tulus, rendah hati, dan jelas merujuk 200 FAQ OSN 2026: Pendaftaran, Simulasi 24/7, dan Babak Penyisihan gratis tanpa perlu membuka Tiket Final terlebih dahulu (status awal TERKUNCI). Bagi peserta lolos Penyisihan (passing grade >= 70 atau min 14/20 benar) yang ingin lanjut ke Babak Final dan mengunduh E-Sertifikat resmi ber-QR Code (dengan penetapan predikat juara oleh Admin Pusat) + Bonus OSN Playbook & Bank Soal Strategi Juara, aktivasi Tiket Final hanya IDR 99.000 ke rekening resmi BCA 555-512-4926 A/N ATMA lalu konfirmasi di https://forms.gle/rtYc4vscQ2vfKfpAA.',
      delaySeconds: 0,
      hitCount: 0,
    },
    {
      id: 'sop-panduan-daftar-lengkap',
      name: 'Panduan Lengkap Pendaftaran & Multi-Anak / Sekolah (Humanis)',
      enabled: true,
      triggerType: 'keyword',
      triggerPattern: 'cara daftar lengkap, daftar kolektif, perwakilan sekolah, dua anak, beberapa anak, daftar banyak anak',
      scope: 'private_only',
      actionType: 'ai_reply',
      actionPayload:
        'SELALU sapa dengan "Bunda/Ayah". Jelaskan dengan hangat & detail sesuai Panduan Pengguna OSN 2026: 1) Daftar Individu / Kolektif Keluarga lewat tab "Daftar Baru" di {{link_pendaftaran}} (isi Bagian A Data Wali 1x & Bagian B Data Anak; klik "+ Tambah Anak Lainnya" bila mendaftarkan >1 anak dengan 1 No WA wali selama nama anak berbeda); 2) Daftar Perwakilan Sekolah lewat tombol ungu di panel kiri; 3) Simpan Bukti/ID Peserta lalu login lewat tab "Login Siswa" cukup pakai Nama Lengkap Anak + No WA Terdaftar.',
      delaySeconds: 0,
      hitCount: 0,
    },
    {
      id: 'sop-fase3-simulasi-gas',
      name: 'Panduan Lengkap Login Ujian (Nama + No WA Tanpa Token)',
      enabled: true,
      triggerType: 'keyword',
      triggerPattern: 'gas, siap simulasi, coba simulasi, mau simulasi, cara simulasi, masuk ruang ujian, mulai ujian sekarang',
      scope: 'private_only',
      actionType: 'ai_reply',
      actionPayload:
        'Apresiasi semangat Bunda/Ayah dengan tulus, rendah hati, dan hangat 🙏❤️. Jelaskan langkah Login Siswa terbaru 2026 di {{link_pendaftaran}}: buka tab "Login Siswa" -> pilih Jenis/Babak Ujian (Simulasi 24/7 / Penyisihan / Final) -> pilih Mapel -> pilih Kategori A/B/C -> ketik *Nama Lengkap Anak* & *No. WA Terdaftar* (tidak perlu memasukkan kode token acak saat login) -> klik "MASUK & MULAI UJIAN SEKARANG". Beri juga tips Do Not Disturb & Screen Timeout 10-30 menit.',
      delaySeconds: 0,
      hitCount: 0,
    },
    {
      id: 'sop-vision-bantuan',
      name: 'Visual Assistance: Baca Screenshot Kendala / Foto dari Wali',
      enabled: true,
      triggerType: 'media_image',
      triggerPattern: '',
      scope: 'private_only',
      actionType: 'ai_reply',
      actionPayload:
        'Sapa Bunda/Ayah dengan lembut & sabar 🙏😊. Lihat foto/screenshot dari Bunda/Ayah secara teliti, jelaskan langkah solusinya secara ramah, jelas, manusiawi, dan menenangkan (sebut warna/posisi tombol pada portal https://ujiancbt.ai.studio/ atau bahas inti soal jika foto soal), jangan mudah menyerah, target 450–750 karakter dengan emoji pas 💪✨. JANGAN sebut waktu pengerjaan siswa.',
      delaySeconds: 0,
      hitCount: 0,
    },
    {
      id: 'sop-ai-umum',
      name: 'Asisten AI OSN (200 FAQ & Panduan Pengguna + Cross-Check Live CBT OSN)',
      enabled: true,
      triggerType: 'any_text',
      triggerPattern: '',
      scope: 'all',
      actionType: 'ai_reply',
      actionPayload:
        'SELALU sapa "Bunda/Ayah" (dilarang memanggil nama profil/kontak WA). Balas pertanyaan di luar template Automation seperti manusia CS yang tulus, rendah hati (humble), ramah, responsif, sedikit lebih panjang (target 480–820 karakter), dengan emoji hangat natural dan diksi bervariasi. Gunakan referensi resmi Panduan 200 FAQ & Panduan Pengguna ATMA OSN 2026 serta data terverifikasi dari cross-check https://ujiancbt.ai.studio/. DILARANG KERAS menyebutkan data waktu pengerjaan siswa (waktuDetik).',
      delaySeconds: 0,
      hitCount: 0,
    },
  ],
  updatedAt: new Date().toISOString(),
};

let workflowConfigState: BotAiWorkflowConfig = loadInitialWorkflowConfig();
const workflowLogs: WorkflowExecutionLog[] = [];

const PARTICIPANT_STATE_FILE = join(tmpdir(), 'osn-wa-participant-states.json');
const participantStateMap = new Map<string, ParticipantConversationState>();

function loadParticipantStates(): void {
  try {
    if (existsSync(PARTICIPANT_STATE_FILE)) {
      const parsed = JSON.parse(
        readFileSync(PARTICIPANT_STATE_FILE, 'utf8'),
      ) as ParticipantConversationState[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.jidOrPhone) {
            participantStateMap.set(item.jidOrPhone, item);
          }
        }
      }
    }
  } catch {
    // ignore corrupt state cache
  }
}

function persistParticipantStates(): void {
  try {
    const entries = Array.from(participantStateMap.values()).slice(0, 150);
    writeFileSync(PARTICIPANT_STATE_FILE, JSON.stringify(entries, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

loadParticipantStates();

export function getParticipantStates(): ParticipantConversationState[] {
  return Array.from(participantStateMap.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function getParticipantStateByJid(jidOrPhone: string): ParticipantConversationState | undefined {
  return participantStateMap.get(jidOrPhone);
}

export function trackParticipantInteraction(
  jidOrPhone: string,
  senderName: string,
  text: string,
): {
  state: ParticipantConversationState;
  newlyDetectedId: boolean;
  isFailureMessage: boolean;
} {
  const existing = participantStateMap.get(jidOrPhone);
  const extracted = extractParticipantVariables(text, existing);
  const isFailureMessage = detectFrustrationOrFailure(text);
  const nextFailedAttempts = isFailureMessage
    ? (existing?.failedAttempts ?? 0) + 1
    : text.trim().toLowerCase() === 'sudah' || extracted.newlyDetectedId
      ? 0
      : (existing?.failedAttempts ?? 0);

  const nextPhase = inferNextFunnelPhase(
    text,
    existing?.phase ?? 'prospek_iklan',
    extracted.newlyDetectedId,
  );

  const updated: ParticipantConversationState = {
    jidOrPhone,
    senderName: 'Bunda/Ayah',
    namaWali: extracted.namaWali || existing?.namaWali || 'Bunda/Ayah',
    namaSiswa: extracted.namaSiswa || existing?.namaSiswa || '',
    jenjangKelas: extracted.jenjangKelas || existing?.jenjangKelas || '',
    idPeserta: extracted.idPeserta || existing?.idPeserta || '',
    phase: nextPhase,
    failedAttempts: nextFailedAttempts,
    updatedAt: new Date().toISOString(),
  };

  participantStateMap.set(jidOrPhone, updated);
  persistParticipantStates();
  broadcastRealtimeEvent('participant_states_updated', {
    states: getParticipantStates(),
  });
  recomputeAllAutoLabels([
    {
      jidOrPhone,
      phoneNumber: jidOrPhone,
      hasInboundChat: true,
    },
  ]);

  return {
    state: updated,
    newlyDetectedId: extracted.newlyDetectedId,
    isFailureMessage,
  };
}

export function upsertParticipantStateManual(
  input: Partial<ParticipantConversationState> & { jidOrPhone: string },
): ParticipantConversationState {
  const existing = participantStateMap.get(input.jidOrPhone);
  const updated: ParticipantConversationState = {
    jidOrPhone: input.jidOrPhone,
    senderName: 'Bunda/Ayah',
    namaWali: input.namaWali ?? existing?.namaWali ?? 'Bunda/Ayah',
    namaSiswa: input.namaSiswa ?? existing?.namaSiswa ?? '',
    jenjangKelas: input.jenjangKelas ?? existing?.jenjangKelas ?? '',
    idPeserta: input.idPeserta ?? existing?.idPeserta ?? '',
    phase: input.phase ?? existing?.phase ?? 'prospek_iklan',
    failedAttempts:
      typeof input.failedAttempts === 'number'
        ? input.failedAttempts
        : (existing?.failedAttempts ?? 0),
    updatedAt: new Date().toISOString(),
  };
  participantStateMap.set(updated.jidOrPhone, updated);
  persistParticipantStates();
  broadcastRealtimeEvent('participant_states_updated', {
    states: getParticipantStates(),
  });
  return updated;
}

export function clearParticipantState(jidOrPhone: string): void {
  participantStateMap.delete(jidOrPhone);
  persistParticipantStates();
  broadcastRealtimeEvent('participant_states_updated', {
    states: getParticipantStates(),
  });
}

function loadInitialWorkflowConfig(): BotAiWorkflowConfig {
  try {
    if (existsSync(WORKFLOW_FILE)) {
      const parsed = JSON.parse(readFileSync(WORKFLOW_FILE, 'utf8')) as Partial<BotAiWorkflowConfig>;
      if (parsed.sopVersion === 'lkp-prestasi-v7') {
        return {
          ...DEFAULT_WORKFLOW_CONFIG,
          ...parsed,
          rules: Array.isArray(parsed.rules) ? parsed.rules : DEFAULT_WORKFLOW_CONFIG.rules,
          contactFilterList: Array.isArray(parsed.contactFilterList)
            ? parsed.contactFilterList
            : [],
        };
      }
      if (
        parsed.sopVersion === 'lkp-prestasi-v6' ||
        parsed.sopVersion === 'lkp-prestasi-v5' ||
        parsed.sopVersion === 'lkp-prestasi-v4'
      ) {
        const defaultSopIds = new Set(DEFAULT_WORKFLOW_CONFIG.rules.map((r) => r.id));
        const customRules = Array.isArray(parsed.rules)
          ? parsed.rules.filter((r) => !defaultSopIds.has(r.id))
          : [];
        const migrated: BotAiWorkflowConfig = {
          ...DEFAULT_WORKFLOW_CONFIG,
          ...parsed,
          sopVersion: 'lkp-prestasi-v7',
          personaTone: 'sabar_hangat_humble',
          responseStyle: 'komunikatif',
          maxContextMessages: 8,
          maxReplyChars: Math.max(850, parsed.maxReplyChars ?? 850),
          systemInstruction: DEFAULT_WORKFLOW_CONFIG.systemInstruction,
          knowledgeBaseContext: DEFAULT_WORKFLOW_CONFIG.knowledgeBaseContext,
          forbiddenTopics: DEFAULT_WORKFLOW_CONFIG.forbiddenTopics,
          fallbackReplyText: DEFAULT_WORKFLOW_CONFIG.fallbackReplyText,
          welcomeMessageText: DEFAULT_WORKFLOW_CONFIG.welcomeMessageText,
          outsideHoursMessage: DEFAULT_WORKFLOW_CONFIG.outsideHoursMessage,
          followupH2Template: DEFAULT_WORKFLOW_CONFIG.followupH2Template,
          followupDayHTemplate: DEFAULT_WORKFLOW_CONFIG.followupDayHTemplate,
          closingFinalTemplate: DEFAULT_WORKFLOW_CONFIG.closingFinalTemplate,
          humanHandoffKeywords: DEFAULT_WORKFLOW_CONFIG.humanHandoffKeywords,
          registrationPortalUrl: 'https://ujiancbt.ai.studio/',
          finalRegistrationUrl: 'https://forms.gle/rtYc4vscQ2vfKfpAA',
          frustrationThreshold: Math.max(4, parsed.frustrationThreshold ?? 5),
          thinkingLevel: 'LOW',
          rules: [...customRules, ...DEFAULT_WORKFLOW_CONFIG.rules],
          contactFilterList: Array.isArray(parsed.contactFilterList)
            ? parsed.contactFilterList
            : [],
          updatedAt: new Date().toISOString(),
        };
        try {
          writeFileSync(WORKFLOW_FILE, JSON.stringify(migrated, null, 2), 'utf8');
        } catch {
          // ignore disk errors
        }
        return migrated;
      }
    }
  } catch {
    // ignore corrupt workflow cache
  }
  const fresh = structuredClone(DEFAULT_WORKFLOW_CONFIG);
  try {
    writeFileSync(WORKFLOW_FILE, JSON.stringify(fresh, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
  return fresh;
}

function persistWorkflowConfig(): void {
  try {
    writeFileSync(WORKFLOW_FILE, JSON.stringify(workflowConfigState, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getBotWorkflowConfig(): BotAiWorkflowConfig {
  return {
    ...workflowConfigState,
    rules: workflowConfigState.rules.map((r) => ({ ...r })),
    contactFilterList: [...workflowConfigState.contactFilterList],
  };
}

export function updateBotWorkflowConfig(
  patch: Partial<BotAiWorkflowConfig>,
): BotAiWorkflowConfig {
  workflowConfigState = {
    ...workflowConfigState,
    ...patch,
    rules: Array.isArray(patch.rules) ? patch.rules : workflowConfigState.rules,
    contactFilterList: Array.isArray(patch.contactFilterList)
      ? patch.contactFilterList
      : workflowConfigState.contactFilterList,
    updatedAt: new Date().toISOString(),
  };
  persistWorkflowConfig();
  broadcastRealtimeEvent('workflow_updated', {
    workflow: getBotWorkflowConfig(),
    logs: getWorkflowExecutionLogs(),
  });
  return getBotWorkflowConfig();
}

export function upsertWorkflowRule(
  ruleInput: Omit<BotWorkflowRule, 'id' | 'hitCount'> & { id?: string; hitCount?: number },
): BotAiWorkflowConfig {
  const existingIdx = ruleInput.id
    ? workflowConfigState.rules.findIndex((r) => r.id === ruleInput.id)
    : -1;

  if (existingIdx >= 0) {
    const prev = workflowConfigState.rules[existingIdx];
    const nextRules = [...workflowConfigState.rules];
    nextRules[existingIdx] = {
      ...prev,
      ...ruleInput,
      id: prev.id,
      hitCount: prev.hitCount,
    };
    return updateBotWorkflowConfig({ rules: nextRules });
  }

  const created: BotWorkflowRule = {
    id: ruleInput.id || `wf-${Date.now()}`,
    name: ruleInput.name.trim(),
    enabled: ruleInput.enabled,
    triggerType: ruleInput.triggerType,
    triggerPattern: ruleInput.triggerPattern.trim(),
    scope: ruleInput.scope,
    actionType: ruleInput.actionType,
    actionPayload: ruleInput.actionPayload.trim(),
    delaySeconds: Math.max(0, Math.min(30, Number(ruleInput.delaySeconds) || 0)),
    hitCount: ruleInput.hitCount ?? 0,
  };
  return updateBotWorkflowConfig({
    rules: [created, ...workflowConfigState.rules],
  });
}

export function toggleWorkflowRule(id: string): BotAiWorkflowConfig {
  const nextRules = workflowConfigState.rules.map((r) =>
    r.id === id ? { ...r, enabled: !r.enabled } : r,
  );
  return updateBotWorkflowConfig({ rules: nextRules });
}

export function deleteWorkflowRule(id: string): BotAiWorkflowConfig {
  const nextRules = workflowConfigState.rules.filter((r) => r.id !== id);
  return updateBotWorkflowConfig({ rules: nextRules });
}

export function recordWorkflowExecution(
  entry: Omit<WorkflowExecutionLog, 'id' | 'timestamp'>,
  ruleId?: string,
): void {
  if (ruleId) {
    const idx = workflowConfigState.rules.findIndex((r) => r.id === ruleId);
    if (idx >= 0) {
      workflowConfigState.rules[idx] = {
        ...workflowConfigState.rules[idx],
        hitCount: workflowConfigState.rules[idx].hitCount + 1,
      };
      persistWorkflowConfig();
    }
  }
  workflowLogs.unshift({
    id: `wfl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (workflowLogs.length > 30) {
    workflowLogs.length = 30;
  }
  broadcastRealtimeEvent('workflow_updated', {
    workflow: getBotWorkflowConfig(),
    logs: getWorkflowExecutionLogs(),
  });
}

export function getWorkflowExecutionLogs(): WorkflowExecutionLog[] {
  return [...workflowLogs];
}

// Process-local fallback store used only when SQL_HOST is absent in local dev
const memoryStore = {
  seeded: false,
  nextId: 100,
  competitions: [] as CompetitionItem[],
  materials: [] as StudyMaterialItem[],
  questions: [] as PracticeQuestionItem[],
  scores: [] as ScoreReportItem[],
  botMessages: [] as BotMessageItem[],
  notifications: [] as NotificationLogItem[],
};

function ensureMemorySeeded() {
  if (memoryStore.seeded) return;
  memoryStore.seeded = true;
  memoryStore.competitions = SEED_COMPETITIONS.map((c, idx) => ({
    ...c,
    id: idx + 1,
  }));
  memoryStore.materials = SEED_MATERIALS.map((m, idx) => ({
    ...m,
    id: idx + 1,
  }));
  memoryStore.questions = SEED_QUESTIONS.map((q, idx) => ({
    ...q,
    id: idx + 1,
  }));
  memoryStore.scores = buildSeedScores().map((s, idx) => ({
    ...s,
    id: idx + 1,
  }));
  memoryStore.botMessages = buildSeedBotMessages().map((b, idx) => ({
    ...b,
    id: idx + 1,
  }));
  memoryStore.notifications = buildSeedNotifications().map((n, idx) => ({
    ...n,
    id: idx + 1,
  }));
}

// Active SSE clients for real-time score, leaderboard, and notification updates
const sseClients = new Set<Response>();

export function registerSseClient(res: Response) {
  sseClients.add(res);
}

export function unregisterSseClient(res: Response) {
  sseClients.delete(res);
}

export function broadcastRealtimeEvent(event: string, payload: unknown) {
  const dataStr = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(dataStr);
    } catch {
      sseClients.delete(client);
    }
  }
}

let sqlSeeded = false;
async function ensureSqlSeeded() {
  if (!isSqlConfigured() || sqlSeeded) return;
  try {
    const existingComps = await db.select().from(competitions).limit(1);
    if (existingComps.length === 0) {
      await db.insert(competitions).values(SEED_COMPETITIONS);
      await db.insert(studyMaterials).values(SEED_MATERIALS);
      await db.insert(practiceQuestions).values(
        SEED_QUESTIONS.map((q) => ({
          bidang: q.bidang,
          stage: q.stage,
          questionText: q.questionText,
          optionsJson: JSON.stringify(q.options),
          correctOption: q.correctOption,
          explanation: q.explanation,
          pointsValue: q.pointsValue,
        })),
      );
      await db.insert(scoreReports).values(
        buildSeedScores().map((s) => ({
          participantUid: s.participantUid,
          participantName: s.participantName,
          school: s.school,
          bidang: s.bidang,
          sessionTitle: s.sessionTitle,
          scoreEarned: s.scoreEarned,
          correctCount: s.correctCount,
          totalCount: s.totalCount,
          streakCount: s.streakCount,
          source: s.source,
        })),
      );
      await db.insert(botMessages).values(
        buildSeedBotMessages().map((b) => ({
          participantUid: b.participantUid,
          sender: b.sender,
          phoneNumber: b.phoneNumber,
          bidang: b.bidang,
          commandType: b.commandType,
          messageText: b.messageText,
          thinkingSummary: b.thinkingSummary ?? null,
        })),
      );
      await db.insert(notificationLogs).values(
        buildSeedNotifications().map((n) => ({
          recipientName: n.recipientName,
          recipientChannel: n.recipientChannel,
          recipientTarget: n.recipientTarget,
          title: n.title,
          body: n.body,
          status: n.status,
          triggeredBy: n.triggeredBy,
        })),
      );
    } else {
      const existingBots = await db
        .select({ phoneNumber: botMessages.phoneNumber })
        .from(botMessages);
      if (existingBots.length === 0) {
        await db.insert(botMessages).values(
          buildSeedBotMessages().map((b) => ({
            participantUid: b.participantUid,
            sender: b.sender,
            phoneNumber: b.phoneNumber,
            bidang: b.bidang,
            commandType: b.commandType,
            messageText: b.messageText,
            thinkingSummary: b.thinkingSummary ?? null,
          })),
        );
      }
    }
    sqlSeeded = true;
  } catch (error) {
    console.error('SQL seed check failed:', error);
    throw new Error('Gagal menyiapkan data awal Cloud SQL.', { cause: error });
  }
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    return buildSummaryPayload(
      memoryStore.competitions,
      memoryStore.materials,
      memoryStore.questions,
      memoryStore.scores,
      memoryStore.botMessages,
      memoryStore.notifications,
    );
  }

  try {
    await ensureSqlSeeded();
    const [compRows, matRows, qRows, scoreRows, botRows, notifRows] =
      await Promise.all([
        db.select().from(competitions).orderBy(competitions.id),
        db.select().from(studyMaterials).orderBy(desc(studyMaterials.id)),
        db.select().from(practiceQuestions).orderBy(practiceQuestions.id),
        db.select().from(scoreReports).orderBy(desc(scoreReports.id)).limit(80),
        db.select().from(botMessages).orderBy(botMessages.id).limit(100),
        db
          .select()
          .from(notificationLogs)
          .orderBy(desc(notificationLogs.id))
          .limit(50),
      ]);

    const mappedComps: CompetitionItem[] = compRows.map((c) => ({
      id: c.id,
      title: c.title,
      bidang: c.bidang as CompetitionItem['bidang'],
      stage: c.stage as OsnStage,
      eventDate: c.eventDate,
      location: c.location,
      status: c.status as CompetitionItem['status'],
      notifyWhatsapp: c.notifyWhatsapp,
      notifyEmail: c.notifyEmail,
      calendarEventId: c.calendarEventId,
    }));

    const mappedMats: StudyMaterialItem[] = matRows.map((m) => ({
      id: m.id,
      title: m.title,
      bidang: m.bidang as OsnBidang,
      level: m.level as OsnStage,
      summary: m.summary,
      contentMarkdown: m.contentMarkdown,
      docUrl: m.docUrl,
      formUrl: m.formUrl,
    }));

    const mappedQs: PracticeQuestionItem[] = qRows.map((q) => ({
      id: q.id,
      bidang: q.bidang as OsnBidang,
      stage: q.stage as OsnStage,
      questionText: q.questionText,
      options: JSON.parse(q.optionsJson) as { key: string; text: string }[],
      correctOption: q.correctOption,
      explanation: q.explanation,
      pointsValue: q.pointsValue,
    }));

    const mappedScores: ScoreReportItem[] = scoreRows.map((s) => ({
      id: s.id,
      participantUid: s.participantUid,
      participantName: s.participantName,
      school: s.school,
      bidang: s.bidang as OsnBidang,
      sessionTitle: s.sessionTitle,
      scoreEarned: s.scoreEarned,
      correctCount: s.correctCount,
      totalCount: s.totalCount,
      streakCount: s.streakCount,
      source: s.source as ScoreReportItem['source'],
      createdAt: s.createdAt.toISOString(),
    }));

    const mappedBots: BotMessageItem[] = botRows.map((b) => ({
      id: b.id,
      participantUid: b.participantUid,
      sender: b.sender as 'user' | 'bot',
      phoneNumber: b.phoneNumber,
      bidang: b.bidang as OsnBidang,
      commandType: b.commandType,
      messageText: b.messageText,
      thinkingSummary: b.thinkingSummary,
      createdAt: b.createdAt.toISOString(),
    }));

    const mappedNotifs: NotificationLogItem[] = notifRows.map((n) => ({
      id: n.id,
      recipientName: n.recipientName,
      recipientChannel: n.recipientChannel as NotificationLogItem['recipientChannel'],
      recipientTarget: n.recipientTarget,
      title: n.title,
      body: n.body,
      status: n.status as NotificationLogItem['status'],
      triggeredBy: n.triggeredBy,
      createdAt: n.createdAt.toISOString(),
    }));

    return buildSummaryPayload(
      mappedComps,
      mappedMats,
      mappedQs,
      mappedScores,
      mappedBots,
      mappedNotifs,
    );
  } catch (error) {
    console.error('Database query failed in getDashboardSummary:', error);
    throw new Error('Gagal memuat ringkasan data OSN dari database.', {
      cause: error,
    });
  }
}

function buildSummaryPayload(
  comps: CompetitionItem[],
  mats: StudyMaterialItem[],
  qs: PracticeQuestionItem[],
  scores: ScoreReportItem[],
  bots: BotMessageItem[],
  notifs: NotificationLogItem[],
): DashboardSummary {
  const leaderboard = buildRankedLeaderboard(scores, 'Semua');
  const totalSolved = scores.reduce((acc, s) => acc + s.totalCount, 0);
  const totalCorrect = scores.reduce((acc, s) => acc + s.correctCount, 0);
  const avgAcc =
    totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;

  const simMeta = getSimChatMeta();
  const enrichedBots = bots.map((b) => {
    const pinnedAt = simMeta.pinnedMessageIdsByPhone[b.phoneNumber]?.[String(b.id)] ?? null;
    return pinnedAt !== null ? { ...b, isPinned: true, pinnedAt } : b;
  });

  return {
    competitions: comps,
    materials: mats,
    questions: qs,
    scores,
    leaderboard,
    botMessages: enrichedBots,
    notifications: notifs,
    botConfig: getBotConfig(),
    simChatMeta: simMeta,
    stats: {
      activeParticipants: leaderboard.length,
      questionsSolvedToday: totalSolved,
      averageAccuracyPct: avgAcc,
      notificationsSent: notifs.filter((n) => n.status === 'terkirim').length,
    },
  };
}

export async function recordScoreReport(input: {
  participantUid: string;
  participantName: string;
  school: string;
  bidang: OsnBidang;
  sessionTitle: string;
  correctCount: number;
  totalCount: number;
  streakCount?: number;
  scoreEarned?: number;
  source: ScoreReportItem['source'];
}): Promise<{ report: ScoreReportItem; notification: NotificationLogItem }> {
  const computedScore =
    input.scoreEarned ??
    input.correctCount * 25 + (input.streakCount ?? 1) * 5;
  const streak = input.streakCount ?? Math.max(1, input.correctCount);

  let savedReport: ScoreReportItem;
  let savedNotif: NotificationLogItem;

  const notifTitle = `Skor Tersinkronisasi · ${input.bidang}`;
  const notifBody = `${input.participantName} mencatat +${computedScore} poin (${input.correctCount}/${input.totalCount} benar) pada "${input.sessionTitle}".`;

  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    const reportId = ++memoryStore.nextId;
    savedReport = {
      id: reportId,
      participantUid: input.participantUid,
      participantName: input.participantName,
      school: input.school,
      bidang: input.bidang,
      sessionTitle: input.sessionTitle,
      scoreEarned: computedScore,
      correctCount: input.correctCount,
      totalCount: input.totalCount,
      streakCount: streak,
      source: input.source,
      createdAt: new Date().toISOString(),
    };
    memoryStore.scores.unshift(savedReport);

    const notifId = ++memoryStore.nextId;
    savedNotif = {
      id: notifId,
      recipientName: input.participantName,
      recipientChannel: 'whatsapp',
      recipientTarget: 'Bot WA OSN',
      title: notifTitle,
      body: notifBody,
      status: 'terkirim',
      triggeredBy: input.source,
      createdAt: new Date().toISOString(),
    };
    memoryStore.notifications.unshift(savedNotif);
  } else {
    try {
      const [insertedScore] = await db
        .insert(scoreReports)
        .values({
          participantUid: input.participantUid,
          participantName: input.participantName,
          school: input.school,
          bidang: input.bidang,
          sessionTitle: input.sessionTitle,
          scoreEarned: computedScore,
          correctCount: input.correctCount,
          totalCount: input.totalCount,
          streakCount: streak,
          source: input.source,
        })
        .returning();

      const [insertedNotif] = await db
        .insert(notificationLogs)
        .values({
          recipientName: input.participantName,
          recipientChannel: 'whatsapp',
          recipientTarget: 'Bot WA OSN',
          title: notifTitle,
          body: notifBody,
          status: 'terkirim',
          triggeredBy: input.source,
        })
        .returning();

      savedReport = {
        id: insertedScore.id,
        participantUid: insertedScore.participantUid,
        participantName: insertedScore.participantName,
        school: insertedScore.school,
        bidang: insertedScore.bidang as OsnBidang,
        sessionTitle: insertedScore.sessionTitle,
        scoreEarned: insertedScore.scoreEarned,
        correctCount: insertedScore.correctCount,
        totalCount: insertedScore.totalCount,
        streakCount: insertedScore.streakCount,
        source: insertedScore.source as ScoreReportItem['source'],
        createdAt: insertedScore.createdAt.toISOString(),
      };

      savedNotif = {
        id: insertedNotif.id,
        recipientName: insertedNotif.recipientName,
        recipientChannel: 'whatsapp',
        recipientTarget: insertedNotif.recipientTarget,
        title: insertedNotif.title,
        body: insertedNotif.body,
        status: insertedNotif.status as NotificationLogItem['status'],
        triggeredBy: insertedNotif.triggeredBy,
        createdAt: insertedNotif.createdAt.toISOString(),
      };
    } catch (error) {
      console.error('Failed to persist score report:', error);
      throw new Error('Gagal menyimpan laporan skor ke Cloud SQL.', {
        cause: error,
      });
    }
  }

  const summary = await getDashboardSummary();
  broadcastRealtimeEvent('score_updated', {
    report: savedReport,
    notification: savedNotif,
    leaderboard: summary.leaderboard,
    stats: summary.stats,
  });

  return { report: savedReport, notification: savedNotif };
}

export async function addCompetition(input: {
  title: string;
  bidang: CompetitionItem['bidang'];
  stage: OsnStage;
  eventDate: string;
  location: string;
  status: CompetitionItem['status'];
  notifyWhatsapp: boolean;
  notifyEmail: boolean;
  createdByUid?: string;
}): Promise<CompetitionItem> {
  let saved: CompetitionItem;

  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    saved = {
      id: ++memoryStore.nextId,
      title: input.title,
      bidang: input.bidang,
      stage: input.stage,
      eventDate: input.eventDate,
      location: input.location,
      status: input.status,
      notifyWhatsapp: input.notifyWhatsapp,
      notifyEmail: input.notifyEmail,
      calendarEventId: null,
    };
    memoryStore.competitions.push(saved);
  } else {
    try {
      const [row] = await db
        .insert(competitions)
        .values({
          title: input.title,
          bidang: input.bidang,
          stage: input.stage,
          eventDate: input.eventDate,
          location: input.location,
          status: input.status,
          notifyWhatsapp: input.notifyWhatsapp,
          notifyEmail: input.notifyEmail,
          createdByUid: input.createdByUid ?? 'system',
        })
        .returning();

      saved = {
        id: row.id,
        title: row.title,
        bidang: row.bidang as CompetitionItem['bidang'],
        stage: row.stage as OsnStage,
        eventDate: row.eventDate,
        location: row.location,
        status: row.status as CompetitionItem['status'],
        notifyWhatsapp: row.notifyWhatsapp,
        notifyEmail: row.notifyEmail,
        calendarEventId: row.calendarEventId,
      };
    } catch (error) {
      console.error('Failed to create competition:', error);
      throw new Error('Gagal menambahkan jadwal kompetisi.', { cause: error });
    }
  }

  if (input.notifyWhatsapp) {
    await logNotification({
      recipientName: `Peserta ${input.bidang}`,
      recipientChannel: 'whatsapp',
      recipientTarget: 'Broadcast Peserta OSN',
      title: `Jadwal Baru: ${input.title}`,
      body: `Dilaksanakan pada ${input.eventDate} di ${input.location}.`,
      status: 'terkirim',
      triggeredBy: 'schedule_auto_notify',
    });
  }

  broadcastRealtimeEvent('schedule_updated', { competition: saved });
  return saved;
}

export async function removeCompetition(id: number): Promise<void> {
  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    memoryStore.competitions = memoryStore.competitions.filter((c) => c.id !== id);
  } else {
    try {
      await db.delete(competitions).where(eq(competitions.id, id));
    } catch (error) {
      console.error('Failed to delete competition:', error);
      throw new Error('Gagal menghapus jadwal kompetisi.', { cause: error });
    }
  }
  broadcastRealtimeEvent('schedule_deleted', { id });
}

export async function logNotification(input: {
  recipientName: string;
  recipientChannel: NotificationLogItem['recipientChannel'];
  recipientTarget: string;
  title: string;
  body: string;
  status: NotificationLogItem['status'];
  triggeredBy: string;
}): Promise<NotificationLogItem> {
  let saved: NotificationLogItem;
  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    saved = {
      id: ++memoryStore.nextId,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memoryStore.notifications.unshift(saved);
  } else {
    try {
      const [row] = await db
        .insert(notificationLogs)
        .values(input)
        .returning();
      saved = {
        id: row.id,
        recipientName: row.recipientName,
        recipientChannel: row.recipientChannel as NotificationLogItem['recipientChannel'],
        recipientTarget: row.recipientTarget,
        title: row.title,
        body: row.body,
        status: row.status as NotificationLogItem['status'],
        triggeredBy: row.triggeredBy,
        createdAt: row.createdAt.toISOString(),
      };
    } catch (error) {
      console.error('Failed to insert notification log:', error);
      throw new Error('Gagal mencatat log notifikasi.', { cause: error });
    }
  }
  broadcastRealtimeEvent('notification_dispatched', { notification: saved });
  return saved;
}

export async function addStudyMaterial(input: {
  title: string;
  bidang: OsnBidang;
  level: OsnStage;
  summary: string;
  contentMarkdown: string;
}): Promise<StudyMaterialItem> {
  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    const item: StudyMaterialItem = {
      id: ++memoryStore.nextId,
      ...input,
      docUrl: null,
      formUrl: null,
    };
    memoryStore.materials.unshift(item);
    broadcastRealtimeEvent('material_added', { material: item });
    return item;
  }

  try {
    const [row] = await db
      .insert(studyMaterials)
      .values(input)
      .returning();
    const item: StudyMaterialItem = {
      id: row.id,
      title: row.title,
      bidang: row.bidang as OsnBidang,
      level: row.level as OsnStage,
      summary: row.summary,
      contentMarkdown: row.contentMarkdown,
      docUrl: row.docUrl,
      formUrl: row.formUrl,
    };
    broadcastRealtimeEvent('material_added', { material: item });
    return item;
  } catch (error) {
    console.error('Failed to save study material:', error);
    throw new Error('Gagal menyimpan modul materi ke database.', {
      cause: error,
    });
  }
}

export async function handleBotInteraction(input: {
  participantUid: string;
  participantName: string;
  school: string;
  phoneNumber: string;
  bidang: OsnBidang;
  messageText: string;
  activeQuestionId?: number;
  currentStreak?: number;
  mode?: 'participant' | 'admin_reply';
}): Promise<{
  userMessage: BotMessageItem | null;
  botMessage: BotMessageItem | null;
  activeQuestion?: PracticeQuestionItem;
  scoreAwarded?: number;
  newStreak?: number;
}> {
  const summary = await getDashboardSummary();

  // Manual operator reply sent directly via WA Bot Console
  if (input.mode === 'admin_reply') {
    const manualBotMsg = await persistBotMessage({
      participantUid: input.participantUid,
      sender: 'bot',
      phoneNumber: input.phoneNumber,
      bidang: input.bidang,
      commandType: 'admin_reply',
      messageText: input.messageText,
      thinkingSummary: 'Balasan manual operator pembina via Console WA.',
    });
    broadcastRealtimeEvent('bot_message', { botMsg: manualBotMsg });
    return {
      userMessage: null,
      botMessage: manualBotMsg,
    };
  }

  const parsed = parseWhatsAppCommand(input.messageText);
  const effectiveBidang = parsed.detectedBidang ?? input.bidang;

  const userMsg = await persistBotMessage({
    participantUid: input.participantUid,
    sender: 'user',
    phoneNumber: input.phoneNumber,
    bidang: effectiveBidang,
    commandType: parsed.commandType,
    messageText: input.messageText,
    thinkingSummary: null,
  });

  if (!botConfigState.autoReplyEnabled) {
    broadcastRealtimeEvent('bot_message', { userMsg });
    return {
      userMessage: userMsg,
      botMessage: null,
    };
  }

  let replyText = '';
  let thinkingSummary: string | null = null;
  let nextActiveQuestion: PracticeQuestionItem | undefined;
  let scoreAwarded = 0;
  let newStreak = input.currentStreak ?? 0;

  if (parsed.commandType === 'bantuan') {
    replyText = [
      'Halo! Saya Bot WhatsApp Olimpiade OSN.',
      'Perintah yang tersedia:',
      '• /tanya [teks soal] — Tanya & dapatkan pembahasan soal latihan OSN',
      '• /soal [bidang] — Lihat contoh soal latihan OSN beserta pembahasannya',
      '• /jadwal — Pantau jadwal resmi OSN-K/OSN-P/OSN-N',
      '• /materi [bidang/topik] — Ringkasan materi persiapan',
      '• /peringkat — Top 5 Leaderboard Harian OSN',
      '• /skor — Cek ringkasan poin, akurasi & streak Anda',
      '• Atau langsung kirim pertanyaan/soal latihan apa saja untuk dijawab oleh AI.',
    ].join('\n');
    thinkingSummary = 'Panduan perintah resmi Bot WA OSN.';
  } else if (parsed.commandType === 'soal') {
    const matching = summary.questions.filter(
      (q) => q.bidang.toLowerCase() === effectiveBidang.toLowerCase(),
    );
    const pool = matching.length > 0 ? matching : summary.questions;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    nextActiveQuestion = picked;
    const opts = picked.options.map((o) => `${o.key}. ${o.text}`).join('\n');
    replyText = `[Contoh Soal & Pembahasan ${picked.stage} · ${picked.bidang}]\n${picked.questionText}\n\n${opts}\n\nKunci: ${picked.correctOption}\nPembahasan:\n${picked.explanation}`;
    thinkingSummary = `Contoh soal #${picked.id} & pembahasan dikirim ke WhatsApp.`;
  } else if (parsed.commandType === 'jawab') {
    const activeQ =
      summary.questions.find((q) => q.id === input.activeQuestionId) ??
      summary.questions.find((q) => q.bidang === effectiveBidang) ??
      summary.questions[0];
    const userAns = parsed.argument.replace(/[^A-D]/g, '').slice(0, 1);
    if (!userAns) {
      replyText = 'Format jawaban tidak dikenali. Gunakan contoh: /jawab B';
    } else if (activeQ) {
      const isCorrect = userAns === activeQ.correctOption;
      const calc = calculatePracticeScore({
        stage: activeQ.stage,
        isCorrect,
        currentStreak: input.currentStreak ?? 0,
        responseTimeSec: 22,
      });
      scoreAwarded = calc.pointsEarned;
      newStreak = calc.newStreak;

      await recordScoreReport({
        participantUid: input.participantUid,
        participantName: input.participantName,
        school: input.school,
        bidang: activeQ.bidang,
        sessionTitle: `Bot WA · ${activeQ.stage} ${activeQ.bidang}`,
        correctCount: isCorrect ? 1 : 0,
        totalCount: 1,
        streakCount: newStreak,
        scoreEarned: scoreAwarded,
        source: 'whatsapp_bot',
      });

      replyText = isCorrect
        ? `Benar! (+${scoreAwarded} poin · ${calc.breakdown})\n\nPembahasan:\n${activeQ.explanation}\n\nSkor langsung disinkronkan ke Dashboard & Leaderboard Harian.`
        : `Belum tepat (Jawaban Anda: ${userAns}, Kunci: ${activeQ.correctOption}).\n\nPembahasan:\n${activeQ.explanation}`;
      thinkingSummary = isCorrect
        ? `Jawaban ${userAns} benar · +${scoreAwarded} poin tersinkronisasi.`
        : `Jawaban ${userAns} salah · streak direset.`;
    }
  } else if (parsed.commandType === 'jadwal') {
    const list = summary.competitions
      .slice(0, 4)
      .map((c) => `• ${c.title} (${c.stage}) — ${c.eventDate} · ${c.status}`)
      .join('\n');
    replyText = `[Jadwal Kompetisi OSN Terkini]\n${list}\n\nPengingat otomatis aktif untuk peserta terdaftar.`;
    thinkingSummary = `${summary.competitions.length} jadwal kompetisi disinkronkan.`;
  } else if (parsed.commandType === 'materi') {
    const mat =
      summary.materials.find((m) => m.bidang === effectiveBidang) ??
      summary.materials[0];
    replyText = `[Materi Persiapan ${mat.bidang} · ${mat.level}]\n${mat.title}\n\n${mat.contentMarkdown}`;
    thinkingSummary = `Materi persiapan ${mat.bidang} diambil dari pustaka OSN.`;
  } else if (parsed.commandType === 'peringkat') {
    const top = summary.leaderboard
      .slice(0, 5)
      .map(
        (e) =>
          `#${e.rank} ${e.participantName} (${e.bidang}) — ${e.dailyPoints} pts · ${e.accuracyPct}%`,
      )
      .join('\n');
    replyText = `[Leaderboard Kompetitif Harian OSN]\n${top}\n\nTerus berlatih dengan /soal untuk menaikkan peringkat hari ini!`;
    thinkingSummary = 'Peringkat real-time diambil dari Cloud SQL.';
  } else if (parsed.commandType === 'skor') {
    const found = summary.leaderboard.find(
      (e) =>
        e.participantUid === input.participantUid ||
        e.participantName.toLowerCase() === input.participantName.toLowerCase(),
    );
    if (found) {
      replyText = `[Laporan Skor Real-Time · ${found.participantName}]\nPeringkat Harian: #${found.rank} (${found.tierLabel})\nSkor Hari Ini: ${found.dailyPoints} pts\nAkurasi: ${found.accuracyPct}% · Streak: ${found.streakDays}\nSesi Hari Ini: ${found.sessionsToday} sesi latihan.`;
    } else {
      replyText = `[Laporan Skor Real-Time · ${input.participantName}]\nBelum ada skor tercatat hari ini. Ketik /soal ${effectiveBidang} untuk mulai mengumpulkan poin!`;
    }
    thinkingSummary = 'Data progres diambil langsung dari pelaporan skor real-time.';
  } else {
    // AI Query using Gemini gemini-4-hydrogen configured via Workflow & AI Settings + live CBT cross-check
    const wf = getBotWorkflowConfig();
    let crossCheckMeta = {
      crossCheckedLive: false,
      sourceUrl: 'https://ujiancbt.ai.studio/',
      checkedAt: new Date().toISOString(),
    };
    let dbSnapshot = getExternalBridgeSnapshot();
    try {
      const bridgeMod = await import('../server/external-bridge.js');
      const checked = await bridgeMod.crossCheckExternalCbtDataNow({
        maxAgeMs: 12_000,
        timeoutMs: 3600,
      });
      dbSnapshot = checked.snapshot;
      crossCheckMeta = {
        crossCheckedLive: checked.crossCheckedLive,
        sourceUrl: checked.sourceUrl,
        checkedAt: checked.checkedAt,
      };
    } catch {
      // keep snapshot cache if live fetch blips
    }

    const matchedParticipant = findSyncedParticipant(dbSnapshot.participants, {
      jidOrPhone: input.phoneNumber,
      namaSiswa: input.participantName,
      text: parsed.argument,
    });
    const syncedDatabaseContext = formatSyncedDatabaseContextForAi(
      matchedParticipant,
      dbSnapshot.infoItems,
      dbSnapshot.participants.length,
      crossCheckMeta,
    );

    const recentBotReplies = summary.botMessages
      .filter((m) => m.phoneNumber === input.phoneNumber && m.sender === 'bot')
      .slice(-6)
      .map((m) => m.messageText);

    try {
      const aiResult = await solveOsnQueryWithHighThinking({
        bidang: effectiveBidang,
        query: parsed.argument,
        systemInstructionOverride: wf.systemInstruction,
        thinkingLevel: wf.thinkingLevel,
        responseStyle: wf.responseStyle,
        botPersonaName: wf.botPersonaName,
        botRoleTitle: wf.botRoleTitle,
        organizationName: wf.organizationName,
        targetAudience: wf.targetAudience,
        registrationPortalUrl: wf.registrationPortalUrl,
        oneStepAtATime: wf.oneStepAtATime,
        visualAssistanceEnabled: wf.visualAssistanceEnabled,
        nonHallucinationGuard: wf.nonHallucinationGuard,
        frustrationDetectionEnabled: wf.frustrationDetectionEnabled,
        personaTone: wf.personaTone,
        primaryLanguage: wf.primaryLanguage,
        emojiUsage: wf.emojiUsage,
        knowledgeBaseContext: wf.knowledgeBaseContext,
        forbiddenTopics: wf.forbiddenTopics,
        maxReplyChars: wf.maxReplyChars,
        syncedDatabaseContext,
        recentBotReplies,
        timeoutMs: 7000,
      });
      replyText = aiResult.answer;
      thinkingSummary = `Cross-check ${crossCheckMeta.sourceUrl} · ${aiResult.modelUsed}`;
    } catch {
      const matchedSummary = matchedParticipant
        ? `• *Nama*: ${matchedParticipant.namaSiswa} (${matchedParticipant.jenjangKelas})\n• *Token / ID*: *${matchedParticipant.idPeserta}*\n• *Status*: ${matchedParticipant.statusPendaftaran} · ${matchedParticipant.statusSimulasi}`
        : null;
      replyText = buildNonSurrenderFallbackReply({
        query: parsed.argument,
        senderName: 'Bunda/Ayah',
        portalUrl: wf.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
        matchedParticipantSummary: matchedSummary,
        recentBotReplies,
      });
      thinkingSummary = `Respon Solutif Tervalidasi ${crossCheckMeta.sourceUrl}`;
    }
  }

  const botMsg = await persistBotMessage({
    participantUid: input.participantUid,
    sender: 'bot',
    phoneNumber: input.phoneNumber,
    bidang: effectiveBidang,
    commandType: parsed.commandType,
    messageText: replyText,
    thinkingSummary,
  });

  broadcastRealtimeEvent('bot_message', { userMsg, botMsg });

  return {
    userMessage: userMsg,
    botMessage: botMsg,
    activeQuestion: nextActiveQuestion,
    scoreAwarded,
    newStreak,
  };
}

export async function broadcastWhatsApp(input: {
  title: string;
  messageText: string;
  bidang?: OsnBidang;
}): Promise<{ botMessage: BotMessageItem; notification: NotificationLogItem }> {
  const botMessage = await persistBotMessage({
    participantUid: 'grup-osn',
    sender: 'bot',
    phoneNumber: '+62811-2026-0000',
    bidang: input.bidang ?? 'Matematika',
    commandType: 'broadcast',
    messageText: `[Broadcast WA Resmi · ${input.title}]\n${input.messageText}`,
    thinkingSummary: 'Terkirim ke Grup Kontingen OSN-N & peserta aktif.',
  });

  const notification = await logNotification({
    recipientName: 'Seluruh Peserta OSN Aktif',
    recipientChannel: 'whatsapp',
    recipientTarget: 'Broadcast Gateway WA',
    title: input.title,
    body: input.messageText,
    status: 'terkirim',
    triggeredBy: 'wa_bot_broadcast',
  });

  broadcastRealtimeEvent('bot_message', { botMsg: botMessage });
  return { botMessage, notification };
}

async function persistBotMessage(input: {
  participantUid: string;
  sender: 'user' | 'bot';
  phoneNumber: string;
  bidang: OsnBidang;
  commandType: string;
  messageText: string;
  thinkingSummary: string | null;
}): Promise<BotMessageItem> {
  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    const item: BotMessageItem = {
      id: ++memoryStore.nextId,
      ...input,
      createdAt: new Date().toISOString(),
    };
    memoryStore.botMessages.push(item);
    return item;
  }

  try {
    const [row] = await db.insert(botMessages).values(input).returning();
    return {
      id: row.id,
      participantUid: row.participantUid,
      sender: row.sender as 'user' | 'bot',
      phoneNumber: row.phoneNumber,
      bidang: row.bidang as OsnBidang,
      commandType: row.commandType,
      messageText: row.messageText,
      thinkingSummary: row.thinkingSummary,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error('Failed to persist bot message:', error);
    throw new Error('Gagal menyimpan pesan Bot WhatsApp ke database.', {
      cause: error,
    });
  }
}

// --- External App Database Bridge (App 8a591da2-9b17-45c6-8274-ea1d5f924f88) ---
const EXTERNAL_BRIDGE_FILE = join(tmpdir(), 'osn-external-app-bridge.json');

function createDefaultBridgeConfig(): ExternalAppBridgeConfig {
  return {
    enabled: true,
    targetAppId: '8a591da2-9b17-45c6-8274-ea1d5f924f88',
    targetAppStudioUrl: 'https://ujiancbt.ai.studio/',
    targetAppName: 'Dashboard Login CBT OSN (ATMA)',
    apiBaseUrl: 'https://ujiancbt.ai.studio',
    participantsEndpoint: '/api/admin/data',
    infoEndpoint: '/api/config/public',
    syncApiKey: '',
    inboundWebhookToken: `osn-sync-${randomBytes(12).toString('hex')}`,
    autoSyncIntervalSeconds: 15,
    syncStatus: 'sinkronisasi',
    lastSyncAt: null,
    lastSyncMessage:
      'Menghubungkan otomatis setiap saat ke Dashboard Login CBT OSN (https://ujiancbt.ai.studio)...',
    lastSyncCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

function loadInitialExternalBridge(): ExternalDatabaseSnapshot {
  const fallbackConfig = createDefaultBridgeConfig();
  try {
    if (existsSync(EXTERNAL_BRIDGE_FILE)) {
      const parsed = JSON.parse(
        readFileSync(EXTERNAL_BRIDGE_FILE, 'utf8'),
      ) as Partial<ExternalDatabaseSnapshot>;
      const rawCfg = parsed.config;
      const shouldMigrateUnconfigured =
        !rawCfg?.apiBaseUrl?.trim() &&
        (rawCfg?.syncStatus === 'menunggu_url_endpoint' ||
          rawCfg?.participantsEndpoint === '/api/participants' ||
          !rawCfg?.participantsEndpoint);
      const shouldSpeedUpSync = !rawCfg?.autoSyncIntervalSeconds || rawCfg.autoSyncIntervalSeconds >= 45;

      const mergedConfig: ExternalAppBridgeConfig = shouldMigrateUnconfigured
        ? {
            ...fallbackConfig,
            ...(rawCfg ?? {}),
            targetAppName: 'Dashboard Login CBT OSN (ATMA)',
            targetAppStudioUrl: 'https://ujiancbt.ai.studio/',
            apiBaseUrl: 'https://ujiancbt.ai.studio',
            participantsEndpoint: '/api/admin/data',
            infoEndpoint: '/api/config/public',
            autoSyncIntervalSeconds: 15,
            syncStatus: 'sinkronisasi',
            lastSyncMessage:
              'Terhubung otomatis ke Dashboard Login CBT OSN (https://ujiancbt.ai.studio).',
            inboundWebhookToken:
              rawCfg?.inboundWebhookToken || fallbackConfig.inboundWebhookToken,
            updatedAt: new Date().toISOString(),
          }
        : {
            ...fallbackConfig,
            ...(rawCfg ?? {}),
            autoSyncIntervalSeconds: shouldSpeedUpSync
              ? 15
              : (rawCfg?.autoSyncIntervalSeconds ?? 15),
            inboundWebhookToken:
              rawCfg?.inboundWebhookToken || fallbackConfig.inboundWebhookToken,
          };

      const snapshot: ExternalDatabaseSnapshot = {
        config: mergedConfig,
        participants: Array.isArray(parsed.participants) ? parsed.participants : [],
        infoItems: Array.isArray(parsed.infoItems)
          ? parsed.infoItems.map((item) => ({
              ...item,
              judul: sanitizeExamDurationText(item.judul),
              konten: sanitizeExamDurationText(item.konten),
            }))
          : [],
      };
      if (shouldMigrateUnconfigured || shouldSpeedUpSync) {
        writeFileSync(EXTERNAL_BRIDGE_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
      }
      return snapshot;
    }
  } catch {
    // ignore corrupt bridge file
  }
  const initial: ExternalDatabaseSnapshot = {
    config: fallbackConfig,
    participants: [],
    infoItems: [],
  };
  try {
    writeFileSync(EXTERNAL_BRIDGE_FILE, JSON.stringify(initial, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
  return initial;
}

let externalBridgeState: ExternalDatabaseSnapshot = loadInitialExternalBridge();

function persistExternalBridge(): void {
  try {
    writeFileSync(
      EXTERNAL_BRIDGE_FILE,
      JSON.stringify(externalBridgeState, null, 2),
      'utf8',
    );
  } catch {
    // ignore disk errors
  }
}

export function getExternalBridgeSnapshot(): ExternalDatabaseSnapshot {
  return {
    config: { ...externalBridgeState.config },
    participants: externalBridgeState.participants.map((p) => ({ ...p })),
    infoItems: externalBridgeState.infoItems.map((i) => ({ ...i })),
  };
}

function broadcastExternalBridge(): void {
  broadcastRealtimeEvent('external_db_updated', {
    snapshot: getExternalBridgeSnapshot(),
  });
}

export function updateExternalBridgeConfig(
  patch: Partial<ExternalAppBridgeConfig>,
): ExternalDatabaseSnapshot {
  externalBridgeState = {
    ...externalBridgeState,
    config: {
      ...externalBridgeState.config,
      ...patch,
      updatedAt: new Date().toISOString(),
    },
  };
  persistExternalBridge();
  broadcastExternalBridge();
  return getExternalBridgeSnapshot();
}

export function upsertSyncedParticipants(
  records: SyncedParticipantRecord[],
  replaceAll = false,
): ExternalDatabaseSnapshot {
  const map = new Map<string, SyncedParticipantRecord>();
  if (!replaceAll) {
    for (const existing of externalBridgeState.participants) {
      map.set(existing.idPeserta.toUpperCase(), existing);
    }
  }
  for (const incoming of records) {
    const key = incoming.idPeserta.trim().toUpperCase();
    if (!key) continue;
    const prev = map.get(key);
    map.set(key, {
      ...prev,
      ...incoming,
      idPeserta: key,
      updatedAt: incoming.updatedAt || new Date().toISOString(),
    });
  }
  externalBridgeState = {
    ...externalBridgeState,
    participants: Array.from(map.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
  };
  persistExternalBridge();
  broadcastExternalBridge();
  recomputeAllAutoLabels();
  return getExternalBridgeSnapshot();
}

export function deleteSyncedParticipant(idPeserta: string): ExternalDatabaseSnapshot {
  const target = idPeserta.trim().toUpperCase();
  externalBridgeState = {
    ...externalBridgeState,
    participants: externalBridgeState.participants.filter(
      (p) => p.idPeserta.trim().toUpperCase() !== target,
    ),
  };
  persistExternalBridge();
  broadcastExternalBridge();
  recomputeAllAutoLabels();
  return getExternalBridgeSnapshot();
}

export function upsertSyncedInfoItems(
  items: SyncedGeneralInfoItem[],
  replaceAll = false,
): ExternalDatabaseSnapshot {
  const map = new Map<string, SyncedGeneralInfoItem>();
  if (!replaceAll) {
    for (const existing of externalBridgeState.infoItems) {
      map.set(existing.id, existing);
    }
  }
  for (const item of items) {
    const id = item.id.trim() || `info-${Date.now()}`;
    const cleanTitle = sanitizeExamDurationText(item.judul);
    const cleanKonten = sanitizeExamDurationText(item.konten);
    if (!cleanTitle && !cleanKonten) continue;
    map.set(id, {
      ...item,
      judul: cleanTitle || item.judul,
      konten: cleanKonten || item.konten,
      id,
      updatedAt: item.updatedAt || new Date().toISOString(),
    });
  }
  externalBridgeState = {
    ...externalBridgeState,
    infoItems: Array.from(map.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
  };
  persistExternalBridge();
  broadcastExternalBridge();
  return getExternalBridgeSnapshot();
}

export function deleteSyncedInfoItem(id: string): ExternalDatabaseSnapshot {
  externalBridgeState = {
    ...externalBridgeState,
    infoItems: externalBridgeState.infoItems.filter((i) => i.id !== id),
  };
  persistExternalBridge();
  broadcastExternalBridge();
  return getExternalBridgeSnapshot();
}

export function syncParticipantStateWithDb(
  jidOrPhone: string,
  senderName: string,
  text: string,
  existingState?: ParticipantConversationState,
): SyncedParticipantRecord | null {
  const matched = findSyncedParticipant(externalBridgeState.participants, {
    jidOrPhone,
    idPeserta: existingState?.idPeserta,
    namaSiswa: existingState?.namaSiswa,
    text,
  });

  if (!matched) return null;

  const current = participantStateMap.get(jidOrPhone) ?? existingState;
  const enriched: ParticipantConversationState = {
    jidOrPhone,
    senderName: 'Bunda/Ayah',
    namaWali: matched.namaWali || current?.namaWali || 'Bunda/Ayah',
    namaSiswa: matched.namaSiswa || current?.namaSiswa || '',
    jenjangKelas: matched.jenjangKelas || current?.jenjangKelas || '',
    idPeserta: matched.idPeserta || current?.idPeserta || '',
    phase: current?.phase ?? 'prospek_iklan',
    failedAttempts: current?.failedAttempts ?? 0,
    updatedAt: new Date().toISOString(),
  };

  participantStateMap.set(jidOrPhone, enriched);
  persistParticipantStates();
  broadcastRealtimeEvent('participant_states_updated', {
    states: getParticipantStates(),
  });

  return matched;
}

// --- Message Analytics & Identification Store ---
const ANALYTICS_FILE = join(tmpdir(), 'osn-wa-analytics.json');
let analyticsRecords: MessageAnalyticsRecord[] = [];

function loadInitialAnalytics(): void {
  try {
    if (existsSync(ANALYTICS_FILE)) {
      const parsed = JSON.parse(readFileSync(ANALYTICS_FILE, 'utf8')) as MessageAnalyticsRecord[];
      if (Array.isArray(parsed)) {
        analyticsRecords = parsed.slice(0, 400);
      }
    }
  } catch {
    analyticsRecords = [];
  }
}

loadInitialAnalytics();

function persistAnalytics(): void {
  try {
    writeFileSync(ANALYTICS_FILE, JSON.stringify(analyticsRecords.slice(0, 400), null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function recordMessageAnalytics(record: Omit<MessageAnalyticsRecord, 'id' | 'timestamp'> & { id?: string; timestamp?: string }): MessageAnalyticsRecord {
  const entry: MessageAnalyticsRecord = {
    ...record,
    id: record.id || `an-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: record.timestamp || new Date().toISOString(),
  };
  analyticsRecords.unshift(entry);
  if (analyticsRecords.length > 400) {
    analyticsRecords.length = 400;
  }
  persistAnalytics();
  broadcastRealtimeEvent('analytics_updated', { latest: entry });
  return entry;
}

export function getWaAnalyticsSummarySnapshot(queueStats: WaQueueStats): WaAnalyticsSummary {
  const bridge = getExternalBridgeSnapshot();
  return buildWaAnalyticsSummary({
    records: analyticsRecords,
    participantStates: getParticipantStates(),
    queueStats,
    externalParticipantCount: bridge.participants.length,
    externalSyncStatus: bridge.config.syncStatus,
  });
}

export async function getUnifiedExternalExportPayload(): Promise<{
  sourceApp: string;
  targetAppId: string;
  participants: SyncedParticipantRecord[];
  infoItems: SyncedGeneralInfoItem[];
  participantStates: ParticipantConversationState[];
  contactLabels: ContactLabelRecord[];
  leaderboard: DashboardSummary['leaderboard'];
  competitions: CompetitionItem[];
  analyticsTotal: number;
  exportedAt: string;
}> {
  const summary = await getDashboardSummary();
  const bridge = getExternalBridgeSnapshot();
  const sanitizedParticipants = bridge.participants.map((p) => ({
    ...p,
    statusSimulasi: sanitizeExamDurationText(p.statusSimulasi) || p.statusSimulasi,
    catatan: p.catatan ? sanitizeExamDurationText(p.catatan) : undefined,
  }));
  const sanitizedInfo = bridge.infoItems
    .map((i) => ({
      ...i,
      judul: sanitizeExamDurationText(i.judul),
      konten: sanitizeExamDurationText(i.konten),
    }))
    .filter((i) => i.judul || i.konten);
  return {
    sourceApp: 'wa-bot-osn',
    targetAppId: bridge.config.targetAppId,
    participants: sanitizedParticipants,
    infoItems: sanitizedInfo,
    participantStates: getParticipantStates(),
    contactLabels: getLabelsSnapshot().contacts,
    leaderboard: summary.leaderboard,
    competitions: summary.competitions,
    analyticsTotal: analyticsRecords.length,
    exportedAt: new Date().toISOString(),
  };
}

// --- Auto-Warming Messages Store ---
const WARMING_FILE = join(tmpdir(), 'osn-wa-warming.json');

interface PersistedWarmStore {
  config: WaWarmConfig;
  targets: WarmTargetItem[];
  logs: WaWarmLogEntry[];
  sentMessageHistory: string[];
}

const DEFAULT_WARM_CONFIG: WaWarmConfig = {
  enabled: true,
  minIntervalSeconds: 7200,
  maxIntervalSeconds: 7200,
  intervalMinutes: 120,
  jitterSeconds: 0,
  dailyLimitPerTarget: 0,
  respectActiveHours: false,
  activeHoursStart: '00:00',
  activeHoursEnd: '23:59',
  simulateTyping: true,
  messageMode: 'ai_varied',
  aiTopicHint:
    'Pesan motivasi harian yang menyentuh hati, membangkitkan semangat belajar & berprestasi, penuh doa baik serta emoji menarik',
  templates: [...DEFAULT_WARM_TEMPLATES],
  nextRunAt: null,
  lastRunAt: null,
  lastRunSummary: null,
  lastDispatchedTargetId: null,
  scheduleVersion: 2,
  updatedAt: new Date().toISOString(),
};

function createDefaultDedicatedWarmTargets(): WarmTargetItem[] {
  const { dateWib } = getWibClockInfo(new Date());
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'wt-default-6285607746508',
      phoneNumber: '6285607746508',
      jid: '6285607746508@s.whatsapp.net',
      label: 'WhatsApp 1',
      enabled: true,
      sentToday: 0,
      totalSent: 0,
      lastSentDateWib: dateWib,
      lastSentAt: null,
      lastAttemptAt: null,
      lastMessagePreview: null,
      lastError: null,
      createdAt: nowIso,
    },
    {
      id: 'wt-default-6285720881111',
      phoneNumber: '6285720881111',
      jid: '6285720881111@s.whatsapp.net',
      label: 'WhatsApp 2',
      enabled: true,
      sentToday: 0,
      totalSent: 0,
      lastSentDateWib: dateWib,
      lastSentAt: null,
      lastAttemptAt: null,
      lastMessagePreview: null,
      lastError: null,
      createdAt: nowIso,
    },
  ];
}

let warmStore: PersistedWarmStore = {
  config: { ...DEFAULT_WARM_CONFIG },
  targets: createDefaultDedicatedWarmTargets(),
  logs: [],
  sentMessageHistory: [],
};

function loadInitialWarmStore(): void {
  try {
    if (existsSync(WARMING_FILE)) {
      const parsed = JSON.parse(readFileSync(WARMING_FILE, 'utf8')) as Partial<PersistedWarmStore>;
      const rawTemplates = Array.isArray(parsed.config?.templates)
        ? parsed.config.templates.map((t) => String(t).trim()).filter(Boolean)
        : [];
      const isLegacyTemplates =
        (rawTemplates.length <= 6 &&
          rawTemplates.some((t) => t.startsWith(LEGACY_WARM_TEMPLATES_PREFIX))) ||
        rawTemplates.some((t) => t.includes('{{nama}}'));

      const templates =
        rawTemplates.length > 0 && !isLegacyTemplates ? rawTemplates : [...DEFAULT_WARM_TEMPLATES];

      const rawCfg = (parsed.config ?? {}) as Partial<WaWarmConfig>;
      const needsSecondsMigration =
        typeof rawCfg.minIntervalSeconds !== 'number' ||
        typeof rawCfg.maxIntervalSeconds !== 'number';
      const needsTwoHourMigration =
        rawCfg.scheduleVersion !== 2 &&
        (needsSecondsMigration ||
          (rawCfg.minIntervalSeconds === 20 && rawCfg.maxIntervalSeconds === 60));

      const minIntervalSeconds = needsTwoHourMigration
        ? 7200
        : Math.max(5, Math.min(86400, Math.round(rawCfg.minIntervalSeconds ?? 7200)));
      const maxIntervalSeconds = needsTwoHourMigration
        ? 7200
        : Math.max(
            minIntervalSeconds,
            Math.min(86400, Math.round(rawCfg.maxIntervalSeconds ?? 7200)),
          );

      const mergedConfig: WaWarmConfig = {
        ...DEFAULT_WARM_CONFIG,
        ...rawCfg,
        minIntervalSeconds,
        maxIntervalSeconds,
        intervalMinutes: needsTwoHourMigration
          ? 120
          : Math.max(1, Math.round(minIntervalSeconds / 60)),
        jitterSeconds: needsTwoHourMigration ? 0 : Math.max(0, maxIntervalSeconds - minIntervalSeconds),
        dailyLimitPerTarget: needsSecondsMigration
          ? 0
          : typeof rawCfg.dailyLimitPerTarget === 'number'
            ? Math.max(0, Math.min(1000, Math.round(rawCfg.dailyLimitPerTarget)))
            : 0,
        respectActiveHours: needsSecondsMigration ? false : Boolean(rawCfg.respectActiveHours),
        messageMode: needsSecondsMigration
          ? 'ai_varied'
          : rawCfg.messageMode === 'template_rotation'
            ? 'template_rotation'
            : 'ai_varied',
        enabled: needsSecondsMigration ? true : Boolean(rawCfg.enabled ?? true),
        scheduleVersion: 2,
        templates,
      };

      const rawLogs = Array.isArray(parsed.logs) ? parsed.logs.slice(0, 150) : [];
      const logs = rawLogs
        .filter(
          (l) => !(l.status === 'menunggu_wa' && /target\s*warm/i.test(l.messageText ?? '')),
        )
        .map((l) => ({
          ...l,
          targetLabel:
            l.targetLabel === 'Target Warm 1'
              ? 'WhatsApp 1'
              : l.targetLabel === 'Target Warm 2'
                ? 'WhatsApp 2'
                : l.targetLabel,
        }));

      const latestDispatchedLog = logs.find(
        (l) => l.status === 'terkirim' || l.status === 'gagal',
      );
      if (!mergedConfig.lastDispatchedTargetId && latestDispatchedLog?.targetId) {
        mergedConfig.lastDispatchedTargetId = latestDispatchedLog.targetId;
      }

      const historyFromFile = Array.isArray(parsed.sentMessageHistory)
        ? parsed.sentMessageHistory
            .map((m) => String(m).trim())
            .filter((m) => Boolean(m) && !/target\s*warm/i.test(m))
        : [];
      const historyFromLogs = logs
        .filter(
          (l) =>
            l.status === 'terkirim' &&
            l.messageText &&
            !/target\s*warm/i.test(l.messageText),
        )
        .map((l) => l.messageText.trim());
      const dedupedHistory = Array.from(new Set([...historyFromFile, ...historyFromLogs])).slice(
        0,
        300,
      );

      const parsedTargets = Array.isArray(parsed.targets)
        ? parsed.targets.map((t) => ({
            ...t,
            label:
              t.label === 'Target Warm 1'
                ? 'WhatsApp 1'
                : t.label === 'Target Warm 2'
                  ? 'WhatsApp 2'
                  : t.label,
            lastError:
              t.lastError && t.lastError.includes('belum tertaut QR') ? null : t.lastError,
          }))
        : createDefaultDedicatedWarmTargets();

      warmStore = {
        config: mergedConfig,
        targets: parsedTargets,
        logs,
        sentMessageHistory: dedupedHistory,
      };
      persistWarmStore();
    }
  } catch {
    warmStore = {
      config: { ...DEFAULT_WARM_CONFIG },
      targets: createDefaultDedicatedWarmTargets(),
      logs: [],
      sentMessageHistory: [],
    };
  }
}

loadInitialWarmStore();

function persistWarmStore(): void {
  try {
    writeFileSync(
      WARMING_FILE,
      JSON.stringify(
        {
          ...warmStore,
          logs: warmStore.logs.slice(0, 150),
          sentMessageHistory: warmStore.sentMessageHistory.slice(0, 300),
        },
        null,
        2,
      ),
      'utf8',
    );
  } catch {
    // ignore disk errors
  }
}

export function getRecentWarmMessages(): string[] {
  const fromLogs = warmStore.logs
    .filter((l) => l.status === 'terkirim' && l.messageText)
    .map((l) => l.messageText.trim());
  return Array.from(new Set([...warmStore.sentMessageHistory, ...fromLogs])).slice(0, 300);
}

export function getWarmSnapshot(waConnected = false): WaWarmSnapshot {
  const { dateWib } = getWibClockInfo(new Date());
  const normalizedTargets = normalizeTargetDailyCounters(warmStore.targets, dateWib);
  if (
    normalizedTargets.some((t, idx) => t.sentToday !== warmStore.targets[idx]?.sentToday)
  ) {
    warmStore.targets = normalizedTargets;
    persistWarmStore();
  }

  const activeTargets = warmStore.targets.filter((t) => t.enabled).length;
  const sentTodayTotal = warmStore.targets.reduce((acc, t) => acc + t.sentToday, 0);
  const totalSentAllTime = warmStore.targets.reduce((acc, t) => acc + t.totalSent, 0);

  return {
    config: {
      ...warmStore.config,
      templates: [...warmStore.config.templates],
    },
    targets: warmStore.targets.map((t) => ({ ...t })),
    logs: warmStore.logs.slice(0, 100).map((l) => ({ ...l })),
    stats: {
      totalTargets: warmStore.targets.length,
      activeTargets,
      sentTodayTotal,
      totalSentAllTime,
      waConnected,
    },
  };
}

export function updateWarmConfig(
  patch: Partial<WaWarmConfig>,
  waConnected = false,
): WaWarmSnapshot {
  const messageMode: WarmMessageMode =
    patch.messageMode === 'ai_varied'
      ? 'ai_varied'
      : patch.messageMode === 'template_rotation'
        ? 'template_rotation'
        : warmStore.config.messageMode;

  const nextTemplates = Array.isArray(patch.templates)
    ? patch.templates.map((t) => String(t).trim()).filter(Boolean)
    : warmStore.config.templates;

  const nextMinSec =
    typeof patch.minIntervalSeconds === 'number' && !Number.isNaN(patch.minIntervalSeconds)
      ? Math.max(5, Math.min(86400, Math.round(patch.minIntervalSeconds)))
      : warmStore.config.minIntervalSeconds;

  const rawMaxSec =
    typeof patch.maxIntervalSeconds === 'number' && !Number.isNaN(patch.maxIntervalSeconds)
      ? Math.max(5, Math.min(86400, Math.round(patch.maxIntervalSeconds)))
      : warmStore.config.maxIntervalSeconds;
  const nextMaxSec = Math.max(nextMinSec, rawMaxSec);

  warmStore.config = {
    ...warmStore.config,
    ...patch,
    messageMode,
    minIntervalSeconds: nextMinSec,
    maxIntervalSeconds: nextMaxSec,
    intervalMinutes:
      typeof patch.intervalMinutes === 'number' && !Number.isNaN(patch.intervalMinutes)
        ? Math.max(1, Math.min(1440, Math.round(patch.intervalMinutes)))
        : Math.max(1, Math.round(nextMinSec / 60)),
    jitterSeconds:
      typeof patch.jitterSeconds === 'number' && !Number.isNaN(patch.jitterSeconds)
        ? Math.max(0, Math.min(300, Math.round(patch.jitterSeconds)))
        : Math.max(0, nextMaxSec - nextMinSec),
    dailyLimitPerTarget:
      typeof patch.dailyLimitPerTarget === 'number' && !Number.isNaN(patch.dailyLimitPerTarget)
        ? Math.max(0, Math.min(1000, Math.round(patch.dailyLimitPerTarget)))
        : warmStore.config.dailyLimitPerTarget,
    templates: nextTemplates.length > 0 ? nextTemplates : [...DEFAULT_WARM_TEMPLATES],
    scheduleVersion: 2,
    updatedAt: new Date().toISOString(),
  };

  persistWarmStore();
  const snapshot = getWarmSnapshot(waConnected);
  broadcastRealtimeEvent('warming_updated', { snapshot });
  return snapshot;
}

export function addWarmTargets(
  input: { phoneOrBulk: string; label?: string },
  waConnected = false,
): { addedCount: number; snapshot: WaWarmSnapshot } {
  const trimmedLabel = input.label?.trim() ?? '';
  const parsedList = input.phoneOrBulk.includes('\n') ||
    input.phoneOrBulk.includes(',') ||
    input.phoneOrBulk.includes(';')
    ? parseBulkWarmTargets(input.phoneOrBulk, trimmedLabel || 'Nomor Tujuan')
    : (() => {
        const single = normalizeWarmPhoneNumber(input.phoneOrBulk);
        return single
          ? [
              {
                phoneNumber: single.phoneNumber,
                jid: single.jid,
                label: trimmedLabel || `Kontak ${single.phoneNumber.slice(-4)}`,
              },
            ]
          : [];
      })();

  if (parsedList.length === 0) {
    throw new Error('Format nomor WhatsApp tujuan tidak valid. Gunakan format 0812... atau 62812...');
  }

  const hadNoTargets = warmStore.targets.length === 0;
  const { dateWib } = getWibClockInfo(new Date());
  let addedCount = 0;

  for (const item of parsedList) {
    const existing = warmStore.targets.find((t) => t.phoneNumber === item.phoneNumber);
    if (existing) {
      if (trimmedLabel || item.label) {
        existing.label = trimmedLabel || item.label;
      }
      existing.enabled = true;
    } else {
      warmStore.targets.unshift({
        id: `wt-${Date.now()}-${randomBytes(3).toString('hex')}`,
        phoneNumber: item.phoneNumber,
        jid: item.jid,
        label: item.label,
        enabled: true,
        sentToday: 0,
        totalSent: 0,
        lastSentDateWib: dateWib,
        lastSentAt: null,
        lastMessagePreview: null,
        lastError: null,
        createdAt: new Date().toISOString(),
      });
      addedCount += 1;
    }
  }

  if (hadNoTargets) {
    warmStore.config = {
      ...warmStore.config,
      enabled: true,
      updatedAt: new Date().toISOString(),
    };
  }

  persistWarmStore();
  const snapshot = getWarmSnapshot(waConnected);
  broadcastRealtimeEvent('warming_updated', { snapshot });
  return { addedCount, snapshot };
}

export function toggleWarmTarget(id: string, waConnected = false): WaWarmSnapshot {
  warmStore.targets = warmStore.targets.map((t) =>
    t.id === id ? { ...t, enabled: !t.enabled } : t,
  );
  persistWarmStore();
  const snapshot = getWarmSnapshot(waConnected);
  broadcastRealtimeEvent('warming_updated', { snapshot });
  return snapshot;
}

export function deleteWarmTarget(id: string, waConnected = false): WaWarmSnapshot {
  warmStore.targets = warmStore.targets.filter((t) => t.id !== id);
  persistWarmStore();
  const snapshot = getWarmSnapshot(waConnected);
  broadcastRealtimeEvent('warming_updated', { snapshot });
  return snapshot;
}

export function recordWarmDispatchResult(params: {
  target: WarmTargetItem;
  messageText: string;
  mode: WarmMessageMode;
  status: WaWarmLogEntry['status'];
  detail: string;
  waConnected: boolean;
  resolvedJid?: string;
}): WaWarmSnapshot {
  const now = new Date();
  const nowIso = now.toISOString();
  const { dateWib } = getWibClockInfo(now);

  warmStore.targets = warmStore.targets.map((t) => {
    if (t.id !== params.target.id) return t;
    const baseToday = t.lastSentDateWib === dateWib ? t.sentToday : 0;
    const nextJid = params.resolvedJid || t.jid;
    if (params.status === 'terkirim') {
      return {
        ...t,
        jid: nextJid,
        sentToday: baseToday + 1,
        totalSent: t.totalSent + 1,
        lastSentDateWib: dateWib,
        lastSentAt: nowIso,
        lastAttemptAt: nowIso,
        lastMessagePreview: params.messageText.slice(0, 140),
        lastError: null,
      };
    }
    if (params.status === 'menunggu_wa') {
      return {
        ...t,
        jid: nextJid,
      };
    }
    return {
      ...t,
      jid: nextJid,
      lastAttemptAt: nowIso,
      lastError: params.status === 'gagal' ? params.detail : t.lastError,
    };
  });

  if (params.status === 'terkirim' && params.messageText.trim()) {
    warmStore.sentMessageHistory = [
      params.messageText.trim(),
      ...warmStore.sentMessageHistory.filter((m) => m !== params.messageText.trim()),
    ].slice(0, 300);
  }

  // Deduplicate repeated 'menunggu_wa' logs within 5 minutes so waiting state stays clean
  const topLog = warmStore.logs[0];
  const isRepeatedWaiting =
    params.status === 'menunggu_wa' &&
    topLog?.status === 'menunggu_wa' &&
    topLog.targetId === params.target.id &&
    now.getTime() - Date.parse(topLog.timestamp) < 5 * 60 * 1000;

  if (isRepeatedWaiting && topLog) {
    topLog.timestamp = nowIso;
    topLog.detail = params.detail;
    topLog.messageText = params.messageText;
    topLog.targetLabel = params.target.label;
  } else {
    const entry: WaWarmLogEntry = {
      id: `wlog-${Date.now()}-${randomBytes(3).toString('hex')}`,
      targetId: params.target.id,
      targetLabel: params.target.label,
      phoneNumber: params.target.phoneNumber,
      jid: params.resolvedJid || params.target.jid,
      messageText: params.messageText,
      mode: params.mode,
      status: params.status,
      detail: params.detail,
      timestamp: nowIso,
    };
    warmStore.logs.unshift(entry);
    if (warmStore.logs.length > 150) {
      warmStore.logs.length = 150;
    }
  }

  warmStore.config = {
    ...warmStore.config,
    lastRunAt: nowIso,
    lastRunSummary: `${params.target.label} (${params.target.phoneNumber}): ${params.status}`,
    lastDispatchedTargetId:
      params.status === 'terkirim' || params.status === 'gagal'
        ? params.target.id
        : warmStore.config.lastDispatchedTargetId ?? null,
    updatedAt: nowIso,
  };

  persistWarmStore();
  const snapshot = getWarmSnapshot(params.waConnected);
  broadcastRealtimeEvent('warming_updated', { snapshot });
  return snapshot;
}

export function clearWarmLogs(waConnected = false): WaWarmSnapshot {
  warmStore.logs = [];
  persistWarmStore();
  const snapshot = getWarmSnapshot(waConnected);
  broadcastRealtimeEvent('warming_updated', { snapshot });
  return snapshot;
}

// --- Simulation Chat Management (Delete, Archive, Pin Max 5) ---
const SIM_CHAT_META_FILE = join(tmpdir(), 'osn-sim-chat-meta.json');

function createEmptySimChatMeta(): SimChatMetaSnapshot {
  return {
    archivedPhones: [],
    pinnedPhones: {},
    pinnedMessageIdsByPhone: {},
    updatedAt: new Date().toISOString(),
  };
}

function loadSimChatMeta(): SimChatMetaSnapshot {
  try {
    if (existsSync(SIM_CHAT_META_FILE)) {
      const parsed = JSON.parse(
        readFileSync(SIM_CHAT_META_FILE, 'utf8'),
      ) as Partial<SimChatMetaSnapshot>;
      return {
        archivedPhones: Array.isArray(parsed.archivedPhones) ? parsed.archivedPhones : [],
        pinnedPhones:
          parsed.pinnedPhones && typeof parsed.pinnedPhones === 'object' ? parsed.pinnedPhones : {},
        pinnedMessageIdsByPhone:
          parsed.pinnedMessageIdsByPhone && typeof parsed.pinnedMessageIdsByPhone === 'object'
            ? parsed.pinnedMessageIdsByPhone
            : {},
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt meta cache
  }
  return createEmptySimChatMeta();
}

const simChatMetaState: SimChatMetaSnapshot = loadSimChatMeta();

function persistSimChatMeta(): void {
  simChatMetaState.updatedAt = new Date().toISOString();
  try {
    writeFileSync(SIM_CHAT_META_FILE, JSON.stringify(simChatMetaState, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getSimChatMeta(): SimChatMetaSnapshot {
  const pinnedMsgsCopy: Record<string, Record<string, number>> = {};
  for (const [phone, map] of Object.entries(simChatMetaState.pinnedMessageIdsByPhone)) {
    pinnedMsgsCopy[phone] = { ...map };
  }
  return {
    archivedPhones: [...simChatMetaState.archivedPhones],
    pinnedPhones: { ...simChatMetaState.pinnedPhones },
    pinnedMessageIdsByPhone: pinnedMsgsCopy,
    updatedAt: simChatMetaState.updatedAt,
  };
}

export async function deleteSimConversation(phoneNumber: string): Promise<SimChatMetaSnapshot> {
  const target = phoneNumber.trim();
  if (!target) {
    throw new Error('Nomor chat simulasi wajib diisi.');
  }

  if (!isSqlConfigured()) {
    ensureMemorySeeded();
    memoryStore.botMessages = memoryStore.botMessages.filter((m) => m.phoneNumber !== target);
  } else {
    await db.delete(botMessages).where(eq(botMessages.phoneNumber, target));
  }

  simChatMetaState.archivedPhones = simChatMetaState.archivedPhones.filter((p) => p !== target);
  delete simChatMetaState.pinnedPhones[target];
  delete simChatMetaState.pinnedMessageIdsByPhone[target];
  persistSimChatMeta();

  const snapshot = getSimChatMeta();
  broadcastRealtimeEvent('sim_chat_meta_updated', {
    simChatMeta: snapshot,
    deletedPhone: target,
  });
  return snapshot;
}

export function toggleArchiveSimConversation(
  phoneNumber: string,
  archived: boolean,
): SimChatMetaSnapshot {
  const target = phoneNumber.trim();
  if (!target) {
    throw new Error('Nomor chat simulasi wajib diisi.');
  }
  const set = new Set(simChatMetaState.archivedPhones);
  if (archived) {
    set.add(target);
  } else {
    set.delete(target);
  }
  simChatMetaState.archivedPhones = Array.from(set);
  persistSimChatMeta();

  const snapshot = getSimChatMeta();
  broadcastRealtimeEvent('sim_chat_meta_updated', { simChatMeta: snapshot });
  return snapshot;
}

export function togglePinSimConversation(
  phoneNumber: string,
  pinned: boolean,
): SimChatMetaSnapshot {
  const target = phoneNumber.trim();
  if (!target) {
    throw new Error('Nomor chat simulasi wajib diisi.');
  }
  const currentIds = Object.keys(simChatMetaState.pinnedPhones);
  const check = canPinItem(currentIds, target, pinned, MAX_PINNED_CHATS);
  if (!check.allowed) {
    throw new Error(
      check.error || `Maksimal ${MAX_PINNED_CHATS} chat yang dapat disematkan.`,
    );
  }

  if (pinned) {
    if (!simChatMetaState.pinnedPhones[target]) {
      simChatMetaState.pinnedPhones[target] = Date.now();
    }
  } else {
    delete simChatMetaState.pinnedPhones[target];
  }
  persistSimChatMeta();

  const snapshot = getSimChatMeta();
  broadcastRealtimeEvent('sim_chat_meta_updated', { simChatMeta: snapshot });
  return snapshot;
}

export function togglePinBotMessage(
  phoneNumber: string,
  messageId: number,
  pinned: boolean,
): SimChatMetaSnapshot {
  const targetPhone = phoneNumber.trim();
  const msgKey = String(messageId);
  if (!targetPhone || !Number.isFinite(messageId)) {
    throw new Error('Parameter nomor chat dan ID pesan wajib diisi.');
  }
  const currentMap = simChatMetaState.pinnedMessageIdsByPhone[targetPhone] ?? {};
  const check = canPinItem(Object.keys(currentMap), msgKey, pinned, MAX_PINNED_MESSAGES);
  if (!check.allowed) {
    throw new Error(
      check.error || `Maksimal ${MAX_PINNED_MESSAGES} pesan yang dapat disematkan per obrolan.`,
    );
  }

  if (pinned) {
    if (!currentMap[msgKey]) {
      currentMap[msgKey] = Date.now();
    }
    simChatMetaState.pinnedMessageIdsByPhone[targetPhone] = currentMap;
  } else {
    delete currentMap[msgKey];
    if (Object.keys(currentMap).length === 0) {
      delete simChatMetaState.pinnedMessageIdsByPhone[targetPhone];
    } else {
      simChatMetaState.pinnedMessageIdsByPhone[targetPhone] = currentMap;
    }
  }
  persistSimChatMeta();

  const snapshot = getSimChatMeta();
  broadcastRealtimeEvent('sim_chat_meta_updated', { simChatMeta: snapshot });
  return snapshot;
}

// --- Contact & Message Labels Store (12 OSN Auto-Detected Labels + Manual Labels) ---

const LABELS_FILE = join(tmpdir(), 'osn-contact-labels.json');

const OSN_LABEL_COLORS: Record<string, { color: string; description: string }> = {
  'Lead Baru Masuk': {
    color: '#0284C7',
    description: 'Kontak baru chat yang belum terdaftar di database CBT OSN',
  },
  'Sudah Daftar': {
    color: '#059669',
    description: 'Terdaftar sebagai peserta aktif di database CBT OSN',
  },
  'Sudah Mengerjakan Babak Simulasi': {
    color: '#10B981',
    description: 'Sudah menyelesaikan ujian simulasi CBT OSN',
  },
  'Belum Mengerjakan Babak Simulasi': {
    color: '#D97706',
    description: 'Sudah terdaftar namun belum menyelesaikan babak simulasi',
  },
  'Sudah Mengerjakan Babak Penyisihan': {
    color: '#0D9488',
    description: 'Sudah mengerjakan babak penyisihan CBT OSN',
  },
  'Belum Mengerjakan Babak Penyisihan': {
    color: '#EA580C',
    description: 'Belum mengerjakan babak penyisihan CBT OSN',
  },
  'Belum Closing Final': {
    color: '#DC2626',
    description: 'Belum melakukan aktivasi / closing tiket babak final',
  },
  'Sudah Closing Final': {
    color: '#16A34A',
    description: 'Sudah terverifikasi aktivasi tiket babak final',
  },
  'Sudah Mengerjakan Babak Final': {
    color: '#2563EB',
    description: 'Sudah mengerjakan ujian babak final CBT OSN',
  },
  'Belum Mengerjakan Babak Final': {
    color: '#9333EA',
    description: 'Belum mengerjakan ujian babak final CBT OSN',
  },
  'Pemenang Juara': {
    color: '#CA8A04',
    description: 'Meraih peringkat pemenang / medali juara OSN',
  },
  'Belum Juara': {
    color: '#64748B',
    description: 'Telah mengikuti babak namun belum meraih gelar juara',
  },
};

interface PersistedLabelsStore {
  customDefinitions: LabelDefinition[];
  manualByKey: Record<string, string[]>;
  suppressedAutoByKey: Record<string, string[]>;
  contactsByKey: Record<string, ContactLabelRecord>;
  updatedAt: string;
}

function loadInitialLabelsStore(): PersistedLabelsStore {
  try {
    if (existsSync(LABELS_FILE)) {
      const parsed = JSON.parse(readFileSync(LABELS_FILE, 'utf8')) as Partial<PersistedLabelsStore>;
      return {
        customDefinitions: Array.isArray(parsed.customDefinitions) ? parsed.customDefinitions : [],
        manualByKey: parsed.manualByKey && typeof parsed.manualByKey === 'object' ? parsed.manualByKey : {},
        suppressedAutoByKey:
          parsed.suppressedAutoByKey && typeof parsed.suppressedAutoByKey === 'object'
            ? parsed.suppressedAutoByKey
            : {},
        contactsByKey:
          parsed.contactsByKey && typeof parsed.contactsByKey === 'object' ? parsed.contactsByKey : {},
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt labels cache
  }
  return {
    customDefinitions: [],
    manualByKey: {},
    suppressedAutoByKey: {},
    contactsByKey: {},
    updatedAt: new Date().toISOString(),
  };
}

const labelsStore: PersistedLabelsStore = loadInitialLabelsStore();

function persistLabelsStore(): void {
  labelsStore.updatedAt = new Date().toISOString();
  try {
    writeFileSync(LABELS_FILE, JSON.stringify(labelsStore, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function resolveLabelContactKey(jidOrPhone: string): string {
  const clean = jidOrPhone.trim();
  if (!clean) return '';
  if (clean.endsWith('@g.us') || clean.endsWith('@newsletter')) return clean;
  const digits = normalizeWaPhoneDigits(clean);
  return digits.length >= 7 ? digits : clean;
}

function getAllLabelDefinitions(): LabelDefinition[] {
  const core: LabelDefinition[] = OSN_AUTO_LABELS.map((name) => ({
    name,
    color: OSN_LABEL_COLORS[name]?.color || '#008069',
    isAutoOsn: true,
    description: OSN_LABEL_COLORS[name]?.description || name,
  }));
  const coreSet = new Set(core.map((d) => d.name.toLowerCase()));
  const custom = labelsStore.customDefinitions.filter(
    (d) => !coreSet.has(d.name.trim().toLowerCase()),
  );
  return [...core, ...custom];
}

export function recomputeAllAutoLabels(
  extraChatHints: { jidOrPhone: string; displayName?: string; phoneNumber?: string; hasInboundChat?: boolean }[] = [],
): LabelsSnapshot {
  const bridge = getExternalBridgeSnapshot();
  const states = getParticipantStates();
  const stateByKey = new Map<string, ParticipantConversationState>();
  for (const st of states) {
    const key = resolveLabelContactKey(st.jidOrPhone);
    if (key) stateByKey.set(key, st);
  }

  const candidateKeys = new Set<string>(Object.keys(labelsStore.contactsByKey));
  for (const st of states) {
    const key = resolveLabelContactKey(st.jidOrPhone);
    if (key && !key.endsWith('@g.us') && !key.endsWith('@newsletter')) candidateKeys.add(key);
  }
  for (const p of bridge.participants) {
    const key = resolveLabelContactKey(p.nomorWa || p.idPeserta);
    if (key) candidateKeys.add(key);
  }
  const hintMap = new Map<string, { jidOrPhone: string; displayName?: string; phoneNumber?: string; hasInboundChat?: boolean }>();
  for (const hint of extraChatHints) {
    const key = resolveLabelContactKey(hint.phoneNumber || hint.jidOrPhone);
    if (key && !key.endsWith('@g.us') && !key.endsWith('@newsletter')) {
      candidateKeys.add(key);
      hintMap.set(key, hint);
    }
  }

  const nowIso = new Date().toISOString();
  for (const key of candidateKeys) {
    const prev = labelsStore.contactsByKey[key];
    const st = stateByKey.get(key) ?? null;
    const hint = hintMap.get(key);
    const matched = findSyncedParticipant(bridge.participants, {
      jidOrPhone: key,
      idPeserta: st?.idPeserta || prev?.matchedParticipantId || undefined,
      namaSiswa: st?.namaSiswa || prev?.namaSiswa || undefined,
    });
    const manual = labelsStore.manualByKey[key] ?? prev?.manualLabels ?? [];
    const suppressed = new Set(labelsStore.suppressedAutoByKey[key] ?? []);
    const computed = computeAutoLabelsForContact({
      participant: matched,
      state: st,
      hasInboundChat: Boolean(st || hint?.hasInboundChat || prev),
      manualLabels: manual,
    });
    const activeAuto = computed.autoLabels.filter((lbl) => !suppressed.has(lbl));
    const merged = Array.from(new Set([...activeAuto, ...manual]));

    labelsStore.contactsByKey[key] = {
      key,
      phoneDigits: key.replace(/\D/g, ''),
      displayPhone: matched?.nomorWa || hint?.phoneNumber || prev?.displayPhone || (key.startsWith('62') ? `+${key}` : key),
      jid: hint?.jidOrPhone || st?.jidOrPhone || prev?.jid || (key.includes('@') ? key : `${key}@s.whatsapp.net`),
      participantName: 'Bunda/Ayah',
      namaSiswa: matched?.namaSiswa || st?.namaSiswa || prev?.namaSiswa || '-',
      bidang: matched?.bidang || prev?.bidang || 'OSN',
      matchedParticipantId: matched?.idPeserta || st?.idPeserta || prev?.matchedParticipantId || null,
      autoLabels: activeAuto,
      manualLabels: manual,
      labels: merged,
      updatedAt: nowIso,
    };
  }

  persistLabelsStore();
  const snap = getLabelsSnapshot();
  broadcastRealtimeEvent('labels_updated', { snapshot: snap });
  return snap;
}

export function getLabelsSnapshot(): LabelsSnapshot {
  const definitions = getAllLabelDefinitions();
  const contacts = Object.values(labelsStore.contactsByKey).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const countsByLabel: Record<string, number> = {};
  for (const d of definitions) countsByLabel[d.name] = 0;
  for (const c of contacts) {
    for (const lbl of c.labels) {
      countsByLabel[lbl] = (countsByLabel[lbl] ?? 0) + 1;
    }
  }
  return {
    definitions,
    contacts,
    countsByLabel,
    updatedAt: labelsStore.updatedAt,
  };
}

export function getContactLabelsForKey(jidOrPhone: string): string[] {
  const key = resolveLabelContactKey(jidOrPhone);
  if (!key) return [];
  return labelsStore.contactsByKey[key]?.labels ?? [];
}

export function assignContactLabels(params: {
  keyOrPhone: string;
  jid?: string;
  manualLabels: string[];
  suppressedAutoLabels?: string[];
  namaSiswa?: string;
}): LabelsSnapshot {
  const key = resolveLabelContactKey(params.keyOrPhone);
  if (!key) throw new Error('Nomor/JID kontak wajib diisi untuk mengubah label.');

  const cleanManual = Array.from(
    new Set(params.manualLabels.map((l) => l.trim()).filter(Boolean)),
  );
  labelsStore.manualByKey[key] = cleanManual;
  if (Array.isArray(params.suppressedAutoLabels)) {
    labelsStore.suppressedAutoByKey[key] = Array.from(
      new Set(params.suppressedAutoLabels.map((l) => l.trim()).filter(Boolean)),
    );
  }
  if (!labelsStore.contactsByKey[key]) {
    labelsStore.contactsByKey[key] = {
      key,
      phoneDigits: key.replace(/\D/g, ''),
      displayPhone: key.startsWith('62') ? `+${key}` : key,
      jid: params.jid || `${key}@s.whatsapp.net`,
      participantName: 'Bunda/Ayah',
      namaSiswa: params.namaSiswa || '-',
      bidang: 'OSN',
      matchedParticipantId: null,
      autoLabels: [],
      manualLabels: cleanManual,
      labels: cleanManual,
      updatedAt: new Date().toISOString(),
    };
  }
  return recomputeAllAutoLabels([
    {
      jidOrPhone: params.jid || key,
      phoneNumber: key.startsWith('62') ? `+${key}` : key,
      hasInboundChat: true,
    },
  ]);
}

export function createCustomLabelDefinition(
  name: string,
  color = '#008069',
  description = 'Label khusus buatan pengguna',
): LabelsSnapshot {
  const clean = name.trim();
  if (!clean) throw new Error('Nama label tidak boleh kosong.');
  const exists = getAllLabelDefinitions().some(
    (d) => d.name.toLowerCase() === clean.toLowerCase(),
  );
  if (!exists) {
    labelsStore.customDefinitions.push({
      name: clean,
      color: color.trim() || '#008069',
      isAutoOsn: false,
      description: description.trim() || 'Label khusus',
    });
    persistLabelsStore();
  }
  const snap = getLabelsSnapshot();
  broadcastRealtimeEvent('labels_updated', { snapshot: snap });
  return snap;
}

// Recompute initial labels once on startup
recomputeAllAutoLabels();

// --- Automation Pesan Store (Auto Reply + Schedule Message) ---

const AUTOMATION_FILE = join(tmpdir(), 'osn-automation-store.json');

function createDefaultAutomationSnapshot(): AutomationSnapshot {
  const nowIso = new Date().toISOString();
  return {
    autoReplyEnabled: true,
    autoReplyMode: 'matching_keywords',
    autoReplyAllTemplate:
      'Halo Bunda/Ayah 🙏😊, terima kasih sudah menghubungi kami! InsyaAllah pesan Bunda/Ayah langsung kami proses dengan sepenuh hati. Ketik "menu" atau "0" untuk melihat Menu 1–9, atau tuliskan pertanyaan Bunda/Ayah di sini! ✨📘',
    rules: createOsnMenuAutomationRules(nowIso),
    schedules: [],
    updatedAt: nowIso,
  };
}

function mergeOsnMenuAutomationRules(
  existingRules: AutomationSnapshot['rules'],
  nowIso = new Date().toISOString(),
): AutomationSnapshot['rules'] {
  const existingHits = new Map<string, number>();
  for (const r of existingRules) {
    existingHits.set(r.id, r.hitCount ?? 0);
  }
  const officialRules = createOsnMenuAutomationRules(nowIso, existingHits);
  const officialIds = new Set(officialRules.map((r) => r.id));
  const customRules = existingRules.filter(
    (r) => !officialIds.has(r.id) && r.id !== 'auto-rule-info-lanjut',
  );
  const menu1To9 = officialRules.filter((r) => r.id !== 'osn-menu-0');
  const menu0 = officialRules.filter((r) => r.id === 'osn-menu-0');
  return [...menu1To9, ...customRules, ...menu0];
}

function loadInitialAutomationStore(): AutomationSnapshot {
  try {
    if (existsSync(AUTOMATION_FILE)) {
      const parsed = JSON.parse(readFileSync(AUTOMATION_FILE, 'utf8')) as Partial<AutomationSnapshot>;
      const existingRules = Array.isArray(parsed.rules) ? parsed.rules : [];
      const hasAllOfficialMenus =
        existingRules.some((r) => r.id === 'osn-menu-1') &&
        existingRules.some((r) => r.id === 'osn-menu-9') &&
        existingRules.some((r) => r.id === 'osn-menu-0');

      if (hasAllOfficialMenus) {
        const officialSeedById = new Map(
          createOsnMenuAutomationRules().map((r) => [r.id, r]),
        );
        return {
          ...createDefaultAutomationSnapshot(),
          ...parsed,
          rules: existingRules.map((r) => {
            const seed = officialSeedById.get(r.id);
            return seed
              ? {
                  ...r,
                  menuTitle: r.menuTitle || seed.menuTitle,
                  priority: typeof r.priority === 'number' ? r.priority : seed.priority,
                }
              : r;
          }),
          schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
        };
      }

      const migrated: AutomationSnapshot = {
        ...createDefaultAutomationSnapshot(),
        ...parsed,
        autoReplyEnabled:
          typeof parsed.autoReplyEnabled === 'boolean' ? parsed.autoReplyEnabled : true,
        rules: mergeOsnMenuAutomationRules(existingRules),
        schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
        updatedAt: new Date().toISOString(),
      };
      try {
        writeFileSync(AUTOMATION_FILE, JSON.stringify(migrated, null, 2), 'utf8');
      } catch {
        // ignore disk errors
      }
      return migrated;
    }
  } catch {
    // ignore corrupt automation cache
  }
  const fresh = createDefaultAutomationSnapshot();
  try {
    writeFileSync(AUTOMATION_FILE, JSON.stringify(fresh, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
  return fresh;
}

const automationStore: AutomationSnapshot = loadInitialAutomationStore();

function persistAutomationStore(): void {
  automationStore.updatedAt = new Date().toISOString();
  try {
    writeFileSync(AUTOMATION_FILE, JSON.stringify(automationStore, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function applyOsnMenuAutomationPreset(): AutomationSnapshot {
  const nowIso = new Date().toISOString();
  automationStore.autoReplyEnabled = true;
  automationStore.autoReplyMode = 'matching_keywords';
  automationStore.rules = mergeOsnMenuAutomationRules(automationStore.rules, nowIso);
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function getAutomationSnapshot(): AutomationSnapshot {
  return {
    ...automationStore,
    rules: automationStore.rules.map((r) => ({ ...r })),
    schedules: automationStore.schedules.map((s) => ({ ...s })),
  };
}

export function updateAutomationConfig(patch: {
  autoReplyEnabled?: boolean;
  autoReplyMode?: AutomationAutoReplyMode;
  autoReplyAllTemplate?: string;
}): AutomationSnapshot {
  if (typeof patch.autoReplyEnabled === 'boolean') {
    automationStore.autoReplyEnabled = patch.autoReplyEnabled;
  }
  if (patch.autoReplyMode === 'matching_keywords' || patch.autoReplyMode === 'reply_all') {
    automationStore.autoReplyMode = patch.autoReplyMode;
  }
  if (typeof patch.autoReplyAllTemplate === 'string') {
    automationStore.autoReplyAllTemplate = patch.autoReplyAllTemplate;
  }
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function upsertAutomationRule(input: {
  id?: string;
  replyTemplate: string;
  keywords: string;
  matchMode?: 'contains' | 'exact';
  messageType?: 'Text' | 'Template';
  targetLabel?: string;
  status?: boolean;
}): AutomationSnapshot {
  const nowIso = new Date().toISOString();
  const replyTemplate = input.replyTemplate.trim();
  const keywords = input.keywords.trim();
  const targetLabel = typeof input.targetLabel === 'string' ? input.targetLabel.trim() : '';
  if (!replyTemplate) throw new Error('Teks Reply Template wajib diisi.');

  const existingIdx = input.id
    ? automationStore.rules.findIndex((r) => r.id === input.id)
    : -1;
  if (existingIdx >= 0) {
    const prev = automationStore.rules[existingIdx];
    automationStore.rules[existingIdx] = {
      ...prev,
      replyTemplate,
      keywords,
      matchMode: input.matchMode ?? prev.matchMode,
      messageType: input.messageType ?? prev.messageType,
      targetLabel: input.targetLabel !== undefined ? targetLabel : prev.targetLabel,
      status: typeof input.status === 'boolean' ? input.status : prev.status,
      updatedAt: nowIso,
    };
  } else {
    automationStore.rules.unshift({
      id: input.id || `auto-rule-${Date.now()}-${randomBytes(2).toString('hex')}`,
      replyTemplate,
      keywords,
      matchMode: input.matchMode ?? 'contains',
      messageType: input.messageType ?? 'Text',
      targetLabel,
      status: typeof input.status === 'boolean' ? input.status : true,
      hitCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function incrementAutomationRuleHit(id: string): void {
  const idx = automationStore.rules.findIndex((r) => r.id === id);
  if (idx >= 0) {
    automationStore.rules[idx] = {
      ...automationStore.rules[idx],
      hitCount: automationStore.rules[idx].hitCount + 1,
      updatedAt: new Date().toISOString(),
    };
    persistAutomationStore();
    broadcastRealtimeEvent('automation_updated', { snapshot: getAutomationSnapshot() });
  }
}

export function toggleAutomationRule(id: string): AutomationSnapshot {
  automationStore.rules = automationStore.rules.map((r) =>
    r.id === id ? { ...r, status: !r.status, updatedAt: new Date().toISOString() } : r,
  );
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function deleteAutomationRule(id: string): AutomationSnapshot {
  automationStore.rules = automationStore.rules.filter((r) => r.id !== id);
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function createScheduledMessage(input: {
  sendTo: string;
  sendToType?: 'manual' | 'label' | 'contact';
  sendToLabel?: string;
  messageTitle: string;
  messageBody: string;
  startTime: string;
  recurrence?: ScheduledRecurrence;
}): AutomationSnapshot {
  const nowIso = new Date().toISOString();
  const item: ScheduledMessageItem = {
    id: `sched-${Date.now()}-${randomBytes(2).toString('hex')}`,
    sendTo: input.sendTo.trim(),
    sendToType: input.sendToType ?? 'manual',
    sendToLabel: input.sendToLabel?.trim() || undefined,
    messageTitle: input.messageTitle.trim() || 'Jadwal Pesan OSN',
    messageBody: input.messageBody.trim(),
    startTime: input.startTime || nowIso,
    recurrence: input.recurrence ?? 'One-time',
    status: 'Pending',
    resultDetail: 'Menunggu waktu pengiriman terjadwal',
    sentCount: 0,
    failedCount: 0,
    lastExecutedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  if (!item.messageBody) throw new Error('Isi pesan terjadwal wajib diisi.');
  automationStore.schedules.unshift(item);
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function updateScheduledMessageExecution(
  id: string,
  patch: {
    status: ScheduledMessageStatus;
    resultDetail: string;
    sentCount?: number;
    failedCount?: number;
    nextStartTime?: string;
  },
): AutomationSnapshot {
  const nowIso = new Date().toISOString();
  automationStore.schedules = automationStore.schedules.map((s) =>
    s.id === id
      ? {
          ...s,
          status: patch.status,
          resultDetail: patch.resultDetail,
          sentCount: typeof patch.sentCount === 'number' ? s.sentCount + patch.sentCount : s.sentCount,
          failedCount:
            typeof patch.failedCount === 'number' ? s.failedCount + patch.failedCount : s.failedCount,
          startTime: patch.nextStartTime ?? s.startTime,
          lastExecutedAt: nowIso,
          updatedAt: nowIso,
        }
      : s,
  );
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function markScheduledMessageResend(id: string): AutomationSnapshot {
  const nowIso = new Date().toISOString();
  automationStore.schedules = automationStore.schedules.map((s) =>
    s.id === id
      ? {
          ...s,
          status: 'Resent',
          startTime: nowIso,
          resultDetail: 'Dijadwalkan ulang untuk segera dikirim',
          updatedAt: nowIso,
        }
      : s,
  );
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

export function deleteScheduledMessagesBulk(ids: string[]): AutomationSnapshot {
  const idSet = new Set(ids);
  automationStore.schedules = automationStore.schedules.filter((s) => !idSet.has(s.id));
  persistAutomationStore();
  const snap = getAutomationSnapshot();
  broadcastRealtimeEvent('automation_updated', { snapshot: snap });
  return snap;
}

// --- Broadcast Pesan Store ---

const BROADCAST_FILE = join(tmpdir(), 'osn-broadcasts-store.json');

const DEFAULT_BROADCAST_TEMPLATES: BroadcastTemplateItem[] = [
  {
    id: 'tpl-simulasi-pengingat',
    name: 'Pengingat Simulasi CBT OSN 2026',
    content:
      'Halo Bunda/Ayah 🙏😊✨\n\nMengingatkan dengan hangat agar Ananda segera mencoba *Simulasi Ujian CBT OSN 2026 (24/7)* di portal resmi *https://ujiancbt.ai.studio/* supaya lebih terbiasa sebelum Babak Penyisihan.\n\n1️⃣ Buka portal *https://ujiancbt.ai.studio/* lewat Chrome/Safari\n2️⃣ Pilih tab *Login Siswa* (tanpa token acak)\n3️⃣ Masukkan *Nama Lengkap Anak* & *Nomor WA Terdaftar* sesuai pendaftaran\n\nJika butuh bantuan pengecekan data Ananda atau kendala login apa pun, balas pesan ini kapan saja ya Bunda/Ayah! 🤗📘',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'tpl-closing-final',
    name: 'Undangan Aktivasi Tiket Babak Final',
    content:
      'Assalamu\'alaikum / Halo Bunda/Ayah hebat 🙏🎉\n\nTerima kasih sudah mendampingi Ananda sejauh ini! Untuk Ananda yang melanjutkan ke *Babak Final Nasional ATMA OSN 2026*, yuk segera aktivasi Tiket Final agar tercatat sebagai finalis resmi beserta hak *E-Sertifikat resmi ber-QR Code* & *OSN Playbook + Bank Soal Strategi Juara*.\n\n💳 Biaya resmi: *IDR 99.000* ke rekening *BCA 555-512-4926 A/N ATMA*\n📝 Konfirmasi bukti transfer: *https://forms.gle/rtYc4vscQ2vfKfpAA*\n\nSilakan balas chat ini jika Bunda/Ayah membutuhkan panduan aktivasi atau pengecekan status Ananda ya! 🌟🏆',
    createdAt: new Date().toISOString(),
  },
];

interface PersistedBroadcastStore {
  templates: BroadcastTemplateItem[];
  jobs: BroadcastJobRecord[];
  updatedAt: string;
}

function loadInitialBroadcastStore(): PersistedBroadcastStore {
  try {
    if (existsSync(BROADCAST_FILE)) {
      const parsed = JSON.parse(readFileSync(BROADCAST_FILE, 'utf8')) as Partial<PersistedBroadcastStore>;
      const rawTemplates =
        Array.isArray(parsed.templates) && parsed.templates.length > 0
          ? parsed.templates
          : [...DEFAULT_BROADCAST_TEMPLATES];
      const migratedTemplates = rawTemplates.map((tpl) => {
        if (tpl.id === 'tpl-simulasi-pengingat' && tpl.content.includes('Token Akses Ananda')) {
          return DEFAULT_BROADCAST_TEMPLATES[0];
        }
        if (tpl.id === 'tpl-closing-final' && !tpl.content.includes('555-512-4926')) {
          return DEFAULT_BROADCAST_TEMPLATES[1];
        }
        return tpl;
      });
      return {
        templates: migratedTemplates,
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs.slice(0, 40) : [],
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt broadcast cache
  }
  return {
    templates: [...DEFAULT_BROADCAST_TEMPLATES],
    jobs: [],
    updatedAt: new Date().toISOString(),
  };
}

const broadcastStore: PersistedBroadcastStore = loadInitialBroadcastStore();

function persistBroadcastStore(): void {
  broadcastStore.updatedAt = new Date().toISOString();
  try {
    writeFileSync(
      BROADCAST_FILE,
      JSON.stringify({ ...broadcastStore, jobs: broadcastStore.jobs.slice(0, 30) }, null, 2),
      'utf8',
    );
  } catch {
    // ignore disk errors
  }
}

export function getBroadcastSnapshot(groups: WaGroupWithMembers[] = []): BroadcastSnapshot {
  return {
    templates: broadcastStore.templates.map((t) => ({ ...t })),
    jobs: broadcastStore.jobs.map((j) => ({
      ...j,
      recipients: j.recipients.map((r) => ({ ...r })),
    })),
    groups,
    updatedAt: broadcastStore.updatedAt,
  };
}

export function saveBroadcastTemplate(name: string, content: string): BroadcastTemplateItem[] {
  const cleanName = name.trim();
  const cleanContent = content.trim();
  if (!cleanName || !cleanContent) {
    throw new Error('Nama dan isi templat pesan wajib diisi.');
  }
  const existingIdx = broadcastStore.templates.findIndex(
    (t) => t.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (existingIdx >= 0) {
    broadcastStore.templates[existingIdx] = {
      ...broadcastStore.templates[existingIdx],
      content: cleanContent,
    };
  } else {
    broadcastStore.templates.unshift({
      id: `tpl-${Date.now()}-${randomBytes(2).toString('hex')}`,
      name: cleanName,
      content: cleanContent,
      createdAt: new Date().toISOString(),
    });
  }
  persistBroadcastStore();
  broadcastRealtimeEvent('broadcast_updated', { snapshot: getBroadcastSnapshot() });
  return broadcastStore.templates.map((t) => ({ ...t }));
}

export function deleteBroadcastTemplate(id: string): BroadcastTemplateItem[] {
  broadcastStore.templates = broadcastStore.templates.filter((t) => t.id !== id);
  persistBroadcastStore();
  broadcastRealtimeEvent('broadcast_updated', { snapshot: getBroadcastSnapshot() });
  return broadcastStore.templates.map((t) => ({ ...t }));
}

export function createBroadcastJob(params: {
  title: string;
  targetMode: BroadcastTargetMode;
  messageTemplate: string;
  rewriteWithAi: boolean;
  includeAttachment: boolean;
  attachment: BroadcastAttachmentPayload | null;
  includeVoiceNote: boolean;
  voiceAudioName: string | null;
  voiceAudioMime: string | null;
  minIntervalSeconds: number;
  maxIntervalSeconds: number;
  targets: { target: string; label: string }[];
}): BroadcastJobRecord {
  const recipients: BroadcastRecipientResult[] = params.targets.map((t) => ({
    target: t.target,
    label: t.label,
    status: 'antrean',
    renderedMessage: params.messageTemplate,
    detail: 'Menunggu giliran pengiriman',
    sentAt: null,
  }));
  const job: BroadcastJobRecord = {
    id: `bc-${Date.now()}-${randomBytes(2).toString('hex')}`,
    title: params.title.trim() || `Broadcast ${new Date().toLocaleTimeString('id-ID')}`,
    targetMode: params.targetMode,
    messageTemplate: params.messageTemplate,
    rewriteWithAi: params.rewriteWithAi,
    includeAttachment: params.includeAttachment,
    attachment: params.attachment
      ? { ...params.attachment, dataUrl: undefined } // keep store lightweight on disk
      : null,
    includeVoiceNote: params.includeVoiceNote,
    voiceAudioName: params.voiceAudioName,
    voiceAudioMime: params.voiceAudioMime,
    minIntervalSeconds: Math.max(1, Math.min(300, params.minIntervalSeconds)),
    maxIntervalSeconds: Math.max(1, Math.min(300, params.maxIntervalSeconds)),
    status: 'berjalan',
    totalTargets: recipients.length,
    sentCount: 0,
    failedCount: 0,
    queuedCount: recipients.length,
    recipients,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
  broadcastStore.jobs.unshift(job);
  if (broadcastStore.jobs.length > 30) {
    broadcastStore.jobs.length = 30;
  }
  persistBroadcastStore();
  broadcastRealtimeEvent('broadcast_updated', { snapshot: getBroadcastSnapshot() });
  return job;
}

export function getBroadcastJobById(id: string): BroadcastJobRecord | undefined {
  return broadcastStore.jobs.find((j) => j.id === id);
}

export function updateBroadcastRecipientResult(
  jobId: string,
  target: string,
  update: {
    status: BroadcastRecipientResult['status'];
    renderedMessage: string;
    detail: string;
  },
): void {
  const job = broadcastStore.jobs.find((j) => j.id === jobId);
  if (!job) return;
  const rec = job.recipients.find((r) => r.target === target);
  if (!rec) return;
  rec.status = update.status;
  rec.renderedMessage = update.renderedMessage;
  rec.detail = update.detail;
  rec.sentAt = new Date().toISOString();

  job.sentCount = job.recipients.filter((r) => r.status === 'terkirim').length;
  job.failedCount = job.recipients.filter((r) => r.status === 'gagal').length;
  job.queuedCount = job.recipients.filter((r) => r.status === 'antrean').length;
  if (job.queuedCount === 0 && job.status === 'berjalan') {
    job.status = 'selesai';
    job.completedAt = new Date().toISOString();
  }
  persistBroadcastStore();
  broadcastRealtimeEvent('broadcast_updated', { snapshot: getBroadcastSnapshot() });
}

export function stopBroadcastJob(jobId: string): BroadcastSnapshot {
  const job = broadcastStore.jobs.find((j) => j.id === jobId);
  if (job && job.status === 'berjalan') {
    job.status = 'dihentikan';
    job.completedAt = new Date().toISOString();
    persistBroadcastStore();
    broadcastRealtimeEvent('broadcast_updated', { snapshot: getBroadcastSnapshot() });
  }
  return getBroadcastSnapshot();
}

export function deleteBroadcastJob(jobId: string): BroadcastSnapshot {
  broadcastStore.jobs = broadcastStore.jobs.filter((j) => j.id !== jobId);
  persistBroadcastStore();
  const snap = getBroadcastSnapshot();
  broadcastRealtimeEvent('broadcast_updated', { snapshot: snap });
  return snap;
}





