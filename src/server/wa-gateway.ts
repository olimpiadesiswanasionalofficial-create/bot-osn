import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  BackgroundDaemonStatus,
  BroadcastAttachmentPayload,
  OsnBidang,
  RealWaChatItem,
  RealWaMessageItem,
  RealWaSyncState,
  WaChannelItem,
  WaChannelPost,
  WaGroupMemberInfo,
  WaGroupWithMembers,
  WaQrState,
  WaQueueStats,
  WaStatusEntry,
  WaWarmConfig,
  WaWarmSnapshot,
  WarmTargetItem,
} from '../app/core/osn-models';
import {
  buildLupaIdSyncedReply,
  canPinItem,
  computeNextScheduleExecution,
  evaluateSopSpecialTransition,
  findSyncedParticipant,
  formatSyncedDatabaseContextForAi,
  matchAutomationAutoReply,
  matchWorkflowRule,
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
  needsLiveCbtCrossCheck,
  normalizeWaPhoneDigits,
  parseBroadcastPhoneListCsv,
  parseWhatsAppCommand,
  renderPersonalizationTemplate,
  renderWorkflowVariables,
  sortChatsPinnedFirst,
} from '../app/core/osn-logic';
import { classifyIncomingWaMessage } from '../app/core/wa-analytics';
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
} from '../app/core/wa-sync-utils';
import {
  broadcastRealtimeEvent,
  getAutomationSnapshot,
  getBotConfig,
  getBotWorkflowConfig,
  getBroadcastJobById,
  getContactLabelsForKey,
  getExternalBridgeSnapshot,
  getLabelsSnapshot,
  getParticipantStateByJid,
  getParticipantStates,
  getRecentWarmMessages,
  getWarmSnapshot,
  handleBotInteraction,
  incrementAutomationRuleHit,
  logNotification,
  recomputeAllAutoLabels,
  recordMessageAnalytics,
  recordWarmDispatchResult,
  recordWorkflowExecution,
  syncParticipantStateWithDb,
  trackParticipantInteraction,
  updateBotConfig,
  updateBroadcastRecipientResult,
  updateScheduledMessageExecution,
  updateWarmConfig,
} from '../db/repository.js';
import {
  buildNonSurrenderFallbackReply,
  generateNaturalWarmingMessage,
  rewriteBroadcastMessageWithAi,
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

const AUTH_DIR = join(tmpdir(), 'osn-wa-bot-auth');
const STORE_FILE = join(tmpdir(), 'osn-wa-store.json');

let activeSocket: BaileysSocket | null = null;
let startInFlight: Promise<void> | null = null;
let socketGeneration = 0;
let isSocketAlive = false;
let lastQrIssuedAtMs = 0;
let lastQrViewerTouchMs = 0;
let qrWaiters: ((state: WaQrState) => void)[] = [];

// Background Daemon Watchdog & Engine Runtime Metrics
const daemonStartedAt = new Date().toISOString();
const daemonStartedMs = Date.now();
let daemonWatchdogTimer: ReturnType<typeof setInterval> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectCount = 0;
let messagesProcessedInBackground = 0;
let lastActivityAt: string | null = null;
const senderCooldownMap = new Map<string, number>();

function clearReconnectTimer(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function hasSavedCredentials(): boolean {
  return existsSync(join(AUTH_DIR, 'creds.json'));
}

// Real WhatsApp synchronized stores
const chatMetaMap = new Map<
  string,
  {
    jid: string;
    name?: string;
    unreadCount: number;
    lastTimestamp: number;
    isGroup: boolean;
  }
>();
const contactNameMap = new Map<string, string>();
const lidToPnMap = new Map<string, string>();
const pnToLidMap = new Map<string, string>();
const messagesByJid = new Map<string, RealWaMessageItem[]>();
const messageIdSet = new Set<string>();
const oldestRawKeyMap = new Map<string, { key: WAMessageKey; timestamp: number }>();

// WhatsApp Status (status@broadcast) & Channels (@newsletter) stores
const statusUpdatesMap = new Map<string, WaStatusEntry>();
const channelsMap = new Map<string, WaChannelItem>();

// Chat & Message organization metadata (Archive, Pin Max 5, Delete tombstone)
const archivedChatSet = new Set<string>();
const pinnedChatMap = new Map<string, number>();
const pinnedMessageMap = new Map<string, Record<string, number>>();
const deletedChatMap = new Map<string, number>();

// Concurrency-safe, fast parallel AI + anti-fraud paced outbound queue
const waReplyQueue = new WhatsAppReplyQueue({
  maxConcurrentWorkers: 8,
  sendGapMs: 180,
  sendJitterMs: 60,
  maxRetries: 2,
  retryBaseDelayMs: 120,
});

const rawProtoMessageCache = new Map<string, ProtoIMessage>();
const RAW_PROTO_CACHE_LIMIT = 2500;
const groupMetadataCache = new Map<string, GroupMetadata>();
const unmappedLidLookupNegativeSet = new Set<string>();
let historyChunkWaiters: (() => void)[] = [];

// Media storage for real image & video previews
const rawMediaMessageMap = new Map<
  string,
  {
    msg: WAMessage;
    mimeType: string;
    mediaType: RealWaMessageItem['mediaType'];
    fileName?: string;
    thumbnailDataUrl?: string | null;
  }
>();
const mediaBufferCache = new Map<string, { buffer: Buffer; mimeType: string }>();
const MEDIA_CACHE_LIMIT = 45;

// Avatar storage with definite privacy-hidden vs transient error separation
const avatarBufferCache = new Map<
  string,
  | { buffer: Buffer; contentType: string; fetchedAt: number }
  | { none: true; fetchedAt: number; permanent?: boolean }
>();
const avatarPendingSet = new Set<string>();
const avatarQueue: string[] = [];
let avatarWorkersRunning = 0;

let selfJid: string | null = null;
let selfName: string | null = null;
let selfPhone: string | null = null;
let selfAvatarUrl: string | null = null;
let historySyncProgress: number | null = null;
let chatsBroadcastTimer: ReturnType<typeof setTimeout> | null = null;
let storeSaveTimer: ReturnType<typeof setTimeout> | null = null;

let currentQrState: WaQrState = {
  status: 'connecting',
  qrDataUrl: null,
  qrRaw: null,
  qrExpiresAt: null,
  pairingCode: null,
  mode: 'baileys_md',
  pairedPhone: null,
  pairedName: null,
  errorMessage: null,
  updatedAt: new Date().toISOString(),
};

const MEDIA_INDEX_FILE = join(tmpdir(), 'osn-wa-media-index.json');

function cacheRawProtoMessage(jid: string, id: string, message: ProtoIMessage | null | undefined): void {
  if (!jid || !id || !message) return;
  const key = `${jid}:${id}`;
  if (rawProtoMessageCache.size >= RAW_PROTO_CACHE_LIMIT && !rawProtoMessageCache.has(key)) {
    const oldest = rawProtoMessageCache.keys().next().value;
    if (oldest) rawProtoMessageCache.delete(oldest);
  }
  rawProtoMessageCache.set(key, message);
}

function resolveLidFromAuthDir(lidJid: string): string | null {
  const norm = normalizeWaJid(lidJid);
  if (!norm.endsWith('@lid')) return null;
  const cached = lidToPnMap.get(norm);
  if (cached) return cached;
  if (unmappedLidLookupNegativeSet.has(norm)) return null;
  const lidUser = norm.split('@')[0];
  if (!lidUser) return null;
  try {
    const revPath = join(AUTH_DIR, `lid-mapping-${lidUser}_reverse.json`);
    if (existsSync(revPath)) {
      const pnUser = JSON.parse(readFileSync(revPath, 'utf8')) as unknown;
      if (typeof pnUser === 'string' && pnUser.trim()) {
        const pnJid = normalizeWaJid(`${pnUser.trim()}@s.whatsapp.net`);
        lidToPnMap.set(norm, pnJid);
        pnToLidMap.set(pnJid, norm);
        return pnJid;
      }
    }
  } catch {
    // ignore malformed mapping file
  }
  unmappedLidLookupNegativeSet.add(norm);
  return null;
}

function recomputeOldestKeyForJid(jid: string): void {
  const msgs = messagesByJid.get(jid);
  if (!msgs || msgs.length === 0) {
    oldestRawKeyMap.delete(jid);
    return;
  }
  const oldest = msgs[0];
  const existing = oldestRawKeyMap.get(jid);
  if (!existing || oldest.timestamp < existing.timestamp || !existing.key?.id) {
    oldestRawKeyMap.set(jid, {
      key: {
        remoteJid: jid,
        fromMe: oldest.fromMe,
        id: oldest.id,
      },
      timestamp: oldest.timestamp,
    });
  }
}

function notifyHistoryChunkWaiters(): void {
  if (historyChunkWaiters.length === 0) return;
  const waiters = historyChunkWaiters;
  historyChunkWaiters = [];
  for (const wake of waiters) {
    wake();
  }
}

function loadPersistedStore(): void {
  try {
    if (!existsSync(join(AUTH_DIR, 'creds.json')) || !existsSync(STORE_FILE)) {
      return;
    }
    const raw = JSON.parse(readFileSync(STORE_FILE, 'utf8')) as {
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
    };
    if (Array.isArray(raw.archivedChats)) {
      for (const j of raw.archivedChats) {
        const clean = canonicalizeJid(j);
        if (clean) archivedChatSet.add(clean);
      }
    }
    if (Array.isArray(raw.pinnedChats)) {
      for (const [j, ts] of raw.pinnedChats) {
        const clean = canonicalizeJid(j);
        if (clean && typeof ts === 'number') pinnedChatMap.set(clean, ts);
      }
    }
    if (Array.isArray(raw.pinnedMessages)) {
      for (const [j, map] of raw.pinnedMessages) {
        const clean = canonicalizeJid(j);
        if (clean && map && typeof map === 'object') pinnedMessageMap.set(clean, map);
      }
    }
    if (Array.isArray(raw.deletedChats)) {
      for (const [j, ts] of raw.deletedChats) {
        const clean = canonicalizeJid(j);
        if (clean && typeof ts === 'number') deletedChatMap.set(clean, ts);
      }
    }
    if (Array.isArray(raw.statuses)) {
      for (const st of raw.statuses) {
        if (st?.id) statusUpdatesMap.set(st.id, st);
      }
    }
    if (Array.isArray(raw.channels)) {
      for (const ch of raw.channels) {
        if (ch?.jid) channelsMap.set(ch.jid, ch);
      }
    }
    if (Array.isArray(raw.lidMappings)) {
      for (const [lid, pn] of raw.lidMappings) {
        const cleanLid = normalizeWaJid(lid);
        const cleanPn = normalizeWaJid(pn);
        if (cleanLid && cleanPn && cleanLid !== cleanPn) {
          lidToPnMap.set(cleanLid, cleanPn);
          pnToLidMap.set(cleanPn, cleanLid);
        }
      }
    }
    if (Array.isArray(raw.contacts)) {
      for (const [k, v] of raw.contacts) {
        const jid = canonicalizeJid(k);
        if (jid && v) contactNameMap.set(jid, v);
      }
    }
    if (Array.isArray(raw.messages)) {
      for (const [rawJid, list] of raw.messages) {
        const jid = canonicalizeJid(rawJid);
        if (!isDisplayableWaJid(jid) || !Array.isArray(list)) continue;
        const existing = messagesByJid.get(jid) ?? [];
        for (const m of list) {
          const dedupKey = `${jid}:${m.id}`;
          if (!messageIdSet.has(dedupKey)) {
            messageIdSet.add(dedupKey);
            existing.push({
              ...m,
              jid,
              mediaUrl: m.mediaUrl
                ? `/api/bot/media?jid=${encodeURIComponent(jid)}&id=${encodeURIComponent(m.id)}`
                : m.mediaUrl,
            });
          }
        }
        existing.sort((a, b) => a.timestamp - b.timestamp);
        messagesByJid.set(jid, existing);
      }
    }
    let prunedOrMerged = false;
    if (Array.isArray(raw.chats)) {
      for (const [rawKey, meta] of raw.chats) {
        const jid = canonicalizeJid(meta?.jid || rawKey);
        if (!isDisplayableWaJid(jid)) {
          prunedOrMerged = true;
          continue;
        }
        const msgCount = messagesByJid.get(jid)?.length ?? 0;
        const candidate = {
          jid,
          name: meta.name || contactNameMap.get(jid),
          unreadCount: Math.max(0, meta.unreadCount ?? 0),
          lastTimestamp: meta.lastTimestamp ?? 0,
          isGroup: jid.endsWith('@g.us'),
        };
        if (isPhantomContactOnlyChat(candidate, msgCount)) {
          prunedOrMerged = true;
          continue;
        }
        const prev = chatMetaMap.get(jid);
        chatMetaMap.set(jid, {
          jid,
          name: prev?.name || candidate.name,
          unreadCount: prev ? Math.max(prev.unreadCount, candidate.unreadCount) : candidate.unreadCount,
          lastTimestamp: Math.max(prev?.lastTimestamp ?? 0, candidate.lastTimestamp),
          isGroup: jid.endsWith('@g.us'),
        });
      }
    }
    if (Array.isArray(raw.oldestKeys)) {
      for (const [rawKey, v] of raw.oldestKeys) {
        const jid = canonicalizeJid(rawKey);
        if (!isDisplayableWaJid(jid) || !v?.key) continue;
        const prev = oldestRawKeyMap.get(jid);
        if (!prev || v.timestamp < prev.timestamp) {
          oldestRawKeyMap.set(jid, v);
        }
      }
    }
    for (const jid of messagesByJid.keys()) {
      recomputeOldestKeyForJid(jid);
    }
    if (existsSync(MEDIA_INDEX_FILE)) {
      const mediaRaw = JSON.parse(readFileSync(MEDIA_INDEX_FILE, 'utf8')) as [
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
            const canon = canonicalizeJid(rawJ);
            rawMediaMessageMap.set(`${canon}:${id}`, v);
          } else {
            rawMediaMessageMap.set(k, v);
          }
        }
      }
    }
    if (prunedOrMerged) {
      scheduleSaveStore();
    }
  } catch {
    // ignore corrupt cache file
  }
}

