export type OsnBidang =
  | 'Matematika'
  | 'Informatika'
  | 'Fisika'
  | 'Kimia'
  | 'Biologi'
  | 'Astronomi'
  | 'Ekonomi'
  | 'Kebumian'
  | 'Geografi';

export type OsnStage = 'OSN-K' | 'OSN-P' | 'OSN-N' | 'Pelatnas';

export const OSN_BIDANG_LIST: OsnBidang[] = [
  'Matematika',
  'Informatika',
  'Fisika',
  'Kimia',
  'Biologi',
  'Astronomi',
  'Ekonomi',
  'Kebumian',
  'Geografi',
];

export interface CompetitionItem {
  id: number;
  title: string;
  bidang: OsnBidang | 'Semua Bidang';
  stage: OsnStage;
  eventDate: string;
  location: string;
  status: 'Terjadwal' | 'Pendaftaran' | 'Berlangsung' | 'Selesai';
  notifyWhatsapp: boolean;
  notifyEmail: boolean;
  calendarEventId?: string | null;
}

export interface StudyMaterialItem {
  id: number;
  title: string;
  bidang: OsnBidang;
  level: OsnStage;
  summary: string;
  contentMarkdown: string;
  docUrl?: string | null;
  formUrl?: string | null;
}

export interface PracticeQuestionItem {
  id: number;
  bidang: OsnBidang;
  stage: OsnStage;
  questionText: string;
  options: { key: string; text: string }[];
  correctOption: string;
  explanation: string;
  pointsValue: number;
}

export interface ScoreReportItem {
  id: number;
  participantUid: string;
  participantName: string;
  school: string;
  bidang: OsnBidang;
  sessionTitle: string;
  scoreEarned: number;
  correctCount: number;
  totalCount: number;
  streakCount: number;
  source: 'whatsapp_bot' | 'dashboard_quiz' | 'google_forms' | 'api_sync';
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  participantUid: string;
  participantName: string;
  school: string;
  bidang: OsnBidang;
  dailyPoints: number;
  totalPoints: number;
  accuracyPct: number;
  streakDays: number;
  tierLabel: 'Medali Emas' | 'Medali Perak' | 'Medali Perunggu' | 'Finalis';
  sessionsToday: number;
}

export interface BotMessageItem {
  id: number;
  participantUid: string;
  sender: 'user' | 'bot';
  phoneNumber: string;
  bidang: OsnBidang;
  commandType: string;
  messageText: string;
  thinkingSummary?: string | null;
  createdAt: string;
  isPinned?: boolean;
  pinnedAt?: number | null;
}

export interface NotificationLogItem {
  id: number;
  recipientName: string;
  recipientChannel: 'whatsapp' | 'gmail' | 'calendar';
  recipientTarget: string;
  title: string;
  body: string;
  status: 'terkirim' | 'terjadwal' | 'gagal';
  triggeredBy: string;
  createdAt: string;
}

export interface BotConfigState {
  botName: string;
  botPhoneNumber: string;
  gatewayConnected: boolean;
  autoReplyEnabled: boolean;
  dailyDigestTime: string;
  autoNotifySchedule: boolean;
  activeCommands: string[];
}

export interface WaQrState {
  sessionId?: string;
  status: 'connecting' | 'qr_ready' | 'connected' | 'error';
  qrDataUrl: string | null;
  qrRaw: string | null;
  qrExpiresAt?: string | null;
  pairingCode?: string | null;
  mode: 'baileys_md' | 'fallback_url';
  pairedPhone?: string | null;
  pairedName?: string | null;
  errorMessage?: string | null;
  updatedAt: string;
}

export type ChatFlagColor = 'none' | 'yellow' | 'red';

export interface ChatAttentionFlag {
  color: ChatFlagColor;
  reason: string;
  triggerText?: string;
  detectedAt: string;
  source?: 'ai' | 'rule' | 'complaint' | 'admin' | 'manual';
}

export type AiThinkingMode = 'fast' | 'deep';

export interface ThinkingRouteDecision {
  mode: AiThinkingMode;
  thinkingLevel: 'LOW' | 'HIGH';
  timeoutMs: number;
  reason: string;
  signals: string[];
}

export interface RealWaChatItem {
  jid: string;
  name: string;
  phoneNumber: string;
  isGroup: boolean;
  profilePicUrl: string | null;
  lastMessage: string;
  lastSender: 'user' | 'bot';
  lastTimestamp: number;
  unreadCount: number;
  isArchived?: boolean;
  isPinned?: boolean;
  pinnedAt?: number | null;
  pinnedMessagesCount?: number;
  labels?: string[];
  attentionFlag?: ChatAttentionFlag | null;
}

