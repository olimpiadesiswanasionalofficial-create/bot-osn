import {
  OSN_AUTO_LABELS,
  OSN_BIDANG_LIST,
  type AutomationAutoReplyMode,
  type AutomationAutoReplyRule,
  type BotAiWorkflowConfig,
  type BotMessageItem,
  type BotWorkflowRule,
  type BroadcastAttachmentPayload,
  type FunnelPhase,
  type LeaderboardEntry,
  type OsnBidang,
  type OsnStage,
  type ParticipantConversationState,
  type ScheduledMessageStatus,
  type ScheduledRecurrence,
  ScoreReportItem,
  SimChatMetaSnapshot,
  SyncedGeneralInfoItem,
  SyncedParticipantRecord,
  WaConversationSummary,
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

  // Ekstrak Nama Wali
  const waliMatch =
    /(?:nama\s+(?:saya|wali|ibu|bapak|ayah|bunda)|saya\s+(?:ibu|bapak|ayah|bunda|wali))\s*[:-]?\s*([A-Za-z][A-Za-z\s'.]{1,40}?)(?:,|\.|;|\n|$|\s+(?:nama\s+anak|ananda|siswa|kelas|id))/i.exec(
      trimmed,
    );
  if (waliMatch?.[1]) {
    namaWali = waliMatch[1].trim();
  }

  // Ekstrak Nama Siswa / Ananda
  const siswaMatch =
    /(?:nama\s+(?:ananda|anak|siswa|peserta|lengkap\s+ananda)|ananda)\s*[:-]?\s*([A-Za-z][A-Za-z\s'.]{1,40}?)(?:,|\.|;|\n|$|\s+(?:kelas|jenjang|sd|smp|sma|id|nomor))/i.exec(
      trimmed,
    );
  if (siswaMatch?.[1]) {
    namaSiswa = siswaMatch[1].trim();
  }

  // Ekstrak Kelas / Jenjang
  const jenjangMatch =
    /(?:kelas\s*\d{1,2}(?:\s*(?:sd|mi|smp|mts|sma|ma|smk))?|(?:sd|mi|smp|mts|sma|ma)\s*kelas\s*\d{1,2}|jenjang\s*(?:sd|mi|smp|mts|sma|ma))/i.exec(
      trimmed,
    );
  if (jenjangMatch?.[0]) {
    jenjangKelas = jenjangMatch[0].trim();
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
    .replaceAll('{{nama_bot}}', opts.config?.botPersonaName || 'Asisten AI OSN')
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

  if (newlyDetectedId && state.idPeserta) {
    return {
      triggered: true,
      ruleName: 'Fase 3: Konfirmasi ID Peserta & Panduan Simulasi Lengkap',
      isIdConfirmation: true,
      replyTemplate:
        'Alhamdulillah, kabar baik untuk Bunda/Ayah! 🎉 Pendaftaran Ananda *[Variabel_Siswa]* sudah resmi tercatat di sistem CBT OSN kami dengan ID Referensi: *[Variabel_ID]* 🏆.\n\nSupaya Ananda makin terbiasa dan percaya diri, yuk ajak Ananda mencoba *Ujian Simulasi 24/7* terlebih dahulu ya Bunda/Ayah:\n1️⃣ Buka portal resmi {{link_pendaftaran}} pada tab *Login Siswa*\n2️⃣ Pilih *Simulasi Ujian (Buka 24/7)*, Mata Pelajaran, dan Kategori Kelas\n3️⃣ Ketik *Nama Lengkap Anak* & *Nomor Telepon / WhatsApp Terdaftar* (tidak perlu menghafal token acak), lalu klik *MASUK & MULAI UJIAN SEKARANG* 💪😊\n\nJika ada kendala sekecil apa pun saat login atau kendala teknis di perangkat, silakan langsung kabari kami di sini ya Bunda/Ayah, insyaAllah siap kami dampingi sampai tuntas! 🤗🙏',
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
        'Tenang ya Bunda/Ayah, mohon maaf atas ketidaknyamanannya, mari kita selesaikan pelan-pelan bersama-sama 🙏😊. Agar saya bisa langsung melakukan pengecekan ke database terbaru https://ujiancbt.ai.studio/, Bunda/Ayah boleh kirimkan *Nama Lengkap Ananda*, *Nomor WA Terdaftar*, atau *Screenshot layar HP/Laptop* yang muncul saat ini ya.\n\nKami siap memandu Bunda/Ayah dan Ananda langkah demi langkah dengan sabar sampai benar-benar berhasil masuk! 💪✨',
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

function formatScheduleWindow(startRaw: string, endRaw: string): string {
  const clean = (s: string) => s.trim().replace('T', ' ');
  const s = clean(startRaw);
  const e = clean(endRaw);
  if (s && e) return `${s} s/d ${e} WIB`;
  if (s) return `Mulai ${s} WIB`;
  if (e) return `Sampai ${e} WIB`;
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
    if (!statusSimulasi) {
      if (typeof simRaw === 'boolean') {
        statusSimulasi = simRaw ? 'Sudah Simulasi' : 'Belum Simulasi';
      } else if (kuotaTerpakai !== null) {
        const limitLabel = batasKuota !== null ? `/${batasKuota}` : '';
        statusSimulasi =
          kuotaTerpakai > 0
            ? `Sudah Ujian (${kuotaTerpakai}${limitLabel} kuota)`
            : `Belum Ujian (0${limitLabel} kuota)`;
      } else {
        statusSimulasi = 'Belum Simulasi';
      }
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

  // Merge ATMA CBT OSN exam results into matched participants or create result records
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
      if (nilaiAkhir !== null && (matched.skorTerakhir === null || matched.skorTerakhir === undefined || nilaiAkhir >= matched.skorTerakhir)) {
        matched.skorTerakhir = nilaiAkhir;
      }
      if (resultSummary) {
        matched.statusSimulasi = resultSummary;
      }
      if (tiketFinal && !matched.statusPembayaran) {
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

export function buildLupaIdSyncedReply(participant: SyncedParticipantRecord): string {
  const statusSim = sanitizeExamDurationText(participant.statusSimulasi) || 'Terdaftar CBT';
  const statusReg = sanitizeExamDurationText(participant.statusPendaftaran) || 'Terdaftar';
  const lines = [
    `Alhamdulillah, data Ananda sudah ketemu di database CBT OSN kami ya Bunda/Ayah 🙏😊✨`,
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
    `\nUntuk masuk ruang ujian di https://ujiancbt.ai.studio/ (tab *Login Siswa*), cukup masukkan *Nama Lengkap Anak* (${participant.namaSiswa}) dan *Nomor Telepon / WhatsApp Terdaftar* tanpa perlu kode token acak ya Bunda/Ayah ❤️. Jika masih ada yang ingin ditanyakan, langsung balas pesan ini ya! 🌟🤗`,
  );
  return lines.join('\n');
}

export function computeAutoLabelsForContact(params: {
  participant?: SyncedParticipantRecord | null;
  state?: Partial<ParticipantConversationState> | null;
  hasInboundChat?: boolean;
  manualLabels?: string[];
}): { autoLabels: string[]; mergedLabels: string[] } {
  const auto = new Set<string>();
  const p = params.participant;
  const st = params.state;

  if (!p) {
    if (params.hasInboundChat || st) {
      auto.add('Lead Baru Masuk');
    }
  } else {
    const reg = `${p.statusPendaftaran || ''}`.toLowerCase();
    const sim = `${p.statusSimulasi || ''}`.toLowerCase();
    const pay = `${p.statusPembayaran || ''}`.toLowerCase();
    const note = `${p.catatan || ''}`.toLowerCase();
    const combined = `${reg} ${sim} ${pay} ${note}`.trim();

    const notRegistered =
      reg.includes('belum daftar') || reg.includes('prospek') || reg.includes('lead baru');
    if (notRegistered) {
      auto.add('Lead Baru Masuk');
    } else {
      auto.add('Sudah Daftar');
    }

    // 1. Babak Simulasi
    const explicitBelumSimulasi =
      combined.includes('belum simulasi') ||
      combined.includes('belum mengerjakan simulasi') ||
      combined.includes('belum mengerjakan babak simulasi');
    const explicitSudahSimulasi =
      !explicitBelumSimulasi &&
      (combined.includes('sudah simulasi') ||
        combined.includes('selesai simulasi') ||
        combined.includes('sudah mengerjakan babak simulasi') ||
        (sim.includes('simulasi') &&
          (sim.includes('nilai') ||
            sim.includes('skor') ||
            sim.includes('benar') ||
            sim.includes('selesai') ||
            sim.includes('sudah') ||
            sim.includes('lulus'))) ||
        (typeof p.skorTerakhir === 'number' && !sim.includes('belum')));

    if (explicitSudahSimulasi) {
      auto.add('Sudah Mengerjakan Babak Simulasi');
    } else {
      auto.add('Belum Mengerjakan Babak Simulasi');
    }

    // 2. Babak Penyisihan
    const explicitBelumPenyisihan =
      combined.includes('belum penyisihan') ||
      combined.includes('belum mengerjakan penyisihan') ||
      combined.includes('belum mengerjakan babak penyisihan');
    const explicitSudahPenyisihan =
      !explicitBelumPenyisihan &&
      combined.includes('penyisihan') &&
      (combined.includes('sudah') ||
        combined.includes('selesai') ||
        combined.includes('nilai') ||
        combined.includes('skor') ||
        combined.includes('benar') ||
        combined.includes('lulus'));

    if (explicitSudahPenyisihan) {
      auto.add('Sudah Mengerjakan Babak Penyisihan');
    } else {
      auto.add('Belum Mengerjakan Babak Penyisihan');
    }

    // 3. Closing Final
    const explicitBelumClosing =
      pay.includes('belum') ||
      combined.includes('belum closing final') ||
      pay.includes('menunggu');
    const explicitSudahClosing =
      !explicitBelumClosing &&
      (pay.includes('sudah') ||
        pay.includes('aktif') ||
        pay.includes('lunas') ||
        pay.includes('terverifikasi') ||
        pay.includes('verified') ||
        combined.includes('sudah closing final') ||
        st?.phase === 'closing_final');

    if (explicitSudahClosing) {
      auto.add('Sudah Closing Final');
    } else {
      auto.add('Belum Closing Final');
    }

    // 4. Babak Final
    const explicitBelumFinal =
      combined.includes('belum final') ||
      combined.includes('belum mengerjakan final') ||
      combined.includes('belum mengerjakan babak final');
    const explicitSudahFinal =
      !explicitBelumFinal &&
      ((combined.includes('babak final') || sim.includes('final') || note.includes('final')) &&
        (combined.includes('sudah') ||
          combined.includes('selesai') ||
          combined.includes('nilai') ||
          combined.includes('skor') ||
          combined.includes('benar') ||
          combined.includes('juara') ||
          combined.includes('medali')));

    if (explicitSudahFinal) {
      auto.add('Sudah Mengerjakan Babak Final');
    } else {
      auto.add('Belum Mengerjakan Babak Final');
    }

    // 5. Juara / Belum Juara
    const explicitBelumJuara = combined.includes('belum juara') || combined.includes('tidak juara');
    const isWinner =
      !explicitBelumJuara &&
      ((typeof p.peringkat === 'number' && p.peringkat >= 1 && p.peringkat <= 10) ||
        combined.includes('pemenang') ||
        combined.includes('juara') ||
        combined.includes('medali emas') ||
        combined.includes('medali perak') ||
        combined.includes('medali perunggu'));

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
  ];
  if (conversationalSignals.some((sig) => lowerMsg.includes(sig))) {
    return true;
  }

  const wordCount = lowerMsg.split(/\s+/).filter(Boolean).length;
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
  return sanitizeExamDurationFromReply(combined.trim());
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


