import type { WaWarmConfig, WarmTargetItem } from './osn-models';

export const LEGACY_WARM_TEMPLATES_PREFIX =
  'Selamat {{waktu}} {{nama}} 🙏😊, semoga aktivitas hari ini berjalan lancar';

export const DEFAULT_WARM_TEMPLATES: string[] = [
  'Selamat {{waktu}} 🌟✨ Setiap langkah kecil yang kita tekuni hari ini adalah pondasi kesuksesan besar esok hari. Tetap semangat dan jaga kesehatan ya! 💪😊',
  'Assalamualaikum / Halo 🙏❤️ Semoga di hari {{hari}} ini hati selalu tenang, pikiran jernih, dan setiap ikhtiar baik dimudahkan jalannya oleh Tuhan 🌈✨',
  'Semangat {{waktu}}! 🔥🚀 Ingat, proses belajar yang konsisten jauh lebih kuat daripada sekadar bakat sesaat. Terus melangkah penuh percaya diri! 🌟',
  'Halo 😊🌸 Jangan lupa bersyukur atas progres hari ini sekecil apa pun itu. Usaha tulus yang dijaga setiap hari pasti berbuah manis pada waktunya 🍯🏆',
  'Selamat {{waktu}} ☀️🙌 Semoga hari {{hari}} membawa energi baru, kabar baik yang menenangkan hati, serta kelancaran untuk semua target hari ini ✨💫',
  'Hai 💪😊 Tantangan yang terasa berat hari ini sebenarnya sedang melatih mental juara kita. Tarik napas dalam, senyum, dan lanjutkan dengan tenang ya 🌟🙏',
  'Salam hangat di {{waktu}} hari {{hari}} 🌿✨ Tidak perlu membandingkan langkah kita dengan orang lain; fokus saja menjadi versi lebih baik dari kemarin 🚀💛',
  'Selamat {{waktu}} 🏆🔥 Prestasi terbaik selalu lahir dari kebiasaan disiplin yang dijaga saat orang lain memilih menyerah. Semangat terus menjemput impian! 🌟👏',
  'Halo 🙏😊 Doa terbaik di hari {{hari}} ini: semoga ilmu makin bertambah, hati makin lapang, dan segala urusan keluarga selalu diliputi keberkahan ❤️🌈',
  'Semangat beraktivitas! ⚡✨ Kegagalan kecil hanyalah tanda bahwa kita berani mencoba. Bangkit lagi, evaluasi pelan-pelan, dan buktikan ketangguhanmu 💪🔥',
  'Selamat {{waktu}} 🌻😊 Kebaikan dan ketulusan yang kita tanam dalam belajar hari ini akan menjadi cahaya yang menuntun langkah masa depan 🌟🙏',
  'Hai 🚀📚 Satu halaman, satu latihan, dan satu doa yang tulus hari ini sudah cukup membuat kita lebih dekat dengan cita-cita besar. Yuk tetap konsisten! ✨💪',
  'Selamat {{waktu}} di hari {{hari}} 🌈🤍 Semoga lelahmu hari ini diganti dengan kebahagiaan, ilmu yang bermanfaat, dan senyum bangga di masa depan 🌟😊',
  'Halo 💡✨ Orang hebat bukan yang tidak pernah ragu, melainkan yang tetap melangkah meski masih ada rasa takut. Terus bertumbuh dan jangan padam! 🔥🙌',
  'Salam semangat ☕🌟 Sebelum memulai kesibukan {{waktu}} ini, luangkan sejenak rasa syukur—hati yang tenang akan melahirkan ide dan fokus terbaik 🙏💛',
  'Selamat {{waktu}} 🏅🚀 Setiap latihan yang terasa menantang adalah investasi berharga untuk ketajaman pikiran. Tetap tekun, sabar, dan penuh harap baik! ✨😊',
  'Hai 🌸🙏 Semoga langkahmu di hari {{hari}} selalu dikelilingi orang-orang baik yang mendukung impian dan pertumbuhanmu ke arah terbaik 🌟❤️',
  'Semangat {{waktu}} 🔥💫 Jangan pernah meremehkan kekuatan doa dan usaha yang berjalan beriringan. Apa pun targetmu hari ini, kerjakan dengan sepenuh hati! 🏆🙌',
  'Halo 🌞😊 Hari {{hari}} adalah kesempatan baru untuk memperbaiki yang kemarin belum sempat tuntas. Mulai perlahan tapi pasti, kamu pasti bisa! 💪✨',
  'Selamat {{waktu}} 📖🌟 Ilmu yang dikejar dengan sabar dan adab yang baik akan menetap lama dan membawa kemuliaan. Terus semangat belajar dan berkarya! 🙏🔥',
  'Hai 💙✨ Ketika merasa lelah, istirahatlah sejenak tanpa harus berhenti bermimpi. Esok masih luas dan penuh peluang indah menanti usaha kita 🌈🚀',
  'Selamat {{waktu}} 🌟🤗 Terima kasih sudah terus berjuang dengan tulus sampai detik ini. Semoga setiap tetes usahamu dibalas hasil terbaik 🏆❤️',
  'Halo ⚡🙏 Konsistensi 15 menit yang dijaga tiap hari sanggup mengalahkan semangat besar yang hanya muncul sebulan sekali. Yuk jaga ritme baik hari ini! 💪✨',
  'Semangat hari {{hari}}! 🌿🔥 Percayalah, tidak ada usaha tulus yang benar-benar sia-sia—semuanya sedang dirangkai indah pada waktunya 🌟😊',
  'Selamat {{waktu}} 🎯🚀 Fokus pada hal yang bisa kita kendalikan hari ini: usaha maksimal, sikap rendah hati, dan doa tanpa henti 🙏✨',
  'Hai 🌷😊 Semoga suasana hati di {{waktu}} ini sejuk dan penuh inspirasi. Terus nyalakan semangat berprestasi tanpa melupakan kebahagiaan diri 💛🌟',
  'Selamat {{waktu}} 💪🏆 Juara sejati ditempa oleh ketekunan di ruang sunyi sebelum tampil di panggung besar. Nikmati prosesnya dengan gembira ya! ✨🔥',
  'Halo 🌈🙏 Setiap pagi dan sore selalu membawa harapan baru. Semoga hari {{hari}} ini penuh kejutan baik dan kemudahan di setiap langkahmu 🌟❤️',
  'Semangat terus! 🚀✨ Teruslah berlatih dengan hati gembira dan niat tulus membahagiakan orang tua. Langit tidak pernah menutup mata atas kerja kerasmu! 🙏🏆',
  'Selamat {{waktu}} 🌟💫 Jaga semangat, jaga fokus, dan jaga kesehatan. Semoga hari ini menjadi salah satu hari paling produktif dan membahagiakan bagimu! 😊🔥',
];