export interface RealWaMessageItem {
  id: string;
  jid: string;
  senderName: string;
  fromMe: boolean;
  text: string;
  timestamp: number;
  mediaType?: 'image' | 'video' | 'sticker' | 'audio' | 'document' | 'location' | 'contact' | null;
  mediaUrl?: string | null;
  thumbnailDataUrl?: string | null;
  mediaMime?: string | null;
  caption?: string | null;
  isPinned?: boolean;
  pinnedAt?: number | null;
}

export interface WaStatusEntry {
  id: string;
  authorJid: string;
  authorName: string;
  authorAvatarUrl: string | null;
  fromMe: boolean;
  text: string;
  caption: string | null;
  mediaType: RealWaMessageItem['mediaType'];
  mediaUrl: string | null;
  thumbnailDataUrl: string | null;
  timestamp: number;
}

export interface WaChannelPost {
  id: string;
  serverId?: string;
  channelJid: string;
  text: string;
  caption: string | null;
  mediaType: RealWaMessageItem['mediaType'];
  mediaUrl: string | null;
  thumbnailDataUrl: string | null;
  timestamp: number;
  viewsCount?: number;
  reactionsCount?: number;
}

export interface WaChannelItem {
  jid: string;
  name: string;
  description: string;
  subscribersCount: number;
  verified: boolean;
  role: 'owner' | 'admin' | 'subscriber';
  pictureUrl: string | null;
  inviteCode?: string | null;
  lastTimestamp: number;
  posts: WaChannelPost[];
}

export interface RealWaSyncState {
  sessionId?: string;
  connected: boolean;
  selfJid: string | null;
  selfName: string | null;
  selfPhone: string | null;
  selfAvatarUrl: string | null;
  historySyncProgress: number | null;
  chats: RealWaChatItem[];
  messagesByJid: Record<string, RealWaMessageItem[]>;
  statuses: WaStatusEntry[];
  channels: WaChannelItem[];
}

export type AiThinkingPreset = 'LOW' | 'MEDIUM' | 'HIGH';
export type WorkflowTriggerType = 'keyword' | 'prefix' | 'media_image' | 'any_text';
export type WorkflowActionType = 'ai_reply' | 'fixed_template' | 'command_route';
export type WorkflowScope = 'all' | 'private_only' | 'group_only';
export type PersonaTone =
  | 'sabar_hangat_humble'
  | 'ramah_edukatif'
  | 'formal_profesional'
  | 'santai_akrab'
  | 'tegas_ringkas';
export type PersonaLanguage = 'id' | 'en' | 'bilingual';
export type EmojiUsageMode = 'tanpa_emoji' | 'seimbang' | 'ekspresif';
export type OutsideHoursMode = 'tetap_balas_ai' | 'kirim_pesan_tutup' | 'abaikan';

export interface BotWorkflowRule {
  id: string;
  name: string;
  enabled: boolean;
  triggerType: WorkflowTriggerType;
  triggerPattern: string;
  scope: WorkflowScope;
  actionType: WorkflowActionType;
  actionPayload: string;
  delaySeconds: number;
  hitCount: number;
}

export type FunnelPhase =
  | 'prospek_iklan'
  | 'panduan_langkah_1'
  | 'panduan_langkah_2'
  | 'konfirmasi_id_simulasi'
  | 'siap_simulasi'
  | 'penyisihan_reminder'
  | 'closing_final';

export interface ParticipantConversationState {
  jidOrPhone: string;
  senderName: string;
  namaWali: string;
  namaSiswa: string;
  jenjangKelas: string;
  idPeserta: string;
  phase: FunnelPhase;
  failedAttempts: number;
  isManualWaRegistered?: boolean;
  needsAdminHandling?: boolean;
  adminComplaintReason?: string;
  isLegacyLead?: boolean;
  legacyContactCode?: string;
  manualRegistrationData?: {
    namaSiswa?: string;
    sekolah?: string;
    jenjangKelas?: string;
    mapel?: string;
    namaWali?: string;
    domisili?: string;
    nomorWa?: string;
    submittedAt: string;
  } | null;
  updatedAt: string;
}

export interface OsnOlympiadScheduleConfig {
  penyisihanStart: string; // YYYY-MM-DDTHH:mm
  penyisihanEnd: string;   // YYYY-MM-DDTHH:mm
  finalStart: string;      // YYYY-MM-DDTHH:mm
  finalEnd: string;        // YYYY-MM-DDTHH:mm
  simulasiNote?: string;
  updatedAt?: string;
}

export type FinalistClosingFollowUpStatus =
  | 'pending'
  | 'active'
  | 'closed_final'
  | 'completed_final'
  | 'completed_sequence'
  | 'paused';

