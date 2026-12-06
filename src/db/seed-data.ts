import type {
  BotMessageItem,
  CompetitionItem,
  NotificationLogItem,
  PracticeQuestionItem,
  ScoreReportItem,
  StudyMaterialItem,
} from '../app/core/osn-models';

export const SEED_COMPETITIONS: Omit<CompetitionItem, 'id'>[] = [
  {
    title: 'OSN Tingkat Kabupaten/Kota (OSN-K) 2026',
    bidang: 'Semua Bidang',
    stage: 'OSN-K',
    eventDate: '2026-11-24 08:00 WIB',
    location: 'Sekolah Masing-Masing (Daring ANBK)',
    status: 'Pendaftaran',
    notifyWhatsapp: true,
    notifyEmail: true,
    calendarEventId: null,
  },
  {
    title: 'Simulasi Akbar & Pembahasan OSN Informatika',
    bidang: 'Informatika',
    stage: 'OSN-K',
    eventDate: '2026-11-19 19:30 WIB',
    location: 'Portal Bot WA & Dashboard OSN',
    status: 'Berlangsung',
    notifyWhatsapp: true,
    notifyEmail: true,
    calendarEventId: null,
  },
  {
    title: 'OSN Tingkat Provinsi (OSN-P) 2026',
    bidang: 'Matematika',
    stage: 'OSN-P',
    eventDate: '2026-12-10 08:00 WIB',
    location: 'BPTIK Provinsi / Daring Terpusat',
    status: 'Terjadwal',
    notifyWhatsapp: true,
    notifyEmail: true,
    calendarEventId: null,
  },
  {
    title: 'Olimpiade Sains Nasional (OSN-N) Final',
    bidang: 'Fisika',
    stage: 'OSN-N',
    eventDate: '2027-01-18 08:00 WIB',
    location: 'Jakarta Convention Hall & Lab Terpadu',
    status: 'Terjadwal',
    notifyWhatsapp: true,
    notifyEmail: true,
    calendarEventId: null,
  },
];

export const SEED_MATERIALS: Omit<StudyMaterialItem, 'id'>[] = [
  {
    title: 'Teori Bilangan: Kongruensi Modulo & Teorema Euler',
    bidang: 'Matematika',
    level: 'OSN-P',
    summary:
      'Ringkasan teorema Fermat Kecil, fungsi totient Euler, Chinese Remainder Theorem, dan strategi pembuktian soal eksponen modulo.',
    contentMarkdown:
      '1. Definisi Kongruensi: a ≡ b (mod m) jika m membagi (a - b).\n2. Teorema Euler: jika gcd(a, n) = 1, maka a^φ(n) ≡ 1 (mod n).\n3. Chinese Remainder Theorem untuk sistem kongruensi koprima sepasang demi sepasang.\n4. Latihan Kunci: Tentukan dua digit terakhir dari 7^2026 menggunakan modulo 100.',
    docUrl: null,
    formUrl: null,
  },
  {
    title: 'Pemrograman Dinamis (DP) & Optimasi Graf Berarah',
    bidang: 'Informatika',
    level: 'OSN-P',
    summary:
      'Pola transisi DP pada DAG, bitmask DP untuk himpunan bagian kecil, dan teknik prefix sum 2D untuk mempercepat kompleksitas.',
    contentMarkdown:
      '1. Identifikasi submasalah tumpang tindih dan struktur optimal.\n2. DP pada Pohon (Tree DP): hitung kontribusi tiap subtree secara bottom-up.\n3. Kompleksitas target OSN-P: O(N log N) atau O(N √N) untuk N ≤ 10^5.\n4. Studi Kasus: Menentukan panjang lintasan terpanjang berbobot pada graf asiklik.',
    docUrl: null,
    formUrl: null,
  },
  {
    title: 'Mekanika Analitik: Momen Inersia & Kekekalan Momentum Sudut',
    bidang: 'Fisika',
    level: 'OSN-K',
    summary:
      'Penerapan teorema sumbu sejajar, dinamika benda tegar menggelinding tanpa slip, serta tumbukan eksentrik.',
    contentMarkdown:
      '1. Teorema Sumbu Sejajar: I = I_cm + M d^2.\n2. Syarat menggelinding tanpa slip: v_cm = ω R dan a_cm = α R.\n3. Kekekalan momentum sudut berlaku saat torsi eksternal neto terhadap poros bernilai nol.',
    docUrl: null,
    formUrl: null,
  },
  {
    title: 'Termodinamika Kimia & Pergeseran Kesetimbangan',
    bidang: 'Kimia',
    level: 'OSN-K',
    summary:
      'Hubungan energi bebas Gibbs ΔG° = -RT ln K, persamaan van t Hoff, serta analisis kurva titrasi asam poliprotik.',
    contentMarkdown:
      '1. Spontanitas reaksi ditentukan oleh tanda ΔG = ΔH - TΔS.\n2. Ketergantungan tetapan kesetimbangan K terhadap suhu via persamaan van t Hoff.\n3. Buffer kapasitas maksimum tercapai saat pH = pKa.',
    docUrl: null,
    formUrl: null,
  },
  {
    title: 'Genetika Populasi & Hukum Hardy-Weinberg',
    bidang: 'Biologi',
    level: 'OSN-K',
    summary:
      'Perhitungan frekuensi alel p + q = 1, penyimpangan akibat seleksi alam, genetic drift, dan silsilah pewarisan terpaut kromosom X.',
    contentMarkdown:
      '1. Syarat kesetimbangan Hardy-Weinberg: populasi besar, perkawinan acak, tanpa mutasi/seleksi/migrasi.\n2. Frekuensi pembawa sifat resesif autosomal adalah 2pq.\n3. Analisis pohon silsilah untuk membedakan sifat dominan dan resesif.',
    docUrl: null,
    formUrl: null,
  },
];

