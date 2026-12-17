import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { desc, eq } from 'drizzle-orm';
import type { Response } from 'express';
import {
  assessChatAttentionFlag,
  buildCbtMasterHandoverBundle,
  buildChatHistoryLearningSnapshot,
  buildContactConversationMemoryBlock,
  buildRankedLeaderboard,
  buildSyncedScheduleSummary,
  calculatePracticeScore,
  canPinItem,
  computeAutoLabelsForContact,
  deBotifyWhatsAppReply,
  deduplicateLegacyParticipants,
  DEFAULT_SIMULASI_FOLLOWUP_MINUTES,
  DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES,
  detectFrustrationOrFailure,
  evaluateRegisteredSimulasiFollowUp,
  evaluateUnregisteredLeadFollowUp,
  extractParticipantVariables,
  findSyncedParticipant,
  formatLegacyFollowUpContactCode,
  formatOsnParticipantContactName,
  formatSyncedDatabaseContextForAi,
  formatWibLeadContactName,
  getWibDateKey,
  hasLeadOptedOut,
  hasParticipantCompletedRound,
  inferNextFunnelPhase,
  isScheduleInquiryText,
  isValidRegisteredParticipantForConfirmation,
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
  normalizeWaPhoneDigits,
  parseWhatsAppCommand,
  sanitizeExamDurationText,
  type ParsedManualWaRegistration,
  type RawLegacyParticipantInput,
} from '../app/core/osn-logic';
import {
  createOsnMenuAutomationRules,
  OSN_CORE_KNOWLEDGE_SUMMARY,
} from '../app/core/osn-knowledge';
import {
  buildOfficialOlympiadScheduleSummary,
  DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES,
  DEFAULT_OLYMPIAD_SCHEDULE,
  evaluateFinalistClosingFollowUp,
  FINAL_TICKET_GATEKEEPING_FORM_URL,
  hasParticipantClosedFinalTicket,
  hasParticipantCompletedFinalRound,
  isParticipantPassedPenyisihan,
  normalizeOlympiadScheduleConfig,
} from '../app/core/osn-schedule-and-finalist';
import legacyEvent2SeedData from '../data/legacy-participants-event2.json';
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
  type CbtHandoverPushResult,
  type CbtMasterHandoverBundle,
  type ChatAttentionFlag,
  type ChatHistoryLearningSnapshot,
  type CompetitionItem,
  type ContactLabelRecord,
  type DashboardSummary,
  type ExternalAppBridgeConfig,
  type ExternalDatabaseSnapshot,
  type FinalistClosingFollowUpRecord,
  type FinalistClosingFollowUpSnapshot,
  type LabelDefinition,
  type LabelsSnapshot,
  type LeadFollowUpRecord,
  type LeadFollowUpSnapshot,
  type LegacyFollowUpConfig,
  type LegacyFollowUpContact,
  type LegacyFollowUpImageAsset,
  type LegacyFollowUpLog,
  type LegacyFollowUpSnapshot,
  type LegacyFollowUpStatus,
  type ManualWaRegistrationRecord,
  type ManualWaRegistrationsSnapshot,
  type ManualWaRegistrationStatus,
  type MessageAnalyticsRecord,
  type NotificationLogItem,
  type OsnBidang,
  type OsnStage,
  type ParticipantConversationState,
  type PracticeQuestionItem,
  type RegisteredParticipantAutomationRecord,
  type RegisteredParticipantAutomationSnapshot,
  type SavedOsnContactRecord,
  type SavedOsnContactsSnapshot,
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
  type RealWaMessageItem,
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
  sopVersion: 'lkp-prestasi-v12-kb-m1-m5',
  botPersonaName: 'Naura',
  botRoleTitle: 'Admin Pendamping Orang Tua & Peserta ATMA OSN 2026',
  organizationName: 'LKP PRESTASI NUSANTARA',
  targetAudience: 'Ayah/Bunda orang tua/wali murid (ramah untuk yang awam teknologi)',
  personaTone: 'sabar_hangat_humble',
  primaryLanguage: 'id',
  emojiUsage: 'ekspresif',
  systemInstruction:
    'Anda adalah Naura, admin pendamping manusia dari LKP PRESTASI NUSANTARA (ATMA OSN 2026 — Izin Kemendikbudristek No. 421.9/127/DISDIK/2023, SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023, NPSN K9997632 — yang SUDAH TERKURASI RESMI oleh Puspresnas). Kuasai penuh Master Knowledge Base Versi 2.1 (Modul 01 Pendaftaran & Tiket Final + Modul 02 Exclusive Dokumen Resmi Puspresnas): (1) Kuota ujian resmi 2x PER SISWA PER MAPEL (Simulasi 24/7 gratis tidak potong kuota); (2) Tiket Babak Final tepat Rp 99.000 PER SISWA PER MAPEL ke satu-satunya rekening BCA 555-512-4926 A/N ATMA + WAJIB input NISN/NIS (4–20 karakter) & mapel sebelum closing; (3) Layanan opsional Exclusive Dokumen Resmi Puspresnas Rp 199.000 PER SISWA PER MAPEL khusus peserta AKTIF_LUNAS (Paket Lengkap 2 PDF bersih total 7 halaman: Surat Keterangan 2 hal. + Laporan Analisis Psikometri 5 hal. dikirim oleh Admin Pusat +6281234567890; di dashboard hanya Preview Layar ber-Anti-Screenshot Shield & Watermark; DILARANG overclaim pasti masuk sekolah negeri tanpa seleksi). Saat lead baru masuk: perkenalkan diri sebagai Naura, tanya Ayah/Bunda siapa & domisili mana, tanya data Ananda, berikan Menu 1–9, tawarkan daftar manual WA (otomatis label DAFTAR MANUAL WA) atau link https://ujiancbt.ai.studio/. Selalu sapa Ayah/Bunda (DILARANG panggil nama profil WA), akhiri dengan mengajak hubungi Naura kembali, JANGAN bocorkan link Google Drive Bonus jika belum AKTIF_LUNAS, dan PRIVASI MUTLAK: DILARANG menyebut durasi menit/waktu pengerjaan ujian (waktuDetik).',
  knowledgeBaseContext: OSN_CORE_KNOWLEDGE_SUMMARY,
  forbiddenTopics:
    'data waktu pengerjaan ujian siswa / durasi menit ujian (waktuDetik), klaim palsu pasti 100% diterima sekolah negeri tanpa seleksi (overclaim PPDB), meminta PIN/OTP/Password mobile banking, rekening pribadi selain BCA 555-512-4926 A/N ATMA, menjanjikan Juara 1/2/3 sebelum kurasi Admin, memberikan link download langsung Dokumen Exclusive Puspresnas (wajib via Admin Pusat), memanggil nama kontak/profil WA selain Ayah/Bunda, membagikan link Google Drive Bonus kepada peserta TERKUNCI/belum daftar, mengarang data di luar cross-check https://ujiancbt.ai.studio/ & Master Knowledge Base v2.1, kunci jawaban ujian aktif, SARA',
  fallbackReplyText:
    'Halo Ayah/Bunda ☺️ Perkenalkan, saya *Naura* dari layanan pendampingan *ATMA OSN 2026* (yang sudah terkurasi resmi Puspresnas).\n\nBoleh *Naura* tahu dengan Ayah/Bunda siapa dan sedang berdomisili di daerah mana saat ini? Untuk pendaftaran maupun masuk ruang ujian, Ayah/Bunda bisa akses portal resmi https://ujiancbt.ai.studio/ atau kirim data Ananda melalui format pendaftaran manual di chat ini agar *Naura* bantu proseskan (otomatis tertandai label *DAFTAR MANUAL WA*).\n\nApabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️',
  registrationPortalUrl: 'https://ujiancbt.ai.studio/',
  finalRegistrationUrl: FINAL_TICKET_GATEKEEPING_FORM_URL,
  olympiadSchedule: { ...DEFAULT_OLYMPIAD_SCHEDULE },
  autoFinalistClosingFollowUpEnabled: true,
  finalistFollowUpDelaysMinutes: [...DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES],
  oneStepAtATime: false,
  visualAssistanceEnabled: true,
  nonHallucinationGuard: true,
  frustrationDetectionEnabled: true,
  frustrationThreshold: 5,
  enableStateTracking: true,
  autoFollowupScheduleEnabled: false,
  autoLeadFollowUpEnabled: true,
  leadFollowUpDelaysMinutes: [...DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES],
  autoSaveFormattedContactsEnabled: true,
  autoRegistrationConfirmEnabled: true,
  autoSimulasiFollowUpEnabled: true,
  simulasiFollowUpDelaysMinutes: [...DEFAULT_SIMULASI_FOLLOWUP_MINUTES],
  followupH2Template:
    'Halo Ayah/Bunda 🙏😊\n\nMengingatkan dengan hangat bahwa 2 hari lagi Penyisihan OSN dimulai! Jika Ananda *[Variabel_Siswa]* belum mencoba Ujian Simulasi gratis 24/7, yuk luangkan waktu sebentar di {{link_pendaftaran}}.\n\nLogin sangat mudah cukup pakai *Nama Lengkap Anak* & *No. WA Terdaftar* agar Ananda makin nyaman dan percaya diri saat hari ujian nanti! 💪🏆❤️',
  followupDayHTemplate:
    '⚠️ Semangat pagi Ayah/Bunda! Penyisihan OSN *BERLANGSUNG HARI INI* 🚀🏆\n\nYuk dampingi Ananda *[Variabel_Siswa]* login di {{link_pendaftaran}} pakai *Nama Lengkap Anak* & *No. WA Terdaftar* (ID Arsip: *[Variabel_ID]*).\n\nApabila ada kendala sekecil apa pun langsung balas di sini ya Ayah/Bunda, siap Naura pandu sampai tuntas! 🙏😊',
  closingFinalTemplate:
    `Alhamdulillah SELAMAT Ayah/Bunda! 🏆🎉\n\nAnanda *[Variabel_Siswa]* dinyatakan *LULUS* ke *BABAK FINAL NASIONAL*! 🌟❤️\n\nSilakan aktivasi Tiket Final (*Rp 99.000 per siswa per mapel* ke satu-satunya rekening resmi *BCA 555-512-4926 A/N ATMA*), WAJIB input *NISN / Nomor Induk Siswa (4–20 karakter)*, lalu konfirmasi *Registrasi Payment & Final Ticket Gatekeeping OSN* melalui link formulir resmi: ${FINAL_TICKET_GATEKEEPING_FORM_URL} agar akses Babak Final (kuota 2x/mapel), peluang Juara 1/2/3 Nasional (Piala & Medali), E-Sertifikat Ber-QR terkurasi Puspresnas, 2 Bonus Eksklusif Gratis (OSN Playbook Rp 1 Juta & Bank Soal Strategi Juara), serta Preview Dokumen Puspresnas segera terbuka! 💪🚀`,
  thinkingLevel: 'MEDIUM',
  responseStyle: 'komunikatif',
  maxContextMessages: 8,
  maxReplyChars: 1500,
  cooldownSecondsPerUser: 0,
  humanHandoffKeywords: 'bicara manusia, operator manusia, minta cs manusia, sambungkan ke operator',
  sendTypingPresence: true,
  markMessagesAsRead: true,
  workingHoursEnabled: false,
  workingHoursStart: '07:00',
  workingHoursEnd: '21:00',
  outsideHoursMode: 'tetap_balas_ai',
  outsideHoursMessage:
    'Halo Ayah/Bunda 🙏😊 Saya *Naura* dari LKP Prestasi Nusantara (*ATMA OSN 2026* terkurasi Puspresnas). Silakan tuliskan pertanyaan Ayah/Bunda di sini — insyaAllah tetap langsung Naura bantu panduan & pengecekan database terbaru di https://ujiancbt.ai.studio/.\n\nApabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️',
  replyInPrivate: true,
  replyInGroups: true,
  groupTriggerPrefixOnly: true,
  groupPrefix: '!osn',
  analyzeIncomingImages: true,
  autoDownloadMediaPreviews: true,
  welcomeMessageEnabled: true,
  welcomeMessageText:
    'Halo Ayah/Bunda ☺️ Perkenalkan, saya *Naura* dari tim pendamping *ATMA OSN 2026* bersama LKP Prestasi Nusantara (sudah terkurasi resmi Puspresnas) ✨🏆. Boleh *Naura* tahu dengan Ayah/Bunda siapa & dari daerah mana? Ketik "menu" / "0" untuk melihat Menu 1–9, atau langsung cerita aja pertanyaan Ayah/Bunda seputar OSN di sini.\n\nApabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️',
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
      if (parsed.sopVersion === 'lkp-prestasi-v12-kb-m1-m5') {
        return {
          ...DEFAULT_WORKFLOW_CONFIG,
          ...parsed,
          autoLeadFollowUpEnabled:
            typeof parsed.autoLeadFollowUpEnabled === 'boolean'
              ? parsed.autoLeadFollowUpEnabled
              : true,
          leadFollowUpDelaysMinutes: Array.isArray(parsed.leadFollowUpDelaysMinutes)
            ? parsed.leadFollowUpDelaysMinutes
            : DEFAULT_WORKFLOW_CONFIG.leadFollowUpDelaysMinutes,
          autoSaveFormattedContactsEnabled:
            typeof parsed.autoSaveFormattedContactsEnabled === 'boolean'
              ? parsed.autoSaveFormattedContactsEnabled
              : true,
          autoRegistrationConfirmEnabled:
            typeof parsed.autoRegistrationConfirmEnabled === 'boolean'
              ? parsed.autoRegistrationConfirmEnabled
              : true,
          autoSimulasiFollowUpEnabled:
            typeof parsed.autoSimulasiFollowUpEnabled === 'boolean'
              ? parsed.autoSimulasiFollowUpEnabled
              : true,
          simulasiFollowUpDelaysMinutes: Array.isArray(parsed.simulasiFollowUpDelaysMinutes)
            ? parsed.simulasiFollowUpDelaysMinutes
            : DEFAULT_WORKFLOW_CONFIG.simulasiFollowUpDelaysMinutes,
          olympiadSchedule: normalizeOlympiadScheduleConfig(parsed.olympiadSchedule),
          autoFinalistClosingFollowUpEnabled:
            typeof parsed.autoFinalistClosingFollowUpEnabled === 'boolean'
              ? parsed.autoFinalistClosingFollowUpEnabled
              : true,
          finalistFollowUpDelaysMinutes: Array.isArray(parsed.finalistFollowUpDelaysMinutes)
            ? parsed.finalistFollowUpDelaysMinutes
            : DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES,
          finalRegistrationUrl:
            parsed.finalRegistrationUrl?.trim() === 'https://forms.gle/rtYc4vscQ2vfKfpAA' ||
            !parsed.finalRegistrationUrl?.trim()
              ? FINAL_TICKET_GATEKEEPING_FORM_URL
              : parsed.finalRegistrationUrl.trim(),
          rules: Array.isArray(parsed.rules) ? parsed.rules : DEFAULT_WORKFLOW_CONFIG.rules,
          contactFilterList: Array.isArray(parsed.contactFilterList)
            ? parsed.contactFilterList
            : [],
        };
      }
      if (
        parsed.sopVersion === 'lkp-prestasi-v11-kb-2.1' ||
        parsed.sopVersion === 'lkp-prestasi-v10' ||
        parsed.sopVersion === 'lkp-prestasi-v9' ||
        parsed.sopVersion === 'lkp-prestasi-v8' ||
        parsed.sopVersion === 'lkp-prestasi-v7' ||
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
          sopVersion: 'lkp-prestasi-v12-kb-m1-m5',
          botPersonaName: 'Naura',
          botRoleTitle: DEFAULT_WORKFLOW_CONFIG.botRoleTitle,
          personaTone: 'sabar_hangat_humble',
          responseStyle: 'komunikatif',
          maxContextMessages: 8,
          maxReplyChars: Math.max(1500, parsed.maxReplyChars ?? 1500),
          autoLeadFollowUpEnabled:
            typeof parsed.autoLeadFollowUpEnabled === 'boolean'
              ? parsed.autoLeadFollowUpEnabled
              : true,
          leadFollowUpDelaysMinutes: DEFAULT_WORKFLOW_CONFIG.leadFollowUpDelaysMinutes,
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
    olympiadSchedule: normalizeOlympiadScheduleConfig(workflowConfigState.olympiadSchedule),
    autoFinalistClosingFollowUpEnabled:
      workflowConfigState.autoFinalistClosingFollowUpEnabled !== false,
    finalistFollowUpDelaysMinutes: Array.isArray(workflowConfigState.finalistFollowUpDelaysMinutes)
      ? [...workflowConfigState.finalistFollowUpDelaysMinutes]
      : [...DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES],
    rules: workflowConfigState.rules.map((r) => ({ ...r })),
    contactFilterList: [...workflowConfigState.contactFilterList],
  };
}

