import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  BackgroundDaemonStatus,
  BroadcastAttachmentPayload,
  ChatAttentionFlag,
  FinalistClosingFollowUpSnapshot,
  LegacyFollowUpSnapshot,
  OsnBidang,
  RealWaChatItem,
  RealWaMessageItem,
  RealWaSyncState,
  RegisteredParticipantAutomationSnapshot,
  SavedOsnContactsSnapshot,
  StageReminderDispatchResult,
  StageReminderRound,
  WaAccountSessionSummary,
  WaChannelItem,
  WaChannelPost,
  WaGroupMemberInfo,
  WaGroupWithMembers,
  WaMultiSessionSnapshot,
  WaQrState,
  WaQueueStats,
  WaStatusEntry,
  WaWarmConfig,
  WaWarmSnapshot,
  WarmTargetItem,
} from '../app/core/osn-models';
import {
  assessChatAttentionFlag,
  buildComplaintApologyRestructuringReply,
  buildLupaIdSyncedReply,
  buildManualWaRegistrationConfirmationReply,
  buildRegistrationConfirmationMessage,
  buildSimulasiFollowUpMessage,
  buildStageReminderMessage,
  buildUniqueLegacyFollowUpCaption,
  buildUnregisteredLeadFollowUpMessage,
  canPinItem,
  classifyWaDisconnectAction,
  computeHumanReplyDelayMs,
  computeNextScheduleExecution,
  deBotifyWhatsAppReply,
  detectPreviousSeasonComplaint,
  ensureViaPersonaFormatting,
  evaluateAntiBanLegacyFollowUpSlot,
  evaluateFollowUpAntiSpamGuard,
  evaluateOutboundDuplicateGuard,
  evaluateSopSpecialTransition,
  filterParticipantsPendingRound,
  findSyncedParticipant,
  formatOsnParticipantContactName,
  formatSyncedDatabaseContextForAi,
  formatWhatsAppParagraphs,
  hasParticipantCompletedRound,
  humanizeAutomationReplyFallback,
  isLowSignalAckMessage,
  isScheduleInquiryText,
  isValidRegisteredParticipantForConfirmation,
  matchAutomationAutoReply,
  matchWorkflowRule,
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
  needsLiveCbtCrossCheck,
  normalizeWaPhoneDigits,
  parseBroadcastPhoneListCsv,
  parseManualWaRegistration,
  parseWhatsAppCommand,
  pickRotatingFollowUpImage,
  renderPersonalizationTemplate,
  renderWorkflowVariables,
  selectUnansweredChatsToReply,
  sortChatsPinnedFirst,
} from '../app/core/osn-logic';
import {
  buildOfficialOlympiadScheduleSummary,
  buildUniqueFinalistClosingMessage,
  FINAL_TICKET_GATEKEEPING_FORM_URL,
  hasParticipantClosedFinalTicket,
  hasParticipantCompletedFinalRound,
  shouldBypassTemplateForGeminiAi,
} from '../app/core/osn-schedule-and-finalist';
import { classifyIncomingWaMessage } from '../app/core/wa-analytics';
import {
  buildSessionScopedUrl,
  buildWaSessionsSnapshot,
  DEFAULT_WA_SESSION_ID,
  DEFAULT_WA_SESSION_LABEL,
  formatBroadcastSenderSummary,
  generateNewWaSessionId,
  isPrimaryWaSession,
  MAX_WA_SESSIONS,
  pickNextBroadcastSenderSession,
  pickPreferredConnectedSessionId,
  resolveBroadcastSenderPool,
  resolveDefaultWaSessionLabel,
  resolveFallbackActiveSessionId,
  resolveWaSessionStoragePaths,
  sanitizeWaSessionId,
  selectBroadcastEligibleSessions,
  type BroadcastSenderPoolResolution,
} from '../app/core/wa-multi-session';
import {
  computeCrossChatPacingGapMs,
  computeHumanReplyTimingPlan,
  computeRandomizedPollIntervalMs,
  computeUltraRandomBroadcastDelayMs,
  sampleOrganicRandomMs,
} from '../app/core/wa-anti-spam-pacing';
import { WhatsAppReplyQueue } from '../app/core/wa-reply-queue';
import {
  formatWarmGreetingName,
  getWarmMinIntervalMs,
  getWibClockInfo,
  isDuplicateWarmMessage,
  isWithinWarmActiveHours,
  pickNextWarmTarget,
  pickUniqueMotivationalMessage,
  resolveWarmDelayMs,
} from '../app/core/wa-warming';
import {
  extractWaMessageDetails,
  isDisplayableWaJid,
  isPhantomContactOnlyChat,
  normalizeWaJid,
  normalizeWaTimestampMs,
  resolveUnreadCountWithReadGuard,
} from '../app/core/wa-sync-utils';
import {
  broadcastRealtimeEvent,
  getAutomationSnapshot,
  getBotConfig,
  getBotWorkflowConfig,
  getBroadcastJobById,
  getChatHistoryPromptContextForPhone,
  getContactLabelsForKey,
  getDueFinalistClosingFollowUps,
  getDueRegisteredSimulasiFollowUps,
  getDueUnregisteredLeadFollowUps,
  getExternalBridgeSnapshot,
  getFinalistClosingFollowUpSnapshot,
  getLabelsSnapshot,
  getLegacyFollowUpConfig,
  getLegacyFollowUpContactById,
  getLegacyFollowUpImages,
  getLegacyFollowUpRecentCaptions,
  getLegacyFollowUpSnapshot,
  getNextPendingLegacyFollowUpContact,
  getParticipantStateByJid,
  getParticipantStates,
  getRecentFinalistFollowUpMessages,
  getRecentWarmMessages,
  getRegisteredAutomationRecordByKey,
  getRegisteredAutomationSnapshot,
  getSavedOsnContactByJidOrPhone,
  getSavedOsnContactsSnapshot,
  getWarmSnapshot,
  handleBotInteraction,
  incrementAutomationRuleHit,
  logNotification,
  markContactManualWaRegistered,
  markContactNeedsAdminHandling,
  markFinalistFollowUpDispatched,
  markLeadFollowUpDispatched,
  markLeadOutboundInteraction,
  markLegacyContactSyncedToWa,
  markRegistrationConfirmed,
  markSimulasiFollowUpDispatched,
  markWaContactSynced,
  recomputeAllAutoLabels,
  recordLeadInboundForFollowUp,
  recordLegacyFollowUpDispatchResult,
  recordMessageAnalytics,
  recordWarmDispatchResult,
  recordWorkflowExecution,
  syncFinalistClosingFollowUps,
  syncLeadFollowUpsWithCbtDb,
  syncLegacyFollowUpWithCbtDb,
  syncParticipantStateWithDb,
  syncSavedContactsAndRegisteredAutomation,
  trackParticipantInteraction,
  updateBotConfig,
  updateBroadcastRecipientResult,
  updateScheduledMessageExecution,
  updateWarmConfig,
  upsertSavedLeadContact,
} from '../db/repository.js';
import {
  buildNonSurrenderFallbackReply,
  generateLeadFollowUpWithAi,
  generateNaturalWarmingMessage,
  generateUniqueLegacyFollowUpCaptionWithAi,
  rewriteAutomationReplyNaturally,
  rewriteBroadcastMessageWithAi,
  rewriteFinalistClosingMessageWithGemini,
  solveOsnQueryWithHighThinking,
} from '../lib/gemini.js';
import {
  crossCheckExternalCbtDataNow,
  pushUpdateToExternalApp,
  startExternalBridgeSyncLoop,
} from './external-bridge.js';

type BaileysModule = typeof import('@whiskeysockets/baileys');
type BaileysSocket = ReturnType<BaileysModule['makeWASocket']>;
type WAMessage = import('@whiskeysockets/baileys').WAMessage;
type WAMessageKey = import('@whiskeysockets/baileys').WAMessageKey;
type GroupMetadata = import('@whiskeysockets/baileys').GroupMetadata;
type ProtoIMessage = import('@whiskeysockets/baileys').proto.IMessage;

const WA_SESSION_DIR = join(process.cwd(), '.wa-session');
const SESSIONS_INDEX_FILE = join(WA_SESSION_DIR, 'sessions-index.json');
const RAW_PROTO_CACHE_LIMIT = 2500;
const MEDIA_CACHE_LIMIT = 45;

interface WaGatewayRuntimeState {
  daemonStartedAt: string;
  daemonStartedMs: number;
  daemonWatchdogTimer: ReturnType<typeof setInterval> | null;
  sessionsBroadcastTimer: ReturnType<typeof setTimeout> | null;
  messagesProcessedInBackground: number;
  lastActivityAt: string | null;
  sessionMap: Map<string, WaSessionContext>;
  activeSessionId: string;
  registryInitialized: boolean;
  warmTimer: ReturnType<typeof setTimeout> | null;
  warmCycleRunning: boolean;
  recentWarmPreviewHistory: string[];
  automationScheduleTimer: ReturnType<typeof setInterval> | null;
  automationScheduleBusy: boolean;
  leadFollowUpTimer: ReturnType<typeof setInterval> | null;
  leadFollowUpBusy: boolean;
  registeredAutomationTimer: ReturnType<typeof setInterval> | null;
  registeredAutomationBusy: boolean;
  legacyFollowUpTimer: ReturnType<typeof setInterval> | null;
  legacyFollowUpBusy: boolean;
  unansweredSweepTimer: ReturnType<typeof setInterval> | null;
  unansweredSweepBusy: boolean;
  recentAutomationOutputsByRule: Map<string, string[]>;
  recentFollowUpOutputs: string[];
  lastFollowUpAtByJid: Map<string, number>;
}

const WA_GATEWAY_RUNTIME_KEY = Symbol.for('osn.waGateway.runtime.v1');

function getGatewayRuntime(): WaGatewayRuntimeState {
  const g = globalThis as Record<PropertyKey, unknown>;
  const existing = g[WA_GATEWAY_RUNTIME_KEY] as WaGatewayRuntimeState | undefined;
  if (existing) {
    if (!existing.recentAutomationOutputsByRule) {
      existing.recentAutomationOutputsByRule = new Map<string, string[]>();
    }
    if (!Array.isArray(existing.recentFollowUpOutputs)) {
      existing.recentFollowUpOutputs = [];
    }
    if (!existing.lastFollowUpAtByJid) {
      existing.lastFollowUpAtByJid = new Map<string, number>();
    }
    if (existing.unansweredSweepTimer === undefined) {
      existing.unansweredSweepTimer = null;
    }
    if (existing.unansweredSweepBusy === undefined) {
      existing.unansweredSweepBusy = false;
    }
    return existing;
  }
  const created: WaGatewayRuntimeState = {
    daemonStartedAt: new Date().toISOString(),
    daemonStartedMs: Date.now(),
    daemonWatchdogTimer: null,
    sessionsBroadcastTimer: null,
    messagesProcessedInBackground: 0,
    lastActivityAt: null,
    sessionMap: new Map<string, WaSessionContext>(),
    activeSessionId: DEFAULT_WA_SESSION_ID,
    registryInitialized: false,
    warmTimer: null,
    warmCycleRunning: false,
    recentWarmPreviewHistory: [],
    automationScheduleTimer: null,
    automationScheduleBusy: false,
    leadFollowUpTimer: null,
    leadFollowUpBusy: false,
    registeredAutomationTimer: null,
    registeredAutomationBusy: false,
    legacyFollowUpTimer: null,
    legacyFollowUpBusy: false,
    unansweredSweepTimer: null,
    unansweredSweepBusy: false,
    recentAutomationOutputsByRule: new Map<string, string[]>(),
    recentFollowUpOutputs: [],
    lastFollowUpAtByJid: new Map<string, number>(),
  };
  g[WA_GATEWAY_RUNTIME_KEY] = created;
  return created;
}

const rt = getGatewayRuntime();

interface WaSessionContext {
  id: string;
  label: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;

  sessionDir: string;
  authDir: string;
  storeFile: string;
  mediaIndexFile: string;

  activeSocket: BaileysSocket | null;
  startInFlight: Promise<void> | null;
  socketGeneration: number;
  isSocketAlive: boolean;
  lastQrIssuedAtMs: number;
  lastQrViewerTouchMs: number;
  qrWaiters: ((state: WaQrState) => void)[];
  consecutive401Count: number;
  isExplicitManualLogout: boolean;
  authWriteChain: Promise<void>;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  postConnectTimer: ReturnType<typeof setTimeout> | null;
  stableReset401Timer: ReturnType<typeof setTimeout> | null;
  reconnectCount: number;
  storeLoaded: boolean;

  chatMetaMap: Map<
    string,
    {
      jid: string;
      name?: string;
      unreadCount: number;
      lastTimestamp: number;
      isGroup: boolean;
    }
  >;
  contactNameMap: Map<string, string>;
  lidToPnMap: Map<string, string>;
  pnToLidMap: Map<string, string>;
  messagesByJid: Map<string, RealWaMessageItem[]>;
  messageIdSet: Set<string>;
  oldestRawKeyMap: Map<string, { key: WAMessageKey; timestamp: number }>;
  statusUpdatesMap: Map<string, WaStatusEntry>;
  channelsMap: Map<string, WaChannelItem>;
  archivedChatSet: Set<string>;
  pinnedChatMap: Map<string, number>;
  pinnedMessageMap: Map<string, Record<string, number>>;
  deletedChatMap: Map<string, number>;
  locallyReadAtMap: Map<string, number>;
  senderCooldownMap: Map<string, number>;
  chatFlagMap: Map<string, ChatAttentionFlag>;
  pendingInboundBursts: Map<
    string,
    {
      timer: ReturnType<typeof setTimeout>;
      remoteJid: string;
      cleanJid: string;
      phone: string;
      senderName: string;
      isGroup: boolean;
      texts: string[];
      hasImage: boolean;
      mediaType?: string;
      lastMsgId?: string;
      lastMsgKey?: WAMessageKey;
    }
  >;
  inFlightAutoReplyJids: Set<string>;
  repliedInboundMsgIds: Set<string>;

  waReplyQueue: WhatsAppReplyQueue;
  outboundPaceChain: Promise<void>;
  lastOutboundSendAtMs: number;
  lastOutboundGapMs: number | null;
  lastReplyDelayMs: number | null;
  consecutiveOutboundCount: number;
  rawProtoMessageCache: Map<string, ProtoIMessage>;
  groupMetadataCache: Map<string, GroupMetadata>;
  unmappedLidLookupNegativeSet: Set<string>;
  historyChunkWaiters: (() => void)[];

  rawMediaMessageMap: Map<
    string,
    {
      msg: WAMessage;
      mimeType: string;
      mediaType: RealWaMessageItem['mediaType'];
      fileName?: string;
      thumbnailDataUrl?: string | null;
    }
  >;
  mediaBufferCache: Map<string, { buffer: Buffer; mimeType: string }>;
  avatarBufferCache: Map<
    string,
    | { buffer: Buffer; contentType: string; fetchedAt: number }
    | { none: true; fetchedAt: number; permanent?: boolean }
  >;
  avatarPendingSet: Set<string>;
  avatarQueue: string[];
  avatarWorkersRunning: number;

  selfJid: string | null;
  selfName: string | null;
  selfPhone: string | null;
  selfAvatarUrl: string | null;
  historySyncProgress: number | null;
  chatsBroadcastTimer: ReturnType<typeof setTimeout> | null;
  storeSaveTimer: ReturnType<typeof setTimeout> | null;
  currentQrState: WaQrState;
}

function createWaSessionContext(meta: {
  id: string;
  label: string;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}): WaSessionContext {
  const nowIso = new Date().toISOString();
  const paths = resolveWaSessionStoragePaths(WA_SESSION_DIR, meta.id);
  return {
    id: meta.id,
    label: meta.label,
    isDefault: meta.isDefault,
    createdAt: meta.createdAt || nowIso,
    updatedAt: meta.updatedAt || nowIso,
    sessionDir: paths.sessionDir,
    authDir: paths.authDir,
    storeFile: paths.storeFile,
    mediaIndexFile: paths.mediaIndexFile,
    activeSocket: null,
    startInFlight: null,
    socketGeneration: 0,
    isSocketAlive: false,
    lastQrIssuedAtMs: 0,
    lastQrViewerTouchMs: 0,
    qrWaiters: [],
    consecutive401Count: 0,
    isExplicitManualLogout: false,
    authWriteChain: Promise.resolve(),
    reconnectTimer: null,
    postConnectTimer: null,
    stableReset401Timer: null,
    reconnectCount: 0,
    storeLoaded: false,
    chatMetaMap: new Map(),
    contactNameMap: new Map(),
    lidToPnMap: new Map(),
    pnToLidMap: new Map(),
    messagesByJid: new Map(),
    messageIdSet: new Set(),
    oldestRawKeyMap: new Map(),
    statusUpdatesMap: new Map(),
    channelsMap: new Map(),
    archivedChatSet: new Set(),
    pinnedChatMap: new Map(),
    pinnedMessageMap: new Map(),
    deletedChatMap: new Map(),
    locallyReadAtMap: new Map(),
    senderCooldownMap: new Map(),
    chatFlagMap: new Map(),
    pendingInboundBursts: new Map(),
    inFlightAutoReplyJids: new Set(),
    repliedInboundMsgIds: new Set(),
    waReplyQueue: new WhatsAppReplyQueue({
      maxConcurrentWorkers: 8,
      sendGapMs: 3_200,
      sendJitterMs: 5_400,
      computeSendGapMs: ({ sendIndex, previousGapMs }) =>
        computeCrossChatPacingGapMs({
          sendIndex,
          previousGapMs,
          minGapMs: 3_200,
          maxGapMs: 11_800,
        }),
      maxRetries: 2,
      retryBaseDelayMs: 120,
    }),
    outboundPaceChain: Promise.resolve(),
    lastOutboundSendAtMs: 0,
    lastOutboundGapMs: null,
    lastReplyDelayMs: null,
    consecutiveOutboundCount: 0,
    rawProtoMessageCache: new Map(),
    groupMetadataCache: new Map(),
    unmappedLidLookupNegativeSet: new Set(),
    historyChunkWaiters: [],
    rawMediaMessageMap: new Map(),
    mediaBufferCache: new Map(),
    avatarBufferCache: new Map(),
    avatarPendingSet: new Set(),
    avatarQueue: [],
    avatarWorkersRunning: 0,
    selfJid: null,
    selfName: null,
    selfPhone: null,
    selfAvatarUrl: null,
    historySyncProgress: null,
    chatsBroadcastTimer: null,
    storeSaveTimer: null,
    currentQrState: {
      sessionId: meta.id,
      status: 'connecting',
      qrDataUrl: null,
      qrRaw: null,
      qrExpiresAt: null,
      pairingCode: null,
      mode: 'baileys_md',
      pairedPhone: null,
      pairedName: null,
      errorMessage: null,
      updatedAt: nowIso,
    },
  };
}

function saveSessionRegistry(): void {
  try {
    mkdirSync(WA_SESSION_DIR, { recursive: true });
    const payload = {
      activeSessionId: rt.activeSessionId,
      sessions: Array.from(rt.sessionMap.values()).map((s) => ({
        id: s.id,
        label: s.label,
        isDefault: s.isDefault,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      })),
    };
    writeFileSync(SESSIONS_INDEX_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // ignore registry persistence error
  }
}

function ensureRegistryInitialized(): void {
  if (rt.registryInitialized) return;
  rt.registryInitialized = true;
  mkdirSync(WA_SESSION_DIR, { recursive: true });

  let loadedActive = DEFAULT_WA_SESSION_ID;
  if (existsSync(SESSIONS_INDEX_FILE)) {
    try {
      const parsed = JSON.parse(readFileSync(SESSIONS_INDEX_FILE, 'utf8')) as {
        activeSessionId?: string;
        sessions?: {
          id?: string;
          label?: string;
          isDefault?: boolean;
          createdAt?: string;
          updatedAt?: string;
        }[];
      };
      if (typeof parsed.activeSessionId === 'string' && parsed.activeSessionId.trim()) {
        loadedActive = parsed.activeSessionId.trim();
      }
      if (Array.isArray(parsed.sessions)) {
        for (const item of parsed.sessions) {
          const id = typeof item?.id === 'string' ? item.id.trim() : '';
          if (!id || rt.sessionMap.has(id)) continue;
          const isDef = id === DEFAULT_WA_SESSION_ID || Boolean(item.isDefault);
          rt.sessionMap.set(
            id,
            createWaSessionContext({
              id,
              label:
                typeof item.label === 'string' && item.label.trim()
                  ? item.label.trim()
                  : isDef
                    ? DEFAULT_WA_SESSION_LABEL
                    : `Akun WA ${rt.sessionMap.size + 1}`,
              isDefault: isDef,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt,
            }),
          );
        }
      }
    } catch {
      // ignore malformed registry; recreate cleanly below
    }
  }

  if (!rt.sessionMap.has(DEFAULT_WA_SESSION_ID)) {
    rt.sessionMap.set(
      DEFAULT_WA_SESSION_ID,
      createWaSessionContext({
        id: DEFAULT_WA_SESSION_ID,
        label: DEFAULT_WA_SESSION_LABEL,
        isDefault: true,
      }),
    );
  }

  rt.activeSessionId = rt.sessionMap.has(loadedActive) ? loadedActive : DEFAULT_WA_SESSION_ID;
  for (const ctx of rt.sessionMap.values()) {
    loadPersistedStore(ctx);
  }
  saveSessionRegistry();
}

function getActiveSessionContext(): WaSessionContext {
  ensureRegistryInitialized();
  return (
    rt.sessionMap.get(rt.activeSessionId) ??
    rt.sessionMap.get(DEFAULT_WA_SESSION_ID)!
  );
}

function resolveTargetSession(sessionId?: string | null): WaSessionContext {
  ensureRegistryInitialized();
  const clean = sessionId?.trim();
  if (clean && rt.sessionMap.has(clean)) {
    return rt.sessionMap.get(clean)!;
  }
  return getActiveSessionContext();
}

function pickDispatchSessionContext(preferredSessionId?: string | null): WaSessionContext | null {
  ensureRegistryInitialized();
  const candidates = Array.from(rt.sessionMap.values()).map((ctx) => ({
    id: ctx.id,
    status: ctx.currentQrState.status,
  }));
  const chosenId = pickPreferredConnectedSessionId(
    candidates,
    preferredSessionId,
    rt.activeSessionId,
  );
  if (!chosenId) return null;
  const ctx = rt.sessionMap.get(chosenId);
  if (!ctx || !ctx.activeSocket || !ctx.isSocketAlive || ctx.currentQrState.status !== 'connected') {
    return null;
  }
  return ctx;
}

/**
 * Resolves live connected secondary broadcast accounts (strictly Akun ke-2 & Akun ke-3).
 * Cross-checks live Baileys sockets so stale disconnected sessions are excluded,
 * and NEVER includes Akun Utama (default).
 */
export function resolveLiveBroadcastSenderPool(
  requestedSessionIds?: string[] | null,
): BroadcastSenderPoolResolution {
  ensureRegistryInitialized();
  const summaries: WaAccountSessionSummary[] = Array.from(rt.sessionMap.values()).map((ctx) => {
    const summary = toSessionSummary(ctx);
    const liveReady = Boolean(
      ctx.activeSocket && ctx.isSocketAlive && ctx.currentQrState.status === 'connected',
    );
    return liveReady
      ? { ...summary, status: 'connected' }
      : { ...summary, status: summary.status === 'connected' ? 'connecting' : summary.status };
  });
  return resolveBroadcastSenderPool(summaries, requestedSessionIds);
}

function syncBotConfigToSession(ctx: WaSessionContext): void {
  if (ctx.id !== rt.activeSessionId) return;
  const connected = ctx.currentQrState.status === 'connected';
  updateBotConfig({
    gatewayConnected: connected,
    botPhoneNumber: connected
      ? ctx.selfPhone || ctx.currentQrState.pairedPhone || '+62 811-2026-051'
      : '+62 811-2026-051',
    botName:
      connected && (ctx.selfName || ctx.currentQrState.pairedName)
        ? `OSN Bot (${ctx.selfName || ctx.currentQrState.pairedName})`
        : ctx.label || 'OSN Official Bot',
  });
}

function toSessionSummary(ctx: WaSessionContext): WaAccountSessionSummary {
  let unreadTotal = 0;
  for (const meta of ctx.chatMetaMap.values()) {
    if (!ctx.archivedChatSet.has(meta.jid)) {
      unreadTotal += Math.max(0, meta.unreadCount ?? 0);
    }
  }
  return {
    id: ctx.id,
    label: ctx.label,
    isDefault: ctx.isDefault,
    status: ctx.currentQrState.status,
    pairedPhone: ctx.selfPhone || ctx.currentQrState.pairedPhone || null,
    pairedName: ctx.selfName || ctx.currentQrState.pairedName || null,
    selfAvatarUrl: ctx.selfAvatarUrl,
    chatCount: ctx.chatMetaMap.size,
    unreadTotal,
    hasSavedCredentials: hasSavedCredentials(ctx),
    isActive: ctx.id === rt.activeSessionId,
    createdAt: ctx.createdAt,
    updatedAt: ctx.updatedAt,
  };
}

export function getWaSessionsSnapshot(): WaMultiSessionSnapshot {
  ensureRegistryInitialized();
  const summaries = Array.from(rt.sessionMap.values()).map((ctx) => toSessionSummary(ctx));
  return buildWaSessionsSnapshot(summaries, rt.activeSessionId);
}

function broadcastSessionsSnapshotNow(): void {
  if (rt.sessionsBroadcastTimer) {
    clearTimeout(rt.sessionsBroadcastTimer);
    rt.sessionsBroadcastTimer = null;
  }
  broadcastRealtimeEvent('wa_sessions_updated', {
    snapshot: getWaSessionsSnapshot(),
  });
}

function scheduleSessionsBroadcast(): void {
  if (rt.sessionsBroadcastTimer) return;
  rt.sessionsBroadcastTimer = setTimeout(() => {
    rt.sessionsBroadcastTimer = null;
    broadcastRealtimeEvent('wa_sessions_updated', {
      snapshot: getWaSessionsSnapshot(),
    });
  }, 250);
}

function clearReconnectTimer(ctx: WaSessionContext): void {
  if (ctx.reconnectTimer) {
    clearTimeout(ctx.reconnectTimer);
    ctx.reconnectTimer = null;
  }
}

function hasSavedCredentials(ctx: WaSessionContext): boolean {
  return existsSync(join(ctx.authDir, 'creds.json'));
}

function migrateLegacyTmpWaSession(ctx: WaSessionContext): void {
  if (!ctx.isDefault) return;
  try {
    mkdirSync(WA_SESSION_DIR, { recursive: true });
    const legacyAuthDir = join(tmpdir(), 'osn-wa-bot-auth');
    if (
      !existsSync(join(ctx.authDir, 'creds.json')) &&
      existsSync(join(legacyAuthDir, 'creds.json'))
    ) {
      mkdirSync(ctx.authDir, { recursive: true });
      cpSync(legacyAuthDir, ctx.authDir, { recursive: true, force: false, errorOnExist: false });
    }
    const legacyStore = join(tmpdir(), 'osn-wa-store.json');
    if (!existsSync(ctx.storeFile) && existsSync(legacyStore)) {
      cpSync(legacyStore, ctx.storeFile, { force: false, errorOnExist: false });
    }
    const legacyMedia = join(tmpdir(), 'osn-wa-media-index.json');
    if (!existsSync(ctx.mediaIndexFile) && existsSync(legacyMedia)) {
      cpSync(legacyMedia, ctx.mediaIndexFile, { force: false, errorOnExist: false });
    }
  } catch {
    // ignore migration failure; existing session check handles cleanly
  }
}

function cacheRawProtoMessage(
  ctx: WaSessionContext,
  jid: string,
  id: string,
  message: ProtoIMessage | null | undefined,
): void {
  if (!jid || !id || !message) return;
  const key = `${jid}:${id}`;
  if (ctx.rawProtoMessageCache.size >= RAW_PROTO_CACHE_LIMIT && !ctx.rawProtoMessageCache.has(key)) {
    const oldest = ctx.rawProtoMessageCache.keys().next().value;
    if (oldest) ctx.rawProtoMessageCache.delete(oldest);
  }
  ctx.rawProtoMessageCache.set(key, message);
}

function resolveLidFromAuthDir(ctx: WaSessionContext, lidJid: string): string | null {
  const norm = normalizeWaJid(lidJid);
  if (!norm.endsWith('@lid')) return null;
  const cached = ctx.lidToPnMap.get(norm);
  if (cached) return cached;
  if (ctx.unmappedLidLookupNegativeSet.has(norm)) return null;
  const lidUser = norm.split('@')[0];
  if (!lidUser) return null;
  try {
    const revPath = join(ctx.authDir, `lid-mapping-${lidUser}_reverse.json`);
    if (existsSync(revPath)) {
      const pnUser = JSON.parse(readFileSync(revPath, 'utf8')) as unknown;
      if (typeof pnUser === 'string' && pnUser.trim()) {
        const pnJid = normalizeWaJid(`${pnUser.trim()}@s.whatsapp.net`);
        ctx.lidToPnMap.set(norm, pnJid);
        ctx.pnToLidMap.set(pnJid, norm);
        return pnJid;
      }
    }
  } catch {
    // ignore malformed mapping file
  }
  ctx.unmappedLidLookupNegativeSet.add(norm);
  return null;
}

function recomputeOldestKeyForJid(ctx: WaSessionContext, jid: string): void {
  const msgs = ctx.messagesByJid.get(jid);
  if (!msgs || msgs.length === 0) {
    ctx.oldestRawKeyMap.delete(jid);
    return;
  }
  const oldest = msgs[0];
  const existing = ctx.oldestRawKeyMap.get(jid);
  if (!existing || oldest.timestamp < existing.timestamp || !existing.key?.id) {
    ctx.oldestRawKeyMap.set(jid, {
      key: {
        remoteJid: jid,
        fromMe: oldest.fromMe,
        id: oldest.id,
      },
      timestamp: oldest.timestamp,
    });
  }
}

function notifyHistoryChunkWaiters(ctx: WaSessionContext): void {
  if (ctx.historyChunkWaiters.length === 0) return;
  const waiters = ctx.historyChunkWaiters;
  ctx.historyChunkWaiters = [];
  for (const wake of waiters) {
    wake();
  }
}

function loadPersistedStore(ctx: WaSessionContext): void {
  if (ctx.storeLoaded) return;
  ctx.storeLoaded = true;
  migrateLegacyTmpWaSession(ctx);
  try {
    if (!existsSync(join(ctx.authDir, 'creds.json')) || !existsSync(ctx.storeFile)) {
      return;
    }
    const raw = JSON.parse(readFileSync(ctx.storeFile, 'utf8')) as {
      chats?: [
        string,
        { jid: string; name?: string; unreadCount: number; lastTimestamp: number; isGroup: boolean },
      ][];
      contacts?: [string, string][];
      messages?: [string, RealWaMessageItem[]][];
      lidMappings?: [string, string][];
      oldestKeys?: [string, { key: WAMessageKey; timestamp: number }][];
      statuses?: WaStatusEntry[];
      channels?: WaChannelItem[];
      archivedChats?: string[];
      pinnedChats?: [string, number][];
      pinnedMessages?: [string, Record<string, number>][];
      deletedChats?: [string, number][];
      locallyReadChats?: [string, number][];
      chatFlags?: [string, ChatAttentionFlag][];
    };
    if (Array.isArray(raw.chatFlags)) {
      for (const [j, flag] of raw.chatFlags) {
        const clean = canonicalizeJid(ctx, j);
        if (clean && flag && (flag.color === 'yellow' || flag.color === 'red')) {
          ctx.chatFlagMap.set(clean, flag);
        }
      }
    }
    if (Array.isArray(raw.locallyReadChats)) {
      for (const [j, ts] of raw.locallyReadChats) {
        const clean = canonicalizeJid(ctx, j);
        if (clean && typeof ts === 'number' && ts > 0) {
          ctx.locallyReadAtMap.set(clean, Math.max(ctx.locallyReadAtMap.get(clean) ?? 0, ts));
        }
      }
    }
    if (Array.isArray(raw.archivedChats)) {
      for (const j of raw.archivedChats) {
        const clean = canonicalizeJid(ctx, j);
        if (clean) ctx.archivedChatSet.add(clean);
      }
    }
    if (Array.isArray(raw.pinnedChats)) {
      for (const [j, ts] of raw.pinnedChats) {
        const clean = canonicalizeJid(ctx, j);
        if (clean && typeof ts === 'number') ctx.pinnedChatMap.set(clean, ts);
      }
    }
    if (Array.isArray(raw.pinnedMessages)) {
      for (const [j, map] of raw.pinnedMessages) {
        const clean = canonicalizeJid(ctx, j);
        if (clean && map && typeof map === 'object') ctx.pinnedMessageMap.set(clean, map);
      }
    }
    if (Array.isArray(raw.deletedChats)) {
      for (const [j, ts] of raw.deletedChats) {
        const clean = canonicalizeJid(ctx, j);
        if (clean && typeof ts === 'number') ctx.deletedChatMap.set(clean, ts);
      }
    }
    if (Array.isArray(raw.statuses)) {
      for (const st of raw.statuses) {
        if (st?.id) {
          ctx.statusUpdatesMap.set(st.id, {
            ...st,
            mediaUrl: st.mediaUrl
              ? buildSessionScopedUrl('/api/bot/media', { jid: 'status@broadcast', id: st.id }, ctx.id)
              : st.mediaUrl,
          });
        }
      }
    }
    if (Array.isArray(raw.channels)) {
      for (const ch of raw.channels) {
        if (ch?.jid) ctx.channelsMap.set(ch.jid, ch);
      }
    }
    if (Array.isArray(raw.lidMappings)) {
      for (const [lid, pn] of raw.lidMappings) {
        const cleanLid = normalizeWaJid(lid);
        const cleanPn = normalizeWaJid(pn);
        if (cleanLid && cleanPn && cleanLid !== cleanPn) {
          ctx.lidToPnMap.set(cleanLid, cleanPn);
          ctx.pnToLidMap.set(cleanPn, cleanLid);
        }
      }
    }
    if (Array.isArray(raw.contacts)) {
      for (const [k, v] of raw.contacts) {
        const jid = canonicalizeJid(ctx, k);
        if (jid && v) ctx.contactNameMap.set(jid, v);
      }
    }
    if (Array.isArray(raw.messages)) {
      for (const [rawJid, list] of raw.messages) {
        const jid = canonicalizeJid(ctx, rawJid);
        if (!isDisplayableWaJid(jid) || !Array.isArray(list)) continue;
        const existing = ctx.messagesByJid.get(jid) ?? [];
        for (const m of list) {
          const dedupKey = `${jid}:${m.id}`;
          if (!ctx.messageIdSet.has(dedupKey)) {
            ctx.messageIdSet.add(dedupKey);
            existing.push({
              ...m,
              jid,
              mediaUrl: m.mediaUrl
                ? buildSessionScopedUrl('/api/bot/media', { jid, id: m.id }, ctx.id)
                : m.mediaUrl,
            });
          }
        }
        existing.sort((a, b) => a.timestamp - b.timestamp);
        ctx.messagesByJid.set(jid, existing);
      }
    }
    let prunedOrMerged = false;
    if (Array.isArray(raw.chats)) {
      for (const [rawKey, meta] of raw.chats) {
        const jid = canonicalizeJid(ctx, meta?.jid || rawKey);
        if (!isDisplayableWaJid(jid)) {
          prunedOrMerged = true;
          continue;
        }
        const msgCount = ctx.messagesByJid.get(jid)?.length ?? 0;
        const candidate = {
          jid,
          name: meta.name || ctx.contactNameMap.get(jid),
          unreadCount: Math.max(0, meta.unreadCount ?? 0),
          lastTimestamp: meta.lastTimestamp ?? 0,
          isGroup: jid.endsWith('@g.us'),
        };
        if (isPhantomContactOnlyChat(candidate, msgCount)) {
          prunedOrMerged = true;
          continue;
        }
        const prev = ctx.chatMetaMap.get(jid);
        const lastTs = Math.max(prev?.lastTimestamp ?? 0, candidate.lastTimestamp);
        const guardedUnread = resolveUnreadCountWithReadGuard({
          incomingUnread: prev ? Math.max(prev.unreadCount, candidate.unreadCount) : candidate.unreadCount,
          existingUnread: 0,
          lastMarkedReadAtMs: ctx.locallyReadAtMap.get(jid) ?? 0,
          effectiveTimestampMs: lastTs,
        });
        ctx.chatMetaMap.set(jid, {
          jid,
          name: prev?.name || candidate.name,
          unreadCount: guardedUnread,
          lastTimestamp: lastTs,
          isGroup: jid.endsWith('@g.us'),
        });
      }
    }
    if (Array.isArray(raw.oldestKeys)) {
      for (const [rawKey, v] of raw.oldestKeys) {
        const jid = canonicalizeJid(ctx, rawKey);
        if (!isDisplayableWaJid(jid) || !v?.key) continue;
        const prev = ctx.oldestRawKeyMap.get(jid);
        if (!prev || v.timestamp < prev.timestamp) {
          ctx.oldestRawKeyMap.set(jid, v);
        }
      }
    }
    for (const jid of ctx.messagesByJid.keys()) {
      recomputeOldestKeyForJid(ctx, jid);
    }
    if (existsSync(ctx.mediaIndexFile)) {
      const mediaRaw = JSON.parse(readFileSync(ctx.mediaIndexFile, 'utf8')) as [
        string,
        {
          msg: WAMessage;
          mimeType: string;
          mediaType: RealWaMessageItem['mediaType'];
          fileName?: string;
          thumbnailDataUrl?: string | null;
        },
      ][];
      if (Array.isArray(mediaRaw)) {
        for (const [k, v] of mediaRaw) {
          const sepIdx = k.lastIndexOf(':');
          if (sepIdx > 0) {
            const rawJ = k.slice(0, sepIdx);
            const id = k.slice(sepIdx + 1);
            const canon = canonicalizeJid(ctx, rawJ);
            ctx.rawMediaMessageMap.set(`${canon}:${id}`, v);
          } else {
            ctx.rawMediaMessageMap.set(k, v);
          }
        }
      }
    }
    if (prunedOrMerged) {
      scheduleSaveStore(ctx);
    }
  } catch {
    // ignore corrupt cache file
  }
}

function scheduleSaveStore(ctx: WaSessionContext): void {
  if (ctx.storeSaveTimer) return;
  ctx.storeSaveTimer = setTimeout(() => {
    ctx.storeSaveTimer = null;
    try {
      mkdirSync(ctx.sessionDir, { recursive: true });
      const payload = {
        chats: Array.from(ctx.chatMetaMap.entries()),
        contacts: Array.from(ctx.contactNameMap.entries()),
        lidMappings: Array.from(ctx.lidToPnMap.entries()),
        oldestKeys: Array.from(ctx.oldestRawKeyMap.entries()),
        messages: Array.from(ctx.messagesByJid.entries()).map(([jid, msgs]) => [
          jid,
          msgs.slice(-1000),
        ]),
        statuses: Array.from(ctx.statusUpdatesMap.values()).slice(-150),
        channels: Array.from(ctx.channelsMap.values()).slice(0, 100),
        archivedChats: Array.from(ctx.archivedChatSet),
        pinnedChats: Array.from(ctx.pinnedChatMap.entries()),
        pinnedMessages: Array.from(ctx.pinnedMessageMap.entries()),
        deletedChats: Array.from(ctx.deletedChatMap.entries()),
        locallyReadChats: Array.from(ctx.locallyReadAtMap.entries()),
        chatFlags: Array.from(ctx.chatFlagMap.entries()),
      };
      writeFileSync(ctx.storeFile, JSON.stringify(payload), 'utf8');
      const mediaEntries = Array.from(ctx.rawMediaMessageMap.entries()).slice(-800);
      writeFileSync(ctx.mediaIndexFile, JSON.stringify(mediaEntries), 'utf8');
    } catch {
      // ignore disk write errors
    }
  }, 800);
}

function scheduleChatsBroadcast(ctx: WaSessionContext): void {
  if (ctx.chatsBroadcastTimer) return;
  ctx.chatsBroadcastTimer = setTimeout(() => {
    ctx.chatsBroadcastTimer = null;
    broadcastRealtimeEvent('wa_chats_updated', {
      sessionId: ctx.id,
      connected: ctx.currentQrState.status === 'connected',
      historySyncProgress: ctx.historySyncProgress,
      chatCount: ctx.chatMetaMap.size,
      statusCount: ctx.statusUpdatesMap.size,
      channelCount: ctx.channelsMap.size,
    });
    scheduleSessionsBroadcast();
  }, 250);
}

function clearAllRealWaData(ctx: WaSessionContext): void {
  ctx.chatMetaMap.clear();
  ctx.contactNameMap.clear();
  ctx.lidToPnMap.clear();
  ctx.pnToLidMap.clear();
  ctx.unmappedLidLookupNegativeSet.clear();
  ctx.messagesByJid.clear();
  ctx.messageIdSet.clear();
  ctx.oldestRawKeyMap.clear();
  ctx.statusUpdatesMap.clear();
  ctx.channelsMap.clear();
  ctx.archivedChatSet.clear();
  ctx.pinnedChatMap.clear();
  ctx.pinnedMessageMap.clear();
  ctx.deletedChatMap.clear();
  ctx.locallyReadAtMap.clear();
  ctx.chatFlagMap.clear();
  for (const b of ctx.pendingInboundBursts.values()) {
    clearTimeout(b.timer);
  }
  ctx.pendingInboundBursts.clear();
  ctx.inFlightAutoReplyJids.clear();
  ctx.repliedInboundMsgIds.clear();
  ctx.rawProtoMessageCache.clear();
  ctx.groupMetadataCache.clear();
  ctx.rawMediaMessageMap.clear();
  ctx.mediaBufferCache.clear();
  ctx.avatarBufferCache.clear();
  ctx.avatarPendingSet.clear();
  ctx.avatarQueue.length = 0;
  ctx.historyChunkWaiters = [];
  ctx.selfJid = null;
  ctx.selfName = null;
  ctx.selfPhone = null;
  ctx.selfAvatarUrl = null;
  ctx.historySyncProgress = null;
  try {
    rmSync(ctx.storeFile, { force: true });
    rmSync(ctx.mediaIndexFile, { force: true });
  } catch {
    // ignore
  }
}

function setQrState(ctx: WaSessionContext, patch: Partial<WaQrState>): WaQrState {
  const prevStatus = ctx.currentQrState.status;
  const prevPhone = ctx.currentQrState.pairedPhone;
  const nowIso = new Date().toISOString();
  ctx.updatedAt = nowIso;
  ctx.currentQrState = {
    ...ctx.currentQrState,
    ...patch,
    sessionId: ctx.id,
    updatedAt: nowIso,
  };
  broadcastRealtimeEvent('wa_qr_updated', {
    sessionId: ctx.id,
    waQr: ctx.currentQrState,
  });
  if (
    patch.status !== undefined && patch.status !== prevStatus ||
    patch.pairedPhone !== undefined && patch.pairedPhone !== prevPhone
  ) {
    scheduleSessionsBroadcast();
  }
  if (
    ctx.currentQrState.qrDataUrl ||
    ctx.currentQrState.status === 'connected' ||
    ctx.currentQrState.status === 'error'
  ) {
    const waiters = ctx.qrWaiters;
    ctx.qrWaiters = [];
    for (const resolve of waiters) {
      resolve(ctx.currentQrState);
    }
  }
  return { ...ctx.currentQrState };
}

function formatJidPhone(ctx: WaSessionContext, jid: string | undefined | null): string {
  if (!jid) return '+62 811-2026-051';
  const mapped = ctx.lidToPnMap.get(jid) ?? jid;
  const rawDigits = mapped.split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!rawDigits) return mapped.split('@')[0];
  return `+${rawDigits}`;
}

