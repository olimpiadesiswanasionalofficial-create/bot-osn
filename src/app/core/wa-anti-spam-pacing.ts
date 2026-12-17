/**
 * Ultra-random, human-grade anti-spam pacing helpers for WhatsApp outbound messages.
 *
 * Designed to eliminate bot/mass-messaging signatures detected by WhatsApp:
 * - Non-uniform human distribution (mixing quick, normal, and contemplative delays)
 * - Two-phase reply cadence: silent reading pause -> realistic typing (`composing`) scaled by text length
 * - Anti-pattern guard: rejects delays too close to the previous delay so consecutive sends never form a rhythm
 * - Organic cooldown breaks: unpredictable longer pauses after random clusters of messages
 */

export interface HumanReplyTimingPlan {
  /** Silent pause before showing "typing..." (simulates opening & reading the message). */
  readPauseMs: number;
  /** Duration to show "composing" typing indicator (scaled to reply length + random variance). */
  typingMs: number;
  /** Total pre-send human delay (readPauseMs + typingMs). */
  totalDelayMs: number;
  /** True if an extra organic pause was added to break repetitive bursts. */
  includesOrganicPause: boolean;
}

export interface BroadcastPacingResult {
  delayMs: number;
  isCooldownBreak: boolean;
  nextCooldownAtCount: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(0.999999, Math.max(0, value));
}

function randomIntInclusive(
  minVal: number,
  maxVal: number,
  rng: () => number = Math.random,
): number {
  const lo = Math.floor(minVal);
  const hi = Math.max(lo, Math.floor(maxVal));
  const r = clamp01(rng());
  return lo + Math.floor(r * (hi - lo + 1));
}

/**
 * Generates a non-uniform human-like sample in [minMs, maxMs] by blending
 * asymmetric beta-like draws across 3 organic speed regimes (quick, steady, slow)
 * plus millisecond entropy so values never cluster on round numbers.
 */
export function sampleOrganicRandomMs(
  minMs: number,
  maxMs: number,
  rng: () => number = Math.random,
  previousMs?: number | null,
): number {
  const lo = Math.max(0, Math.floor(minMs));
  const hi = Math.max(lo, Math.floor(maxMs));
  const span = hi - lo;
  if (span <= 0) return lo;

  const drawOnce = (): number => {
    const regime = clamp01(rng());
    const u1 = clamp01(rng());
    const u2 = clamp01(rng());

    let ratio: number;
    if (regime < 0.28) {
      // Slightly faster human response (skewed toward lower half, non-linear)
      ratio = Math.min(u1, u2) * 0.65;
    } else if (regime < 0.76) {
      // Mid-range organic response (triangular-like spread)
      ratio = (u1 + u2) / 2;
    } else {
      // Slower contemplative response (skewed toward upper half)
      ratio = 0.35 + Math.max(u1, u2) * 0.65;
    }

    const base = lo + Math.floor(ratio * (span + 1));
    // Add unpredictable sub-second millisecond jitter (13..487ms) clamped within [lo, hi]
    const microJitter = randomIntInclusive(-240, 240, rng);
    return Math.min(hi, Math.max(lo, base + microJitter));
  };

  let candidate = drawOnce();
  // Anti-pattern guard: avoid rhythmic similarity with previous delay
  if (typeof previousMs === 'number' && Number.isFinite(previousMs) && span >= 1_200) {
    const minDelta = Math.min(Math.floor(span * 0.22), 2_200);
    for (let attempt = 0; attempt < 6; attempt++) {
      if (Math.abs(candidate - previousMs) >= minDelta) {
        break;
      }
      candidate = drawOnce();
    }
    if (Math.abs(candidate - previousMs) < minDelta) {
      // Deterministic escape to opposite side of range while keeping randomness
      const farFromPrev =
        previousMs - lo >= hi - previousMs
          ? randomIntInclusive(lo, Math.max(lo, lo + Math.floor(span * 0.42)), rng)
          : randomIntInclusive(Math.min(hi, hi - Math.floor(span * 0.42)), hi, rng);
      candidate = farFromPrev;
    }
  }

  return Math.min(hi, Math.max(lo, candidate));
}

/**
 * Computes a realistic two-phase human reply timing plan before sending a WA reply:
 * 1) Silent reading/thinking pause (`readPauseMs`)
 * 2) Typing (`composing`) duration scaled to reply length (`typingMs`)
 * 3) Occasional organic micro-break on busy streaks so replies never look automated
 */
