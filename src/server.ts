import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { isMainThread } from 'node:worker_threads';
import * as XLSX from 'xlsx';
import {
  assessChatAttentionFlag,
  buildComplaintApologyRestructuringReply,
  buildExcelTemplateCsv,
  buildLupaIdSyncedReply,
  buildManualRegistrationsPdfBytes,
  buildManualWaRegistrationConfirmationReply,
  buildOsnContactsVcf,
  deBotifyWhatsAppReply,
  detectPreviousSeasonComplaint,
  ensureViaPersonaFormatting,
  evaluateOutboundDuplicateGuard,
  evaluateSopSpecialTransition,
  findSyncedParticipant,
  formatSyncedDatabaseContextForAi,
  isScheduleInquiryText,
  matchAutomationAutoReply,
  matchWorkflowRule,
  needsLiveCbtCrossCheck,
  parseBroadcastPhoneListCsv,
  parseExternalSyncPayload,
  parseManualWaRegistration,
  parseWhatsAppCommand,
  renderWorkflowVariables,
  sanitizeExamDurationFromReply,
  validateBroadcastPayload,
  validateCompetitionInput,
  validateScoreReportInput,
  type RawLegacyParticipantInput,
} from './app/core/osn-logic';
import {
  buildOfficialOlympiadScheduleSummary,
  normalizeOlympiadScheduleConfig,
  shouldBypassTemplateForGeminiAi,
} from './app/core/osn-schedule-and-finalist';
import { formatBroadcastSenderSummary } from './app/core/wa-multi-session';
import type {
  AiThinkingPreset,
  AutomationAutoReplyMode,
  BroadcastAttachmentPayload,
  BroadcastTargetMode,
  EmojiUsageMode,
  FunnelPhase,
  LegacyFollowUpStatus,
  ManualWaRegistrationStatus,
  OsnBidang,
  OsnStage,
  OutsideHoursMode,
  PersonaLanguage,
  PersonaTone,
  ScheduledRecurrence,
  StageReminderRound,
  SyncedGeneralInfoItem,
  WorkflowActionType,
  WorkflowScope,
  WorkflowTriggerType,
} from './app/core/osn-models';
import {
  addCompetition,
  addLegacyFollowUpImages,
  addStudyMaterial,
  addWarmTargets,
  applyOsnMenuAutomationPreset,
  assignContactLabels,
  broadcastWhatsApp,
  buildMasterCbtExportBundle,
  clearParticipantState,
  clearWarmLogs,
  createBroadcastJob,
  createCustomLabelDefinition,
  createScheduledMessage,
  deleteAutomationRule,
  deleteBroadcastJob,
  deleteBroadcastTemplate,
  deleteLegacyFollowUpImage,
  deleteManualWaRegistration,
  deleteScheduledMessagesBulk,
  deleteSimConversation,
  deleteSyncedInfoItem,
  deleteSyncedParticipant,
  deleteWarmTarget,
  deleteWorkflowRule,
  getAutomationSnapshot,
  getBotConfig,
  getBotWorkflowConfig,
  getBroadcastSnapshot,
  getChatHistoryLearningSnapshotCached,
  getChatHistoryPromptContextForPhone,
  getDashboardSummary,
  getExternalBridgeSnapshot,
  getFinalistClosingFollowUpSnapshot,
  getLabelsSnapshot,
  getManualWaRegistrationsSnapshot,
  getParticipantStateByJid,
  getParticipantStates,
  getRegisteredAutomationSnapshot,
  getUnifiedExternalExportPayload,
  getWaAnalyticsSummarySnapshot,
  getWorkflowExecutionLogs,
  handleBotInteraction,
  importLegacyFollowUpRows,
  incrementAutomationRuleHit,
  logNotification,
  markContactManualWaRegistered,
  markContactNeedsAdminHandling,
  markScheduledMessageResend,
  recomputeAllAutoLabels,
  recordScoreReport,
  refreshChatHistoryLearningSnapshot,
  registerSseClient,
  removeCompetition,
  removeLeadFollowUpRecord,
  resolveLabelContactKey,
  saveBroadcastTemplate,
  setSimChatAttentionFlag,
  stopBroadcastJob,
  syncFinalistClosingFollowUps,
  syncLeadFollowUpsWithCbtDb,
  syncParticipantStateWithDb,
  syncSavedContactsAndRegisteredAutomation,
  toggleArchiveSimConversation,
  toggleAutomationRule,
  toggleLegacyFollowUpImage,
  togglePauseLeadFollowUp,
  togglePauseRegisteredSimulasiFollowUp,
  togglePinBotMessage,
  togglePinSimConversation,
  toggleWarmTarget,
  toggleWorkflowRule,
  trackParticipantInteraction,
  unregisterSseClient,
  updateAutomationConfig,
  updateBotConfig,
  updateBotWorkflowConfig,
  updateExternalBridgeConfig,
  updateFinalistFollowUpAction,
  updateLegacyFollowUpConfig,
  updateLegacyFollowUpContactStatus,
  updateManualWaRegistration,
  upsertAutomationRule,
  upsertManualWaRegistration,
  upsertParticipantStateManual,
  upsertSyncedInfoItems,
  upsertSyncedParticipants,
  upsertWorkflowRule,
} from './db/repository.js';
import { getOrCreateUser } from './db/users.js';
import {
  buildNonSurrenderFallbackReply,
  generateOsnStudyModule,
  rewriteAutomationReplyNaturally,
  solveOsnQueryWithHighThinking,
} from './lib/gemini.js';
import { optionalAuth, requireAuth, type AuthRequest } from './middleware/auth.js';
import {
  generateCbtMasterExportPdfBuffer,
  saveStaticCbtExportPdfCopy,
} from './server/cbt-export-pdf.js';
import {
  crossCheckExternalCbtDataNow,
  handoverAllDataToCbtOsnDashboard,
  syncFromExternalAppNow,
} from './server/external-bridge.js';
import {
  confirmRegisteredParticipantNow,
  createWaSession,
  createWhatsAppChannel,
  deleteRealWaChat,
  disconnectWaGateway,
  dispatchFollowupBroadcast,
  dispatchStageReminderFollowup,
  fetchOlderHistoryForChat,
  forceRefreshAllAvatarsAndSync,
  getAvatarImage,
  getBackgroundDaemonStatus,
  getJoinedWaGroupsWithMembers,
  getLiveLegacyFollowUpSnapshot,
  getLiveSavedOsnContactsSnapshot,
  getLiveWarmSnapshot,
  getRealWaState,
  getWaMediaContent,
  getWaQrState,
  getWaQueueStats,
  getWaSessionsSnapshot,
  isWaSocketReadyForWarm,
  joinWhatsAppChannelByInvite,
  logoutAndDeleteAllWaSessions,
  markRealWaChatRead,
  postWhatsAppStatus,
  previewFinalistClosingFollowUpMessage,
  previewLegacyFollowUpMessage,
  previewWarmMessage,
  refreshWaQrSession,
  removeOrLogoutWaSession,
  renameWaSession,
  requestWaPairingCode,
  rescheduleWarmDaemon,
  resolveLiveBroadcastSenderPool,
  runAutomationScheduleCycleNow,
  runFinalistClosingFollowUpCycleNow,
  runRegisteredAutomationCycleNow,
  saveWarmConfigAndReschedule,
  sendMediaViaWhatsAppGateway,
  sendViaWhatsAppGateway,
  sendWhatsAppChannelPost,
  setRealWaChatFlag,
  startAutomationScheduleLoop,
  startBackgroundBotDaemon,
  startBroadcastExecutionLoop,
  sweepUnansweredChatsNow,
  switchActiveWaSession,
  syncFormattedContactsToWhatsAppNow,
  syncLegacyContactsToWhatsAppBatch,
  toggleArchiveRealWaChat,
  togglePinRealWaChat,
  togglePinRealWaMessage,
  triggerWarmCycle,
} from './server/wa-gateway.js';

const sandboxRecentAutomationOutputsByRule = new Map<string, string[]>();

function extractRequestedSessionId(req: express.Request): string | undefined {
  const q = req.query['sessionId'];
  if (typeof q === 'string' && q.trim()) return q.trim();
  const body = req.body as Record<string, unknown> | undefined;
  if (body && typeof body['sessionId'] === 'string' && body['sessionId'].trim()) {
    return body['sessionId'].trim();
  }
  return undefined;
}

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

let backgroundDaemonsStarted = false;
function ensureBackgroundDaemonsStarted(): void {
  if (backgroundDaemonsStarted) return;
  if (!isMainThread || process.argv.includes('build')) return;
  backgroundDaemonsStarted = true;
  startBackgroundBotDaemon();
  startAutomationScheduleLoop();
}

// Only auto-boot daemons in live `ng serve` (never during `ng build` / SSR route extraction worker threads).
if (
  isMainThread &&
  process.argv.includes('serve') &&
  !process.argv.includes('build')
) {
  const devBootTimer = setTimeout(() => {
    ensureBackgroundDaemonsStarted();
  }, 8000);
  devBootTimer.unref?.();
}

app.use((_req, _res, next) => {
  if (!backgroundDaemonsStarted && isMainThread && !process.argv.includes('build')) {
    const reqBootTimer = setTimeout(() => {
      ensureBackgroundDaemonsStarted();
    }, 50);
    reqBootTimer.unref?.();
  }
  next();
});

app.use(express.json({ limit: '45mb' }));

// CORS terbuka penuh untuk sinkronisasi, scraping & searching dari Dashboard Login CBT OSN (8a591da2-9b17-45c6-8274-ea1d5f924f88 / ujiancbt.ai.studio)
app.use(
  [
    '/api/external-app',
    '/api/osn',
    '/api/sync',
    '/api/bot/labels',
    '/api/bot/automation',
    '/api/bot/broadcasts',
    '/api/bot/cbt-export',
    '/api/bot/chat-learning',
  ],
  (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, x-sync-token, x-api-key, x-app-id, x-requested-with',
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  },
);

// --- OSN Core & Real-Time API ---

app.get('/api/osn/summary', async (_req, res) => {
  try {
    const summary = await getDashboardSummary();
    res.json(summary);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memuat data OSN.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/stream/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  registerSseClient(res);
  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unregisterSseClient(res);
  });
});

app.post('/api/users/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.user?.uid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const user = await getOrCreateUser(
      req.user.uid,
      req.user.email ?? '',
      typeof req.body?.displayName === 'string'
        ? req.body.displayName
        : (req.user['name'] as string | undefined),
    );
    res.json({ user });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal sinkronisasi user.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/scores', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const validation = validateScoreReportInput({
      participantName: body.participantName,
      bidang: body.bidang,
      sessionTitle: body.sessionTitle,
      correctCount: Number(body.correctCount),
      totalCount: Number(body.totalCount),
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const result = await recordScoreReport({
      participantUid:
        req.user?.uid ??
        (typeof body.participantUid === 'string' && body.participantUid
          ? body.participantUid
          : `guest-${body.participantName.toLowerCase().replace(/[^a-z0-9]/g, '-')}`),
      participantName: String(body.participantName).trim(),
      school:
        typeof body.school === 'string' && body.school.trim()
          ? body.school.trim()
          : 'SMA Negeri Indonesia',
      bidang: body.bidang as OsnBidang,
      sessionTitle: String(body.sessionTitle).trim(),
      correctCount: Number(body.correctCount),
      totalCount: Number(body.totalCount),
      streakCount: Number(body.streakCount ?? 1),
      scoreEarned:
        typeof body.scoreEarned === 'number' ? body.scoreEarned : undefined,
      source: body.source ?? 'dashboard_quiz',
    });

    res.status(201).json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan skor.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/config', (_req, res) => {
  res.json({ botConfig: getBotConfig() });
});

app.get('/api/bot/daemon-status', (_req, res) => {
  res.json({ daemon: getBackgroundDaemonStatus() });
});

app.get('/api/bot/analytics', (req, res) => {
  res.json({
    analytics: getWaAnalyticsSummarySnapshot(getWaQueueStats(extractRequestedSessionId(req))),
  });
});

// --- Multi-Session WhatsApp Account Management ---

app.get('/api/bot/wa-sessions', (_req, res) => {
  res.json({ snapshot: getWaSessionsSnapshot() });
});

