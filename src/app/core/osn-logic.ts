import {
  OSN_AUTO_LABELS,
  OSN_BIDANG_LIST,
  type AiThinkingMode,
  type AutomationAutoReplyMode,
  type AutomationAutoReplyRule,
  type BotAiWorkflowConfig,
  type BotMessageItem,
  type BotWorkflowRule,
  type BroadcastAttachmentPayload,
  type CbtExportExamResultRecord,
  type CbtExportRegisteredParticipant,
  type CbtHandoverPushResult,
  type CbtMasterHandoverBundle,
  type ChatAttentionFlag,
  type ChatFlagColor,
  type ChatHistoryContactNote,
  type ChatHistoryLearningSnapshot,
  type ChatHistoryTopicInsight,
  type ContactLabelRecord,
  type FunnelPhase,
  type LeadFollowUpRecord,
  type LeaderboardEntry,
  type LegacyFollowUpConfig,
  type LegacyFollowUpContact,
  type LegacyFollowUpImageAsset,
  type ManualWaRegistrationRecord,
  type MessageAnalyticsRecord,
  type OsnBidang,
  type OsnStage,
  type ParticipantConversationState,
  type RegisteredParticipantAutomationRecord,
  type SavedOsnContactRecord,
  type ScheduledMessageStatus,
  type ScheduledRecurrence,
  ScoreReportItem,
  SimChatMetaSnapshot,
  type StageReminderRound,
  SyncedGeneralInfoItem,
  SyncedParticipantRecord,
  type ThinkingRouteDecision,
  WaConversationSummary,
  type RealWaMessageItem,
  type WorkflowExecutionLog,
} from './osn-models';

export const MAX_PINNED_CHATS = 5;
export const MAX_PINNED_MESSAGES = 5;

export function canPinItem(
  currentPinnedIds: string[],
  targetId: string,
  nextPinned: boolean,
  maxLimit = MAX_PINNED_MESSAGES,
): { allowed: boolean; error?: string; count: number } {
  const uniquePinned = Array.from(new Set(currentPinnedIds.filter(Boolean)));
  const alreadyPinned = uniquePinned.includes(targetId);

  if (!nextPinned) {
    const nextCount = alreadyPinned ? Math.max(0, uniquePinned.length - 1) : uniquePinned.length;
    return { allowed: true, count: nextCount };
  }

  if (alreadyPinned) {
    return { allowed: true, count: uniquePinned.length };
  }

  if (uniquePinned.length >= maxLimit) {
    return {
      allowed: false,
      count: uniquePinned.length,
      error: `Maksimal ${maxLimit} item yang dapat disematkan. Lepas salah satu sematan terlebih dahulu.`,
    };
  }

  return { allowed: true, count: uniquePinned.length + 1 };
}

export function sortChatsPinnedFirst<T extends { isPinned?: boolean; pinnedAt?: number | null }>(
  chats: T[],
  getTimestampMs: (item: T) => number,
): T[] {
  return [...chats].sort((a, b) => {
    const ap = a.isPinned ? 1 : 0;
    const bp = b.isPinned ? 1 : 0;
    if (bp !== ap) return bp - ap;
    if (ap === 1 && bp === 1) {
      const apa = a.pinnedAt ?? 0;
      const bpa = b.pinnedAt ?? 0;
      if (bpa !== apa) return bpa - apa;
    }
    return getTimestampMs(b) - getTimestampMs(a);
  });
}

export function needsLiveCbtCrossCheck(text: string, hasMatchedParticipant: boolean): boolean {
  const lower = (text || '').trim().toLowerCase();
  if (!lower) return false;
  if (lower.startsWith('/jawab') || lower.startsWith('/soal')) {
    return false;
  }
  if (!hasMatchedParticipant) return true;
  const keywords = [
    'id',
    'token',
    'osn-',
    'stu-',
    'status',
    'daftar',
    'simulasi',
    'ujian',
    'cbt',
    'nilai',
    'skor',
    'hasil',
    'juara',
    'lulus',
    'final',
    'tiket',
    'jadwal',
    'tanggal',
    'kapan',
    'biaya',
    'bayar',
    'rekening',
    'kuota',
    'ujiancbt',
    'cek',
    'lupa',
    'peserta',
    'siswa',
    'anak',
    'ananda',
    'kartu',
    'ruang',
  ];
  return keywords.some((k) => lower.includes(k));
}

export interface ScoreCalculationInput {
  stage: OsnStage;
  isCorrect: boolean;
  currentStreak: number;
  responseTimeSec: number;
}

export interface ScoreCalculationResult {
  pointsEarned: number;
  newStreak: number;
  bonusMultiplier: number;
  breakdown: string;
}

export function calculatePracticeScore(
  input: ScoreCalculationInput,
): ScoreCalculationResult {
  if (!input.isCorrect) {
    return {
      pointsEarned: 0,
      newStreak: 0,
      bonusMultiplier: 1,
      breakdown: 'Jawaban kurang tepat · Streak direset ke 0',
    };
  }

  const basePointsByStage: Record<OsnStage, number> = {
    'OSN-K': 20,
    'OSN-P': 35,
    'OSN-N': 50,
    Pelatnas: 75,
  };

  const basePoints = basePointsByStage[input.stage];
  const newStreak = Math.max(1, input.currentStreak + 1);
  const streakBonus = Math.min(25, (newStreak - 1) * 5);
  const speedBonus = input.responseTimeSec > 0 && input.responseTimeSec <= 30 ? 10 : 0;
  const bonusMultiplier = Number((1 + Math.min(0.5, (newStreak - 1) * 0.1)).toFixed(2));
  const pointsEarned = Math.round(basePoints * bonusMultiplier) + streakBonus + speedBonus;

  return {
    pointsEarned,
    newStreak,
    bonusMultiplier,
    breakdown: `Basis ${basePoints} + Bonus Streak ${streakBonus} + Kecepatan ${speedBonus} (x${bonusMultiplier})`,
  };
}

export interface LeaderboardCandidate {
  participantUid: string;
  participantName: string;
  school: string;
  bidang: OsnBidang;
  dailyPoints: number;
  totalPoints: number;
  correctSum: number;
  totalSum: number;
  streakDays: number;
  sessionsToday: number;
}

export function getTierLabel(
  rank: number,
  dailyPoints: number,
): LeaderboardEntry['tierLabel'] {
  if (rank <= 3 && dailyPoints >= 150) return 'Medali Emas';
  if (rank <= 6 && dailyPoints >= 90) return 'Medali Perak';
  if (rank <= 10 && dailyPoints >= 40) return 'Medali Perunggu';
  return 'Finalis';
}

export function buildRankedLeaderboard(
  scores: ScoreReportItem[],
  bidangFilter?: OsnBidang | 'Semua',
): LeaderboardEntry[] {
  const map = new Map<string, LeaderboardCandidate>();

  for (const report of scores) {
    if (bidangFilter && bidangFilter !== 'Semua' && report.bidang !== bidangFilter) {
      continue;
    }
    const existing = map.get(report.participantUid);
    const isToday = isSameUtcOrLocalDay(report.createdAt);
    const dailyDelta = isToday ? report.scoreEarned : 0;

    if (!existing) {
      map.set(report.participantUid, {
        participantUid: report.participantUid,
        participantName: report.participantName,
        school: report.school,
        bidang: report.bidang,
        dailyPoints: dailyDelta,
        totalPoints: report.scoreEarned,
        correctSum: report.correctCount,
        totalSum: report.totalCount,
        streakDays: report.streakCount,
        sessionsToday: isToday ? 1 : 0,
      });
    } else {
      existing.dailyPoints += dailyDelta;
      existing.totalPoints += report.scoreEarned;
      existing.correctSum += report.correctCount;
      existing.totalSum += report.totalCount;
      existing.streakDays = Math.max(existing.streakDays, report.streakCount);
      if (isToday) {
        existing.sessionsToday += 1;
      }
    }
  }

  const sorted = Array.from(map.values()).sort((a, b) => {
    if (b.dailyPoints !== a.dailyPoints) return b.dailyPoints - a.dailyPoints;
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    const accB = b.totalSum > 0 ? b.correctSum / b.totalSum : 0;
    const accA = a.totalSum > 0 ? a.correctSum / a.totalSum : 0;
    if (accB !== accA) return accB - accA;
    return b.streakDays - a.streakDays;
  });

  return sorted.map((item, idx) => {
    const rank = idx + 1;
    const accuracyPct =
      item.totalSum > 0 ? Math.min(100, Math.round((item.correctSum / item.totalSum) * 100)) : 0;
    return {
      rank,
      participantUid: item.participantUid,
      participantName: item.participantName,
      school: item.school,
      bidang: item.bidang,
      dailyPoints: item.dailyPoints,
      totalPoints: item.totalPoints,
      accuracyPct,
      streakDays: item.streakDays,
      tierLabel: getTierLabel(rank, item.dailyPoints),
      sessionsToday: item.sessionsToday,
    };
  });
}

function isSameUtcOrLocalDay(isoDate: string): boolean {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return true;
  const now = new Date();
  return (
    parsed.getUTCFullYear() === now.getUTCFullYear() &&
    parsed.getUTCMonth() === now.getUTCMonth() &&
    parsed.getUTCDate() === now.getUTCDate()
  );
}

export type BotCommandType =
  | 'soal'
  | 'jawab'
  | 'jadwal'
  | 'materi'
  | 'peringkat'
  | 'skor'
  | 'bantuan'
  | 'ai_query';

export interface ParsedBotCommand {
  commandType: BotCommandType;
  argument: string;
  detectedBidang: OsnBidang | null;
}

export function detectBidangFromText(text: string): OsnBidang | null {
  const lower = text.toLowerCase();
  for (const b of OSN_BIDANG_LIST) {
    if (lower.includes(b.toLowerCase())) {
      return b;
    }
  }
  if (lower.includes('komputer') || lower.includes('coding') || lower.includes('dp') || lower.includes('algoritma')) {
    return 'Informatika';
  }
  if (lower.includes('mtk') || lower.includes('aljabar') || lower.includes('kombinatorik')) {
    return 'Matematika';
  }
  return null;
}

export function parseWhatsAppCommand(input: string): ParsedBotCommand {
  const trimmed = input.trim();
  const detectedBidang = detectBidangFromText(trimmed);

  if (!trimmed.startsWith('/')) {
    return {
      commandType: 'ai_query',
      argument: trimmed,
      detectedBidang,
    };
  }

  const spaceIdx = trimmed.indexOf(' ');
  const cmdRaw = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase();
  const arg = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

  switch (cmdRaw) {
    case '/soal':
      return { commandType: 'soal', argument: arg, detectedBidang };
    case '/tanya':
      return { commandType: 'ai_query', argument: arg || 'Bantu jawab soal latihan OSN.', detectedBidang };
    case '/jawab':
      return { commandType: 'jawab', argument: arg.toUpperCase(), detectedBidang };
    case '/jadwal':
      return { commandType: 'jadwal', argument: arg, detectedBidang };
    case '/materi':
      return { commandType: 'materi', argument: arg, detectedBidang };
    case '/peringkat':
    case '/leaderboard':
      return { commandType: 'peringkat', argument: arg, detectedBidang };
    case '/skor':
    case '/lapor':
      return { commandType: 'skor', argument: arg, detectedBidang };
    case '/bantuan':
    case '/help':
    case '/menu':
      return { commandType: 'bantuan', argument: arg, detectedBidang };
    default:
      return { commandType: 'ai_query', argument: trimmed, detectedBidang };
  }
}

export function validateScoreReportInput(payload: {
  participantName?: string;
  bidang?: string;
  sessionTitle?: string;
  correctCount?: number;
  totalCount?: number;
}): { valid: boolean; error?: string } {
  if (!payload.participantName || payload.participantName.trim().length < 2) {
    return { valid: false, error: 'Nama peserta wajib diisi minimal 2 karakter.' };
  }
  if (!payload.bidang || !OSN_BIDANG_LIST.includes(payload.bidang as OsnBidang)) {
    return { valid: false, error: 'Bidang OSN tidak valid.' };
  }
  if (!payload.sessionTitle || payload.sessionTitle.trim().length < 3) {
    return { valid: false, error: 'Judul sesi latihan wajib diisi minimal 3 karakter.' };
  }
  const total = Number(payload.totalCount ?? 0);
  const correct = Number(payload.correctCount ?? 0);
  if (!Number.isInteger(total) || total < 1 || total > 500) {
    return { valid: false, error: 'Jumlah total soal harus bilangan bulat antara 1 sampai 500.' };
  }
  if (!Number.isInteger(correct) || correct < 0 || correct > total) {
    return { valid: false, error: 'Jumlah jawaban benar tidak boleh melebihi total soal.' };
  }
  return { valid: true };
}

export function validateCompetitionInput(payload: {
  title?: string;
  eventDate?: string;
  location?: string;
}): { valid: boolean; error?: string } {
  if (!payload.title || payload.title.trim().length < 3) {
    return { valid: false, error: 'Judul kompetisi minimal 3 karakter.' };
  }
  if (!payload.eventDate || payload.eventDate.trim().length < 8) {
    return { valid: false, error: 'Tanggal pelaksanaan wajib diisi (contoh: 2026-12-04 08:00).' };
  }
  if (!payload.location || payload.location.trim().length < 2) {
    return { valid: false, error: 'Lokasi atau platform pelaksanaan wajib diisi.' };
  }
  return { valid: true };
}

const KNOWN_WA_CONTACTS: Record<
  string,
  { participantName: string; school: string; isGroup?: boolean }
> = {
  '+62812-3456-7890': {
    participantName: 'Raka Pratama',
    school: 'SMA Negeri 1 Yogyakarta',
  },
  '+62812-8891-4402': {
    participantName: 'Nadia Kusuma',
    school: 'SMA Negeri 8 Jakarta',
  },
  '+62813-8821-4402': {
    participantName: 'Nadia Kusuma',
    school: 'SMA Negeri 8 Jakarta',
  },
  '+62857-1904-2211': {
    participantName: 'Farhan Al-Ghifari',
    school: 'MAN Insan Cendekia Serpong',
  },
  '+62811-2026-0000': {
    participantName: 'Grup Kontingen OSN-N',
    school: 'Broadcast Resmi Olimpiade',
    isGroup: true,
  },
};

export function groupBotConversations(
  messages: BotMessageItem[],
  leaderboard: LeaderboardEntry[],
  simChatMeta?: Partial<SimChatMetaSnapshot>,
): WaConversationSummary[] {
  const byPhone = new Map<string, WaConversationSummary>();
  const archivedSet = new Set(simChatMeta?.archivedPhones ?? []);
  const pinnedMap = simChatMeta?.pinnedPhones ?? {};
  const pinnedMsgsByPhone = simChatMeta?.pinnedMessageIdsByPhone ?? {};
  const flagsByPhone = simChatMeta?.chatFlagsByPhone ?? {};

  for (const msg of messages) {
    const phone = msg.phoneNumber || '+62812-3456-7890';
    const known = KNOWN_WA_CONTACTS[phone];
    const lbMatch = leaderboard.find(
      (entry) =>
        entry.participantUid === msg.participantUid ||
        (known && entry.participantName === known.participantName),
    );
    const derivedName =
      known?.participantName ||
      lbMatch?.participantName ||
      formatParticipantNameFromUid(msg.participantUid, phone);
    const derivedSchool = known?.school || lbMatch?.school || 'Peserta OSN Terdaftar';
    const isGroup = Boolean(known?.isGroup || phone.endsWith('0000'));
    const pinnedAt = typeof pinnedMap[phone] === 'number' ? pinnedMap[phone] : null;
    const pinnedMsgCount = Object.keys(pinnedMsgsByPhone[phone] ?? {}).length;

    const existing = byPhone.get(phone);
    if (!existing) {
      byPhone.set(phone, {
        phoneNumber: phone,
        participantName: derivedName,
        school: derivedSchool,
        bidang: msg.bidang,
        isGroup,
        lastMessage: msg.messageText,
        lastSender: msg.sender,
        lastTimestamp: msg.createdAt,
        messageCount: 1,
        dailyPoints: lbMatch?.dailyPoints ?? 0,
        isArchived: archivedSet.has(phone),
        isPinned: pinnedAt !== null,
        pinnedAt,
        pinnedMessagesCount: pinnedMsgCount,
        attentionFlag: flagsByPhone[phone] ?? null,
      });
    } else {
      existing.messageCount += 1;
      existing.bidang = msg.bidang;
      existing.lastMessage = msg.messageText;
      existing.lastSender = msg.sender;
      existing.lastTimestamp = msg.createdAt;
      if (lbMatch) {
        existing.dailyPoints = lbMatch.dailyPoints;
      }
    }
  }

  return sortChatsPinnedFirst(Array.from(byPhone.values()), (item) => {
    const parsed = Date.parse(item.lastTimestamp);
    return Number.isNaN(parsed) ? 0 : parsed;
  });
}

function formatParticipantNameFromUid(uid: string, fallbackPhone: string): string {
  const cleaned = uid.replace(/^(wa|guest|api)-/, '').replace(/-/g, ' ').trim();
  if (!cleaned || cleaned === 'demo peserta' || cleaned === 'peserta') {
    return `Peserta ${fallbackPhone.slice(-4)}`;
  }
  return cleaned
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export interface WorkflowMatchResult {
  allowed: boolean;
  blockReason?: string;
  matchedRule: BotWorkflowRule | null;
  shouldTriggerAi: boolean;
  handoffTriggered?: boolean;
  outsideHoursTriggered?: boolean;
}

function normalizeFilterEntry(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed.split('@')[0].replace(/\D/g, '') || trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits || trimmed;
}

function parseHHMMToMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isWithinWorkingHours(
  config: Pick<BotAiWorkflowConfig, 'workingHoursEnabled' | 'workingHoursStart' | 'workingHoursEnd'>,
  minutesOfDay?: number,
): boolean {
  if (!config.workingHoursEnabled) return true;
  const startMin = parseHHMMToMinutes(config.workingHoursStart);
  const endMin = parseHHMMToMinutes(config.workingHoursEnd);
  if (startMin === null || endMin === null) return true;

  let currentMin = minutesOfDay;
  if (typeof currentMin !== 'number') {
    const now = new Date();
    // Gunakan zona waktu WIB (UTC+7) secara konsisten di server/browser Indonesia
    const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
    currentMin = (utcMinutes + 7 * 60) % (24 * 60);
  }

  if (startMin <= endMin) {
    return currentMin >= startMin && currentMin <= endMin;
  }
  return currentMin >= startMin || currentMin <= endMin;
}

export function matchWorkflowRule(params: {
  text: string;
  isGroup: boolean;
  hasImage: boolean;
  jidOrPhone: string;
  config: BotAiWorkflowConfig;
  currentMinutesOfDay?: number;
}): WorkflowMatchResult {
  const { text, isGroup, hasImage, jidOrPhone, config, currentMinutesOfDay } = params;
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  // Contact filter check (whitelist / blacklist)
  if (config.contactFilterMode !== 'all') {
    const senderKey = normalizeFilterEntry(jidOrPhone);
    const listed = config.contactFilterList.map(normalizeFilterEntry).filter(Boolean);
    const isMatchedInList = listed.some(
      (item) => item === senderKey || (item.length >= 6 && senderKey.endsWith(item)),
    );
    if (config.contactFilterMode === 'blacklist' && isMatchedInList) {
      return {
        allowed: false,
        blockReason: 'Kontak termasuk dalam daftar pengecualian (Blacklist).',
        matchedRule: null,
        shouldTriggerAi: false,
      };
    }
    if (config.contactFilterMode === 'whitelist' && !isMatchedInList) {
      return {
        allowed: false,
        blockReason: 'Kontak tidak ada di daftar yang diizinkan (Whitelist).',
        matchedRule: null,
        shouldTriggerAi: false,
      };
    }
  }

  // Private vs Group permission
  if (!isGroup && !config.replyInPrivate) {
    return {
      allowed: false,
      blockReason: 'Auto-reply untuk chat pribadi sedang dinonaktifkan.',
      matchedRule: null,
      shouldTriggerAi: false,
    };
  }
  if (isGroup && !config.replyInGroups) {
    return {
      allowed: false,
      blockReason: 'Auto-reply untuk grup WhatsApp sedang dinonaktifkan.',
      matchedRule: null,
      shouldTriggerAi: false,
    };
  }

  // Human handoff escalation check
  const handoffKeywords = (config.humanHandoffKeywords || '')
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  if (handoffKeywords.length > 0 && handoffKeywords.some((k) => lower.includes(k))) {
    return {
      allowed: true,
      matchedRule: null,
      shouldTriggerAi: false,
      handoffTriggered: true,
    };
  }

  // Working hours check
  if (config.workingHoursEnabled && !isWithinWorkingHours(config, currentMinutesOfDay)) {
    if (config.outsideHoursMode === 'abaikan') {
      return {
        allowed: false,
        blockReason: `Pesan masuk di luar jam operasional (${config.workingHoursStart}–${config.workingHoursEnd} WIB).`,
        matchedRule: null,
        shouldTriggerAi: false,
      };
    }
    if (config.outsideHoursMode === 'kirim_pesan_tutup') {
      return {
        allowed: true,
        matchedRule: null,
        shouldTriggerAi: false,
        outsideHoursTriggered: true,
      };
    }
  }

  const groupPrefix = (config.groupPrefix || '/').trim().toLowerCase();
  const hasGroupPrefix =
    trimmed.startsWith('/') || (groupPrefix.length > 0 && lower.startsWith(groupPrefix));

  // Evaluate enabled workflow rules in priority order
  for (const rule of config.rules) {
    if (!rule.enabled) continue;
    if (rule.scope === 'private_only' && isGroup) continue;
    if (rule.scope === 'group_only' && !isGroup) continue;

    if (rule.triggerType === 'media_image') {
      if (hasImage) {
        if (isGroup && config.groupTriggerPrefixOnly && !hasGroupPrefix && !lower.includes('soal')) {
          continue;
        }
        return {
          allowed: true,
          matchedRule: rule,
          shouldTriggerAi: rule.actionType === 'ai_reply',
        };
      }
      continue;
    }

    if (rule.triggerType === 'prefix') {
      const prefixes = rule.triggerPattern
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean);
      if (prefixes.some((p) => lower.startsWith(p))) {
        return {
          allowed: true,
          matchedRule: rule,
          shouldTriggerAi: rule.actionType === 'ai_reply',
        };
      }
      continue;
    }

    if (rule.triggerType === 'keyword') {
      const keywords = rule.triggerPattern
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (keywords.some((k) => lower.includes(k))) {
        return {
          allowed: true,
          matchedRule: rule,
          shouldTriggerAi: rule.actionType === 'ai_reply',
        };
      }
      continue;
    }

    if (rule.triggerType === 'any_text' && trimmed.length > 0) {
      if (isGroup && config.groupTriggerPrefixOnly && !hasGroupPrefix) {
        continue;
      }
      return {
        allowed: true,
        matchedRule: rule,
        shouldTriggerAi: rule.actionType === 'ai_reply',
      };
    }
  }

  // Fallback for group prefix guard when no specific rule matched
  if (isGroup && config.groupTriggerPrefixOnly && !hasGroupPrefix) {
    return {
      allowed: false,
      blockReason: `Pesan grup diabaikan karena tidak diawali prefix "${config.groupPrefix || '/'}".`,
      matchedRule: null,
      shouldTriggerAi: false,
    };
  }

  return {
    allowed: true,
    matchedRule: null,
    shouldTriggerAi: trimmed.length > 0 || (hasImage && config.analyzeIncomingImages),
  };
}

export interface ParsedManualWaRegistration {
  isManualRegistration: boolean;
  namaSiswa: string;
  sekolah: string;
  jenjangKelas: string;
  mapel: string;
  namaWali: string;
  domisili: string;
  nomorWa: string;
  filledFieldCount: number;
}

function cleanManualRegValue(raw: string | undefined): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/^[\s:*•\-–—]+/, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  if (
    !cleaned ||
    /^[-–—_.?]+$/.test(cleaned) ||
    /^\((?:paud|tk|sd|smp|sma|contoh|isi|opsional)[^)]*\)$/i.test(cleaned) ||
    /^(?:kosong|belum ada)$/i.test(cleaned)
  ) {
    return '';
  }
  return cleaned.slice(0, 120);
}