export const SEED_QUESTIONS: Omit<PracticeQuestionItem, 'id'>[] = [
  {
    bidang: 'Matematika',
    stage: 'OSN-K',
    questionText:
      'Tentukan sisa pembagian bilangan 3^2026 oleh 7.',
    options: [
      { key: 'A', text: '1' },
      { key: 'B', text: '2' },
      { key: 'C', text: '4' },
      { key: 'D', text: '6' },
    ],
    correctOption: 'B',
    explanation:
      'Berdasarkan Teorema Fermat Kecil, 3^6 ≡ 1 (mod 7). Karena 2026 = 6 × 337 + 4, maka 3^2026 ≡ 3^4 = 81 ≡ 4 (mod 7). Koreksi: 81 = 7 × 11 + 4, sehingga jawabannya C (4). Mari cek: 3^1=3, 3^2=2, 3^3=6, 3^4=4, 3^5=5, 3^6=1. Betul, 3^4 ≡ 4 (mod 7)!',
    pointsValue: 25,
  },
  {
    bidang: 'Matematika',
    stage: 'OSN-P',
    questionText:
      'Banyaknya solusi bilangan bulat non-negatif dari persamaan x + y + z = 12 dengan syarat x ≥ 2 dan y ≤ 5 adalah...',
    options: [
      { key: 'A', text: '51' },
      { key: 'B', text: '55' },
      { key: 'C', text: '66' },
      { key: 'D', text: '45' },
    ],
    correctOption: 'A',
    explanation:
      'Substitusi x\' = x - 2 ≥ 0 sehingga x\' + y + z = 10. Total solusi tanpa batas atas y adalah C(12, 2) = 66. Solusi dengan y ≥ 6 (y\' = y - 6 ≥ 0) memenuhi x\' + y\' + z = 4 sebanyak C(6, 2) = 15. Jadi solusi valid = 66 - 15 = 51.',
    pointsValue: 35,
  },
  {
    bidang: 'Informatika',
    stage: 'OSN-K',
    questionText:
      'Diberikan graf tak berarah berbobot positif dengan V = 10^4 simpul dan E = 5 × 10^4 sisi. Algoritma shortest path dari satu sumber yang paling efisien adalah...',
    options: [
      { key: 'A', text: 'Floyd-Warshall O(V^3)' },
      { key: 'B', text: 'Bellman-Ford O(V · E)' },
      { key: 'C', text: 'Dijkstra dengan Priority Queue O((V + E) log V)' },
      { key: 'D', text: 'BFS standar tanpa bobot O(V + E)' },
    ],
    correctOption: 'C',
    explanation:
      'Karena seluruh bobot sisi bernilai positif dan hanya dari satu sumber, Dijkstra dengan binary heap/priority queue bekerja dalam waktu O((V + E) log V) yang sangat cepat untuk V = 10^4 dan E = 5×10^4.',
    pointsValue: 25,
  },
  {
    bidang: 'Informatika',
    stage: 'OSN-P',
    questionText:
      'Berapa kompleksitas waktu terbaik untuk mencari Longest Increasing Subsequence (LIS) dari array berukuran N = 2 × 10^5?',
    options: [
      { key: 'A', text: 'O(N^2)' },
      { key: 'B', text: 'O(N log N)' },
      { key: 'C', text: 'O(N √N)' },
      { key: 'D', text: 'O(2^N)' },
    ],
    correctOption: 'B',
    explanation:
      'Menggunakan patience sorting (array tails + binary search lower_bound), LIS dapat dihitung dalam O(N log N) sehingga aman di bawah batas waktu 1 detik untuk N = 2 × 10^5.',
    pointsValue: 35,
  },
  {
    bidang: 'Fisika',
    stage: 'OSN-K',
    questionText:
      'Sebuah silinder pejal bermassa M dan jari-jari R menggelinding tanpa slip menuruni bidang miring bersudut θ. Percepatan pusat massanya adalah...',
    options: [
      { key: 'A', text: '(1/2) g sin θ' },
      { key: 'B', text: '(2/3) g sin θ' },
      { key: 'C', text: '(5/7) g sin θ' },
      { key: 'D', text: 'g sin θ' },
    ],
    correctOption: 'B',
    explanation:
      'Untuk silinder pejal I = (1/2) M R^2. Percepatan a = g sin θ / (1 + I/(MR^2)) = g sin θ / (1 + 1/2) = (2/3) g sin θ.',
    pointsValue: 25,
  },
  {
    bidang: 'Kimia',
    stage: 'OSN-K',
    questionText:
      'Jika tetapan kesetimbangan Kc suatu reaksi endoterm pada 300 K bernilai 4,0, maka ketika suhu dinaikkan menjadi 400 K nilai Kc akan...',
    options: [
      { key: 'A', text: 'Menurun karena entropi turun' },
      { key: 'B', text: 'Tetap 4,0' },
      { key: 'C', text: 'Meningkat lebih besar dari 4,0' },
      { key: 'D', text: 'Menjadi nol' },
    ],
    correctOption: 'C',
    explanation:
      'Menurut asas Le Chatelier dan persamaan van t Hoff (ΔH° > 0 untuk endoterm), kenaikan suhu menggeser kesetimbangan ke arah produk sehingga nilai Kc meningkat.',
    pointsValue: 25,
  },
  {
    bidang: 'Biologi',
    stage: 'OSN-K',
    questionText:
      'Dalam suatu populasi dalam kesetimbangan Hardy-Weinberg, 9% individu menunjukkan sifat resesif autosomal. Berapakah persentase individu heterozigot pembawa sifat?',
    options: [
      { key: 'A', text: '21%' },
      { key: 'B', text: '42%' },
      { key: 'C', text: '49%' },
      { key: 'D', text: '30%' },
    ],
    correctOption: 'B',
    explanation:
      'q^2 = 0,09 -> q = 0,3 -> p = 1 - 0,3 = 0,7. Frekuensi heterozigot adalah 2pq = 2(0,7)(0,3) = 0,42 atau 42%.',
    pointsValue: 25,
  },
];

