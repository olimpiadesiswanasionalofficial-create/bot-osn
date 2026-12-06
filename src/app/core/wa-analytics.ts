import type {
  MessageAnalyticsRecord,
  MessageCategory,
  MessageSentiment,
  ParticipantConversationState,
  WaAnalyticsSummary,
} from './osn-models';
import type { WaQueueSnapshot } from './wa-reply-queue';

export const MESSAGE_CATEGORY_LABELS: Record<MessageCategory, string> = {
  pendaftaran: 'Pendaftaran OSN',
  cek_id_status: 'Cek ID / Status Peserta',
  kendala_teknis: 'Kendala Teknis / Web',
  biaya_jadwal: 'Pertanyaan Biaya & Jadwal',
  soal_materi: 'Soal & Materi OSN',
  media_gambar: 'Kirim Screenshot / Foto',
  handoff_admin: 'Eskalasi Admin Pusat',
  sapaan_umum: 'Sapaan & Pertanyaan Umum',
};

export function classifyIncomingWaMessage(input: {
  text: string;
  hasMedia?: boolean;
  handoffTriggered?: boolean;
  matchedRuleId?: string | null;
}): {
  category: MessageCategory;
  sentiment: MessageSentiment;
  topicTags: string[];
} {
  const lower = (input.text || '').trim().toLowerCase();
  const topicTags: string[] = [];

  if (input.handoffTriggered || lower.includes('hubungi admin') || lower.includes('bicara manusia') || lower.includes('minta cs')) {
    topicTags.push('handoff');
  }

  let sentiment: MessageSentiment = 'netral';
  const frustratedKeywords = [
    'gagal',
    'gak bisa',
    'ga bisa',
    'nggak bisa',
    'tidak bisa',
    'bingung',
    'error',
    'blank',
    'lemot',
    'lupa id',
    'lupa password',
    'mahal',
    'kenapa bayar',
    'susah',
    'ribet',
    'tolong',
  ];
  const enthusiasticKeywords = [
    'mau daftar',
    'siap',
    'gas',
    'semangat',
    'terima kasih',
    'makasih',
    'alhamdulillah',
    'keren',
    'ikut',
    'minat',
    'sudah daftar',
    'berhasil',
  ];

  if (frustratedKeywords.some((k) => lower.includes(k))) {
    sentiment = 'bingung_frustrasi';
  } else if (enthusiasticKeywords.some((k) => lower.includes(k))) {
    sentiment = 'antusias';
  }

  let category: MessageCategory = 'sapaan_umum';

  if (input.handoffTriggered) {
    category = 'handoff_admin';
  } else if (
    input.matchedRuleId === 'sop-faq-lupa-id' ||
    lower.includes('lupa id') ||
    lower.includes('cek id') ||
    lower.includes('cek status') ||
    lower.includes('id peserta') ||
    lower.includes('status simulasi') ||
    /osn[-_]?\d{3,}/i.test(lower)
  ) {
    category = 'cek_id_status';
    topicTags.push('id_peserta');
  } else if (
    input.matchedRuleId === 'sop-faq-web-blank' ||
    lower.includes('blank') ||
    lower.includes('lemot') ||
    lower.includes('error') ||
    lower.includes('login') ||
    lower.includes('tidak bisa dibuka') ||
    lower.includes('gak bisa masuk')
  ) {
    category = 'kendala_teknis';
    topicTags.push('teknis');
  } else if (
    input.matchedRuleId === 'sop-faq-biaya-final' ||
    lower.includes('biaya') ||
    lower.includes('bayar') ||
    lower.includes('gratis') ||
    lower.includes('jadwal') ||
    lower.includes('tanggal') ||
    lower.includes('kapan')
  ) {
    category = 'biaya_jadwal';
    topicTags.push('biaya_jadwal');
  } else if (
    input.hasMedia &&
    lower.length < 25
  ) {
    category = 'media_gambar';
    topicTags.push('screenshot');
  } else if (
    lower.includes('/soal') ||
    lower.includes('/tanya') ||
    lower.includes('/materi') ||
    lower.includes('soal') ||
    lower.includes('pembahasan') ||
    lower.includes('rumus') ||
    lower.includes('matematika') ||
    lower.includes('ipa') ||
    lower.includes('fisika') ||
    lower.includes('kimia') ||
    lower.includes('biologi') ||
    lower.includes('informatika')
  ) {
    category = 'soal_materi';
    topicTags.push('akademik');
  } else if (
    input.matchedRuleId === 'sop-panduan-daftar-lengkap' ||
    input.matchedRuleId === 'sop-fase3-simulasi-gas' ||
    lower.includes('daftar') ||
    lower.includes('simulasi') ||
    lower.includes('syarat') ||
    lower.includes('olimpiade') ||
    lower.includes('osn') ||
    lower.includes('caranya')
  ) {
    category = 'pendaftaran';
    topicTags.push('pendaftaran');
  } else if (input.hasMedia) {
    category = 'media_gambar';
    topicTags.push('screenshot');
  }

  return { category, sentiment, topicTags };
}

