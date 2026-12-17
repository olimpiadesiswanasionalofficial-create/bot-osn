import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { WaAccountSessionSummary } from './osn-models';
import {
  buildSessionScopedUrl,
  buildWaSessionsSnapshot,
  DEFAULT_WA_SESSION_ID,
  formatBroadcastSenderSummary,
  generateNewWaSessionId,
  isPrimaryWaSession,
  pickNextBroadcastSenderSession,
  pickPreferredConnectedSessionId,
  resolveBroadcastSenderPool,
  resolveDefaultWaSessionLabel,
  resolveFallbackActiveSessionId,
  resolveWaSessionStoragePaths,
  sanitizeWaSessionId,
  selectBroadcastEligibleSessions,
} from './wa-multi-session';

function makeSession(
  id: string,
  label: string,
  status: WaAccountSessionSummary['status'],
  isDefault: boolean,
  createdAt: string,
  pairedPhone?: string | null,
): WaAccountSessionSummary {
  return {
    id,
    label,
    isDefault,
    status,
    pairedPhone: pairedPhone !== undefined ? pairedPhone : status === 'connected' ? '+628111' : null,
    pairedName: status === 'connected' ? label : null,
    selfAvatarUrl: null,
    chatCount: 5,
    unreadTotal: 1,
    hasSavedCredentials: status === 'connected',
    isActive: false,
    createdAt,
    updatedAt: createdAt,
  };
}

