import type {
  WaAccountSessionSummary,
  WaMultiSessionSnapshot,
  WaQrState,
} from './osn-models';

export const DEFAULT_WA_SESSION_ID = 'default';
export const DEFAULT_WA_SESSION_LABEL = 'Akun Utama';
export const MAX_WA_SESSIONS = 10;

export function sanitizeWaSessionId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || `akun-${Date.now().toString(36)}`;
}

export function resolveDefaultWaSessionLabel(
  existingCount: number,
  customLabel?: string | null,
): string {
  const trimmed = customLabel?.trim().slice(0, 40) ?? '';
  if (trimmed) return trimmed;
  if (existingCount === 0) return DEFAULT_WA_SESSION_LABEL;
  return `Akun WA ${existingCount + 1}`;
}

export function generateNewWaSessionId(
  label: string,
  existingIds: Iterable<string>,
): string {
  const used = new Set(Array.from(existingIds, (id) => id.toLowerCase()));
  const baseSlug = sanitizeWaSessionId(label || 'akun-wa');
  const candidateBase = baseSlug === DEFAULT_WA_SESSION_ID ? 'akun-2' : baseSlug;
  if (!used.has(candidateBase)) {
    return candidateBase;
  }
  let suffix = 2;
  while (used.has(`${candidateBase}-${suffix}`)) {
    suffix += 1;
  }
  return `${candidateBase}-${suffix}`;
}

export function resolveWaSessionStoragePaths(
  baseSessionDir: string,
  sessionId: string,
): {
  sessionDir: string;
  authDir: string;
  storeFile: string;
  mediaIndexFile: string;
} {
  const cleanBase = baseSessionDir.replace(/\/+$/, '');
  const cleanId = sessionId.trim() || DEFAULT_WA_SESSION_ID;
  if (cleanId === DEFAULT_WA_SESSION_ID) {
    return {
      sessionDir: cleanBase,
      authDir: `${cleanBase}/auth`,
      storeFile: `${cleanBase}/osn-wa-store.json`,
      mediaIndexFile: `${cleanBase}/osn-wa-media-index.json`,
    };
  }
  const safeId = sanitizeWaSessionId(cleanId);
  const sessionDir = `${cleanBase}/sessions/${safeId}`;
  return {
    sessionDir,
    authDir: `${sessionDir}/auth`,
    storeFile: `${sessionDir}/osn-wa-store.json`,
    mediaIndexFile: `${sessionDir}/osn-wa-media-index.json`,
  };
}

export function buildWaSessionsSnapshot(
  sessions: WaAccountSessionSummary[],
  requestedActiveId: string,
  updatedAt = new Date().toISOString(),
): WaMultiSessionSnapshot {
  const ordered = [...sessions].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const activeExists = ordered.some((s) => s.id === requestedActiveId);
  const resolvedActiveId = activeExists
    ? requestedActiveId
    : (ordered[0]?.id ?? DEFAULT_WA_SESSION_ID);

  let connectedCount = 0;
  const normalized = ordered.map((s) => {
    if (s.status === 'connected') connectedCount += 1;
    return {
      ...s,
      isActive: s.id === resolvedActiveId,
    };
  });

  return {
    activeSessionId: resolvedActiveId,
    connectedCount,
    sessions: normalized,
    updatedAt,
  };
}

export function resolveFallbackActiveSessionId(
  sessions: { id: string; status: WaQrState['status']; isDefault?: boolean }[],
  removingId: string,
): string {
  const remaining = sessions.filter((s) => s.id !== removingId);
  if (remaining.length === 0) return DEFAULT_WA_SESSION_ID;
  const connected = remaining.find((s) => s.status === 'connected');
  if (connected) return connected.id;
  const def = remaining.find((s) => s.isDefault || s.id === DEFAULT_WA_SESSION_ID);
  if (def) return def.id;
  return remaining[0].id;
}

export function pickPreferredConnectedSessionId(
  sessions: { id: string; status: WaQrState['status'] }[],
  preferredSessionId?: string | null,
  activeSessionId?: string | null,
): string | null {
  if (preferredSessionId) {
    const preferred = sessions.find(
      (s) => s.id === preferredSessionId && s.status === 'connected',
    );
    if (preferred) return preferred.id;
  }
  if (activeSessionId) {
    const active = sessions.find(
      (s) => s.id === activeSessionId && s.status === 'connected',
    );
    if (active) return active.id;
  }
  const firstConnected = sessions.find((s) => s.status === 'connected');
  return firstConnected?.id ?? null;
}

export function buildSessionScopedUrl(
  basePath: string,
  params: Record<string, string | undefined | null>,
  sessionId?: string | null,
): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      search.set(k, v);
    }
  }
  if (sessionId && sessionId.trim()) {
    search.set('sessionId', sessionId.trim());
  }
  const qs = search.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export const BROADCAST_SECONDARY_SLOT_LIMIT = 2;

export function isPrimaryWaSession(session: {
  id: string;
  isDefault?: boolean;
}): boolean {
  return Boolean(session.isDefault) || session.id.trim() === DEFAULT_WA_SESSION_ID;
}