export function parseManualWaRegistration(text: string): ParsedManualWaRegistration {
  const empty: ParsedManualWaRegistration = {
    isManualRegistration: false,
    namaSiswa: '',
    sekolah: '',
    jenjangKelas: '',
    mapel: '',
    namaWali: '',
    domisili: '',
    nomorWa: '',
    filledFieldCount: 0,
  };
  const trimmed = (text || '').trim();
  if (!trimmed || trimmed.startsWith('/')) return empty;

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[•\-*▪▫\d.)]+\s*/, '').trim())
    .filter(Boolean);

  let namaSiswa = '';
  let sekolah = '';
  let jenjangKelas = '';
  let mapel = '';
  let namaWali = '';
  let domisili = '';
  let nomorWa = '';

  const assignField = (labelRaw: string, valRaw: string) => {
    const lbl = labelRaw.toLowerCase();
    const val = cleanManualRegValue(valRaw);
    if (!val) return;
    if (/(?:nama\s*(?:lengkap\s*)?(?:ananda|anak|siswa|peserta)|^ananda$|^peserta$)/i.test(lbl)) {
      if (!namaSiswa) namaSiswa = val;
    } else if (/(?:asal\s*sekolah|nama\s*sekolah|^sekolah$)/i.test(lbl)) {
      if (!sekolah) sekolah = val;
    } else if (/(?:jenjang|kelas|kategori)/i.test(lbl)) {
      if (!jenjangKelas) jenjangKelas = val;
    } else if (/(?:bidang|mapel|mata\s*pelajaran|lomba|olimpiade)/i.test(lbl)) {
      if (!mapel) mapel = val;
    } else if (/(?:nama\s*(?:ayah\/?bunda|bunda\/?ayah|orang\s*tua|wali)|^wali$|^orang\s*tua$)/i.test(lbl)) {
      if (!namaWali) namaWali = val;
    } else if (/(?:domisili|kota|kabupaten|asal\s*(?:kota|daerah)|alamat|wilayah)/i.test(lbl)) {
      if (!domisili) domisili = val;
    } else if (/(?:no\.?\s*(?:wa|hp|telepon|telp|whatsapp)|nomor\s*(?:wa|hp|whatsapp))/i.test(lbl)) {
      if (!nomorWa) nomorWa = val;
    }
  };

  for (const line of lines) {
    const match = /^([A-Za-z0-9/().\s]{2,42}?)\s*[:=]\s*(.+)$/.exec(line);
    if (match) {
      assignField(match[1], match[2]);
    }
  }

  // Fallback inline/comma-separated labeled extraction if single-line
  if (!namaSiswa) {
    const inlineSiswa =
      /(?:nama[ \t]*(?:lengkap[ \t]*)?(?:ananda|anak|siswa|peserta))[ \t]*[:=-][ \t]*([A-Za-z][A-Za-z '.]{1,48}?)(?=(?:,|;|\r|\n|asal[ \t]*sekolah|sekolah|jenjang|kelas|kategori|bidang|mapel|nama[ \t]*(?:wali|ayah|bunda)|domisili|kota|no\.?[ \t]*(?:wa|hp)|$))/i.exec(
        trimmed,
      );
    if (inlineSiswa?.[1]) namaSiswa = cleanManualRegValue(inlineSiswa[1]);
  }
  if (!sekolah) {
    const inlineSekolah =
      /(?:asal[ \t]*sekolah|nama[ \t]*sekolah|sekolah)[ \t]*[:=-][ \t]*([A-Za-z0-9][A-Za-z0-9 '.-]{1,50}?)(?=(?:,|;|\r|\n|jenjang|kelas|kategori|bidang|mapel|nama[ \t]*(?:wali|ayah|bunda)|domisili|kota|no\.?[ \t]*(?:wa|hp)|$))/i.exec(
        trimmed,
      );
    if (inlineSekolah?.[1]) sekolah = cleanManualRegValue(inlineSekolah[1]);
  }
  if (!jenjangKelas) {
    const inlineKelas =
      /(?:jenjang(?:[ \t]*\/[ \t]*kelas)?|kelas|kategori)[ \t]*[:=-][ \t]*([A-Za-z0-9][A-Za-z0-9 /().-]{1,36}?)(?=(?:,|;|\r|\n|bidang|mapel|nama[ \t]*(?:wali|ayah|bunda)|domisili|kota|no\.?[ \t]*(?:wa|hp)|$))/i.exec(
        trimmed,
      );
    if (inlineKelas?.[1]) jenjangKelas = cleanManualRegValue(inlineKelas[1]);
  }
  if (!mapel) {
    const inlineMapel =
      /(?:bidang(?:[ \t]*\/[ \t]*mapel(?:[ \t]*lomba)?)?|mapel|mata[ \t]*pelajaran)[ \t]*[:=-][ \t]*([A-Za-z][A-Za-z ,&/.-]{1,50}?)(?=(?:,|;|\r|\n|nama[ \t]*(?:wali|ayah|bunda)|domisili|kota|no\.?[ \t]*(?:wa|hp)|$))/i.exec(
        trimmed,
      );
    if (inlineMapel?.[1]) mapel = cleanManualRegValue(inlineMapel[1]);
  }

  const filledFields = [
    namaSiswa,
    sekolah,
    jenjangKelas,
    mapel,
    namaWali,
    domisili,
    nomorWa,
  ].filter(Boolean);
  const hasRealStudentName = namaSiswa.replace(/[^a-z]/gi, '').length >= 2;
  const hasSecondaryParticipantInfo = Boolean(sekolah || jenjangKelas || mapel);
  const looksLikeQuestionOnly =
    /\b(?:bagaimana|gimana|caranya|apakah|contoh\s+format|minta\s+format|formatnya\s+apa)\b/i.test(
      trimmed,
    ) && !hasRealStudentName;

  const isManualRegistration =
    !looksLikeQuestionOnly &&
    ((hasRealStudentName && hasSecondaryParticipantInfo) || filledFields.length >= 3);

  return {
    isManualRegistration,
    namaSiswa,
    sekolah,
    jenjangKelas,
    mapel,
    namaWali,
    domisili,
    nomorWa,
    filledFieldCount: filledFields.length,
  };
}

export function buildManualWaRegistrationConfirmationReply(
  reg: ParsedManualWaRegistration,
  opts?: {
    isNewLead?: boolean;
    portalUrl?: string;
    personaName?: string;
  },
): string {
  const portal = opts?.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const persona = opts?.personaName?.trim() || 'Naura';
  const grupUrl = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
  const saluranUrl = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';

  const detailLines = [
    reg.namaSiswa ? `• *Nama Lengkap Ananda*: ${reg.namaSiswa}` : '',
    reg.sekolah ? `• *Asal Sekolah*: ${reg.sekolah}` : '',
    reg.jenjangKelas ? `• *Jenjang / Kelas*: ${reg.jenjangKelas}` : '',
    reg.mapel ? `• *Bidang / Mapel Lomba*: ${reg.mapel}` : '',
    reg.namaWali ? `• *Nama Wali*: ${reg.namaWali}` : '',
    reg.domisili ? `• *Domisili*: ${reg.domisili}` : '',
    reg.nomorWa ? `• *No. WA Terdaftar*: ${reg.nomorWa}` : '',
  ].filter(Boolean);

  const missingHints: string[] = [];
  if (!reg.namaSiswa) missingHints.push('Nama Lengkap Ananda');
  if (!reg.sekolah) missingHints.push('Asal Sekolah');
  if (!reg.jenjangKelas) missingHints.push('Jenjang / Kelas');
  if (!reg.mapel) missingHints.push('Bidang / Mapel Lomba');

  const lines: string[] = [
    opts?.isNewLead
      ? `Halo / Assalamu'alaikum Ayah/Bunda ☺️ Perkenalkan, saya *${persona}* dari layanan pendampingan resmi *ATMA OSN 2026* bersama LKP Prestasi Nusantara (terkurasi resmi Puspresnas).`
      : `Alhamdulillah, terima kasih banyak ya Ayah/Bunda 🙏😊 Data pendaftaran manual Ananda sudah *${persona}* terima dengan baik dan langsung tercatat rapi di sistem kami.`,
    `Nomor WhatsApp ini juga sudah otomatis ditandai dengan label *DAFTAR MANUAL WA* agar segera diproses oleh tim pendaftaran kami ya Ayah/Bunda ✨📋`,
    `📝 *Ringkasan Data Pendaftaran Manual:*\n${detailLines.join('\n')}`,
  ];

  if (missingHints.length > 0) {
    lines.push(
      `Supaya datanya makin lengkap untuk kartu peserta, Ayah/Bunda boleh sekalian melengkapi bagian berikut jika berkenan: *${missingHints.join(', ')}* ya 😊`,
    );
  }

  lines.push(
    `Sementara menunggu verifikasi aktif di sistem, Ayah/Bunda juga bisa memantau portal resmi *${portal}* serta wajib bergabung ke kanal info resmi peserta:\n• *Grup WA Peserta*: ${grupUrl}\n• *Saluran WA Update*: ${saluranUrl}\n\nKalau ingin melihat *Menu 1–9* lainnya, Ayah/Bunda cukup ketik angka *0* atau *menu* kapan saja ya 🤗`,
  );

  return ensureViaPersonaFormatting(lines.join('\n\n'), {
    isNewLead: false,
    personaName: persona,
    seed: (reg.namaSiswa || '').length + detailLines.length,
  });
}

export function extractParticipantVariables(
  text: string,
  current?: Partial<ParticipantConversationState>,
): {
  namaWali: string;
  namaSiswa: string;
  jenjangKelas: string;
  idPeserta: string;
  newlyDetectedId: boolean;
} {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  let namaWali = current?.namaWali || '';
  let namaSiswa = current?.namaSiswa || '';
  let jenjangKelas = current?.jenjangKelas || '';
  let idPeserta = current?.idPeserta || '';
  let newlyDetectedId = false;

  const manualReg = parseManualWaRegistration(trimmed);
  if (manualReg.namaWali) namaWali = manualReg.namaWali;
  if (manualReg.namaSiswa) namaSiswa = manualReg.namaSiswa;
  if (manualReg.jenjangKelas) jenjangKelas = manualReg.jenjangKelas;

  // Ekstrak Nama Wali
  const waliMatch =
    /(?:nama\s+(?:saya|wali|ibu|bapak|ayah|bunda)|saya\s+(?:ibu|bapak|ayah|bunda|wali)|dengan\s+(?:ibu|bapak|ayah|bunda))\s*[:-]?\s*([A-Za-z][A-Za-z\s'.]{1,40}?)(?:,|\.|;|\n|$|\s+(?:dari|di|kota|asal|nama\s+anak|ananda|siswa|kelas|id))/i.exec(
      trimmed,
    );
  if (waliMatch?.[1]) {
    namaWali = waliMatch[1].trim();
  }

  // Ekstrak Nama Siswa / Ananda
  if (!manualReg.namaSiswa) {
    const siswaMatch =
      /(?:nama\s+(?:ananda|anak|siswa|peserta|lengkap\s+(?:ananda|anak))|ananda)\s*[:-]?\s*([A-Za-z][A-Za-z\s'.]{1,40}?)(?:,|\.|;|\n|$|\s+(?:kelas|jenjang|sd|smp|sma|id|nomor|asal\s+sekolah|sekolah))/i.exec(
        trimmed,
      );
    if (siswaMatch?.[1]) {
      namaSiswa = siswaMatch[1].trim();
    }
  }

  // Ekstrak Kelas / Jenjang
  if (!manualReg.jenjangKelas) {
    const jenjangMatch =
      /(?:kelas\s*\d{1,2}(?:\s*(?:sd|mi|smp|mts|sma|ma|smk))?|(?:sd|mi|smp|mts|sma|ma)\s*kelas\s*\d{1,2}|jenjang\s*(?:paud|tk|sd|mi|smp|mts|sma|ma))/i.exec(
        trimmed,
      );
    if (jenjangMatch?.[0]) {
      jenjangKelas = jenjangMatch[0].trim();
    }
  }

  // Ekstrak ID Peserta (hindari salah deteksi jika pengguna sedang bilang "lupa id")
  const isForgettingId = lower.includes('lupa id') || lower.includes('id hilang') || lower.includes('lupa password');
  if (!isForgettingId) {
    const explicitIdMatch =
      /(?:id\s*(?:peserta|pendaftaran|ujian)?\s*[:=#-]?\s*)([A-Z]{2,6}-?\d{2,8}(?:-\d{2,6})?|\d{4,10})/i.exec(
        trimmed,
      );
    const standaloneIdMatch = /^\s*(OSN[-_]?\d{3,10}|[A-Z]{2,5}-\d{3,8})\s*$/i.exec(trimmed);
    const detected = explicitIdMatch?.[1] || standaloneIdMatch?.[1];
    if (detected) {
      const normalizedId = detected.toUpperCase();
      if (normalizedId !== idPeserta) {
        newlyDetectedId = true;
      }
      idPeserta = normalizedId;
    }
  }

  return {
    namaWali,
    namaSiswa,
    jenjangKelas,
    idPeserta,
    newlyDetectedId,
  };
}

export function detectFrustrationOrFailure(text: string): boolean {
  const lower = text.toLowerCase();
  const indicators = [
    'gagal',
    'gak bisa',
    'ga bisa',
    'nggak bisa',
    'tidak bisa',
    'bingung',
    'masih belum',
    'belum bisa',
    'error',
    'tidak ketemu',
    'gak ketemu',
    'susah',
    'ribet',
    'tetap blank',
    'masih blank',
    'tolong bantuin',
  ];
  return indicators.some((ind) => lower.includes(ind));
}

export function inferNextFunnelPhase(
  text: string,
  currentPhase: FunnelPhase,
  newlyDetectedId: boolean,
): FunnelPhase {
  if (newlyDetectedId) return 'konfirmasi_id_simulasi';
  const lower = text.trim().toLowerCase();

  if (lower === 'gas' || lower.includes('siap simulasi') || lower.includes('coba simulasi')) {
    return 'siap_simulasi';
  }
  if (lower === 'sudah' || lower.includes('sudah terbuka') || lower.includes('sudah buka') || lower.includes('udah kebuka')) {
    return 'panduan_langkah_2';
  }
  if (lower === 'mau' || lower.includes('mau daftar') || lower.includes('siap daftar') || lower.includes('pandu')) {
    return 'panduan_langkah_1';
  }
  if (lower.includes('tiket final') || lower.includes('babak final') || lower.includes('lulus')) {
    return 'closing_final';
  }
  return currentPhase;
}

export function renderWorkflowVariables(
  template: string,
  opts: {
    senderName: string;
    phone?: string;
    config?: Partial<BotAiWorkflowConfig>;
    state?: Partial<ParticipantConversationState>;
  },
): string {
  // SELALU gunakan sapaan Bunda/Ayah (bukan nama kontak / nama profil WhatsApp)
  const wali = 'Bunda/Ayah';
  const siswa = opts.state?.namaSiswa?.trim() || 'Ananda';
  const jenjang = opts.state?.jenjangKelas?.trim() || 'OSN';
  const idPeserta = opts.state?.idPeserta?.trim() || 'OSN-TERDAFTAR';
  const portalUrl = opts.config?.registrationPortalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const finalUrl = opts.config?.finalRegistrationUrl?.trim() || 'https://ujiancbt.ai.studio/final';

  return template
    .replaceAll('{{nama}}', wali)
    .replaceAll('{{nama_bot}}', opts.config?.botPersonaName || 'Naura')
    .replaceAll('{{nomor}}', opts.phone || '')
    .replaceAll('{{link_pendaftaran}}', portalUrl)
    .replaceAll('{{link_final}}', finalUrl)
    .replaceAll('[Link Final]', finalUrl)
    .replaceAll('[Variabel_Wali]', wali)
    .replaceAll('[Variabel_Siswa]', siswa)
    .replaceAll('[Variabel_Jenjang]', jenjang)
    .replaceAll('[Variabel_ID]', idPeserta);
}

export function evaluateSopSpecialTransition(params: {
  text: string;
  config: BotAiWorkflowConfig;
  state: ParticipantConversationState;
  newlyDetectedId: boolean;
  isFailureMessage: boolean;
}): {
  triggered: boolean;
  ruleName: string;
  replyTemplate: string;
  isFrustrationFallback?: boolean;
  isIdConfirmation?: boolean;
} | null {
  const { config, state, newlyDetectedId, isFailureMessage } = params;
  const persona = config.botPersonaName?.trim() || 'Naura';

  if (newlyDetectedId && state.idPeserta) {
    return {
      triggered: true,
      ruleName: 'Fase 3: Konfirmasi ID Peserta & Panduan Simulasi Lengkap',
      isIdConfirmation: true,
      replyTemplate:
        `Alhamdulillah, kabar baik nih Ayah/Bunda 🎉 Data Ananda *[Variabel_Siswa]* sudah resmi tercatat di sistem CBT OSN kami dengan ID Referensi: *[Variabel_ID]* 🏆\n\nBiar Ananda makin terbiasa dan santai saat mengerjakan nanti, yuk coba dulu *Ujian Simulasi 24/7*-nya ya:\n1️⃣ Buka portal resmi {{link_pendaftaran}} pada tab *Login Siswa*\n2️⃣ Pilih *Simulasi Ujian (Buka 24/7)*, Mata Pelajaran, dan Kategori Kelas\n3️⃣ Ketik *Nama Lengkap Anak* & *Nomor Telepon / WhatsApp Terdaftar* (tidak perlu kode token ya), lalu klik *MASUK & MULAI UJIAN SEKARANG* 💪😊\n\nApabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan, boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    };
  }

  if (
    config.frustrationDetectionEnabled &&
    isFailureMessage &&
    state.failedAttempts >= Math.max(1, config.frustrationThreshold || 4)
  ) {
    return {
      triggered: true,
      ruleName: 'Pendampingan Intensif Wali (Anti-Menyerah)',
      isFrustrationFallback: true,
      replyTemplate:
        `Tenang ya Ayah/Bunda, ${persona} mohon maaf banget kalau sempat bikin repot atau bingung 🙏😊 Mari kita cek pelan-pelan bareng ${persona} ya. Supaya ${persona} bisa langsung cek ke database terbaru https://ujiancbt.ai.studio/, Ayah/Bunda boleh kirimkan *Nama Lengkap Ananda*, *Nomor WA Terdaftar*, atau *Screenshot layar HP/Laptop* yang muncul saat ini.\n\nInsyaAllah ${persona} bantu dampingi pelan-pelan sampai benar-benar berhasil masuk ya 🤗 Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan, boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    };
  }

  return null;
}

export function normalizeWaPhoneDigits(raw: string): string {
  const beforeAt = raw.includes('@') ? raw.split('@')[0] : raw;
  const digits = beforeAt.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length >= 8) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

function phonesMatch(a: string, b: string): boolean {
  const da = normalizeWaPhoneDigits(a);
  const db = normalizeWaPhoneDigits(b);
  if (da.length < 8 || db.length < 8) return false;
  if (da === db) return true;
  const minTail = Math.min(10, da.length, db.length);
  return minTail >= 9 && da.slice(-minTail) === db.slice(-minTail);
}

export function findSyncedParticipant(
  participants: SyncedParticipantRecord[],
  query: {
    jidOrPhone?: string;
    idPeserta?: string;
    namaSiswa?: string;
    text?: string;
  },
): SyncedParticipantRecord | null {
  if (!Array.isArray(participants) || participants.length === 0) return null;

  const candidateIds: string[] = [];
  if (query.idPeserta?.trim()) {
    candidateIds.push(query.idPeserta.trim().toUpperCase());
  }
  if (query.text) {
    const idRegex = /\b([A-Z]{2,6}-[A-Z0-9]{2,10}-[A-Z0-9]{1,10}|OSN[-_]?[A-Z0-9]{3,12}|[A-Z]{2,6}-[A-Z0-9]{2,10})\b/gi;
    let m: RegExpExecArray | null;
    while ((m = idRegex.exec(query.text)) !== null) {
      candidateIds.push(m[1].toUpperCase());
    }
  }

  for (const cid of candidateIds) {
    const exact = participants.find(
      (p) => p.idPeserta.trim().toUpperCase() === cid,
    );
    if (exact) return exact;
  }

  for (const cid of candidateIds) {
    const byNoteId = participants.find((p) => {
      if (!p.catatan) return false;
      const tokens = p.catatan.toUpperCase().split(/[^A-Z0-9-]+/);
      return tokens.includes(cid);
    });
    if (byNoteId) return byNoteId;
  }

  if (query.jidOrPhone) {
    const byJid = participants.find((p) => phonesMatch(p.nomorWa, query.jidOrPhone!));
    if (byJid) return byJid;
  }

  if (query.text) {
    const phoneInText = /(?:\+?62|0)8\d{7,12}/g;
    let pm: RegExpExecArray | null;
    while ((pm = phoneInText.exec(query.text.replace(/[\s-]/g, ''))) !== null) {
      const hit = participants.find((p) => phonesMatch(p.nomorWa, pm![0]));
      if (hit) return hit;
    }
  }

  const nameTarget = query.namaSiswa?.trim().toLowerCase();
  if (nameTarget && nameTarget.length >= 3) {
    const byName = participants.find((p) => {
      const sName = p.namaSiswa.trim().toLowerCase();
      return sName === nameTarget || (sName.length >= 4 && (sName.includes(nameTarget) || nameTarget.includes(sName)));
    });
    if (byName) return byName;
  }

  if (query.text) {
    const lowerText = query.text.toLowerCase();
    const byTextName = participants.find((p) => {
      const sName = p.namaSiswa.trim().toLowerCase();
      return sName.length >= 4 && lowerText.includes(sName);
    });
    if (byTextName) return byTextName;
  }

  return null;
}

function pickStr(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && !Number.isNaN(v)) return String(v);
  }
  return '';
}

function pickNum(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'number' && !Number.isNaN(v)) return v;
    if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v))) {
      return Number(v);
    }
  }
  return null;
}

function toIsoTimestamp(raw: string, fallbackIso: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return fallbackIso;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}+07:00`
    : trimmed;
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return fallbackIso;
  return new Date(parsed).toISOString();
}

function formatTiketFinalStatus(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return '';
  if (upper === 'AKTIF_LUNAS') return 'Aktif Lunas (Tiket Final)';
  if (upper === 'TERKUNCI') return 'Terkunci (Penyisihan)';
  return raw.trim();
}

const ID_MONTHS = [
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

export function formatIndonesianScheduleDateTime(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (!m) return trimmed.replace('T', ' ');
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const hh = m[4];
  const mm = m[5];
  const monthName = ID_MONTHS[monthIdx];
  if (!monthName || !Number.isFinite(day)) return trimmed.replace('T', ' ');
  if (hh && mm) {
    return `${day} ${monthName} ${year} pukul ${hh}.${mm} WIB`;
  }
  return `${day} ${monthName} ${year}`;
}

function formatScheduleWindow(startRaw: string, endRaw: string): string {
  const s = formatIndonesianScheduleDateTime(startRaw);
  const e = formatIndonesianScheduleDateTime(endRaw);
  if (s && e) return `${s} s/d ${e}`;
  if (s) return `Mulai ${s}`;
  if (e) return `Sampai ${e}`;
  return '';
}

export function parseExternalSyncPayload(
  raw: unknown,
  sourceAppId = '8a591da2-9b17-45c6-8274-ea1d5f924f88',
): {
  participants: SyncedParticipantRecord[];
  infoItems: SyncedGeneralInfoItem[];
} {
  const participants: SyncedParticipantRecord[] = [];
  const infoItems: SyncedGeneralInfoItem[] = [];
  const nowIso = new Date().toISOString();

  let rawParticipantList: unknown[] = [];
  let rawResultList: unknown[] = [];
  let rawQuestionList: unknown[] = [];
  let rawInfoList: unknown[] = [];
  let rawPublicConfig: Record<string, unknown> | null = null;

  if (Array.isArray(raw)) {
    rawParticipantList = raw;
  } else if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const pKeys = [
      'participants',
      'peserta',
      'students',
      'siswa',
      'registrations',
      'pendaftar',
      'records',
      'users',
      'data',
      'rows',
      'items',
    ];
    for (const k of pKeys) {
      if (Array.isArray(obj[k])) {
        rawParticipantList = obj[k] as unknown[];
        break;
      }
    }
    if (
      rawParticipantList.length === 0 &&
      (obj['idPeserta'] ||
        obj['tokenAkses'] ||
        obj['idSiswa'] ||
        obj['namaSiswa'] ||
        obj['namaAnak'] ||
        obj['nama'] ||
        obj['nomorWa'] ||
        obj['noWa'] ||
        obj['phone'])
    ) {
      rawParticipantList = [obj];
    }

    if (Array.isArray(obj['results'])) {
      rawResultList = obj['results'] as unknown[];
    }
    if (Array.isArray(obj['questions'])) {
      rawQuestionList = obj['questions'] as unknown[];
    }
    if (obj['config'] && typeof obj['config'] === 'object' && !Array.isArray(obj['config'])) {
      rawPublicConfig = obj['config'] as Record<string, unknown>;
    }

    const iKeys = [
      'infoItems',
      'info',
      'announcements',
      'pengumuman',
      'schedules',
      'jadwal',
      'competitions',
    ];
    for (const k of iKeys) {
      if (Array.isArray(obj[k])) {
        rawInfoList = obj[k] as unknown[];
        break;
      }
    }

    // Support structured /api/schedules object from https://ujiancbt.ai.studio/api/schedules
    if (obj['schedules'] && typeof obj['schedules'] === 'object' && !Array.isArray(obj['schedules'])) {
      const schedObj = obj['schedules'] as Record<string, unknown>;
      const sim =
        schedObj['simulasi'] && typeof schedObj['simulasi'] === 'object'
          ? (schedObj['simulasi'] as Record<string, unknown>)
          : null;
      const peny =
        schedObj['penyisihan'] && typeof schedObj['penyisihan'] === 'object'
          ? (schedObj['penyisihan'] as Record<string, unknown>)
          : null;
      const fin =
        schedObj['final'] && typeof schedObj['final'] === 'object'
          ? (schedObj['final'] as Record<string, unknown>)
          : null;

      if (sim) {
        const simStatus = pickStr(sim, ['status']);
        const simWindow = formatScheduleWindow(
          pickStr(sim, ['mulai', 'start']),
          pickStr(sim, ['selesai', 'end']),
        );
        const simText =
          simWindow ||
          (simStatus.toUpperCase().includes('24_7') || simStatus.toUpperCase().includes('BUKA')
            ? 'Dibuka 24/7 setiap hari (bebas latihan sebelum babak resmi)'
            : simStatus || 'Dibuka 24/7');
        infoItems.push({
          id: 'cbt-jadwal-simulasi',
          kategori: 'jadwal',
          judul: 'Jadwal Simulasi Ujian CBT OSN',
          konten: sanitizeExamDurationText(simText),
          updatedAt: nowIso,
        });
      }
      if (peny) {
        const penyWindow = formatScheduleWindow(
          pickStr(peny, ['mulai', 'start']),
          pickStr(peny, ['selesai', 'end']),
        );
        if (penyWindow) {
          infoItems.push({
            id: 'cbt-jadwal-penyisihan',
            kategori: 'jadwal',
            judul: 'Jadwal Babak Penyisihan CBT OSN',
            konten: penyWindow,
            updatedAt: nowIso,
          });
        }
      }
      if (fin) {
        const finWindow = formatScheduleWindow(
          pickStr(fin, ['mulai', 'start']),
          pickStr(fin, ['selesai', 'end']),
        );
        if (finWindow) {
          infoItems.push({
            id: 'cbt-jadwal-final',
            kategori: 'jadwal',
            judul: 'Jadwal Babak Final CBT OSN',
            konten: finWindow,
            updatedAt: nowIso,
          });
        }
      }
    }
  }

  rawParticipantList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const namaSiswa = pickStr(rec, [
      'namaSiswa',
      'nama_siswa',
      'namaAnak',
      'nama_anak',
      'studentName',
      'participantName',
      'nama',
      'name',
      'fullName',
    ]);
    const nomorWa = pickStr(rec, [
      'nomorWa',
      'nomor_wa',
      'noWa',
      'no_wa',
      'whatsapp',
      'phoneNumber',
      'phone',
      'wa',
      'hp',
      'noHp',
    ]);
    const idRaw = pickStr(rec, [
      'idPeserta',
      'id_peserta',
      'tokenAkses',
      'token_akses',
      'participantId',
      'registrationId',
      'kodePeserta',
      'idSiswa',
      'id_siswa',
      'kode',
      'code',
      'id',
    ]);

    if (!namaSiswa && !nomorWa && !idRaw) return;

    const idPeserta = (
      idRaw || `EXT-${normalizeWaPhoneDigits(nomorWa).slice(-4) || idx + 1}`
    ).toUpperCase();

    const simRaw = rec['sudahSimulasi'];
    const kuotaTerpakai = pickNum(rec, ['kuotaTerpakai', 'kuota_terpakai']);
    const batasKuota = pickNum(rec, ['batasKuota', 'batas_kuota']);
    let statusSimulasi = pickStr(rec, ['statusSimulasi', 'status_simulasi', 'simulationStatus']);
    let initialSimulasiDone = false;
    let initialPenyisihanDone = false;
    let initialFinalDone = false;

    if (!statusSimulasi) {
      if (typeof simRaw === 'boolean') {
        statusSimulasi = simRaw ? 'Sudah Simulasi' : 'Belum Simulasi';
        initialSimulasiDone = simRaw;
      } else if (kuotaTerpakai !== null) {
        const limitLabel = batasKuota !== null ? `/${batasKuota}` : '';
        statusSimulasi =
          kuotaTerpakai > 0
            ? `Sudah Ujian (${kuotaTerpakai}${limitLabel} kuota)`
            : `Belum Ujian (0${limitLabel} kuota)`;
      } else {
        statusSimulasi = 'Belum Simulasi';
      }
    } else {
      const simHint = statusSimulasi.toLowerCase();
      initialSimulasiDone =
        simHint.includes('simulasi') &&
        !simHint.includes('belum') &&
        (simHint.includes('sudah') ||
          simHint.includes('selesai') ||
          simHint.includes('nilai') ||
          simHint.includes('skor'));
      initialPenyisihanDone =
        simHint.includes('penyisihan') &&
        !simHint.includes('belum') &&
        (simHint.includes('sudah') ||
          simHint.includes('selesai') ||
          simHint.includes('nilai') ||
          simHint.includes('skor'));
      initialFinalDone =
        simHint.includes('final') &&
        !simHint.includes('belum') &&
        (simHint.includes('sudah') ||
          simHint.includes('selesai') ||
          simHint.includes('nilai') ||
          simHint.includes('skor'));
    }

    const idSiswaExtra = pickStr(rec, ['idSiswa', 'id_siswa']);
    const kota = pickStr(rec, ['kota', 'city']);
    const tiketFinal = formatTiketFinalStatus(
      pickStr(rec, ['statusTiketFinal', 'status_tiket_final']),
    );
    const baseCatatan = pickStr(rec, ['catatan', 'notes', 'note']);
    const noteParts = [
      baseCatatan,
      idSiswaExtra && idSiswaExtra.toUpperCase() !== idPeserta
        ? `ID Siswa: ${idSiswaExtra.toUpperCase()}`
        : '',
      kota ? `Kota: ${kota}` : '',
    ].filter(Boolean);

    participants.push({
      idPeserta,
      namaSiswa: namaSiswa || `Peserta ${idPeserta}`,
      namaWali: pickStr(rec, ['namaWali', 'nama_wali', 'parentName', 'guardianName', 'wali']),
      nomorWa,
      email: pickStr(rec, ['email', 'emailAddress', 'emailWali', 'email_wali']) || undefined,
      sekolah:
        pickStr(rec, ['sekolah', 'namaSekolah', 'nama_sekolah', 'school', 'schoolName', 'asalSekolah']) ||
        'Sekolah Terdaftar',
      jenjangKelas:
        pickStr(rec, [
          'jenjangKelas',
          'jenjang_kelas',
          'kategoriKelas',
          'kategori_kelas',
          'jenjang',
          'kelas',
          'grade',
          'level',
        ]) || 'OSN',
      bidang:
        pickStr(rec, [
          'bidang',
          'pilihanMapel',
          'pilihan_mapel',
          'mataPelajaran',
          'mata_pelajaran',
          'subject',
          'mapel',
          'kategori',
        ]) || 'Matematika',
      statusPendaftaran:
        pickStr(rec, ['statusPendaftaran', 'status_pendaftaran', 'registrationStatus', 'status']) ||
        'Terdaftar CBT OSN',
      statusSimulasi,
      statusPembayaran:
        pickStr(rec, ['statusPembayaran', 'status_pembayaran', 'paymentStatus']) ||
        tiketFinal ||
        undefined,
      simulasiDone: initialSimulasiDone,
      penyisihanDone: initialPenyisihanDone,
      finalDone: initialFinalDone,
      skorTerakhir: pickNum(rec, ['skorTerakhir', 'nilaiAkhir', 'skor', 'score', 'scoreEarned', 'lastScore']),
      peringkat: pickNum(rec, ['peringkat', 'rank']),
      ruangUjian: pickStr(rec, ['ruangUjian', 'ruang_ujian', 'room', 'examRoom']) || undefined,
      jadwalUjian:
        pickStr(rec, ['jadwalUjian', 'jadwal_ujian', 'examSchedule', 'jadwal', 'schedule']) ||
        undefined,
      linkKartuPeserta:
        pickStr(rec, ['linkKartuPeserta', 'link_kartu', 'cardUrl']) || undefined,
      catatan: noteParts.length > 0 ? sanitizeExamDurationText(noteParts.join(' · ')) : undefined,
      sourceAppId,
      updatedAt: toIsoTimestamp(
        pickStr(rec, ['updatedAt', 'timestampDaftar', 'timestamp']),
        nowIso,
      ),
    });
  });

  // Merge ATMA CBT OSN exam results into matched participants WITHOUT cross-round overwriting
  rawResultList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const token = pickStr(rec, ['tokenAkses', 'idPeserta', 'idSiswa']).toUpperCase();
    const namaAnak = pickStr(rec, ['namaAnak', 'namaSiswa', 'nama']);
    const noWa = pickStr(rec, ['noWa', 'nomorWa', 'phone']);
    const nilaiAkhir = pickNum(rec, ['nilaiAkhir', 'skorTerakhir', 'score']);
    const totalBenar = pickNum(rec, ['totalBenar']);
    const totalSalah = pickNum(rec, ['totalSalah']);
    const jenisUjian = pickStr(rec, ['jenisUjian']) || 'Ujian CBT';
    const jenisLower = jenisUjian.toLowerCase();
    const isSimulasiResult = jenisLower.includes('simulasi');
    const isPenyisihanResult = jenisLower.includes('penyisihan');
    const isFinalResult = jenisLower.includes('final');
    const mataPelajaran = pickStr(rec, ['mataPelajaran', 'bidang']);
    const tiketFinal = formatTiketFinalStatus(pickStr(rec, ['statusTiketFinal']));
    const resultIso = toIsoTimestamp(pickStr(rec, ['timestamp', 'updatedAt']), nowIso);

    const scoreParts = [
      jenisUjian,
      mataPelajaran,
      nilaiAkhir !== null ? `Nilai ${nilaiAkhir}` : '',
      totalBenar !== null && totalSalah !== null
        ? `(${totalBenar}B/${totalSalah}S)`
        : totalBenar !== null
          ? `(${totalBenar} benar)`
          : '',
    ].filter(Boolean);
    const resultSummary = scoreParts.join(' · ');

    const matched = participants.find(
      (p) =>
        (token && p.idPeserta.toUpperCase() === token) ||
        (noWa && phonesMatch(p.nomorWa, noWa)) ||
        (namaAnak && p.namaSiswa.trim().toLowerCase() === namaAnak.trim().toLowerCase()),
    );

    if (matched) {
      if (isSimulasiResult) matched.simulasiDone = true;
      if (isPenyisihanResult) matched.penyisihanDone = true;
      if (isFinalResult) matched.finalDone = true;

      if (nilaiAkhir !== null && (matched.skorTerakhir === null || matched.skorTerakhir === undefined || nilaiAkhir >= matched.skorTerakhir)) {
        matched.skorTerakhir = nilaiAkhir;
      }
      if (resultSummary) {
        const existingParts = (matched.statusSimulasi || '')
          .split(/\s*\|\s*/)
          .map((s) => s.trim())
          .filter(
            (s) =>
              s &&
              !/^belum\s+(?:simulasi|ujian)/i.test(s),
          );
        if (!existingParts.some((s) => s.toLowerCase() === resultSummary.toLowerCase())) {
          existingParts.push(resultSummary);
        }
        matched.statusSimulasi = existingParts.join(' | ');
      }
      if (tiketFinal && (!matched.statusPembayaran || matched.statusPembayaran.toLowerCase().includes('terkunci'))) {
        matched.statusPembayaran = tiketFinal;
      }
      if (mataPelajaran && !matched.bidang.toLowerCase().includes(mataPelajaran.toLowerCase())) {
        matched.bidang = matched.bidang ? `${matched.bidang}, ${mataPelajaran}` : mataPelajaran;
      }
      if (resultIso > matched.updatedAt) {
        matched.updatedAt = resultIso;
      }
      return;
    }

    if (!token && !namaAnak && !noWa) return;
    const idPeserta = token || `RES-${normalizeWaPhoneDigits(noWa).slice(-4) || idx + 1}`;
    participants.push({
      idPeserta,
      namaSiswa: namaAnak || `Peserta ${idPeserta}`,
      namaWali: pickStr(rec, ['namaWali', 'wali']),
      nomorWa: noWa,
      sekolah: pickStr(rec, ['namaSekolah', 'sekolah']) || 'Sekolah Terdaftar',
      jenjangKelas: pickStr(rec, ['kategoriKelas', 'jenjangKelas']) || 'OSN',
      bidang: mataPelajaran || 'Matematika',
      statusPendaftaran: 'Terdaftar CBT OSN',
      statusSimulasi: resultSummary || 'Sudah Ujian CBT',
      statusPembayaran: tiketFinal || undefined,
      simulasiDone: isSimulasiResult,
      penyisihanDone: isPenyisihanResult,
      finalDone: isFinalResult,
      skorTerakhir: nilaiAkhir,
      peringkat: null,
      catatan: pickStr(rec, ['idHasil']) ? `ID Hasil: ${pickStr(rec, ['idHasil'])}` : undefined,
      sourceAppId,
      updatedAt: resultIso,
    });
  });

  // Extract ONLY safe public config fields from CBT OSN (strict whitelist: NEVER copy GEMINI_API_KEY)
  if (rawPublicConfig) {
    const penyisihanWindow = formatScheduleWindow(
      pickStr(rawPublicConfig, ['JADWAL_PENYISIHAN_MULAI']),
      pickStr(rawPublicConfig, ['JADWAL_PENYISIHAN_SELESAI']),
    );
    if (penyisihanWindow) {
      infoItems.push({
        id: 'cbt-jadwal-penyisihan',
        kategori: 'jadwal',
        judul: 'Jadwal Babak Penyisihan CBT OSN',
        konten: penyisihanWindow,
        updatedAt: nowIso,
      });
    }

    const finalWindow = formatScheduleWindow(
      pickStr(rawPublicConfig, ['JADWAL_FINAL_MULAI']),
      pickStr(rawPublicConfig, ['JADWAL_FINAL_SELESAI']),
    );
    if (finalWindow) {
      infoItems.push({
        id: 'cbt-jadwal-final',
        kategori: 'jadwal',
        judul: 'Jadwal Babak Final CBT OSN',
        konten: finalWindow,
        updatedAt: nowIso,
      });
    }

    const kuota = pickNum(rawPublicConfig, ['BATAS_KUOTA_UJIAN']);
    const antiCheat = pickStr(rawPublicConfig, ['ANTI_CHEAT_ENABLED']);
    // PRIVASI KETAT: Data waktu/durasi pengerjaan ujian TIDAK BOLEH dibagikan
    if (kuota !== null || antiCheat) {
      const ruleParts = [
        kuota !== null ? `Batas kuota ${kuota}x per siswa` : '',
        antiCheat.toUpperCase() === 'TRUE' ? 'Anti-cheat aktif (dilarang pindah tab)' : '',
      ].filter(Boolean);
      if (ruleParts.length > 0) {
        infoItems.push({
          id: 'cbt-aturan-ujian',
          kategori: 'peraturan',
          judul: 'Aturan & Kuota Ujian CBT OSN',
          konten: ruleParts.join(' · '),
          updatedAt: nowIso,
        });
      }
    }

    const rekening = pickStr(rawPublicConfig, ['REKENING_PEMBAYARAN']);
    const waAdminFinal = pickStr(rawPublicConfig, ['WA_ADMIN_FINAL']);
    if (rekening || waAdminFinal) {
      const payParts = [
        rekening ? `Rekening resmi: ${rekening}` : '',
        waAdminFinal ? `WA Admin Final: ${waAdminFinal}` : '',
      ].filter(Boolean);
      infoItems.push({
        id: 'cbt-rekening-final',
        kategori: 'biaya',
        judul: 'Rekening & Admin Aktivasi Tiket Final CBT OSN',
        konten: payParts.join(' · '),
        updatedAt: nowIso,
      });
    }

    infoItems.push({
      id: 'cbt-portal-login',
      kategori: 'link_portal',
      judul: 'Portal Login Ujian CBT OSN (ATMA)',
      konten:
        'Peserta login ujian resmi di https://ujiancbt.ai.studio/ tab Login Siswa menggunakan Nama Lengkap Anak dan Nomor Telepon / WhatsApp Terdaftar (ID Siswa / Token tersimpan di Kartu Peserta Digital).',
      updatedAt: nowIso,
    });
  }

  if (rawQuestionList.length > 0) {
    const subjects = Array.from(
      new Set(
        rawQuestionList
          .map((q) => (q && typeof q === 'object' ? pickStr(q as Record<string, unknown>, ['mataPelajaran']) : ''))
          .filter(Boolean),
      ),
    );
    infoItems.push({
      id: 'cbt-bank-soal',
      kategori: 'pengumuman',
      judul: 'Bank Soal Aktif CBT OSN',
      konten: `${rawQuestionList.length} soal CBT tersinkron${subjects.length > 0 ? ` (${subjects.join(', ')})` : ''}.`,
      updatedAt: nowIso,
    });
  }

  rawInfoList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const judul = sanitizeExamDurationText(pickStr(rec, ['judul', 'title', 'nama', 'name']));
    const konten = sanitizeExamDurationText(
      pickStr(rec, ['konten', 'content', 'isi', 'description', 'body', 'location']),
    );
    if (!judul && !konten) return;

    const katRaw = pickStr(rec, ['kategori', 'category', 'type']).toLowerCase();
    const kategori: SyncedGeneralInfoItem['kategori'] =
      katRaw === 'jadwal' || katRaw === 'schedule'
        ? 'jadwal'
        : katRaw === 'biaya' || katRaw === 'fee'
          ? 'biaya'
          : katRaw === 'peraturan' || katRaw === 'rules'
            ? 'peraturan'
            : katRaw === 'link_portal' || katRaw === 'link'
              ? 'link_portal'
              : katRaw === 'pengumuman' || katRaw === 'announcement'
                ? 'pengumuman'
                : 'lainnya';

    const eventDate = pickStr(rec, ['eventDate', 'tanggal']);
    const fullContent = eventDate && !konten.includes(eventDate) ? `${eventDate} · ${konten}` : konten;

    infoItems.push({
      id: pickStr(rec, ['id']) || `info-ext-${idx + 1}`,
      kategori,
      judul: judul || `Info ${idx + 1}`,
      konten: sanitizeExamDurationText(fullContent || judul),
      updatedAt: pickStr(rec, ['updatedAt']) || nowIso,
    });
  });

  return { participants, infoItems };
}

export function sanitizeExamDurationText(input: string): string {
  if (!input) return '';
  const cleaned = input
    .replace(
      /(?:durasi\s*(?:ujian|pengerjaan|tes)?|waktu\s*(?:pengerjaan|ujian|tes)|lama\s*(?:pengerjaan|ujian|tes)|durasi_ujian_menit)\s*[:=-]?\s*\d*\s*(?:menit|jam|detik)?[^\n·|;]*/gi,
      '',
    )
    .replace(/\s*[·|]\s*(?=[·|]|$)/g, '')
    .replace(/^[·|\s-]+|[·|\s-]+$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned;
}

export function sanitizeExamDurationFromReply(input: string): string {
  if (!input) return '';
  const cleaned = input
    .replace(
      /(?:durasi\s*(?:pengerjaan\s*(?:ujian|tes)?|ujian|tes)|waktu\s*(?:pengerjaan\s*(?:ujian|tes)?|ujian|tes)|lama\s*(?:pengerjaan\s*(?:ujian|tes)?|ujian|tes)|durasi_ujian_menit)\s*(?:adalah|yaitu|sekitar|:|=|-)?\s*\d+(?:[.,]\d+)?\s*(?:menit|jam|detik)(?:\s*\([^)\n]*\))?/gi,
      '[detail waktu pengerjaan hanya tampil saat masuk ruang CBT]',
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned;
}

export function formatSyncedDatabaseContextForAi(
  participant: SyncedParticipantRecord | null,
  infoItems: SyncedGeneralInfoItem[],
  totalParticipants: number,
  crossCheckMeta?: {
    crossCheckedLive?: boolean;
    sourceUrl?: string;
    checkedAt?: string;
  },
): string {
  const sections: string[] = [];
  const sourceLabel = crossCheckMeta?.sourceUrl || 'https://ujiancbt.ai.studio/';
  const liveStatus = crossCheckMeta?.crossCheckedLive
    ? `CROSS-CHECK LIVE BERHASIL ke ${sourceLabel}${crossCheckMeta.checkedAt ? ` (${crossCheckMeta.checkedAt})` : ''}`
    : `DATABASE TERBARU DARI ${sourceLabel}${crossCheckMeta?.checkedAt ? ` (sync terakhir: ${crossCheckMeta.checkedAt})` : ''}`;

  sections.push(
    `STATUS VALIDASI DATABASE: ${liveStatus}\nATURAN KETAT ANTI-MENGARANG DATA: Gunakan HANYA fakta yang tertulis di bawah ini untuk ID/Token, Nama Siswa, Status Pendaftaran/Simulasi/Penyisihan/Final/Tiket Final, Skor, Jadwal, dan Rekening. DILARANG KERAS mengarang data. DILARANG KERAS menyebutkan data waktu/durasi pengerjaan ujian (berapa menit/jam pengerjaan ujian).`,
  );

  if (participant) {
    const details = [
      `ID / Token Peserta: ${participant.idPeserta}`,
      `Nama Siswa: ${participant.namaSiswa}`,
      participant.nomorWa ? `No WA Terdaftar: ${participant.nomorWa}` : '',
      `Sekolah: ${participant.sekolah}`,
      `Jenjang/Kelas: ${participant.jenjangKelas}`,
      `Bidang: ${participant.bidang}`,
      `Status Pendaftaran: ${sanitizeExamDurationText(participant.statusPendaftaran)}`,
      `Status Simulasi / Ujian: ${sanitizeExamDurationText(participant.statusSimulasi)}`,
      participant.statusPembayaran
        ? `Status Pembayaran / Tiket: ${sanitizeExamDurationText(participant.statusPembayaran)}`
        : '',
      typeof participant.skorTerakhir === 'number'
        ? `Skor / Nilai Terakhir: ${participant.skorTerakhir}`
        : '',
      typeof participant.peringkat === 'number' ? `Peringkat / Juara: #${participant.peringkat}` : '',
      participant.jadwalUjian ? `Jadwal Ujian: ${sanitizeExamDurationText(participant.jadwalUjian)}` : '',
      participant.ruangUjian ? `Ruang Ujian: ${participant.ruangUjian}` : '',
      participant.linkKartuPeserta ? `Link Kartu: ${participant.linkKartuPeserta}` : '',
      participant.catatan ? `Catatan: ${sanitizeExamDurationText(participant.catatan)}` : '',
    ].filter(Boolean);

    sections.push(
      `DATA TERVERIFIKASI PESERTA DARI ${sourceLabel}:\n${details.join('\n')}`,
    );
  } else {
    sections.push(
      `HASIL PENCARIAN PESERTA (${totalParticipants} total data di ${sourceLabel}): DATA PESERTA BELUM DITEMUKAN / TIDAK COCOK dengan nama, nomor WA, atau token pada pesan ini. DILARANG KERAS mengarang ID, status, atau nilai peserta! Jika Bunda/Ayah menanyakan data/token/status Ananda, nyatakan dengan ramah dan jujur bahwa datanya belum terbaca di ${sourceLabel} dan minta *Nama Lengkap Ananda*, *No WA Terdaftar*, atau *Token (contoh: OSN-2026XX)* untuk dicek ulang.`,
    );
  }

  const syncedSched = buildSyncedScheduleSummary(infoItems, sourceLabel);
  if (syncedSched.hasSyncedDates) {
    sections.push(
      `JADWAL PELAKSANAAN OLIMPIADE TERSINKRON RESMI (${sourceLabel} — WAJIB GUNAKAN TANGGAL INI BILA DITANYA JADWAL/TANGGAL PELAKSANAAN, JANGAN MENGARANG TANGGAL LAIN):\n${syncedSched.formattedBlock}`,
    );
  }

  if (infoItems.length > 0) {
    const infoLines = infoItems
      .slice(0, 12)
      .map(
        (i) =>
          `- [${i.kategori.toUpperCase()}] ${sanitizeExamDurationText(i.judul)}: ${sanitizeExamDurationText(i.konten)}`,
      )
      .filter((line) => !line.endsWith(': '));
    if (infoLines.length > 0) {
      sections.push(`INFORMASI RESMI TERSINKRON (${sourceLabel}):\n${infoLines.join('\n')}`);
    }
  }

  return sections.join('\n\n');
}