const MOTIVATIONAL_OPENERS: string[] = [
  'Selamat {{waktu}} 🌟✨',
  'Halo, semangat di hari {{hari}}! 🔥🚀',
  'Salam hangat di {{waktu}} ini 🙏❤️',
  'Hai sahabat hebat 💪😊',
  'Semangat {{waktu}} ☀️🌈',
  'Assalamualaikum / Halo 🌸✨',
  'Semoga {{waktu}} ini penuh berkah 🌿💛',
  'Tetap menyala semangatnya hari ini! ⚡🏆',
];

const MOTIVATIONAL_CORES: string[] = [
  'ketekunan hari ini adalah tiket emas menuju pencapaian luar biasa esok hari',
  'langkah kecil yang konsisten jauh lebih berarti daripada rencana besar tanpa tindakan',
  'setiap tantangan belajar yang berhasil dilewati sedang membentuk mental juara yang tangguh',
  'usaha yang disertai doa tulus dan hati rendah hati selalu menemukan jalan terbaiknya',
  'proses tidak pernah mengkhianati kesabaran dan kerja keras yang dijaga setiap waktu',
  'fokus yang tenang dan rasa ingin tahu yang tinggi akan membuka banyak pintu prestasi',
  'hari ini adalah halaman baru untuk menuliskan progres terbaik tanpa harus tergesa-gesa',
  'keberanian untuk terus mencoba lagi setelah lelah adalah ciri pribadi unggul sejati',
  'setiap menit yang diinvestasikan untuk belajar hari ini akan tumbuh berlipat ganda nanti',
  'hati yang bersyukur membuat pikiran lebih jernih dalam menghadapi soal dan tantangan apa pun',
];

