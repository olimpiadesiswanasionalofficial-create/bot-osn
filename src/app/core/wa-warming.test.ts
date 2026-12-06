import test from 'node:test';
import assert from 'node:assert/strict';
import type { WaWarmConfig, WarmTargetItem } from './osn-models';
import {
  DEFAULT_WARM_TEMPLATES,
  computeNextWarmDelayMs,
  computeRandomWarmDelayMs,
  formatWarmCountdownSeconds,
  formatWarmIntervalLabel,
  getWibClockInfo,
  isDuplicateWarmMessage,
  isWithinWarmActiveHours,
  normalizeMessageSignature,
  normalizeWarmPhoneNumber,
  parseBulkWarmTargets,
  pickNextWarmTarget,
  pickUniqueMotivationalMessage,
  pickWarmTemplateForTarget,
  renderWarmTemplate,
  resolveWarmDelayMs,
} from './wa-warming';

function makeBaseConfig(overrides: Partial<WaWarmConfig> = {}): WaWarmConfig {
  return {
    enabled: true,
    minIntervalSeconds: 20,
    maxIntervalSeconds: 60,
    intervalMinutes: 1,
    jitterSeconds: 0,
    dailyLimitPerTarget: 0,
    respectActiveHours: false,
    activeHoursStart: '00:00',
    activeHoursEnd: '23:59',
    simulateTyping: true,
    messageMode: 'ai_varied',
    aiTopicHint: 'Pesan motivasi harian yang membangkitkan semangat dan doa baik',
    templates: [...DEFAULT_WARM_TEMPLATES],
    nextRunAt: null,
    lastRunAt: null,
    lastRunSummary: null,
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeTarget(overrides: Partial<WarmTargetItem> = {}): WarmTargetItem {
  return {
    id: 'wt-1',
    phoneNumber: '6281234567890',
    jid: '6281234567890@s.whatsapp.net',
    label: 'Admin Cadangan',
    enabled: true,
    sentToday: 0,
    totalSent: 0,
    lastSentDateWib: '2026-11-20',
    lastSentAt: null,
    lastMessagePreview: null,
    lastError: null,
    createdAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

test('normalizeWarmPhoneNumber handles Indonesian 08xx, +62, dashes, and JIDs', () => {
  assert.deepEqual(normalizeWarmPhoneNumber('0812-3456-7890'), {
    phoneNumber: '6281234567890',
    jid: '6281234567890@s.whatsapp.net',
  });
  assert.deepEqual(normalizeWarmPhoneNumber('+62 813 9988 7766'), {
    phoneNumber: '6281399887766',
    jid: '6281399887766@s.whatsapp.net',
  });
  assert.deepEqual(normalizeWarmPhoneNumber('6281100223344@s.whatsapp.net'), {
    phoneNumber: '6281100223344',
    jid: '6281100223344@s.whatsapp.net',
  });
  assert.equal(normalizeWarmPhoneNumber('12345'), null);
});

test('parseBulkWarmTargets extracts labeled and unlabeled unique numbers', () => {
  const parsed = parseBulkWarmTargets(
    '081234567890 - Admin Pusat\nPembina 2 | +62 813-2222-3333\n081234567890\n085711112222',
  );
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].phoneNumber, '6281234567890');
  assert.equal(parsed[0].label, 'Admin Pusat');
  assert.equal(parsed[1].phoneNumber, '6281322223333');
  assert.equal(parsed[1].label, 'Pembina 2');
  assert.equal(parsed[2].phoneNumber, '6285711112222');
});

test('pickNextWarmTarget enforces daily limit when > 0, allows unlimited when 0, and respects minIntervalSeconds', () => {
  const nowMs = Date.parse('2026-11-20T05:00:00.000Z'); // 12:00 WIB on 2026-11-20
  const config = makeBaseConfig({ minIntervalSeconds: 20, maxIntervalSeconds: 60, dailyLimitPerTarget: 3 });

  const t1 = makeTarget({ id: 't1', phoneNumber: '628111111111', sentToday: 2, lastSentAt: '2026-11-20T04:58:00.000Z' });
  const t2 = makeTarget({ id: 't2', phoneNumber: '628222222222', sentToday: 1, lastSentAt: '2026-11-20T04:59:00.000Z' });
  const t3Disabled = makeTarget({ id: 't3', phoneNumber: '628333333333', enabled: false, sentToday: 0 });
  const t4Capped = makeTarget({ id: 't4', phoneNumber: '628444444444', sentToday: 3, lastSentAt: '2026-11-20T01:00:00.000Z' });

  const picked = pickNextWarmTarget({
    targets: [t1, t2, t3Disabled, t4Capped],
    config,
    nowMs,
  });
  assert.equal(picked?.id, 't2');

  // If sent 5 seconds ago (< 15s threshold for 20s min), skipped unless ignoreInterval=true
  const tooRecent = pickNextWarmTarget({
    targets: [
      makeTarget({ id: 't-recent', sentToday: 0, lastSentAt: '2026-11-20T04:59:55.000Z' }),
    ],
    config,
    nowMs,
    ignoreInterval: false,
  });
  assert.equal(tooRecent, null);

  // If sent 21 seconds ago, eligible for 20-60s warm cycle
  const readyAfter21s = pickNextWarmTarget({
    targets: [
      makeTarget({ id: 't-ready', sentToday: 15, lastSentAt: '2026-11-20T04:59:39.000Z' }),
    ],
    config: makeBaseConfig({ minIntervalSeconds: 20, maxIntervalSeconds: 60, dailyLimitPerTarget: 0 }),
    nowMs,
    ignoreInterval: false,
  });
  assert.equal(readyAfter21s?.id, 't-ready');
});

test('pickNextWarmTarget resets sentToday automatically on a new WIB calendar date', () => {
  const nowMs = Date.parse('2026-11-21T01:00:00.000Z'); // 08:00 WIB on 2026-11-21
  const config = makeBaseConfig({ dailyLimitPerTarget: 2 });
  const yesterdayCapped = makeTarget({
    id: 't-old',
    sentToday: 2,
    lastSentDateWib: '2026-11-20',
    lastSentAt: '2026-11-20T12:00:00.000Z',
  });

  const picked = pickNextWarmTarget({
    targets: [yesterdayCapped],
    config,
    nowMs,
  });
  assert.equal(picked?.id, 't-old');
  assert.equal(picked?.sentToday, 0);
});

test('isWithinWarmActiveHours respects WIB clock and active window', () => {
  const tenAmWib = new Date('2026-11-20T03:00:00.000Z');
  assert.equal(getWibClockInfo(tenAmWib).waktuGreeting, 'pagi');
  assert.equal(isWithinWarmActiveHours(tenAmWib, '08:00', '20:00'), true);

  const elevenPmWib = new Date('2026-11-20T16:00:00.000Z');
  assert.equal(getWibClockInfo(elevenPmWib).waktuGreeting, 'malam');
  assert.equal(isWithinWarmActiveHours(elevenPmWib, '08:00', '20:00'), false);
});

test('computeRandomWarmDelayMs and resolveWarmDelayMs stay strictly within 20-60s range', () => {
  assert.equal(computeRandomWarmDelayMs(20, 60, () => 0), 20_000);
  assert.equal(computeRandomWarmDelayMs(20, 60, () => 0.5), 40_000);
  assert.equal(computeRandomWarmDelayMs(20, 60, () => 1), 60_000);

  const cfg = makeBaseConfig({ minIntervalSeconds: 20, maxIntervalSeconds: 60 });
  for (let i = 0; i <= 10; i++) {
    const ms = resolveWarmDelayMs(cfg, () => i / 10);
    assert.ok(ms >= 20_000 && ms <= 60_000, `Expected 20-60s delay, got ${ms}ms`);
  }

  assert.equal(computeNextWarmDelayMs(15, 30, () => 0.5), 15 * 60_000 + 15_000);
});

test('pickUniqueMotivationalMessage never repeats across 55 consecutive picks and includes emojis', () => {
  const tenAmWib = new Date('2026-11-20T03:00:00.000Z');
  const target = makeTarget({ label: 'Pembina Budi', totalSent: 0 });
  const history: string[] = [];
  const signatures = new Set<string>();
  const emojiRegex = /\p{Extended_Pictographic}/u;

  for (let i = 0; i < 55; i++) {
    const msg = pickUniqueMotivationalMessage({
      templates: DEFAULT_WARM_TEMPLATES,
      target: { ...target, totalSent: i },
      recentMessages: history,
      now: new Date(tenAmWib.getTime() + i * 31_000),
      randomFn: () => ((i * 37) % 100) / 100,
    });
    assert.ok(emojiRegex.test(msg), `Message #${i + 1} missing emoji: ${msg}`);
    assert.equal(
      isDuplicateWarmMessage(msg, history),
      false,
      `Message #${i + 1} was flagged as duplicate: ${msg}`,
    );
    const sig = normalizeMessageSignature(msg);
    assert.equal(signatures.has(sig), false, `Duplicate signature found at #${i + 1}`);
    signatures.add(sig);
    history.unshift(msg);
  }
});

test('renderWarmTemplate and pickWarmTemplateForTarget format variables cleanly', () => {
  const tenAmWib = new Date('2026-11-20T03:00:00.000Z');
  const rendered = renderWarmTemplate(
    'Halo {{nama}} ({{nomor}}), selamat {{waktu}} di hari {{hari}} #{{urutan}}',
    { label: 'Pembina Budi', phoneNumber: '6281234567890', totalSent: 3 },
    tenAmWib,
  );
  assert.equal(rendered, 'Halo Pembina Budi (6281234567890), selamat pagi di hari Jumat #4');

  const rotated = pickWarmTemplateForTarget(
    ['Pesan A {{nama}}', 'Pesan B {{nama}}'],
    { label: 'Kak Ani', phoneNumber: '62812', totalSent: 1 },
    tenAmWib,
  );
  assert.equal(rotated, 'Pesan B Kak Ani');
});

test('pickNextWarmTarget strictly alternates between two targets even when counts differ or one had an error', () => {
  const nowMs = Date.parse('2026-11-20T05:00:00.000Z');
  const config = makeBaseConfig({ minIntervalSeconds: 20, maxIntervalSeconds: 60, dailyLimitPerTarget: 0 });
  const t1 = makeTarget({
    id: 'wt-1',
    phoneNumber: '6285607746508',
    label: 'Target Warm 1',
    sentToday: 9,
    lastSentAt: '2026-11-20T04:59:35.000Z',
    lastAttemptAt: '2026-11-20T04:59:35.000Z',
  });
  const t2 = makeTarget({
    id: 'wt-2',
    phoneNumber: '6285720881111',
    label: 'Target Warm 2',
    sentToday: 0,
    lastSentAt: null,
    lastAttemptAt: '2026-11-20T04:54:00.000Z',
    lastError: 'Temporary error',
  });

  // After sending to wt-1, next MUST be wt-2
  const firstPick = pickNextWarmTarget({
    targets: [t1, t2],
    config,
    nowMs,
    lastTargetId: 'wt-1',
  });
  assert.equal(firstPick?.id, 'wt-2');

  // After sending to wt-2, next MUST alternate back to wt-1 even though wt-1 has more sentToday
  const secondPick = pickNextWarmTarget({
    targets: [
      t1,
      { ...t2, sentToday: 1, lastSentAt: '2026-11-20T05:00:00.000Z', lastAttemptAt: '2026-11-20T05:00:00.000Z', lastError: null },
    ],
    config,
    nowMs: nowMs + 25_000,
    lastTargetId: 'wt-2',
  });
  assert.equal(secondPick?.id, 'wt-1');
});

test('pickUniqueMotivationalMessage and renderWarmTemplate never include generic Target Warm labels', () => {
  const tenAmWib = new Date('2026-11-20T03:00:00.000Z');
  const genericTarget = makeTarget({ label: 'Target Warm 1', phoneNumber: '6285607746508', totalSent: 0 });
  const msg = pickUniqueMotivationalMessage({
    templates: DEFAULT_WARM_TEMPLATES,
    target: genericTarget,
    recentMessages: [],
    now: tenAmWib,
  });
  assert.equal(/target\s*warm/i.test(msg), false, `Unexpected label leaked: ${msg}`);

  const renderedWithGeneric = renderWarmTemplate(
    'Selamat {{waktu}} {{nama}} 🌟',
    genericTarget,
    tenAmWib,
  );
  assert.equal(renderedWithGeneric, 'Selamat pagi 🌟');
});

test('2-hour (7200s) warm interval resolves exact 7200000ms delay and formats interval & countdown labels cleanly', () => {
  const twoHourCfg = makeBaseConfig({
    minIntervalSeconds: 7200,
    maxIntervalSeconds: 7200,
    intervalMinutes: 120,
    jitterSeconds: 0,
  });
  assert.equal(resolveWarmDelayMs(twoHourCfg, () => 0), 7_200_000);
  assert.equal(resolveWarmDelayMs(twoHourCfg, () => 0.75), 7_200_000);

  assert.equal(formatWarmIntervalLabel(7200, 7200), '2 jam');
  assert.equal(formatWarmIntervalLabel(3600, 7200), '1–2 jam');
  assert.equal(formatWarmIntervalLabel(20, 60), '20–60 detik');
  assert.equal(formatWarmCountdownSeconds(7200), 'Kirim dlm 2j 0m 0d');
  assert.equal(formatWarmCountdownSeconds(7199), 'Kirim dlm 1j 59m 59d');
  assert.equal(formatWarmCountdownSeconds(45), 'Kirim dlm 45 dtk');
  assert.equal(formatWarmCountdownSeconds(0), 'Mengirim sekarang...');
});