export function ensureViaPersonaFormatting(
  text: string,
  opts?: {
    isNewLead?: boolean;
    personaName?: string;
    seed?: number | string;
  },
): string {
  const persona = opts?.personaName?.trim() || 'Naura';
  let body = (text || '').trim();
  if (!body) return '';

  let rawSeed = body.length + (opts?.isNewLead ? 7 : 3);
  if (typeof opts?.seed === 'number' && Number.isFinite(opts.seed)) {
    rawSeed = opts.seed;
  } else if (typeof opts?.seed === 'string' && opts.seed.length > 0) {
    let h = 0;
    for (let i = 0; i < opts.seed.length; i += 1) {
      h = (h * 31 + opts.seed.charCodeAt(i)) | 0;
    }
    rawSeed = Math.abs(h);
  }
  const seedVal = Math.abs(rawSeed);

  if (opts?.isNewLead) {
    const alreadyIntroduced =
      new RegExp(`(?:perkenalkan|nama\\s+(?:saya|aku)|saya|aku)\\s+\\*?${escapeAutomationRegex(persona)}\\b`, 'i').test(body) ||
      new RegExp(`\\b${escapeAutomationRegex(persona)}\\s+dari\\b`, 'i').test(body);
    if (!alreadyIntroduced) {
      const intros = [
        `Halo Ayah/Bunda ☺️ Perkenalkan, saya *${persona}* dari tim pendamping *ATMA OSN 2026* bersama LKP Prestasi Nusantara yang sudah terkurasi resmi Puspresnas ya. Boleh *${persona}* tahu sedang terhubung dengan Ayah/Bunda siapa dan berdomisili di daerah mana saat ini?`,
        `Assalamu'alaikum / Halo Ayah/Bunda 🙏☺️ Perkenalkan, nama saya *${persona}* ya, admin pendamping *ATMA OSN 2026* (terkurasi resmi Puspresnas). Izin berkenalan dulu ya — dengan Ayah/Bunda siapa dan sedang berdomisili di kota mana nih?`,
        `Selamat menyapa Ayah/Bunda ☺️ Kenalkan saya *${persona}* dari *ATMA OSN 2026* (LKP Prestasi Nusantara, terkurasi Puspresnas). Boleh *${persona}* tahu dengan Ayah/Bunda siapa dan dari daerah mana, supaya bisa bantu mendampingi Ananda dengan lebih pas?`,
      ];
      const chosenIntro = intros[seedVal % intros.length]!;
      body = `${chosenIntro}\n\n${body}`;
    } else if (!/(?:ayah\/?bunda|bunda\/?ayah)\s+siapa|domisili|di\s*mana|kota\s*mana|daerah\s*mana/i.test(body)) {
      body = `${body}\n\nOh iya, boleh *${persona}* tahu juga dengan Ayah/Bunda siapa dan sedang berdomisili di daerah mana saat ini? ☺️`;
    }
  }

  const hasPersonaClosing =
    new RegExp(`hubungi\\s+\\*?${escapeAutomationRegex(persona)}\\*?\\s+kembali`, 'i').test(body) ||
    new RegExp(`(?:perlu\\s+disampaikan|perlu\\s+bantuan).*${escapeAutomationRegex(persona)}`, 'i').test(body);

  if (!hasPersonaClosing) {
    const closings = [
      `Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
      `Apabila Ayah/Bunda masih ada yang perlu disampaikan atau perlu bantuan lain, boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
      `Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan seputar OSN, silakan hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    ];
    const chosenClosing = closings[seedVal % closings.length]!;
    body = `${body}\n\n${chosenClosing}`;
  }

  return formatWhatsAppParagraphs(sanitizeExamDurationFromReply(body));
}

export const ensurePersonaFormatting = ensureViaPersonaFormatting;

export function buildLupaIdSyncedReply(
  participant: SyncedParticipantRecord,
  personaName = 'Naura',
): string {
  const persona = personaName.trim() || 'Naura';
  const statusSim = sanitizeExamDurationText(participant.statusSimulasi) || 'Terdaftar CBT';
  const statusReg = sanitizeExamDurationText(participant.statusPendaftaran) || 'Terdaftar';
  const lines = [
    `Alhamdulillah Ayah/Bunda, data Ananda sudah *${persona}* temukan di database CBT OSN terbaru kami nih 🙏😊✨`,
    `👦 *Nama Lengkap Anak*: ${participant.namaSiswa} (${participant.jenjangKelas})`,
    participant.nomorWa ? `📱 *No. WA Login Terdaftar*: *${participant.nomorWa}*` : '',
    `🪪 *ID / Token Referensi Kartu*: *${participant.idPeserta}*`,
    `🏫 *Sekolah*: ${participant.sekolah} (${participant.bidang})`,
    `✅ *Status*: ${statusReg} · ${statusSim}`,
  ].filter(Boolean);
  if (participant.statusPembayaran) {
    lines.push(`🎫 *Tiket Final*: ${sanitizeExamDurationText(participant.statusPembayaran)}`);
  }
  if (typeof participant.skorTerakhir === 'number') {
    lines.push(`🏆 *Nilai / Skor Terakhir*: ${participant.skorTerakhir}`);
  }
  if (typeof participant.peringkat === 'number') {
    lines.push(`🥇 *Peringkat*: #${participant.peringkat}`);
  }
  if (participant.jadwalUjian || participant.ruangUjian) {
    const jadwalClean = sanitizeExamDurationText(participant.jadwalUjian || '');
    const parts = [jadwalClean, participant.ruangUjian || ''].filter(Boolean);
    if (parts.length > 0) {
      lines.push(`🗓️ *Jadwal*: ${parts.join(' · ')}`);
    }
  }
  lines.push(
    `\nUntuk masuk ruang ujian di https://ujiancbt.ai.studio/ (tab *Login Siswa*), cukup masukkan *Nama Lengkap Anak* (${participant.namaSiswa}) dan *Nomor Telepon / WhatsApp Terdaftar* tanpa perlu kode token acak ya Ayah/Bunda ❤️`,
  );
  return ensureViaPersonaFormatting(lines.join('\n'), { personaName: persona });
}

function splitRoundSegments(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(/(?:\s*[|\n;,]\s*|\s+·\s+(?=(?:sudah|belum|selesai|babak|simulasi|penyisihan|final)\b))/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function hasPositiveSegmentCompletion(seg: string): boolean {
  return (
    seg.includes('sudah') ||
    seg.includes('selesai') ||
    seg.includes('nilai') ||
    seg.includes('skor') ||
    seg.includes('benar') ||
    seg.includes('lulus') ||
    seg.includes('juara') ||
    seg.includes('medali')
  );
}

export function computeAutoLabelsForContact(params: {
  participant?: SyncedParticipantRecord | null;
  state?: Partial<ParticipantConversationState> | null;
  hasInboundChat?: boolean;
  manualLabels?: string[];
  isManualWaRegistered?: boolean;
  isLegacyLead?: boolean;
  needsAdminHandling?: boolean;
}): { autoLabels: string[]; mergedLabels: string[] } {
  const auto = new Set<string>();
  const p = params.participant;
  const st = params.state;

  const isLegacyLead = Boolean(params.isLegacyLead) || Boolean(st?.isLegacyLead);
  const needsAdmin =
    Boolean(params.needsAdminHandling) ||
    Boolean(st?.needsAdminHandling) ||
    Boolean(params.manualLabels?.includes('BUTUH PENANGANAN ADMIN'));
  if (needsAdmin) {
    auto.add('BUTUH PENANGANAN ADMIN');
  }

  const isManualWaReg =
    Boolean(params.isManualWaRegistered) ||
    Boolean(st?.isManualWaRegistered) ||
    Boolean(params.manualLabels?.includes('DAFTAR MANUAL WA'));
  if (isManualWaReg) {
    auto.add('DAFTAR MANUAL WA');
  }

  if (!p) {
    if (isLegacyLead) {
      auto.add('LEAD LAMA BUTUH FU');
    } else if (params.hasInboundChat || st) {
      auto.add('Lead Baru Masuk');
    }
  } else {
    const reg = `${p.statusPendaftaran || ''}`.toLowerCase();
    const sim = `${p.statusSimulasi || ''}`.toLowerCase();
    const pay = `${p.statusPembayaran || ''}`.toLowerCase();
    const note = `${p.catatan || ''}`.toLowerCase();
    // Isolasi segmen babak hanya dari statusSimulasi, statusPendaftaran, dan catatan (BUKAN statusPembayaran)
    const roundSegments = [
      ...splitRoundSegments(p.statusSimulasi || ''),
      ...splitRoundSegments(p.statusPendaftaran || ''),
      ...splitRoundSegments(p.catatan || ''),
    ];
    const combinedRoundText = `${reg} ${sim} ${note}`.trim();

    const notRegistered =
      reg.includes('belum daftar') || reg.includes('prospek') || reg.includes('lead baru');
    if (notRegistered) {
      if (isLegacyLead) {
        auto.add('LEAD LAMA BUTUH FU');
      } else {
        auto.add('Lead Baru Masuk');
      }
    } else {
      auto.add('Sudah Daftar');
    }

    // 1. Babak Simulasi (ketat per-babak: skor Penyisihan/Final TIDAK BOLEH dianggap Simulasi!)
    const segBelumSimulasi = roundSegments.some(
      (s) =>
        s.includes('belum simulasi') ||
        s.includes('belum mengerjakan simulasi') ||
        s.includes('belum mengerjakan babak simulasi'),
    );
    const segSudahSimulasi = roundSegments.some(
      (s) =>
        !s.includes('belum') &&
        s.includes('simulasi') &&
        hasPositiveSegmentCompletion(s),
    );
    const explicitSudahSimulasi =
      p.simulasiDone === true ||
      (p.simulasiDone !== false && segSudahSimulasi && !segBelumSimulasi);

    if (explicitSudahSimulasi) {
      auto.add('Sudah Mengerjakan Babak Simulasi');
    } else {
      auto.add('Belum Mengerjakan Babak Simulasi');
    }

    // 2. Babak Penyisihan
    const segBelumPenyisihan = roundSegments.some(
      (s) =>
        s.includes('belum penyisihan') ||
        s.includes('belum mengerjakan penyisihan') ||
        s.includes('belum mengerjakan babak penyisihan'),
    );
    const segSudahPenyisihan = roundSegments.some(
      (s) =>
        !s.includes('belum') &&
        s.includes('penyisihan') &&
        hasPositiveSegmentCompletion(s),
    );
    const explicitSudahPenyisihan =
      p.penyisihanDone === true ||
      (p.penyisihanDone !== false && segSudahPenyisihan && !segBelumPenyisihan);

    if (explicitSudahPenyisihan) {
      auto.add('Sudah Mengerjakan Babak Penyisihan');
    } else {
      auto.add('Belum Mengerjakan Babak Penyisihan');
    }

    // 4. Babak Final (hitung terlebih dahulu agar peserta yang sudah menyelesaikan Final otomatis juga berlabel Sudah Closing Final)
    const segBelumFinal = roundSegments.some(
      (s) =>
        s.includes('belum final') ||
        s.includes('belum mengerjakan final') ||
        s.includes('belum mengerjakan babak final'),
    );
    const segSudahFinal = roundSegments.some(
      (s) =>
        !s.includes('belum') &&
        (s.includes('babak final') || s.includes('final')) &&
        hasPositiveSegmentCompletion(s),
    );
    const explicitSudahFinal =
      p.finalDone === true ||
      (p.finalDone !== false && segSudahFinal && !segBelumFinal);

    // 3. Closing Final
    const explicitBelumClosing =
      pay.includes('belum') ||
      pay.includes('terkunci') ||
      combinedRoundText.includes('belum closing final') ||
      pay.includes('menunggu');
    const explicitSudahClosing =
      !explicitBelumClosing &&
      (pay.includes('sudah') ||
        pay.includes('aktif') ||
        pay.includes('lunas') ||
        pay.includes('terverifikasi') ||
        pay.includes('verified') ||
        combinedRoundText.includes('sudah closing final') ||
        st?.phase === 'closing_final' ||
        explicitSudahFinal);

    if (explicitSudahClosing) {
      auto.add('Sudah Closing Final');
    } else {
      auto.add('Belum Closing Final');
    }

    if (explicitSudahFinal) {
      auto.add('Sudah Mengerjakan Babak Final');
    } else {
      auto.add('Belum Mengerjakan Babak Final');
    }

    // 5. Juara / Belum Juara
    const explicitBelumJuara =
      combinedRoundText.includes('belum juara') || combinedRoundText.includes('tidak juara');
    const isWinner =
      !explicitBelumJuara &&
      ((typeof p.peringkat === 'number' && p.peringkat >= 1 && p.peringkat <= 10) ||
        combinedRoundText.includes('pemenang') ||
        combinedRoundText.includes('juara') ||
        combinedRoundText.includes('medali emas') ||
        combinedRoundText.includes('medali perak') ||
        combinedRoundText.includes('medali perunggu'));

    if (isWinner) {
      auto.add('Pemenang Juara');
    } else if (explicitSudahFinal || explicitBelumJuara) {
      auto.add('Belum Juara');
    }
  }

  const autoList = OSN_AUTO_LABELS.filter((lbl) => auto.has(lbl));
  const mergedSet = new Set<string>(autoList);
  for (const m of params.manualLabels ?? []) {
    const clean = m.trim();
    if (clean) mergedSet.add(clean);
  }
  return {
    autoLabels: autoList,
    mergedLabels: Array.from(mergedSet),
  };
}

function escapeAutomationRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isExactAutomationTokenHit(lowerMsg: string, token: string): boolean {
  if (/^\d$/.test(token)) {
    return new RegExp(`^(?:menu\\s*|angka\\s*)?${token}\\.?$`, 'i').test(lowerMsg);
  }
  return lowerMsg === token;
}

function isContainsAutomationTokenHit(lowerMsg: string, token: string): boolean {
  if (/^\d$/.test(token)) {
    return new RegExp(`^(?:menu\\s*|angka\\s*)?${token}\\.?$`, 'i').test(lowerMsg);
  }
  const escaped = escapeAutomationRegex(token);
  const startBoundary = /^[a-z0-9]/i.test(token) ? '(?:^|[^a-z0-9])' : '';
  const endBoundary = /[a-z0-9]$/i.test(token) ? '(?:$|[^a-z0-9])' : '';
  return new RegExp(`${startBoundary}${escaped}${endBoundary}`, 'i').test(lowerMsg);
}

function isOutOfTemplateQuestionForAi(lowerMsg: string): boolean {
  if (lowerMsg.startsWith('/')) return true;
  if (lowerMsg.includes('?')) return true;
  if (/(?:\+?62|0)8\d{6,}/.test(lowerMsg.replace(/[\s-]/g, ''))) return true;
  if (/\b(?:osn|stu|res)-?[a-z0-9]{2,}\b/i.test(lowerMsg)) return true;

  const conversationalSignals = [
    'apakah',
    'bolehkah',
    'bisakah',
    'dapatkah',
    'kenapa',
    'mengapa',
    'bagaimana',
    'gimana',
    'berapa',
    'dimana',
    'di mana',
    'kapan',
    'siapa',
    'kalau ',
    'jika ',
    'apabila ',
    'saat ',
    'ketika ',
    'anak saya',
    'ananda',
    'saya lupa',
    'tidak bisa',
    'gak bisa',
    'ga bisa',
    'nggak bisa',
    'gagal',
    'error',
    'blur',
    'buram',
    'putus',
    'terputus',
    'refresh',
    'screen timeout',
    'dua anak',
    'lebih dari satu anak',
    'beda sekolah',
    'salah pilih',
    'salah ketik',
    'cek nilai',
    'cek skor',
    'cek status',
    'cek id',
    'nilai anak',
    'skor anak',
    'pg kompleks',
    'ragu-ragu',
    'ragu ragu',
    'tts',
    'suara',
    'stempel',
    'qr code',
    'otomatis',
    'kamera',
    'webcam',
    'mikrofon',
    'incognito',
    'vpn',
    'meta pixel',
    'perwakilan sekolah',
    'benefit',
    'usia ',
    'umur ',
    'puspresnas',
    'terkurasi',
    'daftar manual',
    'tidak paham',
    'kurang paham',
    'bantu daftar',
    'format daftar',
  ];
  if (conversationalSignals.some((sig) => lowerMsg.includes(sig))) {
    return true;
  }

  const wordCount = lowerMsg.split(/\s+/).filter(Boolean).length;
  if (
    lowerMsg.includes('?') &&
    wordCount >= 3 &&
    !lowerMsg.includes('info lebih lanjut tentang ini')
  ) {
    return true;
  }
  return wordCount > 7;
}

export function matchAutomationAutoReply(params: {
  text: string;
  enabled: boolean;
  mode: AutomationAutoReplyMode;
  autoReplyAllTemplate: string;
  rules: AutomationAutoReplyRule[];
  contactLabels?: string[];
}): { matched: boolean; replyText: string; rule: AutomationAutoReplyRule | null } {
  if (!params.enabled) {
    return { matched: false, replyText: '', rule: null };
  }
  const lower = params.text.trim().toLowerCase();
  if (!lower) {
    return { matched: false, replyText: '', rule: null };
  }

  // Kiriman data pendaftaran manual WA atau komplain season sebelumnya tidak boleh tertimpa template statis automation
  if (
    parseManualWaRegistration(params.text).isManualRegistration ||
    detectPreviousSeasonComplaint(params.text).isComplaint
  ) {
    return { matched: false, replyText: '', rule: null };
  }

  const labelSet = new Set((params.contactLabels ?? []).map((l) => l.trim().toLowerCase()));
  const activeRules = (params.rules ?? [])
    .filter((r) => r.status && r.replyTemplate.trim().length > 0)
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => {
      const pa = a.rule.priority ?? 100;
      const pb = b.rule.priority ?? 100;
      return pa !== pb ? pa - pb : a.index - b.index;
    })
    .map((entry) => entry.rule)
    .filter((rule) => {
      const reqLabel = rule.targetLabel?.trim().toLowerCase();
      return !reqLabel || labelSet.has(reqLabel);
    });

  // 1) Slash command langsung dilewatkan ke Command Router / WA AI
  if (lower.startsWith('/')) {
    return { matched: false, replyText: '', rule: null };
  }

  // 2) Utamakan kecocokan persis (mis. angka "0"-"9", "menu", "Halo! Bisa minta info lebih lanjut tentang ini?", "cara daftar")
  for (const rule of activeRules) {
    const tokens = rule.keywords
      .split(/[,|\n;]+/)
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    if (tokens.some((k) => isExactAutomationTokenHit(lower, k))) {
      return { matched: true, replyText: rule.replyTemplate, rule };
    }
  }

  // 3) Pertanyaan di luar template Automation dilewatkan agar WA AI menjawab dinamis via 200 FAQ & Panduan Pengguna
  const skipBroadContainsForAi = isOutOfTemplateQuestionForAi(lower);
  if (!skipBroadContainsForAi) {
    for (const rule of activeRules) {
      if (rule.matchMode === 'exact') continue;
      const tokens = rule.keywords
        .split(/[,|\n;]+/)
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean);
      if (tokens.some((k) => isContainsAutomationTokenHit(lower, k))) {
        return { matched: true, replyText: rule.replyTemplate, rule };
      }
    }
  }

  if (params.mode === 'reply_all') {
    const tpl =
      params.autoReplyAllTemplate.trim() ||
      activeRules[0]?.replyTemplate.trim() ||
      '';
    if (tpl) {
      return { matched: true, replyText: tpl, rule: activeRules[0] ?? null };
    }
  }

  return { matched: false, replyText: '', rule: null };
}

export function parseBroadcastPhoneListCsv(raw: string): string[] {
  if (!raw.trim()) return [];
  const matches =
    raw.match(/(?:\+?62|0|\+\d{1,3})\d[\d \-().]{6,16}\d/g) ?? raw.split(/[\r\n,;|\t]+/);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of matches) {
    const digits = normalizeWaPhoneDigits(entry);
    if (digits.length >= 8 && digits.length <= 16 && !seen.has(digits)) {
      seen.add(digits);
      result.push(digits);
    }
  }
  return result;
}

export function buildExcelTemplateCsv(): string {
  return [
    'Nomor WhatsApp,Keterangan (Opsional)',
    '+6281234567890,Wali Ananda Contoh 1',
    '+6285720881111,Wali Ananda Contoh 2',
  ].join('\n');
}

