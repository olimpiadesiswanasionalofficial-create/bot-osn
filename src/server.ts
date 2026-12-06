import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import {
  buildExcelTemplateCsv,
  buildLupaIdSyncedReply,
  evaluateSopSpecialTransition,
  findSyncedParticipant,
  formatSyncedDatabaseContextForAi,
  matchAutomationAutoReply,
  matchWorkflowRule,
  needsLiveCbtCrossCheck,
  parseBroadcastPhoneListCsv,
  parseExternalSyncPayload,
  parseWhatsAppCommand,
  renderWorkflowVariables,
  sanitizeExamDurationFromReply,
  validateBroadcastPayload,
  validateCompetitionInput,
  validateScoreReportInput,
} from './app/core/osn-logic';
import type {
  AiThinkingPreset,
  AutomationAutoReplyMode,
  BroadcastAttachmentPayload,
  BroadcastTargetMode,
  EmojiUsageMode,
  FunnelPhase,
  OsnBidang,
  OsnStage,
  OutsideHoursMode,
  PersonaLanguage,
  PersonaTone,
  ScheduledRecurrence,
  SyncedGeneralInfoItem,
  WorkflowActionType,
  WorkflowScope,
  WorkflowTriggerType,
} from './app/core/osn-models';
import {
  addCompetition,
  addStudyMaterial,
  addWarmTargets,
  applyOsnMenuAutomationPreset,
  assignContactLabels,
  broadcastWhatsApp,
  clearParticipantState,
  clearWarmLogs,
  createBroadcastJob,
  createCustomLabelDefinition,
  createScheduledMessage,
  deleteAutomationRule,
  deleteBroadcastJob,
  deleteBroadcastTemplate,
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
  getDashboardSummary,
  getExternalBridgeSnapshot,
  getLabelsSnapshot,
  getParticipantStates,
  getUnifiedExternalExportPayload,
  getWaAnalyticsSummarySnapshot,
  getWorkflowExecutionLogs,
  handleBotInteraction,
  incrementAutomationRuleHit,
  logNotification,
  markScheduledMessageResend,
  recomputeAllAutoLabels,
  recordScoreReport,
  registerSseClient,
  removeCompetition,
  resolveLabelContactKey,
  saveBroadcastTemplate,
  stopBroadcastJob,
  syncParticipantStateWithDb,
  toggleArchiveSimConversation,
  toggleAutomationRule,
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
  upsertAutomationRule,
  upsertParticipantStateManual,
  upsertSyncedInfoItems,
  upsertSyncedParticipants,
  upsertWorkflowRule,
} from './db/repository.js';
import { getOrCreateUser } from './db/users.js';
import {
  buildNonSurrenderFallbackReply,
  generateOsnStudyModule,
  solveOsnQueryWithHighThinking,
} from './lib/gemini.js';
import { optionalAuth, requireAuth, type AuthRequest } from './middleware/auth.js';
import {
  crossCheckExternalCbtDataNow,
  syncFromExternalAppNow,
} from './server/external-bridge.js';
import {
  createWhatsAppChannel,
  deleteRealWaChat,
  disconnectWaGateway,
  dispatchFollowupBroadcast,
  fetchOlderHistoryForChat,
  forceRefreshAllAvatarsAndSync,
  getAvatarImage,
  getBackgroundDaemonStatus,
  getJoinedWaGroupsWithMembers,
  getLiveWarmSnapshot,
  getRealWaState,
  getWaMediaContent,
  getWaQrState,
  getWaQueueStats,
  isWaSocketReadyForWarm,
  joinWhatsAppChannelByInvite,
  postWhatsAppStatus,
  previewWarmMessage,
  refreshWaQrSession,
  requestWaPairingCode,
  rescheduleWarmDaemon,
  runAutomationScheduleCycleNow,
  saveWarmConfigAndReschedule,
  sendMediaViaWhatsAppGateway,
  sendViaWhatsAppGateway,
  sendWhatsAppChannelPost,
  startAutomationScheduleLoop,
  startBackgroundBotDaemon,
  startBroadcastExecutionLoop,
  toggleArchiveRealWaChat,
  togglePinRealWaChat,
  togglePinRealWaMessage,
  triggerWarmCycle,
} from './server/wa-gateway.js';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

// Jalankan daemon Bot WhatsApp & jadwal otomatisasi secara otomatis di latar belakang tanpa menunggu UI dibuka
startBackgroundBotDaemon();
startAutomationScheduleLoop();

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

app.get('/api/bot/analytics', (_req, res) => {
  res.json({ analytics: getWaAnalyticsSummarySnapshot(getWaQueueStats()) });
});

