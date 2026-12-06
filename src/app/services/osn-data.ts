import {isPlatformBrowser} from '@angular/common';
import {HttpClient, HttpHeaders} from '@angular/common/http';
import {Injectable, PLATFORM_ID, computed, inject, signal} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {OSN_CORE_KNOWLEDGE_SUMMARY} from '../core/osn-knowledge';
import {buildRankedLeaderboard, groupBotConversations} from '../core/osn-logic';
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
  CompetitionItem,
  DashboardSummary,
  ExternalAppBridgeConfig,
  ExternalDatabaseSnapshot,
  LabelsSnapshot,
  NotificationLogItem,
  OsnBidang,
  OsnStage,
  ParticipantConversationState,
  PracticeQuestionItem,
  RealWaSyncState,
  ScheduledRecurrence,
  ScoreReportItem,
  SimChatMetaSnapshot,
  StudyMaterialItem,
  SyncedGeneralInfoItem,
  WaAnalyticsSummary,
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
  readonly syncingChats = signal<boolean>(false);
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
  readonly workflowConfig = signal<BotAiWorkflowConfig>({
    sopVersion: 'lkp-prestasi-v7',
    botPersonaName: 'Kak Pendamping OSN',
    botRoleTitle: 'Sahabat Pendamping Bunda/Ayah & Pembina Pendaftaran OSN',
    organizationName: 'LKP PRESTASI NUSANTARA',
    targetAudience: 'Bunda/Ayah / orang tua wali murid (termasuk yang belum terbiasa dengan teknologi)',
    personaTone: 'sabar_hangat_humble',
    primaryLanguage: 'id',
    emojiUsage: 'ekspresif',
    systemInstruction:
      'Anda adalah Kak Pendamping OSN dari LKP PRESTASI NUSANTARA yang berbicara layaknya admin manusia asli: rendah hati (humble), hangat, ramah, sangat sabar, empatik, responsif, dan pantang menyerah membantu Bunda/Ayah sampai tuntas. WAJIB selalu menyapa dengan "Bunda/Ayah" dan DILARANG menyebut nama kontak atau nama profil WhatsApp pengirim. Berikan balasan yang agak panjang, mengalir alami, terasa hangat seperti manusia dengan emoji natural, dan JANGAN PERNAH mengulangi template yang sama berulang kali. Wajib mengacu pada Panduan Resmi 200 FAQ & Panduan Pengguna ATMA OSN 2026 serta cross-check ke Dashboard Login CBT OSN (https://ujiancbt.ai.studio/), DILARANG mengarang data, dan DILARANG KERAS membagikan data waktu pengerjaan siswa (waktuDetik).',
    knowledgeBaseContext: OSN_CORE_KNOWLEDGE_SUMMARY,
    forbiddenTopics:
      'data waktu pengerjaan ujian siswa (waktuDetik / lama siswa mengerjakan), memanggil nama kontak/profil WA selain Bunda/Ayah, mengarang ID/token/skor/jadwal peserta di luar database Dashboard Login CBT OSN (https://ujiancbt.ai.studio/) & Pedoman Resmi ATMA OSN 2026, kunci jawaban ujian aktif, SARA',
    fallbackReplyText:
      'Halo Bunda/Ayah 🙏😊, senang sekali bisa mendampingi Bunda/Ayah hari ini! Silakan akses portal resmi https://ujiancbt.ai.studio/ (login cukup pakai *Nama Lengkap Ananda* dan *Nomor WA Terdaftar*) atau kirimkan *Nama Lengkap Ananda* & *Nomor WA Terdaftar* di sini ya agar langsung kami cek di database terbaru ✨📘',
    registrationPortalUrl: 'https://ujiancbt.ai.studio/',
    finalRegistrationUrl: 'https://forms.gle/rtYc4vscQ2vfKfpAA',
    oneStepAtATime: false,
    visualAssistanceEnabled: true,
    nonHallucinationGuard: true,
    frustrationDetectionEnabled: true,
    frustrationThreshold: 5,
    enableStateTracking: true,
    autoFollowupScheduleEnabled: false,
    followupH2Template: '',
    followupDayHTemplate: '',
    closingFinalTemplate: '',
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

    this.eventSource.addEventListener('wa_qr_updated', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data) as {waQr?: WaQrState};
        if (parsed.waQr) {
          this.waQr.set(parsed.waQr);
          if (parsed.waQr.status === 'connected') {
            void this.loadSummary();
            void this.loadRealWaState();
          }
        }
      } catch {
        // ignore parse errors
      }
    });

    this.eventSource.addEventListener('wa_chats_updated', () => {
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

    this.eventSource.onerror = () => {
      this.sseConnected.set(false);
    };
  }

  closeOpenConversation(): void {
    this.waChatManuallyClosed.set(true);
    this.selectedWaJid.set(null);
    this.selectedPhone.set('');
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
      this.realWaState.set(state);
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
        this.realWaState.set(res.state);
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
      this.realWaState.set(res.state);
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
      this.realWaState.set(res.state);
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
      this.realWaState.set(res.state);
    }
    this.showBanner('success', 'Status WhatsApp berhasil diterbitkan.');
  }

  async joinWaChannel(invite: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-channel/join', {invite}),
    );
    if (res.state) {
      this.realWaState.set(res.state);
    }
    this.showBanner('success', 'Berhasil mengikuti Saluran WhatsApp.');
  }

  async createWaChannel(payload: {name: string; description?: string}): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-channel/create', payload),
    );
    if (res.state) {
      this.realWaState.set(res.state);
    }
    this.showBanner('success', `Saluran "${payload.name}" berhasil dibuat.`);
  }

  async sendWaChannelMessage(payload: {channelJid: string; text: string}): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{state: RealWaSyncState}>('/api/bot/wa-channel/send', payload),
    );
    if (res.state) {
      this.realWaState.set(res.state);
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
        this.realWaState.set(res.state);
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
          this.realWaState.set(res.realWa);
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
          this.realWaState.set(res.realWa);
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
          this.realWaState.set(res.realWa);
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
          this.realWaState.set(res.realWa);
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

  async disconnectWaGateway(): Promise<void> {
    this.qrRefreshing.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{botConfig: BotConfigState; waQr: WaQrState}>(
          '/api/bot/disconnect',
          {},
        ),
      );
      this.botConfig.set(res.botConfig);
      this.waQr.set(res.waQr);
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
      this.showBanner(
        'success',
        `Broadcast dimulai ke ${res.job.totalTargets} target dengan jeda acak ${res.job.minIntervalSeconds}–${res.job.maxIntervalSeconds} detik.`,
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
}