export function applyWhatsAppFormatting(
  text: string,
  selectionStart: number,
  selectionEnd: number,
  formatType: 'bold' | 'italic' | 'strike' | 'bullet' | 'number' | 'quote' | 'code',
): { nextText: string; cursorPos: number } {
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  const selected = text.slice(start, end);
  const before = text.slice(0, start);
  const after = text.slice(end);

  const wrap = (prefix: string, suffix: string, fallback: string) => {
    const inner = selected || fallback;
    const inserted = `${prefix}${inner}${suffix}`;
    return {
      nextText: `${before}${inserted}${after}`,
      cursorPos: start + inserted.length,
    };
  };

  if (formatType === 'bold') return wrap('*', '*', 'teks tebal');
  if (formatType === 'italic') return wrap('_', '_', 'teks miring');
  if (formatType === 'strike') return wrap('~', '~', 'teks coret');
  if (formatType === 'code') return wrap('```', '```', 'kode');

  const lines = (selected || 'poin pesan').split('\n');
  const formattedLines = lines.map((line, i) => {
    const clean = line.trim();
    if (formatType === 'bullet') return `• ${clean}`;
    if (formatType === 'number') return `${i + 1}. ${clean}`;
    return `> ${clean}`;
  });
  const block = formattedLines.join('\n');
  const prefixSep = before && !before.endsWith('\n') ? '\n' : '';
  return {
    nextText: `${before}${prefixSep}${block}${after}`,
    cursorPos: start + prefixSep.length + block.length,
  };
}

export function renderPersonalizationTemplate(
  template: string,
  ctx: {
    target: string;
    matchedParticipant?: SyncedParticipantRecord | null;
    wfConfig?: BotAiWorkflowConfig | null;
  },
): string {
  const matched = ctx.matchedParticipant ?? null;
  const displayNomor = ctx.target.startsWith('62') ? `+${ctx.target}` : ctx.target;
  const resolvedStatus =
    [matched?.statusPendaftaran, matched?.statusSimulasi, matched?.statusPembayaran]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(' · ') || 'Terdaftar';

  let out = template
    .replaceAll('{{nomor}}', displayNomor)
    .replaceAll('{{nama}}', 'Bunda/Ayah')
    .replaceAll('{{id_peserta}}', matched?.idPeserta || '-')
    .replaceAll('{{bidang}}', matched?.bidang || 'OSN')
    .replaceAll('{{status}}', resolvedStatus);

  if (ctx.wfConfig) {
    out = renderWorkflowVariables(out, {
      senderName: 'Bunda/Ayah',
      phone: ctx.target,
      config: ctx.wfConfig,
      state: matched
        ? {
            jidOrPhone: ctx.target,
            senderName: 'Bunda/Ayah',
            namaWali: 'Bunda/Ayah',
            namaSiswa: matched.namaSiswa,
            jenjangKelas: matched.jenjangKelas || matched.bidang,
            idPeserta: matched.idPeserta,
            phase: 'siap_simulasi',
            failedAttempts: 0,
            updatedAt: new Date().toISOString(),
          }
        : undefined,
    });
  }

  return sanitizeExamDurationFromReply(out);
}

export function rewriteBroadcastMessageFallback(params: {
  baseText: string;
  participantInfo?: {
    namaSiswa?: string;
    idPeserta?: string;
    bidang?: string;
    status?: string;
  } | null;
  variationIndex: number;
}): string {
  const cleanBase = params.baseText.trim();
  if (!cleanBase) return cleanBase;

  const openings = [
    'Halo Bunda/Ayah tercinta 🙏😊, semoga hari ini penuh berkah dan semangat baru untuk Ananda.',
    'Assalamu\'alaikum / Salam hangat Bunda/Ayah 🌟🤗, izin menyampaikan informasi penting berikut ini ya.',
    'Selamat menyapa Bunda/Ayah hebat ✨🙏, kami senang sekali bisa terus mendampingi persiapan Ananda.',
    'Halo Bunda/Ayah 😊📘, terima kasih sudah mempercayakan langkah prestasi Ananda bersama kami.',
    'Salam hangat untuk Bunda/Ayah sekeluarga 🌺🙏, berikut pembaruan singkat yang perlu kami sampaikan.',
  ];
  const closings = [
    'Apabila ada hal yang ingin ditanyakan atau dicek datanya, langsung balas pesan ini kapan saja ya Bunda/Ayah! 💬✨',
    'Jangan sungkan membalas chat ini jika Ananda butuh bantuan atau Bunda/Ayah ingin mengecek status peserta ya! 🤗❤️',
    'Semoga Ananda selalu diberi kelancaran dan kepercayaan diri penuh ya Bunda/Ayah — kami siap bantu sampai tuntas! 💪🌟',
    'Jika ada kendala sekecil apa pun, kabari kami di sini ya Bunda/Ayah, dengan senang hati langsung kami dampingi! 🙏😊',
  ];

  const idx = Math.max(0, Math.floor(params.variationIndex));
  const opening = openings[idx % openings.length];
  const closing = closings[(idx + 1) % closings.length];

  const hasGreeting = /\bbunda\s*\/\s*ayah\b/i.test(cleanBase);
  const participantLine = params.participantInfo?.idPeserta
    ? `\n\n📌 Catatan Peserta: ${params.participantInfo.idPeserta}${params.participantInfo.bidang ? ` (${params.participantInfo.bidang})` : ''}`
    : '';

  const coreBody = hasGreeting
    ? cleanBase
    : `${opening}\n\n${cleanBase}`;

  const withVariations =
    idx % 2 === 1 && hasGreeting
      ? `${opening}\n\n${cleanBase.replace(/^halo\s+bunda\/ayah[^\n]*\n*/i, '')}`
      : coreBody;

  const combined = `${withVariations.trimEnd()}${participantLine}\n\n${closing}`;
  return formatWhatsAppParagraphs(sanitizeExamDurationFromReply(combined.trim()));
}