// Fix question 1 correctOption to C (since 3^4 = 81 ≡ 4 mod 7)
SEED_QUESTIONS[0].correctOption = 'C';
SEED_QUESTIONS[0].explanation =
  'Berdasarkan Teorema Fermat Kecil, 3^6 ≡ 1 (mod 7). Karena 2026 = 6 × 337 + 4, maka 3^2026 ≡ 3^4 = 81 ≡ 4 (mod 7).';

export function buildSeedScores(): Omit<ScoreReportItem, 'id'>[] {
  const now = Date.now();
  const min = 60 * 1000;
  return [
    {
      participantUid: 'seed-nadia',
      participantName: 'Nadia Kusuma',
      school: 'SMA Negeri 8 Jakarta',
      bidang: 'Matematika',
      sessionTitle: 'Drill Teori Bilangan OSN-P',
      scoreEarned: 185,
      correctCount: 9,
      totalCount: 10,
      streakCount: 7,
      source: 'whatsapp_bot',
      createdAt: new Date(now - 12 * min).toISOString(),
    },
    {
      participantUid: 'seed-farhan',
      participantName: 'Farhan Al-Ghifari',
      school: 'MAN Insan Cendekia Serpong',
      bidang: 'Informatika',
      sessionTitle: 'Simulasi DP & Graf Berarah',
      scoreEarned: 170,
      correctCount: 8,
      totalCount: 9,
      streakCount: 6,
      source: 'whatsapp_bot',
      createdAt: new Date(now - 28 * min).toISOString(),
    },
    {
      participantUid: 'seed-clarissa',
      participantName: 'Clarissa Tanoto',
      school: 'SMAK 1 BPK Penabur',
      bidang: 'Fisika',
      sessionTitle: 'Mekanika Benda Tegar OSN-K',
      scoreEarned: 155,
      correctCount: 8,
      totalCount: 10,
      streakCount: 5,
      source: 'dashboard_quiz',
      createdAt: new Date(now - 45 * min).toISOString(),
    },
    {
      participantUid: 'seed-dimas',
      participantName: 'Dimas Pradipta',
      school: 'SMA Taruna Nusantara',
      bidang: 'Kimia',
      sessionTitle: 'Kesetimbangan Termodinamika',
      scoreEarned: 135,
      correctCount: 7,
      totalCount: 10,
      streakCount: 4,
      source: 'google_forms',
      createdAt: new Date(now - 75 * min).toISOString(),
    },
    {
      participantUid: 'seed-aurel',
      participantName: 'Aurelia Wijaya',
      school: 'SMA Negeri 3 Bandung',
      bidang: 'Biologi',
      sessionTitle: 'Genetika Populasi Hardy-Weinberg',
      scoreEarned: 120,
      correctCount: 7,
      totalCount: 9,
      streakCount: 4,
      source: 'whatsapp_bot',
      createdAt: new Date(now - 105 * min).toISOString(),
    },
    {
      participantUid: 'seed-rakha',
      participantName: 'Rakha Mahendra',
      school: 'SMA Negeri 5 Surabaya',
      bidang: 'Astronomi',
      sessionTitle: 'Mekanika Benda Langit & Kepler',
      scoreEarned: 95,
      correctCount: 6,
      totalCount: 10,
      streakCount: 3,
      source: 'api_sync',
      createdAt: new Date(now - 140 * min).toISOString(),
    },
  ];
}