app.get('/api/bot/qr', async (_req, res) => {
  try {
    const waQr = await getWaQrState(true);
    res.json({ waQr });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal memuat kode QR WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/qr/refresh', async (_req, res) => {
  try {
    const waQr = await refreshWaQrSession();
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
    const waQr = await requestWaPairingCode(phoneNumber);
    res.json({ waQr });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal membuat kode tautan WhatsApp 8-digit.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/bot/disconnect', async (_req, res) => {
  try {
    const waQr = await disconnectWaGateway();
    res.json({ botConfig: getBotConfig(), waQr });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Gagal memutuskan tautan WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.get('/api/bot/wa-state', (_req, res) => {
  res.json(getRealWaState());
});

app.post('/api/bot/wa-status', async (req, res) => {
  try {
    const body = req.body ?? {};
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
    const state = await joinWhatsAppChannelByInvite(invite);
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
    const state = await createWhatsAppChannel({ name, description });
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
    const state = await sendWhatsAppChannelPost({ channelJid, text });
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
  const avatar = await getAvatarImage(jid);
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

  const media = await getWaMediaContent(jid, id);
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

app.post('/api/bot/wa-sync', async (_req, res) => {
  try {
    const state = await forceRefreshAllAvatarsAndSync();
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
    const jid = String(body.jid ?? '').trim();
    const text = String(body.text ?? '').trim();
    if (!jid || !text) {
      res.status(400).json({ error: 'JID dan isi pesan WhatsApp wajib diisi.' });
      return;
    }
    const sent = await sendViaWhatsAppGateway(jid, text);
    if (!sent) {
      res.status(503).json({
        error: 'Perangkat WhatsApp belum terhubung melalui scan barcode QR.',
      });
      return;
    }
    res.status(201).json({ sent, state: getRealWaState() });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim pesan WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/wa-send-media', async (req, res) => {
  try {
    const body = req.body ?? {};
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
    });
    if (!sent) {
      res.status(503).json({
        error: 'Perangkat WhatsApp belum terhubung melalui scan barcode QR.',
      });
      return;
    }
    res.status(201).json({ sent, state: getRealWaState() });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Gagal mengirim media WhatsApp.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/wa-history', async (req, res) => {
  try {
    const body = req.body ?? {};
    const jid = String(body.jid ?? '').trim();
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const result = await fetchOlderHistoryForChat(jid);
    res.json({ ...result, state: getRealWaState() });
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

    const result = await dispatchFollowupBroadcast({ stage, targetJidOrPhone });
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
    sopVersion: 'lkp-prestasi-v6',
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
  });

  res.json({
    workflow: updated,
    logs: getWorkflowExecutionLogs(),
    participantStates: getParticipantStates(),
  });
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

    if (needsLiveCbtCrossCheck(text, Boolean(matchedSyncedParticipant))) {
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

    if (match.handoffTriggered) {
      const org = config.organizationName || 'Tim Pusat LKP Prestasi Nusantara';
      replyPreview = `Terima kasih banyak sudah menghubungi kami ya Bunda/Ayah 🙏😊. Permintaan Bunda/Ayah langsung kami teruskan ke tim pusat ${org} agar segera dibantu lebih lanjut. Mohon ditunggu sebentar dengan tenang ya Bunda/Ayah ✨`;
      modelUsed = 'Eskalasi Human Handoff';
    } else if (match.outsideHoursTriggered) {
      replyPreview = renderWorkflowVariables(
        config.outsideHoursMessage ||
          `Layanan admin aktif pukul ${config.workingHoursStart}–${config.workingHoursEnd} WIB.`,
        { senderName: 'Bunda/Ayah', phone: jidOrPhone, config, state: tracked.state },
      );
      modelUsed = 'Balasan Luar Jam Operasional';
    } else if (isSyncedIdLookupIntent && matchedSyncedParticipant) {
      replyPreview = buildLupaIdSyncedReply(matchedSyncedParticipant);
      modelUsed = 'Cross-Check Live CBT OSN (https://ujiancbt.ai.studio/)';
    } else if (automationMatch.matched && automationMatch.replyText) {
      replyPreview = renderWorkflowVariables(automationMatch.replyText, {
        senderName: 'Bunda/Ayah',
        phone: jidOrPhone,
        config,
        state: tracked.state,
      });
      if (automationMatch.rule) {
        incrementAutomationRuleHit(automationMatch.rule.id);
      }
      modelUsed = automationMatch.rule
        ? `Automation Auto Reply (${automationMatch.rule.menuTitle || automationMatch.rule.id})`
        : 'Automation Auto Reply (Reply All)';
    } else if (specialSop?.triggered) {
      replyPreview = renderWorkflowVariables(specialSop.replyTemplate, {
        senderName: 'Bunda/Ayah',
        phone: jidOrPhone,
        config,
        state: tracked.state,
      });
      modelUsed = specialSop.ruleName;
    } else if (rule?.actionType === 'fixed_template' && (rule.id !== 'sop-faq-lupa-id' || matchedSyncedParticipant)) {
      replyPreview = renderWorkflowVariables(rule.actionPayload || config.welcomeMessageText, {
        senderName: 'Bunda/Ayah',
        phone: jidOrPhone,
        config,
        state: tracked.state,
      });
      modelUsed = 'Template SOP Workflow';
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
      try {
        const aiRes = await solveOsnQueryWithHighThinking({
          bidang: 'Matematika & Sains OSN',
          query:
            cleanQuery ||
            (hasImage ? 'Analisis screenshot/gambar yang diunggah Bunda/Ayah pada uji sandbox.' : 'Halo'),
          contextHint: `Simulasi Sandbox Sapaan Wajib: Bunda/Ayah (${isGroup ? 'Grup' : 'Pribadi'})`,
          systemInstructionOverride: config.systemInstruction,
          thinkingLevel: config.thinkingLevel,
          responseStyle: config.responseStyle,
          rulePromptSuffix: rule?.actionPayload,
          botPersonaName: config.botPersonaName,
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
          syncedDatabaseContext: formatSyncedDatabaseContextForAi(
            matchedSyncedParticipant,
            dbSnapshot.infoItems,
            dbSnapshot.participants.length,
            crossCheckMeta,
          ),
          timeoutMs: 7000,
        });
        replyPreview = sanitizeExamDurationFromReply(aiRes.answer);
        modelUsed = aiRes.modelUsed;
      } catch {
        const matchedSummary = matchedSyncedParticipant
          ? `• *Nama*: ${matchedSyncedParticipant.namaSiswa} (${matchedSyncedParticipant.jenjangKelas})\n• *Token / ID*: *${matchedSyncedParticipant.idPeserta}*\n• *Status*: ${matchedSyncedParticipant.statusPendaftaran} · ${matchedSyncedParticipant.statusSimulasi}`
          : null;
        replyPreview = buildNonSurrenderFallbackReply({
          query: cleanQuery || text,
          senderName: 'Bunda/Ayah',
          portalUrl: config.registrationPortalUrl || 'https://ujiancbt.ai.studio/',
          matchedParticipantSummary: matchedSummary,
        });
        modelUsed = 'Respon Cepat Solutif Tervalidasi CBT OSN';
      }
    }

    res.json({
      allowed: true,
      blockReason: null,
      matchedRule: rule,
      replyPreview,
      modelUsed,
      handoffTriggered: Boolean(match.handoffTriggered),
      outsideHoursTriggered: Boolean(match.outsideHoursTriggered),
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

// --- Chat & Message Controls: Delete Chat, Archive Chat, Pin Chat/Message (Max 5) ---
app.post('/api/bot/wa-chats/pin', async (req, res) => {
  try {
    const jid = String(req.body?.jid ?? '').trim();
    const pinned = Boolean(req.body?.pinned ?? true);
    if (!jid) {
      res.status(400).json({ error: 'JID chat wajib diisi.' });
      return;
    }
    const realWa = await togglePinRealWaChat(jid, pinned);
    res.json({ realWa });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal menyematkan chat WhatsApp.';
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
    const realWa = await toggleArchiveRealWaChat(jid, archived);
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
    const realWa = await deleteRealWaChat(jid);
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
    const realWa = await deleteRealWaChat(jid);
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
    const realWa = togglePinRealWaMessage(jid, messageId, pinned);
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
    res.json(payload);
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

app.get('/api/bot/broadcasts', async (_req, res) => {
  try {
    const groups = await getJoinedWaGroupsWithMembers();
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
      const groups = await getJoinedWaGroupsWithMembers();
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
        const groups = await getJoinedWaGroupsWithMembers();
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
      minIntervalSeconds: Number(body.minIntervalSeconds ?? 6),
      maxIntervalSeconds: Number(body.maxIntervalSeconds ?? 10),
      targets,
    });

    void startBroadcastExecutionLoop(job.id, {
      attachmentDataUrl: attachment?.dataUrl,
      voiceAudioDataUrl,
      voiceAudioMime,
    });

    const groups = await getJoinedWaGroupsWithMembers().catch(() => []);
    res.status(201).json({ job, snapshot: getBroadcastSnapshot(groups) });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Gagal memulai broadcast pesan.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/bot/broadcasts/jobs/:id/stop', async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const groups = await getJoinedWaGroupsWithMembers().catch(() => []);
  const snapshot = stopBroadcastJob(id);
  res.json({ snapshot: { ...snapshot, groups } });
});

app.delete('/api/bot/broadcasts/jobs/:id', async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const groups = await getJoinedWaGroupsWithMembers().catch(() => []);
  const snapshot = deleteBroadcastJob(id);
  res.json({ snapshot: { ...snapshot, groups } });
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
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
