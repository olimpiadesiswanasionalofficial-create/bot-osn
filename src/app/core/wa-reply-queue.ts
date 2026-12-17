export interface WaQueueJobOptions<T> {
  jid: string;
  id?: string;
  /** Runs AI/rule resolution concurrently (up to maxConcurrentWorkers, serialized per same JID). */
  process: () => Promise<T | null>;
  /** Dispatches the actual WhatsApp message through the anti-fraud paced outbound queue. */
  dispatch?: (result: T) => Promise<void>;
  onComplete?: (metrics: { latencyMs: number; retriedCount: number; ok: boolean; error?: string }) => void;
}

export interface WaQueueConfig {
  maxConcurrentWorkers?: number;
  sendGapMs?: number;
  sendJitterMs?: number;
  /** Optional dynamic anti-spam gap generator overriding fixed sendGapMs + sendJitterMs. */
  computeSendGapMs?: (ctx: { sendIndex: number; previousGapMs: number | null }) => number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
}

export interface WaQueueSnapshot {
  queued: number;
  processing: number;
  sending: number;
  completed: number;
  retried: number;
  failed: number;
  avgLatencyMs: number;
  maxConcurrentObserved: number;
  lastProcessedAt: string | null;
}

export class WhatsAppReplyQueue {
  private readonly maxConcurrentWorkers: number;
  private readonly sendGapMs: number;
  private readonly sendJitterMs: number;
  private readonly computeSendGapMs?: (ctx: {
    sendIndex: number;
    previousGapMs: number | null;
  }) => number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;

  private activeWorkers = 0;
  private queuedCount = 0;
  private sendingCount = 0;
  private completedCount = 0;
  private retriedCount = 0;
  private failedCount = 0;
  private totalLatencyMs = 0;
  private maxConcurrentObserved = 0;
  private lastProcessedAt: string | null = null;
  private lastSendAtMs = 0;
  private outboundSendCount = 0;
  private previousOutboundGapMs: number | null = null;

  private readonly pendingQueue: (() => void)[] = [];
  private readonly perChatTail = new Map<string, Promise<void>>();
  private sendChain: Promise<void> = Promise.resolve();

  constructor(config: WaQueueConfig = {}) {
    this.maxConcurrentWorkers = Math.max(1, config.maxConcurrentWorkers ?? 8);
    this.sendGapMs = Math.max(0, config.sendGapMs ?? 180);
    this.sendJitterMs = Math.max(0, config.sendJitterMs ?? 60);
    this.computeSendGapMs = config.computeSendGapMs;
    this.maxRetries = Math.max(0, config.maxRetries ?? 2);
    this.retryBaseDelayMs = Math.max(10, config.retryBaseDelayMs ?? 120);
  }

  getStats(): WaQueueSnapshot {
    const totalDone = this.completedCount + this.failedCount;
    return {
      queued: this.queuedCount,
      processing: this.activeWorkers,
      sending: this.sendingCount,
      completed: this.completedCount,
      retried: this.retriedCount,
      failed: this.failedCount,
      avgLatencyMs: totalDone > 0 ? Math.round(this.totalLatencyMs / totalDone) : 0,
      maxConcurrentObserved: this.maxConcurrentObserved,
      lastProcessedAt: this.lastProcessedAt,
    };
  }

  private acquireWorkerSlot(): Promise<void> {
    if (this.activeWorkers < this.maxConcurrentWorkers) {
      this.activeWorkers += 1;
      if (this.activeWorkers > this.maxConcurrentObserved) {
        this.maxConcurrentObserved = this.activeWorkers;
      }
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.pendingQueue.push(() => {
        this.activeWorkers += 1;
        if (this.activeWorkers > this.maxConcurrentObserved) {
          this.maxConcurrentObserved = this.activeWorkers;
        }
        resolve();
      });
    });
  }

  private releaseWorkerSlot(): void {
    this.activeWorkers = Math.max(0, this.activeWorkers - 1);
    const next = this.pendingQueue.shift();
    if (next) next();
  }

  private enqueueOutboundSend(fn: () => Promise<void>): Promise<void> {
    const nextPromise = this.sendChain.then(async () => {
      this.sendingCount += 1;
      try {
        let requiredGap: number;
        if (this.computeSendGapMs) {
          requiredGap = Math.max(
            0,
            Math.floor(
              this.computeSendGapMs({
                sendIndex: this.outboundSendCount,
                previousGapMs: this.previousOutboundGapMs,
              }),
            ),
          );
        } else {
          const jitter =
            this.sendJitterMs > 0 ? Math.floor(Math.random() * (this.sendJitterMs + 1)) : 0;
          requiredGap = this.sendGapMs + jitter;
        }
        const elapsed = Date.now() - this.lastSendAtMs;
        if (this.lastSendAtMs > 0 && requiredGap > 0 && elapsed < requiredGap) {
          await new Promise((r) => setTimeout(r, requiredGap - elapsed));
        }
        this.previousOutboundGapMs = requiredGap;
        await fn();
        this.lastSendAtMs = Date.now();
        this.outboundSendCount += 1;
      } finally {
        this.sendingCount = Math.max(0, this.sendingCount - 1);
      }
    });
    this.sendChain = nextPromise.catch(() => undefined);
    return nextPromise;
  }

  enqueue<T>(job: WaQueueJobOptions<T>): Promise<{
    ok: boolean;
    latencyMs: number;
    retriedCount: number;
    error?: string;
  }> {
    this.queuedCount += 1;
    const enqueuedAt = Date.now();
    const prevChatTail = this.perChatTail.get(job.jid) ?? Promise.resolve();

    const run = prevChatTail
      .catch(() => undefined)
      .then(async () => {
        await this.acquireWorkerSlot();
        this.queuedCount = Math.max(0, this.queuedCount - 1);
        let retriesUsed = 0;

        try {
          let result: T | null = null;
          let lastErr: unknown = null;

          for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
            try {
              result = await job.process();
              lastErr = null;
              break;
            } catch (err) {
              lastErr = err;
              if (attempt < this.maxRetries) {
                retriesUsed += 1;
                this.retriedCount += 1;
                const waitMs = this.retryBaseDelayMs * Math.pow(2, attempt);
                await new Promise((r) => setTimeout(r, waitMs));
              }
            }
          }

          if (lastErr) {
            throw lastErr;
          }

          if (result !== null && result !== undefined && job.dispatch) {
            const payload = result;
            await this.enqueueOutboundSend(() => job.dispatch!(payload));
          }

          const latencyMs = Date.now() - enqueuedAt;
          this.completedCount += 1;
          this.totalLatencyMs += latencyMs;
          this.lastProcessedAt = new Date().toISOString();

          const summary = { ok: true, latencyMs, retriedCount: retriesUsed };
          job.onComplete?.(summary);
          return summary;
        } catch (err) {
          const latencyMs = Date.now() - enqueuedAt;
          const errMsg = err instanceof Error ? err.message : String(err);
          this.failedCount += 1;
          this.totalLatencyMs += latencyMs;
          this.lastProcessedAt = new Date().toISOString();

          const summary = {
            ok: false,
            latencyMs,
            retriedCount: retriesUsed,
            error: errMsg,
          };
          job.onComplete?.(summary);
          return summary;
        } finally {
          this.releaseWorkerSlot();
        }
      });

    const tailMarker = run.then(() => undefined);
    this.perChatTail.set(job.jid, tailMarker);
    void tailMarker.finally(() => {
      if (this.perChatTail.get(job.jid) === tailMarker) {
        this.perChatTail.delete(job.jid);
      }
    });

    return run;
  }
}