const MOTIVATIONAL_CLOSERS: string[] = [
  'Semoga setiap urusan hari {{hari}} dimudahkan dan membuahkan hasil membanggakan 🙏🏆',
  'Jangan lupa jaga kesehatan, tetap tersenyum, dan nikmati proses bertumbuhnya ya 😊🌟',
  'Doa terbaik agar ilmu makin berkah dan cita-cita mulia segera terwujud ✨❤️',
  'Terus melangkah percaya diri, kabar baik sedang menanti di ujung ketekunanmu 🚀🔥',
  'Semangat terus untuk terus berkarya, belajar, dan menebar energi positif! 💪🌈',
  'Semoga keluarga selalu sehat, hati selalu lapang, dan rezeki makin lancar 🌿🙏',
];

const MOTIVATIONAL_EMOJI_SETS: string[] = [
  '🌟✨💪',
  '🔥🚀🏆',
  '🙏❤️🌈',
  '😊🌸☀️',
  '⚡📚✨',
  '🌻💛🙌',
  '🏅💫😊',
  '🌿🔥🙏',
];

/**
 * Formats a Date into WIB (Asia/Jakarta, UTC+7) YYYY-MM-DD, HH:mm, day name, and greeting part.
 */
export function getWibClockInfo(now: Date = new Date()): {
  dateWib: string;
  hhmm: string;
  minutesOfDay: number;
  waktuGreeting: 'pagi' | 'siang' | 'sore' | 'malam';
  hariName: string;
} {
  const wibMs = now.getTime() + 7 * 3600 * 1000;
  const wib = new Date(wibMs);
  const year = wib.getUTCFullYear();
  const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wib.getUTCDate()).padStart(2, '0');
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();

  const hariList = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const hariName = hariList[wib.getUTCDay()] ?? 'Hari ini';

  let waktuGreeting: 'pagi' | 'siang' | 'sore' | 'malam' = 'pagi';
  if (hour >= 4 && hour < 11) {
    waktuGreeting = 'pagi';
  } else if (hour >= 11 && hour < 15) {
    waktuGreeting = 'siang';
  } else if (hour >= 15 && hour < 18) {
    waktuGreeting = 'sore';
  } else {
    waktuGreeting = 'malam';
  }

  return {
    dateWib: `${year}-${month}-${day}`,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    minutesOfDay: hour * 60 + minute,
    waktuGreeting,
    hariName,
  };
}

/**
 * Normalizes any Indonesian or international phone string (e.g. 0812-3456-7890, +62 812...)
 * into digits-only MSISDN (62812...) and standard WhatsApp JID.
 */
export function normalizeWarmPhoneNumber(
  rawInput: string,
): { phoneNumber: string; jid: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const base = trimmed.includes('@') ? (trimmed.split('@')[0] ?? '') : trimmed;
  let digits = base.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 9) {
    digits = `62${digits.slice(1)}`;
  }

  if (digits.length < 8 || digits.length > 16) {
    return null;
  }

  return {
    phoneNumber: digits,
    jid: `${digits}@s.whatsapp.net`,
  };
}

/**
 * Parses single or multi-line/comma-separated destination entries.
 * Supports formats like:
 * - "081234567890"
 * - "081234567890 - Admin Pusat"
 * - "Pembina 1 | 6281234567890"
 */
