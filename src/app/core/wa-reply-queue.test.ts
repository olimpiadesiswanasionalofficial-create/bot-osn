import test from 'node:test';
import assert from 'node:assert/strict';
import { WhatsAppReplyQueue } from './wa-reply-queue';

test('WhatsAppReplyQueue handles 20 simultaneous incoming messages from 20 users with 0 errors and paced sends', async () => {
  const queue = new WhatsAppReplyQueue({
    maxConcurrentWorkers: 5,
    sendGapMs: 25,
    sendJitterMs: 5,
    maxRetries: 2,
    retryBaseDelayMs: 15,
  });

  const sentTimestamps: number[] = [];
  const sentIds: string[] = [];

  const jobs = Array.from({ length: 20 }, (_, i) => {
    const jid = `628120000${String(i + 1).padStart(4, '0')}@s.whatsapp.net`;
    return queue.enqueue<string>({
      jid,
      id: `msg-${i + 1}`,
      process: async () => {
        await new Promise((r) => setTimeout(r, 15));
        return `Balasan untuk user ${i + 1}`;
      },
      dispatch: async (reply) => {
        sentTimestamps.push(Date.now());
        sentIds.push(reply);
      },
    });
  });

  const results = await Promise.all(jobs);
  assert.equal(results.length, 20);
  assert.equal(results.every((r) => r.ok), true);
  assert.equal(sentIds.length, 20);

  const stats = queue.getStats();
  assert.equal(stats.completed, 20);
  assert.equal(stats.failed, 0);
  assert.equal(stats.queued, 0);
  assert.equal(stats.processing, 0);
  assert.ok(stats.maxConcurrentObserved >= 2, 'Workers should run concurrently for distinct chats');

  // Verify outbound pacing gap prevents burst spam
  for (let i = 1; i < sentTimestamps.length; i++) {
    const delta = sentTimestamps[i] - sentTimestamps[i - 1];
    assert.ok(delta >= 18, `Expected anti-spam send gap >= 18ms, got ${delta}ms at index ${i}`);
  }
});

test('WhatsAppReplyQueue preserves chronological order for rapid burst messages from the same chat', async () => {
  const queue = new WhatsAppReplyQueue({
    maxConcurrentWorkers: 5,
    sendGapMs: 5,
    sendJitterMs: 0,
  });

  const sameJid = '6281199998888@s.whatsapp.net';
  const dispatchedOrder: number[] = [];

  const p1 = queue.enqueue<number>({
    jid: sameJid,
    process: async () => {
      await new Promise((r) => setTimeout(r, 40));
      return 1;
    },
    dispatch: async (n) => {
      dispatchedOrder.push(n);
    },
  });

  const p2 = queue.enqueue<number>({
    jid: sameJid,
    process: async () => {
      await new Promise((r) => setTimeout(r, 5));
      return 2;
    },
    dispatch: async (n) => {
      dispatchedOrder.push(n);
    },
  });

  const p3 = queue.enqueue<number>({
    jid: sameJid,
    process: async () => 3,
    dispatch: async (n) => {
      dispatchedOrder.push(n);
    },
  });

  await Promise.all([p1, p2, p3]);
  assert.deepEqual(dispatchedOrder, [1, 2, 3]);
});

test('WhatsAppReplyQueue retries transient AI errors and succeeds without failing the user', async () => {
  const queue = new WhatsAppReplyQueue({
    maxConcurrentWorkers: 3,
    sendGapMs: 5,
    sendJitterMs: 0,
    maxRetries: 2,
    retryBaseDelayMs: 15,
  });

  let attempts = 0;
  let dispatched = '';

  const res = await queue.enqueue<string>({
    jid: '6281555556666@s.whatsapp.net',
    process: async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new Error('429 RESOURCE_EXHAUSTED transient');
      }
      return 'Berhasil setelah retry';
    },
    dispatch: async (txt) => {
      dispatched = txt;
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.retriedCount, 2);
  assert.equal(dispatched, 'Berhasil setelah retry');
  assert.equal(queue.getStats().retried, 2);
  assert.equal(queue.getStats().failed, 0);
});

test('WhatsAppReplyQueue honors custom dynamic computeSendGapMs hook with sendIndex and previousGapMs', async () => {
  const observedCalls: { sendIndex: number; previousGapMs: number | null }[] = [];
  const plannedGaps = [24, 38, 19, 32];
  const sentAt: number[] = [];

  const queue = new WhatsAppReplyQueue({
    maxConcurrentWorkers: 4,
    computeSendGapMs: (ctx) => {
      observedCalls.push({ sendIndex: ctx.sendIndex, previousGapMs: ctx.previousGapMs });
      return plannedGaps[ctx.sendIndex % plannedGaps.length] ?? 25;
    },
  });

  const jobs = Array.from({ length: 4 }, (_, idx) =>
    queue.enqueue<number>({
      jid: `628190000000${idx}@s.whatsapp.net`,
      process: async () => idx + 1,
      dispatch: async () => {
        sentAt.push(Date.now());
      },
    }),
  );

  const results = await Promise.all(jobs);
  assert.equal(results.every((r) => r.ok), true);
  assert.equal(observedCalls.length, 4);
  assert.deepEqual(observedCalls, [
    { sendIndex: 0, previousGapMs: null },
    { sendIndex: 1, previousGapMs: 24 },
    { sendIndex: 2, previousGapMs: 38 },
    { sendIndex: 3, previousGapMs: 19 },
  ]);

  // Gaps after the first send should respect the dynamically computed durations
  for (let i = 1; i < sentAt.length; i++) {
    const elapsed = sentAt[i] - sentAt[i - 1];
    const expectedMin = plannedGaps[i] - 6; // small timer tolerance
    assert.ok(
      elapsed >= expectedMin,
      `Expected dynamic gap >= ${expectedMin}ms at index ${i}, got ${elapsed}ms`,
    );
  }
});