export function buildSeedBotMessages(): Omit<BotMessageItem, 'id'>[] {
  const now = Date.now();
  const min = 60 * 1000;
  return [
    {
      participantUid: 'grup-osn',
      sender: 'bot',
      phoneNumber: '+62811-2026-0000',
      bidang: 'Matematika',
      commandType: 'jadwal',
      messageText:
        '[Broadcast Resmi Bot WA OSN]\nPengingat: Simulasi Akbar OSN Informatika dimulai 19 Nov 2026 pukul 19:30 WIB.\nKirim soal latihan apa saja ke bot ini untuk pembahasan langkah demi langkah, atau ketik /jadwal dan /peringkat.',
      thinkingSummary: 'Broadcast otomatis terjadwal ke 42 peserta terdaftar.',
      createdAt: new Date(now - 42 * min).toISOString(),
    },
    {
      participantUid: 'seed-farhan',
      sender: 'user',
      phoneNumber: '+62857-1904-2211',
      bidang: 'Informatika',
      commandType: 'jadwal',
      messageText: '/jadwal',
      thinkingSummary: null,
      createdAt: new Date(now - 31 * min).toISOString(),
    },
    {
      participantUid: 'seed-farhan',
      sender: 'bot',
      phoneNumber: '+62857-1904-2211',
      bidang: 'Informatika',
      commandType: 'jadwal',
      messageText:
        '[Jadwal Kompetisi OSN Terkini]\n• OSN Tingkat Kabupaten/Kota (OSN-K) 2026 — 2026-11-24 08:00 WIB (Pendaftaran)\n• Simulasi Akbar & Pembahasan OSN Informatika — 2026-11-19 19:30 WIB (Berlangsung)\n• OSN Tingkat Provinsi (OSN-P) 2026 — 2026-12-10 08:00 WIB (Terjadwal)\n\nNotifikasi pengingat otomatis via WA & Dashboard OSN aktif.',
      thinkingSummary: 'Jadwal tersinkronisasi dari Dashboard OSN.',
      createdAt: new Date(now - 30 * min).toISOString(),
    },
    {
      participantUid: 'seed-raka',
      sender: 'user',
      phoneNumber: '+62812-3456-7890',
      bidang: 'Matematika',
      commandType: 'materi',
      messageText: '/materi Matematika',
      thinkingSummary: null,
      createdAt: new Date(now - 22 * min).toISOString(),
    },
    {
      participantUid: 'seed-raka',
      sender: 'bot',
      phoneNumber: '+62812-3456-7890',
      bidang: 'Matematika',
      commandType: 'materi',
      messageText:
        '[Materi Persiapan Matematika · OSN-P]\nTeori Bilangan: Kongruensi Modulo & Teorema Euler\n\n1. Definisi Kongruensi: a ≡ b (mod m) jika m membagi (a - b).\n2. Teorema Euler: jika gcd(a, n) = 1, maka a^φ(n) ≡ 1 (mod n).\n3. Chinese Remainder Theorem untuk sistem kongruensi koprima.',
      thinkingSummary: 'Materi persiapan diambil dari pustaka resmi OSN.',
      createdAt: new Date(now - 21 * min).toISOString(),
    },
    {
      participantUid: 'seed-nadia',
      sender: 'user',
      phoneNumber: '+62812-8891-4402',
      bidang: 'Matematika',
      commandType: 'ai_query',
      messageText:
        'Bot, tolong bantu jawab dan jelaskan soal latihan OSN-K ini: Tentukan sisa pembagian bilangan 3^2026 oleh 7.',
      thinkingSummary: null,
      createdAt: new Date(now - 14 * min).toISOString(),
    },
    {
      participantUid: 'seed-nadia',
      sender: 'bot',
      phoneNumber: '+62812-8891-4402',
      bidang: 'Matematika',
      commandType: 'ai_query',
      messageText:
        '[Pembahasan Soal Latihan OSN-K · Matematika]\nUntuk menentukan sisa pembagian 3^2026 oleh 7:\n1. Karena gcd(3, 7) = 1 dan 7 bilangan prima, menurut Teorema Fermat Kecil berlaku 3^6 ≡ 1 (mod 7).\n2. Bagi pangkat 2026 dengan 6: 2026 = 6 × 337 + 4.\n3. Maka 3^2026 = (3^6)^337 × 3^4 ≡ 1^337 × 81 ≡ 4 (mod 7).\n\nJadi, sisa pembagiannya adalah 4.',
      thinkingSummary: 'Penalaran Mendalam · OSN Matematika',
      createdAt: new Date(now - 13 * min).toISOString(),
    },
  ];
}

