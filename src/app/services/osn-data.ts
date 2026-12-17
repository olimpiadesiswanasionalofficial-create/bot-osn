import {isPlatformBrowser} from '@angular/common';
import {HttpClient, HttpHeaders} from '@angular/common/http';
import {Injectable, PLATFORM_ID, computed, inject, signal} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {OSN_CORE_KNOWLEDGE_SUMMARY} from '../core/osn-knowledge';
import {buildRankedLeaderboard, groupBotConversations} from '../core/osn-logic';
import {
  DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES,
  DEFAULT_OLYMPIAD_SCHEDULE,
  FINAL_TICKET_GATEKEEPING_FORM_URL,
} from '../core/osn-schedule-and-finalist';
import {clearChatUnreadOptimistically} from '../core/wa-sync-utils';
import type {
  AutomationAutoReplyMode,
  AutomationSnapshot,
  BackgroundDaemonStatus,
  BotAiWorkflowConfig,
  BotConfigState,
  BotMessageItem,
  BotWorkflowRule,
  BroadcastAttachmentPayload,
  BroadcastJobRecord,
  BroadcastSnapshot,
  BroadcastTargetMode,
  BroadcastTemplateItem,
  CbtHandoverPushResult,
  CbtMasterHandoverBundle,
  ChatFlagColor,
  ChatHistoryLearningSnapshot,
  CompetitionItem,
  DashboardSummary,
  ExternalAppBridgeConfig,
  ExternalDatabaseSnapshot,
  FinalistClosingFollowUpSnapshot,
  LabelsSnapshot,
  LeadFollowUpSnapshot,
  LegacyFollowUpConfig,
  LegacyFollowUpSnapshot,
  LegacyFollowUpStatus,
  ManualWaRegistrationRecord,
  ManualWaRegistrationsSnapshot,
  ManualWaRegistrationStatus,
  NotificationLogItem,
  OsnBidang,
  OsnOlympiadScheduleConfig,
  OsnStage,
  ParticipantConversationState,
  PracticeQuestionItem,
  RealWaSyncState,
  RegisteredParticipantAutomationSnapshot,
  SavedOsnContactsSnapshot,
  ScheduledRecurrence,
  ScoreReportItem,
  SimChatMetaSnapshot,
  StageReminderDispatchResult,
  StageReminderRound,
  StudyMaterialItem,
  SyncedGeneralInfoItem,
  WaAccountSessionSummary,
  WaAnalyticsSummary,
  WaMultiSessionSnapshot,
  WaQrState,
  WaWarmConfig,
  WaWarmSnapshot,
  WarmTargetItem,
  WorkflowExecutionLog,
} from '../core/osn-models';
import {FirebaseClient} from './firebase-client';

@Injectable({providedIn: 'root'})
export class OsnData {
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly firebase = inject(FirebaseClient);

  readonly summary = signal<DashboardSummary | null>(null);
  readonly loading = signal<boolean>(true);
  readonly error = signal<string | null>(null);
  readonly sseConnected = signal<boolean>(false);
  readonly activeBidangFilter = signal<OsnBidang | 'Semua'>('Semua');
  readonly activeBotQuestion = signal<PracticeQuestionItem | null>(null);
  readonly currentStreak = signal<number>(2);
  readonly selectedPhone = signal<string>('+62812-8891-4402');
  readonly botConfig = signal<BotConfigState>({
    botName: 'OSN Official Bot',
    botPhoneNumber: '+62 811-2026-051',
    gatewayConnected: false,
    autoReplyEnabled: true,
    dailyDigestTime: '19:00 WIB',
    autoNotifySchedule: true,
    activeCommands: ['/tanya', '/soal', '/jadwal', '/materi', '/peringkat', '/skor', '/bantuan'],
  });
  readonly statusBanner = signal<{type: 'success' | 'error'; text: string} | null>(
    null,
  );
  readonly waQr = signal<WaQrState>({
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    mode: 'baileys_md',
    pairedPhone: null,
    pairedName: null,
    errorMessage: null,
    updatedAt: '',
  });
  readonly qrRefreshing = signal<boolean>(false);
  readonly realWaState = signal<RealWaSyncState>({
    connected: false,
    selfJid: null,
    selfName: null,
    selfPhone: null,
    selfAvatarUrl: null,
    historySyncProgress: null,
    chats: [],
    messagesByJid: {},
    statuses: [],
    channels: [],
  });
  readonly selectedWaJid = signal<string | null>(null);
  readonly waChatManuallyClosed = signal<boolean>(false);
  readonly loadingOlderHistory = signal<boolean>(false);
  private activelyOpenedWaJid: string | null = null;
  private readonly localReadAtByJid = new Map<string, number>();
  readonly syncingChats = signal<boolean>(false);
  readonly unansweredSweepBusy = signal<boolean>(false);
  readonly waSessionsSnapshot = signal<WaMultiSessionSnapshot>({
    activeSessionId: 'default',
    connectedCount: 0,
    sessions: [],
    updatedAt: '',
  });
  readonly waSessionSwitching = signal<boolean>(false);
  readonly activeWaSession = computed((): WaAccountSessionSummary | null => {
    const snap = this.waSessionsSnapshot();
    return snap.sessions.find((s) => s.id === snap.activeSessionId) ?? snap.sessions[0] ?? null;
  });
  readonly analyticsSummary = signal<WaAnalyticsSummary | null>(null);
  readonly analyticsLoading = signal<boolean>(false);
  readonly warmSnapshot = signal<WaWarmSnapshot | null>(null);
  readonly warmBusy = signal<boolean>(false);
  readonly daemonStatus = signal<BackgroundDaemonStatus>({
    daemonActive: true,
    startedAt: '',
    uptimeSeconds: 0,
    waConnected: false,
    hasSavedSession: false,
    reconnectCount: 0,
    messagesProcessedInBackground: 0,
    lastActivityAt: null,
  });
  readonly cbtExportBundle = signal<CbtMasterHandoverBundle | null>(null);
  readonly chatLearningSnapshot = signal<ChatHistoryLearningSnapshot | null>(null);
  readonly cbtExportLoading = signal<boolean>(false);
  readonly cbtHandoverLoading = signal<boolean>(false);
  readonly cbtPdfDownloading = signal<boolean>(false);
  readonly chatLearningLoading = signal<boolean>(false);
  readonly workflowConfig = signal<BotAiWorkflowConfig>({
    sopVersion: 'lkp-prestasi-v12-kb-m1-m5',
    botPersonaName: 'Naura',
    botRoleTitle: 'Admin Pendamping Orang Tua & Peserta ATMA OSN 2026',
    organizationName: 'LKP PRESTASI NUSANTARA',
    targetAudience: 'Ayah/Bunda orang tua/wali murid (ramah untuk yang awam teknologi)',
    personaTone: 'sabar_hangat_humble',
    primaryLanguage: 'id',
    emojiUsage: 'ekspresif',
    systemInstruction:
      'Anda adalah Naura, admin CS pendamping manusia dari LKP PRESTASI NUSANTARA (ATMA OSN 2026 yang SUDAH TERKURASI RESMI oleh Puspresnas Kemendikbudristek). Kuasai penuh Master Knowledge Base Resmi Modul 01 s.d. Modul 05 (Pendaftaran & Tiket Final Rp 99.000/siswa/mapel, Dokumen Exclusive Puspresnas opsional Rp 199.000/siswa/mapel, Cek Lolos >=70 & Kurasi Juara + Kunci E-Sertifikat Final, Teknis CBT Tanpa Password/APK + Anti-Cheat + Simulasi 24/7, serta Perwakilan Sekolah PIC >20 siswa, E-Sertifikat 3 Babak, Tips Cetak A4, Solusi Drive HP & UU PDP No. 27/2022) sekaligus pelajari riwayat obrolan WA untuk pelayanan lebih personal. Saat lead baru masuk: perkenalkan diri sebagai Naura, tanya Ayah/Bunda siapa & domisili mana, tanya data Ananda, berikan Menu 1–9, bantu pendaftaran manual WA (otomatis label DAFTAR MANUAL WA) atau link https://ujiancbt.ai.studio/. Selalu sapa Ayah/Bunda, akhiri dengan mengajak hubungi Naura kembali, dan DILARANG membagikan waktu pengerjaan ujian (waktuDetik).',
    knowledgeBaseContext: OSN_CORE_KNOWLEDGE_SUMMARY,
    forbiddenTopics:
      'data waktu pengerjaan ujian siswa (waktuDetik / lama siswa mengerjakan), klaim palsu pasti diterima sekolah negeri tanpa seleksi, meminta PIN/OTP/Password mobile banking, rekening pribadi selain BCA 555-512-4926 A/N ATMA, link download langsung Dokumen Exclusive Puspresnas, memanggil nama kontak/profil WA selain Ayah/Bunda, mengarang ID/token/skor/jadwal/link Google Drive Bonus Closing jika status bukan AKTIF_LUNAS di https://ujiancbt.ai.studio/, kunci jawaban ujian aktif, SARA',
    fallbackReplyText:
      'Halo Ayah/Bunda ☺️ Perkenalkan, saya *Naura* dari layanan pendampingan *ATMA OSN 2026* (sudah terkurasi resmi Puspresnas).\n\nBoleh *Naura* tahu dengan Ayah/Bunda siapa dan sedang berdomisili di daerah mana saat ini? Untuk pendaftaran maupun masuk ruang ujian, Ayah/Bunda bisa akses portal resmi https://ujiancbt.ai.studio/ atau kirim data Ananda melalui chat WA agar *Naura* bantu daftar manual (otomatis terlabel *DAFTAR MANUAL WA*).\n\nApabila Ayah/Bunda ada yang perlu disampaikan atau perlu bantuan boleh hubungi Naura kembali ya Ayah/Bunda ☺️',
    registrationPortalUrl: 'https://ujiancbt.ai.studio/',
    finalRegistrationUrl: FINAL_TICKET_GATEKEEPING_FORM_URL,
    olympiadSchedule: {...DEFAULT_OLYMPIAD_SCHEDULE},
    oneStepAtATime: false,
    visualAssistanceEnabled: true,
    nonHallucinationGuard: true,
    frustrationDetectionEnabled: true,
    frustrationThreshold: 5,
    enableStateTracking: true,
    autoFollowupScheduleEnabled: false,
    autoLeadFollowUpEnabled: true,
    leadFollowUpDelaysMinutes: [90, 720, 1440, 2880],
    autoSaveFormattedContactsEnabled: true,
    autoRegistrationConfirmEnabled: true,
    autoSimulasiFollowUpEnabled: true,
    simulasiFollowUpDelaysMinutes: [120, 720, 1440],
    autoFinalistClosingFollowUpEnabled: true,
    finalistFollowUpDelaysMinutes: [...DEFAULT_FINALIST_FOLLOWUP_DELAYS_MINUTES],
    followupH2Template: '',
    followupDayHTemplate: '',
    closingFinalTemplate: '',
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
      'Terima kasih banyak sudah menghubungi {{nama_bot}} LKP Prestasi Nusantara ya Bunda/Ayah 🙏😊. Tim admin aktif pukul 07:00–21:00 WIB, pesan Bunda/Ayah tetap kami catat dan bantu balas dengan sepenuh hati ❤️✨.',
    replyInPrivate: true,
    replyInGroups: true,
    groupTriggerPrefixOnly: true,
    groupPrefix: '!osn',
    analyzeIncomingImages: true,
    autoDownloadMediaPreviews: true,
    welcomeMessageEnabled: true,
    welcomeMessageText:
      'Assalamu\'alaikum / Halo Bunda/Ayah! 🙏😊 Selamat datang di Pendampingan OSN LKP Prestasi Nusantara ✨🏆. Ada yang bisa kami bantu untuk pendaftaran atau cek data Ananda hari ini?',
    replyDelayMs: 0,
    contactFilterMode: 'all',
    contactFilterList: [],
    rules: [],
    updatedAt: '',
  });
  readonly workflowLogs = signal<WorkflowExecutionLog[]>([]);
  readonly participantStates = signal<ParticipantConversationState[]>([]);
  readonly externalBridge = signal<ExternalDatabaseSnapshot>({
    config: {
      enabled: true,
      targetAppId: '8a591da2-9b17-45c6-8274-ea1d5f924f88',
      targetAppStudioUrl: 'https://ujiancbt.ai.studio/',
      targetAppName: 'Dashboard Login CBT OSN (ATMA)',
      apiBaseUrl: 'https://ujiancbt.ai.studio',
      participantsEndpoint: '/api/admin/data',
      infoEndpoint: '/api/config/public',
      syncApiKey: '',
      inboundWebhookToken: '',
      autoSyncIntervalSeconds: 15,
      syncStatus: 'sinkronisasi',
      lastSyncAt: null,
      lastSyncMessage: null,
      lastSyncCount: 0,
      updatedAt: '',
    },
    participants: [],
    infoItems: [],
  });
  readonly externalSyncing = signal<boolean>(false);
  readonly labelsSnapshot = signal<LabelsSnapshot>({
    definitions: [],
    contacts: [],
    countsByLabel: {},
    updatedAt: '',
  });
  readonly labelsBusy = signal<boolean>(false);
  readonly automationSnapshot = signal<AutomationSnapshot>({
    autoReplyEnabled: true,
    autoReplyMode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules: [],
    schedules: [],
    updatedAt: '',
  });
  readonly automationBusy = signal<boolean>(false);
  readonly broadcastSnapshot = signal<BroadcastSnapshot>({
    templates: [],
    jobs: [],
    groups: [],
    updatedAt: '',
  });
  readonly broadcastBusy = signal<boolean>(false);
  readonly leadFollowUpSnapshot = signal<LeadFollowUpSnapshot>({
    enabled: true,
    activeCount: 0,
    registeredCount: 0,
    completedCount: 0,
    records: [],
    updatedAt: '',
  });
  readonly savedContactsSnapshot = signal<SavedOsnContactsSnapshot>({
    enabled: true,
    waConnected: false,
    totalSaved: 0,
    syncedToWaCount: 0,
    contacts: [],
    updatedAt: '',
  });
  readonly registeredAutomationSnapshot = signal<RegisteredParticipantAutomationSnapshot>({
    autoSaveContactsEnabled: true,
    autoConfirmEnabled: true,
    autoSimulasiFollowUpEnabled: true,
    totalValidRegistered: 0,
    confirmedCount: 0,
    pendingConfirmationCount: 0,
    pendingSimulasiCount: 0,
    completedSimulasiCount: 0,
    records: [],
    updatedAt: '',
  });
  readonly finalistFollowUpSnapshot = signal<FinalistClosingFollowUpSnapshot>({
    enabled: true,
    formUrl: FINAL_TICKET_GATEKEEPING_FORM_URL,
    totalPassedPenyisihan: 0,
    pendingClosingCount: 0,
    closedFinalCount: 0,
    completedFinalCount: 0,
    totalFollowUpsSent: 0,
    records: [],
    updatedAt: '',
  });
  readonly finalistFollowUpBusy = signal<boolean>(false);
  readonly legacyFollowUpSnapshot = signal<LegacyFollowUpSnapshot | null>(null);
  readonly legacyFollowUpBusy = signal<boolean>(false);
  readonly manualRegistrationsSnapshot = signal<ManualWaRegistrationsSnapshot>({
    totalCount: 0,
    baruCount: 0,
    diprosesCount: 0,
    terdaftarCount: 0,
    records: [],
    updatedAt: '',
  });
  readonly manualRegistrationsBusy = signal<boolean>(false);