export interface FinalistClosingFollowUpRecord {
  key: string;
  idPeserta: string;
  phoneDigits: string;
  displayPhone: string;
  jid: string;
  namaSiswa: string;
  namaWali: string;
  sekolah: string;
  kategori: string;
  mapel: string;
  skorPenyisihan: number | null;
  hasClosedFinal: boolean;
  hasCompletedFinal: boolean;
  targetLabel: string;
  followUpStep: number;
  lastFollowUpAt: string | null;
  nextFollowUpDueAt: string | null;
  followUpStatus: FinalistClosingFollowUpStatus;
  lastMessagePreview?: string | null;
  lastError?: string | null;
  detectedPassedAt: string;
  updatedAt: string;
}

export interface FinalistClosingFollowUpSnapshot {
  enabled: boolean;
  formUrl: string;
  delaysMinutes?: number[];
  totalPassedPenyisihan: number;
  pendingClosingCount: number;
  closedFinalCount: number;
  completedFinalCount: number;
  totalFollowUpsSent: number;
  records: FinalistClosingFollowUpRecord[];
  updatedAt: string;
}

export interface BotAiWorkflowConfig {
  sopVersion?: string;

  // Jadwal Resmi Olimpiade (diatur admin -> langsung dipakai AI untuk menjawab jadwal)
  olympiadSchedule?: OsnOlympiadScheduleConfig;

  // Identitas & Persona AI
  botPersonaName: string;
  botRoleTitle: string;
  organizationName: string;
  targetAudience: string;
  personaTone: PersonaTone;
  primaryLanguage: PersonaLanguage;
  emojiUsage: EmojiUsageMode;
  systemInstruction: string;
  knowledgeBaseContext: string;
  forbiddenTopics: string;
  fallbackReplyText: string;

  // Aturan SOP, State Tracking & Portal Pendaftaran (Sesuai PDF SOP)
  registrationPortalUrl: string;
  finalRegistrationUrl: string;
  oneStepAtATime: boolean;
  visualAssistanceEnabled: boolean;
  nonHallucinationGuard: boolean;
  frustrationDetectionEnabled: boolean;
  frustrationThreshold: number;
  enableStateTracking: boolean;

  // Template Follow-Up Fase 4, Follow-Up Lead Otomatis & Closing Tiket Final Fase 5
  autoFollowupScheduleEnabled: boolean;
  autoLeadFollowUpEnabled?: boolean;
  leadFollowUpDelaysMinutes?: number[];
  autoSaveFormattedContactsEnabled?: boolean;
  autoRegistrationConfirmEnabled?: boolean;
  autoSimulasiFollowUpEnabled?: boolean;
  simulasiFollowUpDelaysMinutes?: number[];
  autoFinalistClosingFollowUpEnabled?: boolean;
  finalistFollowUpDelaysMinutes?: number[];
  followupH2Template: string;
  followupDayHTemplate: string;
  closingFinalTemplate: string;

  // Mesin Bot & Memori AI
  thinkingLevel: AiThinkingPreset;
  responseStyle: 'ringkas' | 'terstruktur' | 'mendalam' | 'komunikatif';
  maxContextMessages: number;
  maxReplyChars: number;
  cooldownSecondsPerUser: number;
  humanHandoffKeywords: string;
  sendTypingPresence: boolean;
  markMessagesAsRead: boolean;

  // Jam Operasional
  workingHoursEnabled: boolean;
  workingHoursStart: string;
  workingHoursEnd: string;
  outsideHoursMode: OutsideHoursMode;
  outsideHoursMessage: string;

  // Cakupan Chat, Media & Filter
  replyInPrivate: boolean;
  replyInGroups: boolean;
  groupTriggerPrefixOnly: boolean;
  groupPrefix: string;
  analyzeIncomingImages: boolean;
  autoDownloadMediaPreviews: boolean;
  welcomeMessageEnabled: boolean;
  welcomeMessageText: string;
  replyDelayMs: number;
  contactFilterMode: 'all' | 'blacklist' | 'whitelist';
  contactFilterList: string[];
  rules: BotWorkflowRule[];
  updatedAt: string;
}

export interface BackgroundDaemonStatus {
  daemonActive: boolean;
  startedAt: string;
  uptimeSeconds: number;
  waConnected: boolean;
  hasSavedSession: boolean;
  reconnectCount: number;
  messagesProcessedInBackground: number;
  lastActivityAt: string | null;
  activeSessionId?: string;
  connectedSessionsCount?: number;
  totalSessionsCount?: number;
}

export interface WorkflowExecutionLog {
  id: string;
  ruleName: string;
  senderName: string;
  scope: 'pribadi' | 'grup';
  triggerText: string;
  actionType: WorkflowActionType;
  status: 'terkirim' | 'dilewati';
  timestamp: string;
}