function canonicalizeJid(ctx: WaSessionContext, jid: string): string {
  const norm = normalizeWaJid(jid);
  if (!norm) return '';
  const mapped = ctx.lidToPnMap.get(norm);
  if (mapped) return mapped;
  if (norm.endsWith('@lid')) {
    return resolveLidFromAuthDir(ctx, norm) ?? norm;
  }
  return norm;
}

function mergeLidIntoPn(ctx: WaSessionContext, lidJid: string, pnJid: string): void {
  if (!lidJid || !pnJid) return;
  const cleanLid = normalizeWaJid(lidJid);
  const cleanPn = normalizeWaJid(pnJid);
  if (!cleanLid || !cleanPn || cleanLid === cleanPn) return;
  if (!cleanLid.endsWith('@lid') && cleanPn.endsWith('@lid')) {
    mergeLidIntoPn(ctx, cleanPn, cleanLid);
    return;
  }

  ctx.lidToPnMap.set(cleanLid, cleanPn);
  ctx.pnToLidMap.set(cleanPn, cleanLid);
  ctx.unmappedLidLookupNegativeSet.delete(cleanLid);

  const lidName = ctx.contactNameMap.get(cleanLid);
  if (lidName && !ctx.contactNameMap.has(cleanPn)) {
    ctx.contactNameMap.set(cleanPn, lidName);
  }

  const lidReadAt = ctx.locallyReadAtMap.get(cleanLid) ?? 0;
  const pnReadAt = ctx.locallyReadAtMap.get(cleanPn) ?? 0;
  const mergedReadAt = Math.max(lidReadAt, pnReadAt);
  if (mergedReadAt > 0) {
    ctx.locallyReadAtMap.set(cleanPn, mergedReadAt);
    ctx.locallyReadAtMap.delete(cleanLid);
  }

  const lidMeta = ctx.chatMetaMap.get(cleanLid);
  if (lidMeta) {
    const pnMeta = ctx.chatMetaMap.get(cleanPn);
    const mergedTs = Math.max(pnMeta?.lastTimestamp ?? 0, lidMeta.lastTimestamp);
    const mergedUnread = resolveUnreadCountWithReadGuard({
      incomingUnread: (pnMeta?.unreadCount ?? 0) || lidMeta.unreadCount,
      lastMarkedReadAtMs: mergedReadAt,
      effectiveTimestampMs: mergedTs,
    });
    ctx.chatMetaMap.set(cleanPn, {
      jid: cleanPn,
      name: pnMeta?.name || lidMeta.name,
      unreadCount: mergedUnread,
      lastTimestamp: mergedTs,
      isGroup: cleanPn.endsWith('@g.us'),
    });
    ctx.chatMetaMap.delete(cleanLid);
  }

  const lidMsgs = ctx.messagesByJid.get(cleanLid);
  if (lidMsgs && lidMsgs.length > 0) {
    const existing = ctx.messagesByJid.get(cleanPn) ?? [];
    for (const m of lidMsgs) {
      const k = `${cleanPn}:${m.id}`;
      ctx.messageIdSet.delete(`${cleanLid}:${m.id}`);
      if (!ctx.messageIdSet.has(k)) {
        ctx.messageIdSet.add(k);
        existing.push({
          ...m,
          jid: cleanPn,
          mediaUrl: m.mediaUrl
            ? buildSessionScopedUrl('/api/bot/media', { jid: cleanPn, id: m.id }, ctx.id)
            : m.mediaUrl,
        });
      }
      const oldMedia = ctx.rawMediaMessageMap.get(`${cleanLid}:${m.id}`);
      if (oldMedia) {
        if (!ctx.rawMediaMessageMap.has(k)) ctx.rawMediaMessageMap.set(k, oldMedia);
        ctx.rawMediaMessageMap.delete(`${cleanLid}:${m.id}`);
      }
      const oldBuf = ctx.mediaBufferCache.get(`${cleanLid}:${m.id}`);
      if (oldBuf) {
        if (!ctx.mediaBufferCache.has(k)) ctx.mediaBufferCache.set(k, oldBuf);
        ctx.mediaBufferCache.delete(`${cleanLid}:${m.id}`);
      }
      const oldProto = ctx.rawProtoMessageCache.get(`${cleanLid}:${m.id}`);
      if (oldProto) {
        if (!ctx.rawProtoMessageCache.has(k)) ctx.rawProtoMessageCache.set(k, oldProto);
        ctx.rawProtoMessageCache.delete(`${cleanLid}:${m.id}`);
      }
    }
    existing.sort((a, b) => a.timestamp - b.timestamp);
    ctx.messagesByJid.set(cleanPn, existing);
    ctx.messagesByJid.delete(cleanLid);
  }

  const lidOldest = ctx.oldestRawKeyMap.get(cleanLid);
  if (lidOldest) {
    const pnOldest = ctx.oldestRawKeyMap.get(cleanPn);
    if (!pnOldest || lidOldest.timestamp < pnOldest.timestamp) {
      ctx.oldestRawKeyMap.set(cleanPn, lidOldest);
    }
    ctx.oldestRawKeyMap.delete(cleanLid);
  }

  const lidAvatar = ctx.avatarBufferCache.get(cleanLid);
  if (lidAvatar && !('none' in lidAvatar) && !ctx.avatarBufferCache.has(cleanPn)) {
    ctx.avatarBufferCache.set(cleanPn, lidAvatar);
    ctx.avatarBufferCache.delete(cleanLid);
  }
}

function isNegativeCacheFresh(
  entry:
    | { buffer: Buffer; contentType: string; fetchedAt: number }
    | { none: true; fetchedAt: number; permanent?: boolean }
    | undefined,
): entry is { none: true; fetchedAt: number; permanent?: boolean } {
  if (!entry || !('none' in entry)) return false;
  const ttl = entry.permanent ? 300_000 : 25_000;
  return Date.now() - entry.fetchedAt < ttl;
}

function enqueueAvatarFetch(ctx: WaSessionContext, jid: string): void {
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') return;
  const cached = ctx.avatarBufferCache.get(jid);
  if (cached && !('none' in cached)) return;
  if (isNegativeCacheFresh(cached)) return;
  if (ctx.avatarPendingSet.has(jid)) return;
  ctx.avatarPendingSet.add(jid);
  ctx.avatarQueue.push(jid);
  void pumpAvatarQueue(ctx);
}

async function resolveProfileUrlWithFallbacks(
  ctx: WaSessionContext,
  sock: BaileysSocket,
  jid: string,
): Promise<string | null> {
  const candidates = Array.from(
    new Set(
      [jid, ctx.pnToLidMap.get(jid), ctx.lidToPnMap.get(jid)].filter(
        (v): v is string => Boolean(v),
      ),
    ),
  );
  const resolutions: ('preview' | 'image')[] = ['preview', 'image'];
  let sawPermanentNotFound = false;

  for (const cand of candidates) {
    for (const resType of resolutions) {
      try {
        const url = await sock.profilePictureUrl(cand, resType, 8000);
        if (url) return url;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
        if (
          errMsg.includes('item-not-found') ||
          errMsg.includes('not-authorized') ||
          errMsg.includes('401') ||
          errMsg.includes('404')
        ) {
          sawPermanentNotFound = true;
          break;
        }
      }
    }
  }

  if (sawPermanentNotFound) {
    throw new Error('PRIVACY_OR_NOT_FOUND');
  }
  return null;
}

async function fetchAndCacheAvatar(
  ctx: WaSessionContext,
  jid: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') return null;
  try {
    let url = await resolveProfileUrlWithFallbacks(ctx, ctx.activeSocket, jid);
    if (!url) {
      await new Promise((r) => setTimeout(r, 450));
      if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
        url = await resolveProfileUrlWithFallbacks(ctx, ctx.activeSocket, jid);
      }
    }
    if (!url) {
      ctx.avatarBufferCache.set(jid, { none: true, fetchedAt: Date.now(), permanent: false });
      return null;
    }
    const resp = await fetch(url);
    if (!resp.ok) {
      ctx.avatarBufferCache.set(jid, {
        none: true,
        fetchedAt: Date.now(),
        permanent: resp.status === 404 || resp.status === 401,
      });
      return null;
    }
    const arr = await resp.arrayBuffer();
    const buffer = Buffer.from(arr);
    const contentType = resp.headers.get('content-type') || 'image/jpeg';
    const entry = { buffer, contentType, fetchedAt: Date.now() };
    ctx.avatarBufferCache.set(jid, entry);
    if (ctx.selfJid && canonicalizeJid(ctx, jid) === canonicalizeJid(ctx, ctx.selfJid)) {
      ctx.selfAvatarUrl = buildSessionScopedUrl('/api/bot/avatar', { jid }, ctx.id);
    }
    scheduleChatsBroadcast(ctx);
    return entry;
  } catch (err: unknown) {
    const isPerm = err instanceof Error && err.message === 'PRIVACY_OR_NOT_FOUND';
    ctx.avatarBufferCache.set(jid, { none: true, fetchedAt: Date.now(), permanent: isPerm });
    return null;
  }
}

async function pumpAvatarQueue(ctx: WaSessionContext): Promise<void> {
  if (ctx.avatarWorkersRunning >= 4) return;
  ctx.avatarWorkersRunning++;
  try {
    while (ctx.avatarQueue.length > 0 && ctx.activeSocket && ctx.currentQrState.status === 'connected') {
      const nextJid = ctx.avatarQueue.shift();
      if (!nextJid) break;
      ctx.avatarPendingSet.delete(nextJid);
      await fetchAndCacheAvatar(ctx, nextJid);
    }
  } finally {
    ctx.avatarWorkersRunning--;
  }
}

function upsertChannelRecord(
  ctx: WaSessionContext,
  rawJid: string,
  opts: {
    name?: string | null;
    description?: string | null;
    subscribersCount?: number;
    verified?: boolean;
    role?: 'owner' | 'admin' | 'subscriber';
    inviteCode?: string | null;
    pictureUrl?: string | null;
    timestampMs?: number;
  },
): void {
  const jid = normalizeWaJid(rawJid);
  if (!jid.endsWith('@newsletter')) return;
  const prev = ctx.channelsMap.get(jid);
  ctx.channelsMap.set(jid, {
    jid,
    name: opts.name?.trim() || prev?.name || `Saluran ${jid.split('@')[0].slice(-6)}`,
    description: opts.description?.trim() ?? prev?.description ?? '',
    subscribersCount:
      typeof opts.subscribersCount === 'number'
        ? opts.subscribersCount
        : (prev?.subscribersCount ?? 0),
    verified: typeof opts.verified === 'boolean' ? opts.verified : (prev?.verified ?? false),
    role: opts.role ?? prev?.role ?? 'subscriber',
    pictureUrl: opts.pictureUrl ?? prev?.pictureUrl ?? null,
    inviteCode: opts.inviteCode ?? prev?.inviteCode ?? null,
    lastTimestamp: Math.max(prev?.lastTimestamp ?? 0, opts.timestampMs ?? 0),
    posts: prev?.posts ?? [],
  });
}

function upsertStatusMessage(ctx: WaSessionContext, msg: WAMessage): boolean {
  const rawJid = msg.key.remoteJid;
  if (normalizeWaJid(rawJid) !== 'status@broadcast') return false;
  const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);
  if (!meta.text && !meta.mediaType) return false;

  const rawAuthor = msg.key.participant || (msg as { participant?: string }).participant || (msg.key.fromMe ? ctx.selfJid || 'me' : '');
  const authorJid = rawAuthor ? canonicalizeJid(ctx, rawAuthor) : 'unknown@s.whatsapp.net';
  const fromMe = Boolean(msg.key.fromMe) || (ctx.selfJid !== null && authorJid === ctx.selfJid);
  const msgId = msg.key.id || `st-${normalizeWaTimestampMs(msg.messageTimestamp)}`;
  const ts = normalizeWaTimestampMs(msg.messageTimestamp);
  const authorName = fromMe
    ? ctx.selfName || 'Status Saya'
    : msg.pushName || ctx.contactNameMap.get(authorJid) || formatJidPhone(ctx, authorJid);

  let mediaUrl: string | null = null;
  if (
    meta.mediaType === 'image' ||
    meta.mediaType === 'video' ||
    meta.mediaType === 'audio'
  ) {
    mediaUrl = buildSessionScopedUrl('/api/bot/media', { jid: 'status@broadcast', id: msgId }, ctx.id);
    ctx.rawMediaMessageMap.set(`status@broadcast:${msgId}`, {
      msg,
      mimeType: meta.mimeType || 'image/jpeg',
      mediaType: meta.mediaType,
      thumbnailDataUrl: meta.thumbnailDataUrl,
    });
  }

  if (authorJid && authorJid !== 'unknown@s.whatsapp.net') {
    enqueueAvatarFetch(ctx, authorJid);
  }
  const cachedAvatar = ctx.avatarBufferCache.get(authorJid);
  const authorAvatarUrl =
    cachedAvatar && !('none' in cachedAvatar)
      ? buildSessionScopedUrl('/api/bot/avatar', { jid: authorJid }, ctx.id)
      : null;

  ctx.statusUpdatesMap.set(msgId, {
    id: msgId,
    authorJid,
    authorName,
    authorAvatarUrl,
    fromMe,
    text: meta.text || meta.caption || '[Status Media]',
    caption: meta.caption,
    mediaType: meta.mediaType,
    mediaUrl,
    thumbnailDataUrl: meta.thumbnailDataUrl,
    timestamp: ts,
  });

  if (ctx.statusUpdatesMap.size > 160) {
    const oldest = Array.from(ctx.statusUpdatesMap.values()).sort((a, b) => a.timestamp - b.timestamp)[0];
    if (oldest) ctx.statusUpdatesMap.delete(oldest.id);
  }
  return true;
}

function upsertChannelMessage(ctx: WaSessionContext, msg: WAMessage): boolean {
  const rawJid = normalizeWaJid(msg.key.remoteJid);
  if (!rawJid.endsWith('@newsletter')) return false;
  const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);
  if (!meta.text && !meta.mediaType) return false;

  const msgId = msg.key.id || `ch-${normalizeWaTimestampMs(msg.messageTimestamp)}`;
  const ts = normalizeWaTimestampMs(msg.messageTimestamp);
  let mediaUrl: string | null = null;
  if (
    meta.mediaType === 'image' ||
    meta.mediaType === 'video' ||
    meta.mediaType === 'document'
  ) {
    mediaUrl = buildSessionScopedUrl('/api/bot/media', { jid: rawJid, id: msgId }, ctx.id);
    ctx.rawMediaMessageMap.set(`${rawJid}:${msgId}`, {
      msg,
      mimeType: meta.mimeType || 'image/jpeg',
      mediaType: meta.mediaType,
      fileName: meta.fileName,
      thumbnailDataUrl: meta.thumbnailDataUrl,
    });
  }

  upsertChannelRecord(ctx, rawJid, {
    name: msg.pushName || undefined,
    timestampMs: ts,
  });
  const ch = ctx.channelsMap.get(rawJid)!;
  const post: WaChannelPost = {
    id: msgId,
    channelJid: rawJid,
    text: meta.text || meta.caption || '[Postingan Saluran]',
    caption: meta.caption,
    mediaType: meta.mediaType,
    mediaUrl,
    thumbnailDataUrl: meta.thumbnailDataUrl,
    timestamp: ts,
  };
  const existingIdx = ch.posts.findIndex((p) => p.id === msgId);
  if (existingIdx >= 0) {
    ch.posts[existingIdx] = { ...ch.posts[existingIdx], ...post };
  } else {
    ch.posts.push(post);
    ch.posts.sort((a, b) => a.timestamp - b.timestamp);
    if (ch.posts.length > 100) ch.posts = ch.posts.slice(-100);
  }
  return true;
}

function upsertChatRecord(
  ctx: WaSessionContext,
  rawJid: string,
  opts: {
    name?: string | null;
    unreadCount?: number;
    timestampMs?: number;
  },
): void {
  const normRaw = normalizeWaJid(rawJid);
  if (normRaw.endsWith('@newsletter')) {
    upsertChannelRecord(ctx, normRaw, {
      name: opts.name,
      timestampMs: opts.timestampMs,
    });
    return;
  }

  const jid = canonicalizeJid(ctx, rawJid);
  if (!isDisplayableWaJid(jid)) return;

  const deletedAt = ctx.deletedChatMap.get(jid);
  if (deletedAt !== undefined) {
    if ((opts.timestampMs ?? 0) <= deletedAt) {
      return;
    }
    ctx.deletedChatMap.delete(jid);
  }

  const existing = ctx.chatMetaMap.get(jid);
  const isGroup = jid.endsWith('@g.us');
  const savedOsnContact =
    !isGroup && getBotWorkflowConfig().autoSaveFormattedContactsEnabled !== false
      ? getSavedOsnContactByJidOrPhone(jid)
      : null;
  const cleanName =
    savedOsnContact?.formattedContactName ||
    opts.name?.trim() ||
    existing?.name ||
    ctx.contactNameMap.get(jid);
  const msgCount = ctx.messagesByJid.get(jid)?.length ?? 0;
  const resolvedTs = Math.max(existing?.lastTimestamp ?? 0, opts.timestampMs ?? 0);
  const resolvedUnread = resolveUnreadCountWithReadGuard({
    incomingUnread: opts.unreadCount,
    existingUnread: existing?.unreadCount ?? 0,
    lastMarkedReadAtMs: ctx.locallyReadAtMap.get(jid) ?? 0,
    effectiveTimestampMs: resolvedTs,
  });

  const nextMeta = {
    jid,
    name: cleanName,
    unreadCount: resolvedUnread,
    lastTimestamp: resolvedTs,
    isGroup,
  };
  if (isPhantomContactOnlyChat(nextMeta, msgCount)) {
    return;
  }

  ctx.chatMetaMap.set(jid, nextMeta);
  enqueueAvatarFetch(ctx, jid);
}

function applyMessageRevoke(ctx: WaSessionContext, jid: string, targetId: string): boolean {
  const list = ctx.messagesByJid.get(jid);
  if (!list) return false;
  const target = list.find((m) => m.id === targetId);
  if (!target) return false;
  target.text = '🚫 Pesan ini telah dihapus';
  target.caption = null;
  target.mediaType = null;
  target.mediaUrl = null;
  target.thumbnailDataUrl = null;
  target.mediaMime = null;
  ctx.rawMediaMessageMap.delete(`${jid}:${targetId}`);
  return true;
}

function upsertRealMessage(ctx: WaSessionContext, msg: WAMessage): RealWaMessageItem | null {
  const rawJid = msg.key.remoteJid;
  const normRawCheck = normalizeWaJid(rawJid);
  if (normRawCheck === 'status@broadcast') {
    upsertStatusMessage(ctx, msg);
    return null;
  }
  if (normRawCheck.endsWith('@newsletter')) {
    upsertChannelMessage(ctx, msg);
    return null;
  }
  if (!isDisplayableWaJid(rawJid)) return null;
  const altJid = (msg.key as { remoteJidAlt?: string }).remoteJidAlt;
  const normRaw = normalizeWaJid(rawJid);
  if (altJid) {
    const normAlt = normalizeWaJid(altJid);
    if (normRaw.endsWith('@lid') && normAlt.endsWith('@s.whatsapp.net')) {
      mergeLidIntoPn(ctx, normRaw, normAlt);
    } else if (normRaw.endsWith('@s.whatsapp.net') && normAlt.endsWith('@lid')) {
      mergeLidIntoPn(ctx, normAlt, normRaw);
    }
  }
  const jid = canonicalizeJid(ctx, rawJid);
  const msgId = msg.key.id || `${jid}-${normalizeWaTimestampMs(msg.messageTimestamp)}`;
  const dedupKey = `${jid}:${msgId}`;

  cacheRawProtoMessage(ctx, jid, msgId, msg.message);
  if (rawJid && rawJid !== jid) {
    cacheRawProtoMessage(ctx, rawJid, msgId, msg.message);
  }

  const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);

  if (meta.isRevoke) {
    const targetId = meta.revokeTargetId || msgId;
    if (applyMessageRevoke(ctx, jid, targetId)) {
      return ctx.messagesByJid.get(jid)?.find((m) => m.id === targetId) ?? null;
    }
    if (!meta.revokeTargetId) {
      // Standalone revoked message in history
    } else {
      return null;
    }
  }

  if (meta.isEdit && meta.editTargetId) {
    const list = ctx.messagesByJid.get(jid);
    const existing = list?.find((m) => m.id === meta.editTargetId);
    if (existing && meta.text) {
      existing.text = meta.text;
      existing.caption = meta.caption;
      return existing;
    }
  }

  if (!meta.text) return null;

  const ts = normalizeWaTimestampMs(msg.messageTimestamp);
  const deletedAt = ctx.deletedChatMap.get(jid);
  if (deletedAt !== undefined) {
    if (ts <= deletedAt) {
      return null;
    }
    ctx.deletedChatMap.delete(jid);
  }
  const fromMe = Boolean(msg.key.fromMe);
  const senderName = fromMe
    ? ctx.selfName || 'Anda'
    : msg.pushName || ctx.contactNameMap.get(jid) || formatJidPhone(ctx, jid);

  if (!fromMe && msg.pushName && !jid.endsWith('@g.us') && !ctx.contactNameMap.has(jid)) {
    ctx.contactNameMap.set(jid, msg.pushName);
  }

  let mediaUrl: string | null = null;
  if (
    meta.mediaType === 'image' ||
    meta.mediaType === 'video' ||
    meta.mediaType === 'sticker' ||
    meta.mediaType === 'audio' ||
    meta.mediaType === 'document'
  ) {
    mediaUrl = buildSessionScopedUrl('/api/bot/media', { jid, id: msgId }, ctx.id);
    ctx.rawMediaMessageMap.set(dedupKey, {
      msg,
      mimeType: meta.mimeType || 'application/octet-stream',
      mediaType: meta.mediaType,
      fileName: meta.fileName,
      thumbnailDataUrl: meta.thumbnailDataUrl,
    });
  }

  const item: RealWaMessageItem = {
    id: meta.isEdit && meta.editTargetId ? meta.editTargetId : msgId,
    jid,
    senderName,
    fromMe,
    text: meta.text,
    timestamp: ts,
    mediaType: meta.mediaType,
    mediaUrl,
    thumbnailDataUrl: meta.thumbnailDataUrl,
    mediaMime: meta.mimeType,
    caption: meta.caption,
  };

  if (!ctx.messageIdSet.has(dedupKey)) {
    ctx.messageIdSet.add(dedupKey);
    const list = ctx.messagesByJid.get(jid) ?? [];
    list.push(item);
    list.sort((a, b) => a.timestamp - b.timestamp);
    ctx.messagesByJid.set(jid, list);
  } else {
    const list = ctx.messagesByJid.get(jid);
    if (list) {
      const existing = list.find((m) => m.id === item.id);
      if (existing) {
        if (item.text && item.text !== existing.text) {
          existing.text = item.text;
        }
        if (item.mediaUrl || item.thumbnailDataUrl || item.mediaType) {
          existing.mediaType = item.mediaType ?? existing.mediaType;
          existing.mediaUrl = item.mediaUrl ?? existing.mediaUrl;
          existing.thumbnailDataUrl = item.thumbnailDataUrl ?? existing.thumbnailDataUrl;
          existing.mediaMime = item.mediaMime ?? existing.mediaMime;
          existing.caption = item.caption ?? existing.caption;
        }
      }
    }
  }

  if (!meta.isRevoke && !meta.isEdit) {
    const prevOldest = ctx.oldestRawKeyMap.get(jid);
    if (!prevOldest || ts < prevOldest.timestamp) {
      ctx.oldestRawKeyMap.set(jid, { key: msg.key, timestamp: ts });
    }
  }

  upsertChatRecord(ctx, jid, { timestampMs: ts });
  return item;
}