export function buildWaAnalyticsSummary(params: {
  records: MessageAnalyticsRecord[];
  participantStates: ParticipantConversationState[];
  queueStats: WaQueueSnapshot;
  externalParticipantCount: number;
  externalSyncStatus: string;
}): WaAnalyticsSummary {
  const { records, participantStates, queueStats, externalParticipantCount, externalSyncStatus } = params;

  const categoryMap = new Map<MessageCategory, number>();
  (Object.keys(MESSAGE_CATEGORY_LABELS) as MessageCategory[]).forEach((k) => categoryMap.set(k, 0));

  const sentimentCounts: Record<MessageSentiment, number> = {
    antusias: 0,
    bingung_frustrasi: 0,
    netral: 0,
  };

  let sentCount = 0;
  let failedCount = 0;
  let skippedCount = 0;
  let privateCount = 0;
  let groupCount = 0;
  let totalLatency = 0;
  let latencySamples = 0;

  const uniqueSenders = new Set<string>();

  for (const r of records) {
    uniqueSenders.add(r.jid);
    categoryMap.set(r.category, (categoryMap.get(r.category) ?? 0) + 1);
    sentimentCounts[r.sentiment] = (sentimentCounts[r.sentiment] ?? 0) + 1;

    if (r.scope === 'grup') groupCount += 1;
    else privateCount += 1;

    if (r.status === 'terkirim') sentCount += 1;
    else if (r.status === 'gagal') failedCount += 1;
    else if (r.status === 'dilewati') skippedCount += 1;

    if (r.queueLatencyMs > 0) {
      totalLatency += r.queueLatencyMs;
      latencySamples += 1;
    }
  }

  const totalIncoming = records.length;
  const processedTotal = sentCount + failedCount;
  const successRatePct =
    processedTotal > 0 ? Math.round((sentCount / processedTotal) * 100) : 100;

  const avgResponseMs =
    latencySamples > 0 ? Math.round(totalLatency / latencySamples) : queueStats.avgLatencyMs;

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, count]) => ({
      category,
      label: MESSAGE_CATEGORY_LABELS[category],
      count,
      percentage: totalIncoming > 0 ? Math.round((count / totalIncoming) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const phaseMap = new Map<string, number>();
  for (const st of participantStates) {
    phaseMap.set(st.phase, (phaseMap.get(st.phase) ?? 0) + 1);
  }
  const funnelBreakdown = Array.from(phaseMap.entries()).map(([phase, count]) => ({
    phase,
    count,
  }));

  return {
    totalIncoming,
    uniqueContacts: uniqueSenders.size,
    sentCount,
    failedCount,
    skippedCount,
    successRatePct,
    avgResponseMs,
    privateCount,
    groupCount,
    sentimentCounts,
    categoryBreakdown,
    funnelBreakdown,
    queueStats,
    externalSyncStatus,
    externalParticipantCount,
    records: records.slice(0, 150),
  };
}