export function computeHumanReplyTimingPlan(params: {
  messageLength: number;
  isMedia?: boolean;
  isBulkOrFollowUp?: boolean;
  previousTotalDelayMs?: number | null;
  consecutiveSendCount?: number;
  rng?: () => number;
}): HumanReplyTimingPlan {
  const rng = params.rng ?? Math.random;
  const len = Math.max(0, Math.floor(params.messageLength || 0));

  // Phase 1: Silent reading/thinking pause before "typing..." starts
  const readMin = params.isBulkOrFollowUp ? 2_100 : 1_400;
  const readMax = params.isBulkOrFollowUp ? 6_800 : 5_400;
  const readPauseMs = sampleOrganicRandomMs(readMin, readMax, rng);

  // Phase 2: Realistic typing time scaled to character count (roughly 18-48 chars/sec with variance)
  const charsConsidered = Math.min(len, 420);
  const msPerChar = randomIntInclusive(20, 44, rng);
  const mediaAttachOverhead = params.isMedia ? randomIntInclusive(1_200, 3_600, rng) : 0;
  const rawTyping = Math.max(
    1_350,
    Math.min(9_500, Math.round(charsConsidered * msPerChar * 0.48) + mediaAttachOverhead),
  );
  const typingMin = Math.max(1_200, Math.floor(rawTyping * 0.68));
  const typingMax = Math.min(11_500, Math.ceil(rawTyping * 1.38) + 900);
  const typingMs = sampleOrganicRandomMs(typingMin, typingMax, rng);

  // Occasional extra organic pause to break continuous human-at-keyboard rhythm
  const streak = Math.max(0, Math.floor(params.consecutiveSendCount ?? 0));
  const pauseChance = streak >= 4 ? 0.32 : 0.14;
  const includesOrganicPause = clamp01(rng()) < pauseChance;
  const extraPauseMs = includesOrganicPause
    ? randomIntInclusive(2_400, 6_900, rng)
    : 0;

  let totalDelayMs = readPauseMs + typingMs + extraPauseMs;

  // Anti-pattern guard against repeating almost the same total delay back-to-back
  if (
    typeof params.previousTotalDelayMs === 'number' &&
    Math.abs(totalDelayMs - params.previousTotalDelayMs) < 1_350
  ) {
    const minSeparation = randomIntInclusive(1_450, 3_400, rng);
    const canDropBelow = params.previousTotalDelayMs - minSeparation >= readPauseMs + 1_200;
    if (canDropBelow && totalDelayMs <= params.previousTotalDelayMs) {
      totalDelayMs = params.previousTotalDelayMs - minSeparation;
    } else {
      totalDelayMs = Math.max(totalDelayMs, params.previousTotalDelayMs) + minSeparation;
    }
  }

  return {
    readPauseMs,
    typingMs: totalDelayMs - readPauseMs,
    totalDelayMs,
    includesOrganicPause,
  };
}

/**
 * Computes the mandatory randomized cooldown gap between TWO consecutive outbound
 * messages on the SAME WhatsApp account (even across different chats).
 * Prevents simultaneous or rapid-fire multi-chat bursts that trigger WA spam flags.
 */
export function computeCrossChatPacingGapMs(params?: {
  sendIndex?: number;
  previousGapMs?: number | null;
  minGapMs?: number;
  maxGapMs?: number;
  rng?: () => number;
}): number {
  const rng = params?.rng ?? Math.random;
  const minGap = Math.max(1_800, Math.floor(params?.minGapMs ?? 3_200));
  const maxGap = Math.max(minGap + 2_000, Math.floor(params?.maxGapMs ?? 11_800));
  const idx = Math.max(0, Math.floor(params?.sendIndex ?? 0));

  let gapMs = sampleOrganicRandomMs(minGap, maxGap, rng, params?.previousGapMs);

  // Every ~5-8 outbound sends (randomized), add a brief human breathing pause (6-16s extra)
  const triggerBreather =
    idx > 0 &&
    ((idx % 6 === 0 && clamp01(rng()) < 0.72) || clamp01(rng()) < 0.12);
  if (triggerBreather) {
    gapMs += randomIntInclusive(6_000, 16_500, rng);
  }

  return gapMs;
}

/**
 * Computes an ultra-random delay for broadcast / follow-up / scheduled campaigns.
 * - Uses organic multi-regime sampling inside [minSec, maxSec] with anti-pattern guard
 * - Randomly inserts a human "rest break" after every 4-8 sends (unpredictable threshold)
 * - Adds subtle millisecond entropy so no two delays look machine-generated
 */
export function computeUltraRandomBroadcastDelayMs(params: {
  minSeconds: number;
  maxSeconds: number;
  sentCountSoFar: number;
  previousDelayMs?: number | null;
  nextCooldownAtCount?: number | null;
  cooldownMinSeconds?: number;
  cooldownMaxSeconds?: number;
  rng?: () => number;
}): BroadcastPacingResult {
  const rng = params.rng ?? Math.random;
  const safeMinSec = Math.max(3, Math.floor(params.minSeconds || 12));
  const safeMaxSec = Math.max(safeMinSec + 4, Math.floor(params.maxSeconds || 35));

  const minMs = safeMinSec * 1_000;
  const maxMs = safeMaxSec * 1_000;

  let delayMs = sampleOrganicRandomMs(minMs, maxMs, rng, params.previousDelayMs);

  const sentCount = Math.max(1, Math.floor(params.sentCountSoFar));
  let cooldownThreshold =
    typeof params.nextCooldownAtCount === 'number' && params.nextCooldownAtCount > 0
      ? Math.floor(params.nextCooldownAtCount)
      : randomIntInclusive(4, 8, rng);

  let isCooldownBreak = false;
  if (sentCount >= cooldownThreshold) {
    isCooldownBreak = true;
    const cdMin = Math.max(12, Math.floor(params.cooldownMinSeconds ?? 22));
    const cdMax = Math.max(cdMin + 10, Math.floor(params.cooldownMaxSeconds ?? 68));
    const extraBreakMs = sampleOrganicRandomMs(cdMin * 1_000, cdMax * 1_000, rng);
    delayMs += extraBreakMs;
    // Schedule next unpredictable cooldown break 4 to 8 messages later
    cooldownThreshold = sentCount + randomIntInclusive(4, 8, rng);
  }

  return {
    delayMs,
    isCooldownBreak,
    nextCooldownAtCount: cooldownThreshold,
  };
}

/**
 * Computes a randomized next polling interval for background sweeps (never fixed-tick).
 */
export function computeRandomizedPollIntervalMs(
  minMs: number,
  maxMs: number,
  previousMs?: number | null,
  rng: () => number = Math.random,
): number {
  return sampleOrganicRandomMs(minMs, maxMs, rng, previousMs);
}
