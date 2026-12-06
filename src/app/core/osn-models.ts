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
  updatedAt: string;
}

export interface BotAiWorkflowConfig {
  sopVersion?: string;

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

  // Template Follow-Up Fase 4 & Closing Tiket Final Fase 5
  autoFollowupScheduleEnabled: boolean;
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