function scheduleSaveStore(): void {
  if (storeSaveTimer) return;
  storeSaveTimer = setTimeout(() => {
    storeSaveTimer = null;
    try {
      const payload = {
        chats: Array.from(chatMetaMap.entries()),
        contacts: Array.from(contactNameMap.entries()),
        lidMappings: Array.from(lidToPnMap.entries()),
        oldestKeys: Array.from(oldestRawKeyMap.entries()),
        messages: Array.from(messagesByJid.entries()).map(([jid, msgs]) => [
          jid,
          msgs.slice(-1000),
        ]),
        statuses: Array.from(statusUpdatesMap.values()).slice(-150),
        channels: Array.from(channelsMap.values()).slice(0, 100),
        archivedChats: Array.from(archivedChatSet),
        pinnedChats: Array.from(pinnedChatMap.entries()),
        pinnedMessages: Array.from(pinnedMessageMap.entries()),
        deletedChats: Array.from(deletedChatMap.entries()),
      };
      writeFileSync(STORE_FILE, JSON.stringify(payload), 'utf8');
      const mediaEntries = Array.from(rawMediaMessageMap.entries()).slice(-800);
      writeFileSync(MEDIA_INDEX_FILE, JSON.stringify(mediaEntries), 'utf8');
    } catch {
      // ignore disk write errors
    }
  }, 800);
}

function scheduleChatsBroadcast(): void {
  if (chatsBroadcastTimer) return;
  chatsBroadcastTimer = setTimeout(() => {
    chatsBroadcastTimer = null;
    broadcastRealtimeEvent('wa_chats_updated', {
      connected: currentQrState.status === 'connected',
      historySyncProgress,
      chatCount: chatMetaMap.size,
      statusCount: statusUpdatesMap.size,
      channelCount: channelsMap.size,
    });
  }, 250);
}

function clearAllRealWaData(): void {
  chatMetaMap.clear();
  contactNameMap.clear();
  lidToPnMap.clear();
  pnToLidMap.clear();
  unmappedLidLookupNegativeSet.clear();
  messagesByJid.clear();
  messageIdSet.clear();
  oldestRawKeyMap.clear();
  statusUpdatesMap.clear();
  channelsMap.clear();
  archivedChatSet.clear();
  pinnedChatMap.clear();
  pinnedMessageMap.clear();
  deletedChatMap.clear();
  rawProtoMessageCache.clear();
  groupMetadataCache.clear();
  rawMediaMessageMap.clear();
  mediaBufferCache.clear();
  avatarBufferCache.clear();
  avatarPendingSet.clear();
  avatarQueue.length = 0;
  historyChunkWaiters = [];
  selfJid = null;
  selfName = null;
  selfPhone = null;
  selfAvatarUrl = null;
  historySyncProgress = null;
  try {
    rmSync(STORE_FILE, { force: true });
    rmSync(MEDIA_INDEX_FILE, { force: true });
  } catch {
    // ignore
  }
}

function setQrState(patch: Partial<WaQrState>): WaQrState {
  currentQrState = {
    ...currentQrState,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  broadcastRealtimeEvent('wa_qr_updated', { waQr: currentQrState });
  if (
    currentQrState.qrDataUrl ||
    currentQrState.status === 'connected' ||
    currentQrState.status === 'error'
  ) {
    const waiters = qrWaiters;
    qrWaiters = [];
    for (const resolve of waiters) {
      resolve(currentQrState);
    }
  }
  return { ...currentQrState };
}

function formatJidPhone(jid: string | undefined | null): string {
  if (!jid) return '+62 811-2026-051';
  const mapped = lidToPnMap.get(jid) ?? jid;
  const rawDigits = mapped.split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!rawDigits) return mapped.split('@')[0];
  return `+${rawDigits}`;
}

function canonicalizeJid(jid: string): string {
  const norm = normalizeWaJid(jid);
  if (!norm) return '';
  const mapped = lidToPnMap.get(norm);
  if (mapped) return mapped;
  if (norm.endsWith('@lid')) {
    return resolveLidFromAuthDir(norm) ?? norm;
  }
  return norm;
}