export function formatWhatsAppParagraphs(rawText: string): string {
  if (!rawText) return '';
  let text = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+$/gm, '');

  // Convert Markdown headers & double-asterisk bold into clean WhatsApp single-asterisk bold
  text = text
    .replace(/^#{1,4}\s+([^\n]+)$/gm, '*$1*')
    .replace(/\*\*([^*\n]+)\*\*/g, '*$1*');

  // Ensure numbered emoji items (1️⃣..9️⃣) and bullets glued mid-line start on a clean line
  text = text
    .replace(/([^\n])\s+([1-9]️⃣)/g, '$1\n$2')
    .replace(/([^\n])\s+([•▪▫])/g, '$1\n$2')
    .replace(/([.!?:])\s+(\d+\.\s+[A-Z*])/g, '$1\n$2');

  // If an opening greeting line immediately continues into body text on the same line, break it nicely
  const rawLines = text.split('\n');
  const expandedLines: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) {
      expandedLines.push('');
      continue;
    }

    // Separate greeting sentence from follow-up prose when crammed into one long line
    if (
      i === 0 &&
      line.length > 170 &&
      /^(?:halo|assalamu|selamat\s+(?:pagi|siang|sore|malam|datang|menyapa)|terima\s+kasih)/i.test(line)
    ) {
      const greetingSplit = line.match(
        /^([^.!?]{25,130}[.!?](?:\s*[\p{Emoji_Presentation}\p{Extended_Pictographic}]\uFE0F?)*)\s+(.{40,})$/u,
      );
      if (greetingSplit) {
        expandedLines.push(greetingSplit[1].trim(), '', greetingSplit[2].trim());
        continue;
      }
    }

    expandedLines.push(line);
  }

  // Group lines into logical blocks, adding spacing around list blocks and splitting dense prose blobs
  const isListLine = (ln: string) =>
    /^(?:[1-9]️⃣|[•\-*]\s+|\d+\.\s+)/.test(ln) && !/^\*[^*]+\*$/.test(ln);

  const rawBlocks: string[] = [];
  let currentBlock: string[] = [];
  for (const ln of expandedLines) {
    if (ln === '') {
      if (currentBlock.length > 0) {
        rawBlocks.push(currentBlock.join('\n'));
        currentBlock = [];
      }
      continue;
    }

    const prevLine = currentBlock.length > 0 ? currentBlock[currentBlock.length - 1] : null;
    if (prevLine !== null && isListLine(ln) !== isListLine(prevLine)) {
      rawBlocks.push(currentBlock.join('\n'));
      currentBlock = [ln];
      continue;
    }

    currentBlock.push(ln);
  }
  if (currentBlock.length > 0) {
    rawBlocks.push(currentBlock.join('\n'));
  }

  const finalParagraphs: string[] = [];
  for (const block of rawBlocks) {
    const lines = block.split('\n');
    const isListBlock = lines.every((l) => isListLine(l)) || lines.length > 1;
    if (isListBlock || block.length <= 240) {
      finalParagraphs.push(block);
      continue;
    }

    // Split dense single-line prose block (> 240 chars) at sentence boundaries outside URLs/numbers
    const sentences: string[] = [];
    let buffer = '';
    const tokens = block.split(
      /(?<=[.!?])\s+(?=(?:[A-Z0-9*]|[\p{Emoji_Presentation}\p{Extended_Pictographic}]))/u,
    );
    for (const part of tokens) {
      if (!part) continue;
      if (buffer && buffer.length + part.length + 1 > 220) {
        sentences.push(buffer.trim());
        buffer = part;
      } else {
        buffer = buffer ? `${buffer} ${part}` : part;
      }
    }
    if (buffer.trim()) sentences.push(buffer.trim());

    for (const para of sentences) {
      finalParagraphs.push(para);
    }
  }

  // Tambahkan 1 paragraf lebihan (\n\n\n) antar blok agar tampilan pesan WhatsApp lega & mudah dibaca
  return finalParagraphs
    .join('\n\n\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

export function classifyWaDisconnectAction(params: {
  statusCode?: number;
  isExplicitManualLogout?: boolean;
  wasConnected: boolean;
  hasSavedCreds: boolean;
  consecutive401Count: number;
  reconnectCount: number;
  viewerActive: boolean;
}): {
  action: 'soft_reconnect' | 'retry_backoff' | 'wipe_and_qr' | 'conflict_pause' | 'idle_qr_expired';
  delayMs: number;
  next401Count: number;
  clearCreds: boolean;
  userMessage: string;
} {
  const {
    statusCode,
    isExplicitManualLogout,
    wasConnected,
    hasSavedCreds,
    consecutive401Count,
    reconnectCount,
    viewerActive,
  } = params;

  if (isExplicitManualLogout) {
    return {
      action: 'wipe_and_qr',
      delayMs: 800,
      next401Count: 0,
      clearCreds: true,
      userMessage: 'Perangkat WhatsApp diputuskan oleh pengguna. Membuat kode QR baru...',
    };
  }

  // 401 = loggedOut or spurious proxy reset on WA Web socket
  if (statusCode === 401) {
    if (hasSavedCreds && consecutive401Count < 2) {
      // Protect paired session from transient 401 glitches before deleting creds!
      return {
        action: 'soft_reconnect',
        delayMs: 2500,
        next401Count: consecutive401Count + 1,
        clearCreds: false,
        userMessage: 'Memverifikasi ulang kestabilan sesi WhatsApp yang tersimpan...',
      };
    }
    return {
      action: 'wipe_and_qr',
      delayMs: 1200,
      next401Count: 0,
      clearCreds: true,
      userMessage: 'Sesi WhatsApp berakhir dari perangkat utama. Membuat kode QR baru...',
    };
  }

  // 440 = connectionReplaced / conflict — never wipe auth, pause gently so sockets do not loop
  if (statusCode === 440) {
    return {
      action: 'conflict_pause',
      delayMs: 12_000,
      next401Count: 0,
      clearCreds: false,
      userMessage: 'Menjaga koneksi WhatsApp tetap stabil (sinkronisasi sesi aktif)...',
    };
  }

  // 515 = restartRequired right after scanning QR
  if (statusCode === 515) {
    return {
      action: 'soft_reconnect',
      delayMs: 800,
      next401Count: 0,
      clearCreds: false,
      userMessage: 'QR berhasil dipindai! Menyinkronkan perangkat WhatsApp...',
    };
  }

  if (wasConnected || hasSavedCreds) {
    const backoffTable = [2000, 4000, 8000, 15_000, 25_000];
    const idx = Math.min(Math.max(0, reconnectCount), backoffTable.length - 1);
    return {
      action: 'retry_backoff',
      delayMs: backoffTable[idx],
      next401Count: 0,
      clearCreds: false,
      userMessage: 'Menghubungkan ulang sesi WhatsApp secara otomatis di latar belakang...',
    };
  }

  if (viewerActive) {
    return {
      action: 'soft_reconnect',
      delayMs: 1500,
      next401Count: 0,
      clearCreds: false,
      userMessage: 'Kode QR kedaluwarsa, sedang membuat QR baru secara otomatis...',
    };
  }

  return {
    action: 'idle_qr_expired',
    delayMs: 0,
    next401Count: 0,
    clearCreds: false,
    userMessage: 'Sesi kode QR sebelumnya berakhir. Klik Perbarui Barcode untuk membuat QR baru.',
  };
}

export const DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES = [90, 720, 1440, 2880] as const;

export function hasLeadOptedOut(text: string): boolean {
  const lower = (text || '').trim().toLowerCase();
  if (!lower) return false;
  return [
    'stop',
    'berhenti',
    'jangan kirim',
    'tidak berminat',
    'nggak minat',
    'ga minat',
    'batal daftar',
    'unsub',
  ].some((kw) => lower === kw || lower.includes(kw));
}

export function evaluateUnregisteredLeadFollowUp(params: {
  record: LeadFollowUpRecord;
  isRegisteredInCbt: boolean;
  nowMs: number;
  autoLeadFollowUpEnabled: boolean;
  delaysMinutes?: readonly number[];
}): {
  shouldSendNow: boolean;
  nextStatus: LeadFollowUpRecord['status'];
  nextStepToSend: number | null;
  stopReason: string | null;
  nextDueAt: string | null;
} {
  const { record, isRegisteredInCbt, nowMs, autoLeadFollowUpEnabled } = params;
  const delays =
    params.delaysMinutes && params.delaysMinutes.length > 0
      ? params.delaysMinutes
      : DEFAULT_UNREGISTERED_LEAD_FOLLOWUP_MINUTES;

  if (isRegisteredInCbt) {
    return {
      shouldSendNow: false,
      nextStatus: 'registered',
      nextStepToSend: null,
      stopReason: 'Peserta sudah terdaftar di database CBT OSN',
      nextDueAt: null,
    };
  }

  if (record.status === 'opted_out' || record.status === 'paused' || record.status === 'registered') {
    return {
      shouldSendNow: false,
      nextStatus: record.status,
      nextStepToSend: null,
      stopReason: record.stoppedReason || null,
      nextDueAt: null,
    };
  }

  if (record.followUpStep >= delays.length) {
    return {
      shouldSendNow: false,
      nextStatus: 'completed',
      nextStepToSend: null,
      stopReason: 'Seluruh tahap follow-up pendaftaran telah selesai dikirim',
      nextDueAt: null,
    };
  }

  const delayMinutes = Math.max(1, delays[record.followUpStep] ?? 90);
  const anchorIso = record.lastFollowUpAt || record.lastOutboundAt || record.lastInboundAt;
  const anchorMs = Date.parse(anchorIso);
  const baseMs = Number.isFinite(anchorMs) ? anchorMs : nowMs;
  const dueMs = baseMs + delayMinutes * 60_000;
  const dueIso = new Date(dueMs).toISOString();

  if (!autoLeadFollowUpEnabled) {
    return {
      shouldSendNow: false,
      nextStatus: 'active',
      nextStepToSend: null,
      stopReason: null,
      nextDueAt: dueIso,
    };
  }

  if (nowMs >= dueMs) {
    return {
      shouldSendNow: true,
      nextStatus: 'active',
      nextStepToSend: record.followUpStep + 1,
      stopReason: null,
      nextDueAt: dueIso,
    };
  }

  return {
    shouldSendNow: false,
    nextStatus: 'active',
    nextStepToSend: null,
    stopReason: null,
    nextDueAt: dueIso,
  };
}

export function buildUnregisteredLeadFollowUpMessage(params: {
  step: number;
  portalUrl?: string;
  lastQuerySnippet?: string;
}): string {
  const portal = params.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const grupUrl = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
  const saluranUrl = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';

  let raw = '';
  if (params.step <= 1) {
    raw = `Halo Bunda/Ayah 🙏😊 Perkenalkan kembali ya, saya *Naura* dari tim pendamping *ATMA OSN 2026* yang sudah terkurasi resmi Puspresnas.

Naura izin menindaklanjuti chat Bunda/Ayah sebelumnya ya. Kira-kira Ananda sudah jadi didaftarkan atau ada bagian yang masih bikin bingung nih Bunda/Ayah? Kalau ada yang ingin ditanyakan, cerita aja sama Naura ya — bisa daftar lewat link atau Naura bantu daftarkan manual lewat chat WA ini kok!

Pendaftarannya singkat (kurang dari 2 menit) langsung lewat portal resmi:
👉 ${portal}

1️⃣ Buka link portal lalu pilih tab *Daftar Baru* (orang tua/wali) atau *Daftar Sebagai Perwakilan Sekolah*
2️⃣ Isi data wali 1x saja (1 nomor WA bisa dipakai untuk beberapa anak ya) lalu pilih Kategori A (PAUD/TK), B (SD/MI), atau C (SMP/MTs)
3️⃣ Setelah daftar, Ananda langsung bisa coba latihan *Simulasi Ujian 24/7 gratis* supaya makin percaya diri 🌟`;
  } else if (params.step === 2) {
    raw = `Halo Bunda/Ayah tercinta 🌟🙏 Apa kabar hari ini? Semoga aktivitas keluarga berjalan lancar ya.

Naura izin mengingatkan hangat nih, pendaftaran *ATMA OSN 2026* (yang sudah terkurasi resmi Puspresnas) bersama LKP Prestasi Nusantara masih terbuka dan bisa diikuti Ananda langsung dari rumah tanpa instal aplikasi tambahan.

Cukup lewat browser HP di *${portal}*, Ananda bisa ikut *Simulasi Ujian 24/7* dan *Babak Penyisihan* di 4 bidang mapel (Matematika, IPA/Sains, Bahasa Indonesia, dan Bahasa Inggris) 💪📘

• Bisa daftar *lebih dari 1 mapel* sekaligus dalam satu akun
• Ada fitur suara *Dengarkan Soal* yang ramah anak
• Setelah daftar, jangan lupa gabung ke *Grup WA Resmi*: ${grupUrl} dan *Saluran WA Resmi*: ${saluranUrl} ya Bunda/Ayah agar info jadwal nggak terlewat

Apakah ada kendala saat mengisi form pendaftarannya, Bunda/Ayah?`;
  } else if (params.step === 3) {
    raw = `Selamat menyapa Bunda/Ayah hebat ✨🤗

Naura barusan cek ulang database terbaru di *${portal}*, sepertinya nama Ananda belum tercatat sebagai peserta terdaftar nih Bunda/Ayah 😊

Sayang sekali kalau kesempatan ini terlewat, karena begitu mendaftar Ananda langsung dapat:
1️⃣ Akses latihan *Simulasi Ujian CBT* yang buka 24/7 sebelum Babak Penyisihan
2️⃣ Pengalaman mengerjakan 20 soal interaktif standar Olimpiade Nasional
3️⃣ Peluang meraih *E-Sertifikat Resmi ber-QR Code* yang sudah terkurasi Puspresnas (https://puspresnas-lovat.vercel.app/) 🏅🎓

Kalau Bunda/Ayah kurang paham cara mengisi link, cukup balas chat ini dengan format daftar manual (*Nama Lengkap Ananda, Asal Sekolah, Jenjang/Kelas, Mapel Pilihan, Nama Wali, Domisili*) supaya langsung Naura bantu daftarkan ya! 🙏❤️`;
  } else {
    raw = `Halo Bunda/Ayah 🙏🌟

Naura izin menyapa hangat untuk memastikan Bunda/Ayah nggak ketinggalan info pendaftaran *ATMA OSN 2026* bersama LKP Prestasi Nusantara (terkurasi resmi Puspresnas).

Kapan pun Bunda/Ayah siap mendaftarkan Ananda, portal resmi *${portal}* selalu buka 24 jam melalui tab *Daftar Baru* — atau kirim data pendaftaran manual langsung di chat WA ini agar dibantu Naura ya 📘✨`;
  }

  return ensureViaPersonaFormatting(raw, {
    isNewLead: params.step <= 1,
    personaName: 'Naura',
    seed: params.step,
  });
}

export function computeNextScheduleExecution(params: {
  recurrence: ScheduledRecurrence;
  currentStartTimeIso: string;
  nowMs: number;
  sentCount: number;
  failedCount: number;
  lastErr?: string;
}): {
  status: ScheduledMessageStatus;
  resultDetail: string;
  nextStartTime?: string;
} {
  const { recurrence, currentStartTimeIso, nowMs, sentCount, failedCount, lastErr } = params;
  if (recurrence === 'Daily' || recurrence === 'Weekly') {
    const addMs = recurrence === 'Daily' ? 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000;
    const baseMs = Number.isFinite(Date.parse(currentStartTimeIso))
      ? Date.parse(currentStartTimeIso)
      : nowMs;
    const nextIso = new Date(Math.max(nowMs, baseMs) + addMs).toISOString();
    return {
      status: failedCount > 0 && sentCount === 0 ? 'Send failed' : 'Pending',
      resultDetail:
        sentCount > 0
          ? `Siklus terakhir terkirim ke ${sentCount} tujuan · terjadwal ulang (${recurrence}).`
          : lastErr || 'Menunggu koneksi WA untuk siklus berikutnya.',
      nextStartTime: nextIso,
    };
  }

  return {
    status: failedCount > 0 && sentCount === 0 ? 'Send failed' : 'Completed',
    resultDetail:
      sentCount > 0
        ? `Terkirim ke ${sentCount} tujuan${failedCount > 0 ? ` (${failedCount} gagal)` : ''}.`
        : lastErr || 'Gagal mengirim pesan terjadwal.',
  };
}

export function validateBroadcastPayload(input: {
  messageTemplate?: string;
  includeAttachment?: boolean;
  attachment?: BroadcastAttachmentPayload | null;
  includeVoiceNote?: boolean;
  voiceAudioDataUrl?: string;
}): { valid: boolean; error?: string } {
  const hasText = Boolean(input.messageTemplate?.trim());
  const att = input.attachment ?? null;

  if (input.includeAttachment) {
    if (!att) {
      return { valid: false, error: 'Pilih file lampiran atau isi kontak terlebih dahulu.' };
    }
    if (att.type === 'Kontak') {
      const contactDigits = normalizeWaPhoneDigits(att.contactPhone ?? '');
      if (!att.contactName?.trim() || contactDigits.length < 7) {
        return {
          valid: false,
          error: 'Isi Nama Kontak dan Nomor WhatsApp kontak yang valid untuk lampiran Kontak.',
        };
      }
    } else if (!att.dataUrl?.trim()) {
      return {
        valid: false,
        error: `Unggah file ${att.type} terlebih dahulu karena opsi Kirim lampiran aktif.`,
      };
    }
  }

  if (input.includeVoiceNote && !input.voiceAudioDataUrl?.trim()) {
    return {
      valid: false,
      error: 'Unggah file audio terlebih dahulu karena opsi Pesan suara aktif.',
    };
  }

  if (!hasText && !input.includeAttachment && !input.includeVoiceNote) {
    return {
      valid: false,
      error: 'Teks pesan, lampiran, atau pesan suara wajib diisi sebelum mengirim broadcast.',
    };
  }

  return { valid: true };
}

// --- Save Kontak Otomatis, Pengingat Babak, Konfirmasi Pendaftaran & Follow-Up Belum Simulasi ---

export const DEFAULT_SIMULASI_FOLLOWUP_MINUTES = [120, 720, 1440] as const;

export function formatWibLeadContactName(isoOrMs?: string | number): string {
  let ms = Date.now();
  if (typeof isoOrMs === 'number' && Number.isFinite(isoOrMs)) {
    ms = isoOrMs > 0 && isoOrMs < 1_000_000_000_000 ? isoOrMs * 1000 : isoOrMs;
  } else if (typeof isoOrMs === 'string' && isoOrMs.trim()) {
    const parsed = Date.parse(isoOrMs.trim());
    if (Number.isFinite(parsed)) {
      ms = parsed;
    }
  }
  const wib = new Date(ms + 7 * 3600_000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(wib.getUTCFullYear() % 100).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const min = String(wib.getUTCMinutes()).padStart(2, '0');
  return `Lead ${dd}/${mm}/${yy} ${hh}:${min}`;
}

function sanitizeContactField(raw: string | undefined, fallback: string, stripQuotes = false): string {
  let clean = (raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+-\s+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (stripQuotes) {
    clean = clean.replace(/["'`]+/g, '').trim();
  }
  return (clean || fallback).toUpperCase();
}

export function formatOsnParticipantContactName(
  participant: Pick<
    SyncedParticipantRecord,
    'namaSiswa' | 'sekolah' | 'namaWali' | 'jenjangKelas' | 'bidang'
  >,
): string {
  const namaPeserta = sanitizeContactField(participant.namaSiswa, 'PESERTA OSN');
  const namaSekolah = sanitizeContactField(participant.sekolah, 'SEKOLAH PESERTA');
  const namaWali = sanitizeContactField(participant.namaWali, 'ORANG TUA', true);
  const kategori = sanitizeContactField(participant.jenjangKelas, 'UMUM');
  const mapel = sanitizeContactField(participant.bidang, 'OSN');
  return `${namaPeserta} - ${namaSekolah} - BUNDA "${namaWali}" - ${kategori} - ${mapel}`;
}

export function buildOsnContactsVcf(
  contacts: Pick<
    SavedOsnContactRecord,
    'formattedContactName' | 'displayPhone' | 'phoneDigits' | 'sekolah' | 'idPeserta' | 'kategori' | 'mapel'
  >[],
): string {
  const blocks: string[] = [];
  for (const c of contacts) {
    const digits = normalizeWaPhoneDigits(c.phoneDigits || c.displayPhone);
    if (digits.length < 8) continue;
    const tel = `+${digits}`;
    const fn = c.formattedContactName.replace(/[\r\n;]/g, ' ').trim();
    const org = `${c.sekolah || 'PESERTA OSN'} | ${c.kategori} - ${c.mapel}`.replace(/[\r\n;]/g, ' ');
    blocks.push(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${fn}`,
        `N:${fn};;;;`,
        `ORG:${org}`,
        `TEL;type=CELL;type=VOICE;waid=${digits}:${tel}`,
        `NOTE:ID Peserta OSN: ${c.idPeserta}`,
        'END:VCARD',
      ].join('\r\n'),
    );
  }
  return blocks.join('\r\n');
}

export function isValidRegisteredParticipantForConfirmation(
  participant: SyncedParticipantRecord | null | undefined,
): boolean {
  if (!participant) return false;
  const reg = `${participant.statusPendaftaran || ''}`.toLowerCase();
  const id = `${participant.idPeserta || ''}`.trim();
  const nama = `${participant.namaSiswa || ''}`.trim();
  const digits = normalizeWaPhoneDigits(participant.nomorWa || '');

  if (!id || !nama || digits.length < 8) return false;
  if (
    reg.includes('belum daftar') ||
    reg.includes('prospek') ||
    reg.includes('lead baru') ||
    reg.includes('batal') ||
    reg.includes('ditolak')
  ) {
    return false;
  }
  return true;
}

export function hasParticipantCompletedRound(
  participant: SyncedParticipantRecord,
  round: StageReminderRound,
  state?: Partial<ParticipantConversationState> | null,
): boolean {
  const { autoLabels } = computeAutoLabelsForContact({
    participant,
    state: state ?? null,
    hasInboundChat: true,
  });
  if (round === 'final') {
    return autoLabels.includes('Sudah Mengerjakan Babak Final');
  }
  if (round === 'penyisihan') {
    return autoLabels.includes('Sudah Mengerjakan Babak Penyisihan');
  }
  return autoLabels.includes('Sudah Mengerjakan Babak Simulasi');
}

export function filterParticipantsPendingRound(
  participants: SyncedParticipantRecord[],
  round: StageReminderRound,
  states?: ParticipantConversationState[],
): SyncedParticipantRecord[] {
  const seenPhoneOrId = new Set<string>();
  const pending: SyncedParticipantRecord[] = [];
  const stateList = states ?? [];

  for (const p of participants) {
    if (!isValidRegisteredParticipantForConfirmation(p)) continue;
    const digits = normalizeWaPhoneDigits(p.nomorWa || '');
    if (digits.length < 8) continue;

    const matchedState =
      stateList.find(
        (st) =>
          (st.idPeserta && st.idPeserta.toUpperCase() === p.idPeserta.toUpperCase()) ||
          normalizeWaPhoneDigits(st.jidOrPhone) === digits,
      ) ?? null;

    if (hasParticipantCompletedRound(p, round, matchedState)) {
      continue;
    }

    const dedupeKey = digits || p.idPeserta.toUpperCase();
    if (seenPhoneOrId.has(dedupeKey)) continue;
    seenPhoneOrId.add(dedupeKey);
    pending.push(p);
  }

  return pending;
}

export function buildStageReminderMessage(
  round: StageReminderRound,
  participant: SyncedParticipantRecord,
  config?: Partial<BotAiWorkflowConfig> | null,
): string {
  const portalUrl = config?.registrationPortalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const finalRegUrl = config?.finalRegistrationUrl?.trim() || 'https://forms.gle/rtYc4vscQ2vfKfpAA';
  const grupUrl = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
  const saluranUrl = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';
  const namaSiswa = participant.namaSiswa.trim() || 'Ananda';
  const kategori = participant.jenjangKelas.trim() || 'OSN 2026';
  const mapel = participant.bidang.trim() || 'Pilihan Ananda';
  const idPeserta = participant.idPeserta.trim() || '-';

  let raw = '';
  if (round === 'simulasi') {
    raw = `Halo Bunda/Ayah 🙏😊 Saya *Naura* dari tim pendamping *ATMA OSN 2026* ya.

Berdasarkan data terbaru di portal *ATMA OSN 2026*, Ananda *${namaSiswa}* (${kategori} · ${mapel} · ID: *${idPeserta}*) sudah terdaftar resmi, namun tercatat *belum menyelesaikan Babak Simulasi* nih Bunda/Ayah 🌟

Yuk ajak Ananda mencoba *Simulasi Ujian CBT 24/7* terlebih dahulu supaya terbiasa dengan tampilan soal, navigasi, dan fitur audio *Dengarkan Soal* sebelum menghadapi babak resmi ya:

1️⃣ Buka *${portalUrl}* lewat Google Chrome / Safari di HP atau laptop
2️⃣ Pilih tab *Login Siswa*, lalu masukkan *Nama Lengkap Anak* & *Nomor WA Terdaftar* (tidak perlu kode token)
3️⃣ Pilih ujian *Simulasi* dan ikuti 20 soal latihan dengan tenang ya Bunda/Ayah 💪📘

Jangan lupa pastikan sudah bergabung di *Grup WA Resmi* (${grupUrl}) & *Saluran WA* (${saluranUrl}) ya Bunda/Ayah.`;
  } else if (round === 'penyisihan') {
    raw = `Halo Bunda/Ayah tercinta 🙏🚀 Saya *Naura* izin mengingatkan hangat nih.

Berdasarkan pantauan data terbaru, Ananda *${namaSiswa}* (${kategori} · ${mapel} · ID: *${idPeserta}*) tercatat *belum mengerjakan Babak Penyisihan* *ATMA OSN 2026* (yang sudah terkurasi resmi Puspresnas).

Yuk dampingi Ananda login dan segera mengerjakan Babak Penyisihan sebelum jadwal sesi berakhir agar hasil dan peluang lolos ke Babak Final Nasional tetap aman terjaga 🏆📘

• Buka portal resmi: *${portalUrl}*
• Login menggunakan *Nama Lengkap Anak* dan *Nomor WA Terdaftar* (tanpa kode token)
• Pastikan jaringan stabil, aktifkan mode *Jangan Ganggu (DND)* agar layar ujian tetap fokus, dan klik kirim sampai muncul Bukti Tanda Terima (*RES-...*)`;
  } else {
    raw = `Halo Bunda/Ayah hebat 🙏🏆 Saya *Naura* dari *ATMA OSN 2026* izin mengingatkan dengan penuh semangat.

Ananda *${namaSiswa}* (${kategori} · ${mapel} · ID: *${idPeserta}*) tercatat *belum menyelesaikan Babak Final* *ATMA OSN 2026* yang sudah terkurasi resmi Puspresnas.

Pastikan persiapan akhir sudah beres ya agar Ananda bisa tampil maksimal dan meraih *E-Sertifikat Resmi ber-QR Code*:

• Bila belum aktivasi/konfirmasi Tiket Final (IDR 99.000 via BCA *555-512-4926 A/N ATMA*), silakan lengkapi konfirmasi di *${finalRegUrl}*
• Masuk ke portal ujian *${portalUrl}* via tab *Login Siswa* memakai *Nama Lengkap Anak* & *Nomor WA Terdaftar*
• Pantau pengumuman resmi di *Grup WA* (${grupUrl}) & *Saluran WA* (${saluranUrl})`;
  }

  return ensureViaPersonaFormatting(raw, { personaName: 'Naura' });
}

export function buildRegistrationConfirmationMessage(
  participant: SyncedParticipantRecord,
  config?: Partial<BotAiWorkflowConfig> | null,
): string {
  const portalUrl = config?.registrationPortalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const grupUrl = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
  const saluranUrl = 'https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m';
  const namaSiswa = participant.namaSiswa.trim() || 'Ananda';
  const sekolah = participant.sekolah.trim() || 'Sekolah Peserta';
  const kategori = participant.jenjangKelas.trim() || 'OSN 2026';
  const mapel = participant.bidang.trim() || 'OSN';
  const idPeserta = participant.idPeserta.trim();

  const raw = `Halo Bunda/Ayah 🙏😊🎉 Saya *Naura* dari *ATMA OSN 2026*.

Alhamdulillah, *Konfirmasi Pendaftaran Resmi ATMA OSN 2026* (terkurasi resmi Puspresnas) atas nama Ananda sudah *TERCATAT VALID* di sistem kami! Terima kasih banyak atas kepercayaan Bunda/Ayah mendampingi Ananda berkarya dan berprestasi bersama LKP Prestasi Nusantara 🌟❤️

📋 *Data Pendaftaran Terverifikasi:*
• *Nama Peserta*: ${namaSiswa}
• *Sekolah*: ${sekolah}
• *Kategori & Mapel*: ${kategori} · ${mapel}
• *ID / Arsip Sistem*: *${idPeserta}*
• *Status*: ${participant.statusPendaftaran || 'Terdaftar Valid'}

🔐 *Cara Login Ujian & Simulasi 24/7:*
1️⃣ Buka portal resmi *${portalUrl}* di Google Chrome / Safari
2️⃣ Pilih tab *Login Siswa*, lalu cukup masukkan *Nama Lengkap Anak* dan *Nomor WA Terdaftar* (tidak perlu memasukkan kode token)
3️⃣ Yuk ajak Ananda mencoba menu *Simulasi Ujian 24/7* terlebih dahulu agar terbiasa dengan sistem CBT

📢 *Wajib Bergabung Komunitas Resmi:*
• *Grup WA Peserta*: ${grupUrl}
• *Saluran WA Update*: ${saluranUrl}`;

  return ensureViaPersonaFormatting(raw, { personaName: 'Naura' });
}

export function buildSimulasiFollowUpMessage(params: {
  participant: SyncedParticipantRecord;
  step: number;
  portalUrl?: string;
}): string {
  const portalUrl = params.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';
  const grupUrl = 'https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2';
  const p = params.participant;
  const namaSiswa = p.namaSiswa.trim() || 'Ananda';
  const kategori = p.jenjangKelas.trim() || 'OSN 2026';
  const mapel = p.bidang.trim() || 'OSN';

  let raw = '';
  if (params.step <= 1) {
    raw = `Halo Bunda/Ayah yang luar biasa 🙏😊✨ Saya *Naura* dari *ATMA OSN 2026*.

Naura izin menyapa hangat untuk mengingatkan bahwa Ananda *${namaSiswa}* (${kategori} · ${mapel} · ID: *${p.idPeserta}*) sudah terdaftar resmi, namun di database *${portalUrl}* terpantau *belum mencoba Babak Simulasi* nih Bunda/Ayah.

Latihan *Simulasi 24/7* sangat membantu Ananda mengenali tombol navigasi dan fitur suara soal supaya nanti saat Babak Penyisihan jauh lebih tenang dan siap! 🌟📘

1️⃣ Buka *${portalUrl}* via browser HP/laptop
2️⃣ Klik tab *Login Siswa*, isi *Nama Lengkap Anak* & *Nomor WA Terdaftar* (tanpa kode token)
3️⃣ Pilih menu *Simulasi* kapan saja selama 24 jam`;
  } else if (params.step === 2) {
    raw = `Selamat menyapa kembali Bunda/Ayah 🙏📘🌟 Ini dengan *Naura* lagi ya.

Melihat data terbaru di *ATMA OSN 2026*, Ananda *${namaSiswa}* (${mapel}) tercatat masih *belum menyelesaikan Babak Simulasi*.

Yuk luangkan sebentar menemani Ananda mencoba latihan *Simulasi 24/7* lewat *${portalUrl}* hari ini agar nggak canggung saat hari H nanti ya Bunda/Ayah 💪🏆

• Gunakan Google Chrome / Safari versi terbaru dengan sinyal stabil
• Login cukup pakai *Nama Lengkap Anak* + *No. WA Terdaftar*
• Info pembinaan harian juga rutin dibagikan di *Grup WA Resmi*: ${grupUrl}`;
  } else {
    raw = `Halo Bunda/Ayah hebat 🙏🌟 Ini *Naura* izin mengingatkan hangat untuk yang terakhir terkait *Babak Simulasi 24/7* bagi Ananda *${namaSiswa}* (*${p.idPeserta}*).

Kapan pun Ananda siap berlatih, silakan langsung masuk ke *${portalUrl}* lewat tab *Login Siswa* memakai *Nama Lengkap Anak* dan *Nomor WA Terdaftar*.`;
  }

  return ensureViaPersonaFormatting(raw, {
    personaName: 'Naura',
    seed: params.step,
  });
}

export function evaluateRegisteredSimulasiFollowUp(params: {
  record: RegisteredParticipantAutomationRecord;
  hasCompletedSimulasi: boolean;
  nowMs: number;
  autoSimulasiFollowUpEnabled: boolean;
  delaysMinutes?: readonly number[];
}): {
  shouldSendNow: boolean;
  nextStatus: RegisteredParticipantAutomationRecord['simulasiFollowUpStatus'];
  nextStepToSend: number | null;
  nextDueAt: string | null;
} {
  const { record, hasCompletedSimulasi, nowMs, autoSimulasiFollowUpEnabled } = params;
  const delays =
    params.delaysMinutes && params.delaysMinutes.length > 0
      ? params.delaysMinutes
      : DEFAULT_SIMULASI_FOLLOWUP_MINUTES;

  if (!record.registrationValid) {
    return {
      shouldSendNow: false,
      nextStatus: 'skipped',
      nextStepToSend: null,
      nextDueAt: null,
    };
  }

  if (hasCompletedSimulasi) {
    return {
      shouldSendNow: false,
      nextStatus: 'completed',
      nextStepToSend: null,
      nextDueAt: null,
    };
  }

  if (record.simulasiFollowUpStatus === 'paused' || record.simulasiFollowUpStatus === 'skipped') {
    return {
      shouldSendNow: false,
      nextStatus: record.simulasiFollowUpStatus,
      nextStepToSend: null,
      nextDueAt: null,
    };
  }

  if (record.simulasiFollowUpStep >= delays.length) {
    return {
      shouldSendNow: false,
      nextStatus: 'completed',
      nextStepToSend: null,
      nextDueAt: null,
    };
  }

  const delayMinutes = Math.max(1, delays[record.simulasiFollowUpStep] ?? 120);
  const anchorIso =
    record.lastSimulasiFollowUpAt || record.registrationConfirmedAt || record.registeredAt;
  const anchorMs = Date.parse(anchorIso);
  const baseMs = Number.isFinite(anchorMs) ? anchorMs : nowMs;
  const dueMs = baseMs + delayMinutes * 60_000;
  const dueIso = new Date(dueMs).toISOString();

  if (!autoSimulasiFollowUpEnabled) {
    return {
      shouldSendNow: false,
      nextStatus: 'active',
      nextStepToSend: null,
      nextDueAt: dueIso,
    };
  }

  if (nowMs >= dueMs) {
    return {
      shouldSendNow: true,
      nextStatus: 'active',
      nextStepToSend: record.simulasiFollowUpStep + 1,
      nextDueAt: dueIso,
    };
  }

  return {
    shouldSendNow: false,
    nextStatus: 'active',
    nextStepToSend: null,
    nextDueAt: dueIso,
  };
}

// --- Follow-Up Lead Lama, Komplain Season Sebelumnya & Anti-Banned ---

export function formatLegacyFollowUpContactCode(sequenceNumber: number): string {
  const safeSeq = Math.max(1, Math.floor(Number.isFinite(sequenceNumber) ? sequenceNumber : 1));
  const padded = String(safeSeq).padStart(3, '0');
  return `FU OSN DATA ${padded}`;
}

export interface RawLegacyParticipantInput {
  phone?: string;
  phoneDigits?: string;
  namaWali?: string;
  namaAnak?: string;
  childrenNames?: string[];
  sekolah?: string;
  alamat?: string;
  kota?: string;
  mapel?: string;
  kategori?: string;
  email?: string;
  eventTimestamp?: string;
}

export function deduplicateLegacyParticipants(
  rawRows: RawLegacyParticipantInput[],
  startSequence = 1,
): LegacyFollowUpContact[] {
  const nowIso = new Date().toISOString();
  const byPhone = new Map<string, LegacyFollowUpContact>();
  let seq = Math.max(1, Math.floor(startSequence));

  for (const row of rawRows) {
    const digits = normalizeWaPhoneDigits(row.phoneDigits || row.phone || '');
    if (!digits || digits.length < 10 || digits.length > 15 || !digits.startsWith('628')) {
      continue;
    }

    const childClean = (row.namaAnak || '').replace(/\s+/g, ' ').trim();
    const extraChildren = Array.isArray(row.childrenNames)
      ? row.childrenNames.map((n) => String(n || '').trim()).filter(Boolean)
      : [];
    const mapelClean = (row.mapel || '').replace(/\s+/g, ' ').trim();
    const sekolahClean = (row.sekolah || '').replace(/\s+/g, ' ').trim();
    const waliClean = (row.namaWali || '').replace(/\s+/g, ' ').trim();
    const alamatClean = (row.alamat || '').replace(/\s+/g, ' ').trim();
    const kotaClean = (row.kota || '').replace(/\s+/g, ' ').trim();
    const kategoriClean = (row.kategori || '').replace(/\s+/g, ' ').trim();

    const existing = byPhone.get(digits);
    if (existing) {
      for (const cn of [childClean, ...extraChildren]) {
        if (cn && !existing.childrenNames.some((x) => x.toLowerCase() === cn.toLowerCase())) {
          existing.childrenNames.push(cn);
        }
      }
      if (!existing.namaAnak && childClean) existing.namaAnak = childClean;
      if (!existing.namaWali && waliClean) existing.namaWali = waliClean;
      if (!existing.sekolah && sekolahClean) existing.sekolah = sekolahClean;
      if (!existing.alamat && alamatClean) existing.alamat = alamatClean;
      if (!existing.kota && kotaClean) existing.kota = kotaClean;
      if (!existing.kategori && kategoriClean) existing.kategori = kategoriClean;
      if (mapelClean && !existing.mapel.toLowerCase().includes(mapelClean.toLowerCase())) {
        existing.mapel = existing.mapel ? `${existing.mapel}, ${mapelClean}` : mapelClean;
      }
      continue;
    }

    const code = formatLegacyFollowUpContactCode(seq);
    const children = Array.from(
      new Set([childClean, ...extraChildren].filter(Boolean)),
    );
    byPhone.set(digits, {
      id: `legacy_${digits}`,
      sequenceNumber: seq,
      contactCode: code,
      phoneDigits: digits,
      displayPhone: `+${digits}`,
      jid: `${digits}@s.whatsapp.net`,
      namaWali: waliClean || 'Bunda/Ayah',
      namaAnak: childClean || children[0] || 'Ananda',
      childrenNames: children.length > 0 ? children : ['Ananda'],
      sekolah: sekolahClean || '-',
      alamat: alamatClean || kotaClean || '-',
      kota: kotaClean || '-',
      mapel: mapelClean || 'OSN',
      kategori: kategoriClean || '-',
      email: (row.email || '').trim(),
      eventTimestamp: (row.eventTimestamp || '').trim(),
      status: 'pending',
      contactSavedName: code,
      contactSyncedToWa: false,
      labels: ['LEAD LAMA BUTUH FU'],
      followUpCount: 0,
      lastFollowUpAt: null,
      lastCaptionSent: null,
      lastImageId: null,
      lastImageName: null,
      lastError: null,
      registeredParticipantId: null,
      complaintReason: null,
      updatedAt: nowIso,
    });
    seq += 1;
  }

  return Array.from(byPhone.values());
}

export interface ComplaintDetectionResult {
  isComplaint: boolean;
  category: 'pembayaran' | 'piala_sertifikat' | 'season_sebelumnya' | null;
  matchedKeywords: string[];
  summaryReason: string;
}

export function detectPreviousSeasonComplaint(text: string): ComplaintDetectionResult {
  const lower = (text || '').trim().toLowerCase();
  if (!lower || lower.startsWith('/')) {
    return { isComplaint: false, category: null, matchedKeywords: [], summaryReason: '' };
  }

  const matched: string[] = [];

  // 1) Komplain piala / medali / sertifikat / pengiriman
  const trophyIssuePatterns = [
    'piala belum',
    'piala blm',
    'piala tidak',
    'piala gak',
    'piala ga ',
    'piala nggak',
    'mana piala',
    'pialanya mana',
    'piala rusak',
    'piala patah',
    'medali belum',
    'medali blm',
    'medali tidak',
    'mana medali',
    'sertifikat belum',
    'sertifikat blm',
    'sertifikat tidak',
    'piagam belum',
    'belum dikirim',
    'blm dikirim',
    'belum sampai',
    'blm sampai',
    'belum nyampe',
    'belum diterima',
    'belum terima',
    'belum dapat piala',
    'belum dapet piala',
    'resi piala',
    'kirim piala',
    'pengiriman piala',
    'hadiah belum',
    'hadiah tidak',
  ];
  const trophyHits = trophyIssuePatterns.filter((p) => lower.includes(p));

  // 2) Komplain pembayaran / transfer / refund
  const paymentIssuePatterns = [
    'komplain pembayaran',
    'masalah pembayaran',
    'kendala pembayaran',
    'pembayaran bermasalah',
    'pembayaran belum',
    'sudah bayar tapi',
    'udah bayar tapi',
    'sudah transfer tapi',
    'udah transfer tapi',
    'sudah tf tapi',
    'udah tf tapi',
    'uang kembali',
    'minta refund',
    'refund',
    'balikin uang',
    'kembalikan uang',
    'bayar dobel',
    'transfer dobel',
    'terpotong',
    'belum diverifikasi',
    'belum dikonfirmasi padahal',
    'uang sudah masuk tapi',
    'tidak amanah',
    'penipu',
    'tipu',
    'scam',
  ];
  const paymentHits = paymentIssuePatterns.filter((p) => lower.includes(p));

  // 3) Komplain umum / season / event sebelumnya
  const explicitComplaintWords = [
    'komplain',
    'complain',
    'keluhan',
    'kecewa',
    'mengecewakan',
    'kapok',
    'parah',
    'tidak profesional',
    'ga profesional',
    'gak profesional',
    'nggak jelas',
    'ga jelas',
    'gak jelas',
    'bohong',
    'ditipu',
    'tidak bertanggung jawab',
    'bermasalah',
    'masalah kemarin',
    'kendala kemarin',
  ];
  const previousSeasonRefs = [
    'season sebelumnya',
    'season lalu',
    'event sebelumnya',
    'event lalu',
    'event 2',
    'event kemarin',
    'olimpiade kemarin',
    'olimpiade sebelumnya',
    'lomba kemarin',
    'lomba sebelumnya',
    'bulan lalu',
    'tahun lalu',
    'batch lalu',
    'periode lalu',
    'kemarin ikut',
    'pernah ikut tapi',
    'waktu itu ikut',
  ];

  const complaintHits = explicitComplaintWords.filter((p) => lower.includes(p));
  const seasonHits = previousSeasonRefs.filter((p) => lower.includes(p));

  const topicObjects = [
    'piala',
    'medali',
    'sertifikat',
    'piagam',
    'bayar',
    'pembayaran',
    'transfer',
    'biaya',
    'uang',
    'hadiah',
    'osn',
    'olimpiade',
    'panitia',
    'pengiriman',
  ];
  const hasTopicObject = topicObjects.some((w) => lower.includes(w));

  if (paymentHits.length > 0) {
    matched.push(...paymentHits);
    return {
      isComplaint: true,
      category: 'pembayaran',
      matchedKeywords: Array.from(new Set(matched)),
      summaryReason: `Komplain pembayaran (${paymentHits[0]})`,
    };
  }

  if (trophyHits.length > 0) {
    matched.push(...trophyHits);
    return {
      isComplaint: true,
      category: 'piala_sertifikat',
      matchedKeywords: Array.from(new Set(matched)),
      summaryReason: `Komplain piala/sertifikat (${trophyHits[0]})`,
    };
  }

  if (
    (complaintHits.length > 0 && (hasTopicObject || seasonHits.length > 0)) ||
    (seasonHits.length > 0 &&
      (lower.includes('masalah') ||
        lower.includes('kendala') ||
        lower.includes('belum') ||
        lower.includes('tidak') ||
        lower.includes('rusak') ||
        lower.includes('hilang')))
  ) {
    matched.push(...complaintHits, ...seasonHits);
    const category =
      lower.includes('bayar') || lower.includes('transfer') || lower.includes('uang')
        ? 'pembayaran'
        : lower.includes('piala') || lower.includes('medali') || lower.includes('sertifikat')
          ? 'piala_sertifikat'
          : 'season_sebelumnya';
    return {
      isComplaint: true,
      category,
      matchedKeywords: Array.from(new Set(matched)),
      summaryReason: `Komplain season sebelumnya (${matched[0] || 'keluhan peserta'})`,
    };
  }

  return { isComplaint: false, category: null, matchedKeywords: [], summaryReason: '' };
}

export function buildComplaintApologyRestructuringReply(opts?: {
  category?: ComplaintDetectionResult['category'];
  personaName?: string;
}): string {
  const persona = (opts?.personaName || 'Naura').trim() || 'Naura';
  const focusLabel =
    opts?.category === 'pembayaran'
      ? 'kendala pembayaran'
      : opts?.category === 'piala_sertifikat'
        ? 'kendala piala, medali, maupun pengiriman sertifikat'
        : 'kendala pada Olimpiade season sebelumnya';

  const raw = `Mohon maaf yang sebesar-besarnya Ayah/Bunda atas ketidaknyamanan yang dialami terkait ${focusLabel} sebelumnya 🙏😔 Perkenalkan saya *${persona}* dari tim layanan *ATMA OSN 2026*.

Kami sangat memahami kekecewaan Ayah/Bunda dan tidak menganggap sepele laporan ini. Perlu kami sampaikan dengan tulus bahwa selama ini internal OSN mengalami proses *restrukturisasi serta reorganisasi sistem internal* agar pelayanan, pendataan, dan penanganan peserta menjadi jauh lebih tertib dan bertanggung jawab.

Laporan Ayah/Bunda saat ini sudah langsung kami tandai prioritas untuk *segera ditindaklanjuti secara khusus oleh panitia dan admin penanggung jawab saat ini* 🙏📋

Agar tim panitia saat ini dapat segera mengecek arsip dan menuntaskan kendalanya, boleh dibantu kirimkan data singkat berikut ya Ayah/Bunda:
• Nama Lengkap Ananda
• Asal Sekolah & Bidang Mapel sebelumnya
• Rincian singkat kendala (atau foto bukti transfer / bukti pendaftaran bila ada)

Terima kasih banyak atas kesabaran dan pengertian Ayah/Bunda, insyaAllah segera dibantu tuntas oleh tim panitia saat ini ya 🙏✨`;

  return ensureViaPersonaFormatting(raw, { personaName: persona });
}

export function pickRotatingFollowUpImage(
  images: LegacyFollowUpImageAsset[],
  cursor: number,
): { image: LegacyFollowUpImageAsset | null; nextCursor: number } {
  const active = (images ?? []).filter((img) => img && img.enabled && Boolean(img.dataUrl));
  if (active.length === 0) {
    return { image: null, nextCursor: Math.max(0, Math.floor(cursor || 0)) };
  }
  const safeCursor = Math.max(0, Math.floor(Number.isFinite(cursor) ? cursor : 0));
  const selected = active[safeCursor % active.length];
  return {
    image: selected,
    nextCursor: (safeCursor + 1) % Math.max(active.length, 1000000),
  };
}

export function buildUniqueLegacyFollowUpCaption(
  contact: Pick<
    LegacyFollowUpContact,
    'sequenceNumber' | 'namaAnak' | 'childrenNames' | 'sekolah' | 'mapel' | 'kategori' | 'kota'
  >,
  variationIndex: number,
  opts?: { seasonLabel?: string; portalUrl?: string },
): string {
  const idx = Math.max(0, Math.floor(variationIndex + (contact.sequenceNumber || 0)));
  const seasonLabel = opts?.seasonLabel?.trim() || 'Season Bulan Ini';
  const portalUrl = opts?.portalUrl?.trim() || 'https://ujiancbt.ai.studio/';

  const childDisplay =
    contact.namaAnak && contact.namaAnak.toLowerCase() !== 'ananda'
      ? `Ananda *${contact.namaAnak.trim()}*`
      : 'Ananda tercinta';
  const mapelRef =
    contact.mapel && contact.mapel.toLowerCase() !== 'osn'
      ? `bidang *${contact.mapel.trim()}*`
      : 'bidang olimpiade pilihan';

  const openings = [
    'Assalamu\'alaikum / Halo Ayah/Bunda hebat 🙏😊 Apa kabar hari ini? Semoga Ayah/Bunda beserta keluarga selalu sehat dan dilancarkan segala aktivitasnya.',
    'Selamat menyapa Ayah/Bunda tercinta 🌟🤗 Semoga hari ini penuh energi positif dan kebahagiaan untuk Ayah/Bunda sekeluarga ya.',
    'Halo Ayah/Bunda yang luar biasa ✨🙏 Semoga kabar Ayah/Bunda dan keluarga hari ini selalu dalam keadaan sehat wal\'afiat ya.',
    'Salam hangat untuk Ayah/Bunda sekeluarga 🌺😊 Terima kasih sudah menjadi bagian dari keluarga besar pejuang prestasi bersama kami.',
    'Halo Ayah/Bunda 🙏📘 Semoga hari ini menyenangkan dan semangat belajar Ananda terus bertumbuh dengan baik ya.',
    'Assalamu\'alaikum, salam silaturahmi hangat Ayah/Bunda 🌤️😊 Semoga segala urusan Ayah/Bunda hari ini dimudahkan.',
    'Selamat pagi/siang/sore Ayah/Bunda hebat 💐🙏 Senang sekali bisa kembali menyapa Ayah/Bunda melalui WhatsApp hari ini.',
  ];

  const intros = [
    `Perkenalkan saya *Naura* dari tim pendamping *ATMA OSN 2026* bersama LKP Prestasi Nusantara. Mengingat sebelumnya ${childDisplay} sudah pernah berpartisipasi bersama kami, Naura izin menyampaikan kabar gembira nih.`,
    `Saya *Naura*, admin pendamping peserta *ATMA OSN 2026* (LKP Prestasi Nusantara). Karena ${childDisplay} sebelumnya tercatat pernah berjuang di ajang OSN kami pada ${mapelRef}, Naura ingin mengabarkan kesempatan baru yang sayang banget dilewatkan.`,
    `Kenalkan saya *Naura* dari panitia *ATMA OSN 2026*. Melihat antusiasme ${childDisplay} pada gelaran sebelumnya, Naura izin mengundang kembali Ayah/Bunda dan Ananda untuk melangkah lebih jauh lagi.`,
    `Ini dengan *Naura* dari layanan peserta *ATMA OSN 2026* ya Ayah/Bunda. Kami sangat mengapresiasi partisipasi ${childDisplay} di periode sebelumnya, dan hari ini Naura membawa undangan spesial untuk Ayah/Bunda.`,
    `Perkenalkan, saya *Naura* selaku pendamping resmi *ATMA OSN 2026*. Dari catatan alumni peserta sebelumnya atas nama ${childDisplay}, Naura ingin berbagi informasi terbaru yang pasti bermanfaat untuk mengasah potensi Ananda.`,
    `Saya *Naura* dari tim *ATMA OSN 2026* (LKP Prestasi Nusantara) izin menyapa kembali Ayah/Bunda yang sebelumnya telah mendampingi ${childDisplay} mengikuti ajang kompetisi kami.`,
    `Halo kembali dari saya *Naura*, tim pendamping resmi *ATMA OSN 2026*. Senang melihat semangat ${childDisplay} sebelumnya, makanya Naura langsung kabari Ayah/Bunda tentang gelombang terbaru kami.`,
  ];

  const seasonPitches = [
    `Saat ini pendaftaran *Olimpiade Siswa Nasional (ATMA OSN 2026) — ${seasonLabel}* sudah resmi dibuka! Ajang ini *sudah terkurasi resmi Puspresnas* dan dapat diikuti langsung dari rumah lewat HP atau laptop dengan tampilan CBT yang ramah anak 🏆📘`,
    `Kabar baiknya, *Olimpiade ${seasonLabel} ATMA OSN 2026* yang *sudah terkurasi resmi Puspresnas* kini telah membuka pendaftaran kembali! Ananda bisa melanjutkan pengalaman berkompetisi di ${mapelRef} maupun mencoba bidang mapel baru 🌟🎓`,
    `Yuk daftarkan kembali ${childDisplay} di *ATMA OSN 2026 ${seasonLabel}* yang *terkurasi resmi Puspresnas*! Format ujiannya fleksibel via browser tanpa perlu instal aplikasi, lengkap dengan latihan *Simulasi Ujian 24/7* sebelum hari H 🚀✨`,
    `Pada *${seasonLabel}* ini, *ATMA OSN 2026* (resmi terkurasi Puspresnas) hadir dengan pembaruan sistem CBT yang jauh lebih nyaman dan tertata — tersedia 4 bidang pilihan: Matematika, IPA/Sains, Bahasa Indonesia, dan Bahasa Inggris untuk jenjang PAUD/TK, SD/MI, hingga SMP/MTs 📚🏅`,
    `Kesempatan emas di *${seasonLabel}*: pendaftaran *ATMA OSN 2026* yang *sudah terkurasi resmi Puspresnas* sedang berlangsung! Sangat cocok untuk melatih mental juara, kepercayaan diri, serta menambah portofolio sertifikat prestasi ${childDisplay} 💪🌟`,
    `Di *Olimpiade ${seasonLabel}* kali ini, *ATMA OSN 2026* (terkurasi resmi Puspresnas) kembali mengajak ${childDisplay} unjuk kemampuan dari rumah. Ada fitur audio *Dengarkan Soal*, jadwal yang fleksibel, serta pendampingan penuh dari tim kami 🎯📘`,
  ];

  const benefitAngles = [
    `✨ Keunggulan ikut season bulan ini:\n• Latihan *Simulasi CBT 24/7* agar Ananda terbiasa sebelum penyisihan\n• Bisa mendaftar lebih dari 1 bidang mapel sekaligus\n• Kesempatan meraih *E-Sertifikat Resmi ber-QR Code* terkurasi Puspresnas`,
    `📌 Yang didapatkan Ananda saat bergabung:\n• Akses langsung portal ujian modern tanpa ribet unduh aplikasi\n• 20 soal interaktif standar Olimpiade Nasional untuk melatih nalar\n• Sertifikat & peluang medali/piala resmi yang menunjang prestasi sekolah`,
    `🌟 Kenapa banyak orang tua mendaftarkan ulang Ananda di season ini?\n• Melatih keberanian dan fokus mengerjakan soal secara rutin\n• Sistem CBT baru lebih stabil, ramah anak, dan bisa diakses dari HP\n• Sudah terkurasi resmi Puspresnas sehingga sangat bernilai untuk portofolio Ananda`,
    `🎓 Manfaat nyata untuk ${childDisplay}:\n• Mengukur perkembangan kemampuan akademik dibandingkan periode sebelumnya\n• Bebas latihan lewat menu *Simulasi 24/7* kapan pun Ananda siap\n• Pendampingan ramah langsung lewat WhatsApp jika ada kendala teknis`,
    `🏅 Fasilitas peserta ${seasonLabel}:\n• Cukup daftar sekali (kurang dari 2 menit), 1 nomor WA bisa untuk beberapa anak\n• Tersedia Kategori A (PAUD/TK), B (SD/MI), dan C (SMP/MTs)\n• Sertifikat resmi terverifikasi QR Code & ajang terkurasi Puspresnas`,
  ];

  const ctas = [
    `Jika Ayah/Bunda berkenan mendaftarkan ${childDisplay} pada ${seasonLabel}, bisa langsung melalui portal resmi:\n👉 *${portalUrl}*\n\nAtau bila ingin lebih praktis dibantu *daftar manual lewat WA*, cukup balas pesan ini dengan format:\n*Nama Anak, Asal Sekolah, Kelas, Mapel Pilihan, Nama Wali, Alamat/Domisili* ya Ayah/Bunda 😊`,
    `Untuk mendaftar di ${seasonLabel}, Ayah/Bunda bisa klik portal resmi *${portalUrl}* (pilih tab *Daftar Baru*), atau kalau sedang sibuk cukup kirimkan data singkat *Nama Anak, Sekolah, Kelas, Mapel, Nama Wali, Domisili* di chat ini biar langsung Naura bantu daftarkan ya 🙏✨`,
    `Tertarik ikut *${seasonLabel}*? Ayah/Bunda dapat langsung registrasi mandiri di *${portalUrl}* — atau balas saja chat ini kalau mau *Naura bantu daftarkan secara manual via WA* (tinggal kirim Nama Anak, Sekolah, Kelas, Mapel, Nama Wali & Alamat) 🌟💬`,
    `Yuk amankan kursi ${childDisplay} untuk *${seasonLabel}* melalui *${portalUrl}*! Kalau Ayah/Bunda kurang sempat mengisi link, cukup balas pesan ini dan ketik *"Mau daftar manual"*, nanti langsung Naura pandu langkah demi langkah ya 🤗📘`,
    `Pendaftaran *${seasonLabel}* bisa diakses 24 jam lewat *${portalUrl}*. Bila Ayah/Bunda butuh info detail biaya, jadwal, atau ingin dibantu *pendaftaran manual lewat WhatsApp*, langsung balas chat ini ya Ayah/Bunda 🙏❤️`,
  ];

  const p1 = openings[idx % openings.length];
  const p2 = intros[(idx * 3 + 1) % intros.length];
  const p3 = seasonPitches[(idx * 5 + 2) % seasonPitches.length];
  const p4 = benefitAngles[(idx * 2 + 3) % benefitAngles.length];
  const p5 = ctas[(idx * 4 + 1) % ctas.length];

  const raw = `${p1}\n\n${p2}\n\n${p3}\n\n${p4}\n\n${p5}`;
  return ensureViaPersonaFormatting(raw, {
    personaName: 'Naura',
    seed: idx,
  });
}

export function getWibDateKey(nowMs: number): string {
  const wib = new Date(nowMs + 7 * 3600_000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getWibMinutesOfDay(nowMs: number): number {
  const wib = new Date(nowMs + 7 * 3600_000);
  return wib.getUTCHours() * 60 + wib.getUTCMinutes();
}

export function parseHhMmToMinutes(hhmm: string): number {
  const m = (hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 8 * 60;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

export function evaluateAntiBanLegacyFollowUpSlot(
  config: LegacyFollowUpConfig,
  nowMs: number,
): {
  canSendNow: boolean;
  reason: string;
  waitMs: number;
  nextEligibleIso: string | null;
} {
  if (!config.enabled) {
    return {
      canSendNow: false,
      reason: 'Mode Standby Aman (Follow-Up Lead Lama sedang dijeda).',
      waitMs: 0,
      nextEligibleIso: null,
    };
  }

  if (config.consecutiveErrors >= 3) {
    return {
      canSendNow: false,
      reason: 'Dijeda otomatis karena 3 kegagalan berturut-turut demi keamanan akun WA.',
      waitMs: 0,
      nextEligibleIso: null,
    };
  }

  // Check WIB date for daily cap
  const todayWib = getWibDateKey(nowMs);
  const sentToday = config.sentTodayDateWib === todayWib ? config.sentTodayCount : 0;
  const safeDailyLimit = Math.max(1, Math.min(80, Math.floor(config.dailyLimit || 35)));
  if (sentToday >= safeDailyLimit) {
    return {
      canSendNow: false,
      reason: `Kuota aman harian tercapai (${sentToday}/${safeDailyLimit}). Dilanjutkan otomatis besok pagi agar akun aman dari spam.`,
      waitMs: 3600_000,
      nextEligibleIso: null,
    };
  }

  // Check WIB active hours
  if (config.respectActiveHours) {
    const startMin = parseHhMmToMinutes(config.activeHoursStart || '08:00');
    const endMin = parseHhMmToMinutes(config.activeHoursEnd || '20:30');
    const nowMin = getWibMinutesOfDay(nowMs);
    if (nowMin < startMin || nowMin > endMin) {
      return {
        canSendNow: false,
        reason: `Di luar jam aman pengiriman (${config.activeHoursStart}–${config.activeHoursEnd} WIB). Menunggu jam aktif berikutnya.`,
        waitMs: 15 * 60_000,
        nextEligibleIso: null,
      };
    }
  }

  // Check batch rest cooldown
  if (config.restUntilIso) {
    const restMs = Date.parse(config.restUntilIso);
    if (Number.isFinite(restMs) && nowMs < restMs) {
      const waitMs = restMs - nowMs;
      return {
        canSendNow: false,
        reason: `Jeda istirahat batch anti-spam (${Math.ceil(waitMs / 60_000)} menit lagi).`,
        waitMs,
        nextEligibleIso: config.restUntilIso,
      };
    }
  }

  // Check random delay jitter nextRunAt
  if (config.nextRunAt) {
    const nextMs = Date.parse(config.nextRunAt);
    if (Number.isFinite(nextMs) && nowMs < nextMs) {
      const waitMs = nextMs - nowMs;
      return {
        canSendNow: false,
        reason: `Menunggu jeda acak anti-spam (${Math.ceil(waitMs / 1000)} detik lagi).`,
        waitMs,
        nextEligibleIso: config.nextRunAt,
      };
    }
  }

  return {
    canSendNow: true,
    reason: 'Slot aman siap mengirim 1 pesan follow-up berikutnya.',
    waitMs: 0,
    nextEligibleIso: new Date(nowMs).toISOString(),
  };
}

function sanitizePdfWinAnsiText(input: string, maxChars: number): string {
  const normalized = String(input || '-')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[—–]/g, '-')
    .replace(/[·•]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = normalized || '-';
  const clipped = safe.length > maxChars ? `${safe.slice(0, Math.max(1, maxChars - 3))}...` : safe;
  return clipped.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Generates a standards-compliant multi-page A4 landscape PDF 1.4 document using
 * built-in Standard 14 Helvetica fonts — zero external filesystem/font dependencies,
 * safe in serverless Cloud Run bundles without node_modules.
 */
export function buildManualRegistrationsPdfBytes(params: {
  records: {
    registeredAt: string;
    namaAnak: string;
    namaWali: string;
    displayPhone: string;
    sekolah: string;
    jenjangKelas: string;
    mapel: string;
    alamat: string;
    status: string;
  }[];
  totalCount: number;
  baruCount: number;
  diprosesCount: number;
  terdaftarCount: number;
  printedAtLabel: string;
}): Uint8Array {
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const marginX = 32;
  const tableWidth = pageWidth - marginX * 2;
  const rowHeight = 23;
  const headerBarHeight = 22;
  const rowsPerPage = 19;

  const cols = [
    { label: 'No', width: 26, maxChars: 4 },
    { label: 'Tanggal', width: 58, maxChars: 10 },
    { label: 'Nama Anak', width: 114, maxChars: 22 },
    { label: 'Nama Wali', width: 92, maxChars: 18 },
    { label: 'No. WA', width: 92, maxChars: 16 },
    { label: 'Asal Sekolah', width: 106, maxChars: 21 },
    { label: 'Kelas', width: 60, maxChars: 11 },
    { label: 'Mapel', width: 84, maxChars: 16 },
    { label: 'Alamat / Domisili', width: 92, maxChars: 18 },
    { label: 'Status', width: 53.89, maxChars: 10 },
  ];

  const totalPages = Math.max(1, Math.ceil(params.records.length / rowsPerPage));
  const pageStreams: string[] = [];

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const startRow = pageIdx * rowsPerPage;
    const slice = params.records.slice(startRow, startRow + rowsPerPage);
    const cmds: string[] = [];

    const titleY = pageHeight - 36;
    cmds.push('BT');
    cmds.push('0.059 0.090 0.165 rg');
    cmds.push('/F2 14 Tf');
    cmds.push(`${marginX} ${titleY.toFixed(2)} Td`);
    cmds.push(
      `(${sanitizePdfWinAnsiText('ATMA OSN 2026 - Data Pendaftaran Manual WhatsApp', 90)}) Tj`,
    );
    cmds.push('ET');

    const subY = pageHeight - 52;
    const summaryText = `LKP Prestasi Nusantara (Terkurasi Puspresnas) | Total: ${params.totalCount} | Baru: ${params.baruCount} | Diproses: ${params.diprosesCount} | CBT OK: ${params.terdaftarCount} | Dicetak: ${params.printedAtLabel} WIB | Hal ${pageIdx + 1}/${totalPages}`;
    cmds.push('BT');
    cmds.push('0.278 0.333 0.412 rg');
    cmds.push('/F1 8.5 Tf');
    cmds.push(`${marginX} ${subY.toFixed(2)} Td`);
    cmds.push(`(${sanitizePdfWinAnsiText(summaryText, 150)}) Tj`);
    cmds.push('ET');

    const headerTopY = pageHeight - 66;
    const headerBottomY = headerTopY - headerBarHeight;
    cmds.push('0.000 0.502 0.412 rg');
    cmds.push(
      `${marginX.toFixed(2)} ${headerBottomY.toFixed(2)} ${tableWidth.toFixed(2)} ${headerBarHeight.toFixed(2)} re f`,
    );

    let colX = marginX + 4;
    for (const col of cols) {
      cmds.push('BT');
      cmds.push('1 1 1 rg');
      cmds.push('/F2 8 Tf');
      cmds.push(`${colX.toFixed(2)} ${(headerBottomY + 7.5).toFixed(2)} Td`);
      cmds.push(`(${sanitizePdfWinAnsiText(col.label, col.maxChars)}) Tj`);
      cmds.push('ET');
      colX += col.width;
    }

    let rowTopY = headerBottomY;
    if (slice.length === 0) {
      cmds.push('BT');
      cmds.push('0.392 0.455 0.545 rg');
      cmds.push('/F1 9.5 Tf');
      cmds.push(`${marginX.toFixed(2)} ${(rowTopY - 22).toFixed(2)} Td`);
      cmds.push(
        `(${sanitizePdfWinAnsiText('Belum ada data pendaftaran manual melalui WhatsApp.', 100)}) Tj`,
      );
      cmds.push('ET');
    } else {
      slice.forEach((rec, localIdx) => {
        const globalIdx = startRow + localIdx;
        const rowBottomY = rowTopY - rowHeight;

        if (localIdx % 2 === 1) {
          cmds.push('0.973 0.980 0.988 rg');
          cmds.push(
            `${marginX.toFixed(2)} ${rowBottomY.toFixed(2)} ${tableWidth.toFixed(2)} ${rowHeight.toFixed(2)} re f`,
          );
        }

        cmds.push('0.886 0.910 0.941 RG');
        cmds.push('0.5 w');
        cmds.push(
          `${marginX.toFixed(2)} ${rowBottomY.toFixed(2)} m ${(marginX + tableWidth).toFixed(2)} ${rowBottomY.toFixed(2)} l S`,
        );

        const statusLabel =
          rec.status === 'terdaftar_cbt'
            ? 'CBT OK'
            : rec.status === 'diproses'
              ? 'Diproses'
              : 'Baru';
        let dateStr = '-';
        try {
          dateStr = new Date(rec.registeredAt).toLocaleDateString('id-ID', {
            day: '2-digit',
            month: '2-digit',
            year: '2-digit',
            timeZone: 'Asia/Jakarta',
          });
        } catch {
          dateStr = '-';
        }

        const values = [
          String(globalIdx + 1),
          dateStr,
          rec.namaAnak,
          rec.namaWali,
          rec.displayPhone,
          rec.sekolah,
          rec.jenjangKelas,
          rec.mapel,
          rec.alamat,
          statusLabel,
        ];

        let cellX = marginX + 4;
        values.forEach((val, ci) => {
          const col = cols[ci]!;
          cmds.push('BT');
          cmds.push('0.118 0.161 0.231 rg');
          cmds.push('/F1 8 Tf');
          cmds.push(`${cellX.toFixed(2)} ${(rowBottomY + 8).toFixed(2)} Td`);
          cmds.push(`(${sanitizePdfWinAnsiText(val, col.maxChars)}) Tj`);
          cmds.push('ET');
          cellX += col.width;
        });

        rowTopY = rowBottomY;
      });
    }

    pageStreams.push(cmds.join('\n'));
  }

  const objects: string[] = [];
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageStreams.length; i++) {
    pageObjIds.push(5 + i * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`,
  );
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
  );

  pageStreams.forEach((stream, i) => {
    const pageObjId = 5 + i * 2;
    const contentObjId = 6 + i * 2;
    const streamByteLen = new TextEncoder().encode(stream).length;
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
  });

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    cursor += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  for (const obj of objects) {
    offsets.push(cursor);
    pushStr(obj);
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  const out = new Uint8Array(cursor);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/* ============================================================================
 * 1. ANTI-SPAM, ANTI-DUPLIKAT & SIMILARITY GUARD
 * ============================================================================ */

export function normalizeTextForSimilarity(input: string): string {
  if (!input) return '';
  let text = input.toLowerCase();
  // Strip standard Naura closing sentence so core answer similarity is measured fairly
  text = text.replace(
    /apabila\s+ayah\/?bunda[^\n]*hubungi\s+\*?naura\*?\s+kembali[^\n]*/gi,
    ' ',
  );
  // Strip markdown formatting, URLs punctuation noise, emojis/non-alphanumeric
  text = text
    .replace(/[*_~`]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

export function computeTextSimilarity(a: string, b: string): number {
  const na = normalizeTextForSimilarity(a);
  const nb = normalizeTextForSimilarity(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const tokensA = new Set(na.split(' ').filter((w) => w.length >= 2));
  const tokensB = new Set(nb.split(' ').filter((w) => w.length >= 2));
  let tokenIntersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) tokenIntersection += 1;
  }
  const tokenUnion = tokensA.size + tokensB.size - tokenIntersection;
  const jaccard = tokenUnion > 0 ? tokenIntersection / tokenUnion : 0;

  // Character 4-gram Dice coefficient catches near-identical paragraphs with tiny word swaps
  const buildNgrams = (s: string, n = 4): Map<string, number> => {
    const m = new Map<string, number>();
    if (s.length < n) {
      m.set(s, 1);
      return m;
    }
    for (let i = 0; i <= s.length - n; i += 1) {
      const g = s.slice(i, i + n);
      m.set(g, (m.get(g) ?? 0) + 1);
    }
    return m;
  };
  const gramsA = buildNgrams(na, 4);
  const gramsB = buildNgrams(nb, 4);
  let shared = 0;
  let totalA = 0;
  let totalB = 0;
  for (const v of gramsA.values()) totalA += v;
  for (const v of gramsB.values()) totalB += v;
  for (const [g, cA] of gramsA.entries()) {
    const cB = gramsB.get(g) ?? 0;
    if (cB > 0) shared += Math.min(cA, cB);
  }
  const dice = totalA + totalB > 0 ? (2 * shared) / (totalA + totalB) : 0;

  return Number(Math.max(jaccard, dice).toFixed(4));
}

export function isLowSignalAckMessage(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  if (trimmed.includes('?')) return false;
  const cleaned = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    // Pure emoji acknowledgment like 👍 🙏 ☺️
    return /[\u{1F44D}\u{1F64F}\u{1F60A}\u{263A}\u{2764}\u{1F44C}\u{1F389}\u{2705}]/u.test(trimmed);
  }
  if (cleaned.length > 36) return false;
  const ackTokens = cleaned.split(' ').filter(Boolean);
  const allowedAckWords = new Set([
    'oke', 'ok', 'okay', 'okei', 'okee', 'baik', 'baikk', 'siap', 'siapp', 'sip', 'sipp',
    'iya', 'iyaa', 'ya', 'yaa', 'yap', 'yup', 'yoi', 'makasih', 'makasi', 'terima', 'kasih',
    'terimakasih', 'thanks', 'thank', 'you', 'thx', 'tq', 'noted', 'paham', 'mengerti', 'oh',
    'ohh', 'gitu', 'sama', 'alhamdulillah', 'aamiin', 'amin', 'mantap', 'keren', 'kak', 'kakak',
    'min', 'admin', 'naura', 'via', 'bunda', 'bu', 'ibu', 'mbak', 'mba', 'mas', 'pak', 'banyak',
    'banget', 'yaa', 'deh', 'nya',
  ]);
  if (
    ackTokens.length >= 1 &&
    ackTokens.length <= 5 &&
    ackTokens.every((tok) => allowedAckWords.has(tok.replace(/(.)\1{2,}/g, '$1')))
  ) {
    return true;
  }
  return /^(oke+|ok+|okay+|baik+|siap+|sip+|iya+|ya+|makasih+|terima\s*kasih+|terimakasih+|thanks+|thx+|tq+|noted|paham+|mengerti+|oh+\s*(iya|oke|gitu|baik)|sama\s*sama|alhamdulillah|aamiin|amin|mantap|keren)$/i.test(
    cleaned,
  );
}

export interface OutboundDuplicateGuardResult {
  allowed: boolean;
  reason:
    | 'ok'
    | 'exact_duplicate'
    | 'high_similarity_duplicate'
    | 'burst_cooldown_active'
    | 'low_signal_ack_suppressed';
  maxSimilarity: number;
  matchedPreviousSnippet?: string;
}

export function evaluateOutboundDuplicateGuard(params: {
  candidateText: string;
  recentBotReplies: { text: string; timestampMs?: number }[];
  inboundText?: string;
  lastBotSentAtMs?: number;
  nowMs?: number;
  similarityThreshold?: number;
  duplicateWindowMs?: number;
  minBurstGapMs?: number;
}): OutboundDuplicateGuardResult {
  const nowMs = params.nowMs ?? Date.now();
  const similarityThreshold = params.similarityThreshold ?? 0.74;
  const duplicateWindowMs = params.duplicateWindowMs ?? 60 * 60 * 1000; // 60 minutes
  const minBurstGapMs = params.minBurstGapMs ?? 12_000; // 12 seconds minimum gap
  const candidateNorm = normalizeTextForSimilarity(params.candidateText);

  if (!candidateNorm) {
    return { allowed: false, reason: 'exact_duplicate', maxSimilarity: 1 };
  }

  // Suppress redundant wall-of-text replies to tiny "oke/makasih/siap" messages right after a bot reply
  if (
    params.inboundText &&
    isLowSignalAckMessage(params.inboundText) &&
    params.lastBotSentAtMs &&
    nowMs - params.lastBotSentAtMs <= 10 * 60 * 1000
  ) {
    return {
      allowed: false,
      reason: 'low_signal_ack_suppressed',
      maxSimilarity: 0,
    };
  }

  let maxSimilarity = 0;
  let matchedPreviousSnippet: string | undefined;

  const recentInWindow = params.recentBotReplies
    .filter((r) => !r.timestampMs || nowMs - r.timestampMs <= duplicateWindowMs)
    .slice(-8);

  for (const prev of recentInWindow) {
    const prevNorm = normalizeTextForSimilarity(prev.text);
    if (!prevNorm) continue;
    if (prevNorm === candidateNorm) {
      return {
        allowed: false,
        reason: 'exact_duplicate',
        maxSimilarity: 1,
        matchedPreviousSnippet: prev.text.slice(0, 100),
      };
    }
    const sim = computeTextSimilarity(params.candidateText, prev.text);
    if (sim > maxSimilarity) {
      maxSimilarity = sim;
      matchedPreviousSnippet = prev.text.slice(0, 100);
    }
  }

  if (maxSimilarity >= similarityThreshold) {
    return {
      allowed: false,
      reason: 'high_similarity_duplicate',
      maxSimilarity,
      matchedPreviousSnippet,
    };
  }

  // Anti-burst rapid-fire guard: avoid firing another similar reply within minBurstGapMs
  if (
    params.lastBotSentAtMs &&
    nowMs - params.lastBotSentAtMs < minBurstGapMs &&
    maxSimilarity >= 0.45
  ) {
    return {
      allowed: false,
      reason: 'burst_cooldown_active',
      maxSimilarity,
      matchedPreviousSnippet,
    };
  }

  return {
    allowed: true,
    reason: 'ok',
    maxSimilarity,
  };
}

/* ============================================================================
 * 2. FAST THINKING vs DEEP THINKING ROUTER
 * ============================================================================ */

export function classifyThinkingMode(params: {
  text: string;
  hasImage?: boolean;
  hasMatchedParticipant?: boolean;
  conversationTurns?: number;
  isComplaintOrFrustrated?: boolean;
}): ThinkingRouteDecision {
  const raw = (params.text || '').trim();
  const lower = raw.toLowerCase();
  const signals: string[] = [];

  if (params.hasImage) {
    signals.push('lampiran_gambar_screenshot');
  }
  if (params.isComplaintOrFrustrated) {
    signals.push('komplain_atau_frustrasi');
  }

  // Deep-thinking technical troubleshooting signals
  if (
    /\b(error|blank|blur|buram|anti\s*-?\s*cheat|pelanggaran|terputus|putus|kuota|reset|mismatch|tidak\s*bisa|ga\s*bisa|gak\s*bisa|gagal|kendala|lemot|macet|keluar\s*sendiri|hang|bug|login\s*(?:gagal|salah|tidak)|tidak\s*terbaca|belum\s*muncul|hilang)\b/i.test(
      lower,
    )
  ) {
    signals.push('troubleshooting_teknis');
  }

  // Deep-thinking participant data verification, scores, certificates, final ticket, double account
  if (
    /\b(cek\s*(?:status|data|id|nilai|hasil)|nilai|skor|peringkat|ranking|juara|lolos|lulus|sertifikat|e-?sertifikat|piagam|tiket\s*final|aktif_lunas|terkunci|pembayaran|bukti\s*transfer|lupa\s*(?:id|token|nama)|ganti\s*(?:mapel|nama|sekolah|kategori)|salah\s*(?:ketik|nama|mapel|kelas)|double|ganda|duplikat)\b/i.test(
      lower,
    )
  ) {
    signals.push('verifikasi_data_peserta');
  }

  // Deep-thinking rules, Puspresnas, PPDB, eligibility, school collective, multi-child
  if (
    /\b(puspresnas|kurasi|terkurasi|ppdb|jalur\s*prestasi|legalitas|npsn|perwakilan\s*sekolah|kolektif|beberapa\s*anak|dua\s*anak|usia|umur|kategori\s*[abc]|syarat|ketentuan|juknis|silabus|tie\s*-?\s*breaker|passing\s*grade|pg\s*kompleks)\b/i.test(
      lower,
    )
  ) {
    signals.push('aturan_dan_kebijakan_osn');
  }

  // Deep-thinking academic / reasoning / explanation questions
  if (
    /\b(soal|pembahasan|rumus|hitung|berapakah|tentukan|mengapa|kenapa|bagaimana\s+(?:cara|kalau|jika)|perbedaan|bandingkan|jelaskan\s+(?:detail|lengkap))\b/i.test(
      lower,
    )
  ) {
    signals.push('penalaran_atau_pertanyaan_kompleks');
  }

  // Multi-part or long message
  const questionMarks = (raw.match(/\?/g) ?? []).length;
  if (raw.length >= 95 || questionMarks >= 2) {
    signals.push('pesan_panjang_atau_multi_pertanyaan');
  }

  // Multiple distinct topics combined in one message
  let topicHits = 0;
  if (/\b(daftar|pendaftaran|registrasi)\b/i.test(lower)) topicHits += 1;
  if (/\b(jadwal|tanggal|kapan|bulan|hari)\b/i.test(lower)) topicHits += 1;
  if (/\b(biaya|gratis|bayar|rekening|99\.?000)\b/i.test(lower)) topicHits += 1;
  if (/\b(mapel|matematika|ipa|sains|inggris|indonesia)\b/i.test(lower)) topicHits += 1;
  if (/\b(simulasi|penyisihan|final)\b/i.test(lower)) topicHits += 1;
  if (topicHits >= 2) {
    signals.push('multi_topik_gabungan');
  }

  // Fast-path check when no deep signals triggered
  const isSimpleFastGreetingOrLookup =
    signals.length === 0 &&
    (raw.length <= 70 ||
      /^(halo+|hai+|hi+|assalamu'?alaikum|selamat\s*(pagi|siang|sore|malam)|permisi|kak|min|admin|menu|[0-9]|link\s*(daftar|grup|saluran|web|portal)|rekening|biaya\s*(berapa|daftar)?|gratis\??)$/i.test(
        lower,
      ));

  if (signals.length > 0 || !isSimpleFastGreetingOrLookup) {
    const mode: AiThinkingMode = signals.length > 0 ? 'deep' : 'fast';
    return {
      mode,
      thinkingLevel: mode === 'deep' ? 'HIGH' : 'LOW',
      timeoutMs: mode === 'deep' ? (params.hasImage ? 24_000 : 20_000) : 9_000,
      reason:
        mode === 'deep'
          ? `Berpikir Dalam (HIGH): ${signals.join(', ')}`
          : 'Berpikir Cepat (LOW): pertanyaan langsung / ringkas',
      signals,
    };
  }

  return {
    mode: 'fast',
    thinkingLevel: 'LOW',
    timeoutMs: 9_000,
    reason: 'Berpikir Cepat (LOW): sapaan / informasi cepat standar',
    signals: ['respon_cepat_ringkas'],
  };
}

/* ============================================================================
 * 3. AUTOMATIC YELLOW & RED CHAT ATTENTION FLAGGING
 * ============================================================================ */

export function extractAndStripAiStatusTag(rawText: string): {
  cleanText: string;
  tag: { color: ChatFlagColor; reason: string } | null;
} {
  if (!rawText) return { cleanText: '', tag: null };
  let detected: { color: ChatFlagColor; reason: string } | null = null;
  const tagRegex = /\[\[\s*STATUS_CHAT\s*:\s*(RED|YELLOW|NORMAL)(?:\s*\|\s*([^\]]+))?\s*\]\]/gi;
  const cleanText = rawText
    .replace(tagRegex, (_match, rawLevel: string, rawReason?: string) => {
      const upper = rawLevel.toUpperCase();
      const color: ChatFlagColor =
        upper === 'RED' ? 'red' : upper === 'YELLOW' ? 'yellow' : 'none';
      const reason = (rawReason || '').trim();
      if (color === 'red' || (color === 'yellow' && detected?.color !== 'red')) {
        detected = {
          color,
          reason:
            reason ||
            (color === 'red'
              ? 'AI mendeteksi indikasi komplain / ketidakpuasan peserta'
              : 'AI kurang yakin memahami maksud pesan peserta'),
        };
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, tag: detected };
}

export function detectAngerOrFrustrationSignal(text: string): {
  detected: boolean;
  reason: string;
} {
  const raw = (text || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) return { detected: false, reason: '' };

  const mismatchedReplyPatterns = [
    /(?:jawaban|balasan|respon|jawabnya|balasnya).{0,25}(?:tidak\s*sesuai|ga\s*sesuai|gak\s*sesuai|ngawur|salah|aneh|sama\s*terus|ulang|copy\s*paste|kopas|template)/i,
    /(?:gak|ga|tidak|nggak|ndak)\s*nyambung/i,
    /(?:muter\s*-?\s*muter|muter2|berulang\s*-?\s*ulang|diulang\s*-?\s*ulang|itu\s*-?\s*itu\s*aja|sama\s*aja\s*jawabannya)/i,
    /(?:tolong\s*dibaca|baca\s*dong|baca\s*lagi|dibaca\s*baik|saya\s*tanya\s*apa\s*dijawab\s*apa|nanya\s*apa\s*dijawab\s*apa)/i,
    /(?:jangan\s*(?:pakai|pake)?\s*bot|bukan\s*bot|minta\s*admin\s*asli|admin\s*manusia|cs\s*asli|bot\s*(?:bodoh|tolol|error|eror|rusak|ngaco|ngawur))/i,
  ];
  for (const rx of mismatchedReplyPatterns) {
    if (rx.test(lower)) {
      return {
        detected: true,
        reason: 'Peserta merasa jawaban tidak sesuai / berulang / meminta admin manusia',
      };
    }
  }

  const angerPatterns = [
    /\b(sebel|sebal|kesel|kesal|marah|emosi|kecewa|frustasi|frustrasi|capek\s*deh|capek\s*banget|parah\s*banget|mengecewakan|tidak\s*profesional|ga\s*jelas|gak\s*jelas|tidak\s*jelas|ribet\s*banget|susah\s*banget|lama\s*banget|percuma|bohong|pembohong|penipu|nipu|penipuan|scam|komplain|complain|protes|payah|kacau|sampah|brengsek|anjing|bangsat|bodoh|tolol|goblok)\b/i,
    /\b(kok\s*gini\s*sih|gimana\s*sih|apaan\s*sih|maksudnya\s*apa\s*sih|serius\s*gak\s*sih)\b/i,
  ];
  for (const rx of angerPatterns) {
    if (rx.test(lower)) {
      return {
        detected: true,
        reason: 'Terindikasi emosi marah, sebal, kecewa, atau komplain dari peserta',
      };
    }
  }

  // Aggressive ALL-CAPS shouting with multiple exclamation/question marks
  const lettersOnly = raw.replace(/[^a-zA-Z]/g, '');
  if (
    lettersOnly.length >= 12 &&
    lettersOnly === lettersOnly.toUpperCase() &&
    /[!?]{2,}/.test(raw)
  ) {
    return {
      detected: true,
      reason: 'Nada pesan tinggi (huruf kapital penuh & tanda seru/tanya beruntun)',
    };
  }

  return { detected: false, reason: '' };
}

export function detectUnintelligibleOrUnclearMessage(params: {
  text: string;
  mediaType?: string | null;
  hasImage?: boolean;
}): { unclear: boolean; reason: string } {
  const raw = (params.text || '').trim();
  const lower = raw.toLowerCase();

  // Unsupported non-text media without caption (voice note, sticker, video, doc, contact)
  if (
    !raw &&
    params.mediaType &&
    params.mediaType !== 'image'
  ) {
    return {
      unclear: true,
      reason: `Pesan berupa ${params.mediaType} tanpa teks — perlu ditinjau admin`,
    };
  }
  if (!raw) return { unclear: false, reason: '' };

  // Known valid OSN intents, greetings, menu digits, or acks are NOT unclear
  if (isLowSignalAckMessage(raw)) return { unclear: false, reason: '' };
  if (/^[0-9]$/.test(lower) || /^\/[a-z]+/i.test(lower)) return { unclear: false, reason: '' };
  if (
    /\b(halo+|hai+|hi+|assalamu|selamat\s*(pagi|siang|sore|malam)|permisi|daftar|pendaftaran|jadwal|tanggal|kapan|simulasi|penyisihan|final|login|token|nilai|skor|juara|sertifikat|piagam|piala|medali|puspresnas|biaya|gratis|bayar|transfer|rekening|bca|mapel|matematika|ipa|sains|inggris|indonesia|kategori|kelas|sd|smp|tk|paud|sekolah|anak|ananda|wali|bunda|ayah|kuota|blur|error|gagal|lupa|grup|saluran|link|silabus|juknis|menu|admin|bantu|tolong|tanya|info|olimpiade|osn|atma|pamulang|jakarta|bandung|surabaya|bekasi|bogor|depok|tangerang|semarang|jogja|medan|makassar)\b/i.test(
      lower,
    )
  ) {
    return { unclear: false, reason: '' };
  }

  // Only punctuation / symbols / question marks
  const alphaNum = lower.replace(/[^\p{L}\p{N}]/gu, '');
  if (!alphaNum || /^[?!.,\-_=+*#@~]+$/.test(raw)) {
    return {
      unclear: true,
      reason: 'Pesan hanya berisi simbol/tanda baca tanpa konteks yang jelas',
    };
  }

  // Special out-of-OSN-knowledge administrative / custom requests that need human review
  if (
    /\b(mou|nota\s*kesepahaman|sponsor|sponsorship|proposal\s*kerjasama|kerjasama\s*bisnis|faktur\s*pajak|npwp|kwitansi\s*materai|tanda\s*tangan\s*basah|surat\s*tugas\s*dinas|reimburse|pengajuan\s*dana)\b/i.test(
      lower,
    )
  ) {
    return {
      unclear: true,
      reason: 'Permintaan khusus di luar cakupan standar CS AI OSN (perlu konfirmasi admin)',
    };
  }

  // Gibberish / keyboard smash detection (long consonant clusters or zero vowels in >=5 letter word)
  const words = lower
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length > 0 && words.length <= 4) {
    const gibberishWords = words.filter(
      (w) =>
        (w.length >= 5 && !/[aiueo]/.test(w)) ||
        /[bcdfghjklmnpqrstvwxyz]{5,}/.test(w) ||
        /(.)\1{4,}/.test(w),
    );
    if (gibberishWords.length >= Math.ceil(words.length / 2)) {
      return {
        unclear: true,
        reason: 'Teks pesan tampak acak / tidak dapat dipahami maksudnya oleh CS AI',
      };
    }
  }

  // Extremely short ambiguous 1-2 char cryptic message (not a digit or known greeting)
  if (alphaNum.length <= 2 && !/^(ya|ok|hi|bu|pa|om)$/i.test(alphaNum)) {
    return {
      unclear: true,
      reason: 'Pesan terlalu singkat / ambigu sehingga CS AI belum memahami maksudnya',
    };
  }

  return { unclear: false, reason: '' };
}

export function assessChatAttentionFlag(params: {
  inboundText: string;
  mediaType?: string | null;
  hasImage?: boolean;
  aiStatusTag?: { color: ChatFlagColor; reason: string } | null;
  aiFailed?: boolean;
  nowIso?: string;
}): ChatAttentionFlag | null {
  const nowIso = params.nowIso || new Date().toISOString();
  const triggerText = (params.inboundText || (params.mediaType ? `[${params.mediaType}]` : '')).slice(0, 140);

  // 1. RED FLAG PRIORITY: Complaints (payment/trophy/season) OR anger/frustration/mismatched-answer
  const complaint = params.inboundText.trim()
    ? detectPreviousSeasonComplaint(params.inboundText)
    : { isComplaint: false, summaryReason: '' };
  if (complaint.isComplaint) {
    return {
      color: 'red',
      reason: complaint.summaryReason || 'Komplain terkait pembayaran/piala/season sebelumnya',
      triggerText,
      detectedAt: nowIso,
      source: 'complaint',
    };
  }

  const anger = detectAngerOrFrustrationSignal(params.inboundText);
  if (anger.detected) {
    return {
      color: 'red',
      reason: anger.reason,
      triggerText,
      detectedAt: nowIso,
      source: 'rule',
    };
  }

  if (params.aiStatusTag?.color === 'red') {
    return {
      color: 'red',
      reason: params.aiStatusTag.reason,
      triggerText,
      detectedAt: nowIso,
      source: 'ai',
    };
  }

  // 2. YELLOW FLAG: Message unclear / CS AI does not know how to answer accurately
  if (params.aiStatusTag?.color === 'yellow') {
    return {
      color: 'yellow',
      reason: params.aiStatusTag.reason,
      triggerText,
      detectedAt: nowIso,
      source: 'ai',
    };
  }

  const unclear = detectUnintelligibleOrUnclearMessage({
    text: params.inboundText,
    mediaType: params.mediaType,
    hasImage: params.hasImage,
  });
  if (unclear.unclear) {
    return {
      color: 'yellow',
      reason: unclear.reason,
      triggerText,
      detectedAt: nowIso,
      source: 'rule',
    };
  }

  if (params.aiFailed) {
    return {
      color: 'yellow',
      reason: 'CS AI gagal memproses jawaban pasti — perlu pengecekan manual admin',
      triggerText,
      detectedAt: nowIso,
      source: 'ai',
    };
  }

  return null;
}

/* ============================================================================
 * 4. LIVE SYNCED SCHEDULE HELPER (https://ujiancbt.ai.studio/)
 * ============================================================================ */

export function isScheduleInquiryText(text: string): boolean {
  const lower = (text || '').trim().toLowerCase();
  if (!lower) return false;
  return (
    lower === '3' ||
    lower === '/jadwal' ||
    /\b(jadwal|tanggal|kapan\s*(?:lomba|ujian|mulai|pelaksanaan|simulasi|penyisihan|final|olimpiade|osn)|pelaksanaan|timeline|waktu\s*(?:pelaksanaan|lomba|ujian\s*resmi)|sampai\s*kapan|batas\s*(?:waktu|pendaftaran|penyisihan|final))\b/i.test(
      lower,
    )
  );
}

export function buildSyncedScheduleSummary(
  infoItems: SyncedGeneralInfoItem[],
  sourceUrl = 'https://ujiancbt.ai.studio/',
): {
  hasSyncedDates: boolean;
  simulasiText: string;
  penyisihanText: string;
  finalText: string;
  formattedBlock: string;
} {
  const findItem = (ids: string[], titleNeedle: string): SyncedGeneralInfoItem | undefined => {
    for (const id of ids) {
      const exact = infoItems.find((i) => i.id.toLowerCase() === id.toLowerCase());
      if (exact) return exact;
    }
    return infoItems.find(
      (i) =>
        i.kategori === 'jadwal' &&
        (i.judul.toLowerCase().includes(titleNeedle) || i.konten.toLowerCase().includes(titleNeedle)),
    );
  };

  const simItem = findItem(['cbt-jadwal-simulasi', 'info-jadwal-simulasi'], 'simulasi');
  const penyItem = findItem(['cbt-jadwal-penyisihan', 'info-jadwal-penyisihan'], 'penyisihan');
  const finItem = findItem(['cbt-jadwal-final', 'info-jadwal-final'], 'final');

  const formatDatesInsideText = (raw: string): string => {
    if (!raw) return '';
    const sanitized = sanitizeExamDurationText(raw);
    return sanitized.replace(
      /(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/g,
      (match) => formatIndonesianScheduleDateTime(match),
    );
  };

  const simulasiText = simItem
    ? formatDatesInsideText(simItem.konten)
    : 'Dibuka 24/7 setiap hari (bebas latihan kapan saja)';
  const penyisihanText = penyItem ? formatDatesInsideText(penyItem.konten) : '';
  const finalText = finItem ? formatDatesInsideText(finItem.konten) : '';
  const hasSyncedDates = Boolean(penyisihanText || finalText || simItem);

  const lines = [
    `📅 *JADWAL RESMI ATMA OSN 2026 (Tersinkron Live dari ${sourceUrl})*`,
    `• *Simulasi Ujian*: ${simulasiText}`,
    penyisihanText
      ? `• *Babak Penyisihan*: ${penyisihanText}`
      : `• *Babak Penyisihan*: Cek pembaruan jadwal live di ${sourceUrl}`,
    finalText
      ? `• *Babak Final*: ${finalText}`
      : `• *Babak Final*: Cek pembaruan jadwal live di ${sourceUrl}`,
  ];

  return {
    hasSyncedDates,
    simulasiText,
    penyisihanText,
    finalText,
    formattedBlock: lines.join('\n'),
  };
}

export function injectSyncedScheduleIntoReply(
  replyText: string,
  infoItems: SyncedGeneralInfoItem[],
  sourceUrl = 'https://ujiancbt.ai.studio/',
): string {
  const sched = buildSyncedScheduleSummary(infoItems, sourceUrl);
  if (!sched.hasSyncedDates) return replyText;
  if (
    replyText.includes('Tersinkron Live dari') ||
    (sched.penyisihanText && replyText.includes(sched.penyisihanText))
  ) {
    return replyText;
  }
  const markerIdx = replyText.indexOf('1. Tiga Tahapan');
  if (markerIdx !== -1) {
    return `${replyText.slice(0, markerIdx).trimEnd()}\n\n${sched.formattedBlock}\n\n${replyText.slice(markerIdx)}`;
  }
  return `${replyText.trimEnd()}\n\n${sched.formattedBlock}`;
}

/* ============================================================================
 * 5, 6, 7, 8. HUMAN 1-5s DELAY, DE-BOTIFIER, UNIQUE AUTOMATION HUMANIZER,
 *             ANTI-SPAM FOLLOW-UP GUARD & UNANSWERED CHAT CATCH-UP SELECTOR
 * ============================================================================ */

export function computeHumanReplyDelayMs(
  minMs = 1_000,
  maxMs = 5_000,
  rng: () => number = Math.random,
): number {
  const safeMin = Math.max(500, Math.floor(minMs));
  const safeMax = Math.max(safeMin, Math.floor(maxMs));
  const r = Math.min(0.999999, Math.max(0, rng()));
  return safeMin + Math.floor(r * (safeMax - safeMin + 1));
}

export function deBotifyWhatsAppReply(
  text: string,
  personaName = 'Naura',
): string {
  if (!text) return '';
  const persona = personaName.trim() || 'Naura';
  const out = sanitizeExamDurationFromReply(text)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Strip one or more consecutive robotic bracket tags or system headers at line start
    .replace(
      /^(?:\s*\[(?:contoh\s+soal|jadwal\s+kompetisi|auto[\s-]?reply|bot|sistem(?:\s+otomatis)?|template|info\s+otomatis)[^\]]*\])+\s*/gim,
      '',
    )
    .replace(
      /^\s*(?:pesan\s+otomatis|balasan\s+otomatis|sistem\s+otomatis|auto[\s-]?reply)\s*[:\-–—]\s*/gim,
      '',
    )
    .replace(/^\s*navigasi\s+lanjutan\s*:\s*/gim, '')
    .replace(/^\s*contoh\s+balasan\s*:\s*/gim, '')
    // Clean heavy ASCII divider bars that look automated
    .replace(/^\s*[=\-_~]{5,}\s*$/gm, '')
    // Soften overly stiff bot navigation wording
    .replace(
      /ketik\s+angka\s+\*?0\*?\s+untuk\s+kembali\s+ke\s+menu(?:\s+utama)?/gi,
      `kalau mau lihat pilihan topik lainnya, boleh balas angka 0 atau langsung tanya ${persona} saja ya`,
    )
    .replace(
      /balas\s+dengan\s+angka\s+1\s*-\s*9/gi,
      `boleh langsung pilih angka 1 sampai 9 atau ceritakan langsung ke ${persona}`,
    )
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

  return formatWhatsAppParagraphs(out);
}

function stableHashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function applyControlledSynonyms(text: string, variantSeed: number): string {
  const pairs: [RegExp, string[]][] = [
    [/\bSilakan\b/g, ['Silakan', 'Boleh langsung', 'Yuk silakan', 'Ayah/Bunda bisa']],
    [/\bApabila\b/g, ['Apabila', 'Kalau', 'Jika', 'Bila']],
    [/\bInformasi\b/g, ['Informasi', 'Info', 'Penjelasan', 'Detail']],
    [/\bTerima kasih\b/g, ['Terima kasih', 'Makasih banyak', 'Terima kasih banyak', 'Makasih ya']],
    [/\bBerikut adalah\b/gi, ['Berikut ini', 'Ini dia', 'Naura bantu sampaikan', 'Berikut rangkuman']],
    [/\bJangan ragu\b/gi, ['Jangan sungkan', 'Tidak perlu ragu', 'Santai saja ya', 'Kapan saja boleh']],
    [/\bSegera\b/g, ['Segera', 'Bisa langsung', 'Yuk langsung', 'Langsung saja']],
    [/\bKendala\b/g, ['Kendala', 'Kesulitan', 'Hambatan', 'Bingung']],
    [/\bPendaftaran\b/g, ['Pendaftaran', 'Registrasi', 'Daftar OSN', 'Pendaftaran lomba']],
    [/\bMudah\b/g, ['Mudah', 'Praktis', 'Simpel', 'Gampang']],
  ];

  let result = text;
  pairs.forEach(([regex, options], idx) => {
    const choice = options[(variantSeed + idx * 3) % options.length]!;
    result = result.replace(regex, choice);
  });
  return result;
}

export function humanizeAutomationReplyFallback(params: {
  baseReply: string;
  phoneOrJid: string;
  ruleId: string;
  recentSentTexts?: string[];
  personaName?: string;
  seed?: number;
}): string {
  const persona = params.personaName?.trim() || 'Naura';
  const cleaned = deBotifyWhatsAppReply(params.baseReply, persona);
  if (!cleaned) return '';

  const baseSeed =
    stableHashString(`${params.phoneOrJid}:${params.ruleId}`) + (params.seed ?? 0);

  const openers = [
    `Halo Ayah/Bunda ☺️ *${persona}* bantu jelaskan ya soal ini.`,
    `Assalamu'alaikum / Halo Ayah/Bunda 🙏 Dengan senang hati *${persona}* bantu jawab ya.`,
    `Hai Ayah/Bunda 😊 Terima kasih sudah menghubungi *${persona}*, izin jelaskan pelan-pelan ya.`,
    `Selamat menyapa Ayah/Bunda ✨ Ini detail yang *${persona}* rangkumkan khusus untuk Ayah/Bunda.`,
    `Halo Ayah/Bunda tercinta 🤗 *${persona}* langsung bantu infokan ya biar makin jelas.`,
    `Salam hangat Ayah/Bunda 🌟 Kebetulan banyak juga wali yang menanyakan hal ini, yuk *${persona}* jelaskan ya.`,
    `Halo Ayah/Bunda 🙏😊 Siap, *${persona}* bantu sampaikan infonya dengan rapi ya.`,
    `Hai Ayah/Bunda 🌷 Makasih sudah chat *${persona}*, berikut penjelasannya ya.`,
  ];

  const bridges = [
    'Supaya Ayah/Bunda lebih nyaman membacanya, ini poin pentingnya ya:',
    'Kurang lebih penjelasannya seperti ini ya Ayah/Bunda:',
    'Berikut info lengkap yang bisa Ayah/Bunda cek sekarang:',
    'Langsung *Naura* sampaikan intinya di bawah ini ya:',
    'Ini dia detail resminya agar Ayah/Bunda dan Ananda tidak bingung:',
    'Silakan disimak sebentar ya Ayah/Bunda, caranya praktis kok:',
    'Biar langkahnya makin jelas untuk Ananda, berikut panduannya:',
    'Ayah/Bunda bisa lihat rangkuman lengkapnya di sini ya:',
  ];

  const closings = [
    `Kalau masih ada bagian yang kurang jelas, langsung balas chat ini saja ya — apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Semoga infonya membantu persiapan Ananda ya! Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Santai saja ya Ayah/Bunda, kalau butuh dibantu langkah demi langkah, apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Mudah-mudahan makin jelas ya untuk Ananda tercinta 🌟 Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Kalau ada pertanyaan lanjutan soal Ananda, tinggal chat lagi aja ya — apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Siap terus mendampingi Ananda sampai tuntas ya! Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Boleh langsung dicoba dulu ya Ayah/Bunda, nanti kabari *${persona}* kalau ada kendala — apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
    `Semangat selalu untuk Ayah/Bunda dan Ananda ya 💪✨ Apabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi ${persona} kembali ya Ayah/Bunda ☺️`,
  ];

  // Strip repetitive default greeting/closing from base template so we can re-skin it cleanly
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  let coreParagraphs = [...paragraphs];
  if (
    coreParagraphs.length > 1 &&
    /^(?:halo|assalamu|hai|selamat\s+(?:pagi|siang|sore|malam|menyapa|datang))/i.test(
      coreParagraphs[0]!,
    ) &&
    coreParagraphs[0]!.length < 180
  ) {
    coreParagraphs = coreParagraphs.slice(1);
  }
  if (
    coreParagraphs.length > 1 &&
    /(?:hubungi\s+\*?(?:naura|via)\*?\s+kembali|perlu\s+disampaikan\s+atau\s+perlu\s+bantuan)/i.test(
      coreParagraphs[coreParagraphs.length - 1]!,
    )
  ) {
    coreParagraphs = coreParagraphs.slice(0, -1);
  }

  const recentList = (params.recentSentTexts ?? []).filter((t) => Boolean(t && t.trim()));

  const buildCandidate = (attempt: number): string => {
    const vSeed = baseSeed + attempt * 17;
    const opener = openers[vSeed % openers.length]!;
    const bridge = bridges[(vSeed + 3) % bridges.length]!.replace(/\*Naura\*/g, `*${persona}*`);
    const closing = closings[(vSeed + 5) % closings.length]!;

    const variedCore = coreParagraphs.map((para, idx) => {
      // Do not corrupt URLs or BCA account numbers when applying lexical variation
      if (/https?:\/\/|0391-593-731/i.test(para)) {
        return para;
      }
      return applyControlledSynonyms(para, vSeed + idx * 5);
    });

    const assembled =
      attempt % 2 === 0
        ? [opener, bridge, ...variedCore, closing]
        : [opener, ...variedCore, closing];

    return formatWhatsAppParagraphs(sanitizeExamDurationFromReply(assembled.join('\n\n')));
  };

  let bestCandidate = buildCandidate(0);
  let bestMaxSim = Infinity;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = buildCandidate(attempt);
    let maxSim = 0;
    for (const prev of recentList) {
      const sim = computeTextSimilarity(candidate, prev);
      if (sim > maxSim) maxSim = sim;
    }
    if (maxSim < bestMaxSim) {
      bestMaxSim = maxSim;
      bestCandidate = candidate;
    }
    if (maxSim < 0.72) {
      return candidate;
    }
  }

  return bestCandidate;
}

export function evaluateFollowUpAntiSpamGuard(params: {
  candidateText: string;
  jidOrPhone: string;
  recentSentTexts: string[];
  lastFollowUpAtMs?: number | null;
  nowMs: number;
  minCooldownMs?: number;
  isRegistered?: boolean;
  skipIfRegistered?: boolean;
  hasRepliedSinceLastOutbound?: boolean;
  attentionFlagColor?: ChatFlagColor | null;
  maxSimilarity?: number;
}): {
  allowed: boolean;
  reason: string;
  maxSimilarity: number;
} {
  if (params.attentionFlagColor === 'red') {
    return {
      allowed: false,
      reason: 'Ditahan: chat sedang bertanda MERAH (komplain/emosi) — perlu penanganan admin dulu',
      maxSimilarity: 0,
    };
  }

  if (params.skipIfRegistered && params.isRegistered) {
    return {
      allowed: false,
      reason: 'Ditahan: peserta sudah terdaftar di database CBT',
      maxSimilarity: 0,
    };
  }

  if (params.hasRepliedSinceLastOutbound) {
    return {
      allowed: false,
      reason: 'Ditahan: peserta sudah membalas chat terakhir, hindari follow-up bertumpuk',
      maxSimilarity: 0,
    };
  }

  const cooldownMs = params.minCooldownMs ?? 4 * 60 * 60_000;
  if (
    typeof params.lastFollowUpAtMs === 'number' &&
    params.lastFollowUpAtMs > 0 &&
    params.nowMs - params.lastFollowUpAtMs < cooldownMs
  ) {
    return {
      allowed: false,
      reason: 'Ditahan: masih dalam jeda aman anti-spam lintas follow-up untuk kontak ini',
      maxSimilarity: 0,
    };
  }

  const ceiling = params.maxSimilarity ?? 0.68;
  let maxSim = 0;
  for (const prev of params.recentSentTexts) {
    if (!prev || !prev.trim()) continue;
    const sim = computeTextSimilarity(params.candidateText, prev);
    if (sim > maxSim) maxSim = sim;
  }

  if (maxSim >= ceiling) {
    return {
      allowed: false,
      reason: `Ditahan: teks follow-up terlalu mirip (${Math.round(maxSim * 100)}%) dengan pengiriman ke nomor lain — perlu variasi ulang`,
      maxSimilarity: maxSim,
    };
  }

  return {
    allowed: true,
    reason: 'Lolos pemeriksaan anti-spam follow-up',
    maxSimilarity: maxSim,
  };
}

export interface UnansweredChatCandidate {
  jid: string;
  lastMessageId: string;
  lastMessageText: string;
  lastMessageTimestampMs: number;
  mediaType?: string;
}

export function selectUnansweredChatsToReply(params: {
  chats: {
    id: string;
    isGroup?: boolean;
    archived?: boolean;
  }[];
  messagesByJid: Record<
    string,
    {
      id: string;
      fromMe: boolean;
      text: string;
      timestamp: number;
      mediaType?: string;
    }[]
  >;
  nowMs: number;
  maxAgeMs?: number;
  minWaitAfterUserMsgMs?: number;
  maxBatch?: number;
  inFlightJids?: Set<string>;
  repliedMsgIds?: Set<string>;
}): UnansweredChatCandidate[] {
  const maxAgeMs = params.maxAgeMs ?? 48 * 60 * 60_000;
  const minWaitMs = params.minWaitAfterUserMsgMs ?? 8_000;
  const maxBatch = Math.max(1, params.maxBatch ?? 5);

  const candidates: UnansweredChatCandidate[] = [];

  for (const chat of params.chats) {
    const jid = (chat.id || '').trim();
    if (!jid) continue;
    if (
      chat.isGroup ||
      chat.archived ||
      jid.endsWith('@g.us') ||
      jid.endsWith('@broadcast') ||
      jid === 'status@broadcast'
    ) {
      continue;
    }
    if (params.inFlightJids?.has(jid)) continue;

    const msgs = params.messagesByJid[jid];
    if (!msgs || msgs.length === 0) continue;

    const sorted = [...msgs].sort((a, b) => a.timestamp - b.timestamp);
    const lastMsg = sorted[sorted.length - 1]!;
    if (lastMsg.fromMe) continue;
    if (params.repliedMsgIds?.has(lastMsg.id)) continue;

    const text = (lastMsg.text || '').trim();
    if (
      !text ||
      /^\[pesan terenkripsi/i.test(text) ||
      /^\[media\s*\/\s*pesan non-teks\]$/i.test(text)
    ) {
      continue;
    }

    const tsMs = lastMsg.timestamp < 1e12 ? lastMsg.timestamp * 1000 : lastMsg.timestamp;
    const ageMs = params.nowMs - tsMs;
    if (ageMs < minWaitMs || ageMs > maxAgeMs) continue;

    // Skip low-signal ack if bot already replied within 24h before this message
    if (isLowSignalAckMessage(text)) {
      const prevBotMsg = [...sorted].reverse().find((m) => m.fromMe);
      if (prevBotMsg) {
        const botTsMs =
          prevBotMsg.timestamp < 1e12 ? prevBotMsg.timestamp * 1000 : prevBotMsg.timestamp;
        if (tsMs - botTsMs <= 24 * 60 * 60_000) {
          continue;
        }
      }
    }

    candidates.push({
      jid,
      lastMessageId: lastMsg.id,
      lastMessageText: text,
      lastMessageTimestampMs: tsMs,
      mediaType: lastMsg.mediaType,
    });
  }

  // Reply to the most recent waiting parents first
  candidates.sort((a, b) => b.lastMessageTimestampMs - a.lastMessageTimestampMs);
  return candidates.slice(0, maxBatch);
}

// ============================================================================
// WA CS AI CHAT HISTORY LEARNING ENGINE & CBT OSN MASTER HANDOVER CONSOLIDATOR
// ============================================================================

function redactPiiForGlobalLearning(raw: string): string {
  return (raw || '')
    .replace(/\+?62[\d\s-]{8,15}|\b08[\d\s-]{7,13}\b/g, '[NO_WA]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/\bOSN-[A-Z0-9]{4,10}\b/gi, '[TOKEN]')
    .replace(/\bSTU-[A-Z0-9-]{4,12}\b/gi, '[ID_SISWA]')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyChatTopicBucket(text: string): { topic: string; guidance: string } {
  const lower = (text || '').toLowerCase();
  if (/cek\s*lolos|daftar\s*lolos|pengumuman|juara|predikat|nilai\s*65|nilai\s*60|passing\s*grade|kurasi/.test(lower)) {
    return {
      topic: 'Cek Lolos Penyisihan, Nilai & Penetapan Juara Final',
      guidance: 'Arahkan ke tombol kuning emas "Cek Data Peserta Lolos & Data Juara" tanpa login, batas >= 70, kuota 2x/mapel, dan info kurasi Panitia.',
    };
  }
  if (/199|exclusive|eksklusif|dokumen\s*puspresnas|surat\s*keterangan|laporan\s*analisis|screenshot|watermark|ppdb|spmb|simt/.test(lower)) {
    return {
      topic: 'Layanan Exclusive Dokumen Resmi Puspresnas (Rp 199rb/Mapel)',
      guidance: 'Jelaskan opsional khusus AKTIF_LUNAS Rp 199.000/siswa/mapel (2 PDF 7 hal.), preview Anti-Screenshot, PDF bersih dari Admin Pusat, tanpa overclaim PPDB.',
    };
  }
  if (/99\.?000|tiket\s*final|bayar|transfer|bca|nisn|closing|refund|rekening|bukti\s*transfer/.test(lower)) {
    return {
      topic: 'Tiket Final Rp 99rb/Mapel, Wajib NISN & Pembayaran BCA',
      guidance: 'Tegaskan Rp 99.000 per siswa per mapel ke BCA 555-512-4926 A/N ATMA, wajib input NISN (4–20 digit), konfirmasi forms.gle/WA Admin.',
    };
  }
  if (/sertifikat|piagam|bonus|playbook|bank\s*soal|google\s*drive|cetak|qr\s*code|terkunci/.test(lower)) {
    return {
      topic: 'E-Sertifikat 3 Babak, Bonus Closing & Verifikasi QR',
      guidance: 'Bedakan E-Sertifikat Simulasi/Penyisihan/Final (kunci kurasi Final), bantu kendala Drive bonus (login Gmail/Chrome), & tips cetak A4.',
    };
  }
  if (/login|masuk|token|kuota|blur|buram|anti.?cheat|error|blank|putus|hp\s*mati|simulasi|tidak\s*bisa|gagal/.test(lower)) {
    return {
      topic: 'Teknis Login CBT, Simulasi 24/7, Kuota 2x & Anti-Cheat',
      guidance: 'Login tanpa password/token/APK di Chrome/Safari (bukan in-app browser WA), kuota 2x/mapel, Auto-Save, 1x notif/telp tidak auto-diskualifikasi.',
    };
  }
  if (/perwakilan\s*sekolah|kolektif|rombongan|proposal|surat\s*undangan|kepala\s*sekolah|guru\s*pembimbing|diskon/.test(lower)) {
    return {
      topic: 'Kemitraan Perwakilan Sekolah (PIC) & Pendaftaran Kolektif',
      guidance: 'Jangan janji % diskon sepihak; jelaskan 4 benefit PIC, impor Excel >20 siswa & layanan Surat Undangan/Proposal via Admin Pusat.',
    };
  }
  if (/jadwal|kapan|tanggal|pelaksanaan|jam\s*berapa|batas\s*waktu|penyisihan|final/.test(lower)) {
    return {
      topic: 'Jadwal Pelaksanaan Olimpiade (Tersinkron Live)',
      guidance: 'Gunakan tanggal resmi tersinkron dari https://ujiancbt.ai.studio/ dan DILARANG menyebut durasi menit pengerjaan ujian.',
    };
  }
  if (/daftar|pendaftaran|daftar\s*manual|format\s*daftar|cara\s*daftar|ikut\s*lomba|nama\s*anak|asal\s*sekolah/.test(lower)) {
    return {
      topic: 'Pendaftaran Peserta (Online Portal & Manual via Chat WA)',
      guidance: 'Berikan link https://ujiancbt.ai.studio/ (tab Daftar Baru) sekaligus format pendaftaran manual via WA agar ramah orang tua.',
    };
  }
  if (/puspresnas|resmi|legalitas|penipuan|nipu|aman|uu\s*pdp|privasi|hapus\s*data/.test(lower)) {
    return {
      topic: 'Legalitas Kurasi Puspresnas & Privasi Data (UU PDP)',
      guidance: 'Tegaskan LKP Prestasi Nusantara (Izin Kemendikbudristek, SK Kemenkumham, NPSN K9997632), terkurasi Puspresnas, & UU PDP No. 27/2022.',
    };
  }
  if (/komplain|marah|kecewa|piala|medali|season\s*lalu|belum\s*dikirim|bohong|lama\s*banget/.test(lower)) {
    return {
      topic: 'Komplain, Masalah Piala / Pembayaran & Eskalasi Admin',
      guidance: 'Minta maaf tulus, sampaikan restrukturisasi internal & tindak lanjut segera oleh panitia, eskalasi Admin (+6281234567890).',
    };
  }
  return {
    topic: 'Sapaan, Menu Informasi & Pertanyaan Umum Orang Tua',
    guidance: 'Perkenalkan Naura, sapa Ayah/Bunda hangat, tanyakan identitas & data Ananda, arahkan Menu 1–9 atau jawab fokus topik.',
  };
}

export function buildChatHistoryLearningSnapshot(input: {
  analyticsRecords: MessageAnalyticsRecord[];
  botMessages: BotMessageItem[];
  participantStates: ParticipantConversationState[];
  workflowLogs?: WorkflowExecutionLog[];
  contactLabels?: ContactLabelRecord[];
  manualRegistrations?: ManualWaRegistrationRecord[];
  waMessagesByJid?: Record<string, RealWaMessageItem[]>;
  nowIso?: string;
}): ChatHistoryLearningSnapshot {
  const nowIso = input.nowIso || new Date().toISOString();
  const labelMap = new Map<string, string[]>();
  for (const rec of input.contactLabels ?? []) {
    const digits = normalizeWaPhoneDigits(rec.phoneDigits || rec.displayPhone || rec.key || '');
    if (digits) labelMap.set(digits, rec.labels ?? []);
  }
  const stateMap = new Map<string, ParticipantConversationState>();
  for (const st of input.participantStates ?? []) {
    const digits = normalizeWaPhoneDigits(st.jidOrPhone || '');
    if (digits) stateMap.set(digits, st);
  }
  const manualMap = new Map<string, ManualWaRegistrationRecord>();
  for (const mr of input.manualRegistrations ?? []) {
    const digits = normalizeWaPhoneDigits(mr.phoneDigits || mr.key || '');
    if (digits) manualMap.set(digits, mr);
  }

  interface RawInteraction {
    phoneDigits: string;
    senderName: string;
    role: 'user' | 'bot';
    text: string;
    sentiment: 'positif' | 'netral' | 'frustrasi';
    timestamp: string;
  }

  const interactions: RawInteraction[] = [];
  const seenKey = new Set<string>();
  const pushInteraction = (item: RawInteraction) => {
    const text = (item.text || '').trim();
    if (!text) return;
    const dedup = `${item.phoneDigits}|${item.role}|${text.slice(0, 90).toLowerCase()}|${item.timestamp.slice(0, 16)}`;
    if (seenKey.has(dedup)) return;
    seenKey.add(dedup);
    interactions.push({ ...item, text });
  };

  for (const an of input.analyticsRecords ?? []) {
    const digits = normalizeWaPhoneDigits(an.phoneNumber || an.jid || '');
    if (!digits) continue;
    const mappedSentiment: 'positif' | 'netral' | 'frustrasi' =
      an.sentiment === 'bingung_frustrasi'
        ? 'frustrasi'
        : an.sentiment === 'antusias'
          ? 'positif'
          : 'netral';
    pushInteraction({
      phoneDigits: digits,
      senderName: an.senderName || 'Ayah/Bunda',
      role: 'user',
      text: an.rawText || '',
      sentiment: mappedSentiment,
      timestamp: an.timestamp || nowIso,
    });
  }

  for (const bm of input.botMessages ?? []) {
    const digits = normalizeWaPhoneDigits(bm.phoneNumber || '');
    if (!digits) continue;
    pushInteraction({
      phoneDigits: digits,
      senderName: 'Ayah/Bunda',
      role: bm.sender === 'bot' ? 'bot' : 'user',
      text: bm.messageText || '',
      sentiment: detectAngerOrFrustrationSignal(bm.messageText || '').detected ? 'frustrasi' : 'netral',
      timestamp: bm.createdAt || nowIso,
    });
  }

  for (const [jid, msgs] of Object.entries(input.waMessagesByJid ?? {})) {
    const digits = normalizeWaPhoneDigits(jid);
    if (!digits) continue;
    for (const m of msgs ?? []) {
      const tsIso = m.timestamp
        ? new Date(m.timestamp < 1e12 ? m.timestamp * 1000 : m.timestamp).toISOString()
        : nowIso;
      pushInteraction({
        phoneDigits: digits,
        senderName: m.senderName || 'Ayah/Bunda',
        role: m.fromMe ? 'bot' : 'user',
        text: m.text || '',
        sentiment: !m.fromMe && detectAngerOrFrustrationSignal(m.text || '').detected ? 'frustrasi' : 'netral',
        timestamp: tsIso,
      });
    }
  }

  for (const wl of input.workflowLogs ?? []) {
    const digits = normalizeWaPhoneDigits(wl.senderName || '');
    if (digits.length < 8) continue;
    if (wl.triggerText) {
      pushInteraction({
        phoneDigits: digits,
        senderName: wl.senderName || 'Ayah/Bunda',
        role: 'user',
        text: wl.triggerText,
        sentiment: detectAngerOrFrustrationSignal(wl.triggerText).detected ? 'frustrasi' : 'netral',
        timestamp: wl.timestamp || nowIso,
      });
    }
  }

  const topicMap = new Map<
    string,
    { topic: string; count: number; complaintCount: number; samples: string[]; guidance: string }
  >();
  const recurringQuestionCounter = new Map<string, { display: string; count: number }>();
  const frictionPatterns = new Set<string>();
  const byContact = new Map<string, RawInteraction[]>();

  let totalUserMessages = 0;
  let totalBotReplies = 0;
  let totalComplaints = 0;

  for (const item of interactions) {
    const list = byContact.get(item.phoneDigits) ?? [];
    list.push(item);
    byContact.set(item.phoneDigits, list);

    if (item.role === 'bot') {
      totalBotReplies += 1;
      continue;
    }

    totalUserMessages += 1;
    const isFrustrated =
      item.sentiment === 'frustrasi' || detectAngerOrFrustrationSignal(item.text).detected;
    if (isFrustrated) totalComplaints += 1;

    const bucket = classifyChatTopicBucket(item.text);
    const existing = topicMap.get(bucket.topic) ?? {
      topic: bucket.topic,
      count: 0,
      complaintCount: 0,
      samples: [],
      guidance: bucket.guidance,
    };
    existing.count += 1;
    if (isFrustrated) existing.complaintCount += 1;
    const sanitizedSample = redactPiiForGlobalLearning(item.text).slice(0, 120);
    if (
      sanitizedSample.length >= 12 &&
      !/^\d+$/.test(sanitizedSample) &&
      existing.samples.length < 4 &&
      !existing.samples.some((s) => computeTextSimilarity(s, sanitizedSample) >= 0.72)
    ) {
      existing.samples.push(sanitizedSample);
    }
    topicMap.set(bucket.topic, existing);

    if (sanitizedSample.length >= 14 && !/^\d+$/.test(sanitizedSample)) {
      const normKey = sanitizedSample.toLowerCase().replace(/[^a-z0-9\s]/g, '').slice(0, 64);
      const prevQ = recurringQuestionCounter.get(normKey);
      if (prevQ) {
        prevQ.count += 1;
      } else {
        recurringQuestionCounter.set(normKey, { display: sanitizedSample, count: 1 });
      }
    }

    if (isFrustrated && sanitizedSample.length >= 10 && frictionPatterns.size < 12) {
      frictionPatterns.add(`[${bucket.topic}] "${sanitizedSample}"`);
    }
  }

  // Ensure contacts that exist in participantStates or manualRegistrations are also included in contact notes
  for (const digits of new Set([
    ...byContact.keys(),
    ...stateMap.keys(),
    ...manualMap.keys(),
  ])) {
    if (!byContact.has(digits)) {
      byContact.set(digits, []);
    }
  }

  const contactNotes: ChatHistoryContactNote[] = [];
  for (const [phoneDigits, list] of byContact.entries()) {
    list.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const userMsgs = list.filter((m) => m.role === 'user');
    const lastUser = userMsgs[userMsgs.length - 1];
    const lastAny = list[list.length - 1];
    const st = stateMap.get(phoneDigits);
    const mr = manualMap.get(phoneDigits);
    const labels = labelMap.get(phoneDigits) ?? [];

    const hasFrustration = userMsgs.some(
      (m) => m.sentiment === 'frustrasi' || detectAngerOrFrustrationSignal(m.text).detected,
    );
    const hasPositive = userMsgs.some((m) =>
      /terima\s*kasih|makasih|alhamdulillah|siap|mantap|bagus|sudah\s*daftar|berhasil/i.test(m.text),
    );
    const sentimentSummary: 'positif' | 'netral' | 'frustrasi' = hasFrustration
      ? 'frustrasi'
      : hasPositive
        ? 'positif'
        : 'netral';

    const topicSet = new Set<string>();
    const notes: string[] = [];
    for (const um of userMsgs.slice(-6)) {
      const b = classifyChatTopicBucket(um.text);
      topicSet.add(b.topic);
    }
    if (topicSet.size > 0) {
      notes.push(`Topik dibahas: ${Array.from(topicSet).slice(0, 3).join('; ')}`);
    }
    if (mr) {
      notes.push(
        `Daftar Manual WA (${mr.status}): Ananda ${mr.namaAnak} · ${mr.sekolah || '-'} · ${mr.jenjangKelas || '-'} · Mapel: ${mr.mapel || '-'}`,
      );
    }
    if (st?.idPeserta) {
      notes.push(`ID/Token tercatat: ${st.idPeserta} (Fase: ${st.phase})`);
    }
    if (hasFrustration) {
      notes.push('Terdeteksi sinyal kebingungan/komplain — prioritaskan empati & solusi konkret.');
    }
    for (const um of userMsgs.slice(-3)) {
      const snippet = sanitizeExamDurationText(um.text).replace(/\s+/g, ' ').trim().slice(0, 140);
      if (snippet) notes.push(`Pesan Wali: "${snippet}"`);
    }

    contactNotes.push({
      phoneDigits,
      displayPhone: `+${phoneDigits}`,
      senderName: lastUser?.senderName || st?.namaWali || mr?.namaWali || 'Ayah/Bunda',
      namaSiswa: st?.namaSiswa || mr?.namaAnak || '-',
      namaWali: st?.namaWali || mr?.namaWali || lastUser?.senderName || '-',
      idPeserta: st?.idPeserta || null,
      phase: st?.phase || (mr ? 'daftar_manual_wa' : 'prospek_iklan'),
      labels,
      messageCount: list.length,
      lastMessageAt: lastAny?.timestamp || st?.updatedAt || mr?.updatedAt || '',
      lastUserMessage: lastUser
        ? sanitizeExamDurationText(lastUser.text).slice(0, 180)
        : notes[0] || (labels.length > 0 ? `Label WA: ${labels.join(', ')}` : '-'),
      sentimentSummary,
      keyNotes: notes.slice(0, 6),
    });
  }

  contactNotes.sort((a, b) => {
    const aHasMsg = a.messageCount > 0 ? 1 : 0;
    const bHasMsg = b.messageCount > 0 ? 1 : 0;
    if (bHasMsg !== aHasMsg) return bHasMsg - aHasMsg;
    const aHasNotes = a.keyNotes.length > 0 ? 1 : 0;
    const bHasNotes = b.keyNotes.length > 0 ? 1 : 0;
    if (bHasNotes !== aHasNotes) return bHasNotes - aHasNotes;
    return b.lastMessageAt.localeCompare(a.lastMessageAt) || b.messageCount - a.messageCount;
  });

  const topTopics: ChatHistoryTopicInsight[] = Array.from(topicMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((t) => ({
      topic: t.topic,
      count: t.count,
      complaintCount: t.complaintCount,
      sampleQuestions: t.samples,
      guidanceNote: t.guidance,
    }));

  const recurringParentQuestions = Array.from(recurringQuestionCounter.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((q) => (q.count > 1 ? `(${q.count}x) ${q.display}` : q.display));

  const frictionAndComplaintPatterns = Array.from(frictionPatterns).slice(0, 10);

  const promptLines: string[] = [
    `WAWASAN HASIL PEMBELAJARAN RIWAYAT OBROLAN NYATA (${interactions.length} pesan dari ${contactNotes.length} kontak dianalisis, diperbarui ${nowIso.slice(0, 10)}):`,
  ];
  if (topTopics.length > 0) {
    promptLines.push('1. Topik Paling Sering Ditanyakan Orang Tua di Lapangan:');
    for (const t of topTopics.slice(0, 6)) {
      const sampleStr = t.sampleQuestions.length > 0 ? ` | Contoh: "${t.sampleQuestions[0]}"` : '';
      promptLines.push(`   - ${t.topic} (${t.count} pesan${t.complaintCount > 0 ? `, ${t.complaintCount} kendala/keluhan` : ''}): ${t.guidanceNote}${sampleStr}`);
    }
  }
  if (frictionAndComplaintPatterns.length > 0) {
    promptLines.push('2. Pola Kendala & Komplain Nyata dari Riwayat Chat (WAJIB Ditangani dengan Empati & Solusi Cepat):');
    for (const f of frictionAndComplaintPatterns.slice(0, 5)) {
      promptLines.push(`   - ${f}`);
    }
  }
  promptLines.push(
    '3. Prinsip Pembelajaran Obrolan: Gunakan pola pertanyaan nyata di atas untuk mengantisipasi kebingungan orang tua (misal langsung sertakan langkah konkret tanpa login saat ditanya cek lolos, format WA manual saat bingung daftar, atau penjelasan kurasi saat E-Sertifikat terkunci). JANGAN pernah membocorkan data pribadi kontak lain!',
  );

  return {
    totalMessagesAnalyzed: totalUserMessages + totalBotReplies,
    totalContactsAnalyzed: contactNotes.length,
    totalBotRepliesAnalyzed: totalBotReplies,
    totalComplaintOrFrictionCount: totalComplaints,
    topTopics,
    recurringParentQuestions,
    frictionAndComplaintPatterns,
    contactNotes,
    learnedKnowledgePromptBlock: sanitizeExamDurationText(promptLines.join('\n')),
    learnedAt: nowIso,
  };
}

export function buildContactConversationMemoryBlock(
  phoneOrJid: string,
  learning: ChatHistoryLearningSnapshot | null | undefined,
): string {
  if (!learning || !phoneOrJid) return '';
  const digits = normalizeWaPhoneDigits(phoneOrJid);
  if (!digits) return '';
  const note = learning.contactNotes.find((c) => c.phoneDigits === digits);
  if (!note) return '';
  const lines = [
    `MEMORI RIWAYAT OBROLAN KONTAK INI (KHUSUS NOMOR AKTIF — JANGAN BOCORKAN KE KONTAK LAIN):`,
    `- Nama Siswa tercatat: ${note.namaSiswa} | Nama Wali: ${note.namaWali} | ID/Token: ${note.idPeserta || 'Belum ada'} | Fase: ${note.phase}`,
    `- Label WA aktif: ${note.labels.length > 0 ? note.labels.join(', ') : 'Belum berlabel'} | Sentimen riwayat: ${note.sentimentSummary} (${note.messageCount} pesan)`,
  ];
  if (note.keyNotes.length > 0) {
    lines.push(`- Catatan Riwayat Obrolan:\n  * ${note.keyNotes.join('\n  * ')}`);
  }
  return sanitizeExamDurationText(lines.join('\n'));
}

function deriveGradeAndPredikat(nilai: number): { grade: string; predikat: string } {
  if (nilai >= 95) return { grade: 'A+ (Istimewa / Sangat Memuaskan)', predikat: 'Rekomendasi JUARA 1' };
  if (nilai >= 85) return { grade: 'A (Sangat Baik)', predikat: 'Rekomendasi JUARA 2' };
  if (nilai >= 70) return { grade: 'B+ (Baik / Kompeten)', predikat: 'Rekomendasi JUARA 3' };
  if (nilai >= 50) return { grade: 'B (Cukup / Partisipasi)', predikat: 'Rekomendasi FINALIS TERBAIK' };
  return { grade: 'C (Dasar / Pembinaan)', predikat: 'Rekomendasi FINALIS TERBAIK' };
}

function parseExamMetaFromStatusText(statusText: string): {
  babak: 'Simulasi' | 'Penyisihan' | 'Final';
  mapel: string | null;
  nilai: number | null;
  benar: number | null;
  salah: number | null;
  kuotaInfo: string;
} {
  const raw = statusText || '';
  const lower = raw.toLowerCase();
  const babak: 'Simulasi' | 'Penyisihan' | 'Final' = lower.includes('final')
    ? 'Final'
    : lower.includes('penyisihan')
      ? 'Penyisihan'
      : 'Simulasi';
  const nilaiMatch = raw.match(/nilai\s*(\d{1,3})/i);
  const bsMatch = raw.match(/(\d+)\s*B\s*\/\s*(\d+)\s*S/i);
  const kuotaMatch = raw.match(/[[(]([^\]()]*kuota[^\]()]*)[\])]/i);
  let mapel: string | null = null;
  if (/bahasa\s*indonesia/i.test(raw)) mapel = 'Bahasa Indonesia';
  else if (/bahasa\s*inggris/i.test(raw)) mapel = 'Bahasa Inggris';
  else if (/matematika/i.test(raw)) mapel = 'Matematika';
  else if (/\bipa\b|sains/i.test(raw)) mapel = 'IPA';
  return {
    babak,
    mapel,
    nilai: nilaiMatch ? Number(nilaiMatch[1]) : null,
    benar: bsMatch ? Number(bsMatch[1]) : null,
    salah: bsMatch ? Number(bsMatch[2]) : null,
    kuotaInfo: kuotaMatch ? kuotaMatch[1] : '-',
  };
}

export function buildCbtMasterHandoverBundle(input: {
  targetBaseUrl: string;
  targetAppId: string;
  syncedParticipants: SyncedParticipantRecord[];
  manualWaRegistrations: ManualWaRegistrationRecord[];
  savedOsnContacts: SavedOsnContactRecord[];
  dbScores: ScoreReportItem[];
  contactLabels: ContactLabelRecord[];
  chatLearning: ChatHistoryLearningSnapshot;
  lastHandoverResult?: CbtHandoverPushResult | null;
  nowIso?: string;
}): CbtMasterHandoverBundle {
  const nowIso = input.nowIso || new Date().toISOString();
  const labelMap = new Map<string, string[]>();
  for (const cl of input.contactLabels ?? []) {
    const d = normalizeWaPhoneDigits(cl.phoneDigits || cl.displayPhone || cl.key || '');
    if (d) labelMap.set(d, cl.labels ?? []);
  }

  const savedRegisteredContacts = (input.savedOsnContacts ?? []).filter(
    (c) =>
      c.contactType === 'registered' ||
      (Boolean(c.formattedContactName) &&
        c.formattedContactName.includes(' - BUNDA "') &&
        !c.formattedContactName.startsWith('Lead ') &&
        !c.formattedContactName.startsWith('FU OSN DATA')),
  );

  const savedByPhone = new Map<string, SavedOsnContactRecord>();
  for (const sc of savedRegisteredContacts) {
    const d = normalizeWaPhoneDigits(sc.phoneDigits || sc.displayPhone || sc.key);
    if (d) savedByPhone.set(d, sc);
  }

  const registeredParticipants: CbtExportRegisteredParticipant[] = [];
  const seenParticipantKeys = new Set<string>();

  // 1. All System CBT Registered Participants
  for (const p of input.syncedParticipants ?? []) {
    const phoneDigits = normalizeWaPhoneDigits(p.nomorWa || '');
    const savedMatch = phoneDigits ? savedByPhone.get(phoneDigits) : undefined;
    const formattedName =
      savedMatch?.formattedContactName ||
      formatOsnParticipantContactName({
        namaSiswa: p.namaSiswa,
        sekolah: p.sekolah,
        namaWali: p.namaWali,
        jenjangKelas: p.jenjangKelas,
        bidang: p.bidang,
      });
    const skor = typeof p.skorTerakhir === 'number' ? p.skorTerakhir : null;
    const statusKelulusan: CbtExportRegisteredParticipant['statusKelulusan'] =
      skor === null
        ? 'BELUM UJIAN'
        : skor >= 70
          ? 'LOLOS (MEMENUHI SYARAT)'
          : 'GAGAL LOLOS (NILAI < 70)';
    const dedupKey = `${p.idPeserta.toUpperCase()}|${(p.namaSiswa || '').trim().toUpperCase()}`;
    seenParticipantKeys.add(dedupKey);
    if (phoneDigits) seenParticipantKeys.add(`${phoneDigits}|${(p.namaSiswa || '').trim().toUpperCase()}`);

    registeredParticipants.push({
      idPeserta: p.idPeserta || '-',
      namaSiswa: p.namaSiswa || '-',
      namaWali: p.namaWali || '-',
      nomorWa: phoneDigits ? `+${phoneDigits}` : p.nomorWa || '-',
      email: p.email || '-',
      sekolah: p.sekolah || '-',
      kotaAlamat: p.catatan || '-',
      jenjangKelas: p.jenjangKelas || '-',
      mapel: p.bidang || '-',
      registrationSource: 'sistem_cbt',
      statusPendaftaran: p.statusPendaftaran || 'Terdaftar CBT OSN',
      statusTiketFinal: p.statusPembayaran || 'Terkunci (Penyisihan)',
      simulasiDone: Boolean(p.simulasiDone),
      penyisihanDone: Boolean(p.penyisihanDone),
      finalDone: Boolean(p.finalDone),
      skorTerakhir: skor,
      statusKelulusan,
      formattedContactName: formattedName,
      waLabels: phoneDigits ? (labelMap.get(phoneDigits) ?? []) : [],
      catatan: sanitizeExamDurationText(p.catatan || p.statusSimulasi || '-'),
      updatedAt: p.updatedAt || nowIso,
    });
  }

  // 2. All Manual WA Registrations
  for (const mr of input.manualWaRegistrations ?? []) {
    const phoneDigits = normalizeWaPhoneDigits(mr.phoneDigits || mr.displayPhone || mr.key);
    const dedupKey = `${phoneDigits}|${(mr.namaAnak || '').trim().toUpperCase()}`;
    if (seenParticipantKeys.has(dedupKey)) continue;
    seenParticipantKeys.add(dedupKey);

    const formattedName = formatOsnParticipantContactName({
      namaSiswa: mr.namaAnak,
      sekolah: mr.sekolah,
      namaWali: mr.namaWali,
      jenjangKelas: mr.jenjangKelas,
      bidang: mr.mapel,
    });

    registeredParticipants.push({
      idPeserta: mr.id || `MANUAL-${phoneDigits.slice(-6)}`,
      namaSiswa: mr.namaAnak || '-',
      namaWali: mr.namaWali || '-',
      nomorWa: phoneDigits ? `+${phoneDigits}` : mr.displayPhone || '-',
      email: '-',
      sekolah: mr.sekolah || '-',
      kotaAlamat: mr.alamat || '-',
      jenjangKelas: mr.jenjangKelas || '-',
      mapel: mr.mapel || '-',
      registrationSource: 'manual_wa',
      statusPendaftaran: `Daftar Manual WA (${mr.status})`,
      statusTiketFinal: 'Belum Aktif (Daftar Manual WA)',
      simulasiDone: false,
      penyisihanDone: false,
      finalDone: false,
      skorTerakhir: null,
      statusKelulusan: 'BELUM UJIAN',
      formattedContactName: formattedName,
      waLabels: phoneDigits ? Array.from(new Set([...(labelMap.get(phoneDigits) ?? []), 'DAFTAR MANUAL WA'])) : ['DAFTAR MANUAL WA'],
      catatan: mr.catatan || 'Pendaftaran manual melalui format chat WhatsApp',
      updatedAt: mr.updatedAt || mr.registeredAt || nowIso,
    });
  }

  // 3. Any Saved Formatted Registered Contacts not yet in system/manual lists
  for (const sc of savedRegisteredContacts) {
    const phoneDigits = normalizeWaPhoneDigits(sc.phoneDigits || sc.displayPhone || sc.key);
    const dedupKey = `${phoneDigits}|${(sc.namaSiswa || '').trim().toUpperCase()}`;
    const idKey = `${(sc.idPeserta || '').toUpperCase()}|${(sc.namaSiswa || '').trim().toUpperCase()}`;
    if (seenParticipantKeys.has(dedupKey) || (sc.idPeserta && seenParticipantKeys.has(idKey))) {
      continue;
    }
    seenParticipantKeys.add(dedupKey);
    registeredParticipants.push({
      idPeserta: sc.idPeserta || '-',
      namaSiswa: sc.namaSiswa || '-',
      namaWali: sc.namaWali || '-',
      nomorWa: phoneDigits ? `+${phoneDigits}` : sc.displayPhone || '-',
      email: '-',
      sekolah: sc.sekolah || '-',
      kotaAlamat: '-',
      jenjangKelas: sc.kategori || '-',
      mapel: sc.mapel || '-',
      registrationSource: 'kontak_tersimpan',
      statusPendaftaran: 'Kontak Tersimpan Terformat Resmi',
      statusTiketFinal: 'Menunggu Verifikasi',
      simulasiDone: false,
      penyisihanDone: false,
      finalDone: false,
      skorTerakhir: null,
      statusKelulusan: 'BELUM UJIAN',
      formattedContactName: sc.formattedContactName,
      waLabels: phoneDigits ? (labelMap.get(phoneDigits) ?? []) : [],
      catatan: sc.syncedToWa ? `Tersinkron ke Kontak WA (${sc.waSyncedAt || '-'})` : 'Tersimpan di Buku Kontak OSN',
      updatedAt: sc.updatedAt || nowIso,
    });
  }

  // 4. All Exam Results (Synced CBT Participants + DB Score Records)
  const examResults: CbtExportExamResultRecord[] = [];
  const examDedup = new Set<string>();

  for (const p of input.syncedParticipants ?? []) {
    const phoneDigits = normalizeWaPhoneDigits(p.nomorWa || '');
    const rawStatus = p.statusSimulasi || '';
    const segments = rawStatus
      .split('|')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const parsedSegments = segments
      .map((seg) => ({ seg, meta: parseExamMetaFromStatusText(seg) }))
      .filter((item) => item.meta.nilai !== null || item.meta.benar !== null);

    if (parsedSegments.length > 0) {
      for (const { seg, meta } of parsedSegments) {
        const nilai =
          meta.nilai !== null
            ? meta.nilai
            : meta.benar !== null
              ? Math.min(100, Math.round((meta.benar / Math.max(1, meta.benar + (meta.salah ?? 0))) * 100))
              : typeof p.skorTerakhir === 'number'
                ? p.skorTerakhir
                : 0;
        const benar = meta.benar !== null ? meta.benar : Math.round(nilai / 5);
        const salah = meta.salah !== null ? meta.salah : Math.max(0, 20 - benar);
        const mapel = meta.mapel || p.bidang || '-';
        const babak = meta.babak;
        const key = `${(p.namaSiswa || '').trim().toUpperCase()}|${mapel.toUpperCase()}|${babak}|${nilai}|${benar}`;
        if (examDedup.has(key)) continue;
        examDedup.add(key);

        const { grade, predikat } = deriveGradeAndPredikat(nilai);
        examResults.push({
          idPeserta: p.idPeserta || '-',
          namaSiswa: p.namaSiswa || '-',
          namaWali: p.namaWali || '-',
          nomorWa: phoneDigits ? `+${phoneDigits}` : p.nomorWa || '-',
          sekolah: p.sekolah || '-',
          kategori: p.jenjangKelas || '-',
          mapel,
          babak,
          nilaiAkhir: nilai,
          benar,
          salah,
          kuotaInfo: meta.kuotaInfo,
          statusKelulusan: nilai >= 70 ? 'LOLOS (MEMENUHI SYARAT)' : 'GAGAL LOLOS (NILAI < 70)',
          gradeAkademik: grade,
          rekomendasiPredikat: predikat,
          statusTiketFinal: p.statusPembayaran || 'Terkunci (Penyisihan)',
          source: 'cbt_sync',
          catatanDetail: sanitizeExamDurationText(seg || p.catatan || '-'),
          recordedAt: p.updatedAt || nowIso,
        });
      }
      continue;
    }

    const meta = parseExamMetaFromStatusText(rawStatus);
    const hasExam =
      Boolean(p.simulasiDone) ||
      Boolean(p.penyisihanDone) ||
      Boolean(p.finalDone) ||
      typeof p.skorTerakhir === 'number' ||
      meta.nilai !== null;
    if (!hasExam) continue;

    const nilai =
      typeof p.skorTerakhir === 'number'
        ? p.skorTerakhir
        : meta.nilai !== null
          ? meta.nilai
          : 0;
    const babak: 'Simulasi' | 'Penyisihan' | 'Final' = p.finalDone
      ? 'Final'
      : p.penyisihanDone
        ? 'Penyisihan'
        : p.simulasiDone
          ? 'Simulasi'
          : meta.babak;
    const mapel = meta.mapel || p.bidang || '-';
    const benar =
      meta.benar !== null && (meta.nilai === null || meta.nilai === nilai)
        ? meta.benar
        : Math.round(nilai / 5);
    const salah =
      meta.salah !== null && (meta.nilai === null || meta.nilai === nilai)
        ? meta.salah
        : Math.max(0, 20 - benar);
    const { grade, predikat } = deriveGradeAndPredikat(nilai);
    const key = `${(p.namaSiswa || '').trim().toUpperCase()}|${mapel.toUpperCase()}|${babak}|${nilai}|${benar}`;
    if (examDedup.has(key)) continue;
    examDedup.add(key);

    examResults.push({
      idPeserta: p.idPeserta || '-',
      namaSiswa: p.namaSiswa || '-',
      namaWali: p.namaWali || '-',
      nomorWa: phoneDigits ? `+${phoneDigits}` : p.nomorWa || '-',
      sekolah: p.sekolah || '-',
      kategori: p.jenjangKelas || '-',
      mapel,
      babak,
      nilaiAkhir: nilai,
      benar,
      salah,
      kuotaInfo: meta.kuotaInfo,
      statusKelulusan: nilai >= 70 ? 'LOLOS (MEMENUHI SYARAT)' : 'GAGAL LOLOS (NILAI < 70)',
      gradeAkademik: grade,
      rekomendasiPredikat: predikat,
      statusTiketFinal: p.statusPembayaran || 'Terkunci (Penyisihan)',
      source: 'cbt_sync',
      catatanDetail: sanitizeExamDurationText(p.statusSimulasi || p.catatan || '-'),
      recordedAt: p.updatedAt || nowIso,
    });
  }

  for (const s of input.dbScores ?? []) {
    const titleLower = (s.sessionTitle || '').toLowerCase();
    const babak: 'Simulasi' | 'Penyisihan' | 'Final' = titleLower.includes('final')
      ? 'Final'
      : titleLower.includes('simulasi')
        ? 'Simulasi'
        : 'Penyisihan';
    const totalCount = Math.max(1, Number(s.totalCount ?? 0) || 20);
    const correctCount = Math.max(0, Math.min(totalCount, Number(s.correctCount ?? 0)));
    const nilai =
      s.totalCount > 0
        ? Math.min(100, Math.round((correctCount / totalCount) * 100))
        : Math.min(100, Number(s.scoreEarned ?? 0));
    const mapel = s.bidang || '-';
    const key = `${(s.participantName || '').trim().toUpperCase()}|${mapel.toUpperCase()}|${babak}|${nilai}`;
    if (examDedup.has(key)) continue;
    examDedup.add(key);

    const benar = s.totalCount > 0 ? correctCount : Math.min(20, Math.round(nilai / 5));
    const salah = s.totalCount > 0 ? Math.max(0, totalCount - correctCount) : Math.max(0, 20 - benar);
    const { grade, predikat } = deriveGradeAndPredikat(nilai);
    examResults.push({
      idPeserta: `SCR-${s.id}`,
      namaSiswa: s.participantName || '-',
      namaWali: '-',
      nomorWa: '-',
      sekolah: s.school || '-',
      kategori: s.sessionTitle || 'OSN 2026',
      mapel,
      babak,
      nilaiAkhir: nilai,
      benar,
      salah,
      kuotaInfo: `Sumber: ${s.source}`,
      statusKelulusan: nilai >= 70 ? 'LOLOS (MEMENUHI SYARAT)' : 'GAGAL LOLOS (NILAI < 70)',
      gradeAkademik: grade,
      rekomendasiPredikat: predikat,
      statusTiketFinal: nilai >= 70 ? 'Memenuhi Syarat Final' : 'Perlu Pengulangan',
      source: 'db_score',
      catatanDetail: sanitizeExamDurationText(`${s.sessionTitle} (${s.bidang}) · Poin ${s.scoreEarned}`),
      recordedAt: s.createdAt || nowIso,
    });
  }

  examResults.sort((a, b) => b.nilaiAkhir - a.nilaiAkhir || a.namaSiswa.localeCompare(b.namaSiswa));
  registeredParticipants.sort((a, b) => a.namaSiswa.localeCompare(b.namaSiswa));

  const uniqueExamNames = new Set(examResults.map((e) => e.namaSiswa.trim().toUpperCase()));
  const { contactNotes, ...chatLearningMeta } = input.chatLearning;

  return {
    documentCode: `EXPORT-CBT-OSN-2026-${nowIso.slice(0, 10).replace(/-/g, '')}`,
    targetAppName: 'DASHBOARD LOGIN CBT OSN',
    targetBaseUrl: input.targetBaseUrl || 'https://ujiancbt.ai.studio',
    targetAppId: input.targetAppId || '8a591da2-9b17-45c6-8274-ea1d5f924f88',
    generatedAt: nowIso,
    summary: {
      totalRegisteredAll: registeredParticipants.length,
      totalRegisteredSystem: registeredParticipants.filter((r) => r.registrationSource === 'sistem_cbt').length,
      totalRegisteredManualWa: (input.manualWaRegistrations ?? []).length,
      totalSavedFormattedContacts: savedRegisteredContacts.length,
      totalSavedContactsSyncedToWa: savedRegisteredContacts.filter((c) => c.syncedToWa).length,
      totalExamResults: examResults.length,
      totalExamParticipantsUnique: uniqueExamNames.size,
      totalSimulasiDone: (input.syncedParticipants ?? []).filter((p) => p.simulasiDone).length,
      totalPenyisihanDone: (input.syncedParticipants ?? []).filter((p) => p.penyisihanDone).length,
      totalFinalDone: (input.syncedParticipants ?? []).filter((p) => p.finalDone).length,
      totalLolosPenyisihan: examResults.filter((e) => e.nilaiAkhir >= 70).length,
      totalGagalLolosPenyisihan: examResults.filter((e) => e.nilaiAkhir < 70).length,
      totalChatHistoryMessages: input.chatLearning.totalMessagesAnalyzed,
      totalChatHistoryContacts: input.chatLearning.totalContactsAnalyzed,
      totalLearnedTopics: input.chatLearning.topTopics.length,
    },
    registeredParticipants,
    manualWaRegistrations: input.manualWaRegistrations ?? [],
    savedFormattedContacts: savedRegisteredContacts,
    examResults,
    chatHistoryNotes: contactNotes,
    chatLearning: chatLearningMeta,
    lastHandoverResult: input.lastHandoverResult ?? null,
  };
}