export function parseBulkWarmTargets(
  rawText: string,
  defaultLabelPrefix = 'Nomor Tujuan',
): { phoneNumber: string; jid: string; label: string }[] {
  const tokens = rawText
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const seenPhones = new Set<string>();
  const results: { phoneNumber: string; jid: string; label: string }[] = [];

  for (const token of tokens) {
    let phonePart = token;
    let labelPart = '';

    const sepMatch = token.match(/^(.+?)\s*(?:\||::|\s-\s)\s*(.+)$/);
    if (sepMatch) {
      const left = sepMatch[1].trim();
      const right = sepMatch[2].trim();
      const leftDigits = left.replace(/\D/g, '');
      const rightDigits = right.replace(/\D/g, '');
      if (rightDigits.length >= 8 && leftDigits.length < 8) {
        labelPart = left;
        phonePart = right;
      } else {
        phonePart = left;
        labelPart = right;
      }
    }

    const normalized = normalizeWarmPhoneNumber(phonePart);
    if (!normalized || seenPhones.has(normalized.phoneNumber)) {
      continue;
    }

    seenPhones.add(normalized.phoneNumber);
    results.push({
      phoneNumber: normalized.phoneNumber,
      jid: normalized.jid,
      label: labelPart || `${defaultLabelPrefix} ${results.length + 1}`,
    });
  }

  return results;
}

export function isWithinWarmActiveHours(
  now: Date,
  startHHMM: string,
  endHHMM: string,
): boolean {
  const parseHHMM = (val: string, fallback: number): number => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(val.trim());
    if (!m) return fallback;
    const h = Math.max(0, Math.min(23, Number(m[1])));
    const min = Math.max(0, Math.min(59, Number(m[2])));
    return h * 60 + min;
  };

  const start = parseHHMM(startHHMM, 8 * 60);
  const end = parseHHMM(endHHMM, 20 * 60);
  const { minutesOfDay } = getWibClockInfo(now);

  if (start === end) return true;
  if (start < end) {
    return minutesOfDay >= start && minutesOfDay <= end;
  }
  // Overnight window (e.g. 21:00 to 06:00)
  return minutesOfDay >= start || minutesOfDay <= end;
}

/**
 * Resets sentToday counters when calendar day (WIB) rolls over.
 */
export function normalizeTargetDailyCounters(
  targets: WarmTargetItem[],
  todayWib: string,
): WarmTargetItem[] {
  return targets.map((t) =>
    t.lastSentDateWib === todayWib
      ? t
      : {
          ...t,
          sentToday: 0,
        },
  );
}

/**
 * Resolves minimum interval in milliseconds from seconds config (preferred) or legacy minutes.
 */
export function getWarmMinIntervalMs(
  config: Pick<WaWarmConfig, 'minIntervalSeconds' | 'intervalMinutes'>,
): number {
  if (typeof config.minIntervalSeconds === 'number' && config.minIntervalSeconds > 0) {
    return Math.max(5, config.minIntervalSeconds) * 1000;
  }
  return Math.max(1, config.intervalMinutes) * 60 * 1000;
}

/**
 * Detects generic/system target labels (e.g. "Target Warm 1", "Nomor Tujuan 2", "Kontak 6508", phone digits)
 * so they are never leaked into outgoing motivational WhatsApp message text.
 */
export function isGenericWarmLabel(label?: string | null): boolean {
  const trimmed = (label ?? '').trim();
  if (!trimmed) return true;
  return /^(target\s*warm(\s*\d+)?|nomor\s*(tujuan|warm)(\s*\d+)?|kontak\s*\d+|whatsapp\s*\d+|\+?\d[\d\s-]{4,})$/i.test(
    trimmed,
  );
}

export function formatWarmGreetingName(label?: string | null): string {
  const trimmed = (label ?? '').trim();
  if (!trimmed || isGenericWarmLabel(trimmed)) {
    return '';
  }
  return trimmed;
}

/**
 * Picks the next eligible destination target with strict alternation (round-robin: avoid repeating
 * lastTargetId when multiple targets are enabled, then fewest sentToday, then oldest attempt).
 * dailyLimitPerTarget <= 0 means unlimited daily messages.
 */
