import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sampleOrganicRandomMs,
  computeHumanReplyTimingPlan,
  computeCrossChatPacingGapMs,
  computeUltraRandomBroadcastDelayMs,
  computeRandomizedPollIntervalMs,
} from './wa-anti-spam-pacing';

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('sampleOrganicRandomMs stays strictly within [min, max] and avoids repeating consecutive delays', () => {
  const rng = makeSeededRng(42077);
  const samples: number[] = [];
  let prev: number | null = null;

  for (let i = 0; i < 40; i++) {
    const val = sampleOrganicRandomMs(3_000, 14_000, rng, prev);
    assert.ok(val >= 3_000 && val <= 14_000, `Sample ${val} out of [3000, 14000]`);
    if (prev !== null) {
      assert.ok(
        Math.abs(val - prev) >= 1_000,
        `Consecutive samples too close (prev=${prev}, val=${val})`,
      );
    }
    samples.push(val);
    prev = val;
  }

  const uniqueCount = new Set(samples).size;
  assert.ok(uniqueCount >= 32, `Expected high randomness, got only ${uniqueCount} unique values`);
});

test('computeHumanReplyTimingPlan generates two-phase human pacing scaled by length and media overhead', () => {
  const rngShort = makeSeededRng(1001);
  const rngLong = makeSeededRng(1001);
  const rngMedia = makeSeededRng(2002);

  let shortSum = 0;
  let longSum = 0;
  for (let i = 0; i < 25; i++) {
    const shortPlan = computeHumanReplyTimingPlan({
      messageLength: 25,
      rng: rngShort,
    });
    assert.ok(shortPlan.readPauseMs >= 1_400);
    assert.ok(shortPlan.typingMs >= 1_200);
    assert.equal(shortPlan.totalDelayMs, shortPlan.readPauseMs + shortPlan.typingMs);
    shortSum += shortPlan.totalDelayMs;

    const longPlan = computeHumanReplyTimingPlan({
      messageLength: 420,
      rng: rngLong,
    });
    assert.equal(longPlan.totalDelayMs, longPlan.readPauseMs + longPlan.typingMs);
    longSum += longPlan.totalDelayMs;
  }

  assert.ok(
    longSum / 25 > shortSum / 25 + 1_200,
    `Expected longer messages to have meaningfully longer typing plan (shortAvg=${shortSum / 25}, longAvg=${longSum / 25})`,
  );

  // Media sends should include realistic attach overhead and anti-pattern nudging
  const firstMedia = computeHumanReplyTimingPlan({
    messageLength: 140,
    isMedia: true,
    isBulkOrFollowUp: true,
    rng: rngMedia,
  });
  const secondMedia = computeHumanReplyTimingPlan({
    messageLength: 140,
    isMedia: true,
    isBulkOrFollowUp: true,
    previousTotalDelayMs: firstMedia.totalDelayMs,
    consecutiveSendCount: 5,
    rng: rngMedia,
  });

  assert.ok(firstMedia.readPauseMs >= 2_100);
  assert.ok(
    Math.abs(secondMedia.totalDelayMs - firstMedia.totalDelayMs) >= 1_350,
    `Expected anti-pattern separation between back-to-back reply totals (${firstMedia.totalDelayMs} vs ${secondMedia.totalDelayMs})`,
  );
});

test('computeCrossChatPacingGapMs prevents rapid bursts and inserts occasional organic breather pauses', () => {
  const rng = makeSeededRng(99123);
  const gaps: number[] = [];
  let prev: number | null = null;
  let breatherCount = 0;

  for (let i = 0; i < 30; i++) {
    const gap = computeCrossChatPacingGapMs({
      sendIndex: i,
      previousGapMs: prev,
      minGapMs: 3_200,
      maxGapMs: 11_800,
      rng,
    });
    assert.ok(gap >= 3_200, `Cross-chat gap ${gap} fell below minGapMs`);
    if (gap > 11_800) {
      breatherCount += 1;
    }
    gaps.push(gap);
    prev = gap;
  }

  assert.ok(breatherCount >= 2, `Expected occasional organic breather spikes, got ${breatherCount}`);
  assert.ok(new Set(gaps).size >= 25, 'Expected highly varied cross-chat gaps');
});

test('computeUltraRandomBroadcastDelayMs varies widely and triggers unpredictable cooldown breaks every 4-8 sends', () => {
  const rng = makeSeededRng(777333);
  let prevDelay: number | null = null;
  let nextCooldown: number | null = null;
  const delays: number[] = [];
  const cooldownIndices: number[] = [];

  for (let sent = 1; sent <= 25; sent++) {
    const res = computeUltraRandomBroadcastDelayMs({
      minSeconds: 15,
      maxSeconds: 42,
      sentCountSoFar: sent,
      previousDelayMs: prevDelay,
      nextCooldownAtCount: nextCooldown,
      cooldownMinSeconds: 22,
      cooldownMaxSeconds: 68,
      rng,
    });

    if (res.isCooldownBreak) {
      cooldownIndices.push(sent);
      assert.ok(
        res.delayMs >= 15_000 + 22_000,
        `Cooldown break delay ${res.delayMs}ms should include extra rest duration`,
      );
      assert.ok(
        res.nextCooldownAtCount >= sent + 4 && res.nextCooldownAtCount <= sent + 8,
        `Next cooldown threshold ${res.nextCooldownAtCount} should be 4-8 sends after ${sent}`,
      );
    } else {
      assert.ok(
        res.delayMs >= 15_000 && res.delayMs <= 42_000,
        `Normal broadcast delay ${res.delayMs}ms outside [15000, 42000]`,
      );
    }

    if (prevDelay !== null) {
      assert.notEqual(res.delayMs, prevDelay, 'Consecutive broadcast delays must never be identical');
    }

    delays.push(res.delayMs);
    prevDelay = res.delayMs;
    nextCooldown = res.nextCooldownAtCount;
  }

  assert.ok(
    cooldownIndices.length >= 3 && cooldownIndices.length <= 6,
    `Expected 3-6 organic cooldown breaks across 25 sends, got ${cooldownIndices.length} at ${cooldownIndices.join(',')}`,
  );
  assert.ok(new Set(delays).size >= 23, 'Expected near-unique ultra-random broadcast intervals');
});

test('computeRandomizedPollIntervalMs avoids fixed-tick repetition and stays within bounds', () => {
  const rng = makeSeededRng(5150);
  let prev: number | null = null;
  const ticks: number[] = [];

  for (let i = 0; i < 15; i++) {
    const tick = computeRandomizedPollIntervalMs(38_000, 86_000, prev, rng);
    assert.ok(tick >= 38_000 && tick <= 86_000, `Poll interval ${tick} out of bounds`);
    if (prev !== null) {
      assert.ok(Math.abs(tick - prev) >= 1_500, `Poll intervals too repetitive: ${prev} vs ${tick}`);
    }
    ticks.push(tick);
    prev = tick;
  }

  assert.ok(new Set(ticks).size >= 13);
});