export interface SimChatMetaSnapshot {
  archivedPhones: string[];
  pinnedPhones: Record<string, number>;
  pinnedMessageIdsByPhone: Record<string, Record<string, number>>;
  chatFlagsByPhone?: Record<string, ChatAttentionFlag>;
  updatedAt: string;
}

export interface WaConversationSummary {
  phoneNumber: string;
  participantName: string;
  school: string;
  bidang: OsnBidang;
  isGroup: boolean;
  lastMessage: string;
  lastSender: 'user' | 'bot';
  lastTimestamp: string;
  messageCount: number;
  dailyPoints: number;
  isArchived?: boolean;
  isPinned?: boolean;
  pinnedAt?: number | null;
  pinnedMessagesCount?: number;
  labels?: string[];
  attentionFlag?: ChatAttentionFlag | null;
}

export interface DashboardSummary {
  competitions: CompetitionItem[];
  materials: StudyMaterialItem[];
  questions: PracticeQuestionItem[];
  scores: ScoreReportItem[];
  leaderboard: LeaderboardEntry[];
  botMessages: BotMessageItem[];
  notifications: NotificationLogItem[];
  botConfig?: BotConfigState;
  simChatMeta?: SimChatMetaSnapshot;
  stats: {
    activeParticipants: number;
    questionsSolvedToday: number;
    averageAccuracyPct: number;
    notificationsSent: number;
  };
}

export interface SyncedParticipantRecord {
  idPeserta: string;
  namaSiswa: string;
  namaWali: string;
  nomorWa: string;
  email?: string;
  sekolah: string;
  jenjangKelas: string;
  bidang: string;
  statusPendaftaran: string;
  statusSimulasi: string;
  statusPembayaran?: string;
  simulasiDone?: boolean;
  penyisihanDone?: boolean;
  finalDone?: boolean;
  skorTerakhir?: number | null;
  peringkat?: number | null;
  ruangUjian?: string;
  jadwalUjian?: string;
  linkKartuPeserta?: string;
  catatan?: string;
  sourceAppId: string;
  updatedAt: string;
}

export interface SyncedGeneralInfoItem {
  id: string;
  kategori: 'jadwal' | 'pengumuman' | 'biaya' | 'peraturan' | 'link_portal' | 'lainnya';
  judul: string;
  konten: string;
  updatedAt: string;
}

export interface ExternalAppBridgeConfig {
  enabled: boolean;
  targetAppId: string;
  targetAppStudioUrl: string;
  targetAppName: string;
  apiBaseUrl: string;
  participantsEndpoint: string;
  infoEndpoint: string;
  syncApiKey: string;
  inboundWebhookToken: string;
  autoSyncIntervalSeconds: number;
  syncStatus: 'terhubung' | 'menunggu_url_endpoint' | 'gagal' | 'sinkronisasi';
  lastSyncAt: string | null;
  lastSyncMessage: string | null;
  lastSyncCount: number;
  updatedAt: string;
}

export interface ExternalDatabaseSnapshot {
  config: ExternalAppBridgeConfig;
  participants: SyncedParticipantRecord[];
  infoItems: SyncedGeneralInfoItem[];
}

export interface WaQueueStats {
  queued: number;
  processing: number;
  sending: number;
  completed: number;
  retried: number;
  failed: number;
  avgLatencyMs: number;
  maxConcurrentObserved: number;
  lastProcessedAt: string | null;
}

export type MessageCategory =
  | 'pendaftaran'
  | 'cek_id_status'
  | 'kendala_teknis'
  | 'biaya_jadwal'
  | 'soal_materi'
  | 'media_gambar'
  | 'handoff_admin'
  | 'sapaan_umum';

export type MessageSentiment = 'antusias' | 'bingung_frustrasi' | 'netral';

export interface MessageAnalyticsRecord {
  id: string;
  jid: string;
  senderName: string;
  phoneNumber: string;
  scope: 'pribadi' | 'grup';
  rawText: string;
  category: MessageCategory;
  sentiment: MessageSentiment;
  topicTags: string[];
  hasMedia: boolean;
  matchedParticipantId: string | null;
  repliedBy: 'ai' | 'template' | 'command' | 'handoff' | 'skipped' | 'failed';
  ruleName: string;
  queueLatencyMs: number;
  status: 'terkirim' | 'antrean' | 'gagal' | 'dilewati';
  timestamp: string;
}

export interface WaAnalyticsSummary {
  totalIncoming: number;
  uniqueContacts: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  successRatePct: number;
  avgResponseMs: number;
  privateCount: number;
  groupCount: number;
  sentimentCounts: Record<MessageSentiment, number>;
  categoryBreakdown: {
    category: MessageCategory;
    label: string;
    count: number;
    percentage: number;
  }[];
  funnelBreakdown: {
    phase: string;
    count: number;
  }[];
  queueStats: WaQueueStats;
  externalSyncStatus: string;
  externalParticipantCount: number;
  records: MessageAnalyticsRecord[];
}