export function buildSeedNotifications(): Omit<NotificationLogItem, 'id'>[] {
  const now = Date.now();
  const min = 60 * 1000;
  return [
    {
      recipientName: 'Nadia Kusuma (+62812-8891-4402)',
      recipientChannel: 'whatsapp',
      recipientTarget: '+6281288914402',
      title: 'Rekor Baru Leaderboard Harian OSN',
      body: 'Selamat Nadia! Anda naik ke Peringkat #1 Harian (185 poin) pada bidang Matematika.',
      status: 'terkirim',
      triggeredBy: 'leaderboard_engine',
      createdAt: new Date(now - 12 * min).toISOString(),
    },
    {
      recipientName: 'Kontingen OSN-K 2026',
      recipientChannel: 'whatsapp',
      recipientTarget: 'Broadcast 42 Peserta',
      title: 'Pengingat Jadwal: Simulasi Akbar OSN Informatika',
      body: 'Simulasi Akbar OSN-K Informatika dimulai 19 Nov 2026 pukul 19:30 WIB. Ketik /soal Informatika untuk pemanasan.',
      status: 'terkirim',
      triggeredBy: 'schedule_sync',
      createdAt: new Date(now - 35 * min).toISOString(),
    },
    {
      recipientName: 'Pembina OSN Nasional',
      recipientChannel: 'gmail',
      recipientTarget: 'olimpiadesiswanasionalofficial@gmail.com',
      title: 'Laporan Sinkronisasi API Skor Harian',
      body: '6 laporan skor peserta baru telah tersinkronisasi melalui Webhook Dashboard OSN.',
      status: 'terkirim',
      triggeredBy: 'api_sync',
      createdAt: new Date(now - 60 * min).toISOString(),
    },
  ];
}
