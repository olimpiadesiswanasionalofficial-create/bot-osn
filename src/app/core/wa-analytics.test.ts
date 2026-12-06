import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWaAnalyticsSummary, classifyIncomingWaMessage } from './wa-analytics';
import type { MessageAnalyticsRecord } from './osn-models';

test('classifyIncomingWaMessage categorizes registration, ID lookup, tech issue, and frustration accurately', () => {
  const reg = classifyIncomingWaMessage({
    text: 'Assalamualaikum, bagaimana cara daftar OSN untuk anak saya?',
  });
  assert.equal(reg.category, 'pendaftaran');

  const idLookup = classifyIncomingWaMessage({
    text: 'Maaf kak saya lupa id peserta anak saya atas nama Nadia',
  });
  assert.equal(idLookup.category, 'cek_id_status');
  assert.equal(idLookup.sentiment, 'bingung_frustrasi');

  const tech = classifyIncomingWaMessage({
    text: 'Webnya blank putih terus gak bisa dibuka di HP',
  });
  assert.equal(tech.category, 'kendala_teknis');
  assert.equal(tech.sentiment, 'bingung_frustrasi');

  const enthusiastic = classifyIncomingWaMessage({
    text: 'Alhamdulillah siap ikut simulasi hari ini, makasih kak!',
  });
  assert.equal(enthusiastic.sentiment, 'antusias');
});

test('buildWaAnalyticsSummary aggregates totals, success rate, category breakdown, and latency', () => {
  const records: MessageAnalyticsRecord[] = [
    {
      id: '1',
      jid: '628111@s.whatsapp.net',
      senderName: 'Bunda Raka',
      phoneNumber: '+628111',
      scope: 'pribadi',
      rawText: 'Cara daftar OSN',
      category: 'pendaftaran',
      sentiment: 'antusias',
      topicTags: ['pendaftaran'],
      hasMedia: false,
      matchedParticipantId: 'OSN-001',
      repliedBy: 'ai',
      ruleName: 'Panduan Lengkap',
      queueLatencyMs: 900,
      status: 'terkirim',
      timestamp: '2026-11-18T05:00:00.000Z',
    },
    {
      id: '2',
      jid: '628222@s.whatsapp.net',
      senderName: 'Ayah Budi',
      phoneNumber: '+628222',
      scope: 'pribadi',
      rawText: 'Lupa ID peserta',
      category: 'cek_id_status',
      sentiment: 'bingung_frustrasi',
      topicTags: ['id_peserta'],
      hasMedia: false,
      matchedParticipantId: null,
      repliedBy: 'template',
      ruleName: 'FAQ Lupa ID',
      queueLatencyMs: 300,
      status: 'terkirim',
      timestamp: '2026-11-18T05:01:00.000Z',
    },
  ];

  const summary = buildWaAnalyticsSummary({
    records,
    participantStates: [],
    queueStats: {
      queued: 0,
      processing: 0,
      sending: 0,
      completed: 2,
      retried: 0,
      failed: 0,
      avgLatencyMs: 600,
      maxConcurrentObserved: 2,
      lastProcessedAt: '2026-11-18T05:01:00.000Z',
    },
    externalParticipantCount: 12,
    externalSyncStatus: 'terhubung',
  });

  assert.equal(summary.totalIncoming, 2);
  assert.equal(summary.uniqueContacts, 2);
  assert.equal(summary.successRatePct, 100);
  assert.equal(summary.avgResponseMs, 600);
  assert.equal(summary.sentimentCounts.antusias, 1);
  assert.equal(summary.sentimentCounts.bingung_frustrasi, 1);
  assert.equal(summary.externalParticipantCount, 12);
});