export function updateBotWorkflowConfig(
  patch: Partial<BotAiWorkflowConfig>,
): BotAiWorkflowConfig {
  const nextSchedule = patch.olympiadSchedule
    ? {
        ...normalizeOlympiadScheduleConfig({
          ...workflowConfigState.olympiadSchedule,
          ...patch.olympiadSchedule,
        }),
        updatedAt: new Date().toISOString(),
      }
    : normalizeOlympiadScheduleConfig(workflowConfigState.olympiadSchedule);

  workflowConfigState = {
    ...workflowConfigState,
    ...patch,
    olympiadSchedule: nextSchedule,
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
    let dbSnapshot = getExternalBridgeSnapshot();
    let sourceUrl = 'https://ujiancbt.ai.studio/';
    try {
      const bridgeMod = await import('../server/external-bridge.js');
      const checked = await bridgeMod.crossCheckExternalCbtDataNow({
        maxAgeMs: 15_000,
        force: !buildSyncedScheduleSummary(dbSnapshot.infoItems).hasSyncedDates,
        timeoutMs: 3600,
      });
      dbSnapshot = checked.snapshot;
      sourceUrl = checked.sourceUrl;
    } catch {
      // keep cached external snapshot
    }
    const syncedSched = buildOfficialOlympiadScheduleSummary(
      getBotWorkflowConfig().olympiadSchedule,
      dbSnapshot.infoItems,
      sourceUrl,
    );
    if (syncedSched.hasSyncedDates) {
      replyText = deBotifyWhatsAppReply(
        `Halo Ayah/Bunda ☺️ Berikut jadwal resmi pelaksanaan ATMA OSN 2026 terbaru:\n\n${syncedSched.formattedBlock}\n\nApabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️`,
        'Naura',
      );
      thinkingSummary = syncedSched.isAdminConfigured
        ? 'Jadwal resmi diambil langsung dari pengaturan jadwal panitia.'
        : `Jadwal tersinkron live dari ${sourceUrl}.`;
    } else {
      const list = summary.competitions
        .slice(0, 4)
        .map((c) => `• ${c.title} (${c.stage}) — ${c.eventDate} · ${c.status}`)
        .join('\n');
      replyText = deBotifyWhatsAppReply(
        `Halo Ayah/Bunda ☺️ Berikut info jadwal kompetisi OSN terkini:\n\n${list}\n\nUntuk tanggal terbaru yang selalu ter-update live, Ayah/Bunda juga bisa cek langsung di https://ujiancbt.ai.studio/ ya ☺️`,
        'Naura',
      );
      thinkingSummary = `${summary.competitions.length} jadwal kompetisi disinkronkan.`;
    }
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
      const askingSched = isScheduleInquiryText(parsed.argument);
      const checked = await bridgeMod.crossCheckExternalCbtDataNow({
        maxAgeMs: 12_000,
        force: askingSched && !buildSyncedScheduleSummary(dbSnapshot.infoItems).hasSyncedDates,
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
    const syncedSched = buildOfficialOlympiadScheduleSummary(
      wf.olympiadSchedule,
      dbSnapshot.infoItems,
      crossCheckMeta.sourceUrl,
    );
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

    let aiStatusTag: { color: 'none' | 'yellow' | 'red'; reason: string } | null = null;
    let aiFailed = false;

    try {
      const chatLearnCtx = getChatHistoryPromptContextForPhone(input.phoneNumber || '');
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
        syncedScheduleBlock: syncedSched.hasSyncedDates ? syncedSched.formattedBlock : undefined,
        learnedChatKnowledgeBlock: chatLearnCtx.learnedKnowledgeBlock || undefined,
        contactConversationMemoryBlock: chatLearnCtx.contactMemoryBlock || undefined,
        recentBotReplies,
      });
      replyText = deBotifyWhatsAppReply(aiResult.answer, wf.botPersonaName || 'Naura');
      aiStatusTag = aiResult.aiStatusTag;
      thinkingSummary = `${aiResult.thinkingMode === 'deep' ? 'Berpikir Dalam' : 'Berpikir Cepat'} · ${crossCheckMeta.sourceUrl} · ${aiResult.modelUsed}`;
    } catch {
      aiFailed = true;
      const matchedSummary = matchedParticipant
        ? `• *Nama*: ${matchedParticipant.namaSiswa} (${matchedParticipant.jenjangKelas})\n• *Token / ID*: *${matchedParticipant.idPeserta}*\n• *Status*: ${matchedParticipant.statusPendaftaran} · ${matchedParticipant.statusSimulasi}`
        : null;
      replyText = deBotifyWhatsAppReply(
        buildNonSurrenderFallbackReply({
          query: parsed.argument,
          senderName: 'Bunda/Ayah',
          portalUrl: wf.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
          matchedParticipantSummary: matchedSummary,
          recentBotReplies,
          syncedScheduleBlock: syncedSched.hasSyncedDates ? syncedSched.formattedBlock : undefined,
        }),
        wf.botPersonaName || 'Naura',
      );
      thinkingSummary = `Respon Solutif Tervalidasi ${crossCheckMeta.sourceUrl}`;
    }

    const assessedFlag = assessChatAttentionFlag({
      inboundText: parsed.argument,
      aiStatusTag,
      aiFailed,
    });
    if (assessedFlag && input.phoneNumber) {
      const existingFlag = simChatMetaState.chatFlagsByPhone?.[input.phoneNumber];
      if (!(existingFlag?.color === 'red' && assessedFlag.color === 'yellow')) {
        setSimChatAttentionFlag(input.phoneNumber, assessedFlag);
      }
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
  syncSavedContactsAndRegisteredAutomation(externalBridgeState.participants);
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
    chatFlagsByPhone: {},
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
        chatFlagsByPhone:
          parsed.chatFlagsByPhone && typeof parsed.chatFlagsByPhone === 'object'
            ? parsed.chatFlagsByPhone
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
    chatFlagsByPhone: { ...(simChatMetaState.chatFlagsByPhone ?? {}) },
    updatedAt: simChatMetaState.updatedAt,
  };
}

export function setSimChatAttentionFlag(
  phoneNumber: string,
  flag: ChatAttentionFlag | null,
): SimChatMetaSnapshot {
  const target = phoneNumber.trim();
  if (!target) {
    throw new Error('Nomor chat simulasi wajib diisi.');
  }
  if (!simChatMetaState.chatFlagsByPhone) {
    simChatMetaState.chatFlagsByPhone = {};
  }
  if (!flag || flag.color === 'none') {
    delete simChatMetaState.chatFlagsByPhone[target];
  } else {
    simChatMetaState.chatFlagsByPhone[target] = flag;
  }
  persistSimChatMeta();
  const snapshot = getSimChatMeta();
  broadcastRealtimeEvent('sim_chat_meta_updated', { simChatMeta: snapshot });
  return snapshot;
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
  if (simChatMetaState.chatFlagsByPhone) {
    delete simChatMetaState.chatFlagsByPhone[target];
  }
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
  'DAFTAR MANUAL WA': {
    color: '#4F46E5',
    description: 'Peserta mengirim format pendaftaran manual melalui chat WhatsApp',
  },
  'LEAD LAMA BUTUH FU': {
    color: '#D97706',
    description: 'Peserta dari database OSN sebelumnya yang belum mendaftar di season terbaru',
  },
  'BUTUH PENANGANAN ADMIN': {
    color: '#DC2626',
    description: 'Peserta/lead menyampaikan komplain pembayaran, piala, atau kendala season sebelumnya',
  },
};

// Early-initialized lookup map for Legacy Follow-Up contacts so recomputeAllAutoLabels has zero TDZ issues
const legacyFollowUpContactsByPhone = new Map<string, LegacyFollowUpContact>();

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
  for (const legacy of legacyFollowUpContactsByPhone.values()) {
    if (legacy.phoneDigits) candidateKeys.add(legacy.phoneDigits);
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
    const legacy = legacyFollowUpContactsByPhone.get(key) ?? null;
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
      hasInboundChat: Boolean(st || hint?.hasInboundChat || prev || legacy),
      manualLabels: manual,
      isManualWaRegistered: Boolean(
        st?.isManualWaRegistered ||
          prev?.autoLabels?.includes('DAFTAR MANUAL WA') ||
          prev?.labels?.includes('DAFTAR MANUAL WA'),
      ),
      isLegacyLead: Boolean(legacy || st?.isLegacyLead),
      needsAdminHandling: Boolean(
        st?.needsAdminHandling ||
          legacy?.status === 'complaint_admin' ||
          prev?.autoLabels?.includes('BUTUH PENANGANAN ADMIN') ||
          prev?.labels?.includes('BUTUH PENANGANAN ADMIN'),
      ),
    });
    const activeAuto = computed.autoLabels.filter((lbl) => !suppressed.has(lbl));
    const merged = Array.from(new Set([...activeAuto, ...manual]));

    if (legacy) {
      legacy.labels = merged;
    }

    labelsStore.contactsByKey[key] = {
      key,
      phoneDigits: key.replace(/\D/g, ''),
      displayPhone:
        matched?.nomorWa ||
        hint?.phoneNumber ||
        legacy?.displayPhone ||
        prev?.displayPhone ||
        (key.startsWith('62') ? `+${key}` : key),
      jid:
        hint?.jidOrPhone ||
        st?.jidOrPhone ||
        legacy?.jid ||
        prev?.jid ||
        (key.includes('@') ? key : `${key}@s.whatsapp.net`),
      participantName: 'Bunda/Ayah',
      namaSiswa: matched?.namaSiswa || st?.namaSiswa || legacy?.namaAnak || prev?.namaSiswa || '-',
      bidang: matched?.bidang || legacy?.mapel || prev?.bidang || 'OSN',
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

export function markContactManualWaRegistered(params: {
  jidOrPhone: string;
  phoneNumber?: string;
  manualReg: ParsedManualWaRegistration;
}): LabelsSnapshot {
  const jidOrPhone = params.jidOrPhone.trim();
  const key = resolveLabelContactKey(params.phoneNumber || jidOrPhone);
  const existing =
    participantStateMap.get(jidOrPhone) ||
    (key ? Array.from(participantStateMap.values()).find((s) => resolveLabelContactKey(s.jidOrPhone) === key) : undefined);

  const stateKey = existing?.jidOrPhone || jidOrPhone || key;
  if (stateKey) {
    const updated: ParticipantConversationState = {
      jidOrPhone: stateKey,
      senderName: 'Bunda/Ayah',
      namaWali: params.manualReg.namaWali || existing?.namaWali || 'Bunda/Ayah',
      namaSiswa: params.manualReg.namaSiswa || existing?.namaSiswa || '',
      jenjangKelas: params.manualReg.jenjangKelas || existing?.jenjangKelas || '',
      idPeserta: existing?.idPeserta || '',
      phase: existing?.phase || 'prospek_iklan',
      failedAttempts: existing?.failedAttempts ?? 0,
      isManualWaRegistered: true,
      manualRegistrationData: {
        namaSiswa: params.manualReg.namaSiswa,
        sekolah: params.manualReg.sekolah,
        jenjangKelas: params.manualReg.jenjangKelas,
        mapel: params.manualReg.mapel,
        namaWali: params.manualReg.namaWali,
        domisili: params.manualReg.domisili,
        nomorWa: params.manualReg.nomorWa,
        submittedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    };
    participantStateMap.set(stateKey, updated);
    persistParticipantStates();
    broadcastRealtimeEvent('participant_states_updated', {
      states: getParticipantStates(),
    });
  }

  // Otomatis catat ke dalam daftar Pendaftaran Manual WA
  upsertManualWaRegistration({
    jidOrPhone: stateKey || jidOrPhone,
    phoneNumber: params.manualReg.nomorWa || params.phoneNumber || (key.startsWith('62') ? `+${key}` : key),
    namaAnak: params.manualReg.namaSiswa || existing?.namaSiswa || '-',
    namaWali: params.manualReg.namaWali || existing?.namaWali || 'Ayah/Bunda',
    sekolah: params.manualReg.sekolah || '-',
    jenjangKelas: params.manualReg.jenjangKelas || existing?.jenjangKelas || '-',
    mapel: params.manualReg.mapel || 'OSN',
    alamat: params.manualReg.domisili || '-',
    source: 'wa_auto',
  });

  return recomputeAllAutoLabels([
    {
      jidOrPhone: stateKey || jidOrPhone,
      phoneNumber: params.phoneNumber || (key.startsWith('62') ? `+${key}` : key),
      hasInboundChat: true,
    },
  ]);
}

export function markContactNeedsAdminHandling(params: {
  jidOrPhone: string;
  phoneNumber?: string;
  reason: string;
}): LabelsSnapshot {
  const jidOrPhone = params.jidOrPhone.trim();
  const key = resolveLabelContactKey(params.phoneNumber || jidOrPhone);
  const existing =
    participantStateMap.get(jidOrPhone) ||
    (key ? Array.from(participantStateMap.values()).find((s) => resolveLabelContactKey(s.jidOrPhone) === key) : undefined);

  const nowIso = new Date().toISOString();
  const stateKey = existing?.jidOrPhone || jidOrPhone || key;
  if (stateKey) {
    const updated: ParticipantConversationState = {
      jidOrPhone: stateKey,
      senderName: 'Bunda/Ayah',
      namaWali: existing?.namaWali || 'Bunda/Ayah',
      namaSiswa: existing?.namaSiswa || '',
      jenjangKelas: existing?.jenjangKelas || '',
      idPeserta: existing?.idPeserta || '',
      phase: existing?.phase || 'prospek_iklan',
      failedAttempts: existing?.failedAttempts ?? 0,
      isManualWaRegistered: existing?.isManualWaRegistered,
      manualRegistrationData: existing?.manualRegistrationData ?? null,
      isLegacyLead: existing?.isLegacyLead || legacyFollowUpContactsByPhone.has(key),
      legacyContactCode: existing?.legacyContactCode || legacyFollowUpContactsByPhone.get(key)?.contactCode,
      needsAdminHandling: true,
      adminComplaintReason: params.reason,
      updatedAt: nowIso,
    };
    participantStateMap.set(stateKey, updated);
    persistParticipantStates();
    broadcastRealtimeEvent('participant_states_updated', {
      states: getParticipantStates(),
    });
  }

  // Jika kontak termasuk database lead lama, hentikan follow-up otomatis & tandai komplain_admin
  const legacyContact = key ? legacyFollowUpContactsByPhone.get(key) : undefined;
  if (legacyContact) {
    legacyContact.status = 'complaint_admin';
    legacyContact.complaintReason = params.reason;
    legacyContact.updatedAt = nowIso;
    if (!legacyContact.labels.includes('BUTUH PENANGANAN ADMIN')) {
      legacyContact.labels = Array.from(new Set([...legacyContact.labels, 'BUTUH PENANGANAN ADMIN']));
    }
    appendLegacyFollowUpLogInternal({
      contactId: legacyContact.id,
      contactCode: legacyContact.contactCode,
      phoneNumber: legacyContact.displayPhone,
      namaAnak: legacyContact.namaAnak,
      captionPreview: params.reason,
      imageName: null,
      status: 'komplain_admin',
      detail: 'Komplain terdeteksi — AI mengirim permintaan maaf restrukturisasi & label BUTUH PENANGANAN ADMIN diterapkan.',
    });
    persistLegacyFollowUpStore();
    broadcastRealtimeEvent('legacy_followup_updated', {
      snapshot: getLegacyFollowUpSnapshot(false),
    });
  }

  return recomputeAllAutoLabels([
    {
      jidOrPhone: stateKey || jidOrPhone,
      phoneNumber: params.phoneNumber || (key.startsWith('62') ? `+${key}` : key),
      hasInboundChat: true,
    },
  ]);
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
      const menu0 = existingRules.find((r) => r.id === 'osn-menu-0');
      const menu1 = existingRules.find((r) => r.id === 'osn-menu-1');
      const menu4 = existingRules.find((r) => r.id === 'osn-menu-4');
      const menu5 = existingRules.find((r) => r.id === 'osn-menu-5');
      const menu6 = existingRules.find((r) => r.id === 'osn-menu-6');
      const hasKb21Updates =
        Boolean(menu1?.replyTemplate.includes('PER SISWA PER MAPEL')) &&
        Boolean(menu1?.replyTemplate.includes('chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2')) &&
        Boolean(menu4?.replyTemplate.includes('Mismatch Helper')) &&
        Boolean(menu4?.replyTemplate.includes('2x PER SISWA PER MAPEL')) &&
        Boolean(menu5?.replyTemplate.includes('terkurasi secara resmi')) &&
        Boolean(menu5?.replyTemplate.includes('Rp 199.000')) &&
        Boolean(menu6?.replyTemplate.includes('NISN')) &&
        Boolean(menu6?.replyTemplate.includes('Rp 199.000')) &&
        Boolean(menu0?.replyTemplate.includes('saya *Naura*')) &&
        Boolean(menu0?.replyTemplate.includes('FORMAT PENDAFTARAN MANUAL OSN 2026'));

      if (hasAllOfficialMenus && hasKb21Updates) {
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
  senderSessionIds?: string[];
  senderSummary?: string | null;
  targets: { target: string; label: string }[];
}): BroadcastJobRecord {
  const recipients: BroadcastRecipientResult[] = params.targets.map((t) => ({
    target: t.target,
    label: t.label,
    status: 'antrean',
    renderedMessage: params.messageTemplate,
    detail: 'Menunggu giliran pengiriman',
    sentAt: null,
    senderSessionId: null,
    senderLabel: null,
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
    senderSessionIds: params.senderSessionIds ? [...params.senderSessionIds] : undefined,
    senderSummary: params.senderSummary ?? null,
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
    senderSessionId?: string | null;
    senderLabel?: string | null;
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
  if (update.senderSessionId !== undefined) {
    rec.senderSessionId = update.senderSessionId;
  }
  if (update.senderLabel !== undefined) {
    rec.senderLabel = update.senderLabel;
  }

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

// --- Unregistered Lead Auto Follow-Up Store ---

const WA_SESSION_DATA_DIR = join(process.cwd(), '.wa-session');
const LEAD_FOLLOWUP_FILE = join(WA_SESSION_DATA_DIR, 'osn-lead-followups.json');

const leadFollowUpMap = new Map<string, LeadFollowUpRecord>();

function ensureLeadSessionDir(): void {
  if (!existsSync(WA_SESSION_DATA_DIR)) {
    mkdirSync(WA_SESSION_DATA_DIR, { recursive: true });
  }
}

function loadInitialLeadFollowUps(): void {
  try {
    if (existsSync(LEAD_FOLLOWUP_FILE)) {
      const parsed = JSON.parse(readFileSync(LEAD_FOLLOWUP_FILE, 'utf8')) as LeadFollowUpRecord[];
      if (Array.isArray(parsed)) {
        for (const rec of parsed) {
          if (rec?.jid) {
            leadFollowUpMap.set(rec.jid, rec);
          }
        }
      }
    }
  } catch {
    // ignore corrupt follow-up file
  }
}

loadInitialLeadFollowUps();

function persistLeadFollowUps(): void {
  try {
    ensureLeadSessionDir();
    const list = Array.from(leadFollowUpMap.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 300);
    writeFileSync(LEAD_FOLLOWUP_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getLeadFollowUpSnapshot(
  enabled = workflowConfigState.autoLeadFollowUpEnabled !== false,
): LeadFollowUpSnapshot {
  const records = Array.from(leadFollowUpMap.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  return {
    enabled,
    records,
    activeCount: records.filter((r) => r.status === 'active').length,
    registeredCount: records.filter((r) => r.status === 'registered').length,
    completedCount: records.filter((r) => r.status === 'completed').length,
    updatedAt: new Date().toISOString(),
  };
}

function broadcastLeadFollowUpUpdate(): void {
  broadcastRealtimeEvent('lead_followups_updated', {
    snapshot: getLeadFollowUpSnapshot(),
  });
}

export function recordLeadInboundForFollowUp(params: {
  jid: string;
  displayPhone?: string;
  rawText?: string;
  isRegisteredInCbt: boolean;
  lastOutboundAt?: string | null;
}): LeadFollowUpRecord | null {
  const jid = params.jid.trim();
  if (!jid || jid.endsWith('@g.us') || jid.endsWith('@newsletter') || jid === 'status@broadcast') {
    return null;
  }
  const nowIso = new Date().toISOString();
  const phoneDigits = normalizeWaPhoneDigits(params.displayPhone || jid);
  const displayPhone = params.displayPhone?.trim() || (phoneDigits ? `+${phoneDigits}` : jid);
  const existing = leadFollowUpMap.get(jid);
  const delays =
    workflowConfigState.leadFollowUpDelaysMinutes &&
    workflowConfigState.leadFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.leadFollowUpDelaysMinutes
      : DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES;

  const optedOut = hasLeadOptedOut(params.rawText ?? '');
  let nextStatus: LeadFollowUpRecord['status'] = existing?.status ?? 'active';
  let stoppedReason: string | null | undefined = existing?.stoppedReason ?? null;

  if (params.isRegisteredInCbt) {
    nextStatus = 'registered';
    stoppedReason = 'Peserta sudah terdaftar di database CBT OSN';
  } else if (optedOut) {
    nextStatus = 'opted_out';
    stoppedReason = 'Wali meminta berhenti follow-up';
  } else if (existing?.status === 'completed') {
    // Re-engaging lead who is still unregistered restarts follow-up cycle politely from step 0
    nextStatus = 'active';
    stoppedReason = null;
  } else if (existing?.status === 'paused') {
    nextStatus = 'paused';
  } else {
    nextStatus = 'active';
    stoppedReason = null;
  }

  const nextStep =
    existing?.status === 'completed' && !params.isRegisteredInCbt && !optedOut
      ? 0
      : (existing?.followUpStep ?? 0);

  const delayMins = Math.max(1, delays[Math.min(nextStep, delays.length - 1)] ?? 90);
  const nextDueAt =
    nextStatus === 'active'
      ? new Date(Date.now() + delayMins * 60_000).toISOString()
      : null;

  const record: LeadFollowUpRecord = {
    jid,
    phoneDigits,
    displayPhone,
    firstInboundAt: existing?.firstInboundAt || nowIso,
    lastInboundAt: nowIso,
    lastFollowUpAt: existing?.lastFollowUpAt ?? null,
    lastOutboundAt: params.lastOutboundAt ?? existing?.lastOutboundAt ?? nowIso,
    followUpStep: nextStep,
    nextDueAt,
    status: nextStatus,
    stoppedReason,
    lastQuerySnippet: (params.rawText || existing?.lastQuerySnippet || '').slice(0, 140),
    updatedAt: nowIso,
  };

  leadFollowUpMap.set(jid, record);
  persistLeadFollowUps();
  broadcastLeadFollowUpUpdate();
  return record;
}

export function markLeadOutboundInteraction(jid: string, outboundIso = new Date().toISOString()): void {
  const existing = leadFollowUpMap.get(jid);
  if (!existing) return;
  existing.lastOutboundAt = outboundIso;
  existing.updatedAt = outboundIso;
  leadFollowUpMap.set(jid, existing);
  persistLeadFollowUps();
}

export function syncLeadFollowUpsWithCbtDb(
  participants: SyncedParticipantRecord[],
): LeadFollowUpSnapshot {
  let changed = false;
  const nowIso = new Date().toISOString();
  const enabled = workflowConfigState.autoLeadFollowUpEnabled !== false;
  const delays =
    workflowConfigState.leadFollowUpDelaysMinutes &&
    workflowConfigState.leadFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.leadFollowUpDelaysMinutes
      : DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES;

  for (const [jid, rec] of leadFollowUpMap.entries()) {
    const matched = findSyncedParticipant(participants, {
      jidOrPhone: rec.displayPhone || jid,
    });
    if (matched && rec.status !== 'registered') {
      leadFollowUpMap.set(jid, {
        ...rec,
        status: 'registered',
        stoppedReason: `Sudah terdaftar (${matched.idPeserta} · ${matched.namaSiswa})`,
        nextDueAt: null,
        updatedAt: nowIso,
      });
      changed = true;
    } else if (!matched && rec.status === 'active') {
      const ev = evaluateUnregisteredLeadFollowUp({
        record: rec,
        isRegisteredInCbt: false,
        nowMs: Date.now(),
        autoLeadFollowUpEnabled: enabled,
        delaysMinutes: delays,
      });
      if (ev.nextStatus !== rec.status || ev.nextDueAt !== rec.nextDueAt) {
        leadFollowUpMap.set(jid, {
          ...rec,
          status: ev.nextStatus,
          stoppedReason: ev.stopReason ?? rec.stoppedReason,
          nextDueAt: ev.nextDueAt,
        });
        changed = true;
      }
    }
  }
  if (changed) {
    persistLeadFollowUps();
    broadcastLeadFollowUpUpdate();
  }
  return getLeadFollowUpSnapshot(enabled);
}

export function getDueUnregisteredLeadFollowUps(nowMs = Date.now()): {
  record: LeadFollowUpRecord;
  nextStepToSend: number;
}[] {
  const enabled = workflowConfigState.autoLeadFollowUpEnabled !== false;
  if (!enabled) return [];
  const bridge = getExternalBridgeSnapshot();
  const delays =
    workflowConfigState.leadFollowUpDelaysMinutes &&
    workflowConfigState.leadFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.leadFollowUpDelaysMinutes
      : DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES;

  const dueList: { record: LeadFollowUpRecord; nextStepToSend: number }[] = [];
  for (const rec of leadFollowUpMap.values()) {
    if (rec.status !== 'active') continue;
    const isReg = Boolean(
      findSyncedParticipant(bridge.participants, {
        jidOrPhone: rec.displayPhone || rec.jid,
      }),
    );
    const ev = evaluateUnregisteredLeadFollowUp({
      record: rec,
      isRegisteredInCbt: isReg,
      nowMs,
      autoLeadFollowUpEnabled: enabled,
      delaysMinutes: delays,
    });
    if (ev.nextStatus !== rec.status) {
      leadFollowUpMap.set(rec.jid, {
        ...rec,
        status: ev.nextStatus,
        stoppedReason: ev.stopReason ?? rec.stoppedReason,
        nextDueAt: ev.nextDueAt,
        updatedAt: new Date(nowMs).toISOString(),
      });
      persistLeadFollowUps();
      continue;
    }
    if (ev.shouldSendNow && ev.nextStepToSend !== null) {
      dueList.push({ record: rec, nextStepToSend: ev.nextStepToSend });
    }
  }
  return dueList;
}

export function markLeadFollowUpDispatched(
  jid: string,
  stepSent: number,
  sentIso = new Date().toISOString(),
): void {
  const existing = leadFollowUpMap.get(jid);
  if (!existing) return;
  const delays =
    workflowConfigState.leadFollowUpDelaysMinutes &&
    workflowConfigState.leadFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.leadFollowUpDelaysMinutes
      : DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES;
  const nextDone = stepSent >= delays.length;
  const nextDelayMins = nextDone ? 0 : Math.max(1, delays[stepSent] ?? 1440);
  leadFollowUpMap.set(jid, {
    ...existing,
    followUpStep: stepSent,
    lastFollowUpAt: sentIso,
    lastOutboundAt: sentIso,
    status: nextDone ? 'completed' : 'active',
    stoppedReason: nextDone ? 'Seluruh tahap follow-up pendaftaran telah terkirim' : null,
    nextDueAt: nextDone ? null : new Date(Date.parse(sentIso) + nextDelayMins * 60_000).toISOString(),
    updatedAt: sentIso,
  });
  persistLeadFollowUps();
  broadcastLeadFollowUpUpdate();
}

export function togglePauseLeadFollowUp(jid: string, paused: boolean): LeadFollowUpSnapshot {
  const existing = leadFollowUpMap.get(jid);
  if (!existing) throw new Error('Data lead tidak ditemukan.');
  if (existing.status === 'registered') {
    throw new Error('Peserta ini sudah terdaftar di database CBT OSN.');
  }
  const nowIso = new Date().toISOString();
  leadFollowUpMap.set(jid, {
    ...existing,
    status: paused ? 'paused' : 'active',
    stoppedReason: paused ? 'Dijeda manual oleh Admin' : null,
    nextDueAt: paused ? null : new Date(Date.now() + 60_000).toISOString(),
    updatedAt: nowIso,
  });
  persistLeadFollowUps();
  const snap = getLeadFollowUpSnapshot();
  broadcastLeadFollowUpUpdate();
  return snap;
}

export function removeLeadFollowUpRecord(jid: string): LeadFollowUpSnapshot {
  leadFollowUpMap.delete(jid);
  persistLeadFollowUps();
  const snap = getLeadFollowUpSnapshot();
  broadcastLeadFollowUpUpdate();
  return snap;
}

// --- Saved Formatted OSN Contacts & Registered Participant Automation Store ---

const REGISTERED_AUTOMATION_FILE = join(WA_SESSION_DATA_DIR, 'osn-participant-automation.json');

interface PersistedParticipantAutomationPayload {
  contacts: SavedOsnContactRecord[];
  automations: RegisteredParticipantAutomationRecord[];
}

const savedOsnContactsMap = new Map<string, SavedOsnContactRecord>();
const registeredAutomationMap = new Map<string, RegisteredParticipantAutomationRecord>();

function loadInitialParticipantAutomationStore(): void {
  try {
    if (existsSync(REGISTERED_AUTOMATION_FILE)) {
      const parsed = JSON.parse(
        readFileSync(REGISTERED_AUTOMATION_FILE, 'utf8'),
      ) as Partial<PersistedParticipantAutomationPayload>;
      if (Array.isArray(parsed.contacts)) {
        for (const c of parsed.contacts) {
          if (c?.key) savedOsnContactsMap.set(c.key, c);
        }
      }
      if (Array.isArray(parsed.automations)) {
        for (const a of parsed.automations) {
          if (a?.key) registeredAutomationMap.set(a.key, a);
        }
      }
    }
  } catch {
    // ignore corrupt automation file
  }
}

loadInitialParticipantAutomationStore();

// --- Auto Follow-Up Peserta Lolos Penyisihan -> Registrasi Payment & Final Ticket Gatekeeping ---
const FINALIST_FOLLOWUP_FILE = join(WA_SESSION_DATA_DIR, 'osn-finalist-followups.json');
const finalistClosingFollowUpMap = new Map<string, FinalistClosingFollowUpRecord>();
const recentFinalistMessagesSent: string[] = [];

function loadInitialFinalistFollowUpStore(): void {
  try {
    if (existsSync(FINALIST_FOLLOWUP_FILE)) {
      const parsed = JSON.parse(readFileSync(FINALIST_FOLLOWUP_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const rec of parsed as FinalistClosingFollowUpRecord[]) {
          if (rec?.key) finalistClosingFollowUpMap.set(rec.key, rec);
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }
}

loadInitialFinalistFollowUpStore();

function persistFinalistFollowUpStore(): void {
  try {
    ensureLeadSessionDir();
    const list = Array.from(finalistClosingFollowUpMap.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 1500);
    writeFileSync(FINALIST_FOLLOWUP_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getRecentFinalistFollowUpMessages(): string[] {
  return [...recentFinalistMessagesSent];
}

export function getFinalistClosingFollowUpSnapshot(): FinalistClosingFollowUpSnapshot {
  const records = Array.from(finalistClosingFollowUpMap.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  return {
    enabled: workflowConfigState.autoFinalistClosingFollowUpEnabled !== false,
    formUrl: workflowConfigState.finalRegistrationUrl?.trim() || FINAL_TICKET_GATEKEEPING_FORM_URL,
    delaysMinutes: Array.isArray(workflowConfigState.finalistFollowUpDelaysMinutes)
      ? [...workflowConfigState.finalistFollowUpDelaysMinutes]
      : [...DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES],
    totalPassedPenyisihan: records.length,
    pendingClosingCount: records.filter(
      (r) => !r.hasClosedFinal && !r.hasCompletedFinal && r.followUpStatus !== 'paused',
    ).length,
    closedFinalCount: records.filter((r) => r.hasClosedFinal).length,
    completedFinalCount: records.filter((r) => r.hasCompletedFinal).length,
    totalFollowUpsSent: records.reduce((acc, r) => acc + (r.followUpStep || 0), 0),
    records,
    updatedAt: new Date().toISOString(),
  };
}

function broadcastFinalistFollowUpUpdates(): void {
  broadcastRealtimeEvent('finalist_followup_updated', {
    snapshot: getFinalistClosingFollowUpSnapshot(),
  });
}

export function syncFinalistClosingFollowUps(
  participants: SyncedParticipantRecord[],
): FinalistClosingFollowUpSnapshot {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const autoEnabled = workflowConfigState.autoFinalistClosingFollowUpEnabled !== false;
  const delays =
    workflowConfigState.finalistFollowUpDelaysMinutes &&
    workflowConfigState.finalistFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.finalistFollowUpDelaysMinutes
      : DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES;

  let changed = false;
  let labelTransitionTriggered = false;

  for (const p of participants) {
    if (!isValidRegisteredParticipantForConfirmation(p)) continue;
    const phoneDigits = normalizeWaPhoneDigits(p.nomorWa || '');
    if (phoneDigits.length < 8) continue;

    const passed = isParticipantPassedPenyisihan(p);
    const hasClosedFinal = hasParticipantClosedFinalTicket(p);
    const hasCompletedFinal = hasParticipantCompletedFinalRound(p);
    const prev = finalistClosingFollowUpMap.get(phoneDigits);

    if (!passed && !prev) continue;

    const baseRecord: FinalistClosingFollowUpRecord = {
      key: phoneDigits,
      idPeserta: p.idPeserta,
      phoneDigits,
      displayPhone: `+${phoneDigits}`,
      jid: `${phoneDigits}@s.whatsapp.net`,
      namaSiswa: p.namaSiswa,
      namaWali: p.namaWali,
      sekolah: p.sekolah,
      kategori: p.jenjangKelas,
      mapel: p.bidang,
      skorPenyisihan: typeof p.skorTerakhir === 'number' ? p.skorTerakhir : (prev?.skorPenyisihan ?? null),
      hasClosedFinal,
      hasCompletedFinal,
      targetLabel: hasCompletedFinal
        ? 'Sudah Mengerjakan Babak Final'
        : hasClosedFinal
          ? 'Sudah Closing Final'
          : 'Belum Closing Final',
      followUpStep: prev?.followUpStep ?? 0,
      lastFollowUpAt: prev?.lastFollowUpAt ?? null,
      nextFollowUpDueAt: prev?.nextFollowUpDueAt ?? null,
      followUpStatus: prev?.followUpStatus ?? 'active',
      lastMessagePreview: prev?.lastMessagePreview ?? null,
      lastError: prev?.lastError ?? null,
      detectedPassedAt: prev?.detectedPassedAt ?? nowIso,
      updatedAt: nowIso,
    };

    const ev = evaluateFinalistClosingFollowUp({
      record: baseRecord,
      hasClosedFinal,
      hasCompletedFinal,
      nowMs,
      autoEnabled,
      delaysMinutes: delays,
    });

    const nextRecord: FinalistClosingFollowUpRecord = {
      ...baseRecord,
      followUpStatus: ev.nextStatus,
      nextFollowUpDueAt: ev.nextDueAt,
    };

    if (
      prev &&
      ((!prev.hasClosedFinal && nextRecord.hasClosedFinal) ||
        (!prev.hasCompletedFinal && nextRecord.hasCompletedFinal))
    ) {
      labelTransitionTriggered = true;
    }

    if (
      !prev ||
      prev.hasClosedFinal !== nextRecord.hasClosedFinal ||
      prev.hasCompletedFinal !== nextRecord.hasCompletedFinal ||
      prev.targetLabel !== nextRecord.targetLabel ||
      prev.followUpStatus !== nextRecord.followUpStatus ||
      prev.nextFollowUpDueAt !== nextRecord.nextFollowUpDueAt ||
      prev.idPeserta !== nextRecord.idPeserta
    ) {
      finalistClosingFollowUpMap.set(phoneDigits, nextRecord);
      changed = true;
    }
  }

  if (changed) {
    persistFinalistFollowUpStore();
    broadcastFinalistFollowUpUpdates();
  }

  // Otomatis perbarui label kontak ("Sudah Closing Final" & "Sudah Mengerjakan Babak Final")
  if (labelTransitionTriggered || changed) {
    try {
      recomputeAllAutoLabels();
    } catch {
      // ignore if labels store not yet hydrated during initial bootstrap
    }
  }

  return getFinalistClosingFollowUpSnapshot();
}

export function getDueFinalistClosingFollowUps(nowMs = Date.now()): {
  record: FinalistClosingFollowUpRecord;
  participant: SyncedParticipantRecord;
  nextStepToSend: number;
}[] {
  if (workflowConfigState.autoFinalistClosingFollowUpEnabled === false) return [];
  const delays =
    workflowConfigState.finalistFollowUpDelaysMinutes &&
    workflowConfigState.finalistFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.finalistFollowUpDelaysMinutes
      : DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES;

  const due: {
    record: FinalistClosingFollowUpRecord;
    participant: SyncedParticipantRecord;
    nextStepToSend: number;
  }[] = [];

  for (const rec of finalistClosingFollowUpMap.values()) {
    const participant = findSyncedParticipant(externalBridgeState.participants, {
      jidOrPhone: rec.displayPhone,
      idPeserta: rec.idPeserta,
    });
    if (!participant) continue;
    const hasClosedFinal = hasParticipantClosedFinalTicket(participant);
    const hasCompletedFinal = hasParticipantCompletedFinalRound(participant);
    const ev = evaluateFinalistClosingFollowUp({
      record: rec,
      hasClosedFinal,
      hasCompletedFinal,
      nowMs,
      autoEnabled: true,
      delaysMinutes: delays,
    });
    if (ev.shouldSendNow && ev.nextStepToSend) {
      due.push({
        record: rec,
        participant,
        nextStepToSend: ev.nextStepToSend,
      });
    }
  }
  return due;
}

export function markFinalistFollowUpDispatched(
  keyOrDigits: string,
  stepSent: number,
  messageSent: string,
  sentIso = new Date().toISOString(),
): FinalistClosingFollowUpSnapshot {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  const existing = finalistClosingFollowUpMap.get(key);
  if (existing) {
    const delays =
      workflowConfigState.finalistFollowUpDelaysMinutes &&
      workflowConfigState.finalistFollowUpDelaysMinutes.length > 0
        ? workflowConfigState.finalistFollowUpDelaysMinutes
        : DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES;
    const isDone = stepSent >= delays.length;
    const nextDelayMins = isDone ? 0 : Math.max(1, delays[stepSent] ?? 720);
    finalistClosingFollowUpMap.set(key, {
      ...existing,
      followUpStep: stepSent,
      lastFollowUpAt: sentIso,
      followUpStatus: isDone ? 'completed_sequence' : 'active',
      nextFollowUpDueAt: isDone
        ? null
        : new Date(Date.parse(sentIso) + nextDelayMins * 60_000).toISOString(),
      lastMessagePreview: messageSent.slice(0, 220),
      lastError: null,
      updatedAt: sentIso,
    });
    if (messageSent.trim()) {
      recentFinalistMessagesSent.push(messageSent.trim());
      if (recentFinalistMessagesSent.length > 30) {
        recentFinalistMessagesSent.splice(0, recentFinalistMessagesSent.length - 30);
      }
    }
    persistFinalistFollowUpStore();
    broadcastFinalistFollowUpUpdates();
  }
  return getFinalistClosingFollowUpSnapshot();
}

export function updateFinalistFollowUpAction(
  action: 'pause' | 'resume' | 'reset',
  keyOrDigits: string,
): FinalistClosingFollowUpSnapshot {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  const existing = finalistClosingFollowUpMap.get(key);
  if (!existing) {
    throw new Error('Data finalis tidak ditemukan.');
  }
  const nowIso = new Date().toISOString();
  if (action === 'pause') {
    finalistClosingFollowUpMap.set(key, {
      ...existing,
      followUpStatus: 'paused',
      nextFollowUpDueAt: null,
      updatedAt: nowIso,
    });
  } else if (action === 'resume') {
    if (existing.hasClosedFinal || existing.hasCompletedFinal) {
      throw new Error('Peserta ini sudah Closing Final / menyelesaikan Babak Final.');
    }
    finalistClosingFollowUpMap.set(key, {
      ...existing,
      followUpStatus: 'active',
      nextFollowUpDueAt: new Date(Date.now() + 60_000).toISOString(),
      updatedAt: nowIso,
    });
  } else if (action === 'reset') {
    finalistClosingFollowUpMap.set(key, {
      ...existing,
      followUpStep: 0,
      followUpStatus: existing.hasCompletedFinal
        ? 'completed_final'
        : existing.hasClosedFinal
          ? 'closed_final'
          : 'active',
      nextFollowUpDueAt:
        existing.hasClosedFinal || existing.hasCompletedFinal
          ? null
          : new Date(Date.now() + 60_000).toISOString(),
      updatedAt: nowIso,
    });
  }
  persistFinalistFollowUpStore();
  broadcastFinalistFollowUpUpdates();
  return getFinalistClosingFollowUpSnapshot();
}

function persistParticipantAutomationStore(): void {
  try {
    ensureLeadSessionDir();
    const payload: PersistedParticipantAutomationPayload = {
      contacts: Array.from(savedOsnContactsMap.values())
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 3000),
      automations: Array.from(registeredAutomationMap.values())
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 1500),
    };
    writeFileSync(REGISTERED_AUTOMATION_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getSavedOsnContactsSnapshot(waConnected = false): SavedOsnContactsSnapshot {
  const contacts = Array.from(savedOsnContactsMap.values()).sort((a, b) =>
    a.formattedContactName.localeCompare(b.formattedContactName),
  );
  return {
    enabled: workflowConfigState.autoSaveFormattedContactsEnabled !== false,
    waConnected,
    totalSaved: contacts.length,
    syncedToWaCount: contacts.filter((c) => c.syncedToWa).length,
    contacts,
    updatedAt: new Date().toISOString(),
  };
}

export function getSavedOsnContactByJidOrPhone(
  jidOrPhone: string,
): SavedOsnContactRecord | null {
  const digits = normalizeWaPhoneDigits(jidOrPhone);
  if (!digits) return null;
  const direct = savedOsnContactsMap.get(digits);
  if (direct) return direct;
  const tail = digits.slice(-9);
  if (tail.length >= 8) {
    for (const c of savedOsnContactsMap.values()) {
      if (c.phoneDigits.endsWith(tail)) return c;
    }
  }
  return null;
}

export function getRegisteredAutomationSnapshot(): RegisteredParticipantAutomationSnapshot {
  const records = Array.from(registeredAutomationMap.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  return {
    autoSaveContactsEnabled: workflowConfigState.autoSaveFormattedContactsEnabled !== false,
    autoConfirmEnabled: workflowConfigState.autoRegistrationConfirmEnabled !== false,
    autoSimulasiFollowUpEnabled: workflowConfigState.autoSimulasiFollowUpEnabled !== false,
    totalValidRegistered: records.filter((r) => r.registrationValid).length,
    confirmedCount: records.filter((r) => r.registrationConfirmStatus === 'sent').length,
    pendingConfirmationCount: records.filter(
      (r) => r.registrationValid && r.registrationConfirmStatus === 'pending',
    ).length,
    pendingSimulasiCount: records.filter(
      (r) =>
        r.registrationValid &&
        !r.hasCompletedSimulasi &&
        (r.simulasiFollowUpStatus === 'active' || r.simulasiFollowUpStatus === 'pending'),
    ).length,
    completedSimulasiCount: records.filter((r) => r.hasCompletedSimulasi).length,
    records,
    updatedAt: new Date().toISOString(),
  };
}

function broadcastParticipantAutomationUpdates(waConnected = false): void {
  broadcastRealtimeEvent('saved_contacts_updated', {
    snapshot: getSavedOsnContactsSnapshot(waConnected),
  });
  broadcastRealtimeEvent('registered_automation_updated', {
    snapshot: getRegisteredAutomationSnapshot(),
  });
}

export function upsertSavedLeadContact(params: {
  jid: string;
  phoneNumber?: string;
  firstInboundAt?: string | number;
  waConnected?: boolean;
}): SavedOsnContactRecord | null {
  const digits = normalizeWaPhoneDigits(params.phoneNumber || params.jid);
  if (digits.length < 8) return null;

  const bridge = getExternalBridgeSnapshot();
  const matchedRegistered = findSyncedParticipant(bridge.participants, {
    jidOrPhone: digits,
  });
  if (matchedRegistered && isValidRegisteredParticipantForConfirmation(matchedRegistered)) {
    syncSavedContactsAndRegisteredAutomation(bridge.participants, Boolean(params.waConnected));
    return savedOsnContactsMap.get(digits) ?? null;
  }

  const prevContact = savedOsnContactsMap.get(digits);
  if (prevContact?.contactType === 'registered') {
    return prevContact;
  }

  const entryIso =
    prevContact?.leadFirstInboundAt ||
    (typeof params.firstInboundAt === 'number'
      ? new Date(
          params.firstInboundAt > 0 && params.firstInboundAt < 1_000_000_000_000
            ? params.firstInboundAt * 1000
            : params.firstInboundAt,
        ).toISOString()
      : params.firstInboundAt) ||
    new Date().toISOString();

  const leadName = formatWibLeadContactName(entryIso);
  if (
    prevContact &&
    prevContact.contactType === 'lead' &&
    prevContact.formattedContactName === leadName
  ) {
    return prevContact;
  }

  const nowIso = new Date().toISOString();
  const nextRecord: SavedOsnContactRecord = {
    key: digits,
    phoneDigits: digits,
    displayPhone: `+${digits}`,
    jid: params.jid.includes('@') ? params.jid : `${digits}@s.whatsapp.net`,
    contactType: 'lead',
    leadFirstInboundAt: entryIso,
    idPeserta: 'LEAD-BARU',
    namaSiswa: leadName,
    namaWali: 'Ayah/Bunda',
    sekolah: 'Calon Peserta (Lead Baru)',
    kategori: 'LEAD',
    mapel: 'OSN 2026',
    formattedContactName: leadName,
    syncedToWa: Boolean(prevContact?.syncedToWa && prevContact.waSyncedName === leadName),
    waSyncedName: prevContact?.waSyncedName ?? null,
    waSyncedAt: prevContact?.waSyncedAt ?? null,
    updatedAt: nowIso,
  };

  savedOsnContactsMap.set(digits, nextRecord);
  persistParticipantAutomationStore();
  broadcastRealtimeEvent('saved_contacts_updated', {
    snapshot: getSavedOsnContactsSnapshot(Boolean(params.waConnected)),
  });
  return nextRecord;
}

export function syncSavedContactsAndRegisteredAutomation(
  participants: SyncedParticipantRecord[],
  waConnected = false,
): {
  contactsSnapshot: SavedOsnContactsSnapshot;
  automationSnapshot: RegisteredParticipantAutomationSnapshot;
} {
  const nowIso = new Date().toISOString();
  const delays =
    workflowConfigState.simulasiFollowUpDelaysMinutes &&
    workflowConfigState.simulasiFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.simulasiFollowUpDelaysMinutes
      : DEFAULT_SIMULASI_FOLLOWUP_MINUTES;
  const autoSimEnabled = workflowConfigState.autoSimulasiFollowUpEnabled !== false;
  let changed = false;

  for (const p of participants) {
    if (!isValidRegisteredParticipantForConfirmation(p)) continue;
    const phoneDigits = normalizeWaPhoneDigits(p.nomorWa || '');
    if (phoneDigits.length < 8) continue;

    const jid = `${phoneDigits}@s.whatsapp.net`;
    const displayPhone = `+${phoneDigits}`;
    const formattedName = formatOsnParticipantContactName(p);
    const prevContact = savedOsnContactsMap.get(phoneDigits);
    const needsWaResync =
      !prevContact || prevContact.waSyncedName !== formattedName || !prevContact.syncedToWa;

    if (
      !prevContact ||
      prevContact.contactType !== 'registered' ||
      prevContact.formattedContactName !== formattedName ||
      prevContact.idPeserta !== p.idPeserta ||
      prevContact.namaSiswa !== p.namaSiswa
    ) {
      savedOsnContactsMap.set(phoneDigits, {
        key: phoneDigits,
        phoneDigits,
        displayPhone,
        jid,
        contactType: 'registered',
        leadFirstInboundAt: prevContact?.leadFirstInboundAt ?? null,
        idPeserta: p.idPeserta,
        namaSiswa: p.namaSiswa,
        namaWali: p.namaWali,
        sekolah: p.sekolah,
        kategori: p.jenjangKelas,
        mapel: p.bidang,
        formattedContactName: formattedName,
        syncedToWa: Boolean(prevContact?.syncedToWa && prevContact.waSyncedName === formattedName),
        waSyncedName: prevContact?.waSyncedName ?? null,
        waSyncedAt: needsWaResync ? prevContact?.waSyncedAt ?? null : prevContact?.waSyncedAt ?? null,
        updatedAt: nowIso,
      });
      changed = true;
    }

    const doneSimulasi = hasParticipantCompletedRound(p, 'simulasi');
    const prevAuto = registeredAutomationMap.get(phoneDigits);
    const registeredAt = prevAuto?.registeredAt || p.updatedAt || nowIso;
    const baseRecord: RegisteredParticipantAutomationRecord = {
      key: phoneDigits,
      idPeserta: p.idPeserta,
      phoneDigits,
      displayPhone,
      jid,
      namaSiswa: p.namaSiswa,
      namaWali: p.namaWali,
      sekolah: p.sekolah,
      kategori: p.jenjangKelas,
      mapel: p.bidang,
      formattedContactName: formattedName,
      registrationValid: true,
      registrationConfirmedAt: prevAuto?.registrationConfirmedAt ?? null,
      registrationConfirmStatus: prevAuto?.registrationConfirmStatus ?? 'pending',
      hasCompletedSimulasi: doneSimulasi,
      simulasiFollowUpStep: prevAuto?.simulasiFollowUpStep ?? 0,
      lastSimulasiFollowUpAt: prevAuto?.lastSimulasiFollowUpAt ?? null,
      nextSimulasiFollowUpDueAt: prevAuto?.nextSimulasiFollowUpDueAt ?? null,
      simulasiFollowUpStatus: prevAuto?.simulasiFollowUpStatus ?? 'active',
      lastError: prevAuto?.lastError ?? null,
      registeredAt,
      updatedAt: nowIso,
    };

    const ev = evaluateRegisteredSimulasiFollowUp({
      record: baseRecord,
      hasCompletedSimulasi: doneSimulasi,
      nowMs: Date.now(),
      autoSimulasiFollowUpEnabled: autoSimEnabled,
      delaysMinutes: delays,
    });

    const nextRecord: RegisteredParticipantAutomationRecord = {
      ...baseRecord,
      simulasiFollowUpStatus: ev.nextStatus,
      nextSimulasiFollowUpDueAt: ev.nextDueAt,
    };

    if (
      !prevAuto ||
      prevAuto.formattedContactName !== nextRecord.formattedContactName ||
      prevAuto.hasCompletedSimulasi !== nextRecord.hasCompletedSimulasi ||
      prevAuto.simulasiFollowUpStatus !== nextRecord.simulasiFollowUpStatus ||
      prevAuto.nextSimulasiFollowUpDueAt !== nextRecord.nextSimulasiFollowUpDueAt ||
      prevAuto.idPeserta !== nextRecord.idPeserta
    ) {
      registeredAutomationMap.set(phoneDigits, nextRecord);
      changed = true;
    }
  }

  if (changed) {
    persistParticipantAutomationStore();
    broadcastParticipantAutomationUpdates(waConnected);
  }

  // Sinkronkan juga status database Lead Lama (ubah nama kontak & label bila sudah mendaftar di CBT)
  syncLegacyFollowUpWithCbtDb(participants, waConnected);

  // Sinkronkan juga peserta LOLOS Babak Penyisihan -> Auto Follow-Up Registrasi Payment & Final Ticket Gatekeeping
  syncFinalistClosingFollowUps(participants);

  return {
    contactsSnapshot: getSavedOsnContactsSnapshot(waConnected),
    automationSnapshot: getRegisteredAutomationSnapshot(),
  };
}

// Initial hydration once externalBridgeState & participant automation files are loaded
for (const leadRec of leadFollowUpMap.values()) {
  if (leadRec.status !== 'registered') {
    upsertSavedLeadContact({
      jid: leadRec.jid,
      phoneNumber: leadRec.displayPhone,
      firstInboundAt: leadRec.firstInboundAt,
    });
  }
}
syncSavedContactsAndRegisteredAutomation(externalBridgeState.participants);

export function markWaContactSynced(
  keyOrDigits: string,
  syncedName: string,
  waConnected = true,
): void {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  const existing = savedOsnContactsMap.get(key);
  if (!existing) return;
  const nowIso = new Date().toISOString();
  savedOsnContactsMap.set(key, {
    ...existing,
    syncedToWa: true,
    waSyncedName: syncedName,
    waSyncedAt: nowIso,
    updatedAt: nowIso,
  });
  persistParticipantAutomationStore();
  broadcastRealtimeEvent('saved_contacts_updated', {
    snapshot: getSavedOsnContactsSnapshot(waConnected),
  });
}

export function getRegisteredAutomationRecordByKey(
  keyOrDigits: string,
): RegisteredParticipantAutomationRecord | null {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  return registeredAutomationMap.get(key) ?? null;
}

export function markRegistrationConfirmed(
  keyOrDigits: string,
  status: 'sent' | 'failed',
  error?: string | null,
): RegisteredParticipantAutomationSnapshot {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  const existing = registeredAutomationMap.get(key);
  if (existing) {
    const nowIso = new Date().toISOString();
    const delays =
      workflowConfigState.simulasiFollowUpDelaysMinutes &&
      workflowConfigState.simulasiFollowUpDelaysMinutes.length > 0
        ? workflowConfigState.simulasiFollowUpDelaysMinutes
        : DEFAULT_SIMULASI_FOLLOWUP_MINUTES;
    const firstDelay = Math.max(1, delays[0] ?? 120);
    registeredAutomationMap.set(key, {
      ...existing,
      registrationConfirmStatus: status,
      registrationConfirmedAt: status === 'sent' ? nowIso : existing.registrationConfirmedAt,
      lastError: status === 'failed' ? (error ?? 'Gagal mengirim konfirmasi') : null,
      nextSimulasiFollowUpDueAt:
        !existing.hasCompletedSimulasi && existing.simulasiFollowUpStep === 0 && status === 'sent'
          ? new Date(Date.now() + firstDelay * 60_000).toISOString()
          : existing.nextSimulasiFollowUpDueAt,
      updatedAt: nowIso,
    });
    persistParticipantAutomationStore();
    broadcastParticipantAutomationUpdates();
  }
  return getRegisteredAutomationSnapshot();
}

export function getDueRegisteredSimulasiFollowUps(nowMs = Date.now()): {
  record: RegisteredParticipantAutomationRecord;
  participant: SyncedParticipantRecord;
  nextStepToSend: number;
}[] {
  if (workflowConfigState.autoSimulasiFollowUpEnabled === false) return [];
  const delays =
    workflowConfigState.simulasiFollowUpDelaysMinutes &&
    workflowConfigState.simulasiFollowUpDelaysMinutes.length > 0
      ? workflowConfigState.simulasiFollowUpDelaysMinutes
      : DEFAULT_SIMULASI_FOLLOWUP_MINUTES;

  const due: {
    record: RegisteredParticipantAutomationRecord;
    participant: SyncedParticipantRecord;
    nextStepToSend: number;
  }[] = [];

  for (const rec of registeredAutomationMap.values()) {
    const participant = findSyncedParticipant(externalBridgeState.participants, {
      jidOrPhone: rec.displayPhone,
      idPeserta: rec.idPeserta,
    });
    if (!participant || !isValidRegisteredParticipantForConfirmation(participant)) continue;

    const doneSim = hasParticipantCompletedRound(participant, 'simulasi');
    const ev = evaluateRegisteredSimulasiFollowUp({
      record: rec,
      hasCompletedSimulasi: doneSim,
      nowMs,
      autoSimulasiFollowUpEnabled: true,
      delaysMinutes: delays,
    });

    if (doneSim || ev.nextStatus !== rec.simulasiFollowUpStatus) {
      registeredAutomationMap.set(rec.key, {
        ...rec,
        hasCompletedSimulasi: doneSim,
        simulasiFollowUpStatus: ev.nextStatus,
        nextSimulasiFollowUpDueAt: ev.nextDueAt,
        updatedAt: new Date(nowMs).toISOString(),
      });
      persistParticipantAutomationStore();
    }

    if (ev.shouldSendNow && ev.nextStepToSend !== null) {
      due.push({
        record: rec,
        participant,
        nextStepToSend: ev.nextStepToSend,
      });
    }
  }

  return due;
}

export function markSimulasiFollowUpDispatched(
  keyOrDigits: string,
  stepSent: number,
  sentIso = new Date().toISOString(),
): RegisteredParticipantAutomationSnapshot {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  const existing = registeredAutomationMap.get(key);
  if (existing) {
    const delays =
      workflowConfigState.simulasiFollowUpDelaysMinutes &&
      workflowConfigState.simulasiFollowUpDelaysMinutes.length > 0
        ? workflowConfigState.simulasiFollowUpDelaysMinutes
        : DEFAULT_SIMULASI_FOLLOWUP_MINUTES;
    const isDone = stepSent >= delays.length;
    const nextDelayMins = isDone ? 0 : Math.max(1, delays[stepSent] ?? 720);
    registeredAutomationMap.set(key, {
      ...existing,
      simulasiFollowUpStep: stepSent,
      lastSimulasiFollowUpAt: sentIso,
      simulasiFollowUpStatus: isDone ? 'completed' : 'active',
      nextSimulasiFollowUpDueAt: isDone
        ? null
        : new Date(Date.parse(sentIso) + nextDelayMins * 60_000).toISOString(),
      lastError: null,
      updatedAt: sentIso,
    });
    persistParticipantAutomationStore();
    broadcastParticipantAutomationUpdates();
  }
  return getRegisteredAutomationSnapshot();
}

export function togglePauseRegisteredSimulasiFollowUp(
  keyOrDigits: string,
  paused: boolean,
): RegisteredParticipantAutomationSnapshot {
  const key = normalizeWaPhoneDigits(keyOrDigits);
  const existing = registeredAutomationMap.get(key);
  if (!existing) {
    throw new Error('Data peserta terdaftar tidak ditemukan.');
  }
  if (existing.hasCompletedSimulasi) {
    throw new Error('Peserta ini sudah mengerjakan Babak Simulasi.');
  }
  const nowIso = new Date().toISOString();
  registeredAutomationMap.set(key, {
    ...existing,
    simulasiFollowUpStatus: paused ? 'paused' : 'active',
    nextSimulasiFollowUpDueAt: paused ? null : new Date(Date.now() + 60_000).toISOString(),
    updatedAt: nowIso,
  });
  persistParticipantAutomationStore();
  broadcastParticipantAutomationUpdates();
  return getRegisteredAutomationSnapshot();
}

// --- List Data Pendaftaran Manual WA Store ---

const MANUAL_WA_REG_FILE = join(WA_SESSION_DATA_DIR, 'osn-manual-wa-registrations.json');
const manualWaRegistrationsMap = new Map<string, ManualWaRegistrationRecord>();

function loadInitialManualWaRegistrations(): void {
  try {
    if (existsSync(MANUAL_WA_REG_FILE)) {
      const parsed = JSON.parse(readFileSync(MANUAL_WA_REG_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const rec of parsed as ManualWaRegistrationRecord[]) {
          if (rec?.id) manualWaRegistrationsMap.set(rec.id, rec);
        }
      }
    }
  } catch {
    // ignore corrupt cache
  }

  // Backfill any existing participantStateMap records marked as manual WA registered
  let backfilled = false;
  for (const st of participantStateMap.values()) {
    if (!st.isManualWaRegistered) continue;
    const digits = normalizeWaPhoneDigits(st.manualRegistrationData?.nomorWa || st.jidOrPhone);
    if (!digits) continue;
    const existsAlready = Array.from(manualWaRegistrationsMap.values()).some(
      (r) => r.phoneDigits === digits,
    );
    if (existsAlready) continue;
    const nowIso = st.manualRegistrationData?.submittedAt || st.updatedAt || new Date().toISOString();
    const id = `manwa_${digits}`;
    manualWaRegistrationsMap.set(id, {
      id,
      key: digits,
      phoneDigits: digits,
      displayPhone: `+${digits}`,
      jid: st.jidOrPhone.includes('@') ? st.jidOrPhone : `${digits}@s.whatsapp.net`,
      namaAnak: st.manualRegistrationData?.namaSiswa || st.namaSiswa || '-',
      namaWali: st.manualRegistrationData?.namaWali || st.namaWali || 'Ayah/Bunda',
      sekolah: st.manualRegistrationData?.sekolah || '-',
      jenjangKelas: st.manualRegistrationData?.jenjangKelas || st.jenjangKelas || '-',
      mapel: st.manualRegistrationData?.mapel || 'OSN',
      alamat: st.manualRegistrationData?.domisili || '-',
      status: 'baru',
      catatan: 'Otomatis tercatat dari format chat WA',
      source: 'wa_auto',
      registeredAt: nowIso,
      updatedAt: nowIso,
    });
    backfilled = true;
  }
  if (backfilled) {
    persistManualWaRegistrations();
  }
}

function persistManualWaRegistrations(): void {
  try {
    ensureLeadSessionDir();
    const rows = Array.from(manualWaRegistrationsMap.values()).sort((a, b) =>
      b.registeredAt.localeCompare(a.registeredAt),
    );
    writeFileSync(MANUAL_WA_REG_FILE, JSON.stringify(rows, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

export function getManualWaRegistrationsSnapshot(): ManualWaRegistrationsSnapshot {
  const bridge = getExternalBridgeSnapshot();
  let autoUpgraded = false;
  for (const rec of manualWaRegistrationsMap.values()) {
    if (rec.status !== 'terdaftar_cbt' && rec.phoneDigits) {
      const matched = findSyncedParticipant(bridge.participants, {
        jidOrPhone: rec.phoneDigits,
        namaSiswa: rec.namaAnak !== '-' ? rec.namaAnak : undefined,
      });
      if (matched && isValidRegisteredParticipantForConfirmation(matched)) {
        rec.status = 'terdaftar_cbt';
        rec.catatan = rec.catatan || `Sudah sinkron CBT (${matched.idPeserta})`;
        rec.updatedAt = new Date().toISOString();
        autoUpgraded = true;
      }
    }
  }
  if (autoUpgraded) {
    persistManualWaRegistrations();
  }

  const records = Array.from(manualWaRegistrationsMap.values()).sort((a, b) =>
    b.registeredAt.localeCompare(a.registeredAt),
  );
  return {
    totalCount: records.length,
    baruCount: records.filter((r) => r.status === 'baru').length,
    diprosesCount: records.filter((r) => r.status === 'diproses').length,
    terdaftarCount: records.filter((r) => r.status === 'terdaftar_cbt').length,
    records,
    updatedAt: new Date().toISOString(),
  };
}

export function upsertManualWaRegistration(input: {
  id?: string;
  jidOrPhone?: string;
  phoneNumber: string;
  namaAnak: string;
  namaWali?: string;
  sekolah?: string;
  jenjangKelas?: string;
  mapel?: string;
  alamat?: string;
  status?: ManualWaRegistrationStatus;
  catatan?: string;
  source?: 'wa_auto' | 'manual_input';
}): ManualWaRegistrationRecord {
  const digits = normalizeWaPhoneDigits(input.phoneNumber || input.jidOrPhone || '');
  const key = digits || `custom_${Date.now()}`;
  const existing =
    (input.id ? manualWaRegistrationsMap.get(input.id) : undefined) ||
    Array.from(manualWaRegistrationsMap.values()).find(
      (r) =>
        r.phoneDigits === digits &&
        (r.namaAnak.toLowerCase() === (input.namaAnak || '').trim().toLowerCase() ||
          r.namaAnak === '-' ||
          !(input.namaAnak || '').trim()),
    );

  const nowIso = new Date().toISOString();
  const id = existing?.id || input.id || `manwa_${key}_${randomBytes(3).toString('hex')}`;
  const cleanStr = (val?: string, prev?: string, fallback = '-') => {
    const t = (val || '').trim();
    if (t && t !== '-') return t;
    if (prev && prev !== '-') return prev;
    return fallback;
  };

  const record: ManualWaRegistrationRecord = {
    id,
    key,
    phoneDigits: digits,
    displayPhone: digits ? `+${digits}` : input.phoneNumber.trim() || '-',
    jid: input.jidOrPhone?.includes('@')
      ? input.jidOrPhone
      : digits
        ? `${digits}@s.whatsapp.net`
        : '',
    namaAnak: cleanStr(input.namaAnak, existing?.namaAnak, '-'),
    namaWali: cleanStr(input.namaWali, existing?.namaWali, 'Ayah/Bunda'),
    sekolah: cleanStr(input.sekolah, existing?.sekolah, '-'),
    jenjangKelas: cleanStr(input.jenjangKelas, existing?.jenjangKelas, '-'),
    mapel: cleanStr(input.mapel, existing?.mapel, 'OSN'),
    alamat: cleanStr(input.alamat, existing?.alamat, '-'),
    status: input.status || existing?.status || 'baru',
    catatan:
      input.catatan !== undefined
        ? input.catatan.trim()
        : existing?.catatan ||
          (input.source === 'wa_auto' ? 'Otomatis tercatat dari format chat WA' : ''),
    source: input.source || existing?.source || 'manual_input',
    registeredAt: existing?.registeredAt || nowIso,
    updatedAt: nowIso,
  };

  manualWaRegistrationsMap.set(id, record);
  persistManualWaRegistrations();
  broadcastRealtimeEvent('manual_registrations_updated', {
    snapshot: getManualWaRegistrationsSnapshot(),
  });
  return record;
}

export function updateManualWaRegistration(
  id: string,
  patch: Partial<
    Pick<
      ManualWaRegistrationRecord,
      'namaAnak' | 'namaWali' | 'phoneDigits' | 'displayPhone' | 'sekolah' | 'jenjangKelas' | 'mapel' | 'alamat' | 'status' | 'catatan'
    >
  >,
): ManualWaRegistrationRecord {
  const existing = manualWaRegistrationsMap.get(id);
  if (!existing) {
    throw new Error('Data pendaftaran manual WA tidak ditemukan.');
  }
  const nextDigits =
    patch.displayPhone || patch.phoneDigits
      ? normalizeWaPhoneDigits(patch.displayPhone || patch.phoneDigits || '')
      : existing.phoneDigits;

  const updated: ManualWaRegistrationRecord = {
    ...existing,
    namaAnak: patch.namaAnak !== undefined ? patch.namaAnak.trim() || '-' : existing.namaAnak,
    namaWali: patch.namaWali !== undefined ? patch.namaWali.trim() || 'Ayah/Bunda' : existing.namaWali,
    phoneDigits: nextDigits || existing.phoneDigits,
    displayPhone: nextDigits ? `+${nextDigits}` : existing.displayPhone,
    sekolah: patch.sekolah !== undefined ? patch.sekolah.trim() || '-' : existing.sekolah,
    jenjangKelas: patch.jenjangKelas !== undefined ? patch.jenjangKelas.trim() || '-' : existing.jenjangKelas,
    mapel: patch.mapel !== undefined ? patch.mapel.trim() || 'OSN' : existing.mapel,
    alamat: patch.alamat !== undefined ? patch.alamat.trim() || '-' : existing.alamat,
    status: patch.status ?? existing.status,
    catatan: patch.catatan !== undefined ? patch.catatan.trim() : existing.catatan,
    updatedAt: new Date().toISOString(),
  };

  manualWaRegistrationsMap.set(id, updated);
  persistManualWaRegistrations();
  broadcastRealtimeEvent('manual_registrations_updated', {
    snapshot: getManualWaRegistrationsSnapshot(),
  });
  return updated;
}

export function deleteManualWaRegistration(id: string): ManualWaRegistrationsSnapshot {
  manualWaRegistrationsMap.delete(id);
  persistManualWaRegistrations();
  const snap = getManualWaRegistrationsSnapshot();
  broadcastRealtimeEvent('manual_registrations_updated', { snapshot: snap });
  return snap;
}

loadInitialManualWaRegistrations();

// --- Follow-Up Lead Lama (Database Peserta Sebelumnya) Store ---

const LEGACY_FOLLOWUP_STORE_FILE = join(WA_SESSION_DATA_DIR, 'osn-legacy-followup-store.json');
const LEGACY_FOLLOWUP_IMAGES_FILE = join(WA_SESSION_DATA_DIR, 'osn-legacy-followup-images.json');
const LEGACY_SEED_JSON_PATH = join(process.cwd(), 'src', 'data', 'legacy-participants-event2.json');

interface PersistedLegacyFollowUpStore {
  config: LegacyFollowUpConfig;
  contacts: LegacyFollowUpContact[];
  logs: LegacyFollowUpLog[];
}

function createDefaultLegacyFollowUpConfig(): LegacyFollowUpConfig {
  const nowIso = new Date().toISOString();
  return {
    enabled: false, // WAJIB Standby Aman secara default agar tidak langsung mengirim ke peserta
    dailyLimit: 35,
    minDelaySeconds: 180,
    maxDelaySeconds: 420,
    activeHoursStart: '08:00',
    activeHoursEnd: '20:30',
    respectActiveHours: true,
    restAfterCount: 10,
    restMinutes: 20,
    useAiUniqueRewrite: true,
    requirePromoImage: true,
    seasonLabel: 'Season Bulan Ini',
    sentTodayCount: 0,
    sentTodayDateWib: getWibDateKey(Date.now()),
    batchSentSinceRest: 0,
    restUntilIso: null,
    nextRunAt: null,
    lastRunAt: null,
    lastRunSummary:
      'Database peserta sebelumnya & 19 poster promosi bergantian siap. Klik Mulai Follow-Up Aman kapan pun siap.',
    consecutiveErrors: 0,
    rotationCursor: 0,
    updatedAt: nowIso,
  };
}

function createDefaultLegacyPromoImages(): LegacyFollowUpImageAsset[] {
  const uploadedAt = new Date().toISOString();
  const entries: { id: string; name: string; file: string; mimeType: string }[] = [
    {
      id: 'promo_osn_01',
      name: 'Poster 01 - Keluarga Juara Nasional (Gratis)',
      file: 'Gemini_Generated_Image_i0le3zi0le3zi0le_3af34847.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_02',
      name: 'Poster 02 - Hijau Emas OSN Gratis',
      file: 'Gemini_Generated_Image_jos5uxjos5uxjos5_6369da77.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_03',
      name: 'Poster 03 - Ayah & Bunda Anak Kita Bisa Juara',
      file: 'Gemini_Generated_Image_tnzi1ktnzi1ktnzi__1__781786a0.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_04',
      name: 'Poster 04 - Ayah Siap Anak Juara (Oranye)',
      file: 'Gemini_Generated_Image_k2l3uqk2l3uqk2l3_72d92d95.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_05',
      name: 'Poster 05 - Anak Juara Bundapun Bangga (Stadion)',
      file: 'Gemini_Generated_Image_bm6uebbm6uebbm6u_5b5e9531.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_06',
      name: 'Poster 06 - Anak Juara Bundapun Bangga (Biru)',
      file: 'Gemini_Generated_Image_1gil9g1gil9g1gil_6237ed23.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_07',
      name: 'Poster 07 - Ajang Prestasi & Talenta Anak Indonesia',
      file: 'Gemini_Generated_Image_of762vof762vof76_4fa23777.jpeg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'promo_osn_08',
      name: 'Poster 08 - Raih Prestasi Terbaikmu di OSN',
      file: 'Poster_Olimpiade_OSN_Gratis_Indonesia_e1ab73db.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_09',
      name: 'Poster 09 - Flyer OSN Gratis Final 4 Juara',
      file: 'flyer_osn_gratis_final_ecc29aff.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_10',
      name: 'Poster 10 - Podium Juara 1-2-3 Ungu',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.09__10__a3536590.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_11',
      name: 'Poster 11 - Kompetisi Matematika Sains & Bahasa',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.09__9__8302b975.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_12',
      name: 'Poster 12 - Buktikan Kemampuanmu Oranye Hitam',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.09__8__58eb0ae5.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_13',
      name: 'Poster 13 - Edisi Emas Bergengsi OSN',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.08__3__1a77f93a.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_14',
      name: 'Poster 14 - Ilustrasi Pastel Yuk Ikut OSN',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.09__7__9a05ce72.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_15',
      name: 'Poster 15 - Podium Modern Navy Pendaftaran Dibuka',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.09__6__d5d1f3ac.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_16',
      name: 'Poster 16 - Berprestasi Hari Ini Memimpin Esok Hari',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.08__1__a9f560e7.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_17',
      name: 'Poster 17 - Ceria Edukatif Belajar Bertanding',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.08__4__e022cb6c.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_18',
      name: 'Poster 18 - Merah Putih Asah Prestasi Raih Juara',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.08__2__e67f9828.png',
      mimeType: 'image/png',
    },
    {
      id: 'promo_osn_19',
      name: 'Poster 19 - Kompetisi Cerdas Generasi Masa Depan',
      file: 'ChatGPT_Image_2_Agu_2026__00.09.08__5__b66ee147.png',
      mimeType: 'image/png',
    },
  ];
  return entries.map((e) => ({
    id: e.id,
    name: e.name,
    mimeType: e.mimeType,
    dataUrl: `/assets/aistudio/${e.file}`,
    enabled: true,
    usedCount: 0,
    uploadedAt,
  }));
}

let legacyFollowUpConfig: LegacyFollowUpConfig = createDefaultLegacyFollowUpConfig();
let legacyFollowUpLogs: LegacyFollowUpLog[] = [];
let legacyFollowUpImages: LegacyFollowUpImageAsset[] = [];

function appendLegacyFollowUpLogInternal(
  entry: Omit<LegacyFollowUpLog, 'id' | 'timestamp'>,
): void {
  legacyFollowUpLogs.unshift({
    ...entry,
    id: `lfu_${Date.now()}_${randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
  });
  if (legacyFollowUpLogs.length > 300) {
    legacyFollowUpLogs = legacyFollowUpLogs.slice(0, 300);
  }
}

function persistLegacyFollowUpStore(): void {
  try {
    ensureLeadSessionDir();
    const payload: PersistedLegacyFollowUpStore = {
      config: legacyFollowUpConfig,
      contacts: Array.from(legacyFollowUpContactsByPhone.values()).sort(
        (a, b) => a.sequenceNumber - b.sequenceNumber,
      ),
      logs: legacyFollowUpLogs.slice(0, 300),
    };
    writeFileSync(LEGACY_FOLLOWUP_STORE_FILE, JSON.stringify(payload), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function persistLegacyFollowUpImages(): void {
  try {
    ensureLeadSessionDir();
    writeFileSync(LEGACY_FOLLOWUP_IMAGES_FILE, JSON.stringify(legacyFollowUpImages), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function loadLegacySeedContactsFromDisk(): LegacyFollowUpContact[] {
  try {
    if (Array.isArray(legacyEvent2SeedData) && legacyEvent2SeedData.length > 0) {
      return deduplicateLegacyParticipants(
        legacyEvent2SeedData as RawLegacyParticipantInput[],
        1,
      );
    }
    if (!existsSync(LEGACY_SEED_JSON_PATH)) return [];
    const parsed = JSON.parse(readFileSync(LEGACY_SEED_JSON_PATH, 'utf8')) as
      | RawLegacyParticipantInput[]
      | { contacts?: RawLegacyParticipantInput[] };
    const rows = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.contacts)
        ? parsed.contacts
        : [];
    if (rows.length === 0) return [];
    return deduplicateLegacyParticipants(rows, 1);
  } catch {
    return [];
  }
}

function loadInitialLegacyFollowUpStore(): void {
  let loadedFromDisk = false;
  try {
    if (existsSync(LEGACY_FOLLOWUP_STORE_FILE)) {
      const parsed = JSON.parse(
        readFileSync(LEGACY_FOLLOWUP_STORE_FILE, 'utf8'),
      ) as Partial<PersistedLegacyFollowUpStore>;
      if (parsed.config && typeof parsed.config === 'object') {
        legacyFollowUpConfig = {
          ...createDefaultLegacyFollowUpConfig(),
          ...parsed.config,
        };
      }
      if (Array.isArray(parsed.contacts) && parsed.contacts.length > 0) {
        for (const c of parsed.contacts) {
          if (c?.phoneDigits) {
            legacyFollowUpContactsByPhone.set(c.phoneDigits, c);
          }
        }
        loadedFromDisk = true;
      }
      if (Array.isArray(parsed.logs)) {
        legacyFollowUpLogs = parsed.logs.slice(0, 300);
      }
    }
  } catch {
    // fallback to seed
  }

  if (!loadedFromDisk || legacyFollowUpContactsByPhone.size === 0) {
    const seeded = loadLegacySeedContactsFromDisk();
    for (const c of seeded) {
      legacyFollowUpContactsByPhone.set(c.phoneDigits, c);
    }
    if (seeded.length > 0) {
      legacyFollowUpConfig.lastRunSummary = `${seeded.length} kontak unik dari database peserta sebelumnya (FU OSN DATA 001 – ${formatLegacyFollowUpContactCode(seeded.length)}) telah dimuat dalam mode Standby Aman.`;
      persistLegacyFollowUpStore();
    }
  }

  try {
    if (existsSync(LEGACY_FOLLOWUP_IMAGES_FILE)) {
      const parsedImgs = JSON.parse(readFileSync(LEGACY_FOLLOWUP_IMAGES_FILE, 'utf8'));
      if (Array.isArray(parsedImgs)) {
        legacyFollowUpImages = parsedImgs.filter(
          (i): i is LegacyFollowUpImageAsset => Boolean(i && i.id && i.dataUrl),
        );
      }
    }
  } catch {
    legacyFollowUpImages = [];
  }

  if (legacyFollowUpImages.length === 0) {
    legacyFollowUpImages = createDefaultLegacyPromoImages();
    persistLegacyFollowUpImages();
  }
}

export function syncLegacyFollowUpWithCbtDb(
  participants: SyncedParticipantRecord[],
  waConnected = false,
): void {
  if (legacyFollowUpContactsByPhone.size === 0) return;
  const nowIso = new Date().toISOString();
  let legacyChanged = false;
  let contactsChanged = false;

  for (const contact of legacyFollowUpContactsByPhone.values()) {
    const matched = findSyncedParticipant(participants, {
      jidOrPhone: contact.phoneDigits,
    });
    const isRegistered = Boolean(matched && isValidRegisteredParticipantForConfirmation(matched));

    if (isRegistered && matched) {
      const registeredName = formatOsnParticipantContactName(matched);
      if (
        contact.status !== 'registered' ||
        contact.contactSavedName !== registeredName ||
        contact.registeredParticipantId !== matched.idPeserta
      ) {
        contact.status = 'registered';
        contact.registeredParticipantId = matched.idPeserta;
        contact.contactSavedName = registeredName;
        contact.updatedAt = nowIso;
        legacyChanged = true;
      }
    } else {
      // Pastikan tersimpan di registry kontak dengan format FU OSN DATA 001 sebelum follow-up
      const existingSaved = savedOsnContactsMap.get(contact.phoneDigits);
      if (!existingSaved || (existingSaved.contactType !== 'registered' && existingSaved.formattedContactName !== contact.contactCode)) {
        savedOsnContactsMap.set(contact.phoneDigits, {
          key: contact.phoneDigits,
          phoneDigits: contact.phoneDigits,
          displayPhone: contact.displayPhone,
          jid: contact.jid,
          contactType: 'legacy',
          leadFirstInboundAt: contact.eventTimestamp || null,
          idPeserta: contact.contactCode,
          namaSiswa: contact.namaAnak,
          namaWali: contact.namaWali,
          sekolah: contact.sekolah,
          kategori: contact.kategori || 'LEAD LAMA',
          mapel: contact.mapel || 'OSN',
          formattedContactName: contact.contactCode,
          syncedToWa: Boolean(existingSaved?.syncedToWa && existingSaved.waSyncedName === contact.contactCode),
          waSyncedName: existingSaved?.waSyncedName ?? null,
          waSyncedAt: existingSaved?.waSyncedAt ?? null,
          updatedAt: nowIso,
        });
        contactsChanged = true;
      }
      if (contact.contactSavedName !== contact.contactCode) {
        contact.contactSavedName = contact.contactCode;
        legacyChanged = true;
      }
      if (existingSaved?.syncedToWa && !contact.contactSyncedToWa) {
        contact.contactSyncedToWa = true;
        legacyChanged = true;
      }
    }
  }

  if (contactsChanged) {
    persistParticipantAutomationStore();
    broadcastRealtimeEvent('saved_contacts_updated', {
      snapshot: getSavedOsnContactsSnapshot(waConnected),
    });
  }
  if (legacyChanged) {
    persistLegacyFollowUpStore();
    broadcastRealtimeEvent('legacy_followup_updated', {
      snapshot: getLegacyFollowUpSnapshot(waConnected),
    });
  }
}

export function getLegacyFollowUpConfig(): LegacyFollowUpConfig {
  const todayWib = getWibDateKey(Date.now());
  if (legacyFollowUpConfig.sentTodayDateWib !== todayWib) {
    legacyFollowUpConfig.sentTodayDateWib = todayWib;
    legacyFollowUpConfig.sentTodayCount = 0;
    legacyFollowUpConfig.batchSentSinceRest = 0;
    legacyFollowUpConfig.restUntilIso = null;
    persistLegacyFollowUpStore();
  }
  return { ...legacyFollowUpConfig };
}

export function getLegacyFollowUpImages(): LegacyFollowUpImageAsset[] {
  return [...legacyFollowUpImages];
}

export function getLegacyFollowUpContactById(id: string): LegacyFollowUpContact | null {
  for (const c of legacyFollowUpContactsByPhone.values()) {
    if (c.id === id) return c;
  }
  return null;
}

export function getLegacyFollowUpContactByPhone(phoneOrJid: string): LegacyFollowUpContact | null {
  const digits = normalizeWaPhoneDigits(phoneOrJid);
  if (!digits) return null;
  return legacyFollowUpContactsByPhone.get(digits) ?? null;
}

export function getNextPendingLegacyFollowUpContact(): LegacyFollowUpContact | null {
  const ordered = Array.from(legacyFollowUpContactsByPhone.values()).sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );
  return ordered.find((c) => c.status === 'pending') ?? null;
}

export function getLegacyFollowUpRecentCaptions(limit = 8): string[] {
  return Array.from(legacyFollowUpContactsByPhone.values())
    .filter((c) => Boolean(c.lastCaptionSent))
    .sort((a, b) => (b.lastFollowUpAt || '').localeCompare(a.lastFollowUpAt || ''))
    .slice(0, limit)
    .map((c) => c.lastCaptionSent || '')
    .filter(Boolean);
}

export function getLegacyFollowUpSnapshot(waConnected = false): LegacyFollowUpSnapshot {
  const cfg = getLegacyFollowUpConfig();
  const contacts = Array.from(legacyFollowUpContactsByPhone.values()).sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );
  const pendingCount = contacts.filter((c) => c.status === 'pending').length;
  const sentCount = contacts.filter((c) => c.status === 'sent').length;
  const registeredCount = contacts.filter((c) => c.status === 'registered').length;
  const complaintAdminCount = contacts.filter((c) => c.status === 'complaint_admin').length;
  const pausedCount = contacts.filter((c) => c.status === 'paused' || c.status === 'skipped').length;
  const failedCount = contacts.filter((c) => c.status === 'failed').length;
  const syncedToWaCount = contacts.filter((c) => c.contactSyncedToWa).length;
  const activeImagesCount = legacyFollowUpImages.filter((i) => i.enabled).length;
  const safeDaily = Math.max(1, cfg.dailyLimit || 35);
  const estimatedDaysRemaining = pendingCount > 0 ? Math.ceil(pendingCount / safeDaily) : 0;

  return {
    config: cfg,
    contacts,
    images: [...legacyFollowUpImages],
    logs: legacyFollowUpLogs.slice(0, 80),
    stats: {
      totalContacts: contacts.length,
      pendingCount,
      sentCount,
      registeredCount,
      complaintAdminCount,
      pausedCount,
      failedCount,
      syncedToWaCount,
      activeImagesCount,
      estimatedDaysRemaining,
      waConnected,
    },
  };
}

export function updateLegacyFollowUpConfig(
  patch: Partial<
    Pick<
      LegacyFollowUpConfig,
      | 'enabled'
      | 'dailyLimit'
      | 'minDelaySeconds'
      | 'maxDelaySeconds'
      | 'activeHoursStart'
      | 'activeHoursEnd'
      | 'respectActiveHours'
      | 'restAfterCount'
      | 'restMinutes'
      | 'useAiUniqueRewrite'
      | 'requirePromoImage'
      | 'seasonLabel'
    >
  >,
  waConnected = false,
): LegacyFollowUpSnapshot {
  const minDelay = Math.max(
    60,
    Math.min(1800, Math.floor(patch.minDelaySeconds ?? legacyFollowUpConfig.minDelaySeconds)),
  );
  const maxDelay = Math.max(
    minDelay + 30,
    Math.min(3600, Math.floor(patch.maxDelaySeconds ?? legacyFollowUpConfig.maxDelaySeconds)),
  );
  const dailyLimit = Math.max(
    5,
    Math.min(80, Math.floor(patch.dailyLimit ?? legacyFollowUpConfig.dailyLimit)),
  );
  const restAfterCount = Math.max(
    3,
    Math.min(30, Math.floor(patch.restAfterCount ?? legacyFollowUpConfig.restAfterCount)),
  );
  const restMinutes = Math.max(
    5,
    Math.min(90, Math.floor(patch.restMinutes ?? legacyFollowUpConfig.restMinutes)),
  );

  const nextEnabled =
    typeof patch.enabled === 'boolean' ? patch.enabled : legacyFollowUpConfig.enabled;
  legacyFollowUpConfig = {
    ...legacyFollowUpConfig,
    ...patch,
    enabled: nextEnabled,
    dailyLimit,
    minDelaySeconds: minDelay,
    maxDelaySeconds: maxDelay,
    restAfterCount,
    restMinutes,
    seasonLabel: (patch.seasonLabel ?? legacyFollowUpConfig.seasonLabel).trim() || 'Season Bulan Ini',
    consecutiveErrors: nextEnabled ? 0 : legacyFollowUpConfig.consecutiveErrors,
    updatedAt: new Date().toISOString(),
  };
  persistLegacyFollowUpStore();
  const snap = getLegacyFollowUpSnapshot(waConnected);
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return snap;
}

export function addLegacyFollowUpImages(
  items: { name: string; mimeType: string; dataUrl: string }[],
  waConnected = false,
): LegacyFollowUpSnapshot {
  const nowIso = new Date().toISOString();
  for (const item of items) {
    if (!item?.dataUrl?.startsWith('data:image/')) continue;
    legacyFollowUpImages.push({
      id: `lfuimg_${Date.now()}_${randomBytes(3).toString('hex')}`,
      name: (item.name || 'Promo OSN').trim().slice(0, 80),
      mimeType: item.mimeType || 'image/jpeg',
      dataUrl: item.dataUrl,
      enabled: true,
      usedCount: 0,
      uploadedAt: nowIso,
    });
  }
  if (legacyFollowUpImages.length > 20) {
    legacyFollowUpImages = legacyFollowUpImages.slice(-20);
  }
  persistLegacyFollowUpImages();
  const snap = getLegacyFollowUpSnapshot(waConnected);
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return snap;
}

export function toggleLegacyFollowUpImage(
  id: string,
  waConnected = false,
): LegacyFollowUpSnapshot {
  const img = legacyFollowUpImages.find((i) => i.id === id);
  if (!img) throw new Error('Gambar promosi tidak ditemukan.');
  img.enabled = !img.enabled;
  persistLegacyFollowUpImages();
  const snap = getLegacyFollowUpSnapshot(waConnected);
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return snap;
}

export function deleteLegacyFollowUpImage(
  id: string,
  waConnected = false,
): LegacyFollowUpSnapshot {
  legacyFollowUpImages = legacyFollowUpImages.filter((i) => i.id !== id);
  persistLegacyFollowUpImages();
  const snap = getLegacyFollowUpSnapshot(waConnected);
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return snap;
}

export function importLegacyFollowUpRows(
  rawRows: RawLegacyParticipantInput[],
  waConnected = false,
): { addedCount: number; skippedDuplicates: number; snapshot: LegacyFollowUpSnapshot } {
  let maxSeq = 0;
  for (const c of legacyFollowUpContactsByPhone.values()) {
    if (c.sequenceNumber > maxSeq) maxSeq = c.sequenceNumber;
  }
  const deduped = deduplicateLegacyParticipants(rawRows, maxSeq + 1);
  let addedCount = 0;
  let skippedDuplicates = 0;
  let nextSeq = maxSeq + 1;

  for (const item of deduped) {
    if (legacyFollowUpContactsByPhone.has(item.phoneDigits)) {
      skippedDuplicates += 1;
      continue;
    }
    const code = formatLegacyFollowUpContactCode(nextSeq);
    legacyFollowUpContactsByPhone.set(item.phoneDigits, {
      ...item,
      sequenceNumber: nextSeq,
      contactCode: code,
      contactSavedName: code,
    });
    nextSeq += 1;
    addedCount += 1;
  }

  if (addedCount > 0) {
    persistLegacyFollowUpStore();
    syncLegacyFollowUpWithCbtDb(externalBridgeState.participants, waConnected);
    recomputeAllAutoLabels();
  }

  const snap = getLegacyFollowUpSnapshot(waConnected);
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return { addedCount, skippedDuplicates, snapshot: snap };
}

export function updateLegacyFollowUpContactStatus(
  id: string,
  status: LegacyFollowUpStatus,
  waConnected = false,
): LegacyFollowUpSnapshot {
  const contact = getLegacyFollowUpContactById(id);
  if (!contact) throw new Error('Kontak database lama tidak ditemukan.');
  contact.status = status;
  contact.updatedAt = new Date().toISOString();
  persistLegacyFollowUpStore();
  const snap = getLegacyFollowUpSnapshot(waConnected);
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return snap;
}

export function markLegacyContactSyncedToWa(phoneDigits: string, savedName: string): void {
  const digits = normalizeWaPhoneDigits(phoneDigits);
  const contact = legacyFollowUpContactsByPhone.get(digits);
  if (!contact) return;
  contact.contactSyncedToWa = true;
  contact.contactSavedName = savedName;
  contact.updatedAt = new Date().toISOString();
  persistLegacyFollowUpStore();
}

export function recordLegacyFollowUpDispatchResult(params: {
  contactId: string;
  success: boolean;
  caption?: string;
  imageId?: string | null;
  imageName?: string | null;
  nextRotationCursor?: number;
  error?: string | null;
  waConnected?: boolean;
}): LegacyFollowUpSnapshot {
  const contact = getLegacyFollowUpContactById(params.contactId);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const todayWib = getWibDateKey(nowMs);

  if (legacyFollowUpConfig.sentTodayDateWib !== todayWib) {
    legacyFollowUpConfig.sentTodayDateWib = todayWib;
    legacyFollowUpConfig.sentTodayCount = 0;
    legacyFollowUpConfig.batchSentSinceRest = 0;
  }

  if (contact) {
    if (params.success) {
      contact.status = 'sent';
      contact.followUpCount += 1;
      contact.lastFollowUpAt = nowIso;
      contact.lastCaptionSent = params.caption || contact.lastCaptionSent;
      contact.lastImageId = params.imageId ?? null;
      contact.lastImageName = params.imageName ?? null;
      contact.lastError = null;
      contact.updatedAt = nowIso;

      legacyFollowUpConfig.sentTodayCount += 1;
      legacyFollowUpConfig.batchSentSinceRest += 1;
      legacyFollowUpConfig.consecutiveErrors = 0;
      if (typeof params.nextRotationCursor === 'number') {
        legacyFollowUpConfig.rotationCursor = params.nextRotationCursor;
      }
      if (params.imageId) {
        const usedImg = legacyFollowUpImages.find((i) => i.id === params.imageId);
        if (usedImg) {
          usedImg.usedCount += 1;
          persistLegacyFollowUpImages();
        }
      }

      const minSec = Math.max(60, legacyFollowUpConfig.minDelaySeconds || 180);
      const maxSec = Math.max(minSec + 30, legacyFollowUpConfig.maxDelaySeconds || 420);
      const jitterSec = minSec + Math.floor(Math.random() * (maxSec - minSec + 1));
      legacyFollowUpConfig.nextRunAt = new Date(nowMs + jitterSec * 1000).toISOString();

      if (legacyFollowUpConfig.batchSentSinceRest >= (legacyFollowUpConfig.restAfterCount || 10)) {
        const restMins = Math.max(5, legacyFollowUpConfig.restMinutes || 20);
        legacyFollowUpConfig.batchSentSinceRest = 0;
        legacyFollowUpConfig.restUntilIso = new Date(nowMs + restMins * 60_000).toISOString();
        legacyFollowUpConfig.lastRunSummary = `Terkirim ke ${contact.contactCode} (${contact.displayPhone}). Istirahat batch ${restMins} menit demi keamanan akun WA.`;
      } else {
        legacyFollowUpConfig.lastRunSummary = `Terkirim ke ${contact.contactCode} (${contact.displayPhone}) · jeda acak berikutnya ${jitterSec} detik.`;
      }
      legacyFollowUpConfig.lastRunAt = nowIso;

      appendLegacyFollowUpLogInternal({
        contactId: contact.id,
        contactCode: contact.contactCode,
        phoneNumber: contact.displayPhone,
        namaAnak: contact.namaAnak,
        captionPreview: (params.caption || '').slice(0, 140),
        imageName: params.imageName ?? null,
        status: 'terkirim',
        detail: params.imageName
          ? `Terkirim dengan gambar "${params.imageName}" + caption unik`
          : 'Terkirim dengan pesan teks unik',
      });
    } else {
      contact.status = 'failed';
      contact.lastError = params.error || 'Gagal mengirim pesan WhatsApp';
      contact.updatedAt = nowIso;
      legacyFollowUpConfig.consecutiveErrors += 1;
      legacyFollowUpConfig.lastRunAt = nowIso;
      if (legacyFollowUpConfig.consecutiveErrors >= 3) {
        legacyFollowUpConfig.enabled = false;
        legacyFollowUpConfig.lastRunSummary =
          'Dijeda otomatis setelah 3 kegagalan berturut-turut demi mencegah penangguhan akun WA.';
      } else {
        legacyFollowUpConfig.nextRunAt = new Date(nowMs + 180_000).toISOString();
        legacyFollowUpConfig.lastRunSummary = `Gagal kirim ke ${contact.contactCode}: ${contact.lastError}`;
      }
      appendLegacyFollowUpLogInternal({
        contactId: contact.id,
        contactCode: contact.contactCode,
        phoneNumber: contact.displayPhone,
        namaAnak: contact.namaAnak,
        captionPreview: (params.caption || '').slice(0, 100),
        imageName: params.imageName ?? null,
        status: 'gagal',
        detail: contact.lastError,
      });
    }
  }

  legacyFollowUpConfig.updatedAt = nowIso;
  persistLegacyFollowUpStore();
  const snap = getLegacyFollowUpSnapshot(Boolean(params.waConnected));
  broadcastRealtimeEvent('legacy_followup_updated', { snapshot: snap });
  return snap;
}

// Hydrate legacy database (961 Event 2 contacts) and reconcile with CBT & labels once on startup
loadInitialLegacyFollowUpStore();
syncLegacyFollowUpWithCbtDb(externalBridgeState.participants, false);
recomputeAllAutoLabels();

// ============================================================================
// WA CS AI CHAT HISTORY LEARNING PERSISTENCE & CBT OSN MASTER EXPORT BUNDLE
// ============================================================================

const CHAT_LEARNING_FILE = join(tmpdir(), 'osn-chat-learning.json');
const CBT_HANDOVER_FILE = join(tmpdir(), 'osn-cbt-handover.json');

let chatHistoryLearningCache: ChatHistoryLearningSnapshot | null = null;
let lastCbtHandoverResultCache: CbtHandoverPushResult | null = null;

function loadInitialChatLearningCache(): void {
  try {
    if (existsSync(CHAT_LEARNING_FILE)) {
      chatHistoryLearningCache = JSON.parse(
        readFileSync(CHAT_LEARNING_FILE, 'utf8'),
      ) as ChatHistoryLearningSnapshot;
    }
  } catch {
    chatHistoryLearningCache = null;
  }
  try {
    if (existsSync(CBT_HANDOVER_FILE)) {
      lastCbtHandoverResultCache = JSON.parse(
        readFileSync(CBT_HANDOVER_FILE, 'utf8'),
      ) as CbtHandoverPushResult;
    }
  } catch {
    lastCbtHandoverResultCache = null;
  }
}

function persistChatLearningCache(): void {
  if (!chatHistoryLearningCache) return;
  try {
    writeFileSync(CHAT_LEARNING_FILE, JSON.stringify(chatHistoryLearningCache, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

export function getLastCbtHandoverPushResult(): CbtHandoverPushResult | null {
  return lastCbtHandoverResultCache;
}

export function recordCbtHandoverPushResult(result: CbtHandoverPushResult): CbtHandoverPushResult {
  lastCbtHandoverResultCache = result;
  try {
    writeFileSync(CBT_HANDOVER_FILE, JSON.stringify(result, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
  broadcastRealtimeEvent('cbt_handover_updated', { result });
  return result;
}

export function getChatHistoryLearningSnapshotCached(): ChatHistoryLearningSnapshot {
  if (!chatHistoryLearningCache) {
    chatHistoryLearningCache = buildChatHistoryLearningSnapshot({
      analyticsRecords,
      botMessages: [],
      participantStates: getParticipantStates(),
      workflowLogs: getWorkflowExecutionLogs(),
      contactLabels: getLabelsSnapshot().contacts,
      manualRegistrations: getManualWaRegistrationsSnapshot().records,
    });
    persistChatLearningCache();
  }
  return chatHistoryLearningCache;
}

export async function refreshChatHistoryLearningSnapshot(
  waMessagesByJid?: Record<string, RealWaMessageItem[]>,
): Promise<ChatHistoryLearningSnapshot> {
  const summary = await getDashboardSummary();
  chatHistoryLearningCache = buildChatHistoryLearningSnapshot({
    analyticsRecords,
    botMessages: summary.botMessages,
    participantStates: getParticipantStates(),
    workflowLogs: getWorkflowExecutionLogs(),
    contactLabels: getLabelsSnapshot().contacts,
    manualRegistrations: getManualWaRegistrationsSnapshot().records,
    waMessagesByJid,
  });
  persistChatLearningCache();
  broadcastRealtimeEvent('chat_learning_updated', {
    totalMessagesAnalyzed: chatHistoryLearningCache.totalMessagesAnalyzed,
    totalContactsAnalyzed: chatHistoryLearningCache.totalContactsAnalyzed,
    learnedAt: chatHistoryLearningCache.learnedAt,
  });
  return chatHistoryLearningCache;
}

export function getChatHistoryPromptContextForPhone(phoneOrJid: string): {
  learnedKnowledgeBlock: string;
  contactMemoryBlock: string;
} {
  const snap = getChatHistoryLearningSnapshotCached();
  return {
    learnedKnowledgeBlock: snap.learnedKnowledgePromptBlock || '',
    contactMemoryBlock: buildContactConversationMemoryBlock(phoneOrJid, snap),
  };
}

export async function buildMasterCbtExportBundle(
  waMessagesByJid?: Record<string, RealWaMessageItem[]>,
): Promise<CbtMasterHandoverBundle> {
  const [summary, learning] = await Promise.all([
    getDashboardSummary(),
    refreshChatHistoryLearningSnapshot(waMessagesByJid),
  ]);
  const bridge = getExternalBridgeSnapshot();
  const manual = getManualWaRegistrationsSnapshot();
  const savedContacts = getSavedOsnContactsSnapshot(false);
  const labels = getLabelsSnapshot();

  return buildCbtMasterHandoverBundle({
    targetBaseUrl: bridge.config.apiBaseUrl || process.env['OSN_EXTERNAL_APP_URL'] || 'https://ujiancbt.ai.studio',
    targetAppId: bridge.config.targetAppId || '8a591da2-9b17-45c6-8274-ea1d5f924f88',
    syncedParticipants: bridge.participants,
    manualWaRegistrations: manual.records,
    savedOsnContacts: savedContacts.contacts,
    dbScores: summary.scores,
    contactLabels: labels.contacts,
    chatLearning: learning,
    lastHandoverResult: lastCbtHandoverResultCache,
  });
}

loadInitialChatLearningCache();
getChatHistoryLearningSnapshotCached();