export function pickNextWarmTarget(params: {
  targets: WarmTargetItem[];
  config: WaWarmConfig;
  nowMs?: number;
  ignoreInterval?: boolean;
  lastTargetId?: string | null;
}): WarmTargetItem | null {
  const nowMs = params.nowMs ?? Date.now();
  const nowDate = new Date(nowMs);
  const { dateWib } = getWibClockInfo(nowDate);
  const minIntervalMs = getWarmMinIntervalMs(params.config);
  const hasDailyCap = params.config.dailyLimitPerTarget > 0;
  const effectiveLastId = params.lastTargetId ?? params.config.lastDispatchedTargetId ?? null;

  const refreshed = normalizeTargetDailyCounters(params.targets, dateWib);
  const enabledTargets = refreshed.filter(
    (t) => t.enabled && (!hasDailyCap || t.sentToday < params.config.dailyLimitPerTarget),
  );
  if (enabledTargets.length === 0) return null;

  const eligible = enabledTargets.filter((t) => {
    if (params.ignoreInterval) return true;
    // When alternating across 2+ targets and another target is due, don't let a stale touch block rotation
    if (enabledTargets.length > 1 && effectiveLastId && t.id !== effectiveLastId) {
      return true;
    }
    const latestTouch = t.lastAttemptAt || t.lastSentAt;
    if (latestTouch) {
      const lastMs = Date.parse(latestTouch);
      if (!Number.isNaN(lastMs) && nowMs - lastMs < minIntervalMs * 0.75) {
        return false;
      }
    }
    return true;
  });

  if (eligible.length === 0) return null;

  const hasAlternativeTarget =
    Boolean(effectiveLastId) && eligible.some((t) => t.id !== effectiveLastId);

  eligible.sort((a, b) => {
    if (hasAlternativeTarget && effectiveLastId) {
      const aIsLast = a.id === effectiveLastId ? 1 : 0;
      const bIsLast = b.id === effectiveLastId ? 1 : 0;
      if (aIsLast !== bIsLast) return aIsLast - bIsLast;
    }
    if (a.sentToday !== b.sentToday) return a.sentToday - b.sentToday;
    const aMs = Date.parse(a.lastAttemptAt || a.lastSentAt || '') || 0;
    const bMs = Date.parse(b.lastAttemptAt || b.lastSentAt || '') || 0;
    return aMs - bMs;
  });

  return eligible[0] ?? null;
}