  readonly filteredLeaderboard = computed(() => {
    const data = this.summary();
    if (!data) return [];
    return buildRankedLeaderboard(data.scores, this.activeBidangFilter());
  });

  readonly conversations = computed(() => {
    const data = this.summary();
    if (!data) return [];
    const base = groupBotConversations(data.botMessages, data.leaderboard, data.simChatMeta);
    const labelContacts = this.labelsSnapshot().contacts;
    if (labelContacts.length === 0) return base;
    return base.map((conv) => {
      const digits = conv.phoneNumber.replace(/\D/g, '').replace(/^0/, '62');
      const matched = labelContacts.find(
        (c) =>
          (digits.length >= 7 && (c.phoneDigits === digits || c.key === digits)) ||
          c.jid === conv.phoneNumber,
      );
      return matched ? {...conv, labels: matched.labels} : conv;
    });
  });

  private eventSource: EventSource | null = null;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      void this.loadSummary();
      void this.loadWaSessions();
      void this.loadWaQr();
      void this.loadRealWaState();
      void this.loadWorkflowConfig();
      void this.loadDaemonStatus();
      void this.loadExternalBridge();
      void this.loadAnalytics();
      void this.loadWarmSnapshot();
      void this.loadLabels();
      void this.loadAutomation();
      void this.loadBroadcasts();
      void this.loadLeadFollowUps();
      void this.loadRegisteredAutomation();
      void this.loadFinalistFollowUps();
      void this.loadLegacyFollowUp();
      void this.loadManualRegistrations();
      this.connectSse();
      setInterval(() => {
        void this.loadDaemonStatus();
      }, 30000);
      if (window.location.search.includes('autostart=1')) {
        void this.updateBotConfig({gatewayConnected: true});
      }
    }
  }

  showBanner(type: 'success' | 'error', text: string): void {
    this.statusBanner.set({type, text});
    setTimeout(() => {
      if (this.statusBanner()?.text === text) {
        this.statusBanner.set(null);
      }
    }, 5000);
  }

  private getAuthHeaders(): HttpHeaders {
    const tok = this.firebase.idToken();
    return tok
      ? new HttpHeaders({Authorization: `Bearer ${tok}`})
      : new HttpHeaders();
  }

  private getWorkspaceHeaders(): HttpHeaders {
    const tok = this.firebase.workspaceToken();
    if (!tok) {
      throw new Error(
        'Silakan masuk dengan Google terlebih dahulu untuk mengakses Google Workspace.',
      );
    }
    return new HttpHeaders({Authorization: `Bearer ${tok}`});
  }

  async loadSummary(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const data = await firstValueFrom(
        this.http.get<DashboardSummary>('/api/osn/summary'),
      );
      this.summary.set(data);
      if (data.botConfig) {
        this.botConfig.set(data.botConfig);
      }
      const convs = groupBotConversations(
        data.botMessages,
        data.leaderboard,
        data.simChatMeta,
      );
      if (
        !this.waChatManuallyClosed() &&
        convs.length > 0 &&
        !convs.some((c) => c.phoneNumber === this.selectedPhone())
      ) {
        this.selectedPhone.set(convs[0].phoneNumber);
      }
      if (!this.activeBotQuestion() && data.questions.length > 0) {
        this.activeBotQuestion.set(data.questions[0]);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memuat data dashboard OSN.';
      this.error.set(msg);
    } finally {
      this.loading.set(false);
    }
  }

  private connectSse(): void {
    if (typeof EventSource === 'undefined') return;
    this.eventSource = new EventSource('/api/stream/events');

    this.eventSource.addEventListener('connected', () => {
      this.sseConnected.set(true);
    });

    this.eventSource.addEventListener('score_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          report: ScoreReportItem;
          notification: NotificationLogItem;
          leaderboard: DashboardSummary['leaderboard'];
          stats: DashboardSummary['stats'];
        };
        this.summary.update((prev) => {
          if (!prev) return prev;
          const alreadyExists = prev.scores.some((s) => s.id === parsed.report.id);
          const nextScores = alreadyExists
            ? prev.scores
            : [parsed.report, ...prev.scores];
          const notifExists = prev.notifications.some(
            (n) => n.id === parsed.notification.id,
          );
          const nextNotifs = notifExists
            ? prev.notifications
            : [parsed.notification, ...prev.notifications];
          return {
            ...prev,
            scores: nextScores,
            notifications: nextNotifs,
            leaderboard: parsed.leaderboard,
            stats: parsed.stats,
          };
        });
      } catch {
        void this.loadSummary();
      }
    });

    this.eventSource.addEventListener('bot_message', () => {
      void this.loadSummary();
    });

    this.eventSource.addEventListener('schedule_updated', () => {
      void this.loadSummary();
    });

    this.eventSource.addEventListener('schedule_deleted', () => {
      void this.loadSummary();
    });

    this.eventSource.addEventListener('notification_dispatched', () => {
      void this.loadSummary();
    });

    this.eventSource.addEventListener('material_added', () => {
      void this.loadSummary();
    });

    this.eventSource.addEventListener('bot_config_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {botConfig?: BotConfigState};
        if (parsed.botConfig) {
          this.botConfig.set(parsed.botConfig);
        }
      } catch {
        // ignore parse errors
      }
    });

    this.eventSource.addEventListener('wa_sessions_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: WaMultiSessionSnapshot};
        if (parsed.snapshot) {
          const prevActive = this.waSessionsSnapshot().activeSessionId;
          this.waSessionsSnapshot.set(parsed.snapshot);
          if (prevActive !== parsed.snapshot.activeSessionId) {
            void this.loadWaQr();
            void this.loadRealWaState();
          }
        }
      } catch {
        void this.loadWaSessions();
      }
    });

    this.eventSource.addEventListener('wa_qr_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {sessionId?: string; waQr?: WaQrState};
        if (parsed.waQr) {
          const targetSid = parsed.sessionId || parsed.waQr.sessionId || 'default';
          const currentActive = this.waSessionsSnapshot().activeSessionId || 'default';
          if (targetSid !== currentActive) return;
          this.waQr.set(parsed.waQr);
          if (parsed.waQr.status === 'connected') {
            void this.loadSummary();
            void this.loadRealWaState();
            void this.loadWaSessions();
          }
        }
      } catch {
        // ignore parse errors
      }
    });

    this.eventSource.addEventListener('wa_chats_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {sessionId?: string};
        const currentActive = this.waSessionsSnapshot().activeSessionId || 'default';
        if (parsed.sessionId && parsed.sessionId !== currentActive) {
          return;
        }
      } catch {
        // reload active state safely
      }
      void this.loadRealWaState();
      void this.loadDaemonStatus();
    });

    this.eventSource.addEventListener('workflow_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          workflow?: BotAiWorkflowConfig;
          logs?: WorkflowExecutionLog[];
        };
        if (parsed.workflow) {
          this.workflowConfig.set(parsed.workflow);
        }
        if (parsed.logs) {
          this.workflowLogs.set(parsed.logs);
        }
        void this.loadDaemonStatus();
      } catch {
        // ignore parse errors
      }
    });

    this.eventSource.addEventListener('participant_states_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          states?: ParticipantConversationState[];
        };
        if (parsed.states) {
          this.participantStates.set(parsed.states);
        }
      } catch {
        // ignore parse errors
      }
    });

    this.eventSource.addEventListener('external_db_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          snapshot?: ExternalDatabaseSnapshot;
        };
        if (parsed.snapshot) {
          this.externalBridge.set(parsed.snapshot);
        }
      } catch {
        // ignore parse errors
      }
    });

    this.eventSource.addEventListener('analytics_updated', () => {
      void this.loadAnalytics();
    });

    this.eventSource.addEventListener('warming_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: WaWarmSnapshot};
        if (parsed.snapshot) {
          this.warmSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadWarmSnapshot();
      }
    });

    this.eventSource.addEventListener('sim_chat_meta_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {
          simChatMeta?: SimChatMetaSnapshot;
          deletedPhone?: string;
        };
        this.applySimChatMetaUpdate(parsed.simChatMeta, parsed.deletedPhone);
      } catch {
        void this.loadSummary();
      }
    });

    this.eventSource.addEventListener('labels_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: LabelsSnapshot};
        if (parsed.snapshot) {
          this.labelsSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadLabels();
      }
    });

    this.eventSource.addEventListener('automation_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: AutomationSnapshot};
        if (parsed.snapshot) {
          this.automationSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadAutomation();
      }
    });

    this.eventSource.addEventListener('broadcast_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: BroadcastSnapshot};
        if (parsed.snapshot) {
          const prevGroups = this.broadcastSnapshot().groups;
          this.broadcastSnapshot.set({
            ...parsed.snapshot,
            groups: parsed.snapshot.groups?.length ? parsed.snapshot.groups : prevGroups,
          });
        }
      } catch {
        void this.loadBroadcasts();
      }
    });

    this.eventSource.addEventListener('lead_followups_updated', () => {
      void this.loadLeadFollowUps();
    });

    this.eventSource.addEventListener('saved_contacts_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: SavedOsnContactsSnapshot};
        if (parsed.snapshot) {
          this.savedContactsSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadRegisteredAutomation();
      }
    });

    this.eventSource.addEventListener('registered_automation_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: RegisteredParticipantAutomationSnapshot};
        if (parsed.snapshot) {
          this.registeredAutomationSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadRegisteredAutomation();
      }
    });

    this.eventSource.addEventListener('finalist_followup_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: FinalistClosingFollowUpSnapshot};
        if (parsed.snapshot) {
          this.finalistFollowUpSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadFinalistFollowUps();
      }
    });

    this.eventSource.addEventListener('legacy_followup_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: LegacyFollowUpSnapshot};
        if (parsed.snapshot) {
          this.legacyFollowUpSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadLegacyFollowUp();
      }
    });

    this.eventSource.addEventListener('manual_registrations_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {snapshot?: ManualWaRegistrationsSnapshot};
        if (parsed.snapshot) {
          this.manualRegistrationsSnapshot.set(parsed.snapshot);
        }
      } catch {
        void this.loadManualRegistrations();
      }
    });

    this.eventSource.onerror = () => {
      this.sseConnected.set(false);
    };
  }

  closeOpenConversation(): void {
    this.waChatManuallyClosed.set(true);
    this.activelyOpenedWaJid = null;
    this.selectedWaJid.set(null);
    this.selectedPhone.set('');
  }

  private applyRealWaState(state: RealWaSyncState): void {
    const activeJid =
      !this.waChatManuallyClosed() &&
      this.activelyOpenedWaJid &&
      this.selectedWaJid() === this.activelyOpenedWaJid
        ? this.activelyOpenedWaJid
        : null;

    let shouldSyncActiveRead = false;
    const now = Date.now();
    const cleanedChats = state.chats.map((chat) => {
      if (activeJid && chat.jid === activeJid && chat.unreadCount > 0) {
        shouldSyncActiveRead = true;
        this.localReadAtByJid.set(chat.jid, Math.max(now, chat.lastTimestamp));
        return {...chat, unreadCount: 0};
      }
      const guardedAt = this.localReadAtByJid.get(chat.jid) ?? 0;
      if (guardedAt > 0 && chat.unreadCount > 0 && chat.lastTimestamp <= guardedAt) {
        return {...chat, unreadCount: 0};
      }
      return chat;
    });

    this.realWaState.set({...state, chats: cleanedChats});

    if (shouldSyncActiveRead && activeJid) {
      void firstValueFrom(
        this.http.post<{realWa?: RealWaSyncState}>('/api/bot/wa-chats/read', {
          jid: activeJid,
        }),
      ).catch(() => undefined);
    }
  }

  async markRealWaChatRead(jid: string): Promise<void> {
    if (!jid) return;
    this.activelyOpenedWaJid = jid;
    const current = this.realWaState();
    const targetChat = current.chats.find((c) => c.jid === jid);
    const guardTs = Math.max(Date.now(), targetChat?.lastTimestamp ?? 0);
    this.localReadAtByJid.set(jid, guardTs);

    const updatedChats = clearChatUnreadOptimistically(current.chats, jid);
    if (updatedChats !== current.chats) {
      this.realWaState.set({...current, chats: updatedChats});
    }

    try {
      const res = await firstValueFrom(
        this.http.post<{realWa?: RealWaSyncState}>('/api/bot/wa-chats/read', {jid}),
      );
      if (res.realWa) {
        this.applyRealWaState(res.realWa);
      }
    } catch {
      // keep optimistic UI cleared even if offline/transient network glitch
    }
  }

  async loadDaemonStatus(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{daemon: BackgroundDaemonStatus}>('/api/bot/daemon-status'),
      );
      if (res.daemon) {
        this.daemonStatus.set(res.daemon);
      }
    } catch {
      // ignore transient daemon status errors
    }
  }

  async loadRealWaState(): Promise<RealWaSyncState | null> {
    try {
      const state = await firstValueFrom(
        this.http.get<RealWaSyncState>('/api/bot/wa-state'),
      );
      this.applyRealWaState(state);
      if (state.connected && state.chats.length > 0 && !this.waChatManuallyClosed()) {
        const currentJid = this.selectedWaJid();
        if (!currentJid || !state.chats.some((c) => c.jid === currentJid)) {
          this.selectedWaJid.set(state.chats[0].jid);
        }
      }
      return state;
    } catch {
      return null;
    }
  }

  async syncAllWaAvatarsAndChats(): Promise<RealWaSyncState | null> {
    this.syncingChats.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{state: RealWaSyncState}>('/api/bot/wa-sync', {}),
      );
      if (res.state) {
        this.applyRealWaState(res.state);
      }
      this.showBanner('success', 'Daftar chat & foto profil WhatsApp berhasil disinkronkan ulang.');
      return res.state ?? null;
    } catch {
      return null;
    } finally {
      this.syncingChats.set(false);
    }
  }

  async sendRealWaMessage(jid: string, text: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-send', {
        jid,
        text,
      }),
    );
    if (res.state) {
      this.applyRealWaState(res.state);
    }
  }

  async sendRealWaMedia(payload: {
    jid: string;
    dataUrl: string;
    fileName?: string;
    caption?: string;
  }): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-send-media', payload),
    );
    if (res.state) {
      this.applyRealWaState(res.state);
    }
  }

  async postWaStatus(payload: {
    text?: string;
    dataUrl?: string;
    caption?: string;
  }): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-status', payload),
    );
    if (res.state) {
      this.applyRealWaState(res.state);
    }
    this.showBanner('success', 'Status WhatsApp berhasil diterbitkan.');
  }

  async joinWaChannel(invite: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-channel/join', {invite}),
    );
    if (res.state) {
      this.applyRealWaState(res.state);
    }
    this.showBanner('success', 'Berhasil mengikuti Saluran WhatsApp.');
  }

  async createWaChannel(payload: {name: string; description?: string}): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-channel/create', payload),
    );
    if (res.state) {
      this.applyRealWaState(res.state);
    }
    this.showBanner('success', `Saluran "${payload.name}" berhasil dibuat.`);
  }

  async sendWaChannelMessage(payload: {channelJid: string; text: string}): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-channel/send', payload),
    );
    if (res.state) {
      this.applyRealWaState(res.state);
    }
  }

  async loadAnalytics(): Promise<void> {
    this.analyticsLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{analytics: WaAnalyticsSummary}>('/api/bot/analytics'),
      );
      if (res.analytics) {
        this.analyticsSummary.set(res.analytics);
      }
    } catch {
      // ignore transient analytics fetch errors
    } finally {
      this.analyticsLoading.set(false);
    }
  }

  async loadOlderWaHistory(jid: string): Promise<void> {
    this.loadingOlderHistory.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{requested: boolean; state: RealWaSyncState}>(
          '/api/bot/wa-history',
          {jid},
        ),
      );
      if (res.state) {
        this.applyRealWaState(res.state);
      }
      setTimeout(() => {
        void this.loadRealWaState();
      }, 1400);
    } finally {
      this.loadingOlderHistory.set(false);
    }
  }

  private extractErrorMessage(err: unknown, fallback: string): string {
    const e = err as {error?: {error?: string}; message?: string};
    return e?.error?.error || e?.message || fallback;
  }

  private applySimChatMetaUpdate(
    simChatMeta?: SimChatMetaSnapshot,
    deletedPhone?: string,
  ): void {
    this.summary.update((prev) => {
      if (!prev) return prev;
      const nextMessages = prev.botMessages
        .filter((m) => !deletedPhone || m.phoneNumber !== deletedPhone)
        .map((m) => {
          if (!simChatMeta) return m;
          const phonePins = simChatMeta.pinnedMessageIdsByPhone[m.phoneNumber] ?? {};
          const pinnedAt = phonePins[String(m.id)] ?? null;
          return {
            ...m,
            isPinned: pinnedAt !== null,
            pinnedAt,
          };
        });
      return {
        ...prev,
        botMessages: nextMessages,
        simChatMeta: simChatMeta ?? prev.simChatMeta,
      };
    });

    if (deletedPhone && this.selectedPhone() === deletedPhone) {
      const remaining = this.conversations().filter(
        (c) => c.phoneNumber !== deletedPhone && !c.isArchived,
      );
      this.selectedPhone.set(remaining[0]?.phoneNumber ?? '');
    }
  }

  async togglePinChat(
    targetId: string,
    pinned: boolean,
    isRealWa: boolean,
  ): Promise<boolean> {
    try {
      if (isRealWa) {
        const res = await firstValueFrom(
          this.http.post<{realWa: RealWaSyncState}>('/api/bot/wa-chats/pin', {
            jid: targetId,
            pinned,
          }),
        );
        if (res.realWa) {
          this.applyRealWaState(res.realWa);
        }
      } else {
        const res = await firstValueFrom(
          this.http.post<{simChatMeta: SimChatMetaSnapshot}>('/api/bot/sim-chats/pin', {
            phoneNumber: targetId,
            pinned,
          }),
        );
        this.applySimChatMetaUpdate(res.simChatMeta);
      }
      this.showBanner(
        'success',
        pinned ? 'Chat berhasil disematkan ke atas.' : 'Sematkan chat dilepas.',
      );
      return true;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Maksimal 5 chat yang dapat disematkan.'),
      );
      return false;
    }
  }

  async toggleArchiveChat(
    targetId: string,
    archived: boolean,
    isRealWa: boolean,
  ): Promise<boolean> {
    try {
      if (isRealWa) {
        const res = await firstValueFrom(
          this.http.post<{realWa: RealWaSyncState}>('/api/bot/wa-chats/archive', {
            jid: targetId,
            archived,
          }),
        );
        if (res.realWa) {
          this.applyRealWaState(res.realWa);
        }
      } else {
        const res = await firstValueFrom(
          this.http.post<{simChatMeta: SimChatMetaSnapshot}>('/api/bot/sim-chats/archive', {
            phoneNumber: targetId,
            archived,
          }),
        );
        this.applySimChatMetaUpdate(res.simChatMeta);
      }
      this.showBanner(
        'success',
        archived
          ? 'Pesan & chat berhasil diarsipkan.'
          : 'Chat dikembalikan dari arsip.',
      );
      return true;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal mengubah status arsip chat.'),
      );
      return false;
    }
  }

  async deleteChat(targetId: string, isRealWa: boolean): Promise<boolean> {
    try {
      if (isRealWa) {
        const res = await firstValueFrom(
          this.http.post<{realWa: RealWaSyncState}>('/api/bot/wa-chats/delete', {
            jid: targetId,
          }),
        );
        if (res.realWa) {
          this.localReadAtByJid.delete(targetId);
          this.applyRealWaState(res.realWa);
          if (this.selectedWaJid() === targetId) {
            const nextChat = res.realWa.chats.find((c) => !c.isArchived);
            this.selectedWaJid.set(nextChat?.jid ?? null);
          }
        }
      } else {
        const res = await firstValueFrom(
          this.http.post<{simChatMeta: SimChatMetaSnapshot}>('/api/bot/sim-chats/delete', {
            phoneNumber: targetId,
          }),
        );
        this.applySimChatMetaUpdate(res.simChatMeta, targetId);
      }
      this.showBanner('success', 'Chat dan riwayat pesan berhasil dihapus.');
      return true;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal menghapus chat.'),
      );
      return false;
    }
  }

  async togglePinMessage(
    targetId: string,
    messageId: string | number,
    pinned: boolean,
    isRealWa: boolean,
  ): Promise<boolean> {
    try {
      if (isRealWa) {
        const res = await firstValueFrom(
          this.http.post<{realWa: RealWaSyncState}>('/api/bot/wa-messages/pin', {
            jid: targetId,
            messageId: String(messageId),
            pinned,
          }),
        );
        if (res.realWa) {
          this.applyRealWaState(res.realWa);
        }
      } else {
        const res = await firstValueFrom(
          this.http.post<{simChatMeta: SimChatMetaSnapshot}>('/api/bot/sim-messages/pin', {
            phoneNumber: targetId,
            messageId: Number(messageId),
            pinned,
          }),
        );
        this.applySimChatMetaUpdate(res.simChatMeta);
      }
      this.showBanner(
        'success',
        pinned ? 'Pesan disematkan di ruang chat.' : 'Sematan pesan dilepas.',
      );
      return true;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Maksimal 5 pesan disematkan per percakapan.'),
      );
      return false;
    }
  }

  async setChatAttentionFlag(
    targetId: string,
    color: ChatFlagColor,
    isRealWa: boolean,
    reason?: string,
  ): Promise<boolean> {
    try {
      if (isRealWa) {
        const res = await firstValueFrom(
          this.http.post<{realWa?: RealWaSyncState}>('/api/bot/wa-chats/flag', {
            jid: targetId,
            color,
            reason,
          }),
        );
        if (res.realWa) {
          this.applyRealWaState(res.realWa);
        }
      } else {
        const res = await firstValueFrom(
          this.http.post<{simChatMeta?: SimChatMetaSnapshot}>('/api/bot/sim-chats/flag', {
            phoneNumber: targetId,
            color,
            reason,
          }),
        );
        this.applySimChatMetaUpdate(res.simChatMeta);
      }
      const msg =
        color === 'red'
          ? 'Chat ditandai MERAH (komplain / butuh penanganan admin).'
          : color === 'yellow'
            ? 'Chat ditandai KUNING (perlu pengecekan admin).'
            : 'Penandaan perhatian chat telah diselesaikan.';
      this.showBanner('success', msg);
      return true;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal memperbarui penandaan warna chat.'),
      );
      return false;
    }
  }

  async triggerReplyUnansweredChats(
    maxChats = 5,
    dryRun = false,
  ): Promise<{pendingCount: number; enqueuedCount: number; jids: string[]} | null> {
    this.unansweredSweepBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          pendingCount: number;
          enqueuedCount: number;
          jids: string[];
          skippedReason?: string;
        }>('/api/bot/wa-chats/reply-unanswered', {maxChats, dryRun}),
      );
      if (res.enqueuedCount > 0) {
        this.showBanner(
          'success',
          `Membalas ${res.enqueuedCount} chat belum terbalas secara bertahap dengan jeda aman 1-5 detik.`,
        );
        setTimeout(() => {
          void this.loadRealWaState();
        }, 2500);
      } else if (res.skippedReason) {
        this.showBanner('error', res.skippedReason);
      } else {
        this.showBanner('success', 'Semua chat masuk terbaru sudah terbalas.');
      }
      return {
        pendingCount: res.pendingCount ?? 0,
        enqueuedCount: res.enqueuedCount ?? 0,
        jids: res.jids ?? [],
      };
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal memproses chat yang belum terbalas.'),
      );
      return null;
    } finally {
      this.unansweredSweepBusy.set(false);
    }
  }

  async loadWorkflowConfig(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{
          workflow: BotAiWorkflowConfig;
          logs: WorkflowExecutionLog[];
          participantStates?: ParticipantConversationState[];
        }>('/api/bot/workflow'),
      );
      if (res.workflow) {
        this.workflowConfig.set(res.workflow);
      }
      if (res.logs) {
        this.workflowLogs.set(res.logs);
      }
      if (res.participantStates) {
        this.participantStates.set(res.participantStates);
      }
    } catch {
      // ignore initial workflow load failure
    }
  }

  async updateWorkflowConfig(
    patch: Partial<BotAiWorkflowConfig>,
  ): Promise<BotAiWorkflowConfig> {
    const res = await firstValueFrom(
      this.http.patch<{
        workflow: BotAiWorkflowConfig;
        logs: WorkflowExecutionLog[];
        participantStates?: ParticipantConversationState[];
      }>('/api/bot/workflow', patch),
    );
    this.workflowConfig.set(res.workflow);
    this.workflowLogs.set(res.logs);
    if (res.participantStates) {
      this.participantStates.set(res.participantStates);
    }
    this.showBanner('success', 'Pengaturan Workflow & Persona SOP disimpan.');
    return res.workflow;
  }

  async clearParticipantState(jidOrPhone: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{states: ParticipantConversationState[]}>(
        `/api/bot/participant-states/${encodeURIComponent(jidOrPhone)}`,
      ),
    );
    if (res.states) {
      this.participantStates.set(res.states);
    }
    this.showBanner('success', 'Memori State Tracking peserta direset.');
  }

  async dispatchFollowupBroadcast(payload: {
    stage: 'h2' | 'dayh' | 'closing_final';
    targetJidOrPhone?: string;
  }): Promise<{sentCount: number; previewMessage: string; deliveredViaWa: boolean}> {
    const res = await firstValueFrom(
      this.http.post<{sentCount: number; previewMessage: string; deliveredViaWa: boolean}>(
        '/api/bot/followup-broadcast',
        payload,
      ),
    );
    await this.loadWorkflowConfig();
    this.showBanner(
      'success',
      `Follow-up ${payload.stage.toUpperCase()} diproses untuk ${res.sentCount} kontak.`,
    );
    return res;
  }

  async saveWorkflowRule(
    rule: Omit<BotWorkflowRule, 'id' | 'hitCount'> & {id?: string},
  ): Promise<BotAiWorkflowConfig> {
    const res = await firstValueFrom(
      this.http.post<{workflow: BotAiWorkflowConfig; logs: WorkflowExecutionLog[]}>(
        '/api/bot/workflow/rules',
        rule,
      ),
    );
    this.workflowConfig.set(res.workflow);
    this.workflowLogs.set(res.logs);
    this.showBanner('success', `Aturan workflow "${rule.name}" berhasil disimpan.`);
    return res.workflow;
  }

  async toggleWorkflowRule(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{workflow: BotAiWorkflowConfig; logs: WorkflowExecutionLog[]}>(
        `/api/bot/workflow/rules/${encodeURIComponent(id)}/toggle`,
        {},
      ),
    );
    this.workflowConfig.set(res.workflow);
    this.workflowLogs.set(res.logs);
  }

  async deleteWorkflowRule(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{workflow: BotAiWorkflowConfig; logs: WorkflowExecutionLog[]}>(
        `/api/bot/workflow/rules/${encodeURIComponent(id)}`,
      ),
    );
    this.workflowConfig.set(res.workflow);
    this.workflowLogs.set(res.logs);
    this.showBanner('success', 'Aturan workflow dihapus.');
  }

  async testWorkflowSandbox(payload: {
    text: string;
    isGroup: boolean;
    hasImage: boolean;
    jidOrPhone: string;
    senderName?: string;
  }): Promise<{
    allowed: boolean;
    blockReason: string | null;
    matchedRule: BotWorkflowRule | null;
    replyPreview: string | null;
    modelUsed: string | null;
    handoffTriggered?: boolean;
    outsideHoursTriggered?: boolean;
    participantState?: ParticipantConversationState;
  }> {
    const res = await firstValueFrom(
      this.http.post<{
        allowed: boolean;
        blockReason: string | null;
        matchedRule: BotWorkflowRule | null;
        replyPreview: string | null;
        modelUsed: string | null;
        handoffTriggered?: boolean;
        outsideHoursTriggered?: boolean;
        participantState?: ParticipantConversationState;
      }>('/api/bot/workflow/test', payload),
    );
    await this.loadWorkflowConfig();
    return res;
  }

  async loadWaQr(): Promise<WaQrState | null> {
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{waQr: WaQrState}>('/api/bot/qr'),
      );
      this.waQr.set(res.waQr);
      return res.waQr;
    } catch {
      return null;
    } finally {
      this.qrRefreshing.set(false);
    }
  }

  async refreshWaQr(): Promise<WaQrState | null> {
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{waQr: WaQrState}>('/api/bot/qr/refresh', {}),
      );
      this.waQr.set(res.waQr);
      return res.waQr;
    } catch {
      return null;
    } finally {
      this.qrRefreshing.set(false);
    }
  }

  async requestWaPairingCode(phoneNumber: string): Promise<WaQrState> {
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{waQr: WaQrState}>('/api/bot/pair-code', {phoneNumber}),
      );
      this.waQr.set(res.waQr);
      this.showBanner('success', 'Kode tautan 8-digit siap! Masukkan di WhatsApp ponsel Anda.');
      return res.waQr;
    } finally {
      this.qrRefreshing.set(false);
    }
  }

  async loadWaSessions(): Promise<WaMultiSessionSnapshot | null> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: WaMultiSessionSnapshot}>('/api/bot/wa-sessions'),
      );
      if (res.snapshot) {
        this.waSessionsSnapshot.set(res.snapshot);
        return res.snapshot;
      }
      return null;
    } catch {
      return null;
    }
  }

  private applySessionSwitchResult(res: {
    snapshot: WaMultiSessionSnapshot;
    waQr: WaQrState;
    realWa: RealWaSyncState;
    botConfig?: BotConfigState;
  }): void {
    this.waSessionsSnapshot.set(res.snapshot);
    if (res.botConfig) {
      this.botConfig.set(res.botConfig);
    }
    this.waQr.set(res.waQr);
    this.activelyOpenedWaJid = null;
    this.localReadAtByJid.clear();
    this.applyRealWaState(res.realWa);
    if (res.realWa.connected && res.realWa.chats.length > 0 && !this.waChatManuallyClosed()) {
      this.selectedWaJid.set(res.realWa.chats[0].jid);
    } else {
      this.selectedWaJid.set(null);
    }
  }

  async createWaSession(label?: string): Promise<WaMultiSessionSnapshot> {
    this.waSessionSwitching.set(true);
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          snapshot: WaMultiSessionSnapshot;
          waQr: WaQrState;
          realWa: RealWaSyncState;
          botConfig: BotConfigState;
        }>('/api/bot/wa-sessions', {
          ...(label?.trim() ? {label: label.trim()} : {}),
          switchToNew: true,
        }),
      );
      this.applySessionSwitchResult(res);
      const created = res.snapshot.sessions.find((s) => s.id === res.snapshot.activeSessionId);
      this.showBanner(
        'success',
        `Slot akun "${created?.label || 'Baru'}" dibuat. Silakan scan barcode QR untuk login.`,
      );
      return res.snapshot;
    } finally {
      this.waSessionSwitching.set(false);
      this.qrRefreshing.set(false);
    }
  }

  async switchWaSession(sessionId: string): Promise<WaMultiSessionSnapshot> {
    this.waSessionSwitching.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          snapshot: WaMultiSessionSnapshot;
          waQr: WaQrState;
          realWa: RealWaSyncState;
          botConfig: BotConfigState;
        }>(`/api/bot/wa-sessions/${encodeURIComponent(sessionId)}/switch`, {}),
      );
      this.applySessionSwitchResult(res);
      void this.loadBroadcasts();
      void this.loadAnalytics();
      return res.snapshot;
    } finally {
      this.waSessionSwitching.set(false);
    }
  }

  async renameWaSession(sessionId: string, label: string): Promise<WaMultiSessionSnapshot> {
    const res = await firstValueFrom(
      this.http.patch<{snapshot: WaMultiSessionSnapshot; botConfig?: BotConfigState}>(
        `/api/bot/wa-sessions/${encodeURIComponent(sessionId)}`,
        {label},
      ),
    );
    this.waSessionsSnapshot.set(res.snapshot);
    if (res.botConfig) {
      this.botConfig.set(res.botConfig);
    }
    this.showBanner('success', `Nama akun WhatsApp diubah menjadi "${label}".`);
    return res.snapshot;
  }

  async removeWaSession(sessionId: string, logoutOnly = false): Promise<WaMultiSessionSnapshot> {
    this.waSessionSwitching.set(true);
    try {
      const res = await firstValueFrom(
        this.http.delete<{
          snapshot: WaMultiSessionSnapshot;
          waQr: WaQrState;
          realWa: RealWaSyncState;
          botConfig: BotConfigState;
        }>(
          `/api/bot/wa-sessions/${encodeURIComponent(sessionId)}${logoutOnly ? '?logoutOnly=1' : ''}`,
        ),
      );
      this.applySessionSwitchResult(res);
      this.showBanner(
        'success',
        logoutOnly
          ? 'Akun WhatsApp keluar dari sesi. Silakan scan QR baru.'
          : 'Sesi akun WhatsApp berhasil dihapus.',
      );
      return res.snapshot;
    } finally {
      this.waSessionSwitching.set(false);
    }
  }

  async logoutAndDeleteAllWaSessions(): Promise<WaMultiSessionSnapshot> {
    this.waSessionSwitching.set(true);
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          snapshot: WaMultiSessionSnapshot;
          waQr: WaQrState;
          realWa: RealWaSyncState;
          botConfig: BotConfigState;
          deletedCount: number;
        }>('/api/bot/wa-sessions/logout-all', {}),
      );
      this.applySessionSwitchResult(res);
      this.showBanner(
        'success',
        'Semua sesi WhatsApp berhasil di-logout dan kredensial lama telah dihapus bersih.',
      );
      return res.snapshot;
    } finally {
      this.waSessionSwitching.set(false);
      this.qrRefreshing.set(false);
    }
  }

  async disconnectWaGateway(sessionId?: string): Promise<void> {
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          botConfig: BotConfigState;
          waQr: WaQrState;
          snapshot?: WaMultiSessionSnapshot;
        }>('/api/bot/disconnect', sessionId ? {sessionId} : {}),
      );
      this.botConfig.set(res.botConfig);
      this.waQr.set(res.waQr);
      if (res.snapshot) {
        this.waSessionsSnapshot.set(res.snapshot);
      } else {
        void this.loadWaSessions();
      }
      this.realWaState.set({
        connected: false,
        selfJid: null,
        selfName: null,
        selfPhone: null,
        selfAvatarUrl: null,
        historySyncProgress: null,
        chats: [],
        messagesByJid: {},
        statuses: [],
        channels: [],
      });
      this.selectedWaJid.set(null);
      this.showBanner('success', 'Tautan WhatsApp diputus. Silakan scan barcode QR baru.');
    } finally {
      this.qrRefreshing.set(false);
    }
  }

  async updateBotConfig(patch: Partial<BotConfigState>): Promise<BotConfigState> {
    const res = await firstValueFrom(
      this.http.patch<{botConfig: BotConfigState}>('/api/bot/config', patch),
    );
    this.botConfig.set(res.botConfig);
    this.showBanner('success', 'Konfigurasi Bot WhatsApp OSN diperbarui.');
    return res.botConfig;
  }

  async sendBotBroadcast(payload: {
    title: string;
    messageText: string;
    bidang?: OsnBidang;
  }): Promise<void> {
    await firstValueFrom(this.http.post('/api/bot/broadcast', payload));
    this.selectedPhone.set('+62811-2026-0000');
    await this.loadSummary();
    this.showBanner('success', 'Broadcast WhatsApp massal berhasil dikirim ke peserta aktif.');
  }

  async sendBotMessage(payload: {
    bidang: OsnBidang;
    messageText: string;
    phoneNumber: string;
    participantName: string;
    school: string;
    mode?: 'participant' | 'admin_reply';
  }): Promise<{
    userMessage: BotMessageItem | null;
    botMessage: BotMessageItem | null;
    activeQuestion?: PracticeQuestionItem;
    scoreAwarded?: number;
    newStreak?: number;
  }> {
    const res = await firstValueFrom(
      this.http.post<{
        userMessage: BotMessageItem | null;
        botMessage: BotMessageItem | null;
        activeQuestion?: PracticeQuestionItem;
        scoreAwarded?: number;
        newStreak?: number;
      }>(
        '/api/bot/message',
        {
          ...payload,
          participantUid:
            this.firebase.user()?.uid ??
            `wa-${payload.participantName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
          activeQuestionId: this.activeBotQuestion()?.id,
          currentStreak: this.currentStreak(),
        },
        {headers: this.getAuthHeaders()},
      ),
    );

    if (res.activeQuestion) {
      this.activeBotQuestion.set(res.activeQuestion);
    }
    if (typeof res.newStreak === 'number') {
      this.currentStreak.set(res.newStreak);
    }

    this.summary.update((prev) => {
      if (!prev) return prev;
      const appended = [res.userMessage, res.botMessage].filter(
        (m): m is BotMessageItem => m !== null,
      );
      return {
        ...prev,
        botMessages: [...prev.botMessages, ...appended],
      };
    });

    if (res.scoreAwarded && res.scoreAwarded > 0) {
      await this.loadSummary();
      void this.firebase.recordFirestoreScore({
        bidang: payload.bidang,
        sessionTitle: 'Latihan Bot WhatsApp OSN',
        scoreEarned: res.scoreAwarded,
        correctCount: 1,
        totalCount: 1,
        source: 'whatsapp_bot',
      });
    }

    return res;
  }

  async submitScoreReport(payload: {
    participantName: string;
    school: string;
    bidang: OsnBidang;
    sessionTitle: string;
    correctCount: number;
    totalCount: number;
    scoreEarned?: number;
    source: ScoreReportItem['source'];
  }): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{report: ScoreReportItem; notification: NotificationLogItem}>(
        '/api/scores',
        {
          ...payload,
          participantUid: this.firebase.user()?.uid,
        },
        {headers: this.getAuthHeaders()},
      ),
    );
    await this.loadSummary();
    void this.firebase.recordFirestoreScore({
      bidang: payload.bidang,
      sessionTitle: payload.sessionTitle,
      scoreEarned: res.report.scoreEarned,
      correctCount: payload.correctCount,
      totalCount: payload.totalCount,
      source: payload.source,
    });
    this.showBanner(
      'success',
      `Skor ${res.report.participantName} (+${res.report.scoreEarned} pts) tersinkronisasi real-time.`,
    );
  }

  async createCompetition(payload: {
    title: string;
    bidang: OsnBidang | 'Semua Bidang';
    stage: OsnStage;
    eventDate: string;
    location: string;
    status: CompetitionItem['status'];
    notifyWhatsapp: boolean;
    notifyEmail: boolean;
  }): Promise<CompetitionItem> {
    const res = await firstValueFrom(
      this.http.post<{competition: CompetitionItem}>(
        '/api/competitions',
        payload,
        {headers: this.getAuthHeaders()},
      ),
    );
    await this.loadSummary();
    this.showBanner('success', `Jadwal "${res.competition.title}" berhasil disimpan.`);
    return res.competition;
  }

  async deleteCompetition(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/competitions/${id}`));
    await this.loadSummary();
    this.showBanner('success', 'Jadwal kompetisi dihapus.');
  }

  async generateStudyMaterial(payload: {
    bidang: OsnBidang;
    level: OsnStage;
    topic: string;
  }): Promise<StudyMaterialItem> {
    const res = await firstValueFrom(
      this.http.post<{material: StudyMaterialItem}>(
        '/api/materials/generate',
        payload,
      ),
    );
    await this.loadSummary();
    this.showBanner('success', `Modul "${res.material.title}" berhasil dibuat oleh AI.`);
    return res.material;
  }

  async triggerApiWebhook(payload: {
    action: 'sync_score' | 'broadcast_alert';
    participantName?: string;
    school?: string;
    bidang?: OsnBidang;
    sessionTitle?: string;
    correctCount?: number;
    totalCount?: number;
    title?: string;
    message?: string;
    channel?: 'whatsapp' | 'gmail';
  }): Promise<unknown> {
    const res = await firstValueFrom(
      this.http.post('/api/sync/webhook', payload),
    );
    await this.loadSummary();
    this.showBanner('success', 'Sinkronisasi API Dashboard & notifikasi otomatis berhasil.');
    return res;
  }

  async dispatchNotification(payload: {
    recipientName: string;
    recipientChannel: 'whatsapp' | 'gmail' | 'calendar';
    recipientTarget: string;
    title: string;
    body: string;
  }): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/notifications/dispatch', payload),
    );
    await this.loadSummary();
    this.showBanner('success', `Notifikasi ${payload.recipientChannel.toUpperCase()} tercatat terkirim.`);
  }

  // --- Google Workspace API Calls ---

  async exportLeaderboardToSheets(): Promise<{spreadsheetUrl?: string}> {
    const headers = this.getWorkspaceHeaders();
    const entries = this.filteredLeaderboard();
    const rows = [
      [
        'Peringkat',
        'Nama Peserta',
        'Sekolah',
        'Bidang OSN',
        'Skor Harian',
        'Total Skor',
        'Akurasi (%)',
        'Streak',
        'Tier Medali',
      ],
      ...entries.map((e) => [
        e.rank,
        e.participantName,
        e.school,
        e.bidang,
        e.dailyPoints,
        e.totalPoints,
        e.accuracyPct,
        e.streakDays,
        e.tierLabel,
      ]),
    ];

    return firstValueFrom(
      this.http.post<{spreadsheetUrl?: string}>(
        '/api/workspace/sheets',
        {title: `Leaderboard OSN Harian (${new Date().toLocaleDateString('id-ID')})`, rows},
        {headers},
      ),
    );
  }

  async syncCompetitionToCalendar(comp: CompetitionItem): Promise<{htmlLink?: string}> {
    const headers = this.getWorkspaceHeaders();
    const start = new Date(Date.now() + 86400000);
    const end = new Date(start.getTime() + 2 * 3600000);
    return firstValueFrom(
      this.http.post<{htmlLink?: string}>(
        '/api/workspace/calendar',
        {
          summary: `[${comp.stage}] ${comp.title}`,
          description: `Bidang: ${comp.bidang} | Status: ${comp.status} | Pengingat Bot WA OSN Aktif`,
          location: comp.location,
          startIso: start.toISOString(),
          endIso: end.toISOString(),
        },
        {headers},
      ),
    );
  }

  async exportMaterialToDocs(mat: StudyMaterialItem): Promise<{documentUrl?: string}> {
    const headers = this.getWorkspaceHeaders();
    return firstValueFrom(
      this.http.post<{documentUrl?: string}>(
        '/api/workspace/docs',
        {
          title: `[${mat.bidang} · ${mat.level}] ${mat.title}`,
          content: `${mat.title}\nBidang: ${mat.bidang} (${mat.level})\n\nRingkasan:\n${mat.summary}\n\nMateri Inti:\n${mat.contentMarkdown}`,
        },
        {headers},
      ),
    );
  }

  async createPracticeForm(q: PracticeQuestionItem): Promise<{responderUri?: string}> {
    const headers = this.getWorkspaceHeaders();
    return firstValueFrom(
      this.http.post<{responderUri?: string}>(
        '/api/workspace/forms',
        {
          title: `Kuis Cepat OSN · ${q.bidang} (${q.stage})`,
          questionTitle: q.questionText,
          options: q.options.map((o) => `${o.key}. ${o.text}`),
        },
        {headers},
      ),
    );
  }

  async sendGmailNotification(payload: {
    to: string;
    subject: string;
    body: string;
  }): Promise<unknown> {
    const headers = this.getWorkspaceHeaders();
    const res = await firstValueFrom(
      this.http.post('/api/workspace/gmail/send', payload, {headers}),
    );
    await this.loadSummary();
    return res;
  }

  async fetchGoogleContacts(): Promise<{
    connections?: {
      names?: {displayName?: string}[];
      emailAddresses?: {value?: string}[];
      phoneNumbers?: {value?: string}[];
    }[];
  }> {
    const headers = this.getWorkspaceHeaders();
    return firstValueFrom(
      this.http.get('/api/workspace/contacts', {headers}),
    );
  }

  // --- External App Database Bridge (App 8a591da2-9b17-45c6-8274-ea1d5f924f88) ---

  async loadExternalBridge(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: ExternalDatabaseSnapshot}>('/api/external-app/bridge'),
      );
      if (res.snapshot) {
        this.externalBridge.set(res.snapshot);
      }
    } catch {
      // ignore initial bridge load failure
    }
  }

  async updateExternalBridgeConfig(
    patch: Partial<ExternalAppBridgeConfig>,
  ): Promise<ExternalDatabaseSnapshot> {
    const res = await firstValueFrom(
      this.http.patch<{snapshot: ExternalDatabaseSnapshot}>('/api/external-app/config', patch),
    );
    if (res.snapshot) {
      this.externalBridge.set(res.snapshot);
    }
    this.showBanner('success', 'Konfigurasi koneksi database aplikasi eksternal disimpan.');
    return res.snapshot;
  }

  async syncExternalAppNow(): Promise<ExternalDatabaseSnapshot> {
    this.externalSyncing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: ExternalDatabaseSnapshot}>('/api/external-app/sync-now', {}),
      );
      if (res.snapshot) {
        this.externalBridge.set(res.snapshot);
        if (res.snapshot.config.syncStatus === 'terhubung') {
          this.showBanner(
            'success',
            res.snapshot.config.lastSyncMessage || 'Sinkronisasi database eksternal berhasil.',
          );
        } else {
          this.showBanner(
            'error',
            res.snapshot.config.lastSyncMessage || 'Sinkronisasi membutuhkan URL endpoint live.',
          );
        }
      }
      return res.snapshot;
    } finally {
      this.externalSyncing.set(false);
    }
  }

  async importExternalParticipants(payload: unknown): Promise<ExternalDatabaseSnapshot> {
    const res = await firstValueFrom(
      this.http.post<{
        importedParticipants: number;
        importedInfoItems: number;
        snapshot: ExternalDatabaseSnapshot;
      }>('/api/external-app/participants', payload),
    );
    if (res.snapshot) {
      this.externalBridge.set(res.snapshot);
    }
    this.showBanner(
      'success',
      `${res.importedParticipants} data peserta & ${res.importedInfoItems} info tersimpan ke database sinkron.`,
    );
    return res.snapshot;
  }

  async deleteExternalParticipant(idPeserta: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: ExternalDatabaseSnapshot}>(
        `/api/external-app/participants/${encodeURIComponent(idPeserta)}`,
      ),
    );
    if (res.snapshot) {
      this.externalBridge.set(res.snapshot);
    }
    this.showBanner('success', `Data peserta ${idPeserta} dihapus dari cache sinkron.`);
  }

  async saveExternalInfoItem(payload: {
    id?: string;
    kategori: SyncedGeneralInfoItem['kategori'];
    judul: string;
    konten: string;
  }): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: ExternalDatabaseSnapshot}>('/api/external-app/info', payload),
    );
    if (res.snapshot) {
      this.externalBridge.set(res.snapshot);
    }
    this.showBanner('success', `Informasi "${payload.judul}" disimpan & aktif untuk Bot AI.`);
  }

  async deleteExternalInfoItem(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: ExternalDatabaseSnapshot}>(
        `/api/external-app/info/${encodeURIComponent(id)}`,
      ),
    );
    if (res.snapshot) {
      this.externalBridge.set(res.snapshot);
    }
    this.showBanner('success', 'Item informasi dihapus.');
  }

  // --- WhatsApp Auto-Warming Messages ---

  async loadWarmSnapshot(): Promise<WaWarmSnapshot | null> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: WaWarmSnapshot}>('/api/bot/warming'),
      );
      if (res.snapshot) {
        this.warmSnapshot.set(res.snapshot);
        return res.snapshot;
      }
      return null;
    } catch {
      return null;
    }
  }

  async updateWarmConfig(patch: Partial<WaWarmConfig>): Promise<WaWarmSnapshot> {
    this.warmBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.patch<{snapshot: WaWarmSnapshot}>('/api/bot/warming/config', patch),
      );
      if (res.snapshot) {
        this.warmSnapshot.set(res.snapshot);
      }
      this.showBanner(
        'success',
        res.snapshot.config.enabled
          ? 'Auto-Warm Pesan AKTIF & dijadwalkan di latar belakang.'
          : 'Pengaturan Auto-Warm Pesan berhasil disimpan.',
      );
      return res.snapshot;
    } finally {
      this.warmBusy.set(false);
    }
  }

  async addWarmTargets(payload: {
    phoneOrBulk: string;
    label?: string;
  }): Promise<{addedCount: number; snapshot: WaWarmSnapshot}> {
    this.warmBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{addedCount: number; snapshot: WaWarmSnapshot}>(
          '/api/bot/warming/targets',
          payload,
        ),
      );
      if (res.snapshot) {
        this.warmSnapshot.set(res.snapshot);
      }
      this.showBanner(
        'success',
        res.addedCount > 0
          ? `${res.addedCount} nomor tujuan warm berhasil ditambahkan.`
          : 'Nomor tujuan warm diperbarui.',
      );
      return res;
    } finally {
      this.warmBusy.set(false);
    }
  }

  async toggleWarmTarget(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: WaWarmSnapshot}>(
        `/api/bot/warming/targets/${encodeURIComponent(id)}/toggle`,
        {},
      ),
    );
    if (res.snapshot) {
      this.warmSnapshot.set(res.snapshot);
    }
  }

  async deleteWarmTarget(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: WaWarmSnapshot}>(
        `/api/bot/warming/targets/${encodeURIComponent(id)}`,
      ),
    );
    if (res.snapshot) {
      this.warmSnapshot.set(res.snapshot);
    }
    this.showBanner('success', 'Nomor tujuan warm dihapus.');
  }

  async previewWarmMessage(targetId?: string): Promise<{
    target: WarmTargetItem;
    messageText: string;
    modeUsed: WaWarmConfig['messageMode'];
  }> {
    return firstValueFrom(
      this.http.post<{
        target: WarmTargetItem;
        messageText: string;
        modeUsed: WaWarmConfig['messageMode'];
      }>('/api/bot/warming/preview', {targetId}),
    );
  }

  async triggerWarmNow(payload?: {
    targetId?: string;
    customMessage?: string;
  }): Promise<{
    delivered: boolean;
    reason: string;
    messageText: string | null;
    target: WarmTargetItem | null;
    snapshot: WaWarmSnapshot;
  }> {
    this.warmBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          delivered: boolean;
          reason: string;
          messageText: string | null;
          target: WarmTargetItem | null;
          snapshot: WaWarmSnapshot;
        }>('/api/bot/warming/trigger', payload ?? {}),
      );
      if (res.snapshot) {
        this.warmSnapshot.set(res.snapshot);
      }
      this.showBanner(res.delivered ? 'success' : 'error', res.reason);
      return res;
    } finally {
      this.warmBusy.set(false);
    }
  }

  async clearWarmLogs(): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: WaWarmSnapshot}>('/api/bot/warming/logs'),
    );
    if (res.snapshot) {
      this.warmSnapshot.set(res.snapshot);
    }
    this.showBanner('success', 'Riwayat log warm pesan dibersihkan.');
  }

  // --- Contact & Message Labels ---

  async loadLabels(): Promise<LabelsSnapshot | null> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: LabelsSnapshot}>('/api/bot/labels'),
      );
      if (res.snapshot) {
        this.labelsSnapshot.set(res.snapshot);
        return res.snapshot;
      }
      return null;
    } catch {
      return null;
    }
  }

  async recomputeLabelsFromCbt(): Promise<LabelsSnapshot | null> {
    this.labelsBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: LabelsSnapshot}>('/api/bot/labels/recompute', {}),
      );
      if (res.snapshot) {
        this.labelsSnapshot.set(res.snapshot);
      }
      await this.loadRealWaState();
      this.showBanner(
        'success',
        'Label kontak berhasil disinkronkan otomatis dari database CBT OSN.',
      );
      return res.snapshot;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal menyinkronkan label CBT OSN.'),
      );
      return null;
    } finally {
      this.labelsBusy.set(false);
    }
  }

  async assignContactLabels(payload: {
    keyOrPhone: string;
    jid?: string;
    manualLabels: string[];
    suppressedAutoLabels?: string[];
    namaSiswa?: string;
  }): Promise<LabelsSnapshot> {
    this.labelsBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: LabelsSnapshot}>('/api/bot/labels/assign', payload),
      );
      if (res.snapshot) {
        this.labelsSnapshot.set(res.snapshot);
      }
      await this.loadRealWaState();
      this.showBanner('success', 'Label kontak berhasil diperbarui.');
      return res.snapshot;
    } finally {
      this.labelsBusy.set(false);
    }
  }

  async createCustomLabel(payload: {
    name: string;
    color?: string;
    description?: string;
  }): Promise<LabelsSnapshot> {
    this.labelsBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: LabelsSnapshot}>('/api/bot/labels/create', payload),
      );
      if (res.snapshot) {
        this.labelsSnapshot.set(res.snapshot);
      }
      this.showBanner('success', `Label "${payload.name}" berhasil ditambahkan.`);
      return res.snapshot;
    } finally {
      this.labelsBusy.set(false);
    }
  }

  // --- Automation Pesan ---

  async loadAutomation(): Promise<AutomationSnapshot | null> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: AutomationSnapshot}>('/api/bot/automation'),
      );
      if (res.snapshot) {
        this.automationSnapshot.set(res.snapshot);
        return res.snapshot;
      }
      return null;
    } catch {
      return null;
    }
  }

  async applyOsnAutomationPreset(): Promise<AutomationSnapshot> {
    this.automationBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: AutomationSnapshot}>(
          '/api/bot/automation/apply-osn-preset',
          {},
        ),
      );
      if (res.snapshot) {
        this.automationSnapshot.set(res.snapshot);
      }
      this.showBanner('success', 'Menu 0–9 PDF Auto-Reply OSN 2026 berhasil diterapkan.');
      return res.snapshot;
    } finally {
      this.automationBusy.set(false);
    }
  }

  async updateAutomationConfig(patch: {
    autoReplyEnabled?: boolean;
    autoReplyMode?: AutomationAutoReplyMode;
    autoReplyAllTemplate?: string;
  }): Promise<AutomationSnapshot> {
    this.automationBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.patch<{snapshot: AutomationSnapshot}>('/api/bot/automation/config', patch),
      );
      if (res.snapshot) {
        this.automationSnapshot.set(res.snapshot);
      }
      this.showBanner('success', 'Pengaturan Automation Auto Reply disimpan.');
      return res.snapshot;
    } finally {
      this.automationBusy.set(false);
    }
  }

  async saveAutomationRule(payload: {
    id?: string;
    replyTemplate: string;
    keywords: string;
    matchMode?: 'contains' | 'exact';
    messageType?: 'Text' | 'Template';
    targetLabel?: string;
    status?: boolean;
  }): Promise<AutomationSnapshot> {
    this.automationBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: AutomationSnapshot}>('/api/bot/automation/rules', payload),
      );
      if (res.snapshot) {
        this.automationSnapshot.set(res.snapshot);
      }
      this.showBanner('success', 'Aturan Keywords Reply berhasil disimpan.');
      return res.snapshot;
    } finally {
      this.automationBusy.set(false);
    }
  }

  async toggleAutomationRule(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: AutomationSnapshot}>(
        `/api/bot/automation/rules/${encodeURIComponent(id)}/toggle`,
        {},
      ),
    );
    if (res.snapshot) {
      this.automationSnapshot.set(res.snapshot);
    }
  }

  async deleteAutomationRule(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: AutomationSnapshot}>(
        `/api/bot/automation/rules/${encodeURIComponent(id)}`,
      ),
    );
    if (res.snapshot) {
      this.automationSnapshot.set(res.snapshot);
    }
    this.showBanner('success', 'Aturan Auto Reply dihapus.');
  }

  async createScheduledMessage(payload: {
    sendTo: string;
    sendToType?: 'manual' | 'label' | 'contact';
    sendToLabel?: string;
    messageTitle: string;
    messageBody: string;
    startTime: string;
    recurrence: ScheduledRecurrence;
  }): Promise<AutomationSnapshot> {
    this.automationBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: AutomationSnapshot}>(
          '/api/bot/automation/schedules',
          payload,
        ),
      );
      if (res.snapshot) {
        this.automationSnapshot.set(res.snapshot);
      }
      this.showBanner('success', `Jadwal pesan "${payload.messageTitle}" berhasil dibuat.`);
      return res.snapshot;
    } finally {
      this.automationBusy.set(false);
    }
  }

  async resendScheduledMessage(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: AutomationSnapshot}>(
        `/api/bot/automation/schedules/${encodeURIComponent(id)}/resend`,
        {},
      ),
    );
    if (res.snapshot) {
      this.automationSnapshot.set(res.snapshot);
    }
    this.showBanner('success', 'Pesan dijadwalkan ulang untuk dikirim segera.');
  }

  async deleteScheduledMessagesBulk(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const res = await firstValueFrom(
      this.http.post<{snapshot: AutomationSnapshot}>(
        '/api/bot/automation/schedules/delete-bulk',
        {ids},
      ),
    );
    if (res.snapshot) {
      this.automationSnapshot.set(res.snapshot);
    }
    this.showBanner('success', `${ids.length} jadwal pesan dihapus.`);
  }

  // --- Broadcast Pesan ---

  async loadBroadcasts(): Promise<BroadcastSnapshot | null> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: BroadcastSnapshot}>('/api/bot/broadcasts'),
      );
      if (res.snapshot) {
        this.broadcastSnapshot.set(res.snapshot);
        return res.snapshot;
      }
      return null;
    } catch {
      return null;
    }
  }

  async saveBroadcastTemplate(name: string, content: string): Promise<BroadcastTemplateItem[]> {
    const res = await firstValueFrom(
      this.http.post<{templates: BroadcastTemplateItem[]; snapshot: BroadcastSnapshot}>(
        '/api/bot/broadcasts/templates',
        {name, content},
      ),
    );
    if (res.snapshot) {
      const prevGroups = this.broadcastSnapshot().groups;
      this.broadcastSnapshot.set({...res.snapshot, groups: prevGroups});
    }
    this.showBanner('success', `Templat "${name}" berhasil disimpan.`);
    return res.templates;
  }

  async deleteBroadcastTemplate(id: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: BroadcastSnapshot}>(
        `/api/bot/broadcasts/templates/${encodeURIComponent(id)}`,
      ),
    );
    if (res.snapshot) {
      const prevGroups = this.broadcastSnapshot().groups;
      this.broadcastSnapshot.set({...res.snapshot, groups: prevGroups});
    }
    this.showBanner('success', 'Templat pesan dihapus.');
  }

  async startBroadcastCampaign(payload: {
    title?: string;
    targetMode: BroadcastTargetMode;
    manualPhones?: string;
    excelPhones?: string[];
    selectedGroupJid?: string;
    selectedLabels?: string[];
    groupCommunityJids?: string[];
    senderSessionIds?: string[];
    messageTemplate: string;
    rewriteWithAi: boolean;
    includeAttachment: boolean;
    attachment: BroadcastAttachmentPayload | null;
    includeVoiceNote: boolean;
    voiceAudioDataUrl?: string;
    voiceAudioName?: string;
    voiceAudioMime?: string;
    minIntervalSeconds: number;
    maxIntervalSeconds: number;
  }): Promise<{job: BroadcastJobRecord; snapshot: BroadcastSnapshot}> {
    this.broadcastBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{job: BroadcastJobRecord; snapshot: BroadcastSnapshot}>(
          '/api/bot/broadcasts/send',
          payload,
        ),
      );
      if (res.snapshot) {
        this.broadcastSnapshot.set(res.snapshot);
      }
      const viaLabel = res.job.senderSummary ? ` via ${res.job.senderSummary}` : '';
      this.showBanner(
        'success',
        `Broadcast dimulai ke ${res.job.totalTargets} target${viaLabel} dengan jeda acak ${res.job.minIntervalSeconds}–${res.job.maxIntervalSeconds} detik.`,
      );
      return res;
    } finally {
      this.broadcastBusy.set(false);
    }
  }

  async stopBroadcastCampaign(jobId: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: BroadcastSnapshot}>(
        `/api/bot/broadcasts/jobs/${encodeURIComponent(jobId)}/stop`,
        {},
      ),
    );
    if (res.snapshot) {
      this.broadcastSnapshot.set(res.snapshot);
    }
    this.showBanner('success', 'Pengiriman broadcast dihentikan.');
  }

  async deleteBroadcastJob(jobId: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.delete<{snapshot: BroadcastSnapshot}>(
        `/api/bot/broadcasts/jobs/${encodeURIComponent(jobId)}`,
      ),
    );
    if (res.snapshot) {
      this.broadcastSnapshot.set(res.snapshot);
    }
    this.showBanner('success', 'Riwayat broadcast dihapus.');
  }

  async loadLeadFollowUps(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: LeadFollowUpSnapshot}>('/api/bot/workflow/lead-followups'),
      );
      if (res.snapshot) {
        this.leadFollowUpSnapshot.set(res.snapshot);
      }
    } catch {
      // ignore transient error
    }
  }

  async performLeadFollowUpAction(
    jid: string,
    action: 'pause' | 'resume' | 'remove',
  ): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: LeadFollowUpSnapshot}>(
        '/api/bot/workflow/lead-followups/action',
        {jid, action},
      ),
    );
    if (res.snapshot) {
      this.leadFollowUpSnapshot.set(res.snapshot);
    }
    const label =
      action === 'pause'
        ? 'Follow-up lead dijeda.'
        : action === 'resume'
          ? 'Follow-up lead dilanjutkan.'
          : 'Data lead dihapus dari daftar kejar daftar.';
    this.showBanner('success', label);
  }

  async loadRegisteredAutomation(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{
          snapshot: RegisteredParticipantAutomationSnapshot;
          contactsSnapshot: SavedOsnContactsSnapshot;
        }>('/api/bot/workflow/registered-automation'),
      );
      if (res.snapshot) {
        this.registeredAutomationSnapshot.set(res.snapshot);
      }
      if (res.contactsSnapshot) {
        this.savedContactsSnapshot.set(res.contactsSnapshot);
      }
    } catch {
      // ignore transient error
    }
  }

  async syncFormattedContactsNow(): Promise<SavedOsnContactsSnapshot | null> {
    const res = await firstValueFrom(
      this.http.post<{snapshot: SavedOsnContactsSnapshot}>('/api/bot/contacts/sync-now', {}),
    );
    if (res.snapshot) {
      this.savedContactsSnapshot.set(res.snapshot);
      this.showBanner(
        'success',
        `${res.snapshot.totalSaved} kontak peserta terformat resmi diperbarui (${res.snapshot.syncedToWaCount} tersinkron ke WhatsApp).`,
      );
      return res.snapshot;
    }
    return null;
  }

  async dispatchStageReminderFollowup(
    stage: StageReminderRound,
    dryRun = false,
  ): Promise<StageReminderDispatchResult> {
    const res = await firstValueFrom(
      this.http.post<{result: StageReminderDispatchResult}>('/api/bot/workflow/stage-followup', {
        stage,
        dryRun,
      }),
    );
    const out = res.result;
    if (!dryRun) {
      this.showBanner(
        out.sentCount > 0 ? 'success' : 'error',
        out.sentCount > 0
          ? `${out.stageLabel}: terkirim ke ${out.sentCount} dari ${out.targetCount} peserta.`
          : `${out.stageLabel}: ${out.targetCount} target terdeteksi (${out.failedCount} gagal / WA belum terhubung).`,
      );
    }
    return out;
  }

  async performRegisteredAutomationAction(
    action: 'run-now' | 'confirm-one' | 'pause-simulasi' | 'resume-simulasi',
    key?: string,
  ): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{
        snapshot: RegisteredParticipantAutomationSnapshot;
        contactsSnapshot?: SavedOsnContactsSnapshot;
      }>('/api/bot/workflow/registered-automation/action', {
        action,
        ...(key ? {key} : {}),
      }),
    );
    if (res.snapshot) {
      this.registeredAutomationSnapshot.set(res.snapshot);
    }
    if (res.contactsSnapshot) {
      this.savedContactsSnapshot.set(res.contactsSnapshot);
    }
    const msg =
      action === 'run-now'
        ? 'Siklus konfirmasi pendaftaran & follow-up belum simulasi dijalankan.'
        : action === 'confirm-one'
          ? 'Konfirmasi pendaftaran valid berhasil dikirim.'
          : action === 'pause-simulasi'
            ? 'Auto follow-up belum simulasi dijeda untuk peserta ini.'
            : 'Auto follow-up belum simulasi dilanjutkan.';
    this.showBanner('success', msg);
  }

  async saveOlympiadSchedule(
    olympiadSchedule: OsnOlympiadScheduleConfig,
  ): Promise<BotAiWorkflowConfig> {
    const res = await firstValueFrom(
      this.http.patch<{
        workflow: BotAiWorkflowConfig;
        logs: WorkflowExecutionLog[];
        participantStates?: ParticipantConversationState[];
      }>('/api/bot/workflow', {olympiadSchedule}),
    );
    this.workflowConfig.set(res.workflow);
    this.workflowLogs.set(res.logs);
    if (res.participantStates) {
      this.participantStates.set(res.participantStates);
    }
    this.showBanner(
      'success',
      'Jadwal Olimpiade resmi (Babak Penyisihan & Babak Final) berhasil disimpan dan langsung disinkronkan ke WA CS AI.',
    );
    return res.workflow;
  }

  async loadFinalistFollowUps(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<{snapshot: FinalistClosingFollowUpSnapshot}>(
          '/api/bot/workflow/finalist-followups',
        ),
      );
      if (res.snapshot) {
        this.finalistFollowUpSnapshot.set(res.snapshot);
      }
    } catch {
      // ignore transient error
    }
  }

  async triggerFinalistFollowUpAction(payload: {
    action: 'preview' | 'run-now' | 'sync' | 'toggle' | 'pause' | 'resume' | 'reset';
    key?: string;
    enabled?: boolean;
    step?: number;
    variantOffset?: number;
    useAi?: boolean;
  }): Promise<{
    snapshot?: FinalistClosingFollowUpSnapshot;
    workflow?: BotAiWorkflowConfig;
    sentCount?: number;
    waConnected?: boolean;
    preview?: {
      message: string;
      usedAi: boolean;
      sampleParticipant: {
        namaSiswa: string;
        mapel: string;
        sekolah: string;
        skor: number | null;
      };
      formUrl: string;
    };
  }> {
    this.finalistFollowUpBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          snapshot?: FinalistClosingFollowUpSnapshot;
          workflow?: BotAiWorkflowConfig;
          sentCount?: number;
          waConnected?: boolean;
          preview?: {
            message: string;
            usedAi: boolean;
            sampleParticipant: {
              namaSiswa: string;
              mapel: string;
              sekolah: string;
              skor: number | null;
            };
            formUrl: string;
          };
        }>('/api/bot/workflow/finalist-followups/action', payload),
      );
      if (res.snapshot) {
        this.finalistFollowUpSnapshot.set(res.snapshot);
      }
      if (res.workflow) {
        this.workflowConfig.set(res.workflow);
      }

      if (payload.action === 'run-now') {
        if (!res.waConnected) {
          this.showBanner(
            'error',
            'Data finalis & label otomatis sudah disinkronkan, tetapi WhatsApp belum terhubung untuk mengirim pesan.',
          );
        } else {
          this.showBanner(
            'success',
            `Siklus follow-up finalis selesai: ${res.sentCount ?? 0} pesan motivasi unik dikirim.`,
          );
        }
      } else if (payload.action === 'sync') {
        this.showBanner(
          'success',
          `Sinkronisasi finalis & label otomatis (Sudah Closing Final / Sudah Mengerjakan Babak Final) berhasil diperbarui.`,
        );
      } else if (payload.action === 'toggle') {
        this.showBanner(
          'success',
          payload.enabled
            ? 'Auto follow-up peserta lolos penyisihan → Tiket Final DIAKTIFKAN.'
            : 'Auto follow-up peserta lolos penyisihan → Tiket Final DIJEDA.',
        );
      } else if (payload.action === 'pause') {
        this.showBanner('success', 'Follow-up closing final untuk peserta ini dijeda.');
      } else if (payload.action === 'resume') {
        this.showBanner('success', 'Follow-up closing final untuk peserta ini dilanjutkan.');
      } else if (payload.action === 'reset') {
        this.showBanner('success', 'Tahap follow-up closing final peserta direset.');
      }

      return res;
    } finally {
      this.finalistFollowUpBusy.set(false);
    }
  }

  // --- Follow-Up Lead Lama (Database Peserta Sebelumnya) ---

  async loadLegacyFollowUp(): Promise<void> {
    try {
      const snap = await firstValueFrom(
        this.http.get<LegacyFollowUpSnapshot>('/api/legacy-followup'),
      );
      this.legacyFollowUpSnapshot.set(snap);
    } catch {
      // ignore transient load failure
    }
  }

  async toggleLegacyFollowUp(enabled: boolean): Promise<void> {
    this.legacyFollowUpBusy.set(true);
    try {
      const snap = await firstValueFrom(
        this.http.post<LegacyFollowUpSnapshot>('/api/legacy-followup/toggle', {enabled}),
      );
      this.legacyFollowUpSnapshot.set(snap);
      this.showBanner(
        'success',
        enabled
          ? 'Follow-Up Lead Lama diaktifkan dalam mode bertahap anti-banned.'
          : 'Follow-Up Lead Lama dijeda (Mode Standby Aman).',
      );
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal mengubah status Follow-Up Lead Lama.'),
      );
    } finally {
      this.legacyFollowUpBusy.set(false);
    }
  }

  async updateLegacyFollowUpConfig(
    patch: Partial<LegacyFollowUpConfig>,
  ): Promise<void> {
    this.legacyFollowUpBusy.set(true);
    try {
      const snap = await firstValueFrom(
        this.http.patch<LegacyFollowUpSnapshot>('/api/legacy-followup/config', patch),
      );
      this.legacyFollowUpSnapshot.set(snap);
      this.showBanner('success', 'Pengaturan keamanan anti-banned Follow-Up Lead Lama disimpan.');
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal menyimpan pengaturan Follow-Up Lead Lama.'),
      );
    } finally {
      this.legacyFollowUpBusy.set(false);
    }
  }

  async uploadLegacyFollowUpImages(
    images: {name: string; mimeType: string; dataUrl: string}[],
  ): Promise<void> {
    this.legacyFollowUpBusy.set(true);
    try {
      const snap = await firstValueFrom(
        this.http.post<LegacyFollowUpSnapshot>('/api/legacy-followup/images', {images}),
      );
      this.legacyFollowUpSnapshot.set(snap);
      this.showBanner(
        'success',
        `${images.length} gambar promosi ditambahkan ke rotasi bergantian anti-spam.`,
      );
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal mengunggah gambar promosi.'),
      );
    } finally {
      this.legacyFollowUpBusy.set(false);
    }
  }

  async toggleLegacyFollowUpImage(id: string): Promise<void> {
    try {
      const snap = await firstValueFrom(
        this.http.post<LegacyFollowUpSnapshot>(
          `/api/legacy-followup/images/${encodeURIComponent(id)}/toggle`,
          {},
        ),
      );
      this.legacyFollowUpSnapshot.set(snap);
    } catch (err: unknown) {
      this.showBanner('error', this.extractErrorMessage(err, 'Gagal mengubah status gambar.'));
    }
  }

  async deleteLegacyFollowUpImage(id: string): Promise<void> {
    try {
      const snap = await firstValueFrom(
        this.http.delete<LegacyFollowUpSnapshot>(
          `/api/legacy-followup/images/${encodeURIComponent(id)}`,
        ),
      );
      this.legacyFollowUpSnapshot.set(snap);
      this.showBanner('success', 'Gambar promosi dihapus dari rotasi.');
    } catch (err: unknown) {
      this.showBanner('error', this.extractErrorMessage(err, 'Gagal menghapus gambar promosi.'));
    }
  }

  async syncLegacyContactsBatch(maxBatch = 25): Promise<void> {
    this.legacyFollowUpBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{syncedNow: number; snapshot: LegacyFollowUpSnapshot}>(
          '/api/legacy-followup/sync-contacts',
          {maxBatch},
        ),
      );
      if (res.snapshot) {
        this.legacyFollowUpSnapshot.set(res.snapshot);
      }
      this.showBanner(
        res.syncedNow > 0 ? 'success' : 'error',
        res.syncedNow > 0
          ? `${res.syncedNow} kontak berhasil disimpan ke WhatsApp dengan format FU OSN DATA.`
          : 'Tidak ada kontak baru yang disinkronkan (pastikan WA terhubung QR).',
      );
    } catch (err: unknown) {
      this.showBanner('error', this.extractErrorMessage(err, 'Gagal sinkronisasi kontak WA.'));
    } finally {
      this.legacyFollowUpBusy.set(false);
    }
  }

  async importLegacyFollowUpFile(payload: {
    fileName: string;
    dataBase64: string;
  }): Promise<void> {
    this.legacyFollowUpBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          addedCount: number;
          skippedDuplicates: number;
          snapshot: LegacyFollowUpSnapshot;
        }>('/api/legacy-followup/import', payload),
      );
      if (res.snapshot) {
        this.legacyFollowUpSnapshot.set(res.snapshot);
      }
      this.showBanner(
        'success',
        `Impor selesai: ${res.addedCount} kontak baru ditambahkan (${res.skippedDuplicates} duplikat dilewati).`,
      );
    } catch (err: unknown) {
      this.showBanner('error', this.extractErrorMessage(err, 'Gagal mengimpor file database.'));
    } finally {
      this.legacyFollowUpBusy.set(false);
    }
  }

  async previewLegacyFollowUpMessage(
    contactId?: string,
    variationOffset = 0,
  ): Promise<{
    contact: LegacyFollowUpSnapshot['contacts'][number] | null;
    caption: string;
    usedAi: boolean;
    image: {id: string; name: string; mimeType: string; dataUrl: string} | null;
    totalActiveImages: number;
  }> {
    return firstValueFrom(
      this.http.post<{
        contact: LegacyFollowUpSnapshot['contacts'][number] | null;
        caption: string;
        usedAi: boolean;
        image: {id: string; name: string; mimeType: string; dataUrl: string} | null;
        totalActiveImages: number;
      }>('/api/legacy-followup/preview', {
        ...(contactId ? {contactId} : {}),
        variationOffset,
      }),
    );
  }

  async updateLegacyFollowUpContactStatus(
    id: string,
    status: LegacyFollowUpStatus,
  ): Promise<void> {
    try {
      const snap = await firstValueFrom(
        this.http.post<LegacyFollowUpSnapshot>(
          `/api/legacy-followup/contacts/${encodeURIComponent(id)}/status`,
          {status},
        ),
      );
      this.legacyFollowUpSnapshot.set(snap);
    } catch (err: unknown) {
      this.showBanner('error', this.extractErrorMessage(err, 'Gagal mengubah status kontak.'));
    }
  }

  // --- List Data Pendaftaran Manual WA ---

  async loadManualRegistrations(): Promise<void> {
    try {
      const snap = await firstValueFrom(
        this.http.get<ManualWaRegistrationsSnapshot>('/api/manual-registrations'),
      );
      this.manualRegistrationsSnapshot.set(snap);
    } catch {
      // ignore transient error
    }
  }

  async createManualRegistration(payload: {
    namaAnak: string;
    namaWali: string;
    phoneNumber: string;
    sekolah: string;
    jenjangKelas: string;
    mapel: string;
    alamat: string;
    status: ManualWaRegistrationStatus;
    catatan?: string;
  }): Promise<void> {
    this.manualRegistrationsBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          record: ManualWaRegistrationRecord;
          snapshot: ManualWaRegistrationsSnapshot;
        }>('/api/manual-registrations', payload),
      );
      this.manualRegistrationsSnapshot.set(res.snapshot);
      this.showBanner('success', `Data pendaftaran manual "${payload.namaAnak}" berhasil disimpan.`);
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal menyimpan data pendaftaran manual.'),
      );
      throw err;
    } finally {
      this.manualRegistrationsBusy.set(false);
    }
  }

  async updateManualRegistration(
    id: string,
    patch: Partial<{
      namaAnak: string;
      namaWali: string;
      displayPhone: string;
      sekolah: string;
      jenjangKelas: string;
      mapel: string;
      alamat: string;
      status: ManualWaRegistrationStatus;
      catatan: string;
    }>,
  ): Promise<void> {
    this.manualRegistrationsBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.patch<{
          record: ManualWaRegistrationRecord;
          snapshot: ManualWaRegistrationsSnapshot;
        }>(`/api/manual-registrations/${encodeURIComponent(id)}`, patch),
      );
      this.manualRegistrationsSnapshot.set(res.snapshot);
      this.showBanner('success', 'Data pendaftaran manual WA diperbarui.');
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal memperbarui data pendaftaran manual.'),
      );
    } finally {
      this.manualRegistrationsBusy.set(false);
    }
  }

  async deleteManualRegistration(id: string): Promise<void> {
    this.manualRegistrationsBusy.set(true);
    try {
      const res = await firstValueFrom(
        this.http.delete<{snapshot: ManualWaRegistrationsSnapshot}>(
          `/api/manual-registrations/${encodeURIComponent(id)}`,
        ),
      );
      this.manualRegistrationsSnapshot.set(res.snapshot);
      this.showBanner('success', 'Data pendaftaran manual WA dihapus.');
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal menghapus data pendaftaran manual.'),
      );
    } finally {
      this.manualRegistrationsBusy.set(false);
    }
  }

  // --- Export PDF Super Detail, Handover Dashboard CBT OSN & Pembelajaran Riwayat Obrolan CS AI ---

  async loadCbtExportBundle(): Promise<CbtMasterHandoverBundle | null> {
    this.cbtExportLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{bundle: CbtMasterHandoverBundle}>('/api/bot/cbt-export/bundle'),
      );
      if (res.bundle) {
        this.cbtExportBundle.set(res.bundle);
        this.chatLearningSnapshot.set({
          ...res.bundle.chatLearning,
          contactNotes: res.bundle.chatHistoryNotes,
        });
        return res.bundle;
      }
      return null;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal memuat bundel data Dashboard CBT OSN.'),
      );
      return null;
    } finally {
      this.cbtExportLoading.set(false);
    }
  }

  async downloadCbtExportPdf(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    this.cbtPdfDownloading.set(true);
    try {
      const blob = await firstValueFrom(
        this.http.get('/api/bot/cbt-export/pdf', {responseType: 'blob'}),
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.showBanner(
        'success',
        'PDF Super Detail Dashboard Login CBT OSN berhasil diunduh.',
      );
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal mengunduh PDF Super Detail.'),
      );
    } finally {
      this.cbtPdfDownloading.set(false);
    }
  }

  async downloadCbtExportJson(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      const bundle = this.cbtExportBundle() ?? (await this.loadCbtExportBundle());
      if (!bundle) return;
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Data_Lengkap_Peserta_Ujian_OSN_2026_Dashboard_CBT.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.showBanner(
        'success',
        'Paket JSON lengkap (peserta, kontak terformat, nilai ujian & riwayat obrolan) diunduh.',
      );
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal mengunduh file JSON lengkap.'),
      );
    }
  }

  async handoverAllDataToCbtDashboard(): Promise<CbtHandoverPushResult | null> {
    this.cbtHandoverLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{
          handover: CbtHandoverPushResult;
          bundle?: CbtMasterHandoverBundle;
        }>('/api/bot/cbt-export/handover', {}),
      );
      if (res.bundle) {
        this.cbtExportBundle.set(res.bundle);
        this.chatLearningSnapshot.set({
          ...res.bundle.chatLearning,
          contactNotes: res.bundle.chatHistoryNotes,
        });
      }
      this.showBanner(
        res.handover.pushedLive ? 'success' : 'success',
        res.handover.message,
      );
      return res.handover;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(
          err,
          'Gagal menyerahkan paket data ke DASHBOARD LOGIN CBT OSN.',
        ),
      );
      return null;
    } finally {
      this.cbtHandoverLoading.set(false);
    }
  }

  async refreshChatHistoryLearning(): Promise<ChatHistoryLearningSnapshot | null> {
    this.chatLearningLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{snapshot: ChatHistoryLearningSnapshot}>(
          '/api/bot/chat-learning/refresh',
          {},
        ),
      );
      if (res.snapshot) {
        this.chatLearningSnapshot.set(res.snapshot);
        await this.loadCbtExportBundle();
        this.showBanner(
          'success',
          `WA CS AI selesai mempelajari ${res.snapshot.totalMessagesAnalyzed} pesan dari ${res.snapshot.totalContactsAnalyzed} kontak.`,
        );
        return res.snapshot;
      }
      return null;
    } catch (err: unknown) {
      this.showBanner(
        'error',
        this.extractErrorMessage(err, 'Gagal memperbarui pembelajaran riwayat obrolan CS AI.'),
      );
      return null;
    } finally {
      this.chatLearningLoading.set(false);
    }
  }
}