describe('wa-multi-session pure helpers', () => {
  it('resolves legacy paths for default session and isolated dirs for secondary sessions', () => {
    const def = resolveWaSessionStoragePaths('/app/.wa-session/', DEFAULT_WA_SESSION_ID);
    assert.equal(def.authDir, '/app/.wa-session/auth');
    assert.equal(def.storeFile, '/app/.wa-session/osn-wa-store.json');
    assert.equal(def.mediaIndexFile, '/app/.wa-session/osn-wa-media-index.json');

    const sec = resolveWaSessionStoragePaths('/app/.wa-session', 'Admin OSN 2');
    assert.equal(sec.sessionDir, '/app/.wa-session/sessions/admin-osn-2');
    assert.equal(sec.authDir, '/app/.wa-session/sessions/admin-osn-2/auth');
    assert.equal(sec.storeFile, '/app/.wa-session/sessions/admin-osn-2/osn-wa-store.json');
  });

  it('generates unique sanitized session IDs and sensible labels', () => {
    assert.equal(sanitizeWaSessionId('  CS Putra / Cabang #1 '), 'cs-putra-cabang-1');
    assert.equal(resolveDefaultWaSessionLabel(0), 'Akun Utama');
    assert.equal(resolveDefaultWaSessionLabel(1), 'Akun WA 2');
    assert.equal(resolveDefaultWaSessionLabel(2, '  Admin VIP  '), 'Admin VIP');

    const first = generateNewWaSessionId('Admin OSN', ['default']);
    assert.equal(first, 'admin-osn');
    const second = generateNewWaSessionId('Admin OSN', ['default', 'admin-osn']);
    assert.equal(second, 'admin-osn-2');
    const defaultCollision = generateNewWaSessionId('default', ['default']);
    assert.equal(defaultCollision, 'akun-2');
  });

  it('builds sorted snapshot with connectedCount and falls back cleanly on missing active id', () => {
    const snap = buildWaSessionsSnapshot(
      [
        makeSession('cs-2', 'cs-2', 'connected', false, '2026-12-08T02:00:00Z'),
        makeSession('default', 'default', 'qr_ready', true, '2026-12-08T01:00:00Z'),
      ],
      'cs-2',
      '2026-12-08T03:00:00Z',
    );
    assert.equal(snap.sessions[0]?.id, 'default');
    assert.equal(snap.sessions[1]?.id, 'cs-2');
    assert.equal(snap.sessions[0]?.isActive, false);
    assert.equal(snap.sessions[1]?.isActive, true);
    assert.equal(snap.connectedCount, 1);

    const fallbackSnap = buildWaSessionsSnapshot(snap.sessions, 'non-existent');
    assert.equal(fallbackSnap.activeSessionId, 'default');
    assert.equal(fallbackSnap.sessions[0]?.isActive, true);
  });

  it('chooses best fallback session when removing active session', () => {
    const next = resolveFallbackActiveSessionId(
      [
        { id: 'default', status: 'qr_ready', isDefault: true },
        { id: 'cs-2', status: 'connected' },
        { id: 'cs-3', status: 'connecting' },
      ],
      'cs-3',
    );
    assert.equal(next, 'cs-2');

    const nextDef = resolveFallbackActiveSessionId(
      [
        { id: 'default', status: 'qr_ready', isDefault: true },
        { id: 'cs-2', status: 'qr_ready' },
      ],
      'cs-2',
    );
    assert.equal(nextDef, 'default');
  });

  it('picks preferred connected session or falls back to any connected session for background dispatch', () => {
    const sessions = [
      { id: 'default', status: 'connected' as const },
      { id: 'cs-2', status: 'qr_ready' as const },
    ];
    // Even if user is currently scanning QR on cs-2, background sender uses connected 'default'
    assert.equal(pickPreferredConnectedSessionId(sessions, null, 'cs-2'), 'default');
    assert.equal(pickPreferredConnectedSessionId(sessions, 'cs-2', 'default'), 'default');

    const bothConnected = [
      { id: 'default', status: 'connected' as const },
      { id: 'cs-2', status: 'connected' as const },
    ];
    assert.equal(pickPreferredConnectedSessionId(bothConnected, null, 'cs-2'), 'cs-2');
    assert.equal(pickPreferredConnectedSessionId(bothConnected, 'default', 'cs-2'), 'default');
    assert.equal(
      pickPreferredConnectedSessionId([{ id: 'default', status: 'qr_ready' }], null, 'default'),
      null,
    );
  });

  it('builds session-scoped avatar and media URLs', () => {
    assert.equal(
      buildSessionScopedUrl('/api/bot/avatar', { jid: '62812@s.whatsapp.net' }, 'cs-2'),
      '/api/bot/avatar?jid=62812%40s.whatsapp.net&sessionId=cs-2',
    );
    assert.equal(
      buildSessionScopedUrl('/api/bot/media', { jid: '62812@s.whatsapp.net', id: 'M1' }, 'default'),
      '/api/bot/media?jid=62812%40s.whatsapp.net&id=M1&sessionId=default',
    );
  });

  it('strictly selects only Akun ke-2 and Akun ke-3 for broadcast and excludes Akun Utama & slot 4+', () => {
    const sessions = [
      makeSession('default', 'Akun Utama', 'connected', true, '2026-12-08T01:00:00Z', '+628111'),
      makeSession('akun-wa-3', 'Akun WA 3', 'connected', false, '2026-12-08T03:00:00Z', '+628333'),
      makeSession('akun-wa-2', 'Akun WA 2', 'connected', false, '2026-12-08T02:00:00Z', '+628222'),
      makeSession('akun-wa-4', 'Akun WA 4', 'connected', false, '2026-12-08T04:00:00Z', '+628444'),
    ];

    assert.equal(isPrimaryWaSession(sessions[0]), true);
    assert.equal(isPrimaryWaSession(sessions[2]), false);

    const eligible = selectBroadcastEligibleSessions(sessions);
    assert.deepEqual(
      eligible.map((s) => s.id),
      ['akun-wa-2', 'akun-wa-3'],
    );
  });

  it('blocks broadcast when only Akun Utama is connected and never falls back to Akun Utama', () => {
    const onlyPrimary = [
      makeSession('default', 'Akun Utama', 'connected', true, '2026-12-08T01:00:00Z', '+628111'),
    ];
    const res1 = resolveBroadcastSenderPool(onlyPrimary);
    assert.equal(res1.ok, false);
    assert.equal(res1.senderSessions.length, 0);
    assert.match(res1.error ?? '', /Akun ke-2/i);

    const primaryConnectedSecondaryDisconnected = [
      makeSession('default', 'Akun Utama', 'connected', true, '2026-12-08T01:00:00Z', '+628111'),
      makeSession('akun-wa-2', 'Akun WA 2', 'qr_ready', false, '2026-12-08T02:00:00Z', null),
      makeSession('akun-wa-3', 'Akun WA 3', 'error', false, '2026-12-08T03:00:00Z', null),
    ];
    const res2 = resolveBroadcastSenderPool(primaryConnectedSecondaryDisconnected);
    assert.equal(res2.ok, false);
    assert.equal(res2.senderSessions.length, 0);
    assert.match(res2.error ?? '', /Akun Utama/i);
  });

  it('rejects explicit default/primary session selection even when secondary sessions exist', () => {
    const sessions = [
      makeSession('default', 'Akun Utama', 'connected', true, '2026-12-08T01:00:00Z', '+628111'),
      makeSession('akun-wa-2', 'Akun WA 2', 'connected', false, '2026-12-08T02:00:00Z', '+628222'),
      makeSession('akun-wa-3', 'Akun WA 3', 'connected', false, '2026-12-08T03:00:00Z', '+628333'),
    ];

    const blocked = resolveBroadcastSenderPool(sessions, ['default']);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.primaryBlocked, true);
    assert.match(blocked.error ?? '', /Akun Utama tidak diizinkan/i);

    // If caller passes default + akun-wa-2, default is stripped and only akun-wa-2 is kept
    const stripped = resolveBroadcastSenderPool(sessions, ['default', 'akun-wa-2']);
    assert.equal(stripped.ok, true);
    assert.equal(stripped.primaryBlocked, true);
    assert.deepEqual(
      stripped.senderSessions.map((s) => s.id),
      ['akun-wa-2'],
    );
  });

  it('rotates round-robin between Akun ke-2 & Akun ke-3 and handles single connected secondary gracefully', () => {
    const bothConnected = [
      makeSession('default', 'Akun Utama', 'connected', true, '2026-12-08T01:00:00Z', '+628111'),
      makeSession('akun-wa-2', 'Akun WA 2', 'connected', false, '2026-12-08T02:00:00Z', '+628222'),
      makeSession('akun-wa-3', 'Akun WA 3', 'connected', false, '2026-12-08T03:00:00Z', '+628333'),
    ];

    const pool = resolveBroadcastSenderPool(bothConnected);
    assert.equal(pool.ok, true);
    assert.deepEqual(
      pool.senderSessions.map((s) => s.id),
      ['akun-wa-2', 'akun-wa-3'],
    );
    assert.equal(pickNextBroadcastSenderSession(pool.senderSessions, 0)?.id, 'akun-wa-2');
    assert.equal(pickNextBroadcastSenderSession(pool.senderSessions, 1)?.id, 'akun-wa-3');
    assert.equal(pickNextBroadcastSenderSession(pool.senderSessions, 2)?.id, 'akun-wa-2');
    assert.equal(pickNextBroadcastSenderSession(pool.senderSessions, 3)?.id, 'akun-wa-3');
    assert.equal(
      formatBroadcastSenderSummary(pool.senderSessions),
      'Rotasi: Akun WA 2 (+628222) & Akun WA 3 (+628333)',
    );

    // If Akun WA 2 drops mid-campaign, Akun WA 3 continues without ever falling back to default
    const onlyThreeConnected = [
      bothConnected[0],
      { ...bothConnected[1], status: 'connecting' as const },
      bothConnected[2],
    ];
    const fallbackPool = resolveBroadcastSenderPool(onlyThreeConnected, ['akun-wa-2', 'akun-wa-3']);
    assert.equal(fallbackPool.ok, true);
    assert.deepEqual(
      fallbackPool.senderSessions.map((s) => s.id),
      ['akun-wa-3'],
    );
    assert.equal(pickNextBroadcastSenderSession(fallbackPool.senderSessions, 0)?.id, 'akun-wa-3');
    assert.equal(pickNextBroadcastSenderSession(fallbackPool.senderSessions, 1)?.id, 'akun-wa-3');
  });
});