export function renderWarmTemplate(
  template: string,
  target: Pick<WarmTargetItem, 'label' | 'phoneNumber' | 'totalSent'>,
  now: Date = new Date(),
): string {
  const clock = getWibClockInfo(now);
  const displayName = formatWarmGreetingName(target.label);
  return template
    .replace(/\{\{\s*nama\s*\}\}/gi, displayName)
    .replace(/\{\{\s*nomor\s*\}\}/gi, target.phoneNumber)
    .replace(/\{\{\s*waktu\s*\}\}/gi, clock.waktuGreeting)
    .replace(/\{\{\s*hari\s*\}\}/gi, clock.hariName)
    .replace(/\{\{\s*urutan\s*\}\}/gi, String((target.totalSent ?? 0) + 1))
    .replace(/\s+([,!.?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function normalizeMessageSignature(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWordTokenSet(signature: string): Set<string> {
  return new Set(
    signature
      .split(' ')
      .map((w) => w.trim())
      .filter((w) => w.length >= 2),
  );
}

/**
 * Checks whether a candidate warm message is identical or overly similar (>= 82% word overlap)
 * to any previously sent or previewed warm message.
 */
export function isDuplicateWarmMessage(
  candidate: string,
  recentMessages: readonly string[],
): boolean {
  const candSig = normalizeMessageSignature(candidate);
  if (!candSig) return true;

  const candTokens = getWordTokenSet(candSig);
  for (const prev of recentMessages) {
    const prevSig = normalizeMessageSignature(prev);
    if (!prevSig) continue;
    if (candSig === prevSig) {
      return true;
    }

    const prevTokens = getWordTokenSet(prevSig);
    if (candTokens.size >= 5 && prevTokens.size >= 5) {
      let intersection = 0;
      for (const tok of candTokens) {
        if (prevTokens.has(tok)) intersection += 1;
      }
      const union = candTokens.size + prevTokens.size - intersection;
      if (union > 0 && intersection / union >= 0.82) {
        return true;
      }
    }
  }
  return false;
}

export function pickWarmTemplateForTarget(
  templates: string[],
  target: Pick<WarmTargetItem, 'label' | 'phoneNumber' | 'totalSent'>,
  now: Date = new Date(),
): string {
  const pool = templates.map((t) => t.trim()).filter(Boolean);
  const activePool = pool.length > 0 ? pool : DEFAULT_WARM_TEMPLATES;
  const idx = Math.abs(target.totalSent ?? 0) % activePool.length;
  return renderWarmTemplate(activePool[idx], target, now);
}

/**
 * Picks or dynamically synthesizes a fresh, emoji-rich motivational WhatsApp message
 * strictly distinct from every message in `recentMessages`.
 */
export function pickUniqueMotivationalMessage(params: {
  templates?: string[];
  target: Pick<WarmTargetItem, 'label' | 'phoneNumber' | 'totalSent'>;
  recentMessages: readonly string[];
  now?: Date;
  randomFn?: () => number;
}): string {
  const now = params.now ?? new Date();
  const randomFn = params.randomFn ?? Math.random;

  const customPool = (params.templates ?? []).map((t) => t.trim()).filter(Boolean);
  const mergedTemplates = [...customPool];
  for (const tpl of DEFAULT_WARM_TEMPLATES) {
    if (!mergedTemplates.includes(tpl)) {
      mergedTemplates.push(tpl);
    }
  }

  // Try shuffled unused candidates from merged template pool first
  const offset = Math.floor(randomFn() * mergedTemplates.length);
  for (let i = 0; i < mergedTemplates.length; i++) {
    const tpl = mergedTemplates[(offset + i) % mergedTemplates.length];
    const rendered = renderWarmTemplate(tpl, params.target, now);
    if (!isDuplicateWarmMessage(rendered, params.recentMessages)) {
      return rendered;
    }
  }

  // Synthesize fresh unique combination if every template was already used
  const clock = getWibClockInfo(now);
  const baseSeed = params.recentMessages.length + (params.target.totalSent ?? 0);
  const totalCombos =
    MOTIVATIONAL_OPENERS.length * MOTIVATIONAL_CORES.length * MOTIVATIONAL_CLOSERS.length;

  for (let attempt = 0; attempt < Math.min(totalCombos, 120); attempt++) {
    const step = baseSeed + attempt + Math.floor(randomFn() * 31);
    const opener = renderWarmTemplate(
      MOTIVATIONAL_OPENERS[step % MOTIVATIONAL_OPENERS.length],
      params.target,
      now,
    );
    const core =
      MOTIVATIONAL_CORES[Math.floor(step / 3) % MOTIVATIONAL_CORES.length];
    const closer = renderWarmTemplate(
      MOTIVATIONAL_CLOSERS[Math.floor(step / 7) % MOTIVATIONAL_CLOSERS.length],
      params.target,
      now,
    );
    const emojis = MOTIVATIONAL_EMOJI_SETS[step % MOTIVATIONAL_EMOJI_SETS.length];

    const capitalizedCore = core.charAt(0).toUpperCase() + core.slice(1);
    const candidate = `${opener} Ingat selalu bahwa ${capitalizedCore.toLowerCase()}. ${closer} ${emojis}`;
    if (!isDuplicateWarmMessage(candidate, params.recentMessages)) {
      return candidate;
    }
  }

  // Absolute fallback with unique time-tagged motivational note so duplicates are impossible
  const uniqueStamp = `${clock.hhmm}:${String(now.getUTCSeconds()).padStart(2, '0')}`;
  const greetingName = formatWarmGreetingName(params.target.label);
  const greetingPrefix = greetingName
    ? `Selamat ${clock.waktuGreeting} ${greetingName}`
    : `Selamat ${clock.waktuGreeting}`;
  return `${greetingPrefix} 🌟✨ Semangat baru di menit ${uniqueStamp} hari ${clock.hariName}: setiap usaha tulusmu hari ini pasti mendekatkan pada hasil terbaik! Tetap optimistis dan jaga kesehatan ya 💪🙏🔥`;
}

/**
 * Computes a randomized delay between minSeconds and maxSeconds (default 20–60s).
 */
export function computeRandomWarmDelayMs(
  minSeconds: number,
  maxSeconds: number,
  randomFn: () => number = Math.random,
): number {
  const safeMin = Math.max(5, Math.round(minSeconds));
  const safeMax = Math.max(safeMin, Math.round(maxSeconds));
  const minMs = safeMin * 1000;
  const maxMs = safeMax * 1000;
  const span = maxMs - minMs;
  const ratio = Math.min(1, Math.max(0, randomFn()));
  return minMs + Math.round(ratio * span);
}

/**
 * Resolves the next scheduled delay in ms from WaWarmConfig, favoring second-precision
 * random intervals (20–60s) when configured, with backward compatibility for minute configs.
 */
export function resolveWarmDelayMs(
  config: Pick<WaWarmConfig, 'minIntervalSeconds' | 'maxIntervalSeconds' | 'intervalMinutes' | 'jitterSeconds'>,
  randomFn: () => number = Math.random,
): number {
  if (
    typeof config.minIntervalSeconds === 'number' &&
    typeof config.maxIntervalSeconds === 'number' &&
    config.minIntervalSeconds > 0 &&
    config.maxIntervalSeconds >= config.minIntervalSeconds
  ) {
    return computeRandomWarmDelayMs(
      config.minIntervalSeconds,
      config.maxIntervalSeconds,
      randomFn,
    );
  }
  return computeNextWarmDelayMs(config.intervalMinutes, config.jitterSeconds, randomFn);
}

export function computeNextWarmDelayMs(
  intervalMinutes: number,
  jitterSeconds: number,
  randomFn: () => number = Math.random,
): number {
  const baseMs = Math.max(1, intervalMinutes) * 60 * 1000;
  const maxJitterMs = Math.max(0, jitterSeconds) * 1000;
  const jitterMs = maxJitterMs > 0 ? Math.floor(randomFn() * (maxJitterMs + 1)) : 0;
  return baseMs + jitterMs;
}

export function formatWarmIntervalLabel(
  minSeconds: number,
  maxSeconds: number,
): string {
  const minS = Math.max(5, Math.round(minSeconds || 0));
  const maxS = Math.max(minS, Math.round(maxSeconds || minS));

  if (minS === maxS) {
    if (minS >= 3600 && minS % 3600 === 0) {
      return `${minS / 3600} jam`;
    }
    if (minS >= 3600) {
      const h = Math.floor(minS / 3600);
      const m = Math.round((minS % 3600) / 60);
      return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
    }
    if (minS >= 60 && minS % 60 === 0) {
      return `${minS / 60} menit`;
    }
    return `${minS} detik`;
  }

  if (minS >= 3600 && maxS >= 3600 && minS % 3600 === 0 && maxS % 3600 === 0) {
    return `${minS / 3600}–${maxS / 3600} jam`;
  }
  if (minS >= 60 && maxS >= 60 && minS % 60 === 0 && maxS % 60 === 0) {
    return `${minS / 60}–${maxS / 60} menit`;
  }
  return `${minS}–${maxS} detik`;
}

export function formatWarmCountdownSeconds(diffSeconds: number): string {
  const safe = Math.max(0, Math.ceil(diffSeconds));
  if (safe === 0) return 'Mengirim sekarang...';
  if (safe < 60) return `Kirim dlm ${safe} dtk`;
  if (safe < 3600) {
    const mins = Math.floor(safe / 60);
    const remSec = safe % 60;
    return `Kirim dlm ${mins}m ${remSec}d`;
  }
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const remSec = safe % 60;
  return `Kirim dlm ${hours}j ${mins}m ${remSec}d`;
}