app.post('/api/bot/wa-sessions', async (req, res) => {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : undefined;
    const switchToNew = req.body?.switchToNew !== false;
    const result = await createWaSession({ label, switchToNew });
    res.status(201).json({
      ...result,
      botConfig: getBotConfig(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal membuat sesi akun WhatsApp baru.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-sessions/:id/switch', async (req, res) => {
  try {
    const id = decodeURIComponent(String(req.params['id'] ?? '')).trim();
    const result = await switchActiveWaSession(id);
    res.json({
      ...result,
      botConfig: getBotConfig(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal berpindah sesi akun WhatsApp.';
    res.status(404).json({ error: msg });
  }
});

app.patch('/api/bot/wa-sessions/:id', (req, res) => {
  try {
    const id = decodeURIComponent(String(req.params['id'] ?? '')).trim();
    const label = String(req.body?.label ?? '').trim();
    const snapshot = renameWaSession(id, label);
    res.json({ snapshot, botConfig: getBotConfig() });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengubah nama akun WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/bot/wa-sessions/:id', async (req, res) => {
  try {
    const id = decodeURIComponent(String(req.params['id'] ?? '')).trim();
    const logoutOnly = req.query['logoutOnly'] === '1';
    const result = await removeOrLogoutWaSession(id, { removeSlot: !logoutOnly });
    res.json({
      ...result,
      botConfig: getBotConfig(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus atau keluar sesi akun WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-sessions/logout-all', async (_req, res) => {
  try {
    const result = await logoutAndDeleteAllWaSessions();
    res.json({
      ...result,
      botConfig: getBotConfig(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal logout dan menghapus seluruh sesi WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/qr', async (req, res) => {
  try {
    const waQr = await getWaQrState(true, extractRequestedSessionId(req));
    res.json({ waQr });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal memuat kode QR WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/qr/refresh', async (req, res) => {
  try {
    const waQr = await refreshWaQrSession(extractRequestedSessionId(req));
    res.json({ waQr });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal memperbarui kode QR WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/pair-code', async (req, res) => {
  try {
    const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
    const waQr = await requestWaPairingCode(phoneNumber, extractRequestedSessionId(req));
    res.json({ waQr });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal membuat kode tautan WhatsApp 8-digit.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/disconnect', async (req, res) => {
  try {
    const waQr = await disconnectWaGateway(extractRequestedSessionId(req));
    res.json({
      botConfig: getBotConfig(),
      waQr,
      snapshot: getWaSessionsSnapshot(),
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal memutuskan tautan WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/wa-state', (req, res) => {
  res.json(getRealWaState(extractRequestedSessionId(req)));
});

app.post('/api/bot/wa-status', async (req, res) => {
  try {
    const body = req.body ?? {};
    const sessionId = extractRequestedSessionId(req);
    const text = typeof body.text === 'string' ? body.text.trim() : undefined;
    const caption = typeof body.caption === 'string' ? body.caption.trim() : undefined;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';

    let mediaBuffer: Buffer | undefined;
    let mimeType: string | undefined;
    if (dataUrl.startsWith('data:')) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const meta = dataUrl.slice(5, commaIdx);
        mimeType = meta.split(';')[0] || 'image/jpeg';
        mediaBuffer = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
      }
    }

    const state = await postWhatsAppStatus({
      text,
      mediaBuffer,
      mimeType,
      caption,
      sessionId,
    });
    res.status(201).json({ state });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim Status WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-channel/join', async (req, res) => {
  try {
    const invite = String(req.body?.invite ?? '').trim();
    const state = await joinWhatsAppChannelByInvite(invite, extractRequestedSessionId(req));
    res.status(201).json({ state });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengikuti Saluran WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-channel/create', async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : undefined;
    const state = await createWhatsAppChannel({
      name,
      description,
      sessionId: extractRequestedSessionId(req),
    });
    res.status(201).json({ state });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal membuat Saluran WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-channel/send', async (req, res) => {
  try {
    const channelJid = String(req.body?.channelJid ?? '').trim();
    const text = String(req.body?.text ?? '').trim();
    const state = await sendWhatsAppChannelPost({
      channelJid,
      text,
      sessionId: extractRequestedSessionId(req),
    });
    res.status(201).json({ state });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim postingan ke Saluran.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/bot/avatar', async (req, res) => {
  const jid = typeof req.query['jid'] === 'string' ? req.query['jid'].trim() : '';
  if (!jid) {
    res.status(400).end();
    return;
  }
  const avatar = await getAvatarImage(jid, extractRequestedSessionId(req));
  if (!avatar) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', avatar.contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(avatar.buffer);
});

app.get('/api/bot/media', async (req, res) => {
  const jid = typeof req.query['jid'] === 'string' ? req.query['jid'].trim() : '';
  const id = typeof req.query['id'] === 'string' ? req.query['id'].trim() : '';
  if (!jid || !id) {
    res.status(400).end();
    return;
  }

  const media = await getWaMediaContent(jid, id, extractRequestedSessionId(req));
  if (!media) {
    res.status(404).end();
    return;
  }

  const total = media.buffer.length;
  res.setHeader('Content-Type', media.mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(total - 1, Number.parseInt(match[2], 10)) : total - 1;
      if (start >= 0 && start <= end && start < total) {
        const chunk = media.buffer.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.send(chunk);
        return;
      }
    }
  }

  res.setHeader('Content-Length', String(total));
  res.send(media.buffer);
});

app.post('/api/bot/wa-sync', async (req, res) => {
  try {
    const state = await forceRefreshAllAvatarsAndSync(extractRequestedSessionId(req));
    res.json({ state });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal menyinkronkan ulang daftar chat & foto profil.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/wa-send', async (req, res) => {
  try {
    const body = req.body ?? {};
    const sessionId = extractRequestedSessionId(req);
    const jid = String(body.jid ?? '').trim();
    const text = String(body.text ?? '').trim();
    if (!jid || !text) {
      res.status(400).json({ error: 'JID dan isi pesan WhatsApp wajib diisi.' });
      return;
    }
    const sent = await sendViaWhatsAppGateway(jid, text, sessionId);
    if (!sent) {
      res.status(503).json({
        error: 'Perangkat WhatsApp belum terhubung melalui scan barcode QR.',
      });
      return;
    }
    res.status(201).json({ sent, state: getRealWaState(sessionId) });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim pesan WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/wa-send-media', async (req, res) => {
  try {
    const body = req.body ?? {};
    const sessionId = extractRequestedSessionId(req);
    const jid = String(body.jid ?? '').trim();
    const dataUrl = String(body.dataUrl ?? '').trim();
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : undefined;
    const caption = typeof body.caption === 'string' ? body.caption.trim() : undefined;

    if (!jid || !dataUrl.startsWith('data:')) {
      res.status(400).json({ error: 'JID dan file media valid wajib diisi.' });
      return;
    }

    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      res.status(400).json({ error: 'Format file media tidak valid.' });
      return;
    }
    const meta = dataUrl.slice(5, commaIdx);
    const mimeType = meta.split(';')[0] || 'application/octet-stream';
    const base64Data = dataUrl.slice(commaIdx + 1);
    const buffer = Buffer.from(base64Data, 'base64');

    const sent = await sendMediaViaWhatsAppGateway({
      jid,
      buffer,
      mimeType,
      fileName,
      caption,
      sessionId,
    });
    if (!sent) {
      res.status(503).json({
        error: 'Perangkat WhatsApp belum terhubung melalui scan barcode QR.',
      });
      return;
    }
    res.status(201).json({ sent, state: getRealWaState(sessionId) });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim media WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/wa-history', async (req, res) => {
  try {
    const body = req.body ?? {};
    const sessionId = extractRequestedSessionId(req);
    const jid = String(body.jid ?? '').trim();
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const result = await fetchOlderHistoryForChat(jid, sessionId);
    res.json({ ...result, state: getRealWaState(sessionId) });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal meminta riwayat pesan lama WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/workflow', (_req, res) => {
  res.json({
    workflow: getBotWorkflowConfig(),
    logs: getWorkflowExecutionLogs(),
    participantStates: getParticipantStates(),
  });
});

app.get('/api/bot/participant-states', (_req, res) => {
  res.json({ states: getParticipantStates() });
});

app.post('/api/bot/participant-states', (req, res) => {
  const body = req.body ?? {};
  const jidOrPhone = String(body.jidOrPhone ?? '').trim();
  if (!jidOrPhone) {
    res.status(400).json({ error: 'Nomor / JID peserta wajib diisi.' });
    return;
  }
  const state = upsertParticipantStateManual({
    jidOrPhone,
    senderName: typeof body.senderName === 'string' ? body.senderName.trim() : undefined,
    namaWali: typeof body.namaWali === 'string' ? body.namaWali.trim() : undefined,
    namaSiswa: typeof body.namaSiswa === 'string' ? body.namaSiswa.trim() : undefined,
    jenjangKelas: typeof body.jenjangKelas === 'string' ? body.jenjangKelas.trim() : undefined,
    idPeserta: typeof body.idPeserta === 'string' ? body.idPeserta.trim().toUpperCase() : undefined,
    phase: (body.phase as FunnelPhase | undefined) ?? undefined,
    failedAttempts:
      typeof body.failedAttempts === 'number' ? Math.max(0, body.failedAttempts) : undefined,
  });
  res.status(201).json({ state, states: getParticipantStates() });
});

app.delete('/api/bot/participant-states/:jid', (req, res) => {
  const jid = decodeURIComponent(String(req.params['jid'] ?? '').trim());
  if (!jid) {
    res.status(400).json({ error: 'JID tidak valid.' });
    return;
  }
  clearParticipantState(jid);
  res.json({ cleared: true, states: getParticipantStates() });
});

app.post('/api/bot/followup-broadcast', async (req, res) => {
  try {
    const body = req.body ?? {};
    const stageRaw = String(body.stage ?? 'h2');
    const stage =
      stageRaw === 'dayh' || stageRaw === 'closing_final' ? stageRaw : 'h2';
    const targetJidOrPhone =
      typeof body.targetJidOrPhone === 'string' ? body.targetJidOrPhone.trim() : undefined;

    const senderSessionIds = Array.isArray(body.senderSessionIds)
      ? body.senderSessionIds.map((id: unknown) => String(id).trim()).filter(Boolean)
      : undefined;

    const result = await dispatchFollowupBroadcast({
      stage,
      targetJidOrPhone,
      senderSessionIds,
    });
    res.status(201).json(result);
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menjalankan broadcast follow-up.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/bot/workflow', (req, res) => {
  const body = req.body ?? {};
  const thinkingLevel = body.thinkingLevel as AiThinkingPreset | undefined;
  const responseStyle = body.responseStyle as
    | 'ringkas'
    | 'terstruktur'
    | 'komunikatif'
    | 'mendalam'
    | undefined;
  const contactFilterMode = body.contactFilterMode as 'all' | 'blacklist' | 'whitelist' | undefined;
  const personaTone = body.personaTone as PersonaTone | undefined;
  const primaryLanguage = body.primaryLanguage as PersonaLanguage | undefined;
  const emojiUsage = body.emojiUsage as EmojiUsageMode | undefined;
  const outsideHoursMode = body.outsideHoursMode as OutsideHoursMode | undefined;

  const updated = updateBotWorkflowConfig({
    sopVersion: 'lkp-prestasi-v12-kb-m1-m5',
    ...(typeof body.botPersonaName === 'string' && body.botPersonaName.trim()
      ? { botPersonaName: body.botPersonaName.trim() }
      : {}),
    ...(typeof body.botRoleTitle === 'string'
      ? { botRoleTitle: body.botRoleTitle.trim() }
      : {}),
    ...(typeof body.organizationName === 'string'
      ? { organizationName: body.organizationName.trim() }
      : {}),
    ...(typeof body.targetAudience === 'string'
      ? { targetAudience: body.targetAudience.trim() }
      : {}),
    ...(typeof body.registrationPortalUrl === 'string' && body.registrationPortalUrl.trim()
      ? { registrationPortalUrl: body.registrationPortalUrl.trim() }
      : {}),
    ...(typeof body.finalRegistrationUrl === 'string' && body.finalRegistrationUrl.trim()
      ? { finalRegistrationUrl: body.finalRegistrationUrl.trim() }
      : {}),
    ...(typeof body.oneStepAtATime === 'boolean' ? { oneStepAtATime: body.oneStepAtATime } : {}),
    ...(typeof body.visualAssistanceEnabled === 'boolean'
      ? { visualAssistanceEnabled: body.visualAssistanceEnabled }
      : {}),
    ...(typeof body.nonHallucinationGuard === 'boolean'
      ? { nonHallucinationGuard: body.nonHallucinationGuard }
      : {}),
    ...(typeof body.frustrationDetectionEnabled === 'boolean'
      ? { frustrationDetectionEnabled: body.frustrationDetectionEnabled }
      : {}),
    ...(typeof body.frustrationThreshold === 'number' && !Number.isNaN(body.frustrationThreshold)
      ? { frustrationThreshold: Math.max(1, Math.min(5, Math.round(body.frustrationThreshold))) }
      : {}),
    ...(typeof body.enableStateTracking === 'boolean'
      ? { enableStateTracking: body.enableStateTracking }
      : {}),
    ...(typeof body.autoFollowupScheduleEnabled === 'boolean'
      ? { autoFollowupScheduleEnabled: body.autoFollowupScheduleEnabled }
      : {}),
    ...(typeof body.autoLeadFollowUpEnabled === 'boolean'
      ? { autoLeadFollowUpEnabled: body.autoLeadFollowUpEnabled }
      : {}),
    ...(Array.isArray(body.leadFollowUpDelaysMinutes)
      ? {
          leadFollowUpDelaysMinutes: body.leadFollowUpDelaysMinutes
            .map((v: unknown) => Math.max(1, Math.min(10080, Math.round(Number(v)))))
            .filter((n: number) => Number.isFinite(n) && n > 0)
            .slice(0, 6),
        }
      : {}),
    ...(typeof body.autoSaveFormattedContactsEnabled === 'boolean'
      ? { autoSaveFormattedContactsEnabled: body.autoSaveFormattedContactsEnabled }
      : {}),
    ...(typeof body.autoRegistrationConfirmEnabled === 'boolean'
      ? { autoRegistrationConfirmEnabled: body.autoRegistrationConfirmEnabled }
      : {}),
    ...(typeof body.autoSimulasiFollowUpEnabled === 'boolean'
      ? { autoSimulasiFollowUpEnabled: body.autoSimulasiFollowUpEnabled }
      : {}),
    ...(Array.isArray(body.simulasiFollowUpDelaysMinutes)
      ? {
          simulasiFollowUpDelaysMinutes: body.simulasiFollowUpDelaysMinutes
            .map((v: unknown) => Math.max(1, Math.min(10080, Math.round(Number(v)))))
            .filter((n: number) => Number.isFinite(n) && n > 0)
            .slice(0, 6),
        }
      : {}),
    ...(typeof body.followupH2Template === 'string'
      ? { followupH2Template: body.followupH2Template.trim() }
      : {}),
    ...(typeof body.followupDayHTemplate === 'string'
      ? { followupDayHTemplate: body.followupDayHTemplate.trim() }
      : {}),
    ...(typeof body.closingFinalTemplate === 'string'
      ? { closingFinalTemplate: body.closingFinalTemplate.trim() }
      : {}),
    ...(personaTone === 'sabar_hangat_humble' ||
    personaTone === 'ramah_edukatif' ||
    personaTone === 'formal_profesional' ||
    personaTone === 'santai_akrab' ||
    personaTone === 'tegas_ringkas'
      ? { personaTone }
      : {}),
    ...(primaryLanguage === 'id' ||
    primaryLanguage === 'en' ||
    primaryLanguage === 'bilingual'
      ? { primaryLanguage }
      : {}),
    ...(emojiUsage === 'tanpa_emoji' ||
    emojiUsage === 'seimbang' ||
    emojiUsage === 'ekspresif'
      ? { emojiUsage }
      : {}),
    ...(typeof body.systemInstruction === 'string' && body.systemInstruction.trim()
      ? { systemInstruction: body.systemInstruction.trim() }
      : {}),
    ...(typeof body.knowledgeBaseContext === 'string'
      ? { knowledgeBaseContext: body.knowledgeBaseContext.trim() }
      : {}),
    ...(typeof body.forbiddenTopics === 'string'
      ? { forbiddenTopics: body.forbiddenTopics.trim() }
      : {}),
    ...(typeof body.fallbackReplyText === 'string'
      ? { fallbackReplyText: body.fallbackReplyText.trim() }
      : {}),
    ...(thinkingLevel === 'LOW' || thinkingLevel === 'MEDIUM' || thinkingLevel === 'HIGH'
      ? { thinkingLevel }
      : {}),
    ...(responseStyle === 'ringkas' ||
    responseStyle === 'terstruktur' ||
    responseStyle === 'komunikatif' ||
    responseStyle === 'mendalam'
      ? { responseStyle }
      : {}),
    ...(typeof body.maxContextMessages === 'number' && !Number.isNaN(body.maxContextMessages)
      ? { maxContextMessages: Math.max(0, Math.min(20, Math.round(body.maxContextMessages))) }
      : {}),
    ...(typeof body.maxReplyChars === 'number' && !Number.isNaN(body.maxReplyChars)
      ? { maxReplyChars: Math.max(120, Math.min(4000, Math.round(body.maxReplyChars))) }
      : {}),
    ...(typeof body.cooldownSecondsPerUser === 'number' &&
    !Number.isNaN(body.cooldownSecondsPerUser)
      ? {
          cooldownSecondsPerUser: Math.max(
            0,
            Math.min(300, Math.round(body.cooldownSecondsPerUser)),
          ),
        }
      : {}),
    ...(typeof body.humanHandoffKeywords === 'string'
      ? { humanHandoffKeywords: body.humanHandoffKeywords.trim() }
      : {}),
    ...(typeof body.sendTypingPresence === 'boolean'
      ? { sendTypingPresence: body.sendTypingPresence }
      : {}),
    ...(typeof body.markMessagesAsRead === 'boolean'
      ? { markMessagesAsRead: body.markMessagesAsRead }
      : {}),
    ...(typeof body.workingHoursEnabled === 'boolean'
      ? { workingHoursEnabled: body.workingHoursEnabled }
      : {}),
    ...(typeof body.workingHoursStart === 'string' && body.workingHoursStart.trim()
      ? { workingHoursStart: body.workingHoursStart.trim() }
      : {}),
    ...(typeof body.workingHoursEnd === 'string' && body.workingHoursEnd.trim()
      ? { workingHoursEnd: body.workingHoursEnd.trim() }
      : {}),
    ...(outsideHoursMode === 'tetap_balas_ai' ||
    outsideHoursMode === 'kirim_pesan_tutup' ||
    outsideHoursMode === 'abaikan'
      ? { outsideHoursMode }
      : {}),
    ...(typeof body.outsideHoursMessage === 'string'
      ? { outsideHoursMessage: body.outsideHoursMessage.trim() }
      : {}),
    ...(typeof body.replyInPrivate === 'boolean' ? { replyInPrivate: body.replyInPrivate } : {}),
    ...(typeof body.replyInGroups === 'boolean' ? { replyInGroups: body.replyInGroups } : {}),
    ...(typeof body.groupTriggerPrefixOnly === 'boolean'
      ? { groupTriggerPrefixOnly: body.groupTriggerPrefixOnly }
      : {}),
    ...(typeof body.groupPrefix === 'string' ? { groupPrefix: body.groupPrefix.trim() } : {}),
    ...(typeof body.analyzeIncomingImages === 'boolean'
      ? { analyzeIncomingImages: body.analyzeIncomingImages }
      : {}),
    ...(typeof body.autoDownloadMediaPreviews === 'boolean'
      ? { autoDownloadMediaPreviews: body.autoDownloadMediaPreviews }
      : {}),
    ...(typeof body.welcomeMessageEnabled === 'boolean'
      ? { welcomeMessageEnabled: body.welcomeMessageEnabled }
      : {}),
    ...(typeof body.welcomeMessageText === 'string'
      ? { welcomeMessageText: body.welcomeMessageText.trim() }
      : {}),
    ...(typeof body.replyDelayMs === 'number' && !Number.isNaN(body.replyDelayMs)
      ? { replyDelayMs: Math.max(0, Math.min(15000, Math.round(body.replyDelayMs))) }
      : {}),
    ...(contactFilterMode === 'all' ||
    contactFilterMode === 'blacklist' ||
    contactFilterMode === 'whitelist'
      ? { contactFilterMode }
      : {}),
    ...(Array.isArray(body.contactFilterList)
      ? {
          contactFilterList: body.contactFilterList
            .map((v: unknown) => String(v).trim())
            .filter(Boolean),
        }
      : {}),
    ...(body.olympiadSchedule && typeof body.olympiadSchedule === 'object'
      ? {
          olympiadSchedule: normalizeOlympiadScheduleConfig(body.olympiadSchedule),
        }
      : {}),
    ...(typeof body.autoFinalistClosingFollowUpEnabled === 'boolean'
      ? { autoFinalistClosingFollowUpEnabled: body.autoFinalistClosingFollowUpEnabled }
      : {}),
    ...(Array.isArray(body.finalistFollowUpDelaysMinutes)
      ? {
          finalistFollowUpDelaysMinutes: body.finalistFollowUpDelaysMinutes
            .map((n: unknown) => Math.max(1, Math.round(Number(n))))
            .filter((n: number) => Number.isFinite(n) && n > 0),
        }
      : {}),
  });

  res.json({
    workflow: updated,
    logs: getWorkflowExecutionLogs(),
    participantStates: getParticipantStates(),
    finalistFollowUps: getFinalistClosingFollowUpSnapshot(),
  });
});

app.get('/api/bot/workflow/finalist-followups', (_req, res) => {
  const dbSnap = getExternalBridgeSnapshot();
  const snapshot = syncFinalistClosingFollowUps(dbSnap.participants);
  res.json({ snapshot });
});

app.post('/api/bot/workflow/finalist-followups/action', async (req, res) => {
  try {
    const body = req.body ?? {};
    const action = String(body.action ?? '').trim();

    if (action === 'preview') {
      const preview = await previewFinalistClosingFollowUpMessage({
        step: typeof body.step === 'number' ? body.step : 1,
        variantOffset: typeof body.variantOffset === 'number' ? body.variantOffset : undefined,
        useAi: typeof body.useAi === 'boolean' ? body.useAi : true,
      });
      res.json({ preview, snapshot: getFinalistClosingFollowUpSnapshot() });
      return;
    }

    if (action === 'run-now') {
      const result = await runFinalistClosingFollowUpCycleNow();
      res.json(result);
      return;
    }

    if (action === 'sync') {
      const dbSnap = getExternalBridgeSnapshot();
      const snapshot = syncFinalistClosingFollowUps(dbSnap.participants);
      recomputeAllAutoLabels();
      res.json({ snapshot });
      return;
    }

    if (action === 'toggle') {
      const enabled = Boolean(body.enabled);
      updateBotWorkflowConfig({ autoFinalistClosingFollowUpEnabled: enabled });
      const dbSnap = getExternalBridgeSnapshot();
      const snapshot = syncFinalistClosingFollowUps(dbSnap.participants);
      res.json({ snapshot, workflow: getBotWorkflowConfig() });
      return;
    }

    if (action === 'pause' || action === 'resume' || action === 'reset') {
      const key = String(body.key ?? '').trim();
      if (!key) {
        res.status(400).json({ error: 'Key peserta finalis wajib diisi.' });
        return;
      }
      const snapshot = updateFinalistFollowUpAction(action, key);
      res.json({ snapshot });
      return;
    }

    res.status(400).json({ error: `Aksi finalist follow-up tidak dikenal: ${action}` });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Gagal memproses aksi follow-up finalis.',
    });
  }
});

app.post('/api/bot/workflow/rules', (req, res) => {
  const body = req.body ?? {};
  const name = String(body.name ?? '').trim();
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama aturan workflow minimal 2 karakter.' });
    return;
  }

  const triggerType = (body.triggerType as WorkflowTriggerType) ?? 'keyword';
  const scope = (body.scope as WorkflowScope) ?? 'all';
  const actionType = (body.actionType as WorkflowActionType) ?? 'ai_reply';

  const updated = upsertWorkflowRule({
    id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined,
    name,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
    triggerType,
    triggerPattern: String(body.triggerPattern ?? ''),
    scope,
    actionType,
    actionPayload: String(body.actionPayload ?? ''),
    delaySeconds: Number(body.delaySeconds ?? 0),
  });

  res.status(201).json({ workflow: updated, logs: getWorkflowExecutionLogs() });
});

app.post('/api/bot/workflow/rules/:id/toggle', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  if (!id) {
    res.status(400).json({ error: 'ID aturan wajib diisi.' });
    return;
  }
  const updated = toggleWorkflowRule(id);
  res.json({ workflow: updated, logs: getWorkflowExecutionLogs() });
});

app.delete('/api/bot/workflow/rules/:id', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  if (!id) {
    res.status(400).json({ error: 'ID aturan wajib diisi.' });
    return;
  }
  const updated = deleteWorkflowRule(id);
  res.json({ workflow: updated, logs: getWorkflowExecutionLogs() });
});

app.post('/api/bot/workflow/test', async (req, res) => {
  try {
    const body = req.body ?? {};
    const text = String(body.text ?? body.message ?? '').trim();
    const isGroup = Boolean(body.isGroup);
    const hasImage = Boolean(body.hasImage);
    const jidOrPhone = String(body.jidOrPhone ?? body.phoneNumber ?? '6281200000001@s.whatsapp.net');
    const senderName = 'Bunda/Ayah';

    const config = getBotWorkflowConfig();
    const tracked = config.enableStateTracking
      ? trackParticipantInteraction(jidOrPhone, 'Bunda/Ayah', text)
      : {
          state: {
            jidOrPhone,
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

    const match = matchWorkflowRule({
      config,
      text,
      isGroup,
      hasImage,
      jidOrPhone,
    });

    if (!match.allowed) {
      res.json({
        allowed: false,
        blockReason: match.blockReason ?? 'Diblokir oleh aturan filter.',
        matchedRule: null,
        replyPreview: null,
        modelUsed: null,
        handoffTriggered: false,
        outsideHoursTriggered: false,
        participantState: tracked.state,
      });
      return;
    }

    let dbSnapshot = getExternalBridgeSnapshot();
    let matchedSyncedParticipant =
      syncParticipantStateWithDb(jidOrPhone, senderName, text, tracked.state) ??
      findSyncedParticipant(dbSnapshot.participants, {
        jidOrPhone,
        idPeserta: tracked.state.idPeserta,
        namaSiswa: tracked.state.namaSiswa,
        text,
      });

    let crossCheckMeta = {
      crossCheckedLive: false,
      sourceUrl: 'https://ujiancbt.ai.studio/',
      checkedAt: dbSnapshot.config.lastSyncAt || new Date().toISOString(),
      latencyMs: 0,
    };

    const askingSchedule = isScheduleInquiryText(text);
    const currentSchedCheck = buildOfficialOlympiadScheduleSummary(
      config.olympiadSchedule,
      dbSnapshot.infoItems,
      crossCheckMeta.sourceUrl,
    );

    if (
      needsLiveCbtCrossCheck(text, Boolean(matchedSyncedParticipant)) ||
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
        latencyMs: checked.latencyMs,
      };
      matchedSyncedParticipant =
        syncParticipantStateWithDb(jidOrPhone, senderName, text, tracked.state) ??
        findSyncedParticipant(dbSnapshot.participants, {
          jidOrPhone,
          idPeserta: tracked.state.idPeserta,
          namaSiswa: tracked.state.namaSiswa,
          text,
        });
    }
    const syncedSched = buildOfficialOlympiadScheduleSummary(
      config.olympiadSchedule,
      dbSnapshot.infoItems,
      crossCheckMeta.sourceUrl,
    );

    if (matchedSyncedParticipant) {
      tracked.state = {
        ...tracked.state,
        namaWali: matchedSyncedParticipant.namaWali || tracked.state.namaWali,
        namaSiswa: matchedSyncedParticipant.namaSiswa || tracked.state.namaSiswa,
        jenjangKelas: matchedSyncedParticipant.jenjangKelas || tracked.state.jenjangKelas,
        idPeserta: matchedSyncedParticipant.idPeserta || tracked.state.idPeserta,
      };
    }

    const specialSop = evaluateSopSpecialTransition({
      text,
      config,
      state: tracked.state,
      newlyDetectedId: tracked.newlyDetectedId,
      isFailureMessage: tracked.isFailureMessage,
    });

    let replyPreview = '';
    let modelUsed: string | null = null;
    const rule = match.matchedRule;
    const lowerText = text.toLowerCase();
    const isSyncedIdLookupIntent =
      Boolean(matchedSyncedParticipant) &&
      (rule?.id === 'sop-faq-lupa-id' ||
        lowerText.includes('lupa id') ||
        lowerText.includes('cek id') ||
        lowerText.includes('cek status') ||
        lowerText.includes('status peserta') ||
        lowerText.includes('status simulasi'));

    const automationSnap = getAutomationSnapshot();
    const contactDigits = jidOrPhone.replace(/\D/g, '');
    const matchedLabelRec = getLabelsSnapshot().contacts.find(
      (c) =>
        c.jid === jidOrPhone ||
        c.key === jidOrPhone ||
        (contactDigits && c.phoneDigits === contactDigits),
    );
    const automationMatch = !isGroup
      ? matchAutomationAutoReply({
          text,
          enabled: automationSnap.autoReplyEnabled,
          mode: automationSnap.autoReplyMode,
          autoReplyAllTemplate: automationSnap.autoReplyAllTemplate,
          rules: automationSnap.rules,
          contactLabels: matchedLabelRec?.labels ?? [],
        })
      : { matched: false, replyText: '', rule: null };

    const isUnregisteredLead = !isGroup && !matchedSyncedParticipant;
    const isNewLead =
      typeof body.isNewLead === 'boolean' ? body.isNewLead : isUnregisteredLead;

    const complaintCheck =
      !isGroup && text.trim() ? detectPreviousSeasonComplaint(text) : null;
    const manualReg = !isGroup && text.trim() ? parseManualWaRegistration(text) : null;
    let updatedAutoLabels = matchedLabelRec?.labels ?? [];

    if (complaintCheck?.isComplaint && !isGroup) {
      const updatedSnap = markContactNeedsAdminHandling({
        jidOrPhone,
        phoneNumber: jidOrPhone,
        reason: complaintCheck.summaryReason,
      });
      const updatedRec = updatedSnap.contacts.find(
        (c) =>
          c.jid === jidOrPhone ||
          c.key === jidOrPhone ||
          (contactDigits && c.phoneDigits === contactDigits),
      );
      if (updatedRec) {
        updatedAutoLabels = updatedRec.labels;
        tracked.state = getParticipantStateByJid(jidOrPhone) || tracked.state;
      }
    } else if (manualReg?.isManualRegistration && !isGroup) {
      const updatedSnap = markContactManualWaRegistered({
        jidOrPhone,
        phoneNumber: jidOrPhone,
        manualReg,
      });
      const updatedRec = updatedSnap.contacts.find(
        (c) =>
          c.jid === jidOrPhone ||
          c.key === jidOrPhone ||
          (contactDigits && c.phoneDigits === contactDigits),
      );
      if (updatedRec) {
        updatedAutoLabels = updatedRec.labels;
        tracked.state = getParticipantStateByJid(jidOrPhone) || tracked.state;
      }
    }

    let thinkingMode: 'fast' | 'deep' | null = null;
    let thinkingReason: string | null = null;
    let aiStatusTag: { color: 'none' | 'yellow' | 'red'; reason: string } | null = null;
    let aiFailed = false;
    const personaName = config.botPersonaName || 'Naura';

    const bypassAutoCheck = automationMatch.matched
      ? shouldBypassTemplateForGeminiAi({
          text,
          hasImage,
          matchedRuleMatchMode: automationMatch.rule?.matchMode ?? null,
          matchedRuleKeywords: automationMatch.rule?.keywords ?? null,
          isReplyAllMode: !automationMatch.rule,
        })
      : { bypassTemplate: false, reason: '' };
    const bypassWfTemplateCheck =
      rule?.actionType === 'fixed_template'
        ? shouldBypassTemplateForGeminiAi({
            text,
            hasImage,
            matchedRuleMatchMode: (rule.triggerType as string) === 'exact' ? 'exact' : 'contains',
            matchedRuleKeywords: rule.triggerPattern,
          })
        : { bypassTemplate: false, reason: '' };
    const bypassedTemplateForAi =
      (automationMatch.matched && bypassAutoCheck.bypassTemplate) ||
      (rule?.actionType === 'fixed_template' && bypassWfTemplateCheck.bypassTemplate);

    if (complaintCheck?.isComplaint && !isGroup) {
      replyPreview = buildComplaintApologyRestructuringReply({
        category: complaintCheck.category,
        personaName,
      });
      modelUsed = 'Komplain Lead Lama -> BUTUH PENANGANAN ADMIN';
    } else if (match.handoffTriggered) {
      const org = config.organizationName || 'Tim Pusat LKP Prestasi Nusantara';
      replyPreview = `Terima kasih banyak sudah menghubungi kami ya Ayah/Bunda 🙏☺️. Permintaan Ayah/Bunda langsung ${personaName} teruskan ke tim pusat ${org} agar segera dibantu lebih lanjut ya.`;
      modelUsed = 'Eskalasi Human Handoff';
    } else if (match.outsideHoursTriggered) {
      replyPreview = renderWorkflowVariables(
        config.outsideHoursMessage ||
          `Layanan admin aktif pukul ${config.workingHoursStart}–${config.workingHoursEnd} WIB.`,
        { senderName: 'Bunda/Ayah', phone: jidOrPhone, config, state: tracked.state },
      );
      modelUsed = 'Balasan Luar Jam Operasional';
    } else if (manualReg?.isManualRegistration) {
      replyPreview = buildManualWaRegistrationConfirmationReply(manualReg, {
        isNewLead,
        portalUrl: config.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
        personaName,
      });
      modelUsed = 'Konfirmasi & Auto-Label DAFTAR MANUAL WA';
    } else if (isSyncedIdLookupIntent && matchedSyncedParticipant) {
      replyPreview = buildLupaIdSyncedReply(matchedSyncedParticipant, personaName);
      modelUsed = 'Cross-Check Live CBT OSN (https://ujiancbt.ai.studio/)';
    } else if (
      automationMatch.matched &&
      automationMatch.replyText &&
      !bypassAutoCheck.bypassTemplate
    ) {
      let baseRendered = renderWorkflowVariables(automationMatch.replyText, {
        senderName: 'Bunda/Ayah',
        phone: jidOrPhone,
        config,
        state: tracked.state,
      });
      if (askingSchedule && syncedSched.hasSyncedDates) {
        baseRendered = `${syncedSched.formattedBlock}\n\n${baseRendered}`;
      }
      const ruleIdKey = automationMatch.rule?.id || 'automation-reply-all';
      const recentList = sandboxRecentAutomationOutputsByRule.get(ruleIdKey) ?? [];
      const humanized = await rewriteAutomationReplyNaturally({
        baseReply: baseRendered,
        phoneOrJid: jidOrPhone,
        ruleId: ruleIdKey,
        inboundText: text,
        recentRuleOutputs: recentList,
        personaName,
        isNewLead,
        kind: 'automation',
      });
      replyPreview = humanized.text;
      recentList.push(replyPreview);
      if (recentList.length > 20) recentList.splice(0, recentList.length - 20);
      sandboxRecentAutomationOutputsByRule.set(ruleIdKey, recentList);
      if (automationMatch.rule) {
        incrementAutomationRuleHit(automationMatch.rule.id);
      }
      modelUsed = automationMatch.rule
        ? `Automation Auto Reply Unik (${automationMatch.rule.menuTitle || automationMatch.rule.id})`
        : 'Automation Auto Reply Unik (Reply All)';
    } else if (specialSop?.triggered) {
      let baseRendered = renderWorkflowVariables(specialSop.replyTemplate, {
        senderName: 'Bunda/Ayah',
        phone: jidOrPhone,
        config,
        state: tracked.state,
      });
      if (askingSchedule && syncedSched.hasSyncedDates) {
        baseRendered = `${syncedSched.formattedBlock}\n\n${baseRendered}`;
      }
      const ruleIdKey = `special-sop:${specialSop.ruleName}`;
      const recentList = sandboxRecentAutomationOutputsByRule.get(ruleIdKey) ?? [];
      const humanized = await rewriteAutomationReplyNaturally({
        baseReply: baseRendered,
        phoneOrJid: jidOrPhone,
        ruleId: ruleIdKey,
        inboundText: text,
        recentRuleOutputs: recentList,
        personaName,
        isNewLead,
        kind: 'automation',
      });
      replyPreview = humanized.text;
      recentList.push(replyPreview);
      if (recentList.length > 20) recentList.splice(0, recentList.length - 20);
      sandboxRecentAutomationOutputsByRule.set(ruleIdKey, recentList);
      modelUsed = specialSop.ruleName;
    } else if (
      rule?.actionType === 'fixed_template' &&
      !bypassWfTemplateCheck.bypassTemplate &&
      (rule.id !== 'sop-faq-lupa-id' || matchedSyncedParticipant)
    ) {
      let baseRendered = renderWorkflowVariables(rule.actionPayload || config.welcomeMessageText, {
        senderName: 'Bunda/Ayah',
        phone: jidOrPhone,
        config,
        state: tracked.state,
      });
      if (askingSchedule && syncedSched.hasSyncedDates) {
        baseRendered = `${syncedSched.formattedBlock}\n\n${baseRendered}`;
      }
      const ruleIdKey = `wf-template:${rule.id}`;
      const recentList = sandboxRecentAutomationOutputsByRule.get(ruleIdKey) ?? [];
      const humanized = await rewriteAutomationReplyNaturally({
        baseReply: baseRendered,
        phoneOrJid: jidOrPhone,
        ruleId: ruleIdKey,
        inboundText: text,
        recentRuleOutputs: recentList,
        personaName,
        isNewLead,
        kind: 'automation',
      });
      replyPreview = humanized.text;
      recentList.push(replyPreview);
      if (recentList.length > 20) recentList.splice(0, recentList.length - 20);
      sandboxRecentAutomationOutputsByRule.set(ruleIdKey, recentList);
      modelUsed = 'Template SOP Workflow (Unik)';
    } else if (rule?.actionType === 'command_route') {
      const parsed = parseWhatsAppCommand(text);
      const sim = await handleBotInteraction({
        participantUid: 'sandbox-tester',
        participantName: 'Bunda/Ayah',
        school: 'Sandbox Workflow',
        phoneNumber: jidOrPhone,
        bidang: parsed.detectedBidang ?? 'Matematika',
        messageText: text || '/bantuan',
        mode: 'participant',
      });
      replyPreview = sim.botMessage?.messageText ?? 'Perintah berhasil diproses.';
      modelUsed = `OSN Command Router (${parsed.commandType})`;
    } else {
      const cleanQuery =
        config.groupPrefix && text.toLowerCase().startsWith(config.groupPrefix.toLowerCase())
          ? text.slice(config.groupPrefix.length).trim()
          : text;
      const recentBotRepliesBody = Array.isArray(body.recentBotReplies)
        ? body.recentBotReplies.filter((x: unknown): x is string => typeof x === 'string')
        : [];
      const chatMemoryCtx = getChatHistoryPromptContextForPhone(jidOrPhone);
      try {
        const aiRes = await solveOsnQueryWithHighThinking({
          bidang: 'Matematika & Sains OSN',
          query:
            cleanQuery ||
            (hasImage ? 'Analisis screenshot/gambar yang diunggah Bunda/Ayah pada uji sandbox.' : 'Halo'),
          contextHint: `Simulasi Sandbox Sapaan Wajib: Ayah/Bunda (${isGroup ? 'Grup' : 'Pribadi'})`,
          systemInstructionOverride: config.systemInstruction,
          thinkingLevel: config.thinkingLevel,
          responseStyle: config.responseStyle,
          rulePromptSuffix: bypassedTemplateForAi ? undefined : rule?.actionPayload,
          botPersonaName: personaName,
          botRoleTitle: config.botRoleTitle,
          organizationName: config.organizationName,
          targetAudience: config.targetAudience,
          registrationPortalUrl: config.registrationPortalUrl,
          oneStepAtATime: config.oneStepAtATime,
          visualAssistanceEnabled: config.visualAssistanceEnabled,
          nonHallucinationGuard: config.nonHallucinationGuard,
          frustrationDetectionEnabled: config.frustrationDetectionEnabled,
          participantState: tracked.state,
          personaTone: config.personaTone,
          primaryLanguage: config.primaryLanguage,
          emojiUsage: config.emojiUsage,
          knowledgeBaseContext: config.knowledgeBaseContext,
          forbiddenTopics: config.forbiddenTopics,
          maxReplyChars: config.maxReplyChars,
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
          recentBotReplies: recentBotRepliesBody,
          bypassedTemplate: bypassedTemplateForAi,
        });
        replyPreview = sanitizeExamDurationFromReply(aiRes.answer);
        modelUsed = aiRes.modelUsed;
        thinkingMode = aiRes.thinkingMode;
        thinkingReason = aiRes.thinkingReason;
        aiStatusTag = aiRes.aiStatusTag;
      } catch {
        aiFailed = true;
        const matchedSummary = matchedSyncedParticipant
          ? `• *Nama*: ${matchedSyncedParticipant.namaSiswa} (${matchedSyncedParticipant.jenjangKelas})\n• *Token / ID*: *${matchedSyncedParticipant.idPeserta}*\n• *Status*: ${matchedSyncedParticipant.statusPendaftaran} · ${matchedSyncedParticipant.statusSimulasi}`
          : null;
        replyPreview = buildNonSurrenderFallbackReply({
          query: cleanQuery || text,
          senderName: 'Bunda/Ayah',
          portalUrl: config.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
          matchedParticipantSummary: matchedSummary,
          isUnregisteredLead,
          isNewLead,
          personaName,
          recentBotReplies: recentBotRepliesBody,
          syncedScheduleBlock: syncedSched.hasSyncedDates ? syncedSched.formattedBlock : undefined,
        });
        modelUsed = 'Respon Cepat Solutif Tervalidasi CBT OSN';
      }
    }

    replyPreview = deBotifyWhatsAppReply(
      ensureViaPersonaFormatting(replyPreview, {
        isNewLead,
        personaName,
        seed: `${jidOrPhone}:${text}`,
      }),
      personaName,
    );

    const attentionFlag = !isGroup
      ? assessChatAttentionFlag({
          inboundText: text,
          hasImage,
          aiStatusTag,
          aiFailed,
        })
      : null;

    const recentBotForGuard = Array.isArray(body.recentBotReplies)
      ? body.recentBotReplies
          .filter((x: unknown): x is string => typeof x === 'string')
          .map((t: string) => ({ text: t, timestampMs: Date.now() - 10_000 }))
      : [];
    const duplicateGuard = evaluateOutboundDuplicateGuard({
      candidateText: replyPreview,
      recentBotReplies: recentBotForGuard,
      nowMs: Date.now(),
      minBurstGapMs: 0,
      similarityThreshold: 0.74,
    });

    res.json({
      allowed: true,
      blockReason: null,
      matchedRule: rule,
      replyPreview,
      modelUsed,
      thinkingMode,
      thinkingReason,
      attentionFlag,
      duplicateGuard,
      syncedSchedule: syncedSched,
      handoffTriggered: Boolean(match.handoffTriggered),
      outsideHoursTriggered: Boolean(match.outsideHoursTriggered),
      isUnregisteredLead,
      manualRegistrationDetected: Boolean(manualReg?.isManualRegistration),
      autoLabels: updatedAutoLabels,
      participantState: tracked.state,
      crossCheckedLive: crossCheckMeta.crossCheckedLive,
      crossCheckSource: crossCheckMeta.sourceUrl,
      crossCheckLatencyMs: crossCheckMeta.latencyMs,
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menjalankan simulasi workflow.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/workflow/lead-followups', (_req, res) => {
  const bridge = getExternalBridgeSnapshot();
  const snapshot = syncLeadFollowUpsWithCbtDb(bridge.participants);
  res.json({ snapshot });
});

app.post('/api/bot/workflow/lead-followups/action', (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    const action = String(req.body?.action ?? '').trim();
    if (!jid) {
      res.status(400).json({ error: 'JID kontak lead wajib diisi.' });
      return;
    }
    if (action === 'pause') {
      res.json({ snapshot: togglePauseLeadFollowUp(jid, true) });
      return;
    }
    if (action === 'resume') {
      res.json({ snapshot: togglePauseLeadFollowUp(jid, false) });
      return;
    }
    if (action === 'remove') {
      res.json({ snapshot: removeLeadFollowUpRecord(jid) });
      return;
    }
    res.status(400).json({ error: 'Aksi follow-up tidak dikenal.' });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memperbarui status follow-up lead.';
    res.status(400).json({ error: msg });
  }
});

// --- Stage Reminder Follow-Up Buttons, Auto-Save Contacts (Format Resmi), Auto Confirmation & Belum Simulasi ---

app.get('/api/bot/contacts/saved', (_req, res) => {
  const bridge = getExternalBridgeSnapshot();
  syncSavedContactsAndRegisteredAutomation(bridge.participants);
  res.json({ snapshot: getLiveSavedOsnContactsSnapshot() });
});

app.post('/api/bot/contacts/sync-now', async (_req, res) => {
  try {
    const snapshot = await syncFormattedContactsToWhatsAppNow(40);
    res.json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyinkronkan kontak terformat.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/contacts/export.vcf', (_req, res) => {
  const bridge = getExternalBridgeSnapshot();
  syncSavedContactsAndRegisteredAutomation(bridge.participants);
  const snapshot = getLiveSavedOsnContactsSnapshot();
  const vcf = buildOsnContactsVcf(snapshot.contacts);
  res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="kontak-peserta-osn-terformat.vcf"',
  );
  res.send(vcf);
});

app.get('/api/bot/workflow/registered-automation', (_req, res) => {
  const bridge = getExternalBridgeSnapshot();
  syncSavedContactsAndRegisteredAutomation(bridge.participants);
  res.json({
    snapshot: getRegisteredAutomationSnapshot(),
    contactsSnapshot: getLiveSavedOsnContactsSnapshot(),
  });
});

app.post('/api/bot/workflow/registered-automation/action', async (req, res) => {
  try {
    const action = String(req.body?.action ?? '').trim();
    const key = String(req.body?.key ?? '').trim();

    if (action === 'run-now') {
      const result = await runRegisteredAutomationCycleNow();
      res.json({
        snapshot: result.automationSnapshot,
        contactsSnapshot: result.contactsSnapshot,
      });
      return;
    }

    if (!key) {
      res.status(400).json({ error: 'Kunci peserta wajib diisi.' });
      return;
    }

    if (action === 'confirm-one') {
      const snapshot = await confirmRegisteredParticipantNow(key);
      res.json({ snapshot, contactsSnapshot: getLiveSavedOsnContactsSnapshot() });
      return;
    }

    if (action === 'pause-simulasi') {
      const snapshot = togglePauseRegisteredSimulasiFollowUp(key, true);
      res.json({ snapshot, contactsSnapshot: getLiveSavedOsnContactsSnapshot() });
      return;
    }

    if (action === 'resume-simulasi') {
      const snapshot = togglePauseRegisteredSimulasiFollowUp(key, false);
      res.json({ snapshot, contactsSnapshot: getLiveSavedOsnContactsSnapshot() });
      return;
    }

    res.status(400).json({ error: 'Aksi otomatisasi peserta tidak dikenal.' });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menjalankan aksi otomatisasi peserta.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/workflow/stage-followup', async (req, res) => {
  try {
    const rawStage = String(req.body?.stage ?? '').trim().toLowerCase();
    const stage: StageReminderRound | null =
      rawStage === 'simulasi' || rawStage === 'penyisihan' || rawStage === 'final'
        ? rawStage
        : null;
    if (!stage) {
      res.status(400).json({ error: 'Tahap pengingat harus simulasi, penyisihan, atau final.' });
      return;
    }
    const dryRun = Boolean(req.body?.dryRun);
    const result = await dispatchStageReminderFollowup({
      stage,
      dryRun,
      sessionId: extractRequestedSessionId(req),
    });
    res.json({ result });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal memproses pengingat tahap OSN.';
    res.status(500).json({ error: msg });
  }
});

// --- Chat & Message Controls: Read, Delete Chat, Archive Chat, Pin Chat/Message (Max 5) ---
app.post('/api/bot/wa-chats/read', async (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const realWa = await markRealWaChatRead(jid, extractRequestedSessionId(req));
    res.json({ realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menandai chat terbaca.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-chats/pin', async (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    const pinned = Boolean(req.body?.pinned ?? true);
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const realWa = await togglePinRealWaChat(jid, pinned, extractRequestedSessionId(req));
    res.json({ realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyematkan chat WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-chats/flag', (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    const rawColor = String(req.body?.color ?? 'none').trim().toLowerCase();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const flagPayload =
      rawColor === 'yellow' || rawColor === 'red'
        ? { color: rawColor as 'yellow' | 'red', reason }
        : null;
    const realWa = setRealWaChatFlag(jid, flagPayload, extractRequestedSessionId(req));
    res.json({ realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memperbarui tanda perhatian chat.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-chats/reply-unanswered', async (req, res) => {
  try {
    const dryRun = Boolean(req.body?.dryRun ?? false);
    const maxChatsRaw = Number(req.body?.maxChats ?? 5);
    const maxChats = Number.isFinite(maxChatsRaw) ? Math.max(1, Math.min(12, maxChatsRaw)) : 5;
    const result = await sweepUnansweredChatsNow({
      sessionId: extractRequestedSessionId(req),
      maxChats,
      dryRun,
    });
    res.json(result);
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal memproses chat yang belum dibalas.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-chats/archive', async (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    const archived = Boolean(req.body?.archived ?? true);
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const realWa = await toggleArchiveRealWaChat(jid, archived, extractRequestedSessionId(req));
    res.json({ realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengarsipkan chat WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-chats/delete', async (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const realWa = await deleteRealWaChat(jid, extractRequestedSessionId(req));
    res.json({ deleted: true, jid, realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus chat WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/bot/wa-chats/:jid', async (req, res) => {
  try {
    const jid = decodeURIComponent(String(req.params['jid'] ?? '')).trim();
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const realWa = await deleteRealWaChat(jid, extractRequestedSessionId(req));
    res.json({ deleted: true, jid, realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus chat WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/wa-messages/pin', (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    const messageId = String(req.body?.messageId ?? '').trim();
    const pinned = Boolean(req.body?.pinned ?? true);
    if (!jid || !messageId) {
      res.status(400).json({ error: 'JID chat dan ID pesan wajib diisi.' });
      return;
    }
    const realWa = togglePinRealWaMessage(jid, messageId, pinned, extractRequestedSessionId(req));
    res.json({ realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyematkan pesan WhatsApp.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/sim-chats/pin', (req, res) => {
  try {
    const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
    const pinned = Boolean(req.body?.pinned ?? true);
    if (!phoneNumber) {
      res.status(400).json({ error: 'Nomor chat wajib diisi.' });
      return;
    }
    const simChatMeta = togglePinSimConversation(phoneNumber, pinned);
    res.json({ simChatMeta });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyematkan chat simulasi.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/sim-chats/flag', (req, res) => {
  try {
    const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
    const rawColor = String(req.body?.color ?? 'none').trim().toLowerCase();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;
    if (!phoneNumber) {
      res.status(400).json({ error: 'Nomor chat wajib diisi.' });
      return;
    }
    const flagPayload =
      rawColor === 'yellow' || rawColor === 'red'
        ? {
            color: rawColor as 'yellow' | 'red',
            reason:
              reason ||
              (rawColor === 'red'
                ? 'Ditandai merah secara manual oleh admin'
                : 'Ditandai kuning secara manual oleh admin'),
            detectedAt: new Date().toISOString(),
            source: 'manual' as const,
          }
        : null;
    const simChatMeta = setSimChatAttentionFlag(phoneNumber, flagPayload);
    res.json({ simChatMeta });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal memperbarui tanda perhatian chat simulasi.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/sim-chats/archive', (req, res) => {
  try {
    const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
    const archived = Boolean(req.body?.archived ?? true);
    if (!phoneNumber) {
      res.status(400).json({ error: 'Nomor chat wajib diisi.' });
      return;
    }
    const simChatMeta = toggleArchiveSimConversation(phoneNumber, archived);
    res.json({ simChatMeta });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengarsipkan chat simulasi.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/sim-chats/delete', async (req, res) => {
  try {
    const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
    if (!phoneNumber) {
      res.status(400).json({ error: 'Nomor chat wajib diisi.' });
      return;
    }
    const simChatMeta = await deleteSimConversation(phoneNumber);
    res.json({ deleted: true, phoneNumber, simChatMeta });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus chat simulasi.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/sim-messages/pin', (req, res) => {
  try {
    const phoneNumber = String(req.body?.phoneNumber ?? '').trim();
    const messageId = Number(req.body?.messageId);
    const pinned = Boolean(req.body?.pinned ?? true);
    if (!phoneNumber || !Number.isFinite(messageId)) {
      res.status(400).json({ error: 'Nomor chat dan ID pesan wajib diisi.' });
      return;
    }
    const simChatMeta = togglePinBotMessage(phoneNumber, messageId, pinned);
    res.json({ simChatMeta });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyematkan pesan simulasi.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/bot/config', (req, res) => {
  const body = req.body ?? {};
  const updated = updateBotConfig({
    ...(typeof body.botName === 'string' && body.botName.trim()
      ? { botName: body.botName.trim() }
      : {}),
    ...(typeof body.botPhoneNumber === 'string' && body.botPhoneNumber.trim()
      ? { botPhoneNumber: body.botPhoneNumber.trim() }
      : {}),
    ...(typeof body.gatewayConnected === 'boolean'
      ? { gatewayConnected: body.gatewayConnected }
      : {}),
    ...(typeof body.autoReplyEnabled === 'boolean'
      ? { autoReplyEnabled: body.autoReplyEnabled }
      : {}),
    ...(typeof body.autoNotifySchedule === 'boolean'
      ? { autoNotifySchedule: body.autoNotifySchedule }
      : {}),
    ...(typeof body.dailyDigestTime === 'string' && body.dailyDigestTime.trim()
      ? { dailyDigestTime: body.dailyDigestTime.trim() }
      : {}),
  });
  res.json({ botConfig: updated });
});

app.post('/api/bot/broadcast', async (req, res) => {
  try {
    const body = req.body ?? {};
    const title = String(body.title ?? '').trim();
    const messageText = String(body.messageText ?? '').trim();
    if (!title || !messageText) {
      res.status(400).json({ error: 'Judul dan pesan broadcast wajib diisi.' });
      return;
    }
    const result = await broadcastWhatsApp({
      title,
      messageText,
      bidang: (body.bidang as OsnBidang) ?? 'Matematika',
    });
    res.status(201).json(result);
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim broadcast WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/message', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const messageText = String(body.messageText ?? '').trim();
    if (!messageText) {
      res.status(400).json({ error: 'Pesan WhatsApp Bot tidak boleh kosong.' });
      return;
    }

    const result = await handleBotInteraction({
      participantUid: req.user?.uid ?? String(body.participantUid ?? 'demo-peserta'),
      participantName: String(body.participantName ?? 'Peserta OSN'),
      school: String(body.school ?? 'SMA Negeri 1'),
      phoneNumber: String(body.phoneNumber ?? '+62812-3456-7890'),
      bidang: (body.bidang as OsnBidang) ?? 'Matematika',
      messageText,
      activeQuestionId:
        typeof body.activeQuestionId === 'number'
          ? body.activeQuestionId
          : undefined,
      currentStreak:
        typeof body.currentStreak === 'number' ? body.currentStreak : 0,
      mode: body.mode === 'admin_reply' ? 'admin_reply' : 'participant',
    });

    if (body.mode === 'admin_reply' && result.botMessage) {
      void sendViaWhatsAppGateway(
        String(body.phoneNumber ?? ''),
        result.botMessage.messageText,
      );
    }

    res.json(result);
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Bot WhatsApp gagal memproses pesan.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/competitions', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const validation = validateCompetitionInput({
      title: body.title,
      eventDate: body.eventDate,
      location: body.location,
    });
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const competition = await addCompetition({
      title: String(body.title).trim(),
      bidang: (body.bidang as OsnBidang | 'Semua Bidang') ?? 'Semua Bidang',
      stage: (body.stage as OsnStage) ?? 'OSN-K',
      eventDate: String(body.eventDate).trim(),
      location: String(body.location).trim(),
      status: body.status ?? 'Terjadwal',
      notifyWhatsapp: Boolean(body.notifyWhatsapp ?? true),
      notifyEmail: Boolean(body.notifyEmail ?? true),
      createdByUid: req.user?.uid ?? 'system',
    });

    res.status(201).json({ competition });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal membuat jadwal kompetisi.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/competitions/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID jadwal tidak valid.' });
      return;
    }
    await removeCompetition(id);
    res.json({ deleted: true, id });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menghapus jadwal.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/materials/generate', async (req, res) => {
  try {
    const body = req.body ?? {};
    const bidang = (body.bidang as OsnBidang) ?? 'Matematika';
    const level = (body.level as OsnStage) ?? 'OSN-P';
    const topic = String(body.topic ?? '').trim();
    if (topic.length < 3) {
      res.status(400).json({ error: 'Topik materi minimal 3 karakter.' });
      return;
    }

    const generated = await generateOsnStudyModule({ bidang, level, topic });
    const material = await addStudyMaterial({
      title: generated.title,
      bidang,
      level,
      summary: generated.summary,
      contentMarkdown: generated.contentMarkdown,
    });
    res.status(201).json({ material });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal membuat materi dengan AI.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/sync/webhook', async (req, res) => {
  try {
    const body = req.body ?? {};
    const action = String(body.action ?? 'sync_score');

    if (action === 'sync_score') {
      const validation = validateScoreReportInput({
        participantName: body.participantName,
        bidang: body.bidang,
        sessionTitle: body.sessionTitle,
        correctCount: Number(body.correctCount),
        totalCount: Number(body.totalCount),
      });
      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const result = await recordScoreReport({
        participantUid:
          typeof body.participantUid === 'string' && body.participantUid
            ? body.participantUid
            : `api-${String(body.participantName).toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
        participantName: String(body.participantName).trim(),
        school: String(body.school ?? 'Kontingen OSN Daerah'),
        bidang: body.bidang as OsnBidang,
        sessionTitle: String(body.sessionTitle).trim(),
        correctCount: Number(body.correctCount),
        totalCount: Number(body.totalCount),
        streakCount: Number(body.streakCount ?? 2),
        source: 'api_sync',
      });
      res.json({ ok: true, action, ...result });
      return;
    }

    const notification = await logNotification({
      recipientName: String(body.recipientName ?? 'Seluruh Peserta OSN'),
      recipientChannel: body.channel ?? 'whatsapp',
      recipientTarget: String(body.recipientTarget ?? 'Webhook Broadcast'),
      title: String(body.title ?? 'Sinkronisasi API Dashboard OSN'),
      body: String(
        body.message ?? 'Pembaruan data olimpiade berhasil disinkronkan.',
      ),
      status: 'terkirim',
      triggeredBy: 'external_api_webhook',
    });

    res.json({ ok: true, action, notification });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Sinkronisasi API gagal.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/notifications/dispatch', async (req, res) => {
  try {
    const body = req.body ?? {};
    const title = String(body.title ?? '').trim();
    const message = String(body.body ?? '').trim();
    if (!title || !message) {
      res.status(400).json({ error: 'Judul dan isi notifikasi wajib diisi.' });
      return;
    }

    const notification = await logNotification({
      recipientName: String(body.recipientName ?? 'Kontingen OSN'),
      recipientChannel: body.recipientChannel ?? 'whatsapp',
      recipientTarget: String(body.recipientTarget ?? '+62812-0000-0000'),
      title,
      body: message,
      status: 'terkirim',
      triggeredBy: 'manual_dispatch',
    });

    res.status(201).json({ notification });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim notifikasi.';
    res.status(500).json({ error: msg });
  }
});

// --- Google Workspace Server-Side Proxy Routes (Bearer Token from Client) ---

function getWorkspaceToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

app.get('/api/workspace/calendar', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const resp = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=10&orderBy=startTime&singleEvents=true',
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Calendar API error',
    });
  }
});

app.post('/api/workspace/calendar', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const { summary, description, location, startIso, endIso } = req.body ?? {};
    const resp = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary,
          description,
          location,
          start: { dateTime: startIso, timeZone: 'Asia/Jakarta' },
          end: { dateTime: endIso, timeZone: 'Asia/Jakarta' },
        }),
      },
    );
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Calendar create error',
    });
  }
});

app.post('/api/workspace/sheets', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const { title, rows } = req.body ?? {};
    const createResp = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: { title: title || 'Leaderboard OSN Harian' },
        sheets: [{ properties: { title: 'Leaderboard' } }],
      }),
    });
    const sheetData = (await createResp.json()) as {
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      error?: unknown;
    };
    if (!createResp.ok || !sheetData.spreadsheetId) {
      res.status(createResp.status).json(sheetData);
      return;
    }

    if (Array.isArray(rows) && rows.length > 0) {
      const range = encodeURIComponent('Leaderboard!A1');
      await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${sheetData.spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: rows }),
        },
      );
    }

    res.status(201).json(sheetData);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Sheets API error',
    });
  }
});

app.post('/api/workspace/docs', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const { title, content } = req.body ?? {};
    const createResp = await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: title || 'Modul Persiapan OSN' }),
    });
    const docData = (await createResp.json()) as {
      documentId?: string;
      error?: unknown;
    };
    if (!createResp.ok || !docData.documentId) {
      res.status(createResp.status).json(docData);
      return;
    }

    if (typeof content === 'string' && content.trim()) {
      await fetch(
        `https://docs.googleapis.com/v1/documents/${docData.documentId}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: content,
                },
              },
            ],
          }),
        },
      );
    }

    res.status(201).json({
      documentId: docData.documentId,
      documentUrl: `https://docs.google.com/document/d/${docData.documentId}/edit`,
    });
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Docs API error',
    });
  }
});

app.post('/api/workspace/forms', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const { title, questionTitle, options } = req.body ?? {};
    const createResp = await fetch('https://forms.googleapis.com/v1/forms', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        info: {
          title: title || 'Latihan OSN Terintegrasi',
          documentTitle: title || 'Latihan OSN Terintegrasi',
        },
      }),
    });
    const formData = (await createResp.json()) as {
      formId?: string;
      responderUri?: string;
      error?: unknown;
    };
    if (!createResp.ok || !formData.formId) {
      res.status(createResp.status).json(formData);
      return;
    }

    if (questionTitle && Array.isArray(options) && options.length > 0) {
      const safeFormId = encodeURIComponent(formData.formId);
      await fetch(
        `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            requests: [
              {
                createItem: {
                  item: {
                    title: questionTitle,
                    questionItem: {
                      question: {
                        required: true,
                        choiceQuestion: {
                          type: 'RADIO',
                          options: options.map((val: string) => ({ value: val })),
                        },
                      },
                    },
                  },
                  location: { index: 0 },
                },
              },
            ],
          }),
        },
      );
    }

    res.status(201).json(formData);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Forms API error',
    });
  }
});

app.get('/api/workspace/contacts', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const resp = await fetch(
      'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers&pageSize=20',
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'People API error',
    });
  }
});

app.get('/api/workspace/gmail/messages', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const resp = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5',
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await resp.json();
    res.status(resp.status).json(data);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Gmail API error',
    });
  }
});

app.post('/api/workspace/gmail/send', async (req, res) => {
  const token = getWorkspaceToken(req);
  if (!token) {
    res.status(401).json({ error: 'Token Google Workspace diperlukan.' });
    return;
  }
  try {
    const { to, subject, body } = req.body ?? {};
    if (!to || !subject || !body) {
      res.status(400).json({ error: 'Alamat tujuan, subjek, dan isi wajib diisi.' });
      return;
    }

    const rawMessage = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body,
    ].join('\r\n');
    const encoded = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const resp = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: encoded }),
      },
    );
    const data = await resp.json();
    if (resp.ok) {
      await logNotification({
        recipientName: to,
        recipientChannel: 'gmail',
        recipientTarget: to,
        title: subject,
        body,
        status: 'terkirim',
        triggeredBy: 'gmail_workspace',
      });
    }
    res.status(resp.status).json(data);
  } catch (error: unknown) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Gmail send error',
    });
  }
});

// --- External App Database Bridge API (App 8a591da2-9b17-45c6-8274-ea1d5f924f88) ---

app.get('/api/external-app/bridge', (_req, res) => {
  res.json({ snapshot: getExternalBridgeSnapshot() });
});

app.get('/api/external-app/export', async (_req, res) => {
  try {
    const payload = await getUnifiedExternalExportPayload();
    const waState = getRealWaState();
    const masterBundle = await buildMasterCbtExportBundle(waState.messagesByJid);
    res.json({
      ...payload,
      registeredParticipants: masterBundle.registeredParticipants,
      manualWaRegistrations: masterBundle.manualWaRegistrations,
      savedFormattedContacts: masterBundle.savedFormattedContacts,
      examResults: masterBundle.examResults,
      chatHistoryNotes: masterBundle.chatHistoryNotes,
      chatLearningSummary: {
        totalMessagesAnalyzed: masterBundle.chatLearning.totalMessagesAnalyzed,
        totalContactsAnalyzed: masterBundle.chatLearning.totalContactsAnalyzed,
        topTopics: masterBundle.chatLearning.topTopics,
        learnedAt: masterBundle.chatLearning.learnedAt,
      },
      exportSummary: masterBundle.summary,
      pdfExportUrl: '/api/bot/cbt-export/pdf',
      staticPdfUrl: '/assets/exports/Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf',
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengekspor data sinkronisasi OSN.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/external-app/scrape', async (req, res) => {
  try {
    const fresh = String(req.query['fresh'] ?? '') === '1';
    if (fresh) {
      await crossCheckExternalCbtDataNow({ force: true, timeoutMs: 4000 });
    }
    const payload = await getUnifiedExternalExportPayload();
    res.json({
      allowedApp: 'DASHBOARD LOGIN CBT OSN (https://ujiancbt.ai.studio/)',
      unrestrictedReadAccess: true,
      excludedSensitiveFields: ['GEMINI_API_KEY', 'waktu_pengerjaan_ujian'],
      ...payload,
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal melakukan scraping data tersinkron.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/external-app/search', async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
    const label = typeof req.query['label'] === 'string' ? req.query['label'].trim() : '';
    const bidang = typeof req.query['bidang'] === 'string' ? req.query['bidang'].trim().toLowerCase() : '';
    const payload = await getUnifiedExternalExportPayload();

    const participants = payload.participants.filter((p) => {
      if (bidang && p.bidang.toLowerCase() !== bidang) return false;
      if (!q) return true;
      return (
        p.idPeserta.toLowerCase().includes(q) ||
        p.namaSiswa.toLowerCase().includes(q) ||
        p.nomorWa.toLowerCase().includes(q) ||
        p.sekolah.toLowerCase().includes(q) ||
        p.bidang.toLowerCase().includes(q) ||
        p.statusPendaftaran.toLowerCase().includes(q) ||
        p.statusSimulasi.toLowerCase().includes(q)
      );
    });

    const infoItems = payload.infoItems.filter((info) => {
      if (!q) return true;
      return (
        info.judul.toLowerCase().includes(q) ||
        info.konten.toLowerCase().includes(q) ||
        info.kategori.toLowerCase().includes(q)
      );
    });

    const contactLabels = payload.contactLabels.filter((c) => {
      if (label && !c.labels.includes(label)) return false;
      if (!q) return true;
      return (
        c.displayPhone.toLowerCase().includes(q) ||
        c.namaSiswa.toLowerCase().includes(q) ||
        (c.matchedParticipantId ?? '').toLowerCase().includes(q) ||
        c.labels.some((l) => l.toLowerCase().includes(q))
      );
    });

    res.json({
      query: q,
      labelFilter: label || null,
      bidangFilter: bidang || null,
      totalMatches: participants.length + infoItems.length + contactLabels.length,
      participants,
      infoItems,
      contactLabels,
      syncedAt: payload.exportedAt,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mencari data CBT OSN.';
    res.status(500).json({ error: msg });
  }
});

app.get(['/api/external-app/participants', '/api/external-app/students'], async (_req, res) => {
  try {
    const payload = await getUnifiedExternalExportPayload();
    res.json({
      allowedApp: 'DASHBOARD LOGIN CBT OSN (https://ujiancbt.ai.studio/)',
      unrestrictedReadAccess: true,
      excludedSensitiveFields: ['GEMINI_API_KEY', 'waktu_pengerjaan_ujian'],
      participants: payload.participants,
      contactLabels: payload.contactLabels,
      exportedAt: payload.exportedAt,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengambil daftar peserta CBT OSN.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/external-app/info', async (_req, res) => {
  try {
    const payload = await getUnifiedExternalExportPayload();
    res.json({
      allowedApp: 'DASHBOARD LOGIN CBT OSN (https://ujiancbt.ai.studio/)',
      unrestrictedReadAccess: true,
      excludedSensitiveFields: ['GEMINI_API_KEY', 'waktu_pengerjaan_ujian'],
      infoItems: payload.infoItems,
      exportedAt: payload.exportedAt,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengambil info resmi CBT OSN.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/external-app/config', async (req, res) => {
  const body = req.body ?? {};
  const intervalRaw = Number(body.autoSyncIntervalSeconds);
  const rawApiUrl = typeof body.apiBaseUrl === 'string' ? body.apiBaseUrl.trim() : undefined;
  let snapshot = updateExternalBridgeConfig({
    ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
    ...(typeof body.targetAppName === 'string' && body.targetAppName.trim()
      ? { targetAppName: body.targetAppName.trim() }
      : {}),
    ...(rawApiUrl !== undefined ? { apiBaseUrl: rawApiUrl } : {}),
    ...(typeof body.participantsEndpoint === 'string' && body.participantsEndpoint.trim()
      ? { participantsEndpoint: body.participantsEndpoint.trim() }
      : {}),
    ...(typeof body.infoEndpoint === 'string' && body.infoEndpoint.trim()
      ? { infoEndpoint: body.infoEndpoint.trim() }
      : {}),
    ...(typeof body.syncApiKey === 'string' ? { syncApiKey: body.syncApiKey.trim() } : {}),
    ...(!Number.isNaN(intervalRaw) && intervalRaw > 0
      ? { autoSyncIntervalSeconds: Math.max(10, Math.min(3600, Math.round(intervalRaw))) }
      : {}),
  });

  if (
    snapshot.config.enabled &&
    snapshot.config.apiBaseUrl &&
    (snapshot.config.apiBaseUrl.startsWith('http://') ||
      snapshot.config.apiBaseUrl.startsWith('https://')) &&
    !snapshot.config.apiBaseUrl.toLowerCase().includes('ai.studio/apps/')
  ) {
    snapshot = await syncFromExternalAppNow();
  }

  res.json({ snapshot });
});

app.post('/api/external-app/sync-now', async (_req, res) => {
  try {
    const snapshot = await syncFromExternalAppNow();
    syncLeadFollowUpsWithCbtDb(snapshot.participants);
    res.json({ snapshot });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menyinkronkan database eksternal.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/external-app/webhook', (req, res) => {
  try {
    const current = getExternalBridgeSnapshot();
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const tokenHeader =
      typeof req.headers['x-sync-token'] === 'string' ? req.headers['x-sync-token'].trim() : '';
    const bodyToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const providedToken = tokenHeader || bearer || bodyToken;

    if (providedToken && providedToken !== current.config.inboundWebhookToken) {
      res.status(401).json({ error: 'Token sinkronisasi webhook tidak valid.' });
      return;
    }

    const replaceAll = Boolean(req.body?.replaceAll);
    const parsed = parseExternalSyncPayload(req.body, current.config.targetAppId);
    if (parsed.participants.length > 0 || replaceAll) {
      upsertSyncedParticipants(parsed.participants, replaceAll);
    }
    if (parsed.infoItems.length > 0 || replaceAll) {
      upsertSyncedInfoItems(parsed.infoItems, replaceAll);
    }

    const snapshot = updateExternalBridgeConfig({
      syncStatus: 'terhubung',
      lastSyncAt: new Date().toISOString(),
      lastSyncCount: parsed.participants.length + parsed.infoItems.length,
      lastSyncMessage: `Webhook push diterima: ${parsed.participants.length} peserta & ${parsed.infoItems.length} info disinkronkan.`,
    });

    res.status(201).json({
      ok: true,
      syncedParticipants: parsed.participants.length,
      syncedInfoItems: parsed.infoItems.length,
      snapshot,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memproses webhook data eksternal.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/external-app/participants', (req, res) => {
  try {
    const current = getExternalBridgeSnapshot();
    let payload: unknown = req.body;
    if (typeof req.body?.rawJson === 'string') {
      payload = JSON.parse(req.body.rawJson) as unknown;
    }
    const replaceAll = Boolean(req.body?.replaceAll);
    const parsed = parseExternalSyncPayload(payload, current.config.targetAppId);

    if (parsed.participants.length === 0 && parsed.infoItems.length === 0) {
      res.status(400).json({
        error: 'Data peserta tidak dikenali. Pastikan minimal terdapat Nama Siswa, Nomor WA, atau ID Peserta.',
      });
      return;
    }

    if (parsed.participants.length > 0) {
      upsertSyncedParticipants(parsed.participants, replaceAll);
    }
    if (parsed.infoItems.length > 0) {
      upsertSyncedInfoItems(parsed.infoItems, replaceAll);
    }

    const snapshot = updateExternalBridgeConfig({
      syncStatus: 'terhubung',
      lastSyncAt: new Date().toISOString(),
      lastSyncCount: parsed.participants.length + parsed.infoItems.length,
      lastSyncMessage: `${parsed.participants.length} data peserta & ${parsed.infoItems.length} info disimpan ke database sinkron.`,
    });
    syncLeadFollowUpsWithCbtDb(snapshot.participants);

    res.status(201).json({
      importedParticipants: parsed.participants.length,
      importedInfoItems: parsed.infoItems.length,
      snapshot,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Format JSON data peserta tidak valid.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/external-app/participants/:id', (req, res) => {
  const id = decodeURIComponent(String(req.params['id'] ?? '').trim());
  if (!id) {
    res.status(400).json({ error: 'ID peserta wajib diisi.' });
    return;
  }
  const snapshot = deleteSyncedParticipant(id);
  res.json({ deleted: true, snapshot });
});

app.post('/api/external-app/info', (req, res) => {
  const body = req.body ?? {};
  const judul = String(body.judul ?? '').trim();
  const konten = String(body.konten ?? '').trim();
  if (!judul || !konten) {
    res.status(400).json({ error: 'Judul dan isi informasi wajib diisi.' });
    return;
  }
  const item: SyncedGeneralInfoItem = {
    id:
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim()
        : `info-${Date.now()}`,
    kategori: (body.kategori as SyncedGeneralInfoItem['kategori']) || 'pengumuman',
    judul,
    konten,
    updatedAt: new Date().toISOString(),
  };
  const snapshot = upsertSyncedInfoItems([item], false);
  res.status(201).json({ item, snapshot });
});

app.delete('/api/external-app/info/:id', (req, res) => {
  const id = decodeURIComponent(String(req.params['id'] ?? '').trim());
  if (!id) {
    res.status(400).json({ error: 'ID info wajib diisi.' });
    return;
  }
  const snapshot = deleteSyncedInfoItem(id);
  res.json({ deleted: true, snapshot });
});

app.get('/api/external-app/lookup', (req, res) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';
  const snapshot = getExternalBridgeSnapshot();
  if (!q) {
    res.json({ participant: null, total: snapshot.participants.length });
    return;
  }
  const participant = findSyncedParticipant(snapshot.participants, {
    jidOrPhone: q,
    idPeserta: q,
    namaSiswa: q,
    text: q,
  });
  res.json({ participant, total: snapshot.participants.length });
});

// --- WhatsApp Auto-Warming Messages API ---

app.get('/api/bot/warming', (_req, res) => {
  res.json({ snapshot: getLiveWarmSnapshot() });
});

app.patch('/api/bot/warming/config', (req, res) => {
  const body = req.body ?? {};
  const snapshot = saveWarmConfigAndReschedule({
    ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
    ...(typeof body.minIntervalSeconds === 'number'
      ? { minIntervalSeconds: body.minIntervalSeconds }
      : {}),
    ...(typeof body.maxIntervalSeconds === 'number'
      ? { maxIntervalSeconds: body.maxIntervalSeconds }
      : {}),
    ...(typeof body.intervalMinutes === 'number' ? { intervalMinutes: body.intervalMinutes } : {}),
    ...(typeof body.jitterSeconds === 'number' ? { jitterSeconds: body.jitterSeconds } : {}),
    ...(typeof body.dailyLimitPerTarget === 'number'
      ? { dailyLimitPerTarget: body.dailyLimitPerTarget }
      : {}),
    ...(typeof body.respectActiveHours === 'boolean'
      ? { respectActiveHours: body.respectActiveHours }
      : {}),
    ...(typeof body.activeHoursStart === 'string' && body.activeHoursStart.trim()
      ? { activeHoursStart: body.activeHoursStart.trim() }
      : {}),
    ...(typeof body.activeHoursEnd === 'string' && body.activeHoursEnd.trim()
      ? { activeHoursEnd: body.activeHoursEnd.trim() }
      : {}),
    ...(typeof body.simulateTyping === 'boolean'
      ? { simulateTyping: body.simulateTyping }
      : {}),
    ...(body.messageMode === 'ai_varied' || body.messageMode === 'template_rotation'
      ? { messageMode: body.messageMode }
      : {}),
    ...(typeof body.aiTopicHint === 'string' ? { aiTopicHint: body.aiTopicHint.trim() } : {}),
    ...(Array.isArray(body.templates) ? { templates: body.templates } : {}),
  });
  res.json({ snapshot });
});

app.post('/api/bot/warming/targets', (req, res) => {
  try {
    const body = req.body ?? {};
    const phoneOrBulk = String(body.phoneOrBulk ?? body.phoneNumber ?? '').trim();
    const label = typeof body.label === 'string' ? body.label.trim() : undefined;
    const result = addWarmTargets({ phoneOrBulk, label }, isWaSocketReadyForWarm());
    rescheduleWarmDaemon(true);
    res.status(201).json({
      addedCount: result.addedCount,
      snapshot: getLiveWarmSnapshot(),
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menambahkan nomor tujuan warm.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/warming/targets/:id/toggle', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  if (!id) {
    res.status(400).json({ error: 'ID target tidak valid.' });
    return;
  }
  toggleWarmTarget(id, isWaSocketReadyForWarm());
  rescheduleWarmDaemon();
  res.json({ snapshot: getLiveWarmSnapshot() });
});

app.delete('/api/bot/warming/targets/:id', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  if (!id) {
    res.status(400).json({ error: 'ID target tidak valid.' });
    return;
  }
  deleteWarmTarget(id, isWaSocketReadyForWarm());
  rescheduleWarmDaemon();
  res.json({ snapshot: getLiveWarmSnapshot() });
});

app.post('/api/bot/warming/preview', async (req, res) => {
  try {
    const targetId =
      typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : undefined;
    const preview = await previewWarmMessage(targetId);
    res.json(preview);
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal membuat pratinjau pesan warm.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/warming/trigger', async (req, res) => {
  try {
    const targetId =
      typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : undefined;
    const customMessage =
      typeof req.body?.customMessage === 'string' ? req.body.customMessage.trim() : undefined;
    const result = await triggerWarmCycle({
      targetId,
      manual: true,
      customMessage,
    });
    res.status(result.delivered ? 201 : 200).json(result);
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menjalankan kirim pesan warm.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/bot/warming/logs', (_req, res) => {
  const snapshot = clearWarmLogs(isWaSocketReadyForWarm());
  res.json({ snapshot });
});

// --- Contact & Message Labels API (Auto CBT OSN + Manual) ---

app.get('/api/bot/labels', (_req, res) => {
  const waState = getRealWaState();
  const hints = waState.chats
    .filter((c) => !c.isGroup)
    .map((c) => ({
      jidOrPhone: c.jid,
      phoneNumber: c.phoneNumber,
      displayName: 'Bunda/Ayah',
      hasInboundChat:
        (waState.messagesByJid[c.jid]?.length ?? 0) > 0 || Boolean(c.lastMessage),
    }));
  const snapshot = recomputeAllAutoLabels(hints);
  res.json({ snapshot });
});

app.post('/api/bot/labels/recompute', async (_req, res) => {
  try {
    await crossCheckExternalCbtDataNow({ force: true, timeoutMs: 4000 });
    const waState = getRealWaState();
    const hints = waState.chats
      .filter((c) => !c.isGroup)
      .map((c) => ({
        jidOrPhone: c.jid,
        phoneNumber: c.phoneNumber,
        displayName: 'Bunda/Ayah',
        hasInboundChat:
          (waState.messagesByJid[c.jid]?.length ?? 0) > 0 || Boolean(c.lastMessage),
      }));
    const snapshot = recomputeAllAutoLabels(hints);
    res.json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyinkronkan label otomatis.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/labels/assign', (req, res) => {
  try {
    const body = req.body ?? {};
    const keyOrPhone = String(body.keyOrPhone ?? body.jid ?? body.phoneNumber ?? '').trim();
    const manualLabels = Array.isArray(body.manualLabels)
      ? body.manualLabels.map((l: unknown) => String(l).trim()).filter(Boolean)
      : [];
    const suppressedAutoLabels = Array.isArray(body.suppressedAutoLabels)
      ? body.suppressedAutoLabels.map((l: unknown) => String(l).trim()).filter(Boolean)
      : undefined;
    const snapshot = assignContactLabels({
      keyOrPhone,
      jid: typeof body.jid === 'string' ? body.jid.trim() : undefined,
      manualLabels,
      suppressedAutoLabels,
      namaSiswa: typeof body.namaSiswa === 'string' ? body.namaSiswa.trim() : undefined,
    });
    res.json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan label kontak.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/labels/create', (req, res) => {
  try {
    const body = req.body ?? {};
    const name = String(body.name ?? '').trim();
    const color = typeof body.color === 'string' ? body.color.trim() : '#008069';
    const description =
      typeof body.description === 'string' ? body.description.trim() : 'Label khusus pengguna';
    const snapshot = createCustomLabelDefinition(name, color, description);
    res.status(201).json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal membuat label baru.';
    res.status(400).json({ error: msg });
  }
});

// --- Automation Pesan API (Auto Reply + Schedule Message) ---

app.get('/api/bot/automation', (_req, res) => {
  res.json({ snapshot: getAutomationSnapshot() });
});

app.post('/api/bot/automation/apply-osn-preset', (_req, res) => {
  const snapshot = applyOsnMenuAutomationPreset();
  res.json({ snapshot });
});

app.patch('/api/bot/automation/config', (req, res) => {
  const body = req.body ?? {};
  const mode = body.autoReplyMode as AutomationAutoReplyMode | undefined;
  const snapshot = updateAutomationConfig({
    ...(typeof body.autoReplyEnabled === 'boolean'
      ? { autoReplyEnabled: body.autoReplyEnabled }
      : {}),
    ...(mode === 'matching_keywords' || mode === 'reply_all' ? { autoReplyMode: mode } : {}),
    ...(typeof body.autoReplyAllTemplate === 'string'
      ? { autoReplyAllTemplate: body.autoReplyAllTemplate }
      : {}),
  });
  res.json({ snapshot });
});

app.post('/api/bot/automation/rules', (req, res) => {
  try {
    const body = req.body ?? {};
    const snapshot = upsertAutomationRule({
      id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : undefined,
      replyTemplate: String(body.replyTemplate ?? ''),
      keywords: String(body.keywords ?? ''),
      matchMode: body.matchMode === 'exact' ? 'exact' : 'contains',
      messageType: body.messageType === 'Template' ? 'Template' : 'Text',
      targetLabel: typeof body.targetLabel === 'string' ? body.targetLabel.trim() : '',
      status: typeof body.status === 'boolean' ? body.status : true,
    });
    res.status(201).json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan aturan Auto Reply.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/automation/rules/:id/toggle', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const snapshot = toggleAutomationRule(id);
  res.json({ snapshot });
});

app.delete('/api/bot/automation/rules/:id', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const snapshot = deleteAutomationRule(id);
  res.json({ snapshot });
});

app.post('/api/bot/automation/schedules', (req, res) => {
  try {
    const body = req.body ?? {};
    const recurrence = (body.recurrence as ScheduledRecurrence) ?? 'One-time';
    const sendToType =
      body.sendToType === 'label' || body.sendToType === 'contact' ? body.sendToType : 'manual';
    const startIso = String(body.startTime ?? new Date().toISOString());
    const snapshot = createScheduledMessage({
      sendTo: String(body.sendTo ?? body.sendToLabel ?? ''),
      sendToType,
      sendToLabel: typeof body.sendToLabel === 'string' ? body.sendToLabel : undefined,
      messageTitle: String(body.messageTitle ?? 'Jadwal Pesan OSN'),
      messageBody: String(body.messageBody ?? ''),
      startTime: startIso,
      recurrence:
        recurrence === 'Daily' || recurrence === 'Weekly' ? recurrence : 'One-time',
    });
    if (Date.parse(startIso) <= Date.now()) {
      void runAutomationScheduleCycleNow();
    }
    res.status(201).json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal membuat jadwal pesan.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/automation/schedules/:id/resend', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const snapshot = markScheduledMessageResend(id);
  void runAutomationScheduleCycleNow();
  res.json({ snapshot });
});

app.post('/api/bot/automation/schedules/delete-bulk', (req, res) => {
  const ids = Array.isArray(req.body?.ids)
    ? req.body.ids.map((v: unknown) => String(v))
    : [];
  const snapshot = deleteScheduledMessagesBulk(ids);
  res.json({ snapshot });
});

// --- Broadcast Pesan API ---

app.get('/api/bot/broadcasts', async (req, res) => {
  try {
    const groups = await getJoinedWaGroupsWithMembers(undefined, { secondaryOnly: true });
    res.json({ snapshot: getBroadcastSnapshot(groups) });
  } catch {
    res.json({ snapshot: getBroadcastSnapshot([]) });
  }
});

app.get('/api/bot/broadcasts/excel-template', (_req, res) => {
  const csv = buildExcelTemplateCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="templat-nomor-whatsapp-osn.csv"',
  );
  res.send(csv);
});

app.post('/api/bot/broadcasts/templates', (req, res) => {
  try {
    const body = req.body ?? {};
    const templates = saveBroadcastTemplate(
      String(body.name ?? ''),
      String(body.content ?? ''),
    );
    res.status(201).json({ templates, snapshot: getBroadcastSnapshot() });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan templat broadcast.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/bot/broadcasts/templates/:id', (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const templates = deleteBroadcastTemplate(id);
  res.json({ templates, snapshot: getBroadcastSnapshot() });
});

app.post('/api/bot/broadcasts/send', async (req, res) => {
  try {
    const body = req.body ?? {};
    const requestedSenderIds: string[] | undefined = Array.isArray(body.senderSessionIds)
      ? body.senderSessionIds.map((id: unknown) => String(id).trim()).filter(Boolean)
      : typeof body.sessionId === 'string' && body.sessionId.trim()
        ? [body.sessionId.trim()]
        : undefined;

    // Enforce strict policy: Broadcast ONLY via Akun ke-2 & Akun ke-3 (NEVER Akun Utama)
    const senderPool = resolveLiveBroadcastSenderPool(requestedSenderIds);
    if (!senderPool.ok || senderPool.senderSessions.length === 0) {
      res.status(400).json({
        error:
          senderPool.error ||
          'Broadcast hanya diperbolehkan memakai Akun ke-2 dan Akun ke-3 (Akun Utama dilindungi).',
        primaryBlocked: senderPool.primaryBlocked,
      });
      return;
    }

    const allowedSenderIds = senderPool.senderSessions.map((s) => s.id);
    const senderSummary = formatBroadcastSenderSummary(senderPool.senderSessions);

    const targetMode: BroadcastTargetMode =
      body.targetMode === 'grup_komunitas' ? 'grup_komunitas' : 'kontak';
    const messageTemplate = String(body.messageTemplate ?? '').trim();
    const attachment = (body.attachment as BroadcastAttachmentPayload | null) ?? null;
    const includeAttachment = Boolean(body.includeAttachment);
    const includeVoiceNote = Boolean(body.includeVoiceNote);
    const voiceAudioDataUrl =
      typeof body.voiceAudioDataUrl === 'string' ? body.voiceAudioDataUrl : undefined;
    const voiceAudioMime =
      typeof body.voiceAudioMime === 'string' ? body.voiceAudioMime : undefined;

    const payloadValidation = validateBroadcastPayload({
      messageTemplate,
      includeAttachment,
      attachment,
      includeVoiceNote,
      voiceAudioDataUrl,
    });
    if (!payloadValidation.valid) {
      res.status(400).json({ error: payloadValidation.error });
      return;
    }

    const targetsMap = new Map<string, { target: string; label: string }>();

    if (targetMode === 'grup_komunitas') {
      const groupJids = Array.isArray(body.groupCommunityJids)
        ? body.groupCommunityJids.map((g: unknown) => String(g).trim()).filter(Boolean)
        : [];
      const groups = await getJoinedWaGroupsWithMembers(undefined, {
        secondaryOnly: true,
        sessionIds: allowedSenderIds,
      });
      for (const gj of groupJids) {
        const found = groups.find((g) => g.jid === gj);
        targetsMap.set(gj, { target: gj, label: found?.name || gj });
      }
    } else {
      // 1. Nomor manual (comma/newline)
      if (typeof body.manualPhones === 'string' && body.manualPhones.trim()) {
        for (const phone of parseBroadcastPhoneListCsv(body.manualPhones)) {
          const digits = resolveLabelContactKey(phone);
          if (digits) targetsMap.set(digits, { target: phone, label: 'Bunda/Ayah' });
        }
      }
      // 2. Nomor dari Excel/CSV
      if (Array.isArray(body.excelPhones)) {
        for (const raw of body.excelPhones) {
          const phone = String(raw).trim();
          const digits = resolveLabelContactKey(phone);
          if (digits) targetsMap.set(digits, { target: phone, label: 'Bunda/Ayah' });
        }
      }
      // 3. Anggota grup satu per satu
      if (typeof body.selectedGroupJid === 'string' && body.selectedGroupJid.trim()) {
        const groups = await getJoinedWaGroupsWithMembers(undefined, {
          secondaryOnly: true,
          sessionIds: allowedSenderIds,
        });
        const group = groups.find((g) => g.jid === body.selectedGroupJid.trim());
        if (group) {
          for (const member of group.members) {
            const target = member.phoneNumber || member.jid;
            const key = resolveLabelContactKey(target);
            if (key) {
              targetsMap.set(key, {
                target,
                label: 'Bunda/Ayah',
              });
            }
          }
        }
      }
      // 4. Anggota label satu per satu
      const selectedLabels: string[] = Array.isArray(body.selectedLabels)
        ? body.selectedLabels.map((l: unknown) => String(l).trim()).filter(Boolean)
        : typeof body.selectedLabel === 'string' && body.selectedLabel.trim()
          ? [body.selectedLabel.trim()]
          : [];
      if (selectedLabels.length > 0) {
        const labelsSnap = getLabelsSnapshot();
        for (const c of labelsSnap.contacts) {
          if (selectedLabels.some((lbl: string) => c.labels.includes(lbl))) {
            const target = c.displayPhone || c.jid || '';
            if (!target) continue;
            const key = resolveLabelContactKey(target);
            if (key) targetsMap.set(key, { target, label: 'Bunda/Ayah' });
          }
        }
      }
    }

    const targets = Array.from(targetsMap.values());
    if (targets.length === 0) {
      res.status(400).json({
        error:
          'Belum ada target nomor/grup yang dipilih. Isi nomor WhatsApp, unggah Excel, pilih grup, atau pilih label.',
      });
      return;
    }

    const job = createBroadcastJob({
      title: String(body.title ?? `Broadcast OSN (${targets.length} target)`),
      targetMode,
      messageTemplate,
      rewriteWithAi: Boolean(body.rewriteWithAi),
      includeAttachment,
      attachment,
      includeVoiceNote,
      voiceAudioName: typeof body.voiceAudioName === 'string' ? body.voiceAudioName : null,
      voiceAudioMime: voiceAudioMime ?? null,
      minIntervalSeconds: Number(body.minIntervalSeconds ?? 15),
      maxIntervalSeconds: Number(body.maxIntervalSeconds ?? 42),
      senderSessionIds: allowedSenderIds,
      senderSummary,
      targets,
    });

    void startBroadcastExecutionLoop(
      job.id,
      {
        attachmentDataUrl: attachment?.dataUrl,
        voiceAudioDataUrl,
        voiceAudioMime,
      },
      allowedSenderIds,
    );

    const groups = await getJoinedWaGroupsWithMembers(undefined, {
      secondaryOnly: true,
    }).catch(() => []);
    res.status(201).json({ job, snapshot: getBroadcastSnapshot(groups) });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memulai broadcast pesan.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/broadcasts/jobs/:id/stop', async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const groups = await getJoinedWaGroupsWithMembers(undefined, { secondaryOnly: true }).catch(
    () => [],
  );
  const snapshot = stopBroadcastJob(id);
  res.json({ snapshot: { ...snapshot, groups } });
});

app.delete('/api/bot/broadcasts/jobs/:id', async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const groups = await getJoinedWaGroupsWithMembers(undefined, { secondaryOnly: true }).catch(
    () => [],
  );
  const snapshot = deleteBroadcastJob(id);
  res.json({ snapshot: { ...snapshot, groups } });
});

// --- API Follow-Up Lead Lama (Database Peserta Sebelumnya) ---

app.get('/api/legacy-followup', (_req, res) => {
  res.json(getLiveLegacyFollowUpSnapshot());
});

app.patch('/api/legacy-followup/config', (req, res) => {
  try {
    const body = req.body ?? {};
    const snap = updateLegacyFollowUpConfig(
      {
        ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
        ...(body.dailyLimit !== undefined ? { dailyLimit: Number(body.dailyLimit) } : {}),
        ...(body.minDelaySeconds !== undefined
          ? { minDelaySeconds: Number(body.minDelaySeconds) }
          : {}),
        ...(body.maxDelaySeconds !== undefined
          ? { maxDelaySeconds: Number(body.maxDelaySeconds) }
          : {}),
        ...(typeof body.activeHoursStart === 'string'
          ? { activeHoursStart: body.activeHoursStart }
          : {}),
        ...(typeof body.activeHoursEnd === 'string' ? { activeHoursEnd: body.activeHoursEnd } : {}),
        ...(typeof body.respectActiveHours === 'boolean'
          ? { respectActiveHours: body.respectActiveHours }
          : {}),
        ...(body.restAfterCount !== undefined
          ? { restAfterCount: Number(body.restAfterCount) }
          : {}),
        ...(body.restMinutes !== undefined ? { restMinutes: Number(body.restMinutes) } : {}),
        ...(typeof body.useAiUniqueRewrite === 'boolean'
          ? { useAiUniqueRewrite: body.useAiUniqueRewrite }
          : {}),
        ...(typeof body.requirePromoImage === 'boolean'
          ? { requirePromoImage: body.requirePromoImage }
          : {}),
        ...(typeof body.seasonLabel === 'string' ? { seasonLabel: body.seasonLabel } : {}),
      },
      isWaSocketReadyForWarm(),
    );
    res.json(snap);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memperbarui pengaturan follow-up.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/legacy-followup/toggle', (req, res) => {
  try {
    const enabled = Boolean(req.body?.enabled);
    const snap = updateLegacyFollowUpConfig({ enabled }, isWaSocketReadyForWarm());
    res.json(snap);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengubah status follow-up.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/legacy-followup/images', (req, res) => {
  try {
    const body = req.body ?? {};
    const list: { name: string; mimeType: string; dataUrl: string }[] = Array.isArray(body.images)
      ? body.images
      : body.dataUrl
        ? [
            {
              name: String(body.name ?? 'Promo OSN'),
              mimeType: String(body.mimeType ?? 'image/jpeg'),
              dataUrl: String(body.dataUrl),
            },
          ]
        : [];
    if (list.length === 0) {
      res.status(400).json({ error: 'Unggah minimal satu gambar promosi yang valid.' });
      return;
    }
    const snap = addLegacyFollowUpImages(list, isWaSocketReadyForWarm());
    res.status(201).json(snap);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyimpan gambar promosi.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/legacy-followup/images/:id/toggle', (req, res) => {
  try {
    const id = String(req.params['id'] ?? '').trim();
    const snap = toggleLegacyFollowUpImage(id, isWaSocketReadyForWarm());
    res.json(snap);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengubah status gambar.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/legacy-followup/images/:id', (req, res) => {
  try {
    const id = String(req.params['id'] ?? '').trim();
    const snap = deleteLegacyFollowUpImage(id, isWaSocketReadyForWarm());
    res.json(snap);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus gambar promosi.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/legacy-followup/sync-contacts', async (req, res) => {
  try {
    const maxBatch = Math.max(1, Math.min(50, Number(req.body?.maxBatch ?? 25)));
    const result = await syncLegacyContactsToWhatsAppBatch(maxBatch);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal sinkronisasi kontak FU OSN DATA.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/legacy-followup/preview', async (req, res) => {
  try {
    const contactId = typeof req.body?.contactId === 'string' ? req.body.contactId : undefined;
    const variationOffset = Number(req.body?.variationOffset ?? 0);
    const preview = await previewLegacyFollowUpMessage(contactId, variationOffset);
    res.json(preview);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal membuat pratinjau pesan unik.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/legacy-followup/contacts/:id/status', (req, res) => {
  try {
    const id = String(req.params['id'] ?? '').trim();
    const status = String(req.body?.status ?? 'pending') as LegacyFollowUpStatus;
    const allowed: LegacyFollowUpStatus[] = [
      'pending',
      'sent',
      'registered',
      'complaint_admin',
      'paused',
      'skipped',
      'failed',
    ];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Status kontak tidak valid.' });
      return;
    }
    const snap = updateLegacyFollowUpContactStatus(id, status, isWaSocketReadyForWarm());
    res.json(snap);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengubah status kontak.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/legacy-followup/import', async (req, res) => {
  try {
    const body = req.body ?? {};
    const fileName = String(body.fileName ?? '').toLowerCase();
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
    const rawRows: RawLegacyParticipantInput[] = [];

    if (Array.isArray(body.rows)) {
      for (const r of body.rows) {
        if (r && typeof r === 'object') rawRows.push(r as RawLegacyParticipantInput);
      }
    } else if (dataBase64) {
      const cleanB64 = dataBase64.includes(',') ? dataBase64.split(',')[1] || '' : dataBase64;
      const buf = Buffer.from(cleanB64, 'base64');

      if (fileName.endsWith('.pdf')) {
        let extractedText = '';
        try {
          const pdfMod = (await import('pdf-parse')) as unknown as {
            PDFParse?: new (opts: { data: Buffer }) => {
              getText: () => Promise<{ text?: string }>;
              destroy?: () => Promise<void>;
            };
          };
          if (pdfMod.PDFParse) {
            const parser = new pdfMod.PDFParse({ data: buf });
            const textRes = await parser.getText();
            if (parser.destroy) await parser.destroy();
            extractedText = textRes.text || '';
          }
        } catch {
          extractedText = buf.toString('latin1');
        }
        const lines = extractedText.split(/\r?\n/);
        for (const line of lines) {
          const phones = line.match(/(?:\+?62|0)8[\d\s-]{7,15}/g);
          if (!phones) continue;
          for (const ph of phones) {
            rawRows.push({
              phone: ph,
              namaAnak: line.replace(ph, '').trim().slice(0, 48) || 'Ananda',
            });
          }
        }
      } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        const wb = XLSX.read(buf, { type: 'buffer' });
        const sheetName = wb.SheetNames[0];
        if (sheetName) {
          const sheet = wb.Sheets[sheetName];
          const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
          for (const rec of records) {
            const entries = Object.entries(rec).map(([k, v]) => [k.toLowerCase(), String(v ?? '').trim()] as const);
            const pick = (keys: string[]) =>
              entries.find(([k]) => keys.some((needle) => k.includes(needle)))?.[1] || '';
            const phone = pick(['wa', 'whatsapp', 'hp', 'telp', 'telepon', 'nomor', 'phone']);
            if (!phone) continue;
            rawRows.push({
              phone,
              namaAnak: pick(['anak', 'siswa', 'peserta', 'nama lengkap']) || pick(['nama']),
              namaWali: pick(['wali', 'orang tua', 'bunda', 'ayah']),
              sekolah: pick(['sekolah', 'asal']),
              alamat: pick(['alamat', 'domisili']),
              kota: pick(['kota', 'kabupaten']),
              mapel: pick(['mapel', 'bidang', 'pelajaran']),
              kategori: pick(['kategori', 'kelas', 'jenjang']),
            });
          }
        }
      } else {
        const text = buf.toString('utf8');
        for (const line of text.split(/\r?\n/)) {
          const parts = line.split(/[,;\t]+/).map((p) => p.trim());
          const phonePart = parts.find((p) => /(?:\+?62|0)8\d{7,}/.test(p.replace(/[\s-]/g, '')));
          if (!phonePart) continue;
          rawRows.push({
            phone: phonePart,
            namaAnak: parts.find((p) => p !== phonePart && p.length > 2) || 'Ananda',
          });
        }
      }
    } else if (typeof body.rawText === 'string' && body.rawText.trim()) {
      for (const ph of parseBroadcastPhoneListCsv(body.rawText)) {
        rawRows.push({ phone: ph });
      }
    }

    if (rawRows.length === 0) {
      res.status(400).json({ error: 'Tidak ada nomor WhatsApp valid (628/08) yang terbaca dari file/input.' });
      return;
    }

    const result = importLegacyFollowUpRows(rawRows, isWaSocketReadyForWarm());
    res.status(201).json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengimpor database peserta lama.';
    res.status(500).json({ error: msg });
  }
});

// --- API List Data Pendaftaran Manual WA + Export Excel (.xlsx) & PDF (.pdf) ---

app.get('/api/manual-registrations', (_req, res) => {
  res.json(getManualWaRegistrationsSnapshot());
});

app.post('/api/manual-registrations', (req, res) => {
  try {
    const body = req.body ?? {};
    const namaAnak = String(body.namaAnak ?? '').trim();
    const phoneNumber = String(body.phoneNumber ?? body.displayPhone ?? '').trim();
    if (!namaAnak || !phoneNumber) {
      res.status(400).json({ error: 'Nama Anak dan Nomor WhatsApp wajib diisi.' });
      return;
    }
    const record = upsertManualWaRegistration({
      namaAnak,
      namaWali: String(body.namaWali ?? 'Ayah/Bunda'),
      phoneNumber,
      sekolah: String(body.sekolah ?? '-'),
      jenjangKelas: String(body.jenjangKelas ?? '-'),
      mapel: String(body.mapel ?? 'OSN'),
      alamat: String(body.alamat ?? '-'),
      status: (body.status as ManualWaRegistrationStatus) || 'baru',
      catatan: typeof body.catatan === 'string' ? body.catatan : '',
      source: 'manual_input',
    });
    res.status(201).json({ record, snapshot: getManualWaRegistrationsSnapshot() });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menambahkan data pendaftaran manual WA.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/manual-registrations/:id', (req, res) => {
  try {
    const id = String(req.params['id'] ?? '').trim();
    const body = req.body ?? {};
    const record = updateManualWaRegistration(id, {
      ...(body.namaAnak !== undefined ? { namaAnak: String(body.namaAnak) } : {}),
      ...(body.namaWali !== undefined ? { namaWali: String(body.namaWali) } : {}),
      ...(body.displayPhone !== undefined || body.phoneNumber !== undefined
        ? { displayPhone: String(body.displayPhone ?? body.phoneNumber) }
        : {}),
      ...(body.sekolah !== undefined ? { sekolah: String(body.sekolah) } : {}),
      ...(body.jenjangKelas !== undefined ? { jenjangKelas: String(body.jenjangKelas) } : {}),
      ...(body.mapel !== undefined ? { mapel: String(body.mapel) } : {}),
      ...(body.alamat !== undefined ? { alamat: String(body.alamat) } : {}),
      ...(body.status !== undefined ? { status: body.status as ManualWaRegistrationStatus } : {}),
      ...(body.catatan !== undefined ? { catatan: String(body.catatan) } : {}),
    });
    res.json({ record, snapshot: getManualWaRegistrationsSnapshot() });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memperbarui data pendaftaran manual.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/manual-registrations/:id', (req, res) => {
  try {
    const id = String(req.params['id'] ?? '').trim();
    const snapshot = deleteManualWaRegistration(id);
    res.json({ snapshot });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menghapus data pendaftaran manual.';
    res.status(400).json({ error: msg });
  }
});

app.get('/api/manual-registrations/export.xlsx', (_req, res) => {
  try {
    const snap = getManualWaRegistrationsSnapshot();
    const rows = snap.records.map((r, idx) => ({
      No: idx + 1,
      'Tanggal Daftar': new Date(r.registeredAt).toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
      }),
      'Nama Anak': r.namaAnak,
      'Nama Wali': r.namaWali,
      'No. WhatsApp': r.displayPhone,
      'Asal Sekolah': r.sekolah,
      'Jenjang / Kelas': r.jenjangKelas,
      'Bidang / Mapel': r.mapel,
      'Alamat / Domisili': r.alamat,
      Status:
        r.status === 'terdaftar_cbt'
          ? 'Terdaftar CBT'
          : r.status === 'diproses'
            ? 'Diproses'
            : 'Baru Masuk',
      Sumber: r.source === 'wa_auto' ? 'Otomatis WA' : 'Input Admin',
      Catatan: r.catatan || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(
      rows.length > 0
        ? rows
        : [
            {
              No: '',
              'Tanggal Daftar': '',
              'Nama Anak': 'Belum ada data pendaftaran manual WA',
              'Nama Wali': '',
              'No. WhatsApp': '',
              'Asal Sekolah': '',
              'Jenjang / Kelas': '',
              'Bidang / Mapel': '',
              'Alamat / Domisili': '',
              Status: '',
              Sumber: '',
              Catatan: '',
            },
          ],
    );
    ws['!cols'] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 26 },
      { wch: 22 },
      { wch: 18 },
      { wch: 24 },
      { wch: 16 },
      { wch: 20 },
      { wch: 28 },
      { wch: 15 },
      { wch: 14 },
      { wch: 26 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Manual WA');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="daftar-manual-wa-osn-2026.xlsx"',
    );
    res.send(buffer);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengekspor Excel.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/manual-registrations/export.pdf', (_req, res) => {
  try {
    const snap = getManualWaRegistrationsSnapshot();
    const pdfBytes = buildManualRegistrationsPdfBytes({
      records: snap.records,
      totalCount: snap.totalCount,
      baruCount: snap.baruCount,
      diprosesCount: snap.diprosesCount,
      terdaftarCount: snap.terdaftarCount,
      printedAtLabel: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }),
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="daftar-manual-wa-osn-2026.pdf"',
    );
    res.send(Buffer.from(pdfBytes));
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal mengekspor PDF.';
    res.status(500).json({ error: msg });
  }
});

// --- Master Export PDF Super Detail, Handover Dashboard Login CBT OSN & Pembelajaran Riwayat Obrolan CS AI ---

app.get('/api/bot/cbt-export/bundle', async (_req, res) => {
  try {
    const waState = getRealWaState();
    const bundle = await buildMasterCbtExportBundle(waState.messagesByJid);
    res.json({
      bundle,
      pdfUrl: '/api/bot/cbt-export/pdf',
      staticPdfUrl: '/assets/exports/Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf',
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal menyusun bundel export Dashboard CBT OSN.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/cbt-export/pdf', async (_req, res) => {
  try {
    const waState = getRealWaState();
    const bundle = await buildMasterCbtExportBundle(waState.messagesByJid);
    const pdfBuffer = await generateCbtMasterExportPdfBuffer(bundle);
    try {
      saveStaticCbtExportPdfCopy(pdfBuffer);
    } catch {
      // ignore static disk mirror write errors in read-only runtimes
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf"',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdfBuffer);
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal menghasilkan dokumen PDF super detail Dashboard CBT OSN.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/cbt-export/handover', async (_req, res) => {
  try {
    const waState = getRealWaState();
    const bundle = await buildMasterCbtExportBundle(waState.messagesByJid);
    let staticPdfUrl = '/assets/exports/Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf';
    try {
      const pdfBuffer = await generateCbtMasterExportPdfBuffer(bundle);
      const saved = saveStaticCbtExportPdfCopy(pdfBuffer);
      staticPdfUrl = saved.relativePublicUrl;
    } catch {
      // continue handover even if static copy fails
    }
    const handover = await handoverAllDataToCbtOsnDashboard(bundle);
    const refreshedBundle = await buildMasterCbtExportBundle(waState.messagesByJid);
    res.json({
      handover,
      bundle: refreshedBundle,
      summary: refreshedBundle.summary,
      pdfUrl: '/api/bot/cbt-export/pdf',
      staticPdfUrl,
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal menyerahkan data ke DASHBOARD LOGIN CBT OSN.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/chat-learning', async (_req, res) => {
  try {
    const cached = getChatHistoryLearningSnapshotCached();
    if (cached.totalMessagesAnalyzed === 0) {
      const waState = getRealWaState();
      const fresh = await refreshChatHistoryLearningSnapshot(waState.messagesByJid);
      res.json({ snapshot: fresh });
      return;
    }
    res.json({ snapshot: cached });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal memuat pengetahuan riwayat obrolan WA CS AI.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/chat-learning/refresh', async (_req, res) => {
  try {
    const waState = getRealWaState();
    const snapshot = await refreshChatHistoryLearningSnapshot(waState.messagesByJid);
    res.json({ snapshot });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal mempelajari ulang seluruh riwayat obrolan WA CS AI.';
    res.status(500).json({ error: msg });
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    ensureBackgroundDaemonsStarted();
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