export type WarmMessageMode = 'template_rotation' | 'ai_varied';

export interface WarmTargetItem {
  id: string;
  phoneNumber: string;
  jid: string;
  label: string;
  enabled: boolean;
  sentToday: number;
  totalSent: number;
  lastSentDateWib: string;
  lastSentAt: string | null;
  lastAttemptAt?: string | null;
  lastMessagePreview: string | null;
  lastError: string | null;
  createdAt: string;
}

export interface WaWarmConfig {
  enabled: boolean;
  minIntervalSeconds: number;
  maxIntervalSeconds: number;
  intervalMinutes: number;
  jitterSeconds: number;
  dailyLimitPerTarget: number;
  respectActiveHours: boolean;
  activeHoursStart: string;
  activeHoursEnd: string;
  simulateTyping: boolean;
  messageMode: WarmMessageMode;
  aiTopicHint: string;
  templates: string[];
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRunSummary: string | null;
  lastDispatchedTargetId?: string | null;
  scheduleVersion?: number;
  updatedAt: string;
}

export interface WaWarmLogEntry {
  id: string;
  targetId: string;
  targetLabel: string;
  phoneNumber: string;
  jid: string;
  messageText: string;
  mode: WarmMessageMode;
  status: 'terkirim' | 'gagal' | 'menunggu_wa' | 'dilewati';
  detail: string;
  timestamp: string;
}

export interface WaWarmSnapshot {
  config: WaWarmConfig;
  targets: WarmTargetItem[];
  logs: WaWarmLogEntry[];
  stats: {
    totalTargets: number;
    activeTargets: number;
    sentTodayTotal: number;
    totalSentAllTime: number;
    waConnected: boolean;
  };
}

// --- OSN Funnel & Contact Labels ---

export const OSN_AUTO_LABELS = [
  'Lead Baru Masuk',
  'LEAD LAMA BUTUH FU',
  'BUTUH PENANGANAN ADMIN',
  'DAFTAR MANUAL WA',
  'Sudah Daftar',
  'Sudah Mengerjakan Babak Simulasi',
  'Belum Mengerjakan Babak Simulasi',
  'Sudah Mengerjakan Babak Penyisihan',
  'Belum Mengerjakan Babak Penyisihan',
  'Belum Closing Final',
  'Sudah Closing Final',
  'Sudah Mengerjakan Babak Final',
  'Belum Mengerjakan Babak Final',
  'Pemenang Juara',
  'Belum Juara',
] as const;

export type OsnAutoLabel = (typeof OSN_AUTO_LABELS)[number];

export interface LabelDefinition {
  name: string;
  color: string;
  isAutoOsn: boolean;
  description: string;
}

export interface ContactLabelRecord {
  key: string; // normalized digits (e.g. 62812...) or full group JID
  phoneDigits: string;
  displayPhone: string;
  jid?: string | null;
  participantName: string;
  namaSiswa: string;
  bidang: string;
  matchedParticipantId: string | null;
  autoLabels: string[];
  manualLabels: string[];
  labels: string[]; // merged deduplicated
  updatedAt: string;
}

export interface LabelsSnapshot {
  definitions: LabelDefinition[];
  contacts: ContactLabelRecord[];
  countsByLabel: Record<string, number>;
  updatedAt: string;
}

// --- Automation Pesan (Auto Reply, Schedule Message, Contact Tracking) ---

export type AutomationAutoReplyMode = 'matching_keywords' | 'reply_all';

export interface AutomationAutoReplyRule {
  id: string;
  menuTitle?: string;
  priority?: number;
  replyTemplate: string;
  keywords: string; // comma separated keywords
  matchMode: 'contains' | 'exact';
  messageType: 'Text' | 'Template';
  targetLabel?: string; // optional OSN label filter
  status: boolean;
  hitCount: number;
  createdAt: string;
  updatedAt: string;
}

export type ScheduledMessageStatus =
  | 'Pending'
  | 'Completed'
  | 'Resent'
  | 'Send failed'
  | 'Overdue'
  | 'Check send result';

export type ScheduledRecurrence = 'One-time' | 'Daily' | 'Weekly';