/**
 * Selects strictly Akun ke-2 and Akun ke-3 (the first 2 non-primary sessions
 * ordered deterministically by createdAt ascending). Never returns Akun Utama.
 */
export function selectBroadcastEligibleSessions(
  sessions: WaAccountSessionSummary[],
): WaAccountSessionSummary[] {
  return [...sessions]
    .filter((s) => !isPrimaryWaSession(s))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, BROADCAST_SECONDARY_SLOT_LIMIT);
}

export interface BroadcastSenderPoolResolution {
  ok: boolean;
  eligibleSessions: WaAccountSessionSummary[];
  senderSessions: WaAccountSessionSummary[];
  primaryBlocked: boolean;
  error?: string;
}

/**
 * Resolves the connected WhatsApp sender pool for Broadcast campaigns.
 * Enforces strict policy: ONLY Akun ke-2 and Akun ke-3 may send broadcasts;
 * Akun Utama (default / isDefault) is strictly forbidden and never used as fallback.
 */
export function resolveBroadcastSenderPool(
  sessions: WaAccountSessionSummary[],
  requestedSessionIds?: string[] | null,
): BroadcastSenderPoolResolution {
  const eligibleSessions = selectBroadcastEligibleSessions(sessions);
  const cleanedRequested = Array.from(
    new Set(
      (requestedSessionIds ?? [])
        .map((id) => String(id ?? '').trim())
        .filter(Boolean),
    ),
  );

  const primaryBlocked = cleanedRequested.some((reqId) => {
    if (reqId === DEFAULT_WA_SESSION_ID) return true;
    const match = sessions.find((s) => s.id === reqId);
    return match ? isPrimaryWaSession(match) : false;
  });

  if (cleanedRequested.length > 0) {
    const requestedEligible = eligibleSessions.filter((s) =>
      cleanedRequested.includes(s.id),
    );
    if (requestedEligible.length === 0) {
      return {
        ok: false,
        eligibleSessions,
        senderSessions: [],
        primaryBlocked,
        error: primaryBlocked
          ? 'Akun Utama tidak diizinkan untuk mengirim broadcast agar nomor utama tetap aman. Gunakan Akun ke-2 dan/atau Akun ke-3.'
          : 'Akun pengirim broadcast yang dipilih bukan Akun ke-2 atau Akun ke-3. Pilih Akun ke-2 dan/atau Akun ke-3.',
      };
    }

    const connectedRequested = requestedEligible.filter(
      (s) => s.status === 'connected',
    );
    if (connectedRequested.length === 0) {
      return {
        ok: false,
        eligibleSessions,
        senderSessions: [],
        primaryBlocked,
        error:
          'Akun ke-2 / Akun ke-3 yang dipilih belum terhubung QR WhatsApp. Hubungkan Akun ke-2 atau Akun ke-3 terlebih dahulu (Akun Utama tidak digunakan untuk broadcast).',
      };
    }

    return {
      ok: true,
      eligibleSessions,
      senderSessions: connectedRequested,
      primaryBlocked,
    };
  }

  if (eligibleSessions.length === 0) {
    return {
      ok: false,
      eligibleSessions: [],
      senderSessions: [],
      primaryBlocked: false,
      error:
        'Belum ada Akun ke-2 atau Akun ke-3. Buat dan hubungkan QR Akun ke-2 & Akun ke-3 terlebih dahulu — Akun Utama dilindungi dan tidak dipakai untuk broadcast.',
    };
  }

  const connectedEligible = eligibleSessions.filter(
    (s) => s.status === 'connected',
  );
  if (connectedEligible.length === 0) {
    return {
      ok: false,
      eligibleSessions,
      senderSessions: [],
      primaryBlocked: false,
      error:
        'Akun ke-2 dan Akun ke-3 belum terhubung QR WhatsApp. Hubungkan minimal salah satu (Akun ke-2 atau Akun ke-3) agar broadcast berjalan tanpa memakai Akun Utama.',
    };
  }

  return {
    ok: true,
    eligibleSessions,
    senderSessions: connectedEligible,
    primaryBlocked: false,
  };
}

export function pickNextBroadcastSenderSession(
  senderPool: WaAccountSessionSummary[],
  recipientIndex: number,
): WaAccountSessionSummary | null {
  if (senderPool.length === 0) return null;
  const safeIndex = Math.abs(Math.floor(recipientIndex)) % senderPool.length;
  return senderPool[safeIndex] ?? null;
}

export function formatBroadcastSenderSummary(
  senderSessions: { label: string; pairedPhone?: string | null }[],
): string {
  if (senderSessions.length === 0) return 'Belum ada Akun ke-2 / ke-3 terhubung';
  const parts = senderSessions.map((s) =>
    s.pairedPhone ? `${s.label} (${s.pairedPhone})` : s.label,
  );
  return parts.length > 1 ? `Rotasi: ${parts.join(' & ')}` : parts[0];
}