function toWhatsAppJid(phone: string): string | null {
  if (phone.includes('@')) return phone;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `${normalized}@s.whatsapp.net`;
}

async function renderWaQrDataUrl(qrString: string): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toDataURL(qrString, {
    errorCorrectionLevel: 'M',
    margin: 4,
    width: 320,
    color: {
      dark: '#111B21',
      light: '#FFFFFF',
    },
  });
}

function clearSessionTimers(ctx: WaSessionContext): void {
  if (ctx.postConnectTimer) {
    clearTimeout(ctx.postConnectTimer);
    ctx.postConnectTimer = null;
  }
  if (ctx.stableReset401Timer) {
    clearTimeout(ctx.stableReset401Timer);
    ctx.stableReset401Timer = null;
  }
}

function closeActiveSocket(ctx: WaSessionContext): void {
  ctx.isSocketAlive = false;
  clearSessionTimers(ctx);
  if (ctx.activeSocket) {
    try {
      ctx.activeSocket.end(undefined);
    } catch {
      // ignore socket cleanup errors
    }
    ctx.activeSocket = null;
  }
}

async function startSocketInternal(ctx: WaSessionContext): Promise<void> {
  clearReconnectTimer(ctx);
  ctx.isExplicitManualLogout = false;
  const myGen = ++ctx.socketGeneration;
  closeActiveSocket(ctx);
  migrateLegacyTmpWaSession(ctx);
  if (!existsSync(ctx.authDir)) {
    mkdirSync(ctx.authDir, { recursive: true });
  }
  loadPersistedStore(ctx);

  try {
    const baileys = await import('@whiskeysockets/baileys');
    const pino = (await import('pino')).default;

    const makeWASocket =
      typeof baileys.makeWASocket === 'function'
        ? baileys.makeWASocket
        : baileys.default;
    const {
      Browsers,
      fetchLatestBaileysVersion,
      fetchLatestWaWebVersion,
      useMultiFileAuthState,
    } = baileys;

    const { state, saveCreds } = await useMultiFileAuthState(ctx.authDir);
    const originalKeysSet = state.keys.set.bind(state.keys);
    const serializedAuthState = {
      creds: state.creds,
      keys: {
        get: state.keys.get.bind(state.keys),
        set: (data: Parameters<typeof originalKeysSet>[0]) => {
          if (myGen !== ctx.socketGeneration || ctx.isExplicitManualLogout) {
            return Promise.resolve();
          }
          const next = ctx.authWriteChain.then(async () => {
            if (myGen !== ctx.socketGeneration || ctx.isExplicitManualLogout) return;
            await originalKeysSet(data);
          });
          ctx.authWriteChain = next.catch(() => undefined);
          return next;
        },
      },
    };

    let version: [number, number, number] | undefined;
    try {
      const waWeb = await fetchLatestWaWebVersion({});
      version = waWeb.version;
    } catch {
      try {
        const latest = await fetchLatestBaileysVersion();
        version = latest.version;
      } catch {
        version = undefined;
      }
    }

    if (myGen !== ctx.socketGeneration) return;

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: serializedAuthState,
      logger: pino({ level: 'silent' }),
      browser: Browsers.ubuntu('Chrome'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      emitOwnEvents: true,
      connectTimeoutMs: 60_000,
      keepAliveIntervalMs: 25_000,
      defaultQueryTimeoutMs: 60_000,
      retryRequestDelayMs: 2_000,
      maxMsgRetryCount: 5,
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => true,
      getMessage: async (key) => {
        const jid = canonicalizeJid(ctx, key.remoteJid || '');
        const id = key.id || '';
        return (
          ctx.rawProtoMessageCache.get(`${jid}:${id}`) ??
          ctx.rawProtoMessageCache.get(`${key.remoteJid}:${id}`) ??
          ctx.rawMediaMessageMap.get(`${jid}:${id}`)?.msg.message ??
          undefined
        );
      },
      cachedGroupMetadata: async (jid) => {
        return ctx.groupMetadataCache.get(canonicalizeJid(ctx, jid));
      },
    });

    ctx.activeSocket = sock;
    ctx.isSocketAlive = true;

    const enqueueSaveCreds = () => {
      if (myGen !== ctx.socketGeneration || ctx.isExplicitManualLogout) return;
      ctx.authWriteChain = ctx.authWriteChain
        .then(async () => {
          if (myGen !== ctx.socketGeneration || ctx.isExplicitManualLogout) return;
          await saveCreds();
        })
        .catch(() => {
          // ignore transient auth write errors
        });
    };
    sock.ev.on('creds.update', enqueueSaveCreds);

    sock.ev.on('lid-mapping.update', (mapping) => {
      if (mapping.lid && mapping.pn) {
        mergeLidIntoPn(ctx, mapping.lid, mapping.pn);
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });

    sock.ev.on('messaging-history.set', (history) => {
      if (ctx.activeSocket !== sock) return;
      if (Array.isArray(history.lidPnMappings)) {
        for (const map of history.lidPnMappings) {
          if (map.lid && map.pn) mergeLidIntoPn(ctx, map.lid, map.pn);
        }
      }
      for (const c of history.contacts ?? []) {
        const lid = (c as { lid?: string }).lid;
        const pn = (c as { phoneNumber?: string }).phoneNumber;
        if (lid && pn) mergeLidIntoPn(ctx, lid, pn);
        if (c.id?.endsWith('@lid') && pn) mergeLidIntoPn(ctx, c.id, pn);
        if (c.id?.endsWith('@s.whatsapp.net') && lid) mergeLidIntoPn(ctx, lid, c.id);
        const name = c.name || c.notify || c.verifiedName;
        if (c.id && name) {
          const jid = canonicalizeJid(ctx, c.id);
          const savedOsn = !jid.endsWith('@g.us') ? getSavedOsnContactByJidOrPhone(jid) : null;
          if (!savedOsn?.formattedContactName) {
            ctx.contactNameMap.set(jid, name);
            const meta = ctx.chatMetaMap.get(jid);
            if (meta) meta.name = name;
          } else {
            ctx.contactNameMap.set(jid, savedOsn.formattedContactName);
            const meta = ctx.chatMetaMap.get(jid);
            if (meta) meta.name = savedOsn.formattedContactName;
          }
        }
      }
      for (const ch of history.chats ?? []) {
        if (!ch.id) continue;
        let lastEmbeddedMsgTs = 0;
        if (Array.isArray(ch.messages)) {
          for (const hm of ch.messages) {
            if (hm?.message) {
              const stored = upsertRealMessage(ctx, hm.message as WAMessage);
              if (stored && stored.timestamp > lastEmbeddedMsgTs) {
                lastEmbeddedMsgTs = stored.timestamp;
              }
            }
          }
        }
        const convTs = ch.conversationTimestamp
          ? normalizeWaTimestampMs(ch.conversationTimestamp)
          : 0;
        const recvTs = ch.lastMessageRecvTimestamp
          ? normalizeWaTimestampMs(ch.lastMessageRecvTimestamp)
          : 0;
        const ts = Math.max(convTs, recvTs, lastEmbeddedMsgTs);
        upsertChatRecord(ctx, ch.id, {
          name: ch.name || ctx.contactNameMap.get(canonicalizeJid(ctx, ch.id)),
          unreadCount:
            typeof ch.unreadCount === 'number'
              ? ch.unreadCount < 0
                ? 1
                : ch.unreadCount
              : undefined,
          timestampMs: ts,
        });
      }
      for (const m of history.messages ?? []) {
        upsertRealMessage(ctx, m);
      }
      if (typeof history.progress === 'number') {
        ctx.historySyncProgress = Math.max(
          ctx.historySyncProgress ?? 0,
          Math.min(100, history.progress),
        );
      } else if (history.isLatest) {
        ctx.historySyncProgress = Math.max(ctx.historySyncProgress ?? 0, 35);
      }
      notifyHistoryChunkWaiters(ctx);
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('messaging-history.status', (statusEvt) => {
      if (ctx.activeSocket !== sock) return;
      if (statusEvt.status === 'complete' || statusEvt.status === 'paused') {
        ctx.historySyncProgress = 100;
        notifyHistoryChunkWaiters(ctx);
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });

    sock.ev.on('contacts.upsert', (contacts) => {
      for (const c of contacts) {
        const lid = (c as { lid?: string }).lid;
        const pn = (c as { phoneNumber?: string }).phoneNumber;
        if (lid && pn) mergeLidIntoPn(ctx, lid, pn);
        if (c.id?.endsWith('@lid') && pn) mergeLidIntoPn(ctx, c.id, pn);
        if (c.id?.endsWith('@s.whatsapp.net') && lid) mergeLidIntoPn(ctx, lid, c.id);
        const name = c.name || c.notify || c.verifiedName;
        if (c.id && name) {
          const jid = canonicalizeJid(ctx, c.id);
          const savedOsn = !jid.endsWith('@g.us') ? getSavedOsnContactByJidOrPhone(jid) : null;
          if (!savedOsn?.formattedContactName) {
            ctx.contactNameMap.set(jid, name);
            const meta = ctx.chatMetaMap.get(jid);
            if (meta) meta.name = name;
          } else {
            ctx.contactNameMap.set(jid, savedOsn.formattedContactName);
            const meta = ctx.chatMetaMap.get(jid);
            if (meta) meta.name = savedOsn.formattedContactName;
          }
        }
      }
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('contacts.update', (updates) => {
      for (const c of updates) {
        const lid = (c as { lid?: string }).lid;
        const pn = (c as { phoneNumber?: string }).phoneNumber;
        if (lid && pn) mergeLidIntoPn(ctx, lid, pn);
        if (c.id?.endsWith('@lid') && pn) mergeLidIntoPn(ctx, c.id, pn);
        const name = c.name || c.notify || c.verifiedName;
        if (c.id && name) {
          const jid = canonicalizeJid(ctx, c.id);
          const savedOsn = !jid.endsWith('@g.us') ? getSavedOsnContactByJidOrPhone(jid) : null;
          if (!savedOsn?.formattedContactName) {
            ctx.contactNameMap.set(jid, name);
            const meta = ctx.chatMetaMap.get(jid);
            if (meta) meta.name = name;
          } else {
            ctx.contactNameMap.set(jid, savedOsn.formattedContactName);
            const meta = ctx.chatMetaMap.get(jid);
            if (meta) meta.name = savedOsn.formattedContactName;
          }
        }
      }
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('chats.upsert', (chats) => {
      for (const ch of chats) {
        if (!ch.id) continue;
        let lastEmbeddedMsgTs = 0;
        if (Array.isArray(ch.messages)) {
          for (const hm of ch.messages) {
            if (hm?.message) {
              const stored = upsertRealMessage(ctx, hm.message as WAMessage);
              if (stored && stored.timestamp > lastEmbeddedMsgTs) {
                lastEmbeddedMsgTs = stored.timestamp;
              }
            }
          }
        }
        const convTs = ch.conversationTimestamp
          ? normalizeWaTimestampMs(ch.conversationTimestamp)
          : 0;
        const recvTs = ch.lastMessageRecvTimestamp
          ? normalizeWaTimestampMs(ch.lastMessageRecvTimestamp)
          : 0;
        upsertChatRecord(ctx, ch.id, {
          name: ch.name || undefined,
          unreadCount:
            typeof ch.unreadCount === 'number'
              ? ch.unreadCount < 0
                ? 1
                : ch.unreadCount
              : undefined,
          timestampMs: Math.max(convTs, recvTs, lastEmbeddedMsgTs),
        });
      }
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('chats.update', (updates) => {
      for (const ch of updates) {
        if (!ch.id) continue;
        let lastEmbeddedMsgTs = 0;
        if (Array.isArray(ch.messages)) {
          for (const hm of ch.messages) {
            if (hm?.message) {
              const stored = upsertRealMessage(ctx, hm.message as WAMessage);
              if (stored && stored.timestamp > lastEmbeddedMsgTs) {
                lastEmbeddedMsgTs = stored.timestamp;
              }
            }
          }
        }
        const convTs = ch.conversationTimestamp
          ? normalizeWaTimestampMs(ch.conversationTimestamp)
          : 0;
        const recvTs = ch.lastMessageRecvTimestamp
          ? normalizeWaTimestampMs(ch.lastMessageRecvTimestamp)
          : 0;
        const bestTs = Math.max(convTs, recvTs, lastEmbeddedMsgTs);
        upsertChatRecord(ctx, ch.id, {
          name: ch.name || undefined,
          unreadCount:
            typeof ch.unreadCount === 'number'
              ? ch.unreadCount < 0
                ? 1
                : ch.unreadCount
              : undefined,
          timestampMs: bestTs > 0 ? bestTs : undefined,
        });
      }
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('chats.delete', (deletedJids) => {
      let changed = false;
      for (const rawJid of deletedJids) {
        const jid = canonicalizeJid(ctx, rawJid);
        if (!jid) continue;
        if (ctx.chatMetaMap.delete(jid)) changed = true;
        const list = ctx.messagesByJid.get(jid);
        if (list) {
          for (const m of list) {
            ctx.messageIdSet.delete(`${jid}:${m.id}`);
            ctx.rawMediaMessageMap.delete(`${jid}:${m.id}`);
            ctx.rawProtoMessageCache.delete(`${jid}:${m.id}`);
          }
          ctx.messagesByJid.delete(jid);
          changed = true;
        }
        ctx.oldestRawKeyMap.delete(jid);
      }
      if (changed) {
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });

    sock.ev.on('messages.update', (updates) => {
      if (ctx.activeSocket !== sock) return;
      let changed = false;
      for (const { key, update } of updates) {
        const jid = canonicalizeJid(ctx, key.remoteJid || '');
        const msgId = key.id;
        if (!jid || !msgId) continue;

        if (update.messageStubType === 1 || update.message === null) {
          if (applyMessageRevoke(ctx, jid, msgId)) changed = true;
          continue;
        }

        if (update.message) {
          const details = extractWaMessageDetails({
            key,
            message: update.message,
            messageTimestamp: update.messageTimestamp,
          });
          if (details.isRevoke) {
            if (applyMessageRevoke(ctx, jid, details.revokeTargetId || msgId)) changed = true;
          } else if (details.text) {
            const list = ctx.messagesByJid.get(jid);
            const targetId = details.editTargetId || msgId;
            const existing = list?.find((m) => m.id === targetId);
            if (existing) {
              existing.text = details.text;
              existing.caption = details.caption;
              changed = true;
            } else {
              const fakeMsg = {
                key,
                message: update.message,
                messageTimestamp: update.messageTimestamp,
              } as WAMessage;
              if (upsertRealMessage(ctx, fakeMsg)) changed = true;
            }
          }
        }
      }
      if (changed) {
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });

    sock.ev.on('messages.delete', (del) => {
      if (ctx.activeSocket !== sock) return;
      let changed = false;
      if ('all' in del && del.all) {
        const jid = canonicalizeJid(ctx, del.jid);
        const list = ctx.messagesByJid.get(jid);
        if (list) {
          for (const m of list) {
            ctx.messageIdSet.delete(`${jid}:${m.id}`);
            ctx.rawMediaMessageMap.delete(`${jid}:${m.id}`);
            ctx.rawProtoMessageCache.delete(`${jid}:${m.id}`);
          }
          ctx.messagesByJid.delete(jid);
          ctx.oldestRawKeyMap.delete(jid);
          changed = true;
        }
      } else if ('keys' in del) {
        const touchedJids = new Set<string>();
        for (const k of del.keys) {
          const jid = canonicalizeJid(ctx, k.remoteJid || '');
          const id = k.id;
          if (!jid || !id) continue;
          const list = ctx.messagesByJid.get(jid);
          if (list) {
            const idx = list.findIndex((m) => m.id === id);
            if (idx >= 0) {
              list.splice(idx, 1);
              changed = true;
            }
          }
          ctx.messageIdSet.delete(`${jid}:${id}`);
          ctx.rawMediaMessageMap.delete(`${jid}:${id}`);
          ctx.rawProtoMessageCache.delete(`${jid}:${id}`);
          touchedJids.add(jid);
        }
        for (const jid of touchedJids) {
          ctx.oldestRawKeyMap.delete(jid);
          recomputeOldestKeyForJid(ctx, jid);
        }
      }
      if (changed) {
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });

    sock.ev.on('groups.upsert', (groups) => {
      for (const g of groups) {
        if (!g.id) continue;
        ctx.groupMetadataCache.set(g.id, g);
        ctx.contactNameMap.set(g.id, g.subject);
        upsertChatRecord(ctx, g.id, { name: g.subject });
      }
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('groups.update', (groups) => {
      for (const g of groups) {
        if (!g.id) continue;
        const prev = ctx.groupMetadataCache.get(g.id);
        if (prev) {
          ctx.groupMetadataCache.set(g.id, { ...prev, ...g });
        }
        if (g.subject) {
          ctx.contactNameMap.set(g.id, g.subject);
          upsertChatRecord(ctx, g.id, { name: g.subject });
        }
      }
      scheduleChatsBroadcast(ctx);
    });

    sock.ev.on('connection.update', async (update) => {
      if (myGen !== ctx.socketGeneration || ctx.activeSocket !== sock) return;

      if (update.qr) {
        try {
          const qrDataUrl = await renderWaQrDataUrl(update.qr);
          if (myGen !== ctx.socketGeneration || ctx.activeSocket !== sock) return;
          ctx.lastQrIssuedAtMs = Date.now();
          setQrState(ctx, {
            status: 'qr_ready',
            qrDataUrl,
            qrRaw: update.qr,
            qrExpiresAt: new Date(ctx.lastQrIssuedAtMs + 25_000).toISOString(),
            mode: 'baileys_md',
            errorMessage: null,
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Gagal render QR.';
          setQrState(ctx, { status: 'error', qrDataUrl: null, qrRaw: null, errorMessage: msg });
        }
      }

      if (update.connection === 'connecting' && hasSavedCredentials(ctx)) {
        setQrState(ctx, {
          status: 'connecting',
          qrDataUrl: null,
          qrRaw: null,
          qrExpiresAt: null,
          errorMessage: 'Menyambungkan sesi perangkat WhatsApp...',
        });
      }

      if (update.connection === 'open') {
        ctx.isSocketAlive = true;
        ctx.reconnectCount = 0;
        ctx.isExplicitManualLogout = false;
        clearSessionTimers(ctx);
        ctx.stableReset401Timer = setTimeout(() => {
          ctx.stableReset401Timer = null;
          if (myGen === ctx.socketGeneration && ctx.currentQrState.status === 'connected') {
            ctx.consecutive401Count = 0;
          }
        }, 15_000);

        const rawSelf = sock.user?.id || null;
        ctx.selfJid = rawSelf ? canonicalizeJid(ctx, rawSelf) : null;
        ctx.selfPhone = formatJidPhone(ctx, rawSelf);
        ctx.selfName = sock.user?.name || ctx.label || 'OSN Official Bot';

        setQrState(ctx, {
          status: 'connected',
          qrDataUrl: null,
          qrRaw: null,
          qrExpiresAt: null,
          pairingCode: null,
          mode: 'baileys_md',
          pairedPhone: ctx.selfPhone,
          pairedName: ctx.selfName,
          errorMessage: null,
        });
        syncBotConfigToSession(ctx);
        scheduleSessionsBroadcast();
        scheduleChatsBroadcast(ctx);

        if (ctx.selfJid) {
          enqueueAvatarFetch(ctx, ctx.selfJid);
        }

        ctx.postConnectTimer = setTimeout(() => {
          ctx.postConnectTimer = null;
          if (myGen !== ctx.socketGeneration || ctx.activeSocket !== sock || ctx.currentQrState.status !== 'connected') {
            return;
          }
          void sock
            .groupFetchAllParticipating()
            .then((groupsMap) => {
              if (myGen !== ctx.socketGeneration || ctx.activeSocket !== sock) return;
              for (const g of Object.values(groupsMap)) {
                if (!g.id) continue;
                ctx.groupMetadataCache.set(g.id, g);
                ctx.contactNameMap.set(g.id, g.subject);
                upsertChatRecord(ctx, g.id, { name: g.subject });
              }
              scheduleSaveStore(ctx);
              scheduleChatsBroadcast(ctx);
            })
            .catch(() => {
              // ignore transient group fetch errors
            });

          if (ctx.messagesByJid.size === 0 && ctx.contactNameMap.size === 0) {
            void sock
              .resyncAppState(
                [
                  'critical_block',
                  'critical_unblock_low',
                  'regular_high',
                  'regular_low',
                  'regular',
                ],
                true,
              )
              .catch(() => {
                // ignore transient appstate resync errors
              });
          }
          // Catch up any recent unanswered private messages shortly after reconnect
          void sweepUnansweredChatsNow({ sessionId: ctx.id, maxChats: 3 });

          void refreshAllChannelsMetadata(ctx, sock);
          rescheduleWarmDaemon(true);
          if (getBotWorkflowConfig().autoSaveFormattedContactsEnabled !== false) {
            void syncFormattedContactsToWhatsAppNow(8);
          }
        }, 12_000);
      }

      if (update.connection === 'close') {
        ctx.isSocketAlive = false;
        ctx.activeSocket = null;
        clearSessionTimers(ctx);
        const statusCode = (
          update.lastDisconnect?.error as
            | { output?: { statusCode?: number } }
            | undefined
        )?.output?.statusCode;
        const hasCreds = hasSavedCredentials(ctx);
        const wasConnected = ctx.currentQrState.status === 'connected';
        const viewerActive = Date.now() - ctx.lastQrViewerTouchMs < 180_000;

        const decision = classifyWaDisconnectAction({
          statusCode,
          hasSavedCreds: hasCreds,
          wasConnected,
          isExplicitManualLogout: ctx.isExplicitManualLogout,
          consecutive401Count: ctx.consecutive401Count,
          reconnectCount: ctx.reconnectCount,
          viewerActive,
        });
        ctx.consecutive401Count = decision.next401Count;

        if (decision.clearCreds) {
          clearAllRealWaData(ctx);
          try {
            rmSync(ctx.authDir, { recursive: true, force: true });
          } catch {
            // ignore cleanup
          }
          setQrState(ctx, {
            status: 'connecting',
            qrDataUrl: null,
            qrRaw: null,
            qrExpiresAt: null,
            pairingCode: null,
            pairedPhone: null,
            pairedName: null,
            errorMessage: decision.userMessage,
          });
          syncBotConfigToSession(ctx);
          clearReconnectTimer(ctx);
          ctx.reconnectTimer = setTimeout(() => {
            ctx.reconnectTimer = null;
            void ensureWaSessionStarted(ctx);
          }, Math.max(800, decision.delayMs));
        } else if (decision.action === 'idle_qr_expired') {
          setQrState(ctx, {
            status: 'error',
            qrDataUrl: null,
            qrRaw: null,
            qrExpiresAt: null,
            mode: 'baileys_md',
            errorMessage: decision.userMessage,
          });
          syncBotConfigToSession(ctx);
        } else {
          setQrState(ctx, {
            status: 'connecting',
            qrDataUrl: null,
            qrRaw: null,
            qrExpiresAt: null,
            errorMessage: decision.userMessage,
          });
          syncBotConfigToSession(ctx);
          clearReconnectTimer(ctx);
          ctx.reconnectTimer = setTimeout(() => {
            ctx.reconnectTimer = null;
            ctx.reconnectCount += 1;
            void ensureWaSessionStarted(ctx);
          }, Math.max(600, decision.delayMs));
        }
      }
    });

    sock.ev.on('newsletter-settings.update', (evt) => {
      if (evt?.id) {
        upsertChannelRecord(ctx, evt.id, {});
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });

    sock.ev.on('messages.upsert', (event) => {
      if (ctx.activeSocket !== sock) return;
      let storedAny = false;
      for (const msg of event.messages) {
        const normRawMsgJid = normalizeWaJid(msg.key.remoteJid);
        if (normRawMsgJid === 'status@broadcast') {
          if (upsertStatusMessage(ctx, msg)) storedAny = true;
          continue;
        }
        if (normRawMsgJid.endsWith('@newsletter')) {
          if (upsertChannelMessage(ctx, msg)) storedAny = true;
          continue;
        }

        const stored = upsertRealMessage(ctx, msg);
        if (stored) storedAny = true;

        if (event.type !== 'notify') continue;
        if (!msg.message || msg.key.fromMe || msg.messageStubType) continue;
        const remoteJid = msg.key.remoteJid;
        if (!isDisplayableWaJid(remoteJid)) continue;

        const cleanJid = canonicalizeJid(ctx, remoteJid);
        const isGroup = cleanJid.endsWith('@g.us');
        const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);
        if (meta.isRevoke || meta.isEdit) continue;
        const hasImage = meta.mediaType === 'image';
        const rawText = meta.caption || (meta.text.startsWith('[') ? '' : meta.text);

        // Non-text media without caption (voice note, video, doc, sticker) -> Yellow flag for admin review
        if (!rawText.trim() && !hasImage) {
          if (!isGroup && meta.mediaType && meta.mediaType !== 'image') {
            const mediaFlag = assessChatAttentionFlag({
              inboundText: '',
              mediaType: meta.mediaType,
              hasImage: false,
            });
            if (mediaFlag) {
              applyChatAttentionFlag(ctx, cleanJid, mediaFlag);
            }
          }
          continue;
        }

        rt.lastActivityAt = new Date().toISOString();

        const botCfg = getBotConfig();
        const wf = getBotWorkflowConfig();
        const phone = formatJidPhone(ctx, cleanJid);

        if (!isGroup && wf.autoSaveFormattedContactsEnabled !== false) {
          const savedContact = upsertSavedLeadContact({
            jid: cleanJid,
            phoneNumber: phone,
            firstInboundAt: stored?.timestamp ?? Date.now(),
            waConnected: ctx.currentQrState.status === 'connected',
          });
          if (savedContact?.formattedContactName) {
            ctx.contactNameMap.set(cleanJid, savedContact.formattedContactName);
            const metaChat = ctx.chatMetaMap.get(cleanJid);
            if (metaChat) {
              metaChat.name = savedContact.formattedContactName;
            }
            if (!savedContact.syncedToWa) {
              setTimeout(() => {
                void syncFormattedContactsToWhatsAppNow(4);
              }, 2500);
            }
          }
        }

        // Immediate Red/Yellow attention detection even if auto-reply is paused
        if (!isGroup && rawText.trim()) {
          const immediateFlag = assessChatAttentionFlag({
            inboundText: rawText,
            mediaType: meta.mediaType,
            hasImage,
          });
          if (immediateFlag?.color === 'red') {
            applyChatAttentionFlag(ctx, cleanJid, immediateFlag);
          }
        }

        if (!botCfg.autoReplyEnabled) continue;

        const senderName = msg.pushName || ctx.contactNameMap.get(cleanJid) || phone;
        scheduleCoalescedAutoReply(ctx, {
          remoteJid,
          cleanJid,
          phone,
          senderName,
          isGroup,
          text: rawText,
          hasImage,
          mediaType: meta.mediaType ?? undefined,
          msgId: stored?.id,
          msgKey: msg.key,
        });
      }
      if (storedAny) {
        scheduleSaveStore(ctx);
        scheduleChatsBroadcast(ctx);
      }
    });
  } catch (err: unknown) {
    ctx.isSocketAlive = false;
    ctx.activeSocket = null;
    setQrState(ctx, {
      status: 'error',
      qrDataUrl: null,
      qrRaw: null,
      qrExpiresAt: null,
      mode: 'baileys_md',
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke server WhatsApp. Silakan klik Perbarui Barcode.',
    });
    syncBotConfigToSession(ctx);
  }
}

async function ensureWaSessionStarted(
  ctx: WaSessionContext,
  forceRestart = false,
): Promise<void> {
  const isQrStale =
    ctx.currentQrState.status === 'qr_ready' &&
    (!ctx.lastQrIssuedAtMs || Date.now() - ctx.lastQrIssuedAtMs > 65_000);

  if (
    !forceRestart &&
    ctx.isSocketAlive &&
    ctx.activeSocket &&
    (ctx.currentQrState.status === 'connected' ||
      (ctx.currentQrState.status === 'qr_ready' &&
        !isQrStale &&
        ctx.currentQrState.mode === 'baileys_md'))
  ) {
    return;
  }

  if (forceRestart || !ctx.startInFlight) {
    ctx.startInFlight = startSocketInternal(ctx).finally(() => {
      ctx.startInFlight = null;
    });
  }
  return ctx.startInFlight;
}

export async function ensureWaGatewayStarted(
  forceRestart = false,
  sessionId?: string,
): Promise<void> {
  const ctx = resolveTargetSession(sessionId);
  return ensureWaSessionStarted(ctx, forceRestart);
}

export function startBackgroundBotDaemon(): void {
  ensureRegistryInitialized();
  for (const ctx of rt.sessionMap.values()) {
    loadPersistedStore(ctx);
    if (ctx.isDefault || hasSavedCredentials(ctx)) {
      void ensureWaSessionStarted(ctx);
    }
  }
  syncBotConfigToSession(getActiveSessionContext());
  startExternalBridgeSyncLoop();
  startUnregisteredLeadFollowUpLoop();
  startRegisteredAutomationLoop();
  startLegacyFollowUpLoop();
  startUnansweredSweepLoop();
  rescheduleWarmDaemon(true);

  if (!rt.daemonWatchdogTimer) {
    rt.daemonWatchdogTimer = setInterval(() => {
      ensureRegistryInitialized();
      for (const ctx of rt.sessionMap.values()) {
        const hasCreds = hasSavedCredentials(ctx);
        if (
          hasCreds &&
          !ctx.startInFlight &&
          !ctx.reconnectTimer &&
          !ctx.isExplicitManualLogout &&
          (!ctx.isSocketAlive || !ctx.activeSocket || ctx.currentQrState.status === 'error')
        ) {
          ctx.reconnectCount += 1;
          void ensureWaSessionStarted(ctx);
        }
      }

      const warmSnap = getLiveWarmSnapshot();
      const hasActiveTargets = warmSnap.targets.some((t) => t.enabled);
      if (warmSnap.config.enabled && hasActiveTargets && !rt.warmCycleRunning) {
        const nextRunMs = warmSnap.config.nextRunAt
          ? Date.parse(warmSnap.config.nextRunAt)
          : NaN;
        const isOverdue = !Number.isNaN(nextRunMs) && Date.now() - nextRunMs > 15_000;
        if (!rt.warmTimer || isOverdue) {
          if (isOverdue && isWaSocketReadyForWarm()) {
            void triggerWarmCycle({ manual: false });
          } else {
            rescheduleWarmDaemon();
          }
        }
      }
    }, 20_000);
  }
}

export function getBackgroundDaemonStatus(): BackgroundDaemonStatus {
  const ctx = getActiveSessionContext();
  const snap = getWaSessionsSnapshot();
  return {
    daemonActive: Boolean(rt.daemonWatchdogTimer),
    startedAt: rt.daemonStartedAt,
    uptimeSeconds: Math.max(0, Math.floor((Date.now() - rt.daemonStartedMs) / 1000)),
    waConnected: snap.connectedCount > 0 || ctx.currentQrState.status === 'connected',
    hasSavedSession:
      hasSavedCredentials(ctx) || snap.sessions.some((s) => s.hasSavedCredentials),
    reconnectCount: ctx.reconnectCount,
    messagesProcessedInBackground: rt.messagesProcessedInBackground,
    lastActivityAt: rt.lastActivityAt,
    activeSessionId: snap.activeSessionId,
    connectedSessionsCount: snap.connectedCount,
    totalSessionsCount: snap.sessions.length,
  };
}

export async function getWaQrState(
  waitForFirstQr = true,
  sessionId?: string,
): Promise<WaQrState> {
  const ctx = resolveTargetSession(sessionId);
  ctx.lastQrViewerTouchMs = Date.now();
  await ensureWaSessionStarted(ctx);

  if (
    waitForFirstQr &&
    ctx.currentQrState.status === 'connecting' &&
    !ctx.currentQrState.qrDataUrl
  ) {
    await new Promise<WaQrState>((resolve) => {
      const timer = setTimeout(() => {
        resolve({ ...ctx.currentQrState });
      }, 9000);
      ctx.qrWaiters.push((state) => {
        clearTimeout(timer);
        resolve({ ...state });
      });
    });
  }

  return { ...ctx.currentQrState };
}

export async function refreshWaQrSession(sessionId?: string): Promise<WaQrState> {
  const ctx = resolveTargetSession(sessionId);
  ctx.lastQrViewerTouchMs = Date.now();
  clearReconnectTimer(ctx);
  closeActiveSocket(ctx);
  if (ctx.currentQrState.status !== 'connected') {
    clearAllRealWaData(ctx);
    try {
      rmSync(ctx.authDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup
    }
  }
  setQrState(ctx, {
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    mode: 'baileys_md',
    errorMessage: null,
  });
  syncBotConfigToSession(ctx);
  await ensureWaSessionStarted(ctx, true);
  return getWaQrState(true, ctx.id);
}

export async function requestWaPairingCode(
  rawPhone: string,
  sessionId?: string,
): Promise<WaQrState> {
  const ctx = resolveTargetSession(sessionId);
  ctx.lastQrViewerTouchMs = Date.now();
  const digits = rawPhone.replace(/\D/g, '');
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  if (normalized.length < 8) {
    throw new Error('Nomor WhatsApp tidak valid. Masukkan minimal 8 digit angka (misal 62812xxxx).');
  }

  clearReconnectTimer(ctx);
  closeActiveSocket(ctx);
  clearAllRealWaData(ctx);
  try {
    rmSync(ctx.authDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup
  }
  setQrState(ctx, {
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    mode: 'baileys_md',
    errorMessage: 'Meminta kode tautan 8 digit dari WhatsApp...',
  });

  await ensureWaSessionStarted(ctx, true);

  if (!ctx.currentQrState.qrRaw && ctx.currentQrState.status === 'connecting') {
    await new Promise<WaQrState>((resolve) => {
      const timer = setTimeout(() => resolve({ ...ctx.currentQrState }), 8000);
      ctx.qrWaiters.push((st) => {
        clearTimeout(timer);
        resolve({ ...st });
      });
    });
  }

  if (!ctx.activeSocket) {
    throw new Error('Socket WhatsApp belum siap. Silakan coba beberapa detik lagi.');
  }

  const code = await ctx.activeSocket.requestPairingCode(normalized);
  const formatted = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
  return setQrState(ctx, {
    pairingCode: formatted,
    errorMessage: null,
  });
}

export async function disconnectWaGateway(sessionId?: string): Promise<WaQrState> {
  const ctx = resolveTargetSession(sessionId);
  ctx.isExplicitManualLogout = true;
  ctx.consecutive401Count = 0;
  clearReconnectTimer(ctx);
  if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
    try {
      await ctx.activeSocket.logout();
    } catch {
      // ignore logout error if socket already closed
    }
  }
  closeActiveSocket(ctx);
  clearAllRealWaData(ctx);
  try {
    rmSync(ctx.authDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup
  }
  setQrState(ctx, {
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    pairedPhone: null,
    pairedName: null,
    errorMessage: null,
  });
  syncBotConfigToSession(ctx);
  scheduleSessionsBroadcast();
  return refreshWaQrSession(ctx.id);
}

export async function createWaSession(params?: {
  label?: string;
  switchToNew?: boolean;
}): Promise<{
  snapshot: WaMultiSessionSnapshot;
  waQr: WaQrState;
  realWa: RealWaSyncState;
}> {
  ensureRegistryInitialized();
  if (rt.sessionMap.size >= MAX_WA_SESSIONS) {
    throw new Error(`Maksimal ${MAX_WA_SESSIONS} akun WhatsApp dapat login bersamaan.`);
  }
  const label = resolveDefaultWaSessionLabel(rt.sessionMap.size, params?.label);
  const id = generateNewWaSessionId(label, rt.sessionMap.keys());
  const ctx = createWaSessionContext({
    id,
    label,
    isDefault: false,
  });
  rt.sessionMap.set(id, ctx);

  if (params?.switchToNew !== false) {
    rt.activeSessionId = id;
  }
  saveSessionRegistry();
  syncBotConfigToSession(getActiveSessionContext());
  broadcastSessionsSnapshotNow();

  const waQr = await getWaQrState(true, id);
  return {
    snapshot: getWaSessionsSnapshot(),
    waQr,
    realWa: getRealWaState(id),
  };
}

export async function switchActiveWaSession(targetId: string): Promise<{
  snapshot: WaMultiSessionSnapshot;
  waQr: WaQrState;
  realWa: RealWaSyncState;
}> {
  ensureRegistryInitialized();
  const clean = sanitizeWaSessionId(targetId);
  const ctx = rt.sessionMap.get(clean);
  if (!ctx) {
    throw new Error('Sesi akun WhatsApp tidak ditemukan.');
  }

  rt.activeSessionId = clean;
  saveSessionRegistry();
  syncBotConfigToSession(ctx);

  if (ctx.currentQrState.status !== 'connected' && !ctx.isSocketAlive && !ctx.startInFlight) {
    void ensureWaSessionStarted(ctx);
  }

  broadcastSessionsSnapshotNow();
  const waQr = await getWaQrState(false, clean);
  return {
    snapshot: getWaSessionsSnapshot(),
    waQr,
    realWa: getRealWaState(clean),
  };
}

export function renameWaSession(targetId: string, label: string): WaMultiSessionSnapshot {
  ensureRegistryInitialized();
  const clean = sanitizeWaSessionId(targetId);
  const ctx = rt.sessionMap.get(clean);
  if (!ctx) {
    throw new Error('Sesi akun WhatsApp tidak ditemukan.');
  }
  const trimmed = label.trim().slice(0, 40);
  if (!trimmed) {
    throw new Error('Nama akun WhatsApp tidak boleh kosong.');
  }
  ctx.label = trimmed;
  ctx.updatedAt = new Date().toISOString();
  saveSessionRegistry();
  syncBotConfigToSession(ctx);
  broadcastSessionsSnapshotNow();
  return getWaSessionsSnapshot();
}

export async function removeOrLogoutWaSession(
  targetId: string,
  opts?: { removeSlot?: boolean },
): Promise<{
  snapshot: WaMultiSessionSnapshot;
  waQr: WaQrState;
  realWa: RealWaSyncState;
}> {
  ensureRegistryInitialized();
  const clean = sanitizeWaSessionId(targetId);
  const ctx = rt.sessionMap.get(clean);
  if (!ctx) {
    throw new Error('Sesi akun WhatsApp tidak ditemukan.');
  }

  ctx.isExplicitManualLogout = true;
  ctx.consecutive401Count = 0;
  clearReconnectTimer(ctx);
  if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
    try {
      await Promise.race([
        ctx.activeSocket.logout(),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {
      // ignore remote logout error if socket already closed
    }
  }
  ctx.socketGeneration++;
  closeActiveSocket(ctx);
  await ctx.authWriteChain.catch(() => undefined);
  clearAllRealWaData(ctx);
  try {
    rmSync(ctx.authDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup
  }

  if (!ctx.isDefault && opts?.removeSlot !== false) {
    if (ctx.storeSaveTimer) {
      clearTimeout(ctx.storeSaveTimer);
      ctx.storeSaveTimer = null;
    }
    if (ctx.chatsBroadcastTimer) {
      clearTimeout(ctx.chatsBroadcastTimer);
      ctx.chatsBroadcastTimer = null;
    }
    try {
      rmSync(ctx.sessionDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup
    }
    rt.sessionMap.delete(clean);
    if (rt.activeSessionId === clean) {
      rt.activeSessionId = resolveFallbackActiveSessionId(
        Array.from(rt.sessionMap.values()).map((s) => ({
          id: s.id,
          status: s.currentQrState.status,
          isDefault: s.isDefault,
        })),
        clean,
      );
    }
    saveSessionRegistry();
    const nextActive = getActiveSessionContext();
    syncBotConfigToSession(nextActive);
    broadcastSessionsSnapshotNow();
    return {
      snapshot: getWaSessionsSnapshot(),
      waQr: { ...nextActive.currentQrState },
      realWa: getRealWaState(nextActive.id),
    };
  }

  setQrState(ctx, {
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    pairedPhone: null,
    pairedName: null,
    errorMessage: null,
  });
  saveSessionRegistry();
  syncBotConfigToSession(getActiveSessionContext());
  broadcastSessionsSnapshotNow();
  const waQr = await refreshWaQrSession(ctx.id);
  const active = getActiveSessionContext();
  return {
    snapshot: getWaSessionsSnapshot(),
    waQr: active.id === ctx.id ? waQr : { ...active.currentQrState },
    realWa: getRealWaState(active.id),
  };
}

export async function logoutAndDeleteAllWaSessions(): Promise<{
  snapshot: WaMultiSessionSnapshot;
  waQr: WaQrState;
  realWa: RealWaSyncState;
  deletedCount: number;
}> {
  ensureRegistryInitialized();
  const contexts = Array.from(rt.sessionMap.values());
  const deletedCount = contexts.length;

  for (const ctx of contexts) {
    ctx.isExplicitManualLogout = true;
    ctx.consecutive401Count = 0;
    clearReconnectTimer(ctx);
    if (ctx.storeSaveTimer) {
      clearTimeout(ctx.storeSaveTimer);
      ctx.storeSaveTimer = null;
    }
    if (ctx.chatsBroadcastTimer) {
      clearTimeout(ctx.chatsBroadcastTimer);
      ctx.chatsBroadcastTimer = null;
    }
    if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
      try {
        await Promise.race([
          ctx.activeSocket.logout(),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      } catch {
        // ignore remote logout error
      }
    }
    ctx.socketGeneration++;
    closeActiveSocket(ctx);
    await ctx.authWriteChain.catch(() => undefined);
    clearAllRealWaData(ctx);
    try {
      rmSync(ctx.authDir, { recursive: true, force: true });
      rmSync(ctx.sessionDir, { recursive: true, force: true });
    } catch {
      // ignore fs cleanup
    }
  }

  // Wipe all legacy / extra session credential folders & tmp migrations while preserving app DB files
  const pathsToWipe = [
    join(WA_SESSION_DIR, 'auth'),
    join(WA_SESSION_DIR, 'sessions'),
    SESSIONS_INDEX_FILE,
    join(WA_SESSION_DIR, 'store.json'),
    join(WA_SESSION_DIR, 'media-index.json'),
    join(tmpdir(), 'osn-wa-bot-auth'),
    join(tmpdir(), 'osn-wa-store.json'),
    join(tmpdir(), 'osn-wa-media-index.json'),
  ];
  for (const p of pathsToWipe) {
    try {
      rmSync(p, { recursive: true, force: true });
    } catch {
      // ignore fs cleanup
    }
  }

  rt.sessionMap.clear();
  const freshDefault = createWaSessionContext({
    id: DEFAULT_WA_SESSION_ID,
    label: DEFAULT_WA_SESSION_LABEL,
    isDefault: true,
  });
  rt.sessionMap.set(DEFAULT_WA_SESSION_ID, freshDefault);
  rt.activeSessionId = DEFAULT_WA_SESSION_ID;
  rt.registryInitialized = true;
  saveSessionRegistry();

  updateBotConfig({
    gatewayConnected: false,
    botPhoneNumber: '+62 811-2026-051',
    botName: 'OSN Official Bot',
  });
  broadcastSessionsSnapshotNow();

  const waQr = await getWaQrState(false, DEFAULT_WA_SESSION_ID);
  return {
    snapshot: getWaSessionsSnapshot(),
    waQr,
    realWa: getRealWaState(DEFAULT_WA_SESSION_ID),
    deletedCount,
  };
}

export function getRealWaState(sessionId?: string): RealWaSyncState {
  const ctx = resolveTargetSession(sessionId);
  const connected = ctx.currentQrState.status === 'connected';
  if (!connected) {
    return {
      sessionId: ctx.id,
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
    };
  }

  const allJids = new Set<string>([
    ...ctx.chatMetaMap.keys(),
    ...ctx.messagesByJid.keys(),
  ]);

  const chats: RealWaChatItem[] = [];
  const outMessages: Record<string, RealWaMessageItem[]> = {};

  for (const jid of allJids) {
    if (!isDisplayableWaJid(jid)) continue;
    const meta = ctx.chatMetaMap.get(jid);
    const msgs = ctx.messagesByJid.get(jid) ?? [];
    if (ctx.deletedChatMap.has(jid) && msgs.length === 0) {
      continue;
    }
    if (
      meta &&
      isPhantomContactOnlyChat(meta, msgs.length)
    ) {
      continue;
    }
    const lastMsg = msgs[msgs.length - 1];
    const cachedAvatar = ctx.avatarBufferCache.get(jid);
    const profilePicUrl =
      cachedAvatar && !('none' in cachedAvatar)
        ? buildSessionScopedUrl('/api/bot/avatar', { jid }, ctx.id)
        : null;

    if (!cachedAvatar || ('none' in cachedAvatar && !isNegativeCacheFresh(cachedAvatar))) {
      enqueueAvatarFetch(ctx, jid);
    }

    const savedOsnContact =
      !jid.endsWith('@g.us') && getBotWorkflowConfig().autoSaveFormattedContactsEnabled !== false
        ? getSavedOsnContactByJidOrPhone(jid)
        : null;
    const name =
      savedOsnContact?.formattedContactName ||
      meta?.name ||
      ctx.contactNameMap.get(jid) ||
      (jid.endsWith('@g.us') ? `Grup ${jid.split('@')[0]}` : formatJidPhone(ctx, jid));

    const lastTimestamp = Math.max(
      meta?.lastTimestamp ?? 0,
      lastMsg?.timestamp ?? 0,
    );

    const pinnedMsgMap = ctx.pinnedMessageMap.get(jid) ?? {};
    const pinnedAt = ctx.pinnedChatMap.get(jid) ?? null;

    chats.push({
      jid,
      name,
      phoneNumber: formatJidPhone(ctx, jid),
      isGroup: jid.endsWith('@g.us'),
      profilePicUrl,
      lastMessage: lastMsg?.text || 'Belum ada pesan',
      lastSender: lastMsg?.fromMe ? 'bot' : 'user',
      lastTimestamp,
      unreadCount: meta?.unreadCount ?? 0,
      isArchived: ctx.archivedChatSet.has(jid),
      isPinned: pinnedAt !== null,
      pinnedAt,
      pinnedMessagesCount: Object.keys(pinnedMsgMap).length,
      labels: getContactLabelsForKey(jid.endsWith('@g.us') ? jid : formatJidPhone(ctx, jid) || jid),
      attentionFlag: ctx.chatFlagMap.get(jid) ?? null,
    });

    outMessages[jid] = msgs.map((m) => {
      const msgPinTs = pinnedMsgMap[m.id] ?? null;
      return msgPinTs !== null ? { ...m, isPinned: true, pinnedAt: msgPinTs } : m;
    });
  }

  const sortedChats = sortChatsPinnedFirst(chats, (c) => c.lastTimestamp);

  const statuses: WaStatusEntry[] = Array.from(ctx.statusUpdatesMap.values())
    .map((st) => {
      const av = ctx.avatarBufferCache.get(st.authorJid);
      return {
        ...st,
        authorAvatarUrl:
          av && !('none' in av)
            ? buildSessionScopedUrl('/api/bot/avatar', { jid: st.authorJid }, ctx.id)
            : st.authorAvatarUrl,
      };
    })
    .sort((a, b) => b.timestamp - a.timestamp);

  const channels: WaChannelItem[] = Array.from(ctx.channelsMap.values())
    .sort((a, b) => b.lastTimestamp - a.lastTimestamp);

  return {
    sessionId: ctx.id,
    connected: true,
    selfJid: ctx.selfJid,
    selfName: ctx.selfName,
    selfPhone: ctx.selfPhone,
    selfAvatarUrl: ctx.selfAvatarUrl,
    historySyncProgress: ctx.historySyncProgress,
    chats: sortedChats,
    messagesByJid: outMessages,
    statuses,
    channels,
  };
}

function getLastModifyRange(
  ctx: WaSessionContext,
  jid: string,
): { messages: { key: WAMessageKey; messageTimestamp: number }[] } | null {
  const msgs = ctx.messagesByJid.get(jid);
  if (!msgs || msgs.length === 0) return null;
  const last = msgs[msgs.length - 1];
  return {
    messages: [
      {
        key: { remoteJid: jid, fromMe: last.fromMe, id: last.id },
        messageTimestamp: Math.floor(last.timestamp / 1000),
      },
    ],
  };
}

export async function deleteRealWaChat(
  rawJid: string,
  sessionId?: string,
): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(sessionId);
  const jid = canonicalizeJid(ctx, rawJid);
  if (!jid) throw new Error('JID WhatsApp tidak valid.');

  const lastRange = getLastModifyRange(ctx, jid);
  if (ctx.activeSocket && ctx.currentQrState.status === 'connected' && lastRange) {
    try {
      await ctx.activeSocket.chatModify({ delete: true, lastMessages: lastRange.messages }, jid);
    } catch {
      // Best-effort remote delete; always remove cleanly locally
    }
  }

  ctx.deletedChatMap.set(jid, Date.now());
  ctx.chatMetaMap.delete(jid);
  const existingMsgs = ctx.messagesByJid.get(jid) ?? [];
  for (const m of existingMsgs) {
    ctx.messageIdSet.delete(`${jid}:${m.id}`);
    ctx.rawMediaMessageMap.delete(`${jid}:${m.id}`);
  }
  ctx.messagesByJid.delete(jid);
  ctx.oldestRawKeyMap.delete(jid);
  ctx.archivedChatSet.delete(jid);
  ctx.pinnedChatMap.delete(jid);
  ctx.pinnedMessageMap.delete(jid);
  ctx.locallyReadAtMap.delete(jid);
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

function markChatLocallyReadInMemory(
  ctx: WaSessionContext,
  rawJid: string,
  nowMs = Date.now(),
): string {
  const jid = canonicalizeJid(ctx, rawJid);
  if (!jid || !isDisplayableWaJid(jid)) return '';
  const prevReadAt = ctx.locallyReadAtMap.get(jid) ?? 0;
  const existing = ctx.chatMetaMap.get(jid);
  const latestMsgTs = existing?.lastTimestamp ?? ctx.messagesByJid.get(jid)?.at(-1)?.timestamp ?? 0;
  ctx.locallyReadAtMap.set(jid, Math.max(prevReadAt, nowMs, latestMsgTs));
  if (existing) {
    if (existing.unreadCount !== 0) {
      ctx.chatMetaMap.set(jid, { ...existing, unreadCount: 0 });
    }
  } else if ((ctx.messagesByJid.get(jid)?.length ?? 0) > 0) {
    ctx.chatMetaMap.set(jid, {
      jid,
      name: ctx.contactNameMap.get(jid),
      unreadCount: 0,
      lastTimestamp: latestMsgTs,
      isGroup: jid.endsWith('@g.us'),
    });
  }
  return jid;
}

export async function markRealWaChatRead(
  rawJid: string,
  sessionId?: string,
): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(sessionId);
  const jid = markChatLocallyReadInMemory(ctx, rawJid);
  if (!jid) return getRealWaState(ctx.id);

  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);

  if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
    const lastRange = getLastModifyRange(ctx, jid);
    if (lastRange) {
      void ctx.activeSocket
        .chatModify({ markRead: true, lastMessages: lastRange.messages }, jid)
        .catch(() => undefined);
    }
    const msgs = ctx.messagesByJid.get(jid) ?? [];
    const unreadKeys: WAMessageKey[] = msgs
      .filter((m) => !m.fromMe && Boolean(m.id))
      .slice(-5)
      .map((m) => ({
        remoteJid: jid,
        fromMe: false,
        id: m.id,
      }));
    if (unreadKeys.length > 0) {
      void ctx.activeSocket.readMessages(unreadKeys).catch(() => undefined);
    }
  }

  return getRealWaState(ctx.id);
}

export async function toggleArchiveRealWaChat(
  rawJid: string,
  archived: boolean,
  sessionId?: string,
): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(sessionId);
  const jid = canonicalizeJid(ctx, rawJid);
  if (!jid) throw new Error('JID WhatsApp tidak valid.');

  const lastRange = getLastModifyRange(ctx, jid);
  if (ctx.activeSocket && ctx.currentQrState.status === 'connected' && lastRange) {
    try {
      await ctx.activeSocket.chatModify({ archive: archived, lastMessages: lastRange.messages }, jid);
    } catch {
      // Best-effort remote archive
    }
  }

  if (archived) {
    ctx.archivedChatSet.add(jid);
  } else {
    ctx.archivedChatSet.delete(jid);
  }
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

export async function togglePinRealWaChat(
  rawJid: string,
  pinned: boolean,
  sessionId?: string,
): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(sessionId);
  const jid = canonicalizeJid(ctx, rawJid);
  if (!jid) throw new Error('JID WhatsApp tidak valid.');

  const check = canPinItem(Array.from(ctx.pinnedChatMap.keys()), jid, pinned, MAX_PINNED_CHATS);
  if (!check.allowed) {
    throw new Error(
      check.error || `Maksimal ${MAX_PINNED_CHATS} chat yang dapat disematkan.`,
    );
  }

  if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
    try {
      await ctx.activeSocket.chatModify({ pin: pinned }, jid);
    } catch {
      // Best-effort remote pin
    }
  }

  if (pinned) {
    if (!ctx.pinnedChatMap.has(jid)) {
      ctx.pinnedChatMap.set(jid, Date.now());
    }
  } else {
    ctx.pinnedChatMap.delete(jid);
  }
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

export function togglePinRealWaMessage(
  rawJid: string,
  messageId: string,
  pinned: boolean,
  sessionId?: string,
): RealWaSyncState {
  const ctx = resolveTargetSession(sessionId);
  const jid = canonicalizeJid(ctx, rawJid);
  const cleanId = messageId.trim();
  if (!jid || !cleanId) {
    throw new Error('JID chat dan ID pesan wajib diisi.');
  }

  const currentMap = ctx.pinnedMessageMap.get(jid) ?? {};
  const check = canPinItem(Object.keys(currentMap), cleanId, pinned, MAX_PINNED_MESSAGES);
  if (!check.allowed) {
    throw new Error(
      check.error || `Maksimal ${MAX_PINNED_MESSAGES} pesan yang dapat disematkan per obrolan.`,
    );
  }

  if (pinned) {
    if (!currentMap[cleanId]) {
      currentMap[cleanId] = Date.now();
    }
    ctx.pinnedMessageMap.set(jid, currentMap);
  } else {
    delete currentMap[cleanId];
    if (Object.keys(currentMap).length === 0) {
      ctx.pinnedMessageMap.delete(jid);
    } else {
      ctx.pinnedMessageMap.set(jid, currentMap);
    }
  }
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

export async function getAvatarImage(
  jid: string,
  sessionId?: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const ctx = resolveTargetSession(sessionId);
  const cleanJid = canonicalizeJid(ctx, jid);
  const cached = ctx.avatarBufferCache.get(cleanJid);
  if (cached && !('none' in cached)) {
    return { buffer: cached.buffer, contentType: cached.contentType };
  }
  if (isNegativeCacheFresh(cached)) return null;
  return fetchAndCacheAvatar(ctx, cleanJid);
}

export async function forceRefreshAllAvatarsAndSync(
  sessionId?: string,
): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(sessionId);
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    return getRealWaState(ctx.id);
  }

  const lidCandidates = new Set<string>([
    ...Array.from(ctx.chatMetaMap.keys()).filter((j) => j.endsWith('@lid')),
    ...Array.from(ctx.messagesByJid.keys()).filter((j) => j.endsWith('@lid')),
  ]);
  for (const lid of lidCandidates) {
    const fromAuth = resolveLidFromAuthDir(ctx, lid);
    if (fromAuth) {
      mergeLidIntoPn(ctx, lid, fromAuth);
      continue;
    }
    try {
      const pn = await ctx.activeSocket.signalRepository?.lidMapping?.getPNForLID(lid);
      if (pn) {
        mergeLidIntoPn(ctx, lid, pn);
      }
    } catch {
      // ignore mapping lookup failures
    }
  }

  for (const [jid, meta] of ctx.chatMetaMap.entries()) {
    const count = ctx.messagesByJid.get(jid)?.length ?? 0;
    if (!isDisplayableWaJid(jid) || isPhantomContactOnlyChat(meta, count)) {
      ctx.chatMetaMap.delete(jid);
    }
  }

  for (const [jid, entry] of ctx.avatarBufferCache.entries()) {
    if ('none' in entry) {
      ctx.avatarBufferCache.delete(jid);
    }
  }
  ctx.avatarQueue.length = 0;
  ctx.avatarPendingSet.clear();
  if (ctx.selfJid) {
    enqueueAvatarFetch(ctx, ctx.selfJid);
  }
  const sortedJids = Array.from(ctx.chatMetaMap.values())
    .sort((a, b) => b.lastTimestamp - a.lastTimestamp)
    .map((c) => c.jid);
  for (const jid of sortedJids) {
    enqueueAvatarFetch(ctx, jid);
  }

  try {
    const groupsMap = await ctx.activeSocket.groupFetchAllParticipating();
    for (const g of Object.values(groupsMap)) {
      if (!g.id) continue;
      ctx.groupMetadataCache.set(g.id, g);
      ctx.contactNameMap.set(g.id, g.subject);
      upsertChatRecord(ctx, g.id, { name: g.subject });
    }
  } catch {
    // ignore transient group refresh errors
  }

  try {
    await ctx.activeSocket.resyncAppState(
      [
        'critical_block',
        'critical_unblock_low',
        'regular_high',
        'regular_low',
        'regular',
      ],
      false,
    );
  } catch {
    // ignore resync error
  }

  await new Promise((r) => setTimeout(r, 900));
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

export async function getWaMediaContent(
  jid: string,
  msgId: string,
  sessionId?: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const ctx = resolveTargetSession(sessionId);
  const cleanJid = canonicalizeJid(ctx, jid);
  const key = `${cleanJid}:${msgId}`;
  const cached = ctx.mediaBufferCache.get(key);
  if (cached) return cached;

  const entry = ctx.rawMediaMessageMap.get(key);
  if (!entry) return null;

  if (ctx.activeSocket && ctx.currentQrState.status === 'connected') {
    try {
      const baileys = await import('@whiskeysockets/baileys');
      const pino = (await import('pino')).default;
      const downloaded = await baileys.downloadMediaMessage(
        entry.msg,
        'buffer',
        {},
        {
          logger: pino({ level: 'silent' }),
          reuploadRequest: ctx.activeSocket.updateMediaMessage,
        },
      );
      if (Buffer.isBuffer(downloaded) && downloaded.length > 0) {
        if (ctx.mediaBufferCache.size >= MEDIA_CACHE_LIMIT) {
          const oldestKey = ctx.mediaBufferCache.keys().next().value;
          if (oldestKey) ctx.mediaBufferCache.delete(oldestKey);
        }
        const result = { buffer: downloaded, mimeType: entry.mimeType };
        ctx.mediaBufferCache.set(key, result);
        return result;
      }
    } catch {
      // Fall back to embedded JPEG thumbnail for expired CDN media
    }
  }

  if (entry.thumbnailDataUrl?.startsWith('data:image/jpeg;base64,')) {
    const b64 = entry.thumbnailDataUrl.slice('data:image/jpeg;base64,'.length);
    return { buffer: Buffer.from(b64, 'base64'), mimeType: 'image/jpeg' };
  }

  return null;
}

export async function fetchOlderHistoryForChat(
  jid: string,
  sessionId?: string,
): Promise<{ requested: boolean; count: number }> {
  const ctx = resolveTargetSession(sessionId);
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    return { requested: false, count: 0 };
  }
  const cleanJid = canonicalizeJid(ctx, jid);
  recomputeOldestKeyForJid(ctx, cleanJid);
  const oldest = ctx.oldestRawKeyMap.get(cleanJid);
  if (!oldest) {
    return { requested: false, count: (ctx.messagesByJid.get(cleanJid) ?? []).length };
  }
  try {
    const waiterPromise = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 3500);
      ctx.historyChunkWaiters.push(() => {
        clearTimeout(timer);
        setTimeout(resolve, 150);
      });
    });
    await ctx.activeSocket.fetchMessageHistory(50, oldest.key, oldest.timestamp);
    await waiterPromise;
    return { requested: true, count: (ctx.messagesByJid.get(cleanJid) ?? []).length };
  } catch {
    return { requested: false, count: (ctx.messagesByJid.get(cleanJid) ?? []).length };
  }
}

/**
 * Serializes every outbound message on a WhatsApp account through a truly random,
 * non-uniform human pacing gate:
 * 1) Cross-chat gap so two different chats never fire back-to-back like a bot
 * 2) Silent reading/thinking pause
 * 3) Realistic `composing` typing duration proportional to message length
 * 4) Automatic `paused` presence reset + anti-pattern history tracking
 */
async function runWithSessionAntiSpamPacing<T>(
  ctx: WaSessionContext,
  opts: {
    jid: string;
    messageLength: number;
    isMedia?: boolean;
    isBulkOrFollowUp?: boolean;
    skipHumanDelay?: boolean;
    sendTypingPresence?: boolean;
  },
  sendFn: () => Promise<T>,
): Promise<T> {
  const prevChain = ctx.outboundPaceChain;
  let releaseChain!: () => void;
  ctx.outboundPaceChain = new Promise<void>((resolve) => {
    releaseChain = resolve;
  });

  await prevChain.catch(() => undefined);

  try {
    const useTyping = opts.sendTypingPresence !== false;
    if (!opts.skipHumanDelay) {
      // 1. Cross-chat randomized gap on the same WA account
      if (ctx.lastOutboundSendAtMs > 0) {
        const crossGapMs = computeCrossChatPacingGapMs({
          sendIndex: ctx.consecutiveOutboundCount,
          previousGapMs: ctx.lastOutboundGapMs,
          minGapMs: opts.isBulkOrFollowUp ? 3_800 : 2_800,
          maxGapMs: opts.isBulkOrFollowUp ? 13_500 : 10_800,
        });
        const elapsed = Date.now() - ctx.lastOutboundSendAtMs;
        if (elapsed < crossGapMs) {
          await new Promise((r) => setTimeout(r, crossGapMs - elapsed));
        }
        ctx.lastOutboundGapMs = crossGapMs;
      }

      // 2. Two-phase human reading pause -> typing indicator
      const plan = computeHumanReplyTimingPlan({
        messageLength: opts.messageLength,
        isMedia: opts.isMedia,
        isBulkOrFollowUp: opts.isBulkOrFollowUp,
        previousTotalDelayMs: ctx.lastReplyDelayMs,
        consecutiveSendCount: ctx.consecutiveOutboundCount,
      });

      if (plan.readPauseMs > 0) {
        await new Promise((r) => setTimeout(r, plan.readPauseMs));
      }

      if (useTyping && ctx.activeSocket && ctx.currentQrState.status === 'connected') {
        try {
          await ctx.activeSocket.sendPresenceUpdate('composing', opts.jid);
        } catch {
          // ignore transient presence error
        }
      }

      if (plan.typingMs > 0) {
        await new Promise((r) => setTimeout(r, plan.typingMs));
      }

      ctx.lastReplyDelayMs = plan.totalDelayMs;
    }

    const result = await sendFn();

    if (!opts.skipHumanDelay && useTyping && ctx.activeSocket && ctx.currentQrState.status === 'connected') {
      try {
        await ctx.activeSocket.sendPresenceUpdate('paused', opts.jid);
      } catch {
        // ignore transient presence error
      }
    }

    ctx.lastOutboundSendAtMs = Date.now();
    ctx.consecutiveOutboundCount += 1;
    return result;
  } finally {
    releaseChain();
  }
}

export async function sendViaWhatsAppGateway(
  phoneOrJid: string,
  text: string,
  sessionId?: string,
  opts?: { skipHumanDelay?: boolean; isBulkOrFollowUp?: boolean },
): Promise<RealWaMessageItem | null> {
  const ctx = sessionId ? resolveTargetSession(sessionId) : pickDispatchSessionContext();
  if (!ctx || !ctx.activeSocket || ctx.currentQrState.status !== 'connected') return null;
  const jid = toWhatsAppJid(phoneOrJid);
  if (!jid) return null;
  const wf = getBotWorkflowConfig();
  const formattedText = deBotifyWhatsAppReply(text, wf.botPersonaName || 'Naura');
  try {
    const sent = await runWithSessionAntiSpamPacing(
      ctx,
      {
        jid,
        messageLength: formattedText.length,
        isBulkOrFollowUp: opts?.isBulkOrFollowUp,
        skipHumanDelay: opts?.skipHumanDelay,
        sendTypingPresence: wf.sendTypingPresence !== false,
      },
      async () => {
        if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
          return null;
        }
        return ctx.activeSocket.sendMessage(jid, { text: formattedText });
      },
    );
    if (sent) {
      const item = upsertRealMessage(ctx, sent);
      const canon = canonicalizeJid(ctx, jid);
      markChatLocallyReadInMemory(ctx, canon);
      if (!jid.endsWith('@g.us')) {
        markLeadOutboundInteraction(canon);
      }
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);
      return item;
    }
    return null;
  } catch {
    return null;
  }
}

export async function sendMediaViaWhatsAppGateway(params: {
  jid: string;
  buffer: Buffer;
  mimeType: string;
  fileName?: string;
  caption?: string;
  sessionId?: string;
  skipHumanDelay?: boolean;
  isBulkOrFollowUp?: boolean;
}): Promise<RealWaMessageItem | null> {
  const ctx = params.sessionId
    ? resolveTargetSession(params.sessionId)
    : pickDispatchSessionContext();
  if (!ctx || !ctx.activeSocket || ctx.currentQrState.status !== 'connected') return null;
  const targetJid = toWhatsAppJid(params.jid);
  if (!targetJid) return null;

  try {
    const wf = getBotWorkflowConfig();
    const isVideo = params.mimeType.startsWith('video/');
    const isImage = params.mimeType.startsWith('image/');
    const payload = isVideo
      ? { video: params.buffer, caption: params.caption || undefined, mimetype: params.mimeType }
      : isImage
        ? { image: params.buffer, caption: params.caption || undefined, mimetype: params.mimeType }
        : {
            document: params.buffer,
            mimetype: params.mimeType,
            fileName: params.fileName || 'lampiran',
            caption: params.caption || undefined,
          };

    const sent = await runWithSessionAntiSpamPacing(
      ctx,
      {
        jid: targetJid,
        messageLength: (params.caption || '').length,
        isMedia: true,
        isBulkOrFollowUp: params.isBulkOrFollowUp,
        skipHumanDelay: params.skipHumanDelay,
        sendTypingPresence: wf.sendTypingPresence !== false,
      },
      async () => {
        if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
          return null;
        }
        return ctx.activeSocket.sendMessage(targetJid, payload);
      },
    );
    if (sent) {
      const item = upsertRealMessage(ctx, sent);
      markChatLocallyReadInMemory(ctx, canonicalizeJid(ctx, targetJid));
      if (item) {
        const key = `${item.jid}:${item.id}`;
        ctx.mediaBufferCache.set(key, {
          buffer: params.buffer,
          mimeType: params.mimeType,
        });
      }
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);
      return item;
    }
    return null;
  } catch {
    return null;
  }
}

export async function dispatchFollowupBroadcast(params: {
  stage: 'h2' | 'dayh' | 'closing_final';
  targetJidOrPhone?: string;
  sessionId?: string;
  senderSessionIds?: string[];
}): Promise<{
  sentCount: number;
  previewMessage: string;
  deliveredViaWa: boolean;
  senderSummary?: string;
  warning?: string;
}> {
  const wf = getBotWorkflowConfig();
  const template =
    params.stage === 'h2'
      ? wf.followupH2Template
      : params.stage === 'dayh'
        ? wf.followupDayHTemplate
        : wf.closingFinalTemplate;

  const stageLabel =
    params.stage === 'h2'
      ? 'Fase 4: Follow-Up H-2 (Belum Simulasi)'
      : params.stage === 'dayh'
        ? 'Fase 4: Panggilan Hari H (Penyisihan)'
        : 'Fase 5: Closing Tiket Final (Sales Tactics)';

  const trackedList = getParticipantStates();
  const targetRaw = params.targetJidOrPhone?.trim();

  const targets =
    targetRaw && targetRaw !== 'all'
      ? [
          getParticipantStateByJid(targetRaw) ?? {
            jidOrPhone: targetRaw,
            senderName: 'Ayah/Bunda',
            namaWali: 'Ayah/Bunda',
            namaSiswa: 'Ananda',
            jenjangKelas: 'OSN',
            idPeserta: 'OSN-PESERTA',
            phase: 'penyisihan_reminder' as const,
            failedAttempts: 0,
            updatedAt: new Date().toISOString(),
          },
        ]
      : trackedList.length > 0
        ? trackedList
        : [
            {
              jidOrPhone: '6281200000001@s.whatsapp.net',
              senderName: 'Ayah/Bunda',
              namaWali: 'Ayah/Bunda',
              namaSiswa: 'Ananda',
              jenjangKelas: 'OSN',
              idPeserta: 'OSN-2026-001',
              phase: 'penyisihan_reminder' as const,
              failedAttempts: 0,
              updatedAt: new Date().toISOString(),
            },
          ];

  const requestedIds =
    params.senderSessionIds && params.senderSessionIds.length > 0
      ? params.senderSessionIds
      : params.sessionId && params.sessionId !== DEFAULT_WA_SESSION_ID
        ? [params.sessionId]
        : undefined;
  const senderPool = resolveLiveBroadcastSenderPool(requestedIds);
  const waConnected = senderPool.ok && senderPool.senderSessions.length > 0;
  let sentCount = 0;
  let senderCursor = 0;
  let lastFollowupDelayMs: number | null = null;
  let nextFollowupCooldownAt: number | null = null;
  let lastPreview = '';
  let deliveredViaWa = false;

  for (let tIdx = 0; tIdx < targets.length; tIdx++) {
    const target = targets[tIdx];
    const rendered = formatWhatsAppParagraphs(
      renderWorkflowVariables(template, {
        senderName: target.senderName,
        phone: target.jidOrPhone,
        config: wf,
        state: target,
      }),
    );
    lastPreview = rendered;

    const activePool = resolveLiveBroadcastSenderPool(requestedIds);
    const chosenSender =
      activePool.ok && activePool.senderSessions.length > 0
        ? pickNextBroadcastSenderSession(activePool.senderSessions, senderCursor++)
        : null;

    let sentThisTarget = false;
    if (chosenSender && targetRaw && targetRaw !== 'all') {
      const sent = await sendViaWhatsAppGateway(target.jidOrPhone, rendered, chosenSender.id, {
        isBulkOrFollowUp: true,
      });
      if (sent) {
        deliveredViaWa = true;
        sentThisTarget = true;
        sentCount += 1;
      }
    } else if (
      chosenSender &&
      trackedList.some((t) => t.jidOrPhone === target.jidOrPhone)
    ) {
      const sent = await sendViaWhatsAppGateway(target.jidOrPhone, rendered, chosenSender.id, {
        isBulkOrFollowUp: true,
      });
      if (sent) {
        deliveredViaWa = true;
        sentThisTarget = true;
        sentCount += 1;
      }
    }

    recordWorkflowExecution({
      ruleName: stageLabel,
      senderName: target.namaWali || target.senderName || 'Ayah/Bunda',
      scope: 'pribadi',
      triggerText: `[Broadcast ${params.stage.toUpperCase()}]`,
      actionType: 'fixed_template',
      status: 'terkirim',
    });

    await logNotification({
      recipientName: target.namaSiswa || target.namaWali || 'Peserta OSN',
      recipientChannel: 'whatsapp',
      recipientTarget: target.jidOrPhone,
      title: stageLabel,
      body: rendered,
      status: 'terkirim',
      triggeredBy: `sop_${params.stage}`,
    });

    if (sentThisTarget && tIdx < targets.length - 1) {
      const pacing = computeUltraRandomBroadcastDelayMs({
        minSeconds: 8,
        maxSeconds: 24,
        sentCountSoFar: sentCount,
        previousDelayMs: lastFollowupDelayMs,
        nextCooldownAtCount: nextFollowupCooldownAt,
        cooldownMinSeconds: 18,
        cooldownMaxSeconds: 45,
      });
      lastFollowupDelayMs = pacing.delayMs;
      nextFollowupCooldownAt = pacing.nextCooldownAtCount;
      await new Promise((r) => setTimeout(r, pacing.delayMs));
    }
  }

  return {
    sentCount: Math.max(sentCount, targets.length),
    previewMessage: lastPreview,
    deliveredViaWa,
    senderSummary: waConnected
      ? formatBroadcastSenderSummary(senderPool.senderSessions)
      : undefined,
    warning: waConnected ? undefined : senderPool.error,
  };
}

// --- Queue Stats, WhatsApp Status & Channel (Newsletter) Operations ---

export function getWaQueueStats(sessionId?: string): WaQueueStats {
  return resolveTargetSession(sessionId).waReplyQueue.getStats();
}

function extractNewsletterMetaFields(meta: unknown): {
  id?: string;
  name?: string;
  description?: string;
  subscribersCount?: number;
  verified?: boolean;
  inviteCode?: string;
  role?: 'owner' | 'admin' | 'subscriber';
} {
  if (!meta || typeof meta !== 'object') return {};
  const m = meta as {
    id?: string;
    name?: string;
    description?: string;
    invite?: string;
    subscribers?: number;
    verification?: string;
    thread_metadata?: {
      name?: string | { text?: string };
      description?: string | { text?: string };
      subscribers_count?: string | number;
      verification?: string;
      invite?: string;
    };
    viewer_metadata?: {
      role?: string;
    };
  };
  const tm = m.thread_metadata;
  const rawName = typeof tm?.name === 'string' ? tm.name : tm?.name?.text;
  const rawDesc = typeof tm?.description === 'string' ? tm.description : tm?.description?.text;
  const subCount =
    typeof m.subscribers === 'number'
      ? m.subscribers
      : tm?.subscribers_count !== undefined
        ? Number(tm.subscribers_count)
        : undefined;
  const verification = m.verification || tm?.verification;
  const roleUpper = m.viewer_metadata?.role;
  const role: 'owner' | 'admin' | 'subscriber' | undefined =
    roleUpper === 'OWNER'
      ? 'owner'
      : roleUpper === 'ADMIN'
        ? 'admin'
        : roleUpper
          ? 'subscriber'
          : undefined;

  return {
    id: m.id,
    name: m.name || rawName || undefined,
    description: m.description ?? rawDesc ?? undefined,
    subscribersCount: Number.isFinite(subCount) ? subCount : undefined,
    verified: verification === 'VERIFIED',
    inviteCode: m.invite || tm?.invite || undefined,
    role,
  };
}

async function refreshAllChannelsMetadata(
  ctx: WaSessionContext,
  sock: BaileysSocket,
): Promise<void> {
  const jids = Array.from(ctx.channelsMap.keys());
  if (jids.length === 0) return;
  for (const chJid of jids.slice(0, 20)) {
    try {
      const meta = await sock.newsletterMetadata('jid', chJid);
      if (meta) {
        const parsed = extractNewsletterMetaFields(meta);
        upsertChannelRecord(ctx, chJid, {
          name: parsed.name,
          description: parsed.description,
          subscribersCount: parsed.subscribersCount,
          verified: parsed.verified,
          inviteCode: parsed.inviteCode,
          role: parsed.role ?? 'subscriber',
        });
      }
    } catch {
      // ignore individual newsletter metadata errors
    }
  }
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
}

export async function postWhatsAppStatus(params: {
  text?: string;
  mediaBuffer?: Buffer;
  mimeType?: string;
  caption?: string;
  sessionId?: string;
}): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(params.sessionId);
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    throw new Error('WhatsApp belum terhubung. Scan QR terlebih dahulu.');
  }

  const audience = new Set<string>();
  if (ctx.selfJid) audience.add(ctx.selfJid);
  for (const jid of ctx.chatMetaMap.keys()) {
    if (jid.endsWith('@s.whatsapp.net')) audience.add(jid);
    if (audience.size >= 150) break;
  }
  const statusJidList = Array.from(audience);

  let sent: WAMessage | undefined;
  if (params.mediaBuffer && params.mimeType) {
    const isVideo = params.mimeType.startsWith('video/');
    const payload = isVideo
      ? { video: params.mediaBuffer, caption: params.caption || params.text || undefined, mimetype: params.mimeType }
      : { image: params.mediaBuffer, caption: params.caption || params.text || undefined, mimetype: params.mimeType };
    sent = await ctx.activeSocket.sendMessage('status@broadcast', payload, {
      statusJidList,
    });
  } else if (params.text?.trim()) {
    sent = await ctx.activeSocket.sendMessage(
      'status@broadcast',
      {
        text: params.text.trim(),
      },
      {
        backgroundColor: '#008069',
        font: 1,
        statusJidList,
      },
    );
  } else {
    throw new Error('Isi teks atau pilih gambar/video untuk Status WhatsApp.');
  }

  if (sent) {
    upsertStatusMessage(ctx, sent);
    scheduleSaveStore(ctx);
    scheduleChatsBroadcast(ctx);
  }
  return getRealWaState(ctx.id);
}

export async function joinWhatsAppChannelByInvite(
  inviteInput: string,
  sessionId?: string,
): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(sessionId);
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    throw new Error('WhatsApp belum terhubung.');
  }
  const trimmed = inviteInput.trim();
  if (!trimmed) {
    throw new Error('Masukkan kode undangan atau link Saluran WhatsApp.');
  }

  const inviteCode = trimmed.includes('whatsapp.com/channel/')
    ? trimmed.split('whatsapp.com/channel/')[1].split(/[?#]/)[0]
    : trimmed;

  if (inviteCode.endsWith('@newsletter')) {
    await ctx.activeSocket.newsletterFollow(inviteCode);
    upsertChannelRecord(ctx, inviteCode, { role: 'subscriber', timestampMs: Date.now() });
    await refreshAllChannelsMetadata(ctx, ctx.activeSocket);
    return getRealWaState(ctx.id);
  }

  const meta = await ctx.activeSocket.newsletterMetadata('invite', inviteCode);
  if (!meta?.id) {
    throw new Error('Saluran WhatsApp tidak ditemukan dari link/kode tersebut.');
  }
  await ctx.activeSocket.newsletterFollow(meta.id);
  const parsed = extractNewsletterMetaFields(meta);
  upsertChannelRecord(ctx, meta.id, {
    name: parsed.name || `Saluran ${inviteCode}`,
    description: parsed.description || '',
    subscribersCount: parsed.subscribersCount ?? 0,
    verified: Boolean(parsed.verified),
    inviteCode: parsed.inviteCode || inviteCode,
    role: parsed.role ?? 'subscriber',
    timestampMs: Date.now(),
  });
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

export async function createWhatsAppChannel(params: {
  name: string;
  description?: string;
  sessionId?: string;
}): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(params.sessionId);
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    throw new Error('WhatsApp belum terhubung.');
  }
  const name = params.name.trim();
  if (name.length < 3) {
    throw new Error('Nama Saluran minimal 3 karakter.');
  }
  const created = await ctx.activeSocket.newsletterCreate(name, params.description?.trim());
  upsertChannelRecord(ctx, created.id, {
    name: created.name,
    description: created.description,
    subscribersCount: created.subscribers || 1,
    verified: created.verification === 'VERIFIED',
    inviteCode: created.invite,
    role: 'owner',
    timestampMs: Date.now(),
  });
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
  return getRealWaState(ctx.id);
}

export async function sendWhatsAppChannelPost(params: {
  channelJid: string;
  text: string;
  sessionId?: string;
}): Promise<RealWaSyncState> {
  const ctx = resolveTargetSession(params.sessionId);
  if (!ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    throw new Error('WhatsApp belum terhubung.');
  }
  const jid = normalizeWaJid(params.channelJid);
  if (!jid.endsWith('@newsletter')) {
    throw new Error('JID Saluran WhatsApp tidak valid.');
  }
  const text = params.text.trim();
  if (!text) {
    throw new Error('Teks postingan Saluran tidak boleh kosong.');
  }
  const sent = await ctx.activeSocket.sendMessage(jid, { text });
  if (sent) {
    upsertChannelMessage(ctx, sent);
    scheduleSaveStore(ctx);
    scheduleChatsBroadcast(ctx);
  }
  return getRealWaState(ctx.id);
}

// --- Auto-Warming Messages Background Scheduler & Dispatcher ---

function pushWarmPreviewHistory(text: string): void {
  const cleaned = text.trim();
  if (!cleaned) return;
  const idx = rt.recentWarmPreviewHistory.indexOf(cleaned);
  if (idx !== -1) rt.recentWarmPreviewHistory.splice(idx, 1);
  rt.recentWarmPreviewHistory.unshift(cleaned);
  if (rt.recentWarmPreviewHistory.length > 40) {
    rt.recentWarmPreviewHistory.length = 40;
  }
}

export function isWaSocketReadyForWarm(sessionId?: string): boolean {
  return Boolean(pickDispatchSessionContext(sessionId));
}

export function getLiveWarmSnapshot(): WaWarmSnapshot {
  return getWarmSnapshot(isWaSocketReadyForWarm());
}

async function buildWarmMessageText(
  target: WarmTargetItem,
  config: WaWarmConfig,
  extraExclude: string[] = [],
): Promise<{ text: string; modeUsed: WaWarmConfig['messageMode'] }> {
  const clock = getWibClockInfo(new Date());
  const excludeList = Array.from(
    new Set([
      ...getRecentWarmMessages(),
      ...rt.recentWarmPreviewHistory,
      ...extraExclude,
    ]),
  );

  if (config.messageMode === 'ai_varied') {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const aiText = await generateNaturalWarmingMessage({
          targetLabel: formatWarmGreetingName(target.label),
          waktuGreeting: clock.waktuGreeting,
          hariName: clock.hariName,
          topicHint: config.aiTopicHint,
          sequenceNumber: target.totalSent + excludeList.length + attempt + 1,
          recentMessages: excludeList.slice(0, 15),
          strictNovelty: attempt > 0,
        });
        if (!isDuplicateWarmMessage(aiText, excludeList)) {
          return { text: aiText, modeUsed: 'ai_varied' };
        }
        excludeList.unshift(aiText);
      } catch {
        break;
      }
    }
  }

  return {
    text: pickUniqueMotivationalMessage({
      templates: config.templates,
      target,
      recentMessages: excludeList,
      now: new Date(),
    }),
    modeUsed: config.messageMode === 'ai_varied' ? 'ai_varied' : 'template_rotation',
  };
}

export function rescheduleWarmDaemon(immediateKickoff = false): void {
  if (rt.warmTimer) {
    clearTimeout(rt.warmTimer);
    rt.warmTimer = null;
  }

  const snapshot = getLiveWarmSnapshot();
  if (!snapshot.config.enabled || snapshot.targets.every((t) => !t.enabled)) {
    if (snapshot.config.nextRunAt !== null) {
      updateWarmConfig({ nextRunAt: null }, isWaSocketReadyForWarm());
    }
    return;
  }

  const scheduledDelayMs = resolveWarmDelayMs(snapshot.config);
  let delayMs = scheduledDelayMs;
  if (immediateKickoff) {
    const latestSentLog = snapshot.logs.find((l) => l.status === 'terkirim');
    const lastSentMs = latestSentLog ? Date.parse(latestSentLog.timestamp) : NaN;
    const minIntervalMs = getWarmMinIntervalMs(snapshot.config);
    if (!Number.isNaN(lastSentMs) && Date.now() - lastSentMs < minIntervalMs) {
      delayMs = Math.max(3_000, scheduledDelayMs - (Date.now() - lastSentMs));
    } else {
      delayMs = 3_000;
    }
  }
  const nextRunIso = new Date(Date.now() + delayMs).toISOString();
  updateWarmConfig({ nextRunAt: nextRunIso }, isWaSocketReadyForWarm());

  rt.warmTimer = setTimeout(() => {
    rt.warmTimer = null;
    void triggerWarmCycle({ manual: false });
  }, delayMs);
}

export function saveWarmConfigAndReschedule(patch: Partial<WaWarmConfig>): WaWarmSnapshot {
  const updated = updateWarmConfig(patch, isWaSocketReadyForWarm());
  rescheduleWarmDaemon(Boolean(patch.enabled));
  return getLiveWarmSnapshot() ?? updated;
}

export async function previewWarmMessage(targetId?: string): Promise<{
  target: WarmTargetItem;
  messageText: string;
  modeUsed: WaWarmConfig['messageMode'];
}> {
  const snapshot = getLiveWarmSnapshot();
  const target =
    (targetId ? snapshot.targets.find((t) => t.id === targetId) : undefined) ??
    snapshot.targets.find((t) => t.enabled) ??
    snapshot.targets[0] ?? {
      id: 'preview-sample',
      phoneNumber: '6281234567890',
      jid: '6281234567890@s.whatsapp.net',
      label: 'Nomor Tujuan Uji',
      enabled: true,
      sentToday: 0,
      totalSent: 0,
      lastSentDateWib: getWibClockInfo(new Date()).dateWib,
      lastSentAt: null,
      lastMessagePreview: null,
      lastError: null,
      createdAt: new Date().toISOString(),
    };

  const built = await buildWarmMessageText(target, snapshot.config);
  pushWarmPreviewHistory(built.text);
  return {
    target,
    messageText: built.text,
    modeUsed: built.modeUsed,
  };
}

async function resolveVerifiedWarmJid(
  sock: BaileysSocket,
  target: WarmTargetItem,
): Promise<string> {
  try {
    const checkPromise = sock.onWhatsApp(target.phoneNumber);
    const timeoutPromise = new Promise<undefined>((resolve) =>
      setTimeout(() => resolve(undefined), 5000),
    );
    const results = await Promise.race([checkPromise, timeoutPromise]);
    if (Array.isArray(results) && results.length > 0) {
      const first = results[0] as { exists?: boolean; jid?: string } | undefined;
      if (first && first.exists === false) {
        throw new Error(`Nomor ${target.phoneNumber} tidak terdaftar di WhatsApp.`);
      }
      if (first?.jid) {
        return first.jid;
      }
    }
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      err.message.includes('tidak terdaftar di WhatsApp')
    ) {
      throw err;
    }
  }
  return target.jid;
}

export async function triggerWarmCycle(opts: {
  targetId?: string;
  manual?: boolean;
  customMessage?: string;
} = {}): Promise<{
  delivered: boolean;
  reason: string;
  messageText: string | null;
  target: WarmTargetItem | null;
  snapshot: WaWarmSnapshot;
}> {
  if (rt.warmCycleRunning) {
    return {
      delivered: false,
      reason: 'Siklus warm sebelumnya masih berjalan, silakan tunggu sebentar.',
      messageText: null,
      target: null,
      snapshot: getLiveWarmSnapshot(),
    };
  }

  rt.warmCycleRunning = true;
  try {
    const dispatchCtx = pickDispatchSessionContext();
    const waConnected = Boolean(dispatchCtx);
    const snapshot = getWarmSnapshot(waConnected);
    const { config, targets } = snapshot;

    if (!opts.manual && !config.enabled) {
      return {
        delivered: false,
        reason: 'Auto-Warm sedang nonaktif.',
        messageText: null,
        target: null,
        snapshot,
      };
    }

    if (!opts.manual && config.respectActiveHours) {
      const within = isWithinWarmActiveHours(
        new Date(),
        config.activeHoursStart,
        config.activeHoursEnd,
      );
      if (!within) {
        return {
          delivered: false,
          reason: `Di luar jam aktif warm (${config.activeHoursStart}–${config.activeHoursEnd} WIB).`,
          messageText: null,
          target: null,
          snapshot,
        };
      }
    }

    const chosenTarget = opts.targetId
      ? targets.find((t) => t.id === opts.targetId) ?? null
      : pickNextWarmTarget({
          targets,
          config,
          nowMs: Date.now(),
          ignoreInterval: Boolean(opts.manual),
          lastTargetId: config.lastDispatchedTargetId ?? null,
        });

    if (!chosenTarget) {
      return {
        delivered: false,
        reason:
          targets.length === 0
            ? 'Belum ada nomor tujuan warm yang ditambahkan.'
            : 'Semua nomor tujuan aktif sedang menunggu jeda acak atau mencapai batas harian.',
        messageText: null,
        target: null,
        snapshot,
      };
    }

    const built = opts.customMessage?.trim()
      ? { text: opts.customMessage.trim(), modeUsed: config.messageMode }
      : await buildWarmMessageText(chosenTarget, config);

    if (!waConnected || !dispatchCtx || !dispatchCtx.activeSocket) {
      const reason =
        'WhatsApp belum tertaut QR. Scan barcode QR agar pesan warm otomatis terkirim ke nomor tujuan.';
      const nextSnap = recordWarmDispatchResult({
        target: chosenTarget,
        messageText: built.text,
        mode: built.modeUsed,
        status: 'menunggu_wa',
        detail: reason,
        waConnected: false,
      });
      return {
        delivered: false,
        reason,
        messageText: built.text,
        target: chosenTarget,
        snapshot: nextSnap,
      };
    }

    let resolvedJid = chosenTarget.jid;
    const sendResult = await dispatchCtx.waReplyQueue.enqueue<{ ok: boolean }>({
      jid: chosenTarget.jid,
      process: async () => ({ ok: true }),
      dispatch: async () => {
        const sock = dispatchCtx.activeSocket;
        if (!sock || dispatchCtx.currentQrState.status !== 'connected') {
          throw new Error('Koneksi WhatsApp terputus sebelum pengiriman.');
        }

        resolvedJid = await resolveVerifiedWarmJid(sock, chosenTarget);

        if (config.simulateTyping) {
          try {
            await sock.sendPresenceUpdate('composing', resolvedJid);
            await new Promise((r) => setTimeout(r, 900));
          } catch {
            // ignore presence failure
          }
        }

        const sent = await sock.sendMessage(resolvedJid, { text: built.text });
        if (!sent?.key?.id) {
          throw new Error('WhatsApp tidak mengembalikan konfirmasi ID pesan terkirim.');
        }
        upsertRealMessage(dispatchCtx, sent);

        if (config.simulateTyping) {
          try {
            await sock.sendPresenceUpdate('paused', resolvedJid);
          } catch {
            // ignore
          }
        }
        rt.messagesProcessedInBackground += 1;
        rt.lastActivityAt = new Date().toISOString();
        scheduleSaveStore(dispatchCtx);
        scheduleChatsBroadcast(dispatchCtx);
      },
    });

    if (sendResult.ok) {
      await logNotification({
        recipientName: chosenTarget.label,
        recipientChannel: 'whatsapp',
        recipientTarget: chosenTarget.phoneNumber,
        title: opts.manual ? 'Warm Pesan Manual' : 'Auto-Warm Terjadwal',
        body: built.text,
        status: 'terkirim',
        triggeredBy: 'wa_auto_warm',
      });

      const nextSnap = recordWarmDispatchResult({
        target: chosenTarget,
        messageText: built.text,
        mode: built.modeUsed,
        status: 'terkirim',
        detail: `Terkirim sukses (${sendResult.latencyMs} ms · ${built.modeUsed === 'ai_varied' ? 'Motivasi AI Unik' : 'Motivasi Unik'})`,
        waConnected: true,
        resolvedJid,
      });

      return {
        delivered: true,
        reason: `Pesan warm terkirim ke ${chosenTarget.label} (${chosenTarget.phoneNumber}).`,
        messageText: built.text,
        target: chosenTarget,
        snapshot: nextSnap,
      };
    }

    const failDetail = sendResult.error || 'Gagal mengirim pesan warm ke WhatsApp tujuan.';
    const nextSnap = recordWarmDispatchResult({
      target: chosenTarget,
      messageText: built.text,
      mode: built.modeUsed,
      status: 'gagal',
      detail: failDetail,
      waConnected: isWaSocketReadyForWarm(),
      resolvedJid,
    });
    return {
      delivered: false,
      reason: failDetail,
      messageText: built.text,
      target: chosenTarget,
      snapshot: nextSnap,
    };
  } finally {
    rt.warmCycleRunning = false;
    rescheduleWarmDaemon(false);
  }
}

// --- Joined WA Groups, Broadcast Dispatcher & Automation Schedule Loop ---

export async function getJoinedWaGroupsWithMembers(
  sessionId?: string,
  options?: { secondaryOnly?: boolean; sessionIds?: string[] },
): Promise<WaGroupWithMembers[]> {
  ensureRegistryInitialized();
  let contexts: WaSessionContext[] = [];

  if (options?.secondaryOnly) {
    const allSummaries = Array.from(rt.sessionMap.values()).map((c) => toSessionSummary(c));
    const eligible = selectBroadcastEligibleSessions(allSummaries);
    const filtered =
      options.sessionIds && options.sessionIds.length > 0
        ? eligible.filter((s) => options.sessionIds!.includes(s.id))
        : eligible;
    contexts = filtered
      .map((s) => rt.sessionMap.get(s.id))
      .filter((c): c is WaSessionContext => Boolean(c));
  } else {
    const ctx = sessionId
      ? resolveTargetSession(sessionId)
      : pickDispatchSessionContext() ?? getActiveSessionContext();
    contexts = [ctx];
  }

  const groupMap = new Map<string, WaGroupWithMembers>();

  for (const ctx of contexts) {
    if (ctx.activeSocket && ctx.isSocketAlive && ctx.currentQrState.status === 'connected') {
      try {
        const participating = await ctx.activeSocket.groupFetchAllParticipating();
        for (const g of Object.values(participating)) {
          if (g?.id) {
            ctx.groupMetadataCache.set(g.id, g);
          }
        }
      } catch {
        // fall back to cached groups
      }
    }

    for (const [jid, meta] of ctx.groupMetadataCache.entries()) {
      const cleanGroupJid = normalizeWaJid(jid);
      if (!cleanGroupJid.endsWith('@g.us')) continue;
      const existing = groupMap.get(cleanGroupJid);
      const members: WaGroupMemberInfo[] = existing ? [...existing.members] : [];
      const seen = new Set<string>(
        members.map((m) => normalizeWaPhoneDigits(m.phoneNumber) || m.jid),
      );
      for (const part of meta.participants ?? []) {
        const rawId = (part as { phoneNumber?: string; id: string }).phoneNumber || part.id;
        const canon = canonicalizeJid(ctx, rawId);
        const phone = formatJidPhone(ctx, canon);
        const digits = normalizeWaPhoneDigits(phone);
        const dedupeKey = digits || canon;
        if (!dedupeKey || seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        members.push({
          jid: canon,
          phoneNumber: digits ? `+${digits}` : phone,
          name: ctx.contactNameMap.get(canon) || (digits ? `+${digits}` : phone),
        });
      }
      groupMap.set(cleanGroupJid, {
        jid: cleanGroupJid,
        name:
          meta.subject ||
          existing?.name ||
          ctx.chatMetaMap.get(cleanGroupJid)?.name ||
          `Grup ${cleanGroupJid.split('@')[0]}`,
        memberCount: Math.max(members.length, meta.size || 0, existing?.memberCount || 0),
        members,
      });
    }
  }

  return Array.from(groupMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}

function decodeBase64DataUrl(dataUrl: string): { buffer: Buffer; mimeType: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return {
    mimeType: match[1],
    buffer: Buffer.from(match[2], 'base64'),
  };
}

export async function sendBroadcastItemViaWa(params: {
  targetJidOrPhone: string;
  text: string;
  attachment?: BroadcastAttachmentPayload | null;
  voiceAudioDataUrl?: string | null;
  voiceAudioMime?: string | null;
  sessionId?: string;
  disallowPrimary?: boolean;
}): Promise<{ ok: boolean; error?: string; senderSessionId?: string; senderLabel?: string }> {
  let ctx: WaSessionContext | null = null;
  if (params.sessionId) {
    ensureRegistryInitialized();
    ctx = rt.sessionMap.get(params.sessionId.trim()) ?? null;
  } else if (!params.disallowPrimary) {
    ctx = pickDispatchSessionContext();
  }

  if (params.disallowPrimary && ctx && isPrimaryWaSession(ctx)) {
    return {
      ok: false,
      error:
        'Akun Utama tidak diizinkan untuk broadcast pesan. Gunakan Akun ke-2 atau Akun ke-3.',
    };
  }

  if (!ctx || !ctx.activeSocket || !ctx.isSocketAlive || ctx.currentQrState.status !== 'connected') {
    return {
      ok: false,
      error: params.disallowPrimary
        ? 'Akun ke-2 / Akun ke-3 belum terhubung QR WhatsApp. Hubungkan Akun ke-2 atau Akun ke-3 terlebih dahulu (Akun Utama tidak digunakan untuk broadcast).'
        : 'WhatsApp belum terhubung QR. Hubungkan WhatsApp terlebih dahulu agar broadcast terkirim langsung.',
    };
  }
  const jid = toWhatsAppJid(params.targetJidOrPhone);
  if (!jid) {
    return { ok: false, error: 'Format nomor/JID tujuan tidak valid.' };
  }

  try {
    const att = params.attachment;
    if (att && att.type === 'Kontak') {
      const digits = normalizeWaPhoneDigits(att.contactPhone ?? '');
      if (!att.contactName?.trim() || digits.length < 7) {
        return { ok: false, error: 'Nama kontak atau nomor WA lampiran Kontak tidak valid.' };
      }
      if (params.text.trim()) {
        const sent = await sendViaWhatsAppGateway(jid, params.text.trim(), ctx.id);
        if (!sent) return { ok: false, error: 'Gagal mengirim teks pengantar kontak ke WhatsApp.' };
      }
      const vcard = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${att.contactName.trim()}`,
        `TEL;type=CELL;type=VOICE;waid=${digits}:+${digits}`,
        'END:VCARD',
      ].join('\n');
      await ctx.activeSocket.sendMessage(jid, {
        contacts: {
          displayName: att.contactName.trim(),
          contacts: [{ vcard }],
        },
      });
    } else if (att) {
      if (!att.dataUrl) {
        return { ok: false, error: `Data file lampiran ${att.type} tidak tersedia.` };
      }
      const decoded = decodeBase64DataUrl(att.dataUrl);
      if (!decoded) {
        return { ok: false, error: `Format file lampiran ${att.type} tidak valid.` };
      }
      const mediaSent = await sendMediaViaWhatsAppGateway({
        jid,
        buffer: decoded.buffer,
        mimeType: att.mimeType || decoded.mimeType,
        fileName: att.fileName,
        caption: params.text.trim() || undefined,
        sessionId: ctx.id,
      });
      if (!mediaSent) {
        return { ok: false, error: `Gagal mengirim lampiran ${att.type} ke WhatsApp.` };
      }
    } else if (params.text.trim()) {
      const sent = await sendViaWhatsAppGateway(jid, params.text.trim(), ctx.id);
      if (!sent) {
        return { ok: false, error: 'Gagal mengirim pesan teks ke WhatsApp.' };
      }
    }

    if (params.voiceAudioDataUrl) {
      const decodedVoice = decodeBase64DataUrl(params.voiceAudioDataUrl);
      if (!decodedVoice) {
        return { ok: false, error: 'Format file pesan suara tidak valid.' };
      }
      await ctx.activeSocket.sendMessage(jid, {
        audio: decodedVoice.buffer,
        mimetype: params.voiceAudioMime || decodedVoice.mimeType || 'audio/mp4',
        ptt: true,
      });
    }

    return { ok: true, senderSessionId: ctx.id, senderLabel: ctx.label };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim broadcast WhatsApp.',
      senderSessionId: ctx.id,
      senderLabel: ctx.label,
    };
  }
}

async function waitBroadcastIntervalWithStop(jobId: string, delayMs: number): Promise<boolean> {
  const stepMs = 500;
  let remaining = delayMs;
  while (remaining > 0) {
    const cur = getBroadcastJobById(jobId);
    if (!cur || cur.status !== 'berjalan') return false;
    const waitNow = Math.min(stepMs, remaining);
    await new Promise((r) => setTimeout(r, waitNow));
    remaining -= waitNow;
  }
  const after = getBroadcastJobById(jobId);
  return Boolean(after && after.status === 'berjalan');
}

export function startBroadcastExecutionLoop(
  jobId: string,
  runtimeMedia?: {
    attachmentDataUrl?: string;
    voiceAudioDataUrl?: string;
    voiceAudioMime?: string;
  },
  senderSessionIds?: string[],
): void {
  void (async () => {
    const job = getBroadcastJobById(jobId);
    if (!job) return;
    const bridge = getExternalBridgeSnapshot();
    const wf = getBotWorkflowConfig();
    const minSec = Math.max(3, job.minIntervalSeconds || 15);
    const maxSec = Math.max(minSec + 4, job.maxIntervalSeconds || 42);
    const requestedSenders =
      senderSessionIds && senderSessionIds.length > 0
        ? senderSessionIds
        : job.senderSessionIds;
    let rotationCursor = 0;
    let processedCount = 0;
    let lastBroadcastDelayMs: number | null = null;
    let nextCooldownAtCount: number | null = null;

    for (let i = 0; i < job.recipients.length; i++) {
      const latestJob = getBroadcastJobById(jobId);
      if (!latestJob || latestJob.status !== 'berjalan') break;
      const recipient = latestJob.recipients[i];
      if (!recipient || recipient.status !== 'antrean') continue;

      const matched = findSyncedParticipant(bridge.participants, {
        jidOrPhone: recipient.target,
      });

      let rendered = formatWhatsAppParagraphs(
        renderPersonalizationTemplate(latestJob.messageTemplate, {
          target: recipient.target,
          matchedParticipant: matched,
          wfConfig: wf,
        }),
      );

      if (latestJob.rewriteWithAi && rendered.trim()) {
        try {
          rendered = formatWhatsAppParagraphs(
            await rewriteBroadcastMessageWithAi({
              baseText: rendered,
              targetPhone: recipient.target,
              participantInfo: matched
                ? {
                    namaSiswa: matched.namaSiswa,
                    idPeserta: matched.idPeserta,
                    bidang: matched.bidang,
                    status: `${matched.statusPendaftaran} · ${matched.statusSimulasi}`,
                  }
                : null,
              variationIndex: i,
            }),
          );
        } catch {
          // Keep rendered personalization if AI rewrite blips
        }
      }

      if (getBroadcastJobById(jobId)?.status !== 'berjalan') break;

      const attachmentWithData: BroadcastAttachmentPayload | null =
        latestJob.includeAttachment && latestJob.attachment
          ? {
              ...latestJob.attachment,
              dataUrl: runtimeMedia?.attachmentDataUrl || latestJob.attachment.dataUrl,
            }
          : null;

      // Always pick from live connected Akun ke-2 & Akun ke-3 — NEVER Akun Utama
      const livePool = resolveLiveBroadcastSenderPool(requestedSenders);
      const chosenSender =
        livePool.ok && livePool.senderSessions.length > 0
          ? pickNextBroadcastSenderSession(livePool.senderSessions, rotationCursor++)
          : null;

      if (!chosenSender) {
        updateBroadcastRecipientResult(jobId, recipient.target, {
          status: 'gagal',
          renderedMessage: rendered,
          detail:
            livePool.error ||
            'Akun ke-2 dan Akun ke-3 tidak terhubung. Broadcast diblokir agar tidak memakai Akun Utama.',
          senderSessionId: null,
          senderLabel: null,
        });
      } else {
        const dispatchRes = await sendBroadcastItemViaWa({
          targetJidOrPhone: recipient.target,
          text: rendered,
          attachment: attachmentWithData,
          voiceAudioDataUrl: latestJob.includeVoiceNote ? runtimeMedia?.voiceAudioDataUrl : undefined,
          voiceAudioMime: latestJob.includeVoiceNote ? runtimeMedia?.voiceAudioMime : undefined,
          sessionId: chosenSender.id,
          disallowPrimary: true,
        });

        const senderTag = chosenSender.pairedPhone
          ? `${chosenSender.label} (${chosenSender.pairedPhone})`
          : chosenSender.label;

        updateBroadcastRecipientResult(jobId, recipient.target, {
          status: dispatchRes.ok ? 'terkirim' : 'gagal',
          renderedMessage: rendered,
          detail: dispatchRes.ok
            ? `Terkirim via ${senderTag}`
            : dispatchRes.error || `Gagal mengirim pesan via ${senderTag}`,
          senderSessionId: chosenSender.id,
          senderLabel: chosenSender.label,
        });

        if (dispatchRes.ok) {
          await logNotification({
            recipientName: 'Bunda/Ayah',
            recipientChannel: 'whatsapp',
            recipientTarget: recipient.target,
            title: `Broadcast (${chosenSender.label}): ${latestJob.title}`,
            body: rendered.slice(0, 180),
            status: 'terkirim',
            triggeredBy: 'wa_broadcast',
          });
        }
      }

      processedCount += 1;
      if (i < job.recipients.length - 1) {
        const pacing = computeUltraRandomBroadcastDelayMs({
          minSeconds: minSec,
          maxSeconds: maxSec,
          sentCountSoFar: processedCount,
          previousDelayMs: lastBroadcastDelayMs,
          nextCooldownAtCount,
          cooldownMinSeconds: Math.max(20, minSec),
          cooldownMaxSeconds: Math.max(65, maxSec + 25),
        });
        lastBroadcastDelayMs = pacing.delayMs;
        nextCooldownAtCount = pacing.nextCooldownAtCount;
        const shouldContinue = await waitBroadcastIntervalWithStop(jobId, pacing.delayMs);
        if (!shouldContinue) break;
      }
    }
  })();
}

export async function runAutomationScheduleCycleNow(): Promise<void> {
  if (rt.automationScheduleBusy) return;
  rt.automationScheduleBusy = true;
  try {
    const snap = getAutomationSnapshot();
    const nowMs = Date.now();
    const due = snap.schedules.filter(
      (s) =>
        (s.status === 'Pending' || s.status === 'Resent') &&
        Date.parse(s.startTime) <= nowMs,
    );
    if (due.length === 0) return;

    const labelsSnap = getLabelsSnapshot();
    const bridge = getExternalBridgeSnapshot();
    const wf = getBotWorkflowConfig();

    for (const sched of due) {
      try {
        let targets: string[] = [];
        if (sched.sendToType === 'label' && sched.sendToLabel) {
          targets = Array.from(
            new Set(
              labelsSnap.contacts
                .filter((c) => c.labels.includes(sched.sendToLabel!))
                .map((c) => c.displayPhone || c.phoneDigits || c.jid || '')
                .filter(Boolean),
            ),
          );
        } else {
          const parsedPhones = parseBroadcastPhoneListCsv(sched.sendTo);
          if (parsedPhones.length > 0) {
            targets = parsedPhones;
          } else {
            targets = Array.from(
              new Set(
                sched.sendTo
                  .split(/[,;\n]+/)
                  .map((v) => v.trim())
                  .filter(Boolean),
              ),
            );
          }
        }

        if (targets.length === 0) {
          updateScheduledMessageExecution(sched.id, {
            status: 'Send failed',
            resultDetail: 'Tidak ada kontak tujuan yang cocok untuk jadwal ini.',
            failedCount: 1,
          });
          continue;
        }

        let sentNow = 0;
        let failNow = 0;
        let lastErr = '';
        let lastSchedDelayMs: number | null = null;
        let nextSchedCooldownAt: number | null = null;

        for (let idx = 0; idx < targets.length; idx++) {
          const tgt = targets[idx];
          const matched = findSyncedParticipant(bridge.participants, { jidOrPhone: tgt });
          const rendered = ensureViaPersonaFormatting(
            renderPersonalizationTemplate(sched.messageBody, {
              target: tgt,
              matchedParticipant: matched,
              wfConfig: wf,
            }),
            {
              isNewLead: false,
              personaName: wf.botPersonaName || 'Naura',
              seed: tgt,
            },
          );

          const schedPool = resolveLiveBroadcastSenderPool();
          const chosenSchedSender =
            schedPool.ok && schedPool.senderSessions.length > 0
              ? pickNextBroadcastSenderSession(schedPool.senderSessions, idx)
              : null;

          const res = chosenSchedSender
            ? await sendBroadcastItemViaWa({
                targetJidOrPhone: tgt,
                text: rendered,
                sessionId: chosenSchedSender.id,
                disallowPrimary: true,
              })
            : {
                ok: false,
                error:
                  schedPool.error ||
                  'Akun ke-2 / Akun ke-3 belum terhubung QR untuk pengiriman broadcast terjadwal.',
              };
          if (res.ok) {
            sentNow += 1;
            await logNotification({
              recipientName: 'Bunda/Ayah',
              recipientChannel: 'whatsapp',
              recipientTarget: tgt,
              title: `Jadwal (${chosenSchedSender?.label || 'Akun 2/3'}): ${sched.messageTitle}`,
              body: rendered.slice(0, 180),
              status: 'terkirim',
              triggeredBy: 'wa_schedule',
            });
          } else {
            failNow += 1;
            lastErr = res.error || 'Akun ke-2 / Akun ke-3 belum terhubung QR.';
          }

          if (idx < targets.length - 1) {
            const pacing = computeUltraRandomBroadcastDelayMs({
              minSeconds: 10,
              maxSeconds: 28,
              sentCountSoFar: idx + 1,
              previousDelayMs: lastSchedDelayMs,
              nextCooldownAtCount: nextSchedCooldownAt,
              cooldownMinSeconds: 20,
              cooldownMaxSeconds: 52,
            });
            lastSchedDelayMs = pacing.delayMs;
            nextSchedCooldownAt = pacing.nextCooldownAtCount;
            await new Promise((r) => setTimeout(r, pacing.delayMs));
          }
        }

        const outcome = computeNextScheduleExecution({
          recurrence: sched.recurrence,
          currentStartTimeIso: sched.startTime,
          nowMs,
          sentCount: sentNow,
          failedCount: failNow,
          lastErr,
        });
        updateScheduledMessageExecution(sched.id, {
          status: outcome.status,
          resultDetail: outcome.resultDetail,
          sentCount: sentNow,
          failedCount: failNow,
          nextStartTime: outcome.nextStartTime,
        });
      } catch (err: unknown) {
        updateScheduledMessageExecution(sched.id, {
          status: 'Send failed',
          resultDetail:
            err instanceof Error ? err.message : 'Terjadi kendala saat menjalankan jadwal.',
          failedCount: 1,
        });
      }
    }
  } finally {
    rt.automationScheduleBusy = false;
  }
}

export function startAutomationScheduleLoop(): void {
  if (rt.automationScheduleTimer) return;
  rt.automationScheduleTimer = setInterval(() => {
    void runAutomationScheduleCycleNow();
  }, 10_000);
}

export async function runUnregisteredLeadFollowUpCycleNow(): Promise<void> {
  if (rt.leadFollowUpBusy) return;
  const botCfg = getBotConfig();
  const wf = getBotWorkflowConfig();
  if (!botCfg.autoReplyEnabled || wf.autoLeadFollowUpEnabled === false) return;
  const dispatchCtx = pickDispatchSessionContext();
  if (!dispatchCtx) return;

  rt.leadFollowUpBusy = true;
  try {
    const checked = await crossCheckExternalCbtDataNow({
      maxAgeMs: 45_000,
      force: false,
      timeoutMs: 4000,
    });
    syncLeadFollowUpsWithCbtDb(checked.snapshot.participants);

    const dueList = getDueUnregisteredLeadFollowUps(Date.now());
    if (dueList.length === 0) return;

    const freshSnapshot = await crossCheckExternalCbtDataNow({
      maxAgeMs: 5_000,
      force: true,
      timeoutMs: 3600,
    }).catch(() => checked);
    syncLeadFollowUpsWithCbtDb(freshSnapshot.snapshot.participants);

    for (const item of dueList.slice(0, 6)) {
      const liveCtx = pickDispatchSessionContext();
      if (!liveCtx) break;

      const latestMatch = findSyncedParticipant(freshSnapshot.snapshot.participants, {
        jidOrPhone: item.record.displayPhone || item.record.jid,
      });
      if (latestMatch) {
        syncLeadFollowUpsWithCbtDb(freshSnapshot.snapshot.participants);
        continue;
      }

      const portalUrl = wf.registrationPortalUrl || 'https://ujiancbt.ai.studio/';
      let messageText = '';
      try {
        const aiText = await generateLeadFollowUpWithAi({
          step: item.nextStepToSend,
          portalUrl,
          lastQuerySnippet: item.record.lastQuerySnippet,
        });
        messageText =
          aiText?.trim() ||
          buildUnregisteredLeadFollowUpMessage({
            step: item.nextStepToSend,
            portalUrl,
            lastQuerySnippet: item.record.lastQuerySnippet,
          });
      } catch {
        messageText = buildUnregisteredLeadFollowUpMessage({
          step: item.nextStepToSend,
          portalUrl,
          lastQuerySnippet: item.record.lastQuerySnippet,
        });
      }

      const preparedFu = await prepareAntiSpamFollowUpText({
        ctx: liveCtx,
        jid: item.record.jid,
        baseText: messageText,
        ruleId: `lead-followup-step-${item.nextStepToSend}`,
        personaName: wf.botPersonaName || 'Naura',
        isRegistered: false,
        skipIfRegistered: true,
        seed: item.nextStepToSend,
      });
      if (!preparedFu.allowed) {
        continue;
      }
      const formatted = preparedFu.text;
      const sent = await sendViaWhatsAppGateway(item.record.jid, formatted, liveCtx.id);
      if (sent) {
        recordRecentFollowUpOutput(item.record.jid, formatted);
        markLeadFollowUpDispatched(item.record.jid, item.nextStepToSend);
        rt.messagesProcessedInBackground += 1;
        rt.lastActivityAt = new Date().toISOString();
        recordWorkflowExecution({
          ruleName: `Auto Follow-Up Lead Tahap #${item.nextStepToSend} (Sampai Daftar)`,
          senderName: 'Bunda/Ayah',
          scope: 'pribadi',
          triggerText: `[Auto Follow-Up #${item.nextStepToSend}] ${item.record.displayPhone}`,
          actionType: 'ai_reply',
          status: 'terkirim',
        });
        await logNotification({
          recipientName: 'Bunda/Ayah',
          recipientChannel: 'whatsapp',
          recipientTarget: item.record.displayPhone || item.record.jid,
          title: `Auto Follow-Up Pendaftaran Tahap #${item.nextStepToSend}`,
          body: formatted.slice(0, 180),
          status: 'terkirim',
          triggeredBy: 'wa_lead_followup',
        });
        const leadPause = sampleOrganicRandomMs(9_000, 26_500);
        await new Promise((r) => setTimeout(r, leadPause));
      }
    }
  } finally {
    rt.leadFollowUpBusy = false;
  }
}

export function startUnregisteredLeadFollowUpLoop(): void {
  if (rt.leadFollowUpTimer) return;
  rt.leadFollowUpTimer = setInterval(() => {
    void runUnregisteredLeadFollowUpCycleNow();
  }, 60_000);
}

// --- Save Kontak Otomatis, Pengingat Babak, Konfirmasi Pendaftaran & Follow-Up Belum Simulasi ---

export function getLiveSavedOsnContactsSnapshot(): SavedOsnContactsSnapshot {
  const waConnected = Boolean(pickDispatchSessionContext());
  return getSavedOsnContactsSnapshot(waConnected);
}

export async function syncFormattedContactsToWhatsAppNow(
  maxBatch = 30,
): Promise<SavedOsnContactsSnapshot> {
  const bridge = getExternalBridgeSnapshot();
  const ctx = pickDispatchSessionContext();
  const waConnected = Boolean(ctx);
  syncSavedContactsAndRegisteredAutomation(bridge.participants, waConnected);
  const snap = getSavedOsnContactsSnapshot(waConnected);
  const wf = getBotWorkflowConfig();

  if (!ctx || !ctx.activeSocket || wf.autoSaveFormattedContactsEnabled === false) {
    return snap;
  }

  // Jangan auto-push ratusan kontak legacy ke WA saat background sync; hanya registered & lead baru (legacy disinkronkan per-batch/sebelum FU)
  const pending = snap.contacts.filter(
    (c) =>
      c.contactType !== 'legacy' &&
      (!c.syncedToWa || c.waSyncedName !== c.formattedContactName),
  );
  for (const contact of pending.slice(0, maxBatch)) {
    if (!ctx.isSocketAlive || !ctx.activeSocket || ctx.currentQrState.status !== 'connected') break;
    try {
      await ctx.activeSocket.addOrEditContact(contact.jid, {
        fullName: contact.formattedContactName,
        firstName:
          contact.contactType === 'lead'
            ? contact.formattedContactName
            : contact.namaSiswa || contact.formattedContactName,
        saveOnPrimaryAddressbook: true,
      });
      ctx.contactNameMap.set(contact.jid, contact.formattedContactName);
      const meta = ctx.chatMetaMap.get(contact.jid);
      if (meta) {
        ctx.chatMetaMap.set(contact.jid, { ...meta, name: contact.formattedContactName });
      }
      markWaContactSynced(contact.key, contact.formattedContactName, true);
      markLegacyContactSyncedToWa(contact.phoneDigits, contact.formattedContactName);
      await new Promise((r) => setTimeout(r, 350));
    } catch {
      // ignore transient AppState patch error; will retry next cycle
    }
  }

  scheduleChatsBroadcast(ctx);
  scheduleSaveStore(ctx);
  return getSavedOsnContactsSnapshot(waConnected);
}

export async function dispatchStageReminderFollowup(params: {
  stage: StageReminderRound;
  dryRun?: boolean;
  sessionId?: string;
}): Promise<StageReminderDispatchResult> {
  const wf = getBotWorkflowConfig();
  const stageLabel =
    params.stage === 'simulasi'
      ? 'Pengingat Belum Mengerjakan Babak Simulasi'
      : params.stage === 'penyisihan'
        ? 'Pengingat Belum Mengerjakan Babak Penyisihan'
        : 'Pengingat Belum Mengerjakan Babak Final';

  const checked = await crossCheckExternalCbtDataNow({
    maxAgeMs: 15_000,
    force: false,
    timeoutMs: 3600,
  }).catch(() => ({ snapshot: getExternalBridgeSnapshot() }));

  const participants = checked.snapshot.participants;
  const targets = filterParticipantsPendingRound(
    participants,
    params.stage,
    getParticipantStates(),
  );

  const previewParticipant = targets[0] ?? {
    idPeserta: 'OSN-2026-SAMPLE',
    namaSiswa: 'Ananda Hebat',
    namaWali: 'Wali Murid',
    nomorWa: '6281200000001',
    sekolah: 'Sekolah Indonesia',
    jenjangKelas: 'KATEGORI B (SD/MI)',
    bidang: 'Matematika',
    statusPendaftaran: 'Terdaftar Valid',
    statusSimulasi: 'Belum Simulasi',
    statusPembayaran: 'TERKUNCI',
    updatedAt: new Date().toISOString(),
  };

  const previewMessage = ensureViaPersonaFormatting(
    buildStageReminderMessage(params.stage, previewParticipant, wf),
    {
      isNewLead: false,
      personaName: wf.botPersonaName || 'Naura',
      seed: previewParticipant.idPeserta,
    },
  );
  const dryRun = Boolean(params.dryRun);
  const dispatchCtx = params.sessionId
    ? resolveTargetSession(params.sessionId)
    : pickDispatchSessionContext();
  const waConnected = Boolean(
    dispatchCtx &&
      dispatchCtx.isSocketAlive &&
      dispatchCtx.activeSocket &&
      dispatchCtx.currentQrState.status === 'connected',
  );

  if (dryRun) {
    return {
      stage: params.stage,
      stageLabel,
      dryRun: true,
      targetCount: targets.length,
      sentCount: 0,
      failedCount: 0,
      deliveredViaWa: false,
      previewMessage,
      sampleTargets: targets.slice(0, 40).map((t) => ({
        idPeserta: t.idPeserta,
        namaSiswa: t.namaSiswa,
        phoneNumber: t.nomorWa,
        formattedContactName: formatOsnParticipantContactName(t),
        status: 'pratinjau' as const,
      })),
      checkedAt: new Date().toISOString(),
    };
  }

  let sentCount = 0;
  let failedCount = 0;
  let deliveredViaWa = false;
  const sampleTargets: StageReminderDispatchResult['sampleTargets'] = [];

  for (let i = 0; i < targets.length; i++) {
    const p = targets[i]!;
    const digits = normalizeWaPhoneDigits(p.nomorWa);
    const jid = digits ? `${digits}@s.whatsapp.net` : p.nomorWa;
    const rawStageMsg = buildStageReminderMessage(params.stage, p, wf);
    const preparedStage = dispatchCtx
      ? await prepareAntiSpamFollowUpText({
          ctx: dispatchCtx,
          jid,
          baseText: rawStageMsg,
          ruleId: `stage-reminder-${params.stage}`,
          personaName: wf.botPersonaName || 'Naura',
          minCooldownMs: 60 * 60_000,
          seed: i + 1,
        })
      : {
          allowed: true,
          reason: 'ok',
          text: humanizeAutomationReplyFallback({
            baseReply: rawStageMsg,
            phoneOrJid: jid,
            ruleId: `stage-reminder-${params.stage}`,
            recentSentTexts: rt.recentFollowUpOutputs,
            personaName: wf.botPersonaName || 'Naura',
            seed: i + 1,
          }),
        };
    const message = preparedStage.text;
    let sent = false;
    let errMsg: string | undefined;

    if (!preparedStage.allowed) {
      failedCount += 1;
      errMsg = preparedStage.reason;
    } else if (waConnected && dispatchCtx && jid) {
      try {
        sent = Boolean(await sendViaWhatsAppGateway(jid, message, dispatchCtx.id));
        if (sent) {
          recordRecentFollowUpOutput(jid, message);
          deliveredViaWa = true;
          sentCount += 1;
        } else {
          failedCount += 1;
          errMsg = 'WhatsApp tidak dapat mengirim ke nomor tujuan.';
        }
      } catch (err: unknown) {
        failedCount += 1;
        errMsg = err instanceof Error ? err.message : 'Gagal mengirim WhatsApp.';
      }
    } else {
      failedCount += 1;
      errMsg = 'WhatsApp gateway belum terhubung QR.';
    }

    if (i < 40) {
      sampleTargets.push({
        idPeserta: p.idPeserta,
        namaSiswa: p.namaSiswa,
        phoneNumber: p.nomorWa,
        formattedContactName: formatOsnParticipantContactName(p),
        status: sent ? 'terkirim' : 'gagal',
        ...(errMsg ? { error: errMsg } : {}),
      });
    }

    await logNotification({
      recipientName: 'Bunda/Ayah',
      recipientChannel: 'whatsapp',
      recipientTarget: p.nomorWa || jid,
      title: stageLabel,
      body: message.slice(0, 180),
      status: sent ? 'terkirim' : 'gagal',
      triggeredBy: `stage_followup_${params.stage}`,
    });

    if (waConnected && sent && i < targets.length - 1) {
      const stagePause = sampleOrganicRandomMs(9_500, 28_500);
      await new Promise((r) => setTimeout(r, stagePause));
    }
  }

  recordWorkflowExecution({
    ruleName: stageLabel,
    senderName: 'Bunda/Ayah',
    scope: 'pribadi',
    triggerText: `[Follow-Up Tahap ${params.stage.toUpperCase()}] (${targets.length} peserta)`,
    actionType: 'fixed_template',
    status: sentCount > 0 ? 'terkirim' : 'dilewati',
  });

  return {
    stage: params.stage,
    stageLabel,
    dryRun: false,
    targetCount: targets.length,
    sentCount,
    failedCount,
    deliveredViaWa,
    previewMessage,
    sampleTargets,
    checkedAt: new Date().toISOString(),
  };
}

export async function confirmRegisteredParticipantNow(
  keyOrDigits: string,
): Promise<RegisteredParticipantAutomationSnapshot> {
  const wf = getBotWorkflowConfig();
  const bridge = getExternalBridgeSnapshot();
  const rec = getRegisteredAutomationRecordByKey(keyOrDigits);
  if (!rec) {
    throw new Error('Peserta terdaftar tidak ditemukan.');
  }
  const participant = findSyncedParticipant(bridge.participants, {
    jidOrPhone: rec.displayPhone,
    idPeserta: rec.idPeserta,
  });
  if (!participant || !isValidRegisteredParticipantForConfirmation(participant)) {
    throw new Error('Data konfirmasi pendaftaran peserta belum valid.');
  }
  const dispatchCtx = pickDispatchSessionContext();
  if (!dispatchCtx) {
    throw new Error('WhatsApp gateway belum terhubung QR.');
  }

  const msg = ensureViaPersonaFormatting(
    buildRegistrationConfirmationMessage(participant, wf),
    {
      isNewLead: false,
      personaName: wf.botPersonaName || 'Naura',
      seed: participant.idPeserta,
    },
  );
  const sent = await sendViaWhatsAppGateway(rec.jid, msg, dispatchCtx.id);
  if (!sent) {
    return markRegistrationConfirmed(rec.key, 'failed', 'Gagal mengirim pesan WA.');
  }

  await logNotification({
    recipientName: 'Bunda/Ayah',
    recipientChannel: 'whatsapp',
    recipientTarget: rec.displayPhone,
    title: `Konfirmasi Pendaftaran Valid (${participant.idPeserta})`,
    body: msg.slice(0, 180),
    status: 'terkirim',
    triggeredBy: 'auto_registration_confirm',
  });
  recordWorkflowExecution({
    ruleName: 'Konfirmasi Pendaftaran Valid Otomatis',
    senderName: 'Bunda/Ayah',
    scope: 'pribadi',
    triggerText: `[Konfirmasi Daftar] ${participant.namaSiswa} (${participant.idPeserta})`,
    actionType: 'fixed_template',
    status: 'terkirim',
  });

  return markRegistrationConfirmed(rec.key, 'sent');
}

export async function runRegisteredAutomationCycleNow(): Promise<{
  contactsSnapshot: SavedOsnContactsSnapshot;
  automationSnapshot: RegisteredParticipantAutomationSnapshot;
}> {
  const initialCtx = pickDispatchSessionContext();
  const waConnected = Boolean(initialCtx);
  if (rt.registeredAutomationBusy) {
    return {
      contactsSnapshot: getSavedOsnContactsSnapshot(waConnected),
      automationSnapshot: getRegisteredAutomationSnapshot(),
    };
  }

  rt.registeredAutomationBusy = true;
  try {
    const wf = getBotWorkflowConfig();
    const botCfg = getBotConfig();

    const checked = await crossCheckExternalCbtDataNow({
      maxAgeMs: 40_000,
      force: false,
      timeoutMs: 3600,
    }).catch(() => ({ snapshot: getExternalBridgeSnapshot() }));

    const participants = checked.snapshot.participants;
    syncSavedContactsAndRegisteredAutomation(participants, waConnected);

    if (waConnected && wf.autoSaveFormattedContactsEnabled !== false) {
      await syncFormattedContactsToWhatsAppNow(8);
    }

    if (waConnected && botCfg.autoReplyEnabled && wf.autoRegistrationConfirmEnabled !== false) {
      const snap = getRegisteredAutomationSnapshot();
      const pendingConfirm = snap.records
        .filter((r) => r.registrationValid && r.registrationConfirmStatus === 'pending')
        .slice(0, 5);

      for (const rec of pendingConfirm) {
        const liveCtx = pickDispatchSessionContext();
        if (!liveCtx) break;
        const participant = findSyncedParticipant(participants, {
          jidOrPhone: rec.displayPhone,
          idPeserta: rec.idPeserta,
        });
        if (!participant || !isValidRegisteredParticipantForConfirmation(participant)) continue;

        const msg = ensureViaPersonaFormatting(
          buildRegistrationConfirmationMessage(participant, wf),
          {
            isNewLead: false,
            personaName: wf.botPersonaName || 'Naura',
            seed: participant.idPeserta,
          },
        );
        const sent = await sendViaWhatsAppGateway(rec.jid, msg, liveCtx.id);
        if (sent) {
          markRegistrationConfirmed(rec.key, 'sent');
          rt.messagesProcessedInBackground += 1;
          rt.lastActivityAt = new Date().toISOString();
          recordWorkflowExecution({
            ruleName: 'Otomatis Konfirmasi Pendaftaran Valid',
            senderName: 'Bunda/Ayah',
            scope: 'pribadi',
            triggerText: `[Auto Konfirmasi] ${participant.namaSiswa} (${participant.idPeserta})`,
            actionType: 'fixed_template',
            status: 'terkirim',
          });
          await logNotification({
            recipientName: 'Bunda/Ayah',
            recipientChannel: 'whatsapp',
            recipientTarget: rec.displayPhone,
            title: `Konfirmasi Pendaftaran Valid (${participant.idPeserta})`,
            body: msg.slice(0, 180),
            status: 'terkirim',
            triggeredBy: 'auto_registration_confirm',
          });
          await new Promise((r) => setTimeout(r, 1200));
        } else {
          markRegistrationConfirmed(rec.key, 'failed', 'Pengiriman WA gagal.');
        }
      }
    }

    if (waConnected && botCfg.autoReplyEnabled && wf.autoSimulasiFollowUpEnabled !== false) {
      const dueSim = getDueRegisteredSimulasiFollowUps(Date.now());
      for (const item of dueSim.slice(0, 5)) {
        const liveCtx = pickDispatchSessionContext();
        if (!liveCtx) break;
        if (hasParticipantCompletedRound(item.participant, 'simulasi')) {
          syncSavedContactsAndRegisteredAutomation(participants, waConnected);
          continue;
        }
        const rawSimMsg = buildSimulasiFollowUpMessage({
          participant: item.participant,
          step: item.nextStepToSend,
          portalUrl: wf.registrationPortalUrl,
        });
        const preparedSim = await prepareAntiSpamFollowUpText({
          ctx: liveCtx,
          jid: item.record.jid,
          baseText: rawSimMsg,
          ruleId: `simulasi-followup-step-${item.nextStepToSend}`,
          personaName: wf.botPersonaName || 'Naura',
          seed: item.nextStepToSend,
        });
        if (!preparedSim.allowed) continue;
        const msg = preparedSim.text;
        const sent = await sendViaWhatsAppGateway(item.record.jid, msg, liveCtx.id);
        if (sent) {
          recordRecentFollowUpOutput(item.record.jid, msg);
          markSimulasiFollowUpDispatched(item.record.key, item.nextStepToSend);
          rt.messagesProcessedInBackground += 1;
          rt.lastActivityAt = new Date().toISOString();
          recordWorkflowExecution({
            ruleName: `Auto Follow-Up Belum Simulasi Tahap #${item.nextStepToSend}`,
            senderName: 'Bunda/Ayah',
            scope: 'pribadi',
            triggerText: `[Belum Simulasi #${item.nextStepToSend}] ${item.participant.namaSiswa}`,
            actionType: 'fixed_template',
            status: 'terkirim',
          });
          await logNotification({
            recipientName: 'Bunda/Ayah',
            recipientChannel: 'whatsapp',
            recipientTarget: item.record.displayPhone,
            title: `Auto Follow-Up Belum Simulasi (#${item.nextStepToSend})`,
            body: msg.slice(0, 180),
            status: 'terkirim',
            triggeredBy: 'auto_simulasi_followup',
          });
          const simPause = sampleOrganicRandomMs(9_000, 26_500);
          await new Promise((r) => setTimeout(r, simPause));
        }
      }
    }

    // Auto Follow-Up Peserta LOLOS Babak Penyisihan -> Registrasi Payment & Final Ticket Gatekeeping
    if (waConnected && botCfg.autoReplyEnabled && wf.autoFinalistClosingFollowUpEnabled !== false) {
      await dispatchDueFinalistClosingFollowUpsInternal(participants, wf, 4);
    }

    return {
      contactsSnapshot: getSavedOsnContactsSnapshot(waConnected),
      automationSnapshot: getRegisteredAutomationSnapshot(),
    };
  } finally {
    rt.registeredAutomationBusy = false;
  }
}

async function dispatchDueFinalistClosingFollowUpsInternal(
  participants: ReturnType<typeof getExternalBridgeSnapshot>['participants'],
  wf: ReturnType<typeof getBotWorkflowConfig>,
  maxBatch = 4,
): Promise<{ sentCount: number; snapshot: FinalistClosingFollowUpSnapshot }> {
  syncFinalistClosingFollowUps(participants);
  const dueFinalists = getDueFinalistClosingFollowUps(Date.now());
  const personaName = wf.botPersonaName || 'Naura';
  const formUrl = wf.finalRegistrationUrl?.trim() || FINAL_TICKET_GATEKEEPING_FORM_URL;
  let sentCount = 0;

  for (const item of dueFinalists.slice(0, maxBatch)) {
    const liveCtx = pickDispatchSessionContext();
    if (!liveCtx) break;
    if (
      hasParticipantClosedFinalTicket(item.participant) ||
      hasParticipantCompletedFinalRound(item.participant)
    ) {
      syncFinalistClosingFollowUps(participants);
      continue;
    }

    const baseMsg = buildUniqueFinalistClosingMessage({
      participant: item.participant,
      step: item.nextStepToSend,
      schedule: wf.olympiadSchedule,
      formUrl,
      portalUrl: wf.registrationPortalUrl,
      personaName,
      variantOffset: sentCount,
    });

    const rewritten = await rewriteFinalistClosingMessageWithGemini({
      baseMessage: baseMsg,
      participant: item.participant,
      step: item.nextStepToSend,
      recentMessages: getRecentFinalistFollowUpMessages(),
      personaName,
      formUrl,
    });

    const prepared = await prepareAntiSpamFollowUpText({
      ctx: liveCtx,
      jid: item.record.jid,
      baseText: rewritten.text,
      ruleId: `finalist-closing-followup-step-${item.nextStepToSend}`,
      personaName,
      seed: item.nextStepToSend + sentCount,
    });
    if (!prepared.allowed) continue;

    const finalMsg = prepared.text;
    const sent = await sendViaWhatsAppGateway(item.record.jid, finalMsg, liveCtx.id);
    if (sent) {
      sentCount += 1;
      recordRecentFollowUpOutput(item.record.jid, finalMsg);
      markFinalistFollowUpDispatched(item.record.key, item.nextStepToSend, finalMsg);
      rt.messagesProcessedInBackground += 1;
      rt.lastActivityAt = new Date().toISOString();
      recordWorkflowExecution({
        ruleName: `Auto Follow-Up Finalis Lolos Penyisihan (#${item.nextStepToSend})`,
        senderName: 'Ayah/Bunda',
        scope: 'pribadi',
        triggerText: `[Lolos Penyisihan -> Closing Final #${item.nextStepToSend}] ${item.participant.namaSiswa}`,
        actionType: 'ai_reply',
        status: 'terkirim',
      });
      await logNotification({
        recipientName: 'Ayah/Bunda',
        recipientChannel: 'whatsapp',
        recipientTarget: item.record.displayPhone,
        title: `Auto Follow-Up Finalis Lolos Penyisihan (#${item.nextStepToSend})`,
        body: finalMsg.slice(0, 180),
        status: 'terkirim',
        triggeredBy: 'auto_finalist_closing_followup',
      });
      const organicPause = sampleOrganicRandomMs(16_000, 42_000);
      await new Promise((r) => setTimeout(r, organicPause));
    }
  }

  return { sentCount, snapshot: getFinalistClosingFollowUpSnapshot() };
}

export async function runFinalistClosingFollowUpCycleNow(): Promise<{
  sentCount: number;
  waConnected: boolean;
  snapshot: FinalistClosingFollowUpSnapshot;
}> {
  const wf = getBotWorkflowConfig();
  const checked = await crossCheckExternalCbtDataNow({
    maxAgeMs: 25_000,
    force: false,
    timeoutMs: 3600,
  }).catch(() => ({ snapshot: getExternalBridgeSnapshot() }));
  const participants = checked.snapshot.participants;
  syncFinalistClosingFollowUps(participants);
  recomputeAllAutoLabels();

  const waConnected = Boolean(pickDispatchSessionContext());
  if (!waConnected) {
    return {
      sentCount: 0,
      waConnected: false,
      snapshot: getFinalistClosingFollowUpSnapshot(),
    };
  }
  const result = await dispatchDueFinalistClosingFollowUpsInternal(participants, wf, 5);
  return {
    sentCount: result.sentCount,
    waConnected: true,
    snapshot: result.snapshot,
  };
}

export async function previewFinalistClosingFollowUpMessage(params?: {
  step?: number;
  variantOffset?: number;
  useAi?: boolean;
}): Promise<{
  message: string;
  usedAi: boolean;
  sampleParticipant: { namaSiswa: string; mapel: string; sekolah: string; skor: number | null };
  formUrl: string;
}> {
  const wf = getBotWorkflowConfig();
  const dbSnap = getExternalBridgeSnapshot();
  const finalistSnap = syncFinalistClosingFollowUps(dbSnap.participants);
  const firstPending = finalistSnap.records.find((r) => !r.hasClosedFinal && !r.hasCompletedFinal);
  const matchedP = firstPending
    ? findSyncedParticipant(dbSnap.participants, {
        jidOrPhone: firstPending.displayPhone,
        idPeserta: firstPending.idPeserta,
      })
    : null;

  const sampleParticipant = matchedP ?? {
    idPeserta: 'OSN-FINAL-001',
    namaSiswa: 'Aisyah Putri Ramadhani',
    namaWali: 'Ayah/Bunda',
    nomorWa: '6281200000099',
    jenjangKelas: 'KATEGORI B (SD/MI)',
    sekolah: 'SDN 01 Harapan Bangsa',
    bidang: 'Matematika',
    statusPendaftaran: 'Terdaftar Valid',
    statusSimulasi: 'Sudah Mengerjakan Babak Penyisihan (LOLOS)',
    statusPembayaran: 'Belum Closing Final (TERKUNCI)',
    skorTerakhir: 88,
    penyisihanDone: true,
    finalDone: false,
    sourceAppId: 'preview-sample',
    updatedAt: new Date().toISOString(),
  };

  const step = Math.max(1, Math.min(3, Number(params?.step ?? 1)));
  const variantOffset = Number(params?.variantOffset ?? Math.floor(Math.random() * 100));
  const formUrl = wf.finalRegistrationUrl?.trim() || FINAL_TICKET_GATEKEEPING_FORM_URL;
  const personaName = wf.botPersonaName || 'Naura';

  const baseMsg = buildUniqueFinalistClosingMessage({
    participant: sampleParticipant,
    step,
    schedule: wf.olympiadSchedule,
    formUrl,
    portalUrl: wf.registrationPortalUrl,
    personaName,
    variantOffset,
  });

  if (params?.useAi === false) {
    return {
      message: baseMsg,
      usedAi: false,
      sampleParticipant: {
        namaSiswa: sampleParticipant.namaSiswa,
        mapel: sampleParticipant.bidang,
        sekolah: sampleParticipant.sekolah,
        skor: sampleParticipant.skorTerakhir ?? null,
      },
      formUrl,
    };
  }

  const rewritten = await rewriteFinalistClosingMessageWithGemini({
    baseMessage: baseMsg,
    participant: sampleParticipant,
    step,
    recentMessages: getRecentFinalistFollowUpMessages(),
    personaName,
    formUrl,
  });

  return {
    message: rewritten.text,
    usedAi: rewritten.usedAi,
    sampleParticipant: {
      namaSiswa: sampleParticipant.namaSiswa,
      mapel: sampleParticipant.bidang,
      sekolah: sampleParticipant.sekolah,
      skor: sampleParticipant.skorTerakhir ?? null,
    },
    formUrl,
  };
}

export function startRegisteredAutomationLoop(): void {
  if (rt.registeredAutomationTimer) return;
  rt.registeredAutomationTimer = setInterval(() => {
    void runRegisteredAutomationCycleNow();
  }, 60_000);
}

// --- Follow-Up Lead Lama (Database Peserta Sebelumnya) Anti-Banned Engine ---

export function getLiveLegacyFollowUpSnapshot(): LegacyFollowUpSnapshot {
  const waConnected = Boolean(pickDispatchSessionContext());
  return getLegacyFollowUpSnapshot(waConnected);
}

export async function syncLegacyContactsToWhatsAppBatch(
  maxBatch = 25,
): Promise<{ syncedNow: number; snapshot: LegacyFollowUpSnapshot }> {
  const ctx = pickDispatchSessionContext();
  const waConnected = Boolean(ctx && ctx.isSocketAlive && ctx.activeSocket && ctx.currentQrState.status === 'connected');
  const snap = getLegacyFollowUpSnapshot(waConnected);
  if (!waConnected || !ctx?.activeSocket) {
    return { syncedNow: 0, snapshot: snap };
  }

  const pending = snap.contacts.filter((c) => !c.contactSyncedToWa);
  let syncedNow = 0;
  for (const contact of pending.slice(0, Math.max(1, Math.min(50, maxBatch)))) {
    if (!ctx.isSocketAlive || !ctx.activeSocket || ctx.currentQrState.status !== 'connected') break;
    const targetName = contact.contactSavedName || contact.contactCode;
    try {
      await ctx.activeSocket.addOrEditContact(contact.jid, {
        fullName: targetName,
        firstName: targetName,
        saveOnPrimaryAddressbook: true,
      });
      ctx.contactNameMap.set(contact.jid, targetName);
      markWaContactSynced(contact.phoneDigits, targetName, true);
      markLegacyContactSyncedToWa(contact.phoneDigits, targetName);
      syncedNow += 1;
      await new Promise((r) => setTimeout(r, 450));
    } catch {
      // skip transient contact sync error
    }
  }

  scheduleChatsBroadcast(ctx);
  scheduleSaveStore(ctx);
  return {
    syncedNow,
    snapshot: getLegacyFollowUpSnapshot(true),
  };
}

export async function previewLegacyFollowUpMessage(
  contactId?: string,
  variationOffset = 0,
): Promise<{
  contact: LegacyFollowUpSnapshot['contacts'][number] | null;
  caption: string;
  usedAi: boolean;
  image: { id: string; name: string; mimeType: string; dataUrl: string } | null;
  totalActiveImages: number;
}> {
  const cfg = getLegacyFollowUpConfig();
  const wf = getBotWorkflowConfig();
  const target =
    (contactId ? getLegacyFollowUpContactById(contactId) : null) ||
    getNextPendingLegacyFollowUpContact() ||
    getLegacyFollowUpSnapshot(false).contacts[0] ||
    null;

  if (!target) {
    return {
      contact: null,
      caption: '',
      usedAi: false,
      image: null,
      totalActiveImages: 0,
    };
  }

  const images = getLegacyFollowUpImages();
  const activeImages = images.filter((i) => i.enabled && Boolean(i.dataUrl));
  const picked = pickRotatingFollowUpImage(
    images,
    cfg.rotationCursor + Math.max(0, Math.floor(variationOffset)),
  );
  const recentCaptions = getLegacyFollowUpRecentCaptions(6);

  const generated = await generateUniqueLegacyFollowUpCaptionWithAi({
    contact: target,
    variationIndex: cfg.rotationCursor + Math.max(0, Math.floor(variationOffset)) + target.followUpCount,
    seasonLabel: cfg.seasonLabel,
    portalUrl: wf.registrationPortalUrl,
    recentCaptions,
    useAi: cfg.useAiUniqueRewrite,
  });

  return {
    contact: target,
    caption: generated.caption,
    usedAi: generated.usedAi,
    image: picked.image
      ? {
          id: picked.image.id,
          name: picked.image.name,
          mimeType: picked.image.mimeType,
          dataUrl: picked.image.dataUrl,
        }
      : null,
    totalActiveImages: activeImages.length,
  };
}

function resolveLegacyFollowUpImageBuffer(
  dataUrl: string,
  fallbackMimeType?: string,
): { buffer: Buffer; mimeType: string } | null {
  const clean = (dataUrl || '').trim();
  if (!clean) return null;
  if (clean.startsWith('data:')) {
    return decodeBase64DataUrl(clean);
  }
  if (clean.startsWith('/assets/')) {
    const rel = clean.replace(/^\/+/, '');
    if (rel.includes('..')) return null;
    const candidates = [
      join(process.cwd(), 'public', rel),
      join(import.meta.dirname, '../browser', rel),
      join(process.cwd(), 'browser', rel),
    ];
    for (const filePath of candidates) {
      if (existsSync(filePath)) {
        try {
          const buffer = readFileSync(filePath);
          const lower = rel.toLowerCase();
          const mimeType =
            fallbackMimeType ||
            (lower.endsWith('.png')
              ? 'image/png'
              : lower.endsWith('.webp')
                ? 'image/webp'
                : 'image/jpeg');
          return { buffer, mimeType };
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export async function runLegacyFollowUpCycleNow(): Promise<void> {
  if (rt.legacyFollowUpBusy) return;
  const cfg = getLegacyFollowUpConfig();
  if (!cfg.enabled) return;

  const slot = evaluateAntiBanLegacyFollowUpSlot(cfg, Date.now());
  if (!slot.canSendNow) return;

  const ctx = pickDispatchSessionContext();
  if (!ctx || !ctx.isSocketAlive || !ctx.activeSocket || ctx.currentQrState.status !== 'connected') {
    return;
  }

  const images = getLegacyFollowUpImages();
  const activeImages = images.filter((i) => i.enabled && Boolean(i.dataUrl));
  if (cfg.requirePromoImage && activeImages.length === 0) {
    return;
  }

  rt.legacyFollowUpBusy = true;
  try {
    // Pastikan data CBT terbaru direkonsiliasi agar peserta yang sudah daftar otomatis dilewati & namanya diganti
    const bridge = getExternalBridgeSnapshot();
    syncLegacyFollowUpWithCbtDb(bridge.participants, true);

    const target = getNextPendingLegacyFollowUpContact();
    if (!target) {
      return;
    }

    // 1. Sebelum follow-up, wajib simpan kontak dengan format FU OSN DATA 001 ke WhatsApp
    if (!target.contactSyncedToWa) {
      try {
        await ctx.activeSocket.addOrEditContact(target.jid, {
          fullName: target.contactCode,
          firstName: target.contactCode,
          saveOnPrimaryAddressbook: true,
        });
        ctx.contactNameMap.set(target.jid, target.contactCode);
        markWaContactSynced(target.phoneDigits, target.contactCode, true);
        markLegacyContactSyncedToWa(target.phoneDigits, target.contactCode);
        await new Promise((r) => setTimeout(r, 800));
      } catch {
        // lanjutkan kirim pesan walau sync addressbook sempat transient error
      }
    }

    // 2. Bangun caption unik berbeda setiap pengiriman (AI + anti-duplikasi lintas kontak)
    const wf = getBotWorkflowConfig();
    const canonTargetJid = canonicalizeJid(ctx, target.jid);
    const existingFlag = ctx.chatFlagMap.get(canonTargetJid);
    if (existingFlag?.color === 'red') {
      // Jangan kirim follow-up massal ke chat yang sedang bertanda MERAH (komplain/emosi)
      return;
    }

    const recentCaptions = [
      ...getLegacyFollowUpRecentCaptions(10),
      ...rt.recentFollowUpOutputs.slice(-10),
    ];
    const variationSeed = cfg.rotationCursor + target.sequenceNumber;
    let { caption } = await generateUniqueLegacyFollowUpCaptionWithAi({
      contact: target,
      variationIndex: variationSeed,
      seasonLabel: cfg.seasonLabel,
      portalUrl: wf.registrationPortalUrl,
      recentCaptions,
      useAi: cfg.useAiUniqueRewrite,
    });

    const legacyGuard = evaluateFollowUpAntiSpamGuard({
      candidateText: caption,
      jidOrPhone: canonTargetJid,
      recentSentTexts: recentCaptions,
      lastFollowUpAtMs: rt.lastFollowUpAtByJid.get(canonTargetJid) ?? null,
      nowMs: Date.now(),
      minCooldownMs: 4 * 60 * 60_000,
      attentionFlagColor: existingFlag?.color ?? null,
      maxSimilarity: 0.68,
    });
    if (!legacyGuard.allowed && legacyGuard.maxSimilarity >= 0.68) {
      caption = humanizeAutomationReplyFallback({
        baseReply: buildUniqueLegacyFollowUpCaption(target, variationSeed + 23, {
          seasonLabel: cfg.seasonLabel,
          portalUrl: wf.registrationPortalUrl,
        }),
        phoneOrJid: canonTargetJid,
        ruleId: 'legacy-followup',
        recentSentTexts: recentCaptions,
        personaName: wf.botPersonaName || 'Naura',
        seed: variationSeed + 29,
      });
    } else if (!legacyGuard.allowed) {
      return;
    }
    caption = deBotifyWhatsAppReply(caption, wf.botPersonaName || 'Naura');

    // 3. Pilih gambar bergantian (round-robin) untuk mencegah deteksi spam
    const picked = pickRotatingFollowUpImage(images, cfg.rotationCursor);
    const decoded = picked.image
      ? resolveLegacyFollowUpImageBuffer(picked.image.dataUrl, picked.image.mimeType)
      : null;

    // 4. Simulasi mengetik manusia (1 - 5 detik acak) sebelum kirim
    try {
      await ctx.activeSocket.sendPresenceUpdate('composing', target.jid);
      const typingMs = computeHumanReplyDelayMs(1_500, 4_800);
      await new Promise((r) => setTimeout(r, typingMs));
    } catch {
      // ignore presence error
    }

    let sentOk = false;
    let sendError: string | null = null;
    try {
      if (decoded && decoded.buffer.length > 0) {
        await ctx.activeSocket.sendMessage(target.jid, {
          image: decoded.buffer,
          mimetype: decoded.mimeType,
          caption,
        });
      } else {
        await ctx.activeSocket.sendMessage(target.jid, { text: caption });
      }
      sentOk = true;
    } catch (err: unknown) {
      sendError = err instanceof Error ? err.message : 'Gagal mengirim pesan follow-up WA';
    } finally {
      try {
        await ctx.activeSocket.sendPresenceUpdate('paused', target.jid);
      } catch {
        // ignore
      }
    }

    recordLegacyFollowUpDispatchResult({
      contactId: target.id,
      success: sentOk,
      caption,
      imageId: picked.image?.id ?? null,
      imageName: picked.image?.name ?? null,
      nextRotationCursor: picked.nextCursor,
      error: sendError,
      waConnected: true,
    });

    if (sentOk) {
      recordRecentFollowUpOutput(canonTargetJid, caption);
      rt.messagesProcessedInBackground += 1;
      rt.lastActivityAt = new Date().toISOString();
      recordWorkflowExecution({
        ruleName: `Follow-Up Lead Lama (${target.contactCode})`,
        senderName: 'Bunda/Ayah',
        scope: 'pribadi',
        triggerText: `[FU Lead Lama] ${target.contactCode} · ${target.namaAnak}`,
        actionType: 'ai_reply',
        status: 'terkirim',
      });
      await logNotification({
        recipientName: 'Bunda/Ayah',
        recipientChannel: 'whatsapp',
        recipientTarget: target.displayPhone,
        title: `Follow-Up Lead Lama (${target.contactCode})`,
        body: caption.slice(0, 180),
        status: 'terkirim',
        triggeredBy: 'legacy_followup_engine',
      });
    }
  } finally {
    rt.legacyFollowUpBusy = false;
  }
}

export function startLegacyFollowUpLoop(): void {
  if (rt.legacyFollowUpTimer) return;
  rt.legacyFollowUpTimer = setInterval(() => {
    void runLegacyFollowUpCycleNow();
  }, 20_000);
}

/* ============================================================================
 * ANTI-SPAM CS AI ENGINE: BURST COALESCING, ADAPTIVE THINKING, YELLOW/RED
 * AUTO-FLAGGING, LIVE SCHEDULE INJECTION, UNIQUE KEYWORD AUTOMATION,
 * 1-5s HUMAN DELAY, ANTI-SPAM FOLLOW-UP, & UNANSWERED CHAT CATCH-UP
 * ============================================================================ */

function applyChatAttentionFlag(
  ctx: WaSessionContext,
  cleanJid: string,
  flag: ChatAttentionFlag,
): void {
  if (!cleanJid || flag.color === 'none') return;
  const current = ctx.chatFlagMap.get(cleanJid);
  // Priority: RED never gets downgraded to YELLOW automatically
  if (current?.color === 'red' && flag.color === 'yellow') return;
  ctx.chatFlagMap.set(cleanJid, flag);
  scheduleSaveStore(ctx);
  scheduleChatsBroadcast(ctx);
}

export function setRealWaChatFlag(
  jid: string,
  flag: { color: 'yellow' | 'red'; reason?: string } | null,
  sessionId?: string,
): RealWaSyncState {
  const ctx = resolveTargetSession(sessionId);
  const clean = canonicalizeJid(ctx, jid);
  if (clean) {
    if (!flag) {
      ctx.chatFlagMap.delete(clean);
    } else {
      ctx.chatFlagMap.set(clean, {
        color: flag.color,
        reason:
          flag.reason?.trim() ||
          (flag.color === 'red'
            ? 'Ditandai merah secara manual oleh admin'
            : 'Ditandai kuning secara manual oleh admin'),
        detectedAt: new Date().toISOString(),
        source: 'manual',
      });
    }
    scheduleSaveStore(ctx);
    scheduleChatsBroadcast(ctx);
  }
  return getRealWaState(ctx.id);
}

function recordRecentRuleOutput(ruleKey: string, text: string): void {
  const clean = text.trim();
  if (!ruleKey || !clean) return;
  const list = rt.recentAutomationOutputsByRule.get(ruleKey) ?? [];
  list.push(clean);
  if (list.length > 20) {
    list.splice(0, list.length - 20);
  }
  rt.recentAutomationOutputsByRule.set(ruleKey, list);
}

function recordRecentFollowUpOutput(jid: string, text: string): void {
  const clean = text.trim();
  if (clean) {
    rt.recentFollowUpOutputs.push(clean);
    if (rt.recentFollowUpOutputs.length > 30) {
      rt.recentFollowUpOutputs.splice(0, rt.recentFollowUpOutputs.length - 30);
    }
  }
  if (jid) {
    rt.lastFollowUpAtByJid.set(jid, Date.now());
  }
}

async function prepareAntiSpamFollowUpText(params: {
  ctx: WaSessionContext;
  jid: string;
  baseText: string;
  ruleId: string;
  personaName: string;
  isRegistered?: boolean;
  skipIfRegistered?: boolean;
  minCooldownMs?: number;
  seed?: number;
}): Promise<{ allowed: boolean; reason: string; text: string }> {
  const canon = canonicalizeJid(params.ctx, params.jid);
  const flag = params.ctx.chatFlagMap.get(canon);
  const msgs = params.ctx.messagesByJid.get(canon) ?? [];
  const lastMsg = msgs[msgs.length - 1];
  const hasRepliedSinceLastOutbound = Boolean(
    lastMsg &&
      !lastMsg.fromMe &&
      Date.now() - (lastMsg.timestamp < 1e12 ? lastMsg.timestamp * 1000 : lastMsg.timestamp) <
        6 * 60 * 60_000,
  );

  // Pre-check non-text guards first (red flag, registered, recent user reply, cooldown)
  const preCheck = evaluateFollowUpAntiSpamGuard({
    candidateText: '__precheck_unique_placeholder__',
    jidOrPhone: canon,
    recentSentTexts: [],
    lastFollowUpAtMs: rt.lastFollowUpAtByJid.get(canon) ?? null,
    nowMs: Date.now(),
    minCooldownMs: params.minCooldownMs ?? 4 * 60 * 60_000,
    isRegistered: params.isRegistered,
    skipIfRegistered: params.skipIfRegistered,
    hasRepliedSinceLastOutbound,
    attentionFlagColor: flag?.color ?? null,
  });
  if (!preCheck.allowed) {
    return { allowed: false, reason: preCheck.reason, text: params.baseText };
  }

  // Rewrite naturally so every recipient gets unique non-bulk human wording
  const rewritten = await rewriteAutomationReplyNaturally({
    baseReply: params.baseText,
    phoneOrJid: canon,
    ruleId: params.ruleId,
    recentRuleOutputs: rt.recentFollowUpOutputs,
    personaName: params.personaName,
    isNewLead: false,
    seed: params.seed,
    kind: 'followup',
  });

  let finalText = deBotifyWhatsAppReply(rewritten.text || params.baseText, params.personaName);
  const simCheck = evaluateFollowUpAntiSpamGuard({
    candidateText: finalText,
    jidOrPhone: canon,
    recentSentTexts: rt.recentFollowUpOutputs,
    lastFollowUpAtMs: null,
    nowMs: Date.now(),
    maxSimilarity: 0.68,
  });

  if (!simCheck.allowed) {
    finalText = humanizeAutomationReplyFallback({
      baseReply: params.baseText,
      phoneOrJid: canon,
      ruleId: `${params.ruleId}-alt`,
      recentSentTexts: rt.recentFollowUpOutputs,
      personaName: params.personaName,
      seed: (params.seed ?? 0) + rt.recentFollowUpOutputs.length + 11,
    });
  }

  return {
    allowed: true,
    reason: 'Lolos anti-spam & variasi unik manusiawi',
    text: deBotifyWhatsAppReply(finalText, params.personaName),
  };
}

function scheduleCoalescedAutoReply(
  ctx: WaSessionContext,
  params: {
    remoteJid: string;
    cleanJid: string;
    phone: string;
    senderName: string;
    isGroup: boolean;
    text: string;
    hasImage: boolean;
    mediaType?: string;
    msgId?: string;
    msgKey?: WAMessageKey;
  },
): void {
  const existing = ctx.pendingInboundBursts.get(params.cleanJid);
  if (existing) {
    clearTimeout(existing.timer);
    if (params.text.trim()) {
      existing.texts.push(params.text.trim());
    }
    if (params.hasImage) existing.hasImage = true;
    if (params.mediaType) existing.mediaType = params.mediaType;
    if (params.msgId) existing.lastMsgId = params.msgId;
    if (params.msgKey) existing.lastMsgKey = params.msgKey;
    existing.timer = setTimeout(() => {
      ctx.pendingInboundBursts.delete(params.cleanJid);
      const combinedText = existing.texts.join('\n').trim();
      enqueueAutoReplyForChat(ctx, {
        remoteJid: existing.remoteJid,
        cleanJid: existing.cleanJid,
        phone: existing.phone,
        senderName: existing.senderName,
        isGroup: existing.isGroup,
        rawText: combinedText,
        hasImage: existing.hasImage,
        mediaType: existing.mediaType,
        msgId: existing.lastMsgId,
        msgKey: existing.lastMsgKey,
      });
    }, 3_200);
    return;
  }

  const entry = {
    timer: setTimeout(() => {
      ctx.pendingInboundBursts.delete(params.cleanJid);
      const combinedText = entry.texts.join('\n').trim();
      enqueueAutoReplyForChat(ctx, {
        remoteJid: entry.remoteJid,
        cleanJid: entry.cleanJid,
        phone: entry.phone,
        senderName: entry.senderName,
        isGroup: entry.isGroup,
        rawText: combinedText,
        hasImage: entry.hasImage,
        mediaType: entry.mediaType,
        msgId: entry.lastMsgId,
        msgKey: entry.lastMsgKey,
      });
    }, 3_200),
    remoteJid: params.remoteJid,
    cleanJid: params.cleanJid,
    phone: params.phone,
    senderName: params.senderName,
    isGroup: params.isGroup,
    texts: params.text.trim() ? [params.text.trim()] : [],
    hasImage: params.hasImage,
    mediaType: params.mediaType,
    lastMsgId: params.msgId,
    lastMsgKey: params.msgKey,
  };
  ctx.pendingInboundBursts.set(params.cleanJid, entry);
}

function enqueueAutoReplyForChat(
  ctx: WaSessionContext,
  params: {
    remoteJid: string;
    cleanJid: string;
    phone: string;
    senderName: string;
    isGroup: boolean;
    rawText: string;
    hasImage: boolean;
    mediaType?: string;
    msgId?: string;
    msgKey?: WAMessageKey;
    isUnansweredCatchUp?: boolean;
  },
): void {
  const { remoteJid, cleanJid, phone, senderName, isGroup, rawText, hasImage, mediaType, msgId, msgKey } = params;
  const botCfg = getBotConfig();
  if (!botCfg.autoReplyEnabled) return;
  const wf = getBotWorkflowConfig();
  const personaName = wf.botPersonaName || 'Naura';

  const wfEval = matchWorkflowRule({
    text: rawText,
    isGroup,
    hasImage,
    jidOrPhone: cleanJid,
    config: wf,
  });

  const baseClassification = classifyIncomingWaMessage({
    text: rawText || '[Foto]',
    hasMedia: hasImage || Boolean(mediaType),
    handoffTriggered: wfEval.handoffTriggered,
    matchedRuleId: wfEval.matchedRule?.id,
  });

  if (!wfEval.allowed) {
    recordWorkflowExecution({
      ruleName: 'Filter / Pengaman Grup',
      senderName,
      scope: isGroup ? 'grup' : 'pribadi',
      triggerText: (rawText || '[Foto]').slice(0, 120),
      actionType: 'ai_reply',
      status: 'dilewati',
    });
    recordMessageAnalytics({
      jid: cleanJid,
      senderName,
      phoneNumber: phone,
      scope: isGroup ? 'grup' : 'pribadi',
      rawText: rawText || `[${mediaType || 'Media'}]`,
      category: baseClassification.category,
      sentiment: baseClassification.sentiment,
      topicTags: baseClassification.topicTags,
      hasMedia: hasImage || Boolean(mediaType),
      matchedParticipantId: null,
      repliedBy: 'skipped',
      ruleName: wfEval.blockReason || 'Filter / Pengaman',
      queueLatencyMs: 0,
      status: 'dilewati',
    });
    return;
  }

  // Suppress redundant ack replies ("ok", "makasih", "siap") right after Naura already replied
  const existingMsgs = ctx.messagesByJid.get(cleanJid) ?? [];
  const lastBotMsg = [...existingMsgs].reverse().find((m) => m.fromMe);
  const lastBotTsMs = lastBotMsg
    ? lastBotMsg.timestamp < 1e12
      ? lastBotMsg.timestamp * 1000
      : lastBotMsg.timestamp
    : 0;
  if (
    !hasImage &&
    rawText.trim() &&
    isLowSignalAckMessage(rawText) &&
    lastBotTsMs > 0 &&
    Date.now() - lastBotTsMs < 30 * 60_000
  ) {
    if (msgId) ctx.repliedInboundMsgIds.add(msgId);
    return;
  }

  if (wf.markMessagesAsRead && msgKey && ctx.activeSocket) {
    void ctx.activeSocket.readMessages([msgKey]).catch(() => undefined);
  }

  ctx.inFlightAutoReplyJids.add(cleanJid);
  if (msgId) ctx.repliedInboundMsgIds.add(msgId);

  void ctx.waReplyQueue.enqueue<{
    replyText: string;
    executedRuleName: string;
    executedActionType: 'ai_reply' | 'fixed_template' | 'command_route';
    repliedBy: 'ai' | 'template' | 'command' | 'handoff';
    matchedParticipantId: string | null;
    trackedState: ReturnType<typeof trackParticipantInteraction>['state'];
    matchedRuleId?: string;
    automationRuleKey?: string;
  }>({
    jid: cleanJid,
    id: msgId,
    process: async () => {
      const matched = wfEval.matchedRule;
      const parsed = parseWhatsAppCommand(rawText || '/tanya');
      const bidang: OsnBidang = parsed.detectedBidang ?? 'Matematika';

      const tracked = wf.enableStateTracking
        ? trackParticipantInteraction(cleanJid, 'Bunda/Ayah', rawText)
        : {
            state: {
              jidOrPhone: cleanJid,
              senderName: 'Bunda/Ayah',
              namaWali: 'Bunda/Ayah',
              namaSiswa: '',
              jenjangKelas: '',
              idPeserta: '',
              phase: 'prospek_iklan' as const,
              failedAttempts: 0,
              updatedAt: new Date().toISOString(),
            },
            newlyDetectedId: false,
            isFailureMessage: false,
          };

      let dbSnapshot = getExternalBridgeSnapshot();
      let matchedSyncedParticipant =
        syncParticipantStateWithDb(cleanJid, 'Bunda/Ayah', rawText, tracked.state) ??
        findSyncedParticipant(dbSnapshot.participants, {
          jidOrPhone: cleanJid,
          idPeserta: tracked.state.idPeserta,
          namaSiswa: tracked.state.namaSiswa,
          text: rawText,
        });

      let crossCheckMeta = {
        crossCheckedLive: false,
        sourceUrl: 'https://ujiancbt.ai.studio/',
        checkedAt: dbSnapshot.config.lastSyncAt || new Date().toISOString(),
      };

      const askingSchedule = isScheduleInquiryText(rawText);
      const currentSchedCheck = buildOfficialOlympiadScheduleSummary(
        wf.olympiadSchedule,
        dbSnapshot.infoItems,
        crossCheckMeta.sourceUrl,
      );

      if (
        needsLiveCbtCrossCheck(rawText, Boolean(matchedSyncedParticipant)) ||
        (askingSchedule &&
          !currentSchedCheck.isAdminConfigured &&
          (!currentSchedCheck.hasSyncedDates ||
            Date.now() - Date.parse(crossCheckMeta.checkedAt || '0') > 30_000))
      ) {
        const checked = await crossCheckExternalCbtDataNow({
          maxAgeMs: 12_000,
          force: !matchedSyncedParticipant || (askingSchedule && !currentSchedCheck.hasSyncedDates),
          timeoutMs: 3600,
        });
        dbSnapshot = checked.snapshot;
        crossCheckMeta = {
          crossCheckedLive: checked.crossCheckedLive,
          sourceUrl: checked.sourceUrl,
          checkedAt: checked.checkedAt,
        };
        matchedSyncedParticipant =
          syncParticipantStateWithDb(cleanJid, 'Bunda/Ayah', rawText, tracked.state) ??
          findSyncedParticipant(dbSnapshot.participants, {
            jidOrPhone: cleanJid,
            idPeserta: tracked.state.idPeserta,
            namaSiswa: tracked.state.namaSiswa,
            text: rawText,
          });
      }

      if (matchedSyncedParticipant) {
        tracked.state = {
          ...tracked.state,
          namaWali: matchedSyncedParticipant.namaWali || tracked.state.namaWali,
          namaSiswa: matchedSyncedParticipant.namaSiswa || tracked.state.namaSiswa,
          jenjangKelas: matchedSyncedParticipant.jenjangKelas || tracked.state.jenjangKelas,
          idPeserta: matchedSyncedParticipant.idPeserta || tracked.state.idPeserta,
        };
      }

      const syncedSched = buildOfficialOlympiadScheduleSummary(
        wf.olympiadSchedule,
        dbSnapshot.infoItems,
        crossCheckMeta.sourceUrl,
      );

      const isUnregisteredLead = !isGroup && !matchedSyncedParticipant;
      if (!isGroup && !params.isUnansweredCatchUp) {
        recordLeadInboundForFollowUp({
          jid: cleanJid,
          displayPhone: phone,
          rawText,
          isRegisteredInCbt: Boolean(matchedSyncedParticipant),
        });
      }

      const priorMessages = (ctx.messagesByJid.get(cleanJid) ?? []).filter(
        (m) => m.id !== msgId && m.text.trim().length > 0,
      );
      const hasPriorBotReply = priorMessages.some((m) => m.fromMe);
      const isNewLead = !isGroup && !hasPriorBotReply;

      const recentBotEntries = priorMessages
        .filter((m) => m.fromMe)
        .slice(-6)
        .map((m) => ({
          text: m.caption || m.text,
          timestampMs: m.timestamp < 1e12 ? m.timestamp * 1000 : m.timestamp,
        }));

      let contactLabelsForSender: string[] = [];
      if (!isGroup && rawText.trim()) {
        const labelSnap = recomputeAllAutoLabels([
          {
            jidOrPhone: cleanJid,
            phoneNumber: phone,
            hasInboundChat: true,
          },
        ]);
        const normalizedSender = phone.replace(/\D/g, '');
        const matchedLabelRec = labelSnap.contacts.find(
          (c) =>
            c.jid === cleanJid ||
            c.key === cleanJid ||
            (normalizedSender && c.phoneDigits === normalizedSender),
        );
        contactLabelsForSender = matchedLabelRec?.labels ?? [];
      }

      const automationSnap = getAutomationSnapshot();
      const automationMatch = !isGroup
        ? matchAutomationAutoReply({
            text: rawText,
            enabled: automationSnap.autoReplyEnabled,
            mode: automationSnap.autoReplyMode,
            autoReplyAllTemplate: automationSnap.autoReplyAllTemplate,
            rules: automationSnap.rules,
            contactLabels: contactLabelsForSender,
          })
        : { matched: false, replyText: '', rule: null };

      const specialSop = evaluateSopSpecialTransition({
        text: rawText,
        config: wf,
        state: tracked.state,
        newlyDetectedId: tracked.newlyDetectedId,
        isFailureMessage: tracked.isFailureMessage,
      });

      const lowerRaw = rawText.trim().toLowerCase();
      const isSyncedIdLookupIntent =
        Boolean(matchedSyncedParticipant) &&
        (matched?.id === 'sop-faq-lupa-id' ||
          lowerRaw.includes('lupa id') ||
          lowerRaw.includes('cek id') ||
          lowerRaw.includes('cek status') ||
          lowerRaw.includes('status peserta') ||
          lowerRaw.includes('status simulasi'));

      const complaintCheck =
        !isGroup && rawText.trim() ? detectPreviousSeasonComplaint(rawText) : null;
      if (complaintCheck?.isComplaint && !isGroup) {
        const updatedLabelSnap = markContactNeedsAdminHandling({
          jidOrPhone: cleanJid,
          phoneNumber: phone,
          reason: complaintCheck.summaryReason,
        });
        const normalizedSender = phone.replace(/\D/g, '');
        const updatedRec = updatedLabelSnap.contacts.find(
          (c) =>
            c.jid === cleanJid ||
            c.key === cleanJid ||
            (normalizedSender && c.phoneDigits === normalizedSender),
        );
        contactLabelsForSender = updatedRec?.labels ?? [
          ...new Set([...contactLabelsForSender, 'BUTUH PENANGANAN ADMIN']),
        ];
      }

      const manualReg = !isGroup && rawText.trim() ? parseManualWaRegistration(rawText) : null;
      if (manualReg?.isManualRegistration && !isGroup) {
        const updatedLabelSnap = markContactManualWaRegistered({
          jidOrPhone: cleanJid,
          phoneNumber: phone,
          manualReg,
        });
        const normalizedSender = phone.replace(/\D/g, '');
        const updatedRec = updatedLabelSnap.contacts.find(
          (c) =>
            c.jid === cleanJid ||
            c.key === cleanJid ||
            (normalizedSender && c.phoneDigits === normalizedSender),
        );
        contactLabelsForSender = updatedRec?.labels ?? [
          ...new Set([...contactLabelsForSender, 'DAFTAR MANUAL WA']),
        ];
      }

      let replyText: string | null = null;
      let executedRuleName = params.isUnansweredCatchUp
        ? 'Auto-Balas Chat Belum Dibalas'
        : matched?.name || 'Asisten AI OSN';
      let executedActionType: 'ai_reply' | 'fixed_template' | 'command_route' =
        matched?.actionType || 'ai_reply';
      let repliedBy: 'ai' | 'template' | 'command' | 'handoff' = 'ai';
      let aiStatusTag: { color: 'none' | 'yellow' | 'red'; reason: string } | null = null;
      let aiFailed = false;
      let automationRuleKey: string | undefined;

      const bypassAutoCheck = automationMatch.matched
        ? shouldBypassTemplateForGeminiAi({
            text: rawText,
            hasImage,
            matchedRuleMatchMode: automationMatch.rule?.matchMode ?? null,
            matchedRuleKeywords: automationMatch.rule?.keywords ?? null,
            isReplyAllMode: !automationMatch.rule,
          })
        : { bypassTemplate: false, reason: '' };
      const bypassWfTemplateCheck =
        matched?.actionType === 'fixed_template'
          ? shouldBypassTemplateForGeminiAi({
              text: rawText,
              hasImage,
              matchedRuleMatchMode: (matched.triggerType as string) === 'exact' ? 'exact' : 'contains',
              matchedRuleKeywords: matched.triggerPattern,
            })
          : { bypassTemplate: false, reason: '' };
      const bypassedTemplateForAi =
        (automationMatch.matched && bypassAutoCheck.bypassTemplate) ||
        (matched?.actionType === 'fixed_template' && bypassWfTemplateCheck.bypassTemplate);

      if (complaintCheck?.isComplaint && !isGroup) {
        replyText = buildComplaintApologyRestructuringReply({
          category: complaintCheck.category,
          personaName,
        });
        executedRuleName = 'Komplain Lead Lama -> BUTUH PENANGANAN ADMIN';
        executedActionType = 'fixed_template';
        repliedBy = 'handoff';
      } else if (wfEval.handoffTriggered) {
        const org = wf.organizationName || 'Tim Pusat LKP Prestasi Nusantara';
        replyText = `Terima kasih banyak sudah menghubungi ${personaName} ya Ayah/Bunda 🙏😊.\n\nPesan Ayah/Bunda langsung ${personaName} teruskan ke admin pusat ${org}, mohon tunggu sebentar ya — insyaAllah segera dibantu dengan sepenuh hati! 🤗✨`;
        executedRuleName = 'Eskalasi Human Handoff';
        executedActionType = 'fixed_template';
        repliedBy = 'handoff';
      } else if (wfEval.outsideHoursTriggered) {
        replyText = renderWorkflowVariables(
          wf.outsideHoursMessage ||
            `Halo Ayah/Bunda 🙏😊, saya ${personaName} dari ATMA OSN 2026. Layanan admin aktif pukul ${wf.workingHoursStart}–${wf.workingHoursEnd} WIB, namun pesan Ayah/Bunda sudah ${personaName} catat dan insyaAllah segera kami balas ya!`,
          { senderName: 'Bunda/Ayah', phone, config: wf, state: tracked.state },
        );
        executedRuleName = 'Pesan Luar Jam Operasional';
        executedActionType = 'fixed_template';
        repliedBy = 'template';
      } else if (manualReg?.isManualRegistration) {
        replyText = buildManualWaRegistrationConfirmationReply(manualReg, {
          isNewLead,
          portalUrl: wf.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
          personaName,
        });
        executedRuleName = 'Konfirmasi & Auto-Label DAFTAR MANUAL WA';
        executedActionType = 'fixed_template';
        repliedBy = 'template';
      } else if (isSyncedIdLookupIntent && matchedSyncedParticipant) {
        replyText = buildLupaIdSyncedReply(matchedSyncedParticipant, personaName);
        executedRuleName = 'Cross-Check Live CBT OSN (Data Peserta Valid)';
        executedActionType = 'fixed_template';
        repliedBy = 'template';
      } else if (
        automationMatch.matched &&
        automationMatch.replyText &&
        !bypassAutoCheck.bypassTemplate
      ) {
        let baseRendered = renderWorkflowVariables(automationMatch.replyText, {
          senderName: 'Bunda/Ayah',
          phone,
          config: wf,
          state: tracked.state,
        });
        if (askingSchedule && syncedSched.hasSyncedDates) {
          baseRendered = `${syncedSched.formattedBlock}\n\n${baseRendered}`;
        }
        const ruleIdKey = automationMatch.rule?.id || 'automation-reply-all';
        automationRuleKey = ruleIdKey;
        const recentRuleOuts = rt.recentAutomationOutputsByRule.get(ruleIdKey) ?? [];
        const humanized = await rewriteAutomationReplyNaturally({
          baseReply: baseRendered,
          phoneOrJid: cleanJid,
          ruleId: ruleIdKey,
          inboundText: rawText,
          recentRuleOutputs: recentRuleOuts,
          personaName,
          isNewLead,
          kind: 'automation',
        });
        replyText = humanized.text;
        if (automationMatch.rule) {
          incrementAutomationRuleHit(automationMatch.rule.id);
        }
        executedRuleName = automationMatch.rule
          ? `Automation Auto Reply (Unik): ${automationMatch.rule.keywords.slice(0, 32)}`
          : 'Automation Auto Reply (Reply All · Unik)';
        executedActionType = 'fixed_template';
        repliedBy = 'template';
      } else if (specialSop?.triggered) {
        let baseRendered = renderWorkflowVariables(specialSop.replyTemplate, {
          senderName: 'Bunda/Ayah',
          phone,
          config: wf,
          state: tracked.state,
        });
        if (askingSchedule && syncedSched.hasSyncedDates) {
          baseRendered = `${syncedSched.formattedBlock}\n\n${baseRendered}`;
        }
        automationRuleKey = `special-sop:${specialSop.ruleName}`;
        const humanized = await rewriteAutomationReplyNaturally({
          baseReply: baseRendered,
          phoneOrJid: cleanJid,
          ruleId: automationRuleKey,
          inboundText: rawText,
          recentRuleOutputs: rt.recentAutomationOutputsByRule.get(automationRuleKey) ?? [],
          personaName,
          isNewLead,
          kind: 'automation',
        });
        replyText = humanized.text;
        executedRuleName = specialSop.ruleName;
        executedActionType = 'fixed_template';
        repliedBy = 'template';
      } else if (
        matched?.actionType === 'fixed_template' &&
        !bypassWfTemplateCheck.bypassTemplate &&
        (matched.id !== 'sop-faq-lupa-id' || matchedSyncedParticipant)
      ) {
        let baseRendered = renderWorkflowVariables(matched.actionPayload, {
          senderName: 'Bunda/Ayah',
          phone,
          config: wf,
          state: tracked.state,
        });
        if (askingSchedule && syncedSched.hasSyncedDates) {
          baseRendered = `${syncedSched.formattedBlock}\n\n${baseRendered}`;
        }
        automationRuleKey = `wf-template:${matched.id}`;
        const humanized = await rewriteAutomationReplyNaturally({
          baseReply: baseRendered,
          phoneOrJid: cleanJid,
          ruleId: automationRuleKey,
          inboundText: rawText,
          recentRuleOutputs: rt.recentAutomationOutputsByRule.get(automationRuleKey) ?? [],
          personaName,
          isNewLead,
          kind: 'automation',
        });
        replyText = humanized.text;
        repliedBy = 'template';
      } else if (
        matched?.actionType === 'command_route' ||
        (parsed.commandType !== 'ai_query' && !hasImage)
      ) {
        const result = await handleBotInteraction({
          participantUid: `wa-${phone.replace(/\D/g, '')}`,
          participantName: senderName,
          school: 'Peserta WhatsApp OSN',
          phoneNumber: phone,
          bidang,
          messageText: rawText.trim() || '/bantuan',
          mode: 'participant',
        });
        replyText = result.botMessage?.messageText ?? null;
        repliedBy = 'command';
      } else if (wfEval.shouldTriggerAi || bypassedTemplateForAi || matched?.id === 'sop-faq-lupa-id') {
        let mediaImage: { mimeType: string; base64: string } | undefined;
        if (hasImage && wf.analyzeIncomingImages && msgId) {
          const downloaded = await getWaMediaContent(cleanJid, msgId, ctx.id);
          if (downloaded) {
            mediaImage = {
              mimeType: downloaded.mimeType,
              base64: downloaded.buffer.toString('base64'),
            };
          }
        }

        const historyLimit = Math.max(0, Math.min(20, wf.maxContextMessages ?? 6));
        const chatHistory = priorMessages.slice(-historyLimit).map((m) => ({
          role: (m.fromMe ? 'bot' : 'user') as 'bot' | 'user',
          text: m.caption || m.text,
        }));

        const chatMemoryCtx = getChatHistoryPromptContextForPhone(phone || cleanJid);

        try {
          const aiResult = await solveOsnQueryWithHighThinking({
            bidang,
            query:
              rawText.trim() ||
              'Lihat screenshot/gambar dari Ayah/Bunda dan beri panduan singkat yang sabar.',
            systemInstructionOverride: wf.systemInstruction,
            thinkingLevel: wf.thinkingLevel,
            responseStyle: wf.responseStyle,
            rulePromptSuffix: bypassedTemplateForAi ? undefined : matched?.actionPayload,
            botPersonaName: personaName,
            botRoleTitle: wf.botRoleTitle,
            organizationName: wf.organizationName,
            targetAudience: wf.targetAudience,
            registrationPortalUrl: wf.registrationPortalUrl,
            oneStepAtATime: wf.oneStepAtATime,
            visualAssistanceEnabled: wf.visualAssistanceEnabled,
            nonHallucinationGuard: wf.nonHallucinationGuard,
            frustrationDetectionEnabled: wf.frustrationDetectionEnabled,
            participantState: tracked.state,
            personaTone: wf.personaTone,
            primaryLanguage: wf.primaryLanguage,
            emojiUsage: wf.emojiUsage,
            knowledgeBaseContext: wf.knowledgeBaseContext,
            forbiddenTopics: wf.forbiddenTopics,
            maxReplyChars: wf.maxReplyChars,
            isUnregisteredLead,
            isNewLead,
            syncedDatabaseContext: formatSyncedDatabaseContextForAi(
              matchedSyncedParticipant,
              dbSnapshot.infoItems,
              dbSnapshot.participants.length,
              crossCheckMeta,
            ),
            syncedScheduleBlock: syncedSched.hasSyncedDates ? syncedSched.formattedBlock : undefined,
            learnedChatKnowledgeBlock: chatMemoryCtx.learnedKnowledgeBlock,
            contactConversationMemoryBlock: chatMemoryCtx.contactMemoryBlock,
            conversationHistory: chatHistory,
            recentBotReplies: chatHistory.filter((h) => h.role === 'bot').map((h) => h.text),
            mediaImage,
            bypassedTemplate: bypassedTemplateForAi,
          });
          replyText = aiResult.answer;
          aiStatusTag = aiResult.aiStatusTag;
          executedRuleName = `${params.isUnansweredCatchUp ? '[Catch-Up] ' : ''}Gemini 4 Hydrogen (${aiResult.thinkingMode === 'deep' ? 'Penalaran Tinggi' : 'Penalaran Menengah'})`;
          repliedBy = 'ai';
        } catch {
          aiFailed = true;
          const matchedSummary = matchedSyncedParticipant
            ? `• *Nama*: ${matchedSyncedParticipant.namaSiswa} (${matchedSyncedParticipant.jenjangKelas})\n• *Token / ID*: *${matchedSyncedParticipant.idPeserta}*\n• *Status*: ${matchedSyncedParticipant.statusPendaftaran} · ${matchedSyncedParticipant.statusSimulasi}`
            : null;
          replyText = buildNonSurrenderFallbackReply({
            query: rawText,
            senderName: 'Bunda/Ayah',
            portalUrl: wf.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
            matchedParticipantSummary: matchedSummary,
            isUnregisteredLead,
            syncedScheduleBlock: syncedSched.hasSyncedDates ? syncedSched.formattedBlock : undefined,
            isNewLead,
            personaName,
            recentBotReplies: chatHistory.filter((h) => h.role === 'bot').map((h) => h.text),
          });
          executedRuleName = 'Respon Cepat Solutif Tervalidasi';
          repliedBy = 'ai';
        }
      }

      // Evaluate automatic YELLOW / RED chat attention flagging
      if (!isGroup) {
        const assessedFlag = assessChatAttentionFlag({
          inboundText: rawText,
          mediaType,
          hasImage,
          aiStatusTag,
          aiFailed,
        });
        if (assessedFlag) {
          applyChatAttentionFlag(ctx, cleanJid, assessedFlag);
          if (assessedFlag.color === 'red') {
            markContactNeedsAdminHandling({
              jidOrPhone: cleanJid,
              phoneNumber: phone,
              reason: assessedFlag.reason,
            });
          }
        }
      }

      if (!replyText) return null;

      replyText = deBotifyWhatsAppReply(
        ensureViaPersonaFormatting(replyText, {
          isNewLead,
          personaName,
          seed: `${cleanJid}:${msgId || rawText.slice(0, 20)}`,
        }),
        personaName,
      );

      // Strict anti-duplicate & anti-spam outbound guard
      const dupGuard = evaluateOutboundDuplicateGuard({
        candidateText: replyText,
        recentBotReplies: recentBotEntries,
        nowMs: Date.now(),
        minBurstGapMs: 5_000,
        similarityThreshold: 0.74,
      });
      if (!dupGuard.allowed) {
        recordWorkflowExecution({
          ruleName: `${executedRuleName} (Dicegah Anti-Duplikat)`,
          senderName,
          scope: isGroup ? 'grup' : 'pribadi',
          triggerText: (rawText || '[Foto]').slice(0, 120),
          actionType: executedActionType,
          status: 'dilewati',
        });
        return null;
      }

      return {
        replyText,
        executedRuleName,
        executedActionType,
        repliedBy,
        matchedParticipantId: matchedSyncedParticipant?.idPeserta ?? null,
        trackedState: tracked.state,
        matchedRuleId: matched?.id,
        automationRuleKey,
      };
    },
    dispatch: async (jobRes) => {
      const currentSock = ctx.activeSocket;
      if (!currentSock || ctx.currentQrState.status !== 'connected') {
        throw new Error('Socket WhatsApp terputus saat hendak mengirim balasan.');
      }
      const formattedText = deBotifyWhatsAppReply(jobRes.replyText, personaName);
      // Mandatory ultra-random two-phase human pacing (cross-chat gap + silent read + length-scaled typing)
      const sent = await runWithSessionAntiSpamPacing(
        ctx,
        {
          jid: remoteJid,
          messageLength: formattedText.length,
          sendTypingPresence: wf.sendTypingPresence !== false,
        },
        async () => {
          const liveSock = ctx.activeSocket;
          if (!liveSock || ctx.currentQrState.status !== 'connected') {
            throw new Error('Socket WhatsApp terputus saat hendak mengirim balasan.');
          }
          return liveSock.sendMessage(remoteJid, { text: formattedText });
        },
      );
      if (sent) upsertRealMessage(ctx, sent);

      if (jobRes.automationRuleKey) {
        recordRecentRuleOutput(jobRes.automationRuleKey, formattedText);
      }
      rt.messagesProcessedInBackground += 1;
      rt.lastActivityAt = new Date().toISOString();
      ctx.senderCooldownMap.set(cleanJid, Date.now());
      if (!isGroup) {
        markLeadOutboundInteraction(cleanJid);
      }
      scheduleSaveStore(ctx);
      scheduleChatsBroadcast(ctx);

      recordWorkflowExecution(
        {
          ruleName: jobRes.executedRuleName,
          senderName,
          scope: isGroup ? 'grup' : 'pribadi',
          triggerText: (rawText || '[Foto]').slice(0, 120),
          actionType: jobRes.executedActionType,
          status: 'terkirim',
        },
        jobRes.matchedRuleId,
      );
      void pushUpdateToExternalApp('wa_bot_reply', {
        sessionId: ctx.id,
        jid: cleanJid,
        phone,
        senderName,
        participantState: jobRes.trackedState,
        inboundText: rawText,
        replyText: formattedText,
        ruleName: jobRes.executedRuleName,
      });
    },
    onComplete: async (metrics) => {
      ctx.inFlightAutoReplyJids.delete(cleanJid);
      recordMessageAnalytics({
        jid: cleanJid,
        senderName,
        phoneNumber: phone,
        scope: isGroup ? 'grup' : 'pribadi',
        rawText: rawText || `[${mediaType || 'Media'}]`,
        category: baseClassification.category,
        sentiment: baseClassification.sentiment,
        topicTags: baseClassification.topicTags,
        hasMedia: hasImage || Boolean(mediaType),
        matchedParticipantId:
          syncParticipantStateWithDb(cleanJid, senderName, rawText)?.idPeserta ?? null,
        repliedBy: metrics.ok ? 'ai' : 'failed',
        ruleName: wfEval.matchedRule?.name || 'Antrean AI Paralel',
        queueLatencyMs: metrics.latencyMs,
        status: metrics.ok ? 'terkirim' : 'gagal',
      });
    },
  });
}

export async function sweepUnansweredChatsNow(opts?: {
  sessionId?: string;
  maxChats?: number;
  dryRun?: boolean;
}): Promise<{
  pendingCount: number;
  enqueuedCount: number;
  candidates: { jid: string; name: string; lastMessageText: string; ageSeconds: number }[];
}> {
  const ctx = opts?.sessionId ? resolveTargetSession(opts.sessionId) : pickDispatchSessionContext();
  if (!ctx || ctx.currentQrState.status !== 'connected') {
    return { pendingCount: 0, enqueuedCount: 0, candidates: [] };
  }

  const chatsForScan: { id: string; isGroup?: boolean; archived?: boolean }[] = [];
  const messagesRecord: Record<
    string,
    { id: string; fromMe: boolean; text: string; timestamp: number; mediaType?: string }[]
  > = {};

  for (const [jid, msgs] of ctx.messagesByJid.entries()) {
    if (!isDisplayableWaJid(jid)) continue;
    chatsForScan.push({
      id: jid,
      isGroup: jid.endsWith('@g.us'),
      archived: ctx.archivedChatSet.has(jid),
    });
    messagesRecord[jid] = msgs.map((m) => ({
      id: m.id,
      fromMe: m.fromMe,
      text: m.caption || m.text,
      timestamp: m.timestamp,
      mediaType: m.mediaType ?? undefined,
    }));
  }

  const nowMs = Date.now();
  const maxBatch = Math.max(1, Math.min(12, opts?.maxChats ?? 3));
  const selected = selectUnansweredChatsToReply({
    chats: chatsForScan,
    messagesByJid: messagesRecord,
    nowMs,
    maxAgeMs: 48 * 60 * 60_000,
    minWaitAfterUserMsgMs: 8_000,
    maxBatch: opts?.dryRun ? 30 : maxBatch,
    inFlightJids: ctx.inFlightAutoReplyJids,
    repliedMsgIds: ctx.repliedInboundMsgIds,
  });

  const candidateSummaries = selected.map((c) => ({
    jid: c.jid,
    name:
      ctx.chatMetaMap.get(c.jid)?.name ||
      ctx.contactNameMap.get(c.jid) ||
      formatJidPhone(ctx, c.jid),
    lastMessageText: c.lastMessageText.slice(0, 120),
    ageSeconds: Math.max(0, Math.round((nowMs - c.lastMessageTimestampMs) / 1000)),
  }));

  if (opts?.dryRun || !getBotConfig().autoReplyEnabled) {
    return {
      pendingCount: selected.length,
      enqueuedCount: 0,
      candidates: candidateSummaries,
    };
  }

  if (rt.unansweredSweepBusy) {
    return {
      pendingCount: selected.length,
      enqueuedCount: 0,
      candidates: candidateSummaries,
    };
  }

  rt.unansweredSweepBusy = true;
  let enqueuedCount = 0;
  try {
    for (const cand of selected.slice(0, maxBatch)) {
      if (ctx.currentQrState.status !== 'connected') break;
      const phone = formatJidPhone(ctx, cand.jid);
      const senderName =
        ctx.chatMetaMap.get(cand.jid)?.name || ctx.contactNameMap.get(cand.jid) || phone;
      enqueueAutoReplyForChat(ctx, {
        remoteJid: cand.jid,
        cleanJid: cand.jid,
        phone,
        senderName,
        isGroup: false,
        rawText: cand.lastMessageText,
        hasImage: cand.mediaType === 'image',
        mediaType: cand.mediaType,
        msgId: cand.lastMessageId,
        isUnansweredCatchUp: true,
      });
      enqueuedCount += 1;
      if (enqueuedCount < maxBatch) {
        await new Promise((r) => setTimeout(r, sampleOrganicRandomMs(4_500, 14_500)));
      }
    }
  } finally {
    rt.unansweredSweepBusy = false;
  }

  return {
    pendingCount: selected.length,
    enqueuedCount,
    candidates: candidateSummaries,
  };
}

export function startUnansweredSweepLoop(): void {
  if (rt.unansweredSweepTimer) return;
  let lastSweepIntervalMs: number | null = null;
  const scheduleNext = () => {
    const nextMs = computeRandomizedPollIntervalMs(38_000, 86_000, lastSweepIntervalMs);
    lastSweepIntervalMs = nextMs;
    rt.unansweredSweepTimer = setTimeout(() => {
      const botCfg = getBotConfig();
      if (botCfg.autoReplyEnabled) {
        void sweepUnansweredChatsNow({ maxChats: 3 });
      }
      scheduleNext();
    }, nextMs);
  };
  scheduleNext();
}