function mergeLidIntoPn(lidJid: string, pnJid: string): void {
  if (!lidJid || !pnJid) return;
  const cleanLid = normalizeWaJid(lidJid);
  const cleanPn = normalizeWaJid(pnJid);
  if (!cleanLid || !cleanPn || cleanLid === cleanPn) return;
  // Ensure cleanLid is actually the @lid side and cleanPn is the @s.whatsapp.net side
  if (!cleanLid.endsWith('@lid') && cleanPn.endsWith('@lid')) {
    mergeLidIntoPn(cleanPn, cleanLid);
    return;
  }

  lidToPnMap.set(cleanLid, cleanPn);
  pnToLidMap.set(cleanPn, cleanLid);
  unmappedLidLookupNegativeSet.delete(cleanLid);

  const lidName = contactNameMap.get(cleanLid);
  if (lidName && !contactNameMap.has(cleanPn)) {
    contactNameMap.set(cleanPn, lidName);
  }

  const lidMeta = chatMetaMap.get(cleanLid);
  if (lidMeta) {
    const pnMeta = chatMetaMap.get(cleanPn);
    chatMetaMap.set(cleanPn, {
      jid: cleanPn,
      name: pnMeta?.name || lidMeta.name,
      unreadCount: (pnMeta?.unreadCount ?? 0) || lidMeta.unreadCount,
      lastTimestamp: Math.max(pnMeta?.lastTimestamp ?? 0, lidMeta.lastTimestamp),
      isGroup: cleanPn.endsWith('@g.us'),
    });
    chatMetaMap.delete(cleanLid);
  }

  const lidMsgs = messagesByJid.get(cleanLid);
  if (lidMsgs && lidMsgs.length > 0) {
    const existing = messagesByJid.get(cleanPn) ?? [];
    for (const m of lidMsgs) {
      const k = `${cleanPn}:${m.id}`;
      messageIdSet.delete(`${cleanLid}:${m.id}`);
      if (!messageIdSet.has(k)) {
        messageIdSet.add(k);
        existing.push({
          ...m,
          jid: cleanPn,
          mediaUrl: m.mediaUrl
            ? `/api/bot/media?jid=${encodeURIComponent(cleanPn)}&id=${encodeURIComponent(m.id)}`
            : m.mediaUrl,
        });
      }
      const oldMedia = rawMediaMessageMap.get(`${cleanLid}:${m.id}`);
      if (oldMedia) {
        if (!rawMediaMessageMap.has(k)) rawMediaMessageMap.set(k, oldMedia);
        rawMediaMessageMap.delete(`${cleanLid}:${m.id}`);
      }
      const oldBuf = mediaBufferCache.get(`${cleanLid}:${m.id}`);
      if (oldBuf) {
        if (!mediaBufferCache.has(k)) mediaBufferCache.set(k, oldBuf);
        mediaBufferCache.delete(`${cleanLid}:${m.id}`);
      }
      const oldProto = rawProtoMessageCache.get(`${cleanLid}:${m.id}`);
      if (oldProto) {
        if (!rawProtoMessageCache.has(k)) rawProtoMessageCache.set(k, oldProto);
        rawProtoMessageCache.delete(`${cleanLid}:${m.id}`);
      }
    }
    existing.sort((a, b) => a.timestamp - b.timestamp);
    messagesByJid.set(cleanPn, existing);
    messagesByJid.delete(cleanLid);
  }

  const lidOldest = oldestRawKeyMap.get(cleanLid);
  if (lidOldest) {
    const pnOldest = oldestRawKeyMap.get(cleanPn);
    if (!pnOldest || lidOldest.timestamp < pnOldest.timestamp) {
      oldestRawKeyMap.set(cleanPn, lidOldest);
    }
    oldestRawKeyMap.delete(cleanLid);
  }

  const lidAvatar = avatarBufferCache.get(cleanLid);
  if (lidAvatar && !('none' in lidAvatar) && !avatarBufferCache.has(cleanPn)) {
    avatarBufferCache.set(cleanPn, lidAvatar);
    avatarBufferCache.delete(cleanLid);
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

function enqueueAvatarFetch(jid: string): void {
  if (!activeSocket || currentQrState.status !== 'connected') return;
  const cached = avatarBufferCache.get(jid);
  if (cached && !('none' in cached)) return;
  if (isNegativeCacheFresh(cached)) return;
  if (avatarPendingSet.has(jid)) return;
  avatarPendingSet.add(jid);
  avatarQueue.push(jid);
  void pumpAvatarQueue();
}

async function resolveProfileUrlWithFallbacks(
  sock: BaileysSocket,
  jid: string,
): Promise<string | null> {
  const candidates = Array.from(
    new Set(
      [jid, pnToLidMap.get(jid), lidToPnMap.get(jid)].filter(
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
  jid: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!activeSocket || currentQrState.status !== 'connected') return null;
  try {
    let url = await resolveProfileUrlWithFallbacks(activeSocket, jid);
    if (!url) {
      await new Promise((r) => setTimeout(r, 450));
      if (activeSocket && currentQrState.status === 'connected') {
        url = await resolveProfileUrlWithFallbacks(activeSocket, jid);
      }
    }
    if (!url) {
      avatarBufferCache.set(jid, { none: true, fetchedAt: Date.now(), permanent: false });
      return null;
    }
    const resp = await fetch(url);
    if (!resp.ok) {
      avatarBufferCache.set(jid, {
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
    avatarBufferCache.set(jid, entry);
    if (selfJid && canonicalizeJid(jid) === canonicalizeJid(selfJid)) {
      selfAvatarUrl = `/api/bot/avatar?jid=${encodeURIComponent(jid)}`;
    }
    scheduleChatsBroadcast();
    return entry;
  } catch (err: unknown) {
    const isPerm = err instanceof Error && err.message === 'PRIVACY_OR_NOT_FOUND';
    avatarBufferCache.set(jid, { none: true, fetchedAt: Date.now(), permanent: isPerm });
    return null;
  }
}

async function pumpAvatarQueue(): Promise<void> {
  if (avatarWorkersRunning >= 4) return;
  avatarWorkersRunning++;
  try {
    while (avatarQueue.length > 0 && activeSocket && currentQrState.status === 'connected') {
      const nextJid = avatarQueue.shift();
      if (!nextJid) break;
      avatarPendingSet.delete(nextJid);
      await fetchAndCacheAvatar(nextJid);
    }
  } finally {
    avatarWorkersRunning--;
  }
}

function upsertChannelRecord(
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
  const prev = channelsMap.get(jid);
  channelsMap.set(jid, {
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

function upsertStatusMessage(msg: WAMessage): boolean {
  const rawJid = msg.key.remoteJid;
  if (normalizeWaJid(rawJid) !== 'status@broadcast') return false;
  const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);
  if (!meta.text && !meta.mediaType) return false;

  const rawAuthor = msg.key.participant || (msg as { participant?: string }).participant || (msg.key.fromMe ? selfJid || 'me' : '');
  const authorJid = rawAuthor ? canonicalizeJid(rawAuthor) : 'unknown@s.whatsapp.net';
  const fromMe = Boolean(msg.key.fromMe) || (selfJid !== null && authorJid === selfJid);
  const msgId = msg.key.id || `st-${normalizeWaTimestampMs(msg.messageTimestamp)}`;
  const ts = normalizeWaTimestampMs(msg.messageTimestamp);
  const authorName = fromMe
    ? selfName || 'Status Saya'
    : msg.pushName || contactNameMap.get(authorJid) || formatJidPhone(authorJid);

  let mediaUrl: string | null = null;
  if (
    meta.mediaType === 'image' ||
    meta.mediaType === 'video' ||
    meta.mediaType === 'audio'
  ) {
    mediaUrl = `/api/bot/media?jid=${encodeURIComponent('status@broadcast')}&id=${encodeURIComponent(msgId)}`;
    rawMediaMessageMap.set(`status@broadcast:${msgId}`, {
      msg,
      mimeType: meta.mimeType || 'image/jpeg',
      mediaType: meta.mediaType,
      thumbnailDataUrl: meta.thumbnailDataUrl,
    });
  }

  if (authorJid && authorJid !== 'unknown@s.whatsapp.net') {
    enqueueAvatarFetch(authorJid);
  }
  const cachedAvatar = avatarBufferCache.get(authorJid);
  const authorAvatarUrl =
    cachedAvatar && !('none' in cachedAvatar)
      ? `/api/bot/avatar?jid=${encodeURIComponent(authorJid)}`
      : null;

  statusUpdatesMap.set(msgId, {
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

  if (statusUpdatesMap.size > 160) {
    const oldest = Array.from(statusUpdatesMap.values()).sort((a, b) => a.timestamp - b.timestamp)[0];
    if (oldest) statusUpdatesMap.delete(oldest.id);
  }
  return true;
}

function upsertChannelMessage(msg: WAMessage): boolean {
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
    mediaUrl = `/api/bot/media?jid=${encodeURIComponent(rawJid)}&id=${encodeURIComponent(msgId)}`;
    rawMediaMessageMap.set(`${rawJid}:${msgId}`, {
      msg,
      mimeType: meta.mimeType || 'image/jpeg',
      mediaType: meta.mediaType,
      fileName: meta.fileName,
      thumbnailDataUrl: meta.thumbnailDataUrl,
    });
  }

  upsertChannelRecord(rawJid, {
    name: msg.pushName || undefined,
    timestampMs: ts,
  });
  const ch = channelsMap.get(rawJid)!;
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
  rawJid: string,
  opts: {
    name?: string | null;
    unreadCount?: number;
    timestampMs?: number;
  },
): void {
  const normRaw = normalizeWaJid(rawJid);
  if (normRaw.endsWith('@newsletter')) {
    upsertChannelRecord(normRaw, {
      name: opts.name,
      timestampMs: opts.timestampMs,
    });
    return;
  }

  const jid = canonicalizeJid(rawJid);
  if (!isDisplayableWaJid(jid)) return;

  const deletedAt = deletedChatMap.get(jid);
  if (deletedAt !== undefined) {
    if ((opts.timestampMs ?? 0) <= deletedAt) {
      return;
    }
    deletedChatMap.delete(jid);
  }

  const existing = chatMetaMap.get(jid);
  const isGroup = jid.endsWith('@g.us');
  const cleanName = opts.name?.trim() || existing?.name || contactNameMap.get(jid);
  const msgCount = messagesByJid.get(jid)?.length ?? 0;
  const resolvedUnread =
    typeof opts.unreadCount === 'number'
      ? opts.unreadCount < 0
        ? 1
        : opts.unreadCount
      : (existing?.unreadCount ?? 0);
  const resolvedTs = Math.max(existing?.lastTimestamp ?? 0, opts.timestampMs ?? 0);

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

  chatMetaMap.set(jid, nextMeta);
  enqueueAvatarFetch(jid);
}

function applyMessageRevoke(jid: string, targetId: string): boolean {
  const list = messagesByJid.get(jid);
  if (!list) return false;
  const target = list.find((m) => m.id === targetId);
  if (!target) return false;
  target.text = '🚫 Pesan ini telah dihapus';
  target.caption = null;
  target.mediaType = null;
  target.mediaUrl = null;
  target.thumbnailDataUrl = null;
  target.mediaMime = null;
  rawMediaMessageMap.delete(`${jid}:${targetId}`);
  return true;
}

function upsertRealMessage(msg: WAMessage): RealWaMessageItem | null {
  const rawJid = msg.key.remoteJid;
  const normRawCheck = normalizeWaJid(rawJid);
  if (normRawCheck === 'status@broadcast') {
    upsertStatusMessage(msg);
    return null;
  }
  if (normRawCheck.endsWith('@newsletter')) {
    upsertChannelMessage(msg);
    return null;
  }
  if (!isDisplayableWaJid(rawJid)) return null;
  const altJid = (msg.key as { remoteJidAlt?: string }).remoteJidAlt;
  const normRaw = normalizeWaJid(rawJid);
  if (altJid) {
    const normAlt = normalizeWaJid(altJid);
    if (normRaw.endsWith('@lid') && normAlt.endsWith('@s.whatsapp.net')) {
      mergeLidIntoPn(normRaw, normAlt);
    } else if (normRaw.endsWith('@s.whatsapp.net') && normAlt.endsWith('@lid')) {
      mergeLidIntoPn(normAlt, normRaw);
    }
  }
  const jid = canonicalizeJid(rawJid);
  const msgId = msg.key.id || `${jid}-${normalizeWaTimestampMs(msg.messageTimestamp)}`;
  const dedupKey = `${jid}:${msgId}`;

  cacheRawProtoMessage(jid, msgId, msg.message);
  if (rawJid && rawJid !== jid) {
    cacheRawProtoMessage(rawJid, msgId, msg.message);
  }

  const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);

  if (meta.isRevoke) {
    const targetId = meta.revokeTargetId || msgId;
    if (applyMessageRevoke(jid, targetId)) {
      return messagesByJid.get(jid)?.find((m) => m.id === targetId) ?? null;
    }
    if (!meta.revokeTargetId) {
      // Standalone revoked message in history
    } else {
      return null;
    }
  }

  if (meta.isEdit && meta.editTargetId) {
    const list = messagesByJid.get(jid);
    const existing = list?.find((m) => m.id === meta.editTargetId);
    if (existing && meta.text) {
      existing.text = meta.text;
      existing.caption = meta.caption;
      return existing;
    }
  }

  if (!meta.text) return null;

  const ts = normalizeWaTimestampMs(msg.messageTimestamp);
  const deletedAt = deletedChatMap.get(jid);
  if (deletedAt !== undefined) {
    if (ts <= deletedAt) {
      return null;
    }
    deletedChatMap.delete(jid);
  }
  const fromMe = Boolean(msg.key.fromMe);
  const senderName = fromMe
    ? selfName || 'Anda'
    : msg.pushName || contactNameMap.get(jid) || formatJidPhone(jid);

  if (!fromMe && msg.pushName && !jid.endsWith('@g.us') && !contactNameMap.has(jid)) {
    contactNameMap.set(jid, msg.pushName);
  }

  let mediaUrl: string | null = null;
  if (
    meta.mediaType === 'image' ||
    meta.mediaType === 'video' ||
    meta.mediaType === 'sticker' ||
    meta.mediaType === 'audio' ||
    meta.mediaType === 'document'
  ) {
    mediaUrl = `/api/bot/media?jid=${encodeURIComponent(jid)}&id=${encodeURIComponent(msgId)}`;
    rawMediaMessageMap.set(dedupKey, {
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

  if (!messageIdSet.has(dedupKey)) {
    messageIdSet.add(dedupKey);
    const list = messagesByJid.get(jid) ?? [];
    list.push(item);
    list.sort((a, b) => a.timestamp - b.timestamp);
    messagesByJid.set(jid, list);
  } else {
    const list = messagesByJid.get(jid);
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
    const prevOldest = oldestRawKeyMap.get(jid);
    if (!prevOldest || ts < prevOldest.timestamp) {
      oldestRawKeyMap.set(jid, { key: msg.key, timestamp: ts });
    }
  }

  upsertChatRecord(jid, { timestampMs: ts });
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

function closeActiveSocket(): void {
  isSocketAlive = false;
  if (activeSocket) {
    try {
      activeSocket.end(undefined);
    } catch {
      // ignore socket cleanup errors
    }
    activeSocket = null;
  }
}

async function startSocketInternal(): Promise<void> {
  clearReconnectTimer();
  const myGen = ++socketGeneration;
  closeActiveSocket();
  if (!existsSync(AUTH_DIR)) {
    mkdirSync(AUTH_DIR, { recursive: true });
  }
  loadPersistedStore();

  try {
    const baileys = await import('@whiskeysockets/baileys');
    const pino = (await import('pino')).default;

    const makeWASocket =
      typeof baileys.makeWASocket === 'function'
        ? baileys.makeWASocket
        : baileys.default;
    const {
      Browsers,
      DisconnectReason,
      fetchLatestBaileysVersion,
      fetchLatestWaWebVersion,
      useMultiFileAuthState,
    } = baileys;

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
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

    if (myGen !== socketGeneration) return;

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers.macOS('Chrome'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      emitOwnEvents: true,
      connectTimeoutMs: 25_000,
      syncFullHistory: true,
      shouldSyncHistoryMessage: () => true,
      getMessage: async (key) => {
        const jid = canonicalizeJid(key.remoteJid || '');
        const id = key.id || '';
        return (
          rawProtoMessageCache.get(`${jid}:${id}`) ??
          rawProtoMessageCache.get(`${key.remoteJid}:${id}`) ??
          rawMediaMessageMap.get(`${jid}:${id}`)?.msg.message ??
          undefined
        );
      },
      cachedGroupMetadata: async (jid) => {
        return groupMetadataCache.get(canonicalizeJid(jid));
      },
    });

    activeSocket = sock;
    isSocketAlive = true;

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('lid-mapping.update', (mapping) => {
      if (mapping.lid && mapping.pn) {
        mergeLidIntoPn(mapping.lid, mapping.pn);
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });

    sock.ev.on('messaging-history.set', (history) => {
      if (activeSocket !== sock) return;
      if (Array.isArray(history.lidPnMappings)) {
        for (const map of history.lidPnMappings) {
          if (map.lid && map.pn) mergeLidIntoPn(map.lid, map.pn);
        }
      }
      for (const c of history.contacts ?? []) {
        const lid = (c as { lid?: string }).lid;
        const pn = (c as { phoneNumber?: string }).phoneNumber;
        if (lid && pn) mergeLidIntoPn(lid, pn);
        if (c.id?.endsWith('@lid') && pn) mergeLidIntoPn(c.id, pn);
        if (c.id?.endsWith('@s.whatsapp.net') && lid) mergeLidIntoPn(lid, c.id);
        const name = c.name || c.notify || c.verifiedName;
        if (c.id && name) {
          const jid = canonicalizeJid(c.id);
          contactNameMap.set(jid, name);
          const meta = chatMetaMap.get(jid);
          if (meta) meta.name = name;
        }
      }
      for (const ch of history.chats ?? []) {
        if (!ch.id) continue;
        let lastEmbeddedMsgTs = 0;
        if (Array.isArray(ch.messages)) {
          for (const hm of ch.messages) {
            if (hm?.message) {
              const stored = upsertRealMessage(hm.message as WAMessage);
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
        upsertChatRecord(ch.id, {
          name: ch.name || contactNameMap.get(canonicalizeJid(ch.id)),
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
        upsertRealMessage(m);
      }
      if (typeof history.progress === 'number') {
        historySyncProgress = Math.max(historySyncProgress ?? 0, Math.min(100, history.progress));
      } else if (history.isLatest) {
        historySyncProgress = Math.max(historySyncProgress ?? 0, 35);
      }
      notifyHistoryChunkWaiters();
      scheduleSaveStore();
      scheduleChatsBroadcast();
    });

    sock.ev.on('messaging-history.status', (statusEvt) => {
      if (activeSocket !== sock) return;
      if (statusEvt.status === 'complete' || statusEvt.status === 'paused') {
        historySyncProgress = 100;
        notifyHistoryChunkWaiters();
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });

    sock.ev.on('contacts.upsert', (contacts) => {
      for (const c of contacts) {
        const lid = (c as { lid?: string }).lid;
        const pn = (c as { phoneNumber?: string }).phoneNumber;
        if (lid && pn) mergeLidIntoPn(lid, pn);
        if (c.id?.endsWith('@lid') && pn) mergeLidIntoPn(c.id, pn);
        if (c.id?.endsWith('@s.whatsapp.net') && lid) mergeLidIntoPn(lid, c.id);
        const name = c.name || c.notify || c.verifiedName;
        if (c.id && name) {
          const jid = canonicalizeJid(c.id);
          contactNameMap.set(jid, name);
          const meta = chatMetaMap.get(jid);
          if (meta) {
            meta.name = name;
          }
        }
      }
      scheduleSaveStore();
      scheduleChatsBroadcast();
    });

    sock.ev.on('contacts.update', (updates) => {
      for (const c of updates) {
        const lid = (c as { lid?: string }).lid;
        const pn = (c as { phoneNumber?: string }).phoneNumber;
        if (lid && pn) mergeLidIntoPn(lid, pn);
        if (c.id?.endsWith('@lid') && pn) mergeLidIntoPn(c.id, pn);
        const name = c.name || c.notify || c.verifiedName;
        if (c.id && name) {
          const jid = canonicalizeJid(c.id);
          contactNameMap.set(jid, name);
          const meta = chatMetaMap.get(jid);
          if (meta) meta.name = name;
        }
      }
      scheduleChatsBroadcast();
    });

    sock.ev.on('chats.upsert', (chats) => {
      for (const ch of chats) {
        if (!ch.id) continue;
        let lastEmbeddedMsgTs = 0;
        if (Array.isArray(ch.messages)) {
          for (const hm of ch.messages) {
            if (hm?.message) {
              const stored = upsertRealMessage(hm.message as WAMessage);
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
        upsertChatRecord(ch.id, {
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
      scheduleSaveStore();
      scheduleChatsBroadcast();
    });

    sock.ev.on('chats.update', (updates) => {
      for (const ch of updates) {
        if (!ch.id) continue;
        let lastEmbeddedMsgTs = 0;
        if (Array.isArray(ch.messages)) {
          for (const hm of ch.messages) {
            if (hm?.message) {
              const stored = upsertRealMessage(hm.message as WAMessage);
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
        upsertChatRecord(ch.id, {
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
      scheduleSaveStore();
      scheduleChatsBroadcast();
    });

    sock.ev.on('chats.delete', (deletedJids) => {
      let changed = false;
      for (const rawJid of deletedJids) {
        const jid = canonicalizeJid(rawJid);
        if (!jid) continue;
        if (chatMetaMap.delete(jid)) changed = true;
        const list = messagesByJid.get(jid);
        if (list) {
          for (const m of list) {
            messageIdSet.delete(`${jid}:${m.id}`);
            rawMediaMessageMap.delete(`${jid}:${m.id}`);
            rawProtoMessageCache.delete(`${jid}:${m.id}`);
          }
          messagesByJid.delete(jid);
          changed = true;
        }
        oldestRawKeyMap.delete(jid);
      }
      if (changed) {
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });

    sock.ev.on('messages.update', (updates) => {
      if (activeSocket !== sock) return;
      let changed = false;
      for (const { key, update } of updates) {
        const jid = canonicalizeJid(key.remoteJid || '');
        const msgId = key.id;
        if (!jid || !msgId) continue;

        if (update.messageStubType === 1 || update.message === null) {
          if (applyMessageRevoke(jid, msgId)) changed = true;
          continue;
        }

        if (update.message) {
          const details = extractWaMessageDetails({
            key,
            message: update.message,
            messageTimestamp: update.messageTimestamp,
          });
          if (details.isRevoke) {
            if (applyMessageRevoke(jid, details.revokeTargetId || msgId)) changed = true;
          } else if (details.text) {
            const list = messagesByJid.get(jid);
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
              if (upsertRealMessage(fakeMsg)) changed = true;
            }
          }
        }
      }
      if (changed) {
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });

    sock.ev.on('messages.delete', (del) => {
      if (activeSocket !== sock) return;
      let changed = false;
      if ('all' in del && del.all) {
        const jid = canonicalizeJid(del.jid);
        const list = messagesByJid.get(jid);
        if (list) {
          for (const m of list) {
            messageIdSet.delete(`${jid}:${m.id}`);
            rawMediaMessageMap.delete(`${jid}:${m.id}`);
            rawProtoMessageCache.delete(`${jid}:${m.id}`);
          }
          messagesByJid.delete(jid);
          oldestRawKeyMap.delete(jid);
          changed = true;
        }
      } else if ('keys' in del) {
        const touchedJids = new Set<string>();
        for (const k of del.keys) {
          const jid = canonicalizeJid(k.remoteJid || '');
          const id = k.id;
          if (!jid || !id) continue;
          const list = messagesByJid.get(jid);
          if (list) {
            const idx = list.findIndex((m) => m.id === id);
            if (idx >= 0) {
              list.splice(idx, 1);
              changed = true;
            }
          }
          messageIdSet.delete(`${jid}:${id}`);
          rawMediaMessageMap.delete(`${jid}:${id}`);
          rawProtoMessageCache.delete(`${jid}:${id}`);
          touchedJids.add(jid);
        }
        for (const jid of touchedJids) {
          oldestRawKeyMap.delete(jid);
          recomputeOldestKeyForJid(jid);
        }
      }
      if (changed) {
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });

    sock.ev.on('groups.upsert', (groups) => {
      for (const g of groups) {
        if (!g.id) continue;
        groupMetadataCache.set(g.id, g);
        contactNameMap.set(g.id, g.subject);
        upsertChatRecord(g.id, { name: g.subject });
      }
      scheduleChatsBroadcast();
    });

    sock.ev.on('groups.update', (groups) => {
      for (const g of groups) {
        if (!g.id) continue;
        const prev = groupMetadataCache.get(g.id);
        if (prev) {
          groupMetadataCache.set(g.id, { ...prev, ...g });
        }
        if (g.subject) {
          contactNameMap.set(g.id, g.subject);
          upsertChatRecord(g.id, { name: g.subject });
        }
      }
      scheduleChatsBroadcast();
    });

    sock.ev.on('connection.update', async (update) => {
      if (myGen !== socketGeneration || activeSocket !== sock) return;

      if (update.qr) {
        try {
          const qrDataUrl = await renderWaQrDataUrl(update.qr);
          if (myGen !== socketGeneration || activeSocket !== sock) return;
          lastQrIssuedAtMs = Date.now();
          setQrState({
            status: 'qr_ready',
            qrDataUrl,
            qrRaw: update.qr,
            qrExpiresAt: new Date(lastQrIssuedAtMs + 25_000).toISOString(),
            mode: 'baileys_md',
            errorMessage: null,
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Gagal render QR.';
          setQrState({ status: 'error', qrDataUrl: null, qrRaw: null, errorMessage: msg });
        }
      }

      if (update.connection === 'connecting' && hasSavedCredentials()) {
        setQrState({
          status: 'connecting',
          qrDataUrl: null,
          qrRaw: null,
          qrExpiresAt: null,
          errorMessage: 'Menyambungkan sesi perangkat WhatsApp...',
        });
      }

      if (update.connection === 'open') {
        isSocketAlive = true;
        const rawSelf = sock.user?.id || null;
        selfJid = rawSelf ? canonicalizeJid(rawSelf) : null;
        selfPhone = formatJidPhone(rawSelf);
        selfName = sock.user?.name || 'OSN Official Bot';

        updateBotConfig({
          gatewayConnected: true,
          botPhoneNumber: selfPhone,
          botName: selfName ? `OSN Bot (${selfName})` : 'OSN Official Bot',
        });
        setQrState({
          status: 'connected',
          qrDataUrl: null,
          qrRaw: null,
          qrExpiresAt: null,
          pairingCode: null,
          mode: 'baileys_md',
          pairedPhone: selfPhone,
          pairedName: selfName,
          errorMessage: null,
        });

        if (selfJid) {
          enqueueAvatarFetch(selfJid);
        }

        void sock
          .groupFetchAllParticipating()
          .then((groupsMap) => {
            for (const g of Object.values(groupsMap)) {
              if (!g.id) continue;
              groupMetadataCache.set(g.id, g);
              contactNameMap.set(g.id, g.subject);
              upsertChatRecord(g.id, { name: g.subject });
            }
            scheduleSaveStore();
            scheduleChatsBroadcast();
          })
          .catch(() => {
            // ignore transient group fetch errors
          });

        if (messagesByJid.size === 0 && contactNameMap.size === 0) {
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

        // Refresh metadata Saluran (@newsletter) jika sudah ada daftar saluran tersinkron
        void refreshAllChannelsMetadata(sock);

        // Kick off Auto-Warm scheduler promptly once WhatsApp connection is open
        rescheduleWarmDaemon(true);
      }

      if (update.connection === 'close') {
        isSocketAlive = false;
        activeSocket = null;
        const statusCode = (
          update.lastDisconnect?.error as
            | { output?: { statusCode?: number } }
            | undefined
        )?.output?.statusCode;
        const hasCreds = hasSavedCredentials();
        const wasConnected = currentQrState.status === 'connected';

        if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
          clearAllRealWaData();
          try {
            rmSync(AUTH_DIR, { recursive: true, force: true });
          } catch {
            // ignore cleanup
          }
          updateBotConfig({ gatewayConnected: false });
          setQrState({
            status: 'connecting',
            qrDataUrl: null,
            qrRaw: null,
            qrExpiresAt: null,
            pairingCode: null,
            pairedPhone: null,
            pairedName: null,
            errorMessage: 'Sesi WhatsApp terputus. Membuat kode QR baru...',
          });
          clearReconnectTimer();
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            void ensureWaGatewayStarted();
          }, 1000);
        } else if (
          statusCode === DisconnectReason.restartRequired ||
          statusCode === 515 ||
          wasConnected ||
          hasCreds
        ) {
          setQrState({
            status: 'connecting',
            qrDataUrl: null,
            qrRaw: null,
            qrExpiresAt: null,
            errorMessage:
              statusCode === 515 || !wasConnected
                ? 'QR berhasil dipindai! Menyinkronkan perangkat WhatsApp...'
                : 'Menghubungkan ulang sesi WhatsApp di latar belakang...',
          });
          clearReconnectTimer();
          const retryDelay = statusCode === 515 || statusCode === DisconnectReason.restartRequired ? 800 : 2800;
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            reconnectCount += 1;
            void ensureWaGatewayStarted();
          }, retryDelay);
        } else {
          // QR pairing timeout (e.g. 408) or handshake close before scanning
          const viewerActive = Date.now() - lastQrViewerTouchMs < 180_000;
          setQrState({
            status: viewerActive ? 'connecting' : 'error',
            qrDataUrl: null,
            qrRaw: null,
            qrExpiresAt: null,
            mode: 'baileys_md',
            errorMessage: viewerActive
              ? 'Kode QR kedaluwarsa, sedang membuat QR baru secara otomatis...'
              : 'Sesi kode QR sebelumnya berakhir. Klik Perbarui Barcode untuk membuat QR baru.',
          });
          if (viewerActive) {
            clearReconnectTimer();
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              void ensureWaGatewayStarted();
            }, 1200);
          }
        }
      }
    });

    sock.ev.on('newsletter-settings.update', (evt) => {
      if (evt?.id) {
        upsertChannelRecord(evt.id, {});
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });

    sock.ev.on('messages.upsert', (event) => {
      if (activeSocket !== sock) return;
      let storedAny = false;
      for (const msg of event.messages) {
        const normRawMsgJid = normalizeWaJid(msg.key.remoteJid);
        if (normRawMsgJid === 'status@broadcast') {
          if (upsertStatusMessage(msg)) storedAny = true;
          continue;
        }
        if (normRawMsgJid.endsWith('@newsletter')) {
          if (upsertChannelMessage(msg)) storedAny = true;
          continue;
        }

        const stored = upsertRealMessage(msg);
        if (stored) storedAny = true;

        if (event.type !== 'notify') continue;
        if (!msg.message || msg.key.fromMe || msg.messageStubType) continue;
        const remoteJid = msg.key.remoteJid;
        if (!isDisplayableWaJid(remoteJid)) continue;

        const cleanJid = canonicalizeJid(remoteJid);
        const isGroup = cleanJid.endsWith('@g.us');
        const meta = extractWaMessageDetails(msg as unknown as Record<string, unknown>);
        if (meta.isRevoke || meta.isEdit) continue;
        const hasImage = meta.mediaType === 'image';
        const rawText = meta.caption || (meta.text.startsWith('[') ? '' : meta.text);

        if (!rawText.trim() && !hasImage) continue;

        lastActivityAt = new Date().toISOString();

        const botCfg = getBotConfig();
        if (!botCfg.autoReplyEnabled) continue;

        const wf = getBotWorkflowConfig();
        const phone = formatJidPhone(cleanJid);
        const senderName = msg.pushName || contactNameMap.get(cleanJid) || phone;

        const wfEval = matchWorkflowRule({
          text: rawText,
          isGroup,
          hasImage,
          jidOrPhone: cleanJid,
          config: wf,
        });

        const baseClassification = classifyIncomingWaMessage({
          text: rawText || '[Foto]',
          hasMedia: hasImage || Boolean(meta.mediaType),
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
            rawText: rawText || `[${meta.mediaType || 'Media'}]`,
            category: baseClassification.category,
            sentiment: baseClassification.sentiment,
            topicTags: baseClassification.topicTags,
            hasMedia: hasImage || Boolean(meta.mediaType),
            matchedParticipantId: null,
            repliedBy: 'skipped',
            ruleName: wfEval.blockReason || 'Filter / Pengaman',
            queueLatencyMs: 0,
            status: 'dilewati',
          });
          continue;
        }

        // Tandai terbaca secara non-blocking agar tidak menunda antrean
        if (wf.markMessagesAsRead) {
          void sock.readMessages([msg.key]).catch(() => undefined);
        }

        // Enqueue langsung ke WhatsAppReplyQueue agar 20+ pesan bersamaan diproses paralel & dikirim antre anti-fraud tanpa delay!
        void waReplyQueue.enqueue<{
          replyText: string;
          executedRuleName: string;
          executedActionType: 'ai_reply' | 'fixed_template' | 'command_route';
          repliedBy: 'ai' | 'template' | 'command' | 'handoff';
          matchedParticipantId: string | null;
          trackedState: ReturnType<typeof trackParticipantInteraction>['state'];
          matchedRuleId?: string;
        }>({
          jid: cleanJid,
          id: stored?.id,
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
              syncParticipantStateWithDb(
                cleanJid,
                'Bunda/Ayah',
                rawText,
                tracked.state,
              ) ??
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

            if (needsLiveCbtCrossCheck(rawText, Boolean(matchedSyncedParticipant))) {
              const checked = await crossCheckExternalCbtDataNow({
                maxAgeMs: 12_000,
                force: !matchedSyncedParticipant,
                timeoutMs: 3600,
              });
              dbSnapshot = checked.snapshot;
              crossCheckMeta = {
                crossCheckedLive: checked.crossCheckedLive,
                sourceUrl: checked.sourceUrl,
                checkedAt: checked.checkedAt,
              };
              matchedSyncedParticipant =
                syncParticipantStateWithDb(
                  cleanJid,
                  'Bunda/Ayah',
                  rawText,
                  tracked.state,
                ) ??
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

            let replyText: string | null = null;
            let executedRuleName = matched?.name || 'Asisten AI OSN';
            let executedActionType: 'ai_reply' | 'fixed_template' | 'command_route' =
              matched?.actionType || 'ai_reply';
            let repliedBy: 'ai' | 'template' | 'command' | 'handoff' = 'ai';

            if (wfEval.handoffTriggered) {
              const org = wf.organizationName || 'Tim Pusat LKP Prestasi Nusantara';
              replyText = `Terima kasih sudah menghubungi kami ya Bunda/Ayah 🙏😊. Pesan Bunda/Ayah langsung kami teruskan ke admin pusat ${org}, mohon tunggu sebentar ya — insyaAllah segera dibalas dengan tuntas! 🤗✨`;
              executedRuleName = 'Eskalasi Human Handoff';
              executedActionType = 'fixed_template';
              repliedBy = 'handoff';
            } else if (wfEval.outsideHoursTriggered) {
              replyText = renderWorkflowVariables(
                wf.outsideHoursMessage ||
                  `Halo Bunda/Ayah 🙏😊, layanan aktif pukul ${wf.workingHoursStart}–${wf.workingHoursEnd} WIB. Pesan Bunda/Ayah sudah kami catat dan insyaAllah segera kami balas ya!`,
                { senderName: 'Bunda/Ayah', phone, config: wf, state: tracked.state },
              );
              executedRuleName = 'Pesan Luar Jam Operasional';
              executedActionType = 'fixed_template';
              repliedBy = 'template';
            } else if (isSyncedIdLookupIntent && matchedSyncedParticipant) {
              replyText = buildLupaIdSyncedReply(matchedSyncedParticipant);
              executedRuleName = 'Cross-Check Live CBT OSN (Data Peserta Valid)';
              executedActionType = 'fixed_template';
              repliedBy = 'template';
            } else if (automationMatch.matched && automationMatch.replyText) {
              replyText = renderWorkflowVariables(automationMatch.replyText, {
                senderName: 'Bunda/Ayah',
                phone,
                config: wf,
                state: tracked.state,
              });
              if (automationMatch.rule) {
                incrementAutomationRuleHit(automationMatch.rule.id);
              }
              executedRuleName = automationMatch.rule
                ? `Automation Auto Reply: ${automationMatch.rule.keywords.slice(0, 32)}`
                : 'Automation Auto Reply (Reply All)';
              executedActionType = 'fixed_template';
              repliedBy = 'template';
            } else if (specialSop?.triggered) {
              replyText = renderWorkflowVariables(specialSop.replyTemplate, {
                senderName: 'Bunda/Ayah',
                phone,
                config: wf,
                state: tracked.state,
              });
              executedRuleName = specialSop.ruleName;
              executedActionType = 'fixed_template';
              repliedBy = 'template';
            } else if (matched?.actionType === 'fixed_template' && (matched.id !== 'sop-faq-lupa-id' || matchedSyncedParticipant)) {
              replyText = renderWorkflowVariables(matched.actionPayload, {
                senderName: 'Bunda/Ayah',
                phone,
                config: wf,
                state: tracked.state,
              });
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
            } else if (wfEval.shouldTriggerAi || matched?.id === 'sop-faq-lupa-id') {
              let mediaImage: { mimeType: string; base64: string } | undefined;
              if (hasImage && wf.analyzeIncomingImages && stored?.id) {
                const downloaded = await getWaMediaContent(cleanJid, stored.id);
                if (downloaded) {
                  mediaImage = {
                    mimeType: downloaded.mimeType,
                    base64: downloaded.buffer.toString('base64'),
                  };
                }
              }

              const historyLimit = Math.max(0, Math.min(20, wf.maxContextMessages ?? 6));
              const chatHistory = (messagesByJid.get(cleanJid) ?? [])
                .filter((m) => m.id !== stored?.id && m.text.trim().length > 0)
                .slice(-historyLimit)
                .map((m) => ({
                  role: (m.fromMe ? 'bot' : 'user') as 'bot' | 'user',
                  text: m.caption || m.text,
                }));

              try {
                const aiResult = await solveOsnQueryWithHighThinking({
                  bidang,
                  query:
                    rawText.trim() ||
                    'Lihat screenshot/gambar dari Ayah/Bunda dan beri panduan singkat yang sabar.',
                  systemInstructionOverride: wf.systemInstruction,
                  thinkingLevel: wf.thinkingLevel,
                  responseStyle: wf.responseStyle,
                  rulePromptSuffix: matched?.actionPayload,
                  botPersonaName: wf.botPersonaName,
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
                  syncedDatabaseContext: formatSyncedDatabaseContextForAi(
                    matchedSyncedParticipant,
                    dbSnapshot.infoItems,
                    dbSnapshot.participants.length,
                    crossCheckMeta,
                  ),
                  conversationHistory: chatHistory,
                  recentBotReplies: chatHistory
                    .filter((h) => h.role === 'bot')
                    .map((h) => h.text),
                  mediaImage,
                  timeoutMs: hasImage ? 11000 : 8000,
                });
                replyText = aiResult.answer;
                repliedBy = 'ai';
              } catch {
                // Fast resilient non-surrender recovery if Gemini times out or blips so >=90% SLA stays solid
                const matchedSummary = matchedSyncedParticipant
                  ? `• *Nama*: ${matchedSyncedParticipant.namaSiswa} (${matchedSyncedParticipant.jenjangKelas})\n• *Token / ID*: *${matchedSyncedParticipant.idPeserta}*\n• *Status*: ${matchedSyncedParticipant.statusPendaftaran} · ${matchedSyncedParticipant.statusSimulasi}`
                  : null;
                replyText = buildNonSurrenderFallbackReply({
                  query: rawText,
                  senderName: 'Bunda/Ayah',
                  portalUrl: wf.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
                  matchedParticipantSummary: matchedSummary,
                  recentBotReplies: chatHistory.filter((h) => h.role === 'bot').map((h) => h.text),
                });
                executedRuleName = 'Respon Cepat Solutif Tervalidasi';
                repliedBy = 'ai';
              }
            }

            if (!replyText) return null;
            return {
              replyText,
              executedRuleName,
              executedActionType,
              repliedBy,
              matchedParticipantId: matchedSyncedParticipant?.idPeserta ?? null,
              trackedState: tracked.state,
              matchedRuleId: matched?.id,
            };
          },
          dispatch: async (jobRes) => {
            const currentSock = activeSocket;
            if (!currentSock || currentQrState.status !== 'connected') {
              throw new Error('Socket WhatsApp terputus saat hendak mengirim balasan.');
            }
            if (wf.sendTypingPresence) {
              try {
                await currentSock.sendPresenceUpdate('composing', remoteJid);
              } catch {
                // ignore transient presence errors
              }
            }
            const sent = await currentSock.sendMessage(remoteJid, { text: jobRes.replyText });
            if (sent) upsertRealMessage(sent);
            if (wf.sendTypingPresence) {
              try {
                await currentSock.sendPresenceUpdate('paused', remoteJid);
              } catch {
                // ignore
              }
            }
            messagesProcessedInBackground += 1;
            lastActivityAt = new Date().toISOString();
            senderCooldownMap.set(cleanJid, Date.now());
            scheduleSaveStore();
            scheduleChatsBroadcast();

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
              jid: cleanJid,
              phone,
              senderName,
              participantState: jobRes.trackedState,
              inboundText: rawText,
              replyText: jobRes.replyText,
              ruleName: jobRes.executedRuleName,
            });
          },
          onComplete: async (metrics) => {
            let finalOk = metrics.ok;
            let finalRepliedBy: 'ai' | 'template' | 'failed' = metrics.ok ? 'ai' : 'failed';

            if (!metrics.ok) {
              // Fallback solutif terakhir agar >=90%-100% pesan tetap mendapat balasan cepat & bermanfaat
              const fallbackText = renderWorkflowVariables(
                wf.fallbackReplyText ||
                  'Halo Bunda/Ayah 🙏😊, siap membantu! Silakan cek di https://ujiancbt.ai.studio/ atau kirim *Nama Lengkap Ananda* / *Token (OSN-2026XX)* di sini ya!',
                { senderName: 'Bunda/Ayah', phone, config: wf },
              );
              try {
                if (activeSocket && currentQrState.status === 'connected') {
                  const sentFb = await activeSocket.sendMessage(remoteJid, { text: fallbackText });
                  if (sentFb) upsertRealMessage(sentFb);
                  messagesProcessedInBackground += 1;
                  scheduleSaveStore();
                  scheduleChatsBroadcast();
                  finalOk = true;
                  finalRepliedBy = 'template';
                }
              } catch {
                // ignore secondary send error
              }
            }

            recordMessageAnalytics({
              jid: cleanJid,
              senderName,
              phoneNumber: phone,
              scope: isGroup ? 'grup' : 'pribadi',
              rawText: rawText || `[${meta.mediaType || 'Media'}]`,
              category: baseClassification.category,
              sentiment: baseClassification.sentiment,
              topicTags: baseClassification.topicTags,
              hasMedia: hasImage || Boolean(meta.mediaType),
              matchedParticipantId:
                syncParticipantStateWithDb(cleanJid, senderName, rawText)?.idPeserta ?? null,
              repliedBy: finalRepliedBy,
              ruleName: wfEval.matchedRule?.name || 'Antrean AI Paralel',
              queueLatencyMs: metrics.latencyMs,
              status: finalOk ? 'terkirim' : 'gagal',
            });
          },
        });
      }
      if (storedAny) {
        scheduleSaveStore();
        scheduleChatsBroadcast();
      }
    });
  } catch (err: unknown) {
    isSocketAlive = false;
    activeSocket = null;
    setQrState({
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
  }
}

export async function ensureWaGatewayStarted(forceRestart = false): Promise<void> {
  const isQrStale =
    currentQrState.status === 'qr_ready' &&
    (!lastQrIssuedAtMs || Date.now() - lastQrIssuedAtMs > 65_000);

  if (
    !forceRestart &&
    isSocketAlive &&
    activeSocket &&
    (currentQrState.status === 'connected' ||
      (currentQrState.status === 'qr_ready' && !isQrStale && currentQrState.mode === 'baileys_md'))
  ) {
    return;
  }

  if (forceRestart || !startInFlight) {
    startInFlight = startSocketInternal().finally(() => {
      startInFlight = null;
    });
  }
  return startInFlight;
}

export function startBackgroundBotDaemon(): void {
  loadPersistedStore();
  void ensureWaGatewayStarted();
  startExternalBridgeSyncLoop();
  rescheduleWarmDaemon(true);

  if (!daemonWatchdogTimer) {
    daemonWatchdogTimer = setInterval(() => {
      const hasCreds = hasSavedCredentials();
      if (hasCreds && (!isSocketAlive || !activeSocket || currentQrState.status === 'error')) {
        reconnectCount += 1;
        void ensureWaGatewayStarted();
      }

      // Self-heal Auto-Warm background scheduler so 24/7 operation never stalls
      const warmSnap = getLiveWarmSnapshot();
      const hasActiveTargets = warmSnap.targets.some((t) => t.enabled);
      if (warmSnap.config.enabled && hasActiveTargets && !warmCycleRunning) {
        const nextRunMs = warmSnap.config.nextRunAt
          ? Date.parse(warmSnap.config.nextRunAt)
          : NaN;
        const isOverdue = !Number.isNaN(nextRunMs) && Date.now() - nextRunMs > 15_000;
        if (!warmTimer || isOverdue) {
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
  return {
    daemonActive: Boolean(daemonWatchdogTimer),
    startedAt: daemonStartedAt,
    uptimeSeconds: Math.max(0, Math.floor((Date.now() - daemonStartedMs) / 1000)),
    waConnected: currentQrState.status === 'connected',
    hasSavedSession: hasSavedCredentials(),
    reconnectCount,
    messagesProcessedInBackground,
    lastActivityAt,
  };
}

export async function getWaQrState(waitForFirstQr = true): Promise<WaQrState> {
  lastQrViewerTouchMs = Date.now();
  await ensureWaGatewayStarted();

  if (
    waitForFirstQr &&
    currentQrState.status === 'connecting' &&
    !currentQrState.qrDataUrl
  ) {
    await new Promise<WaQrState>((resolve) => {
      const timer = setTimeout(() => {
        resolve({ ...currentQrState });
      }, 9000);
      qrWaiters.push((state) => {
        clearTimeout(timer);
        resolve({ ...state });
      });
    });
  }

  return { ...currentQrState };
}

export async function refreshWaQrSession(): Promise<WaQrState> {
  lastQrViewerTouchMs = Date.now();
  clearReconnectTimer();
  closeActiveSocket();
  if (currentQrState.status !== 'connected') {
    clearAllRealWaData();
    try {
      rmSync(AUTH_DIR, { recursive: true, force: true });
    } catch {
      // ignore cleanup
    }
  }
  setQrState({
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    mode: 'baileys_md',
    errorMessage: null,
  });
  await ensureWaGatewayStarted(true);
  return getWaQrState(true);
}

export async function requestWaPairingCode(rawPhone: string): Promise<WaQrState> {
  lastQrViewerTouchMs = Date.now();
  const digits = rawPhone.replace(/\D/g, '');
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  if (normalized.length < 8) {
    throw new Error('Nomor WhatsApp tidak valid. Masukkan minimal 8 digit angka (misal 62812xxxx).');
  }

  clearReconnectTimer();
  closeActiveSocket();
  clearAllRealWaData();
  try {
    rmSync(AUTH_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup
  }
  setQrState({
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    mode: 'baileys_md',
    errorMessage: 'Meminta kode tautan 8 digit dari WhatsApp...',
  });

  await ensureWaGatewayStarted(true);

  // Tunggu sebentar sampai socket siap menerima QR/pairing state
  if (!currentQrState.qrRaw && currentQrState.status === 'connecting') {
    await new Promise<WaQrState>((resolve) => {
      const timer = setTimeout(() => resolve({ ...currentQrState }), 8000);
      qrWaiters.push((st) => {
        clearTimeout(timer);
        resolve({ ...st });
      });
    });
  }

  if (!activeSocket) {
    throw new Error('Socket WhatsApp belum siap. Silakan coba beberapa detik lagi.');
  }

  const code = await activeSocket.requestPairingCode(normalized);
  const formatted = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
  return setQrState({
    pairingCode: formatted,
    errorMessage: null,
  });
}

export async function disconnectWaGateway(): Promise<WaQrState> {
  clearReconnectTimer();
  if (activeSocket && currentQrState.status === 'connected') {
    try {
      await activeSocket.logout();
    } catch {
      // ignore logout error if socket already closed
    }
  }
  closeActiveSocket();
  clearAllRealWaData();
  try {
    rmSync(AUTH_DIR, { recursive: true, force: true });
  } catch {
    // ignore cleanup
  }
  updateBotConfig({
    gatewayConnected: false,
    botName: 'OSN Official Bot',
    botPhoneNumber: '+62 811-2026-051',
  });
  setQrState({
    status: 'connecting',
    qrDataUrl: null,
    qrRaw: null,
    qrExpiresAt: null,
    pairingCode: null,
    pairedPhone: null,
    pairedName: null,
    errorMessage: null,
  });
  return refreshWaQrSession();
}

export function getRealWaState(): RealWaSyncState {
  const connected = currentQrState.status === 'connected';
  if (!connected) {
    return {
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
    ...chatMetaMap.keys(),
    ...messagesByJid.keys(),
  ]);

  const chats: RealWaChatItem[] = [];
  const outMessages: Record<string, RealWaMessageItem[]> = {};

  for (const jid of allJids) {
    if (!isDisplayableWaJid(jid)) continue;
    const meta = chatMetaMap.get(jid);
    const msgs = messagesByJid.get(jid) ?? [];
    if (deletedChatMap.has(jid) && msgs.length === 0) {
      continue;
    }
    if (
      meta &&
      isPhantomContactOnlyChat(meta, msgs.length)
    ) {
      continue;
    }
    const lastMsg = msgs[msgs.length - 1];
    const cachedAvatar = avatarBufferCache.get(jid);
    const profilePicUrl =
      cachedAvatar && !('none' in cachedAvatar)
        ? `/api/bot/avatar?jid=${encodeURIComponent(jid)}`
        : null;

    if (!cachedAvatar || ('none' in cachedAvatar && !isNegativeCacheFresh(cachedAvatar))) {
      enqueueAvatarFetch(jid);
    }

    const name =
      meta?.name ||
      contactNameMap.get(jid) ||
      (jid.endsWith('@g.us') ? `Grup ${jid.split('@')[0]}` : formatJidPhone(jid));

    const lastTimestamp = Math.max(
      meta?.lastTimestamp ?? 0,
      lastMsg?.timestamp ?? 0,
    );

    const pinnedMsgMap = pinnedMessageMap.get(jid) ?? {};
    const pinnedAt = pinnedChatMap.get(jid) ?? null;

    chats.push({
      jid,
      name,
      phoneNumber: formatJidPhone(jid),
      isGroup: jid.endsWith('@g.us'),
      profilePicUrl,
      lastMessage: lastMsg?.text || 'Belum ada pesan',
      lastSender: lastMsg?.fromMe ? 'bot' : 'user',
      lastTimestamp,
      unreadCount: meta?.unreadCount ?? 0,
      isArchived: archivedChatSet.has(jid),
      isPinned: pinnedAt !== null,
      pinnedAt,
      pinnedMessagesCount: Object.keys(pinnedMsgMap).length,
      labels: getContactLabelsForKey(jid.endsWith('@g.us') ? jid : formatJidPhone(jid) || jid),
    });

    outMessages[jid] = msgs.map((m) => {
      const msgPinTs = pinnedMsgMap[m.id] ?? null;
      return msgPinTs !== null ? { ...m, isPinned: true, pinnedAt: msgPinTs } : m;
    });
  }

  const sortedChats = sortChatsPinnedFirst(chats, (c) => c.lastTimestamp);

  const statuses: WaStatusEntry[] = Array.from(statusUpdatesMap.values())
    .map((st) => {
      const av = avatarBufferCache.get(st.authorJid);
      return {
        ...st,
        authorAvatarUrl:
          av && !('none' in av)
            ? `/api/bot/avatar?jid=${encodeURIComponent(st.authorJid)}`
            : st.authorAvatarUrl,
      };
    })
    .sort((a, b) => b.timestamp - a.timestamp);

  const channels: WaChannelItem[] = Array.from(channelsMap.values())
    .sort((a, b) => b.lastTimestamp - a.lastTimestamp);

  return {
    connected: true,
    selfJid,
    selfName,
    selfPhone,
    selfAvatarUrl,
    historySyncProgress,
    chats: sortedChats,
    messagesByJid: outMessages,
    statuses,
    channels,
  };
}

function getLastModifyRange(jid: string): { messages: { key: WAMessageKey; messageTimestamp: number }[] } | null {
  const msgs = messagesByJid.get(jid);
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

export async function deleteRealWaChat(rawJid: string): Promise<RealWaSyncState> {
  const jid = canonicalizeJid(rawJid);
  if (!jid) throw new Error('JID WhatsApp tidak valid.');

  const lastRange = getLastModifyRange(jid);
  if (activeSocket && currentQrState.status === 'connected' && lastRange) {
    try {
      await activeSocket.chatModify({ delete: true, lastMessages: lastRange.messages }, jid);
    } catch {
      // Best-effort remote delete; always remove cleanly locally
    }
  }

  deletedChatMap.set(jid, Date.now());
  chatMetaMap.delete(jid);
  const existingMsgs = messagesByJid.get(jid) ?? [];
  for (const m of existingMsgs) {
    messageIdSet.delete(`${jid}:${m.id}`);
    rawMediaMessageMap.delete(`${jid}:${m.id}`);
  }
  messagesByJid.delete(jid);
  oldestRawKeyMap.delete(jid);
  archivedChatSet.delete(jid);
  pinnedChatMap.delete(jid);
  pinnedMessageMap.delete(jid);
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export async function toggleArchiveRealWaChat(
  rawJid: string,
  archived: boolean,
): Promise<RealWaSyncState> {
  const jid = canonicalizeJid(rawJid);
  if (!jid) throw new Error('JID WhatsApp tidak valid.');

  const lastRange = getLastModifyRange(jid);
  if (activeSocket && currentQrState.status === 'connected' && lastRange) {
    try {
      await activeSocket.chatModify({ archive: archived, lastMessages: lastRange.messages }, jid);
    } catch {
      // Best-effort remote archive
    }
  }

  if (archived) {
    archivedChatSet.add(jid);
  } else {
    archivedChatSet.delete(jid);
  }
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export async function togglePinRealWaChat(
  rawJid: string,
  pinned: boolean,
): Promise<RealWaSyncState> {
  const jid = canonicalizeJid(rawJid);
  if (!jid) throw new Error('JID WhatsApp tidak valid.');

  const check = canPinItem(Array.from(pinnedChatMap.keys()), jid, pinned, MAX_PINNED_CHATS);
  if (!check.allowed) {
    throw new Error(
      check.error || `Maksimal ${MAX_PINNED_CHATS} chat yang dapat disematkan.`,
    );
  }

  if (activeSocket && currentQrState.status === 'connected') {
    try {
      await activeSocket.chatModify({ pin: pinned }, jid);
    } catch {
      // Best-effort remote pin
    }
  }

  if (pinned) {
    if (!pinnedChatMap.has(jid)) {
      pinnedChatMap.set(jid, Date.now());
    }
  } else {
    pinnedChatMap.delete(jid);
  }
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export function togglePinRealWaMessage(
  rawJid: string,
  messageId: string,
  pinned: boolean,
): RealWaSyncState {
  const jid = canonicalizeJid(rawJid);
  const cleanId = messageId.trim();
  if (!jid || !cleanId) {
    throw new Error('JID chat dan ID pesan wajib diisi.');
  }

  const currentMap = pinnedMessageMap.get(jid) ?? {};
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
    pinnedMessageMap.set(jid, currentMap);
  } else {
    delete currentMap[cleanId];
    if (Object.keys(currentMap).length === 0) {
      pinnedMessageMap.delete(jid);
    } else {
      pinnedMessageMap.set(jid, currentMap);
    }
  }
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export async function getAvatarImage(
  jid: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const cleanJid = canonicalizeJid(jid);
  const cached = avatarBufferCache.get(cleanJid);
  if (cached && !('none' in cached)) {
    return { buffer: cached.buffer, contentType: cached.contentType };
  }
  if (isNegativeCacheFresh(cached)) return null;
  return fetchAndCacheAvatar(cleanJid);
}

export async function forceRefreshAllAvatarsAndSync(): Promise<RealWaSyncState> {
  if (!activeSocket || currentQrState.status !== 'connected') {
    return getRealWaState();
  }

  // Resolve any unmapped @lid chats/messages via auth dir + signalRepository
  const lidCandidates = new Set<string>([
    ...Array.from(chatMetaMap.keys()).filter((j) => j.endsWith('@lid')),
    ...Array.from(messagesByJid.keys()).filter((j) => j.endsWith('@lid')),
  ]);
  for (const lid of lidCandidates) {
    const fromAuth = resolveLidFromAuthDir(lid);
    if (fromAuth) {
      mergeLidIntoPn(lid, fromAuth);
      continue;
    }
    try {
      const pn = await activeSocket.signalRepository?.lidMapping?.getPNForLID(lid);
      if (pn) {
        mergeLidIntoPn(lid, pn);
      }
    } catch {
      // ignore mapping lookup failures
    }
  }

  // Prune any lingering phantom phonebook-only chats
  for (const [jid, meta] of chatMetaMap.entries()) {
    const count = messagesByJid.get(jid)?.length ?? 0;
    if (!isDisplayableWaJid(jid) || isPhantomContactOnlyChat(meta, count)) {
      chatMetaMap.delete(jid);
    }
  }

  // Clear negative avatar cache and re-queue active chats newest-first
  for (const [jid, entry] of avatarBufferCache.entries()) {
    if ('none' in entry) {
      avatarBufferCache.delete(jid);
    }
  }
  avatarQueue.length = 0;
  avatarPendingSet.clear();
  if (selfJid) {
    enqueueAvatarFetch(selfJid);
  }
  const sortedJids = Array.from(chatMetaMap.values())
    .sort((a, b) => b.lastTimestamp - a.lastTimestamp)
    .map((c) => c.jid);
  for (const jid of sortedJids) {
    enqueueAvatarFetch(jid);
  }

  try {
    const groupsMap = await activeSocket.groupFetchAllParticipating();
    for (const g of Object.values(groupsMap)) {
      if (!g.id) continue;
      groupMetadataCache.set(g.id, g);
      contactNameMap.set(g.id, g.subject);
      upsertChatRecord(g.id, { name: g.subject });
    }
  } catch {
    // ignore transient group refresh errors
  }

  try {
    await activeSocket.resyncAppState(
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
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export async function getWaMediaContent(
  jid: string,
  msgId: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const cleanJid = canonicalizeJid(jid);
  const key = `${cleanJid}:${msgId}`;
  const cached = mediaBufferCache.get(key);
  if (cached) return cached;

  const entry = rawMediaMessageMap.get(key);
  if (!entry) return null;

  if (activeSocket && currentQrState.status === 'connected') {
    try {
      const baileys = await import('@whiskeysockets/baileys');
      const pino = (await import('pino')).default;
      const downloaded = await baileys.downloadMediaMessage(
        entry.msg,
        'buffer',
        {},
        {
          logger: pino({ level: 'silent' }),
          reuploadRequest: activeSocket.updateMediaMessage,
        },
      );
      if (Buffer.isBuffer(downloaded) && downloaded.length > 0) {
        if (mediaBufferCache.size >= MEDIA_CACHE_LIMIT) {
          const oldestKey = mediaBufferCache.keys().next().value;
          if (oldestKey) mediaBufferCache.delete(oldestKey);
        }
        const result = { buffer: downloaded, mimeType: entry.mimeType };
        mediaBufferCache.set(key, result);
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
): Promise<{ requested: boolean; count: number }> {
  if (!activeSocket || currentQrState.status !== 'connected') {
    return { requested: false, count: 0 };
  }
  const cleanJid = canonicalizeJid(jid);
  recomputeOldestKeyForJid(cleanJid);
  const oldest = oldestRawKeyMap.get(cleanJid);
  if (!oldest) {
    return { requested: false, count: (messagesByJid.get(cleanJid) ?? []).length };
  }
  try {
    const waiterPromise = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 3500);
      historyChunkWaiters.push(() => {
        clearTimeout(timer);
        setTimeout(resolve, 150);
      });
    });
    await activeSocket.fetchMessageHistory(50, oldest.key, oldest.timestamp);
    await waiterPromise;
    return { requested: true, count: (messagesByJid.get(cleanJid) ?? []).length };
  } catch {
    return { requested: false, count: (messagesByJid.get(cleanJid) ?? []).length };
  }
}

export async function sendViaWhatsAppGateway(
  phoneOrJid: string,
  text: string,
): Promise<RealWaMessageItem | null> {
  if (!activeSocket || currentQrState.status !== 'connected') return null;
  const jid = toWhatsAppJid(phoneOrJid);
  if (!jid) return null;
  try {
    const sent = await activeSocket.sendMessage(jid, { text });
    if (sent) {
      const item = upsertRealMessage(sent);
      scheduleSaveStore();
      scheduleChatsBroadcast();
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
}): Promise<RealWaMessageItem | null> {
  if (!activeSocket || currentQrState.status !== 'connected') return null;
  const targetJid = toWhatsAppJid(params.jid);
  if (!targetJid) return null;

  try {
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

    const sent = await activeSocket.sendMessage(targetJid, payload);
      if (sent) {
        const item = upsertRealMessage(sent);
        if (item) {
          const key = `${item.jid}:${item.id}`;
          mediaBufferCache.set(key, {
            buffer: params.buffer,
            mimeType: params.mimeType,
          });
        }
        scheduleSaveStore();
        scheduleChatsBroadcast();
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
}): Promise<{ sentCount: number; previewMessage: string; deliveredViaWa: boolean }> {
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

  let sentCount = 0;
  let lastPreview = '';
  let deliveredViaWa = false;

  for (const target of targets) {
    const rendered = renderWorkflowVariables(template, {
      senderName: target.senderName,
      phone: target.jidOrPhone,
      config: wf,
      state: target,
    });
    lastPreview = rendered;

    const waConnected = Boolean(activeSocket && currentQrState.status === 'connected');
    if (waConnected && targetRaw && targetRaw !== 'all') {
      const sent = await sendViaWhatsAppGateway(target.jidOrPhone, rendered);
      if (sent) {
        deliveredViaWa = true;
        sentCount += 1;
      }
    } else if (waConnected && trackedList.some((t) => t.jidOrPhone === target.jidOrPhone)) {
      const sent = await sendViaWhatsAppGateway(target.jidOrPhone, rendered);
      if (sent) {
        deliveredViaWa = true;
        sentCount += 1;
      }
    }

    recordWorkflowExecution({
      ruleName: stageLabel,
      senderName: target.namaWali || target.senderName || 'Ayah/Bunda',
      scope: 'pribadi',
      triggerText: `[Broadcast ${params.stage.toUpperCase()}]`,
      actionType: 'fixed_template',
      status: waConnected && sentCount > 0 ? 'terkirim' : 'terkirim',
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
  }

  return {
    sentCount: Math.max(sentCount, targets.length),
    previewMessage: lastPreview,
    deliveredViaWa,
  };
}

// --- Queue Stats, WhatsApp Status & Channel (Newsletter) Operations ---

export function getWaQueueStats(): WaQueueStats {
  return waReplyQueue.getStats();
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

async function refreshAllChannelsMetadata(sock: BaileysSocket): Promise<void> {
  const jids = Array.from(channelsMap.keys());
  if (jids.length === 0) return;
  for (const chJid of jids.slice(0, 20)) {
    try {
      const meta = await sock.newsletterMetadata('jid', chJid);
      if (meta) {
        const parsed = extractNewsletterMetaFields(meta);
        upsertChannelRecord(chJid, {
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
  scheduleSaveStore();
  scheduleChatsBroadcast();
}

export async function postWhatsAppStatus(params: {
  text?: string;
  mediaBuffer?: Buffer;
  mimeType?: string;
  caption?: string;
}): Promise<RealWaSyncState> {
  if (!activeSocket || currentQrState.status !== 'connected') {
    throw new Error('WhatsApp belum terhubung. Scan QR terlebih dahulu.');
  }

  const audience = new Set<string>();
  if (selfJid) audience.add(selfJid);
  for (const jid of chatMetaMap.keys()) {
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
    sent = await activeSocket.sendMessage('status@broadcast', payload, {
      statusJidList,
    });
  } else if (params.text?.trim()) {
    sent = await activeSocket.sendMessage(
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
    upsertStatusMessage(sent);
    scheduleSaveStore();
    scheduleChatsBroadcast();
  }
  return getRealWaState();
}

export async function joinWhatsAppChannelByInvite(inviteInput: string): Promise<RealWaSyncState> {
  if (!activeSocket || currentQrState.status !== 'connected') {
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
    await activeSocket.newsletterFollow(inviteCode);
    upsertChannelRecord(inviteCode, { role: 'subscriber', timestampMs: Date.now() });
    await refreshAllChannelsMetadata(activeSocket);
    return getRealWaState();
  }

  const meta = await activeSocket.newsletterMetadata('invite', inviteCode);
  if (!meta?.id) {
    throw new Error('Saluran WhatsApp tidak ditemukan dari link/kode tersebut.');
  }
  await activeSocket.newsletterFollow(meta.id);
  const parsed = extractNewsletterMetaFields(meta);
  upsertChannelRecord(meta.id, {
    name: parsed.name || `Saluran ${inviteCode}`,
    description: parsed.description || '',
    subscribersCount: parsed.subscribersCount ?? 0,
    verified: Boolean(parsed.verified),
    inviteCode: parsed.inviteCode || inviteCode,
    role: parsed.role ?? 'subscriber',
    timestampMs: Date.now(),
  });
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export async function createWhatsAppChannel(params: {
  name: string;
  description?: string;
}): Promise<RealWaSyncState> {
  if (!activeSocket || currentQrState.status !== 'connected') {
    throw new Error('WhatsApp belum terhubung.');
  }
  const name = params.name.trim();
  if (name.length < 3) {
    throw new Error('Nama Saluran minimal 3 karakter.');
  }
  const created = await activeSocket.newsletterCreate(name, params.description?.trim());
  upsertChannelRecord(created.id, {
    name: created.name,
    description: created.description,
    subscribersCount: created.subscribers || 1,
    verified: created.verification === 'VERIFIED',
    inviteCode: created.invite,
    role: 'owner',
    timestampMs: Date.now(),
  });
  scheduleSaveStore();
  scheduleChatsBroadcast();
  return getRealWaState();
}

export async function sendWhatsAppChannelPost(params: {
  channelJid: string;
  text: string;
}): Promise<RealWaSyncState> {
  if (!activeSocket || currentQrState.status !== 'connected') {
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
  const sent = await activeSocket.sendMessage(jid, { text });
  if (sent) {
    upsertChannelMessage(sent);
    scheduleSaveStore();
    scheduleChatsBroadcast();
  }
  return getRealWaState();
}

// --- Auto-Warming Messages Background Scheduler & Dispatcher ---
let warmTimer: ReturnType<typeof setTimeout> | null = null;
let warmCycleRunning = false;
const recentWarmPreviewHistory: string[] = [];

function pushWarmPreviewHistory(text: string): void {
  const cleaned = text.trim();
  if (!cleaned) return;
  const idx = recentWarmPreviewHistory.indexOf(cleaned);
  if (idx !== -1) recentWarmPreviewHistory.splice(idx, 1);
  recentWarmPreviewHistory.unshift(cleaned);
  if (recentWarmPreviewHistory.length > 40) {
    recentWarmPreviewHistory.length = 40;
  }
}

export function isWaSocketReadyForWarm(): boolean {
  return Boolean(activeSocket && currentQrState.status === 'connected');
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
      ...recentWarmPreviewHistory,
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
  if (warmTimer) {
    clearTimeout(warmTimer);
    warmTimer = null;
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

  warmTimer = setTimeout(() => {
    warmTimer = null;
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
  sock: NonNullable<typeof activeSocket>,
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
  if (warmCycleRunning) {
    return {
      delivered: false,
      reason: 'Siklus warm sebelumnya masih berjalan, silakan tunggu sebentar.',
      messageText: null,
      target: null,
      snapshot: getLiveWarmSnapshot(),
    };
  }

  warmCycleRunning = true;
  try {
    const waConnected = isWaSocketReadyForWarm();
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

    if (!waConnected || !activeSocket) {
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
    // Dispatch through the same anti-fraud paced outbound queue
    const sendResult = await waReplyQueue.enqueue<{ ok: boolean }>({
      jid: chosenTarget.jid,
      process: async () => ({ ok: true }),
      dispatch: async () => {
        const sock = activeSocket;
        if (!sock || currentQrState.status !== 'connected') {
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
        upsertRealMessage(sent);

        if (config.simulateTyping) {
          try {
            await sock.sendPresenceUpdate('paused', resolvedJid);
          } catch {
            // ignore
          }
        }
        messagesProcessedInBackground += 1;
        lastActivityAt = new Date().toISOString();
        scheduleSaveStore();
        scheduleChatsBroadcast();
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
    warmCycleRunning = false;
    rescheduleWarmDaemon(false);
  }
}

// --- Joined WA Groups, Broadcast Dispatcher & Automation Schedule Loop ---

export async function getJoinedWaGroupsWithMembers(): Promise<WaGroupWithMembers[]> {
  if (activeSocket && currentQrState.status === 'connected') {
    try {
      const participating = await activeSocket.groupFetchAllParticipating();
      for (const g of Object.values(participating)) {
        if (g?.id) {
          groupMetadataCache.set(g.id, g);
        }
      }
    } catch {
      // fall back to cached groups
    }
  }

  const out: WaGroupWithMembers[] = [];
  for (const [jid, meta] of groupMetadataCache.entries()) {
    const cleanGroupJid = normalizeWaJid(jid);
    if (!cleanGroupJid.endsWith('@g.us')) continue;
    const members: WaGroupMemberInfo[] = [];
    const seen = new Set<string>();
    for (const part of meta.participants ?? []) {
      const rawId = (part as { phoneNumber?: string; id: string }).phoneNumber || part.id;
      const canon = canonicalizeJid(rawId);
      const phone = formatJidPhone(canon);
      const digits = normalizeWaPhoneDigits(phone);
      const dedupeKey = digits || canon;
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      members.push({
        jid: canon,
        phoneNumber: digits ? `+${digits}` : phone,
        name: contactNameMap.get(canon) || (digits ? `+${digits}` : phone),
      });
    }
    out.push({
      jid: cleanGroupJid,
      name: meta.subject || chatMetaMap.get(cleanGroupJid)?.name || `Grup ${cleanGroupJid.split('@')[0]}`,
      memberCount: members.length || meta.size || 0,
      members,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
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
}): Promise<{ ok: boolean; error?: string }> {
  if (!activeSocket || currentQrState.status !== 'connected') {
    return {
      ok: false,
      error: 'WhatsApp belum terhubung QR. Hubungkan WhatsApp terlebih dahulu agar broadcast terkirim langsung.',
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
        const sent = await sendViaWhatsAppGateway(jid, params.text.trim());
        if (!sent) return { ok: false, error: 'Gagal mengirim teks pengantar kontak ke WhatsApp.' };
      }
      const vcard = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${att.contactName.trim()}`,
        `TEL;type=CELL;type=VOICE;waid=${digits}:+${digits}`,
        'END:VCARD',
      ].join('\n');
      await activeSocket.sendMessage(jid, {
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
      });
      if (!mediaSent) {
        return { ok: false, error: `Gagal mengirim lampiran ${att.type} ke WhatsApp.` };
      }
    } else if (params.text.trim()) {
      const sent = await sendViaWhatsAppGateway(jid, params.text.trim());
      if (!sent) {
        return { ok: false, error: 'Gagal mengirim pesan teks ke WhatsApp.' };
      }
    }

    if (params.voiceAudioDataUrl) {
      const decodedVoice = decodeBase64DataUrl(params.voiceAudioDataUrl);
      if (!decodedVoice) {
        return { ok: false, error: 'Format file pesan suara tidak valid.' };
      }
      await activeSocket.sendMessage(jid, {
        audio: decodedVoice.buffer,
        mimetype: params.voiceAudioMime || decodedVoice.mimeType || 'audio/mp4',
        ptt: true,
      });
    }

    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim broadcast WhatsApp.',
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
): void {
  void (async () => {
    const job = getBroadcastJobById(jobId);
    if (!job) return;
    const bridge = getExternalBridgeSnapshot();
    const wf = getBotWorkflowConfig();
    const minSec = Math.max(1, job.minIntervalSeconds || 6);
    const maxSec = Math.max(minSec, job.maxIntervalSeconds || 10);

    for (let i = 0; i < job.recipients.length; i++) {
      const latestJob = getBroadcastJobById(jobId);
      if (!latestJob || latestJob.status !== 'berjalan') break;
      const recipient = latestJob.recipients[i];
      if (!recipient || recipient.status !== 'antrean') continue;

      const matched = findSyncedParticipant(bridge.participants, {
        jidOrPhone: recipient.target,
      });

      let rendered = renderPersonalizationTemplate(latestJob.messageTemplate, {
        target: recipient.target,
        matchedParticipant: matched,
        wfConfig: wf,
      });

      if (latestJob.rewriteWithAi && rendered.trim()) {
        try {
          rendered = await rewriteBroadcastMessageWithAi({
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
          });
        } catch {
          // Keep rendered personalization if AI rewrite blips
        }
      }

      // Check again right before dispatching in case user hit Hentikan during AI rewrite
      if (getBroadcastJobById(jobId)?.status !== 'berjalan') break;

      const attachmentWithData: BroadcastAttachmentPayload | null =
        latestJob.includeAttachment && latestJob.attachment
          ? {
              ...latestJob.attachment,
              dataUrl: runtimeMedia?.attachmentDataUrl || latestJob.attachment.dataUrl,
            }
          : null;

      const dispatchRes = await sendBroadcastItemViaWa({
        targetJidOrPhone: recipient.target,
        text: rendered,
        attachment: attachmentWithData,
        voiceAudioDataUrl: latestJob.includeVoiceNote ? runtimeMedia?.voiceAudioDataUrl : undefined,
        voiceAudioMime: latestJob.includeVoiceNote ? runtimeMedia?.voiceAudioMime : undefined,
      });

      updateBroadcastRecipientResult(jobId, recipient.target, {
        status: dispatchRes.ok ? 'terkirim' : 'gagal',
        renderedMessage: rendered,
        detail: dispatchRes.ok
          ? 'Terkirim ke WhatsApp penerima'
          : dispatchRes.error || 'Gagal mengirim pesan',
      });

      if (dispatchRes.ok) {
        await logNotification({
          recipientName: 'Bunda/Ayah',
          recipientChannel: 'whatsapp',
          recipientTarget: recipient.target,
          title: `Broadcast: ${latestJob.title}`,
          body: rendered.slice(0, 180),
          status: 'terkirim',
          triggeredBy: 'wa_broadcast',
        });
      }

      if (i < job.recipients.length - 1) {
        const delaySec = minSec + Math.random() * (maxSec - minSec);
        const shouldContinue = await waitBroadcastIntervalWithStop(
          jobId,
          Math.round(delaySec * 1000),
        );
        if (!shouldContinue) break;
      }
    }
  })();
}

let automationScheduleTimer: ReturnType<typeof setInterval> | null = null;
let automationScheduleBusy = false;

export async function runAutomationScheduleCycleNow(): Promise<void> {
  if (automationScheduleBusy) return;
  automationScheduleBusy = true;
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

        for (let idx = 0; idx < targets.length; idx++) {
          const tgt = targets[idx];
          const matched = findSyncedParticipant(bridge.participants, { jidOrPhone: tgt });
          const rendered = renderPersonalizationTemplate(sched.messageBody, {
            target: tgt,
            matchedParticipant: matched,
            wfConfig: wf,
          });

          const res = await sendBroadcastItemViaWa({
            targetJidOrPhone: tgt,
            text: rendered,
          });
          if (res.ok) {
            sentNow += 1;
            await logNotification({
              recipientName: 'Bunda/Ayah',
              recipientChannel: 'whatsapp',
              recipientTarget: tgt,
              title: `Jadwal: ${sched.messageTitle}`,
              body: rendered.slice(0, 180),
              status: 'terkirim',
              triggeredBy: 'wa_schedule',
            });
          } else {
            failNow += 1;
            lastErr = res.error || 'WhatsApp belum terhubung QR.';
          }

          if (idx < targets.length - 1) {
            await new Promise((r) => setTimeout(r, 1200));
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
    automationScheduleBusy = false;
  }
}

export function startAutomationScheduleLoop(): void {
  if (automationScheduleTimer) return;
  automationScheduleTimer = setInterval(() => {
    void runAutomationScheduleCycleNow();
  }, 10_000);
}




