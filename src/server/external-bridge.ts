import { parseExternalSyncPayload } from '../app/core/osn-logic';
import type { ExternalDatabaseSnapshot } from '../app/core/osn-models';
import {
  getExternalBridgeSnapshot,
  recomputeAllAutoLabels,
  updateExternalBridgeConfig,
  upsertSyncedInfoItems,
  upsertSyncedParticipants,
} from '../db/repository.js';

let syncInFlight: Promise<ExternalDatabaseSnapshot> | null = null;
let syncLoopTimer: ReturnType<typeof setInterval> | null = null;

function isStudioEditorUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes('ai.studio/apps/') || lower.includes('aistudio.google.com');
}

function buildHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (apiKey.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    headers['x-api-key'] = apiKey.trim();
  }
  return headers;
}

async function fetchJsonEndpoint(
  baseUrl: string,
  paths: string[],
  apiKey: string,
  timeoutMs = 8000,
): Promise<{ ok: boolean; status: number; data?: unknown; usedPath?: string; error?: string }> {
  const headers = buildHeaders(apiKey);
  let lastError = 'Endpoint tidak merespons.';
  let lastStatus = 0;

  for (const rawPath of paths) {
    const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    const targetUrl = `${baseUrl}${path}`;
    try {
      const resp = await fetch(targetUrl, {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      lastStatus = resp.status;

      if (resp.status >= 300 && resp.status < 400) {
        lastError = `Endpoint ${path} mengarahkan ke halaman login (${resp.status}). Pastikan URL berasal dari server/Cloud Run publik atau aktifkan push webhook.`;
        continue;
      }

      if (!resp.ok) {
        lastError = `HTTP ${resp.status} pada ${path}`;
        continue;
      }

      const contentType = resp.headers.get('content-type') || '';
      const rawText = await resp.text();
      if (!contentType.includes('application/json') && rawText.trim().startsWith('<')) {
        lastError = `Endpoint ${path} mengembalikan HTML, bukan JSON API.`;
        continue;
      }

      const parsed = JSON.parse(rawText) as unknown;
      return { ok: true, status: resp.status, data: parsed, usedPath: path };
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : 'Gagal menghubungi endpoint.';
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (isStudioEditorUrl(trimmed)) return trimmed.replace(/\/+$/, '');
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

export async function syncFromExternalAppNow(opts?: {
  timeoutMs?: number;
}): Promise<ExternalDatabaseSnapshot> {
  if (syncInFlight) return syncInFlight;
  const timeoutMs = opts?.timeoutMs ?? 8000;

  syncInFlight = (async () => {
    const current = getExternalBridgeSnapshot();
    const cfg = current.config;
    const envBase = process.env['OSN_EXTERNAL_APP_URL'] || 'https://ujiancbt.ai.studio';
    const rawBase = normalizeBaseUrl(cfg.apiBaseUrl || envBase);

    if (!rawBase) {
      return updateExternalBridgeConfig({
        syncStatus: 'menunggu_url_endpoint',
        lastSyncMessage:
          'Belum ada URL endpoint Dashboard Login CBT OSN (https://ujiancbt.ai.studio/). Isi URL live atau kirim data via Webhook Push / Impor JSON.',
      });
    }

    if (isStudioEditorUrl(rawBase)) {
      return updateExternalBridgeConfig({
        syncStatus: 'menunggu_url_endpoint',
        lastSyncMessage:
          'URL ai.studio/apps/... adalah halaman editor yang terkunci login Google. Gunakan URL live app (https://ujiancbt.ai.studio/) atau pasang Webhook Push.',
      });
    }

    if (!rawBase.startsWith('http://') && !rawBase.startsWith('https://')) {
      return updateExternalBridgeConfig({
        syncStatus: 'gagal',
        lastSyncMessage: 'URL endpoint harus diawali dengan https:// atau http://.',
      });
    }

    updateExternalBridgeConfig({
      syncStatus: 'sinkronisasi',
      lastSyncMessage: `Menarik data dari ${rawBase}...`,
    });

    const pPaths = Array.from(
      new Set(
        [
          cfg.participantsEndpoint || '/api/admin/data',
          '/api/admin/data',
          '/api/admin/backup/export',
          '/api/participants',
          '/api/peserta',
          '/api/students',
          '/api/osn/summary',
          '/api/dashboard',
          '/api/export',
          '/api/data',
        ].filter(Boolean),
      ),
    );

    const pRes = await fetchJsonEndpoint(rawBase, pPaths, cfg.syncApiKey, timeoutMs);
    let totalParticipantsAdded = 0;
    let totalInfoAdded = 0;

    if (!pRes.ok) {
      return updateExternalBridgeConfig({
        syncStatus: 'gagal',
        lastSyncAt: new Date().toISOString(),
        lastSyncMessage: `Gagal menarik data peserta dari ${rawBase}: ${pRes.error}`,
      });
    }

    const parsedPrimary = parseExternalSyncPayload(pRes.data, cfg.targetAppId);
    if (parsedPrimary.participants.length > 0) {
      upsertSyncedParticipants(parsedPrimary.participants, false);
      totalParticipantsAdded += parsedPrimary.participants.length;
    }
    if (parsedPrimary.infoItems.length > 0) {
      upsertSyncedInfoItems(parsedPrimary.infoItems, false);
      totalInfoAdded += parsedPrimary.infoItems.length;
    }

    const infoEp = (cfg.infoEndpoint || '/api/config/public').trim();
    if (infoEp && infoEp !== pRes.usedPath) {
      const iRes = await fetchJsonEndpoint(
        rawBase,
        Array.from(
          new Set([
            infoEp,
            '/api/config/public',
            '/api/info',
            '/api/pengumuman',
            '/api/announcements',
            '/api/competitions',
          ]),
        ),
        cfg.syncApiKey,
        timeoutMs,
      );
      if (iRes.ok && iRes.data) {
        const parsedInfo = parseExternalSyncPayload(iRes.data, cfg.targetAppId);
        if (parsedInfo.participants.length > 0) {
          upsertSyncedParticipants(parsedInfo.participants, false);
          totalParticipantsAdded += parsedInfo.participants.length;
        }
        if (parsedInfo.infoItems.length > 0) {
          upsertSyncedInfoItems(parsedInfo.infoItems, false);
          totalInfoAdded += parsedInfo.infoItems.length;
        }
      }
    }

    const finalCount = totalParticipantsAdded + totalInfoAdded;
    recomputeAllAutoLabels();
    return updateExternalBridgeConfig({
      syncStatus: 'terhubung',
      lastSyncAt: new Date().toISOString(),
      lastSyncCount: finalCount,
      lastSyncMessage: `Sinkronisasi CBT OSN berhasil dari ${rawBase}${pRes.usedPath}: ${totalParticipantsAdded} peserta & ${totalInfoAdded} info diperbarui.`,
    });
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

export async function crossCheckExternalCbtDataNow(opts?: {
  maxAgeMs?: number;
  force?: boolean;
  timeoutMs?: number;
}): Promise<{
  snapshot: ExternalDatabaseSnapshot;
  crossCheckedLive: boolean;
  latencyMs: number;
  sourceUrl: string;
  checkedAt: string;
}> {
  const startedAt = Date.now();
  const maxAgeMs = opts?.maxAgeMs ?? 12_000;
  const timeoutMs = opts?.timeoutMs ?? 3800;
  const current = getExternalBridgeSnapshot();
  const sourceBase =
    normalizeBaseUrl(
      current.config.apiBaseUrl || process.env['OSN_EXTERNAL_APP_URL'] || 'https://ujiancbt.ai.studio',
    ) || 'https://ujiancbt.ai.studio';
  const sourceUrl = `${sourceBase}/`;
  const lastMs = current.config.lastSyncAt ? Date.parse(current.config.lastSyncAt) : 0;
  const isFreshEnough =
    !opts?.force &&
    current.config.syncStatus === 'terhubung' &&
    lastMs > 0 &&
    Date.now() - lastMs <= maxAgeMs &&
    current.participants.length > 0;

  if (isFreshEnough) {
    return {
      snapshot: current,
      crossCheckedLive: true,
      latencyMs: Date.now() - startedAt,
      sourceUrl,
      checkedAt: current.config.lastSyncAt || new Date().toISOString(),
    };
  }

  if (!current.config.enabled || isStudioEditorUrl(sourceBase)) {
    return {
      snapshot: current,
      crossCheckedLive: false,
      latencyMs: Date.now() - startedAt,
      sourceUrl,
      checkedAt: current.config.lastSyncAt || new Date().toISOString(),
    };
  }

  try {
    const synced = await syncFromExternalAppNow({ timeoutMs });
    return {
      snapshot: synced,
      crossCheckedLive: synced.config.syncStatus === 'terhubung',
      latencyMs: Date.now() - startedAt,
      sourceUrl,
      checkedAt: synced.config.lastSyncAt || new Date().toISOString(),
    };
  } catch {
    const latest = getExternalBridgeSnapshot();
    return {
      snapshot: latest,
      crossCheckedLive: false,
      latencyMs: Date.now() - startedAt,
      sourceUrl,
      checkedAt: latest.config.lastSyncAt || new Date().toISOString(),
    };
  }
}

export async function pushUpdateToExternalApp(
  event: string,
  payload: unknown,
): Promise<void> {
  const cfg = getExternalBridgeSnapshot().config;
  const envBase = process.env['OSN_EXTERNAL_APP_URL'] || '';
  const rawBase = normalizeBaseUrl(cfg.apiBaseUrl || envBase);
  if (!cfg.enabled || !rawBase || isStudioEditorUrl(rawBase)) return;
  if (!rawBase.startsWith('http://') && !rawBase.startsWith('https://')) return;

  try {
    await fetch(`${rawBase}/api/webhook/wa-bot`, {
      method: 'POST',
      headers: {
        ...buildHeaders(cfg.syncApiKey),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sourceApp: 'wa-bot-osn',
        targetAppId: cfg.targetAppId,
        event,
        payload,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Best-effort outbound push; never block WhatsApp auto-reply
  }
}

export function startExternalBridgeSyncLoop(): void {
  if (syncLoopTimer) return;
  const initialCfg = getExternalBridgeSnapshot().config;
  const initialBase = normalizeBaseUrl(
    initialCfg.apiBaseUrl || process.env['OSN_EXTERNAL_APP_URL'] || '',
  );
  if (initialCfg.enabled && initialBase && !isStudioEditorUrl(initialBase)) {
    void syncFromExternalAppNow();
  }

  syncLoopTimer = setInterval(() => {
    const cfg = getExternalBridgeSnapshot().config;
    const rawBase = normalizeBaseUrl(cfg.apiBaseUrl || process.env['OSN_EXTERNAL_APP_URL'] || '');
    if (!cfg.enabled || !rawBase || isStudioEditorUrl(rawBase)) return;

    const intervalMs = Math.max(10, cfg.autoSyncIntervalSeconds || 15) * 1000;
    const lastMs = cfg.lastSyncAt ? Date.parse(cfg.lastSyncAt) : 0;
    if (!lastMs || Date.now() - lastMs >= intervalMs) {
      void syncFromExternalAppNow();
    }
  }, 10_000);
}