export interface ScheduledMessageItem {
  id: string;
  sendTo: string; // phone numbers / JIDs / label ref
  sendToType: 'manual' | 'label' | 'contact';
  sendToLabel?: string;
  messageTitle: string;
  messageBody: string;
  startTime: string; // ISO datetime string
  recurrence: ScheduledRecurrence;
  status: ScheduledMessageStatus;
  resultDetail: string;
  sentCount: number;
  failedCount: number;
  lastExecutedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationSnapshot {
  autoReplyEnabled: boolean;
  autoReplyMode: AutomationAutoReplyMode;
  autoReplyAllTemplate: string;
  rules: AutomationAutoReplyRule[];
  schedules: ScheduledMessageItem[];
  updatedAt: string;
}

// --- Broadcast Pesan ---

export type BroadcastTargetMode = 'kontak' | 'grup_komunitas';
export type BroadcastAttachmentType = 'Gambar' | 'Video' | 'Dokumen' | 'Kontak';

export interface BroadcastTemplateItem {
  id: string;
  name: string;
  content: string;
  createdAt: string;
}

export interface BroadcastAttachmentPayload {
  type: BroadcastAttachmentType;
  fileName?: string;
  mimeType?: string;
  dataUrl?: string;
  contactName?: string;
  contactPhone?: string;
}

export interface BroadcastRecipientResult {
  target: string; // phone digits or JID
  label: string;
  status: 'antrean' | 'terkirim' | 'gagal';
  renderedMessage: string;
  detail: string;
  sentAt: string | null;
  senderSessionId?: string | null;
  senderLabel?: string | null;
}

export interface BroadcastJobRecord {
  id: string;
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
  status: 'berjalan' | 'selesai' | 'dihentikan';
  totalTargets: number;
  sentCount: number;
  failedCount: number;
  queuedCount: number;
  recipients: BroadcastRecipientResult[];
  createdAt: string;
  completedAt: string | null;
}

export interface WaGroupMemberInfo {
  jid: string;
  phoneNumber: string;
  name: string;
}

export interface WaGroupWithMembers {
  jid: string;
  name: string;
  memberCount: number;
  members: WaGroupMemberInfo[];
}

export interface BroadcastSnapshot {
  templates: BroadcastTemplateItem[];
  jobs: BroadcastJobRecord[];
  groups: WaGroupWithMembers[];
  updatedAt: string;
}

export type LeadFollowUpStatus = 'active' | 'registered' | 'completed' | 'opted_out' | 'paused';

export interface LeadFollowUpRecord {
  jid: string;
  phoneDigits: string;
  displayPhone: string;
  firstInboundAt: string;
  lastInboundAt: string;
  lastFollowUpAt: string | null;
  lastOutboundAt: string | null;
  followUpStep: number;
  nextDueAt: string | null;
  status: LeadFollowUpStatus;
  stoppedReason?: string | null;
  lastQuerySnippet?: string;
  updatedAt: string;
}

export interface LeadFollowUpSnapshot {
  enabled: boolean;
  records: LeadFollowUpRecord[];
  activeCount: number;
  registeredCount: number;
  completedCount: number;
  updatedAt: string;
}

export type StageReminderRound = 'simulasi' | 'penyisihan' | 'final';

export interface StageReminderDispatchResult {
  stage: StageReminderRound;
  stageLabel: string;
  dryRun: boolean;
  targetCount: number;
  sentCount: number;
  failedCount: number;
  deliveredViaWa: boolean;
  previewMessage: string;
  sampleTargets: {
    idPeserta: string;
    namaSiswa: string;
    phoneNumber: string;
    formattedContactName: string;
    status: 'antrean' | 'terkirim' | 'gagal' | 'pratinjau';
    error?: string;
  }[];
  checkedAt: string;
}

export interface SavedOsnContactRecord {
  key: string;
  phoneDigits: string;
  displayPhone: string;
  jid: string;
  contactType?: 'lead' | 'legacy' | 'registered';
  leadFirstInboundAt?: string | null;
  idPeserta: string;
  namaSiswa: string;
  namaWali: string;
  sekolah: string;
  kategori: string;
  mapel: string;
  formattedContactName: string;
  syncedToWa: boolean;
  waSyncedName: string | null;
  waSyncedAt: string | null;
  updatedAt: string;
}

export interface SavedOsnContactsSnapshot {
  enabled: boolean;
  waConnected: boolean;
  totalSaved: number;
  syncedToWaCount: number;
  contacts: SavedOsnContactRecord[];
  updatedAt: string;
}

export interface RegisteredParticipantAutomationRecord {
  key: string;
  idPeserta: string;
  phoneDigits: string;
  displayPhone: string;
  jid: string;
  namaSiswa: string;
  namaWali: string;
  sekolah: string;
  kategori: string;
  mapel: string;
  formattedContactName: string;
  registrationValid: boolean;
  registrationConfirmedAt: string | null;
  registrationConfirmStatus: 'pending' | 'sent' | 'failed' | 'skipped';
  hasCompletedSimulasi: boolean;
  simulasiFollowUpStep: number;
  lastSimulasiFollowUpAt: string | null;
  nextSimulasiFollowUpDueAt: string | null;
  simulasiFollowUpStatus: 'pending' | 'active' | 'completed' | 'paused' | 'skipped';
  lastError?: string | null;
  registeredAt: string;
  updatedAt: string;
}

export interface RegisteredParticipantAutomationSnapshot {
  autoSaveContactsEnabled: boolean;
  autoConfirmEnabled: boolean;
  autoSimulasiFollowUpEnabled: boolean;
  totalValidRegistered: number;
  confirmedCount: number;
  pendingConfirmationCount: number;
  pendingSimulasiCount: number;
  completedSimulasiCount: number;
  records: RegisteredParticipantAutomationRecord[];
  updatedAt: string;
}

export interface WaAccountSessionSummary {
  id: string;
  label: string;
  isDefault: boolean;
  status: WaQrState['status'];
  pairedPhone: string | null;
  pairedName: string | null;
  selfAvatarUrl: string | null;
  chatCount: number;
  unreadTotal: number;
  hasSavedCredentials: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WaMultiSessionSnapshot {
  activeSessionId: string;
  connectedCount: number;
  sessions: WaAccountSessionSummary[];
  updatedAt: string;
}

// --- Follow-Up Lead Lama (Database Peserta Sebelumnya) ---

export type LegacyFollowUpStatus =
  | 'pending'
  | 'sent'
  | 'registered'
  | 'complaint_admin'
  | 'paused'
  | 'skipped'
  | 'failed';

export interface LegacyFollowUpContact {
  id: string;
  sequenceNumber: number;
  contactCode: string; // e.g. "FU OSN DATA 001"
  phoneDigits: string;
  displayPhone: string;
  jid: string;
  namaWali: string;
  namaAnak: string;
  childrenNames: string[];
  sekolah: string;
  alamat: string;
  kota: string;
  mapel: string;
  kategori: string;
  email: string;
  eventTimestamp: string;
  status: LegacyFollowUpStatus;
  contactSavedName: string;
  contactSyncedToWa: boolean;
  labels: string[];
  followUpCount: number;
  lastFollowUpAt: string | null;
  lastCaptionSent: string | null;
  lastImageId: string | null;
  lastImageName?: string | null;
  lastError: string | null;
  registeredParticipantId: string | null;
  complaintReason: string | null;
  updatedAt: string;
}

export interface LegacyFollowUpImageAsset {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  enabled: boolean;
  usedCount: number;
  uploadedAt: string;
}

export interface LegacyFollowUpConfig {
  enabled: boolean;
  dailyLimit: number;
  minDelaySeconds: number;
  maxDelaySeconds: number;
  activeHoursStart: string;
  activeHoursEnd: string;
  respectActiveHours: boolean;
  restAfterCount: number;
  restMinutes: number;
  useAiUniqueRewrite: boolean;
  requirePromoImage: boolean;
  seasonLabel: string;
  sentTodayCount: number;
  sentTodayDateWib: string;
  batchSentSinceRest: number;
  restUntilIso: string | null;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastRunSummary: string | null;
  consecutiveErrors: number;
  rotationCursor: number;
  updatedAt: string;
}

export interface LegacyFollowUpLog {
  id: string;
  contactId: string;
  contactCode: string;
  phoneNumber: string;
  namaAnak: string;
  captionPreview: string;
  imageName: string | null;
  status: 'terkirim' | 'dilewati' | 'gagal' | 'komplain_admin' | 'sudah_daftar';
  detail: string;
  timestamp: string;
}

export interface LegacyFollowUpSnapshot {
  config: LegacyFollowUpConfig;
  contacts: LegacyFollowUpContact[];
  images: LegacyFollowUpImageAsset[];
  logs: LegacyFollowUpLog[];
  stats: {
    totalContacts: number;
    pendingCount: number;
    sentCount: number;
    registeredCount: number;
    complaintAdminCount: number;
    pausedCount: number;
    failedCount: number;
    syncedToWaCount: number;
    activeImagesCount: number;
    estimatedDaysRemaining: number;
    waConnected: boolean;
  };
}

// --- List Data Pendaftaran Manual WA ---

export type ManualWaRegistrationStatus = 'baru' | 'diproses' | 'terdaftar_cbt';

export interface ManualWaRegistrationRecord {
  id: string;
  key: string;
  phoneDigits: string;
  displayPhone: string;
  jid: string;
  namaAnak: string;
  namaWali: string;
  sekolah: string;
  jenjangKelas: string;
  mapel: string;
  alamat: string;
  status: ManualWaRegistrationStatus;
  catatan: string;
  source: 'wa_auto' | 'manual_input';
  registeredAt: string;
  updatedAt: string;
}

export interface ManualWaRegistrationsSnapshot {
  totalCount: number;
  baruCount: number;
  diprosesCount: number;
  terdaftarCount: number;
  records: ManualWaRegistrationRecord[];
  updatedAt: string;
}

// --- WA CS AI Chat History Learning Engine ---

export interface ChatHistoryTopicInsight {
  topic: string;
  count: number;
  complaintCount: number;
  sampleQuestions: string[];
  guidanceNote: string;
}

export interface ChatHistoryContactNote {
  phoneDigits: string;
  displayPhone: string;
  senderName: string;
  namaSiswa: string;
  namaWali: string;
  idPeserta: string | null;
  phase: string;
  labels: string[];
  messageCount: number;
  lastMessageAt: string;
  lastUserMessage: string;
  sentimentSummary: 'positif' | 'netral' | 'frustrasi';
  keyNotes: string[];
}

export interface ChatHistoryLearningSnapshot {
  totalMessagesAnalyzed: number;
  totalContactsAnalyzed: number;
  totalBotRepliesAnalyzed: number;
  totalComplaintOrFrictionCount: number;
  topTopics: ChatHistoryTopicInsight[];
  recurringParentQuestions: string[];
  frictionAndComplaintPatterns: string[];
  contactNotes: ChatHistoryContactNote[];
  learnedKnowledgePromptBlock: string;
  learnedAt: string;
}

// --- Super-Detailed Export & Handover untuk DASHBOARD LOGIN CBT OSN ---

export interface CbtExportRegisteredParticipant {
  idPeserta: string;
  namaSiswa: string;
  namaWali: string;
  nomorWa: string;
  email: string;
  sekolah: string;
  kotaAlamat: string;
  jenjangKelas: string;
  mapel: string;
  registrationSource: 'sistem_cbt' | 'manual_wa' | 'kontak_tersimpan';
  statusPendaftaran: string;
  statusTiketFinal: string;
  simulasiDone: boolean;
  penyisihanDone: boolean;
  finalDone: boolean;
  skorTerakhir: number | null;
  statusKelulusan: 'LOLOS (MEMENUHI SYARAT)' | 'GAGAL LOLOS (NILAI < 70)' | 'BELUM UJIAN';
  formattedContactName: string;
  waLabels: string[];
  catatan: string;
  updatedAt: string;
}

export interface CbtExportExamResultRecord {
  idPeserta: string;
  namaSiswa: string;
  namaWali: string;
  nomorWa: string;
  sekolah: string;
  kategori: string;
  mapel: string;
  babak: 'Simulasi' | 'Penyisihan' | 'Final';
  nilaiAkhir: number;
  benar: number | null;
  salah: number | null;
  kuotaInfo: string;
  statusKelulusan: 'LOLOS (MEMENUHI SYARAT)' | 'GAGAL LOLOS (NILAI < 70)';
  gradeAkademik: string;
  rekomendasiPredikat: string;
  statusTiketFinal: string;
  source: 'cbt_sync' | 'db_score';
  catatanDetail: string;
  recordedAt: string;
}

export interface CbtHandoverPushResult {
  attemptedAt: string;
  targetAppName: string;
  targetBaseUrl: string;
  targetAppId: string;
  pushedLive: boolean;
  httpStatus: number;
  usedEndpoint: string | null;
  message: string;
  totalParticipantsSent: number;
  totalSavedContactsSent: number;
  totalExamResultsSent: number;
  totalChatNotesSent: number;
}

export interface CbtMasterHandoverBundle {
  documentCode: string;
  targetAppName: string;
  targetBaseUrl: string;
  targetAppId: string;
  generatedAt: string;
  summary: {
    totalRegisteredAll: number;
    totalRegisteredSystem: number;
    totalRegisteredManualWa: number;
    totalSavedFormattedContacts: number;
    totalSavedContactsSyncedToWa: number;
    totalExamResults: number;
    totalExamParticipantsUnique: number;
    totalSimulasiDone: number;
    totalPenyisihanDone: number;
    totalFinalDone: number;
    totalLolosPenyisihan: number;
    totalGagalLolosPenyisihan: number;
    totalChatHistoryMessages: number;
    totalChatHistoryContacts: number;
    totalLearnedTopics: number;
  };
  registeredParticipants: CbtExportRegisteredParticipant[];
  manualWaRegistrations: ManualWaRegistrationRecord[];
  savedFormattedContacts: SavedOsnContactRecord[];
  examResults: CbtExportExamResultRecord[];
  chatHistoryNotes: ChatHistoryContactNote[];
  chatLearning: Omit<ChatHistoryLearningSnapshot, 'contactNotes'>;
  lastHandoverResult: CbtHandoverPushResult | null;
}



