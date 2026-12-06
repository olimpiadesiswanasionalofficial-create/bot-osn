import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOsnMenuAutomationRules,
  OSN_AUTOMATION_MENU_RULES_SEED,
  selectRelevantFaqContext,
} from './osn-knowledge';
import {
  applyWhatsAppFormatting,
  buildExcelTemplateCsv,
  buildLupaIdSyncedReply,
  buildRankedLeaderboard,
  calculatePracticeScore,
  canPinItem,
  computeAutoLabelsForContact,
  computeNextScheduleExecution,
  detectFrustrationOrFailure,
  evaluateSopSpecialTransition,
  extractParticipantVariables,
  findSyncedParticipant,
  formatSyncedDatabaseContextForAi,
  groupBotConversations,
  inferNextFunnelPhase,
  matchAutomationAutoReply,
  matchWorkflowRule,
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
  needsLiveCbtCrossCheck,
  normalizeWaPhoneDigits,
  parseBroadcastPhoneListCsv,
  parseExternalSyncPayload,
  parseWhatsAppCommand,
  renderPersonalizationTemplate,
  renderWorkflowVariables,
  rewriteBroadcastMessageFallback,
  sanitizeExamDurationFromReply,
  sanitizeExamDurationText,
  sortChatsPinnedFirst,
  validateBroadcastPayload,
  validateCompetitionInput,
  validateScoreReportInput,
} from './osn-logic';
import { WhatsAppReplyQueue } from './wa-reply-queue';
import type {
  BotAiWorkflowConfig,
  BotMessageItem,
  ParticipantConversationState,
  ScoreReportItem,
} from './osn-models';

test('calculatePracticeScore rewards stage difficulty, streak, and speed', () => {
  const fastCorrect = calculatePracticeScore({
    stage: 'OSN-P',
    isCorrect: true,
    currentStreak: 2,
    responseTimeSec: 18,
  });
  assert.equal(fastCorrect.newStreak, 3);
  assert.equal(fastCorrect.bonusMultiplier, 1.2);
  // 35 * 1.2 = 42 + streakBonus(10) + speedBonus(10) = 62
  assert.equal(fastCorrect.pointsEarned, 62);

  const wrong = calculatePracticeScore({
    stage: 'OSN-N',
    isCorrect: false,
    currentStreak: 5,
    responseTimeSec: 12,
  });
  assert.equal(wrong.pointsEarned, 0);
  assert.equal(wrong.newStreak, 0);
});

test('parseWhatsAppCommand parses slash commands and detects OSN bidang', () => {
  const soalCmd = parseWhatsAppCommand('/soal Informatika');
  assert.equal(soalCmd.commandType, 'soal');
  assert.equal(soalCmd.detectedBidang, 'Informatika');

  const tanyaCmd = parseWhatsAppCommand('/tanya Tentukan sisa pembagian 3^2026 oleh 7 Matematika');
  assert.equal(tanyaCmd.commandType, 'ai_query');
  assert.equal(tanyaCmd.detectedBidang, 'Matematika');

  const freeQuery = parseWhatsAppCommand('Jelaskan solusi DP knapsack untuk OSN komputer');
  assert.equal(freeQuery.commandType, 'ai_query');
  assert.equal(freeQuery.detectedBidang, 'Informatika');
});

test('buildRankedLeaderboard aggregates daily points, accuracy, and assigns medal tiers', () => {
  const todayIso = new Date().toISOString();
  const scores: ScoreReportItem[] = [
    {
      id: 1,
      participantUid: 'u-andi',
      participantName: 'Andi Pratama',
      school: 'SMA N 8 Jakarta',
      bidang: 'Matematika',
      sessionTitle: 'Tryout 1',
      scoreEarned: 160,
      correctCount: 9,
      totalCount: 10,
      streakCount: 4,
      source: 'whatsapp_bot',
      createdAt: todayIso,
    },
    {
      id: 2,
      participantUid: 'u-budi',
      participantName: 'Budi Santoso',
      school: 'MAN Insan Cendekia',
      bidang: 'Informatika',
      sessionTitle: 'Tryout 2',
      scoreEarned: 95,
      correctCount: 8,
      totalCount: 10,
      streakCount: 2,
      source: 'dashboard_quiz',
      createdAt: todayIso,
    },
  ];

  const ranked = buildRankedLeaderboard(scores, 'Semua');
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].participantName, 'Andi Pratama');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].accuracyPct, 90);
  assert.equal(ranked[0].tierLabel, 'Medali Emas');
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[1].tierLabel, 'Medali Perak');

  const mathOnly = buildRankedLeaderboard(scores, 'Matematika');
  assert.equal(mathOnly.length, 1);
});

test('validation helpers reject empty or out-of-range inputs', () => {
  assert.equal(
    validateScoreReportInput({
      participantName: 'A',
      bidang: 'Matematika',
      sessionTitle: 'Latihan',
      correctCount: 5,
      totalCount: 10,
    }).valid,
    false,
  );
  assert.equal(
    validateScoreReportInput({
      participantName: 'Rina Wijaya',
      bidang: 'Fisika',
      sessionTitle: 'Mekanika Lanjut',
      correctCount: 12,
      totalCount: 10,
    }).valid,
    false,
  );
  assert.equal(
    validateScoreReportInput({
      participantName: 'Rina Wijaya',
      bidang: 'Fisika',
      sessionTitle: 'Mekanika Lanjut',
      correctCount: 8,
      totalCount: 10,
    }).valid,
    true,
  );
  assert.equal(
    validateCompetitionInput({
      title: 'OSN-P Fisika',
      eventDate: '2026-12-01 08:00',
      location: 'Daring Nasional',
    }).valid,
    true,
  );
});

test('groupBotConversations groups messages by phoneNumber and sorts newest first', () => {
  const messages: BotMessageItem[] = [
    {
      id: 1,
      participantUid: 'seed-raka',
      sender: 'user',
      phoneNumber: '+62812-3456-7890',
      bidang: 'Matematika',
      commandType: 'soal',
      messageText: '/soal Matematika',
      createdAt: '2026-11-16T03:00:00.000Z',
    },
    {
      id: 2,
      participantUid: 'seed-nadia',
      sender: 'user',
      phoneNumber: '+62813-8821-4402',
      bidang: 'Matematika',
      commandType: 'peringkat',
      messageText: '/peringkat',
      createdAt: '2026-11-16T04:00:00.000Z',
    },
  ];
  const convs = groupBotConversations(messages, []);
  assert.equal(convs.length, 2);
  assert.equal(convs[0].participantName, 'Nadia Kusuma');
  assert.equal(convs[1].participantName, 'Raka Pratama');
});

test('matchWorkflowRule matches keywords, enforces group prefix, handoff, working hours & blacklist rules', () => {
  const baseConfig: BotAiWorkflowConfig = {
    sopVersion: 'lkp-prestasi-v1',
    botPersonaName: 'Asisten AI OSN',
    botRoleTitle: 'Customer Service, Pemandu Pendaftaran & Sales OSN',
    organizationName: 'LKP PRESTASI NUSANTARA',
    targetAudience: 'Orang tua/wali murid (Mayoritas awam teknologi)',
    personaTone: 'ramah_edukatif',
    primaryLanguage: 'id',
    emojiUsage: 'seimbang',
    systemInstruction: 'Bantu orang tua/wali murid.',
    knowledgeBaseContext: '',
    forbiddenTopics: '',
    fallbackReplyText: 'Mohon maaf, silakan hubungi admin.',
    registrationPortalUrl: 'https://ujiancbt.ai.studio/',
    finalRegistrationUrl: 'https://ujiancbt.ai.studio/final',
    oneStepAtATime: true,
    visualAssistanceEnabled: true,
    nonHallucinationGuard: true,
    frustrationDetectionEnabled: true,
    frustrationThreshold: 2,
    enableStateTracking: true,
    autoFollowupScheduleEnabled: false,
    followupH2Template: 'Halo Ayah/Bunda, 2 hari lagi Babak Penyisihan OSN!',
    followupDayHTemplate: 'PANGGILAN TERAKHIR! Hari H Penyisihan OSN!',
    closingFinalTemplate: 'SELAMAT Ayah/Bunda! Ananda [Variabel_Siswa] LULUS ke Final [Link Final]',
    thinkingLevel: 'HIGH',
    responseStyle: 'terstruktur',
    maxContextMessages: 6,
    maxReplyChars: 1500,
    cooldownSecondsPerUser: 0,
    humanHandoffKeywords: 'hubungi admin, cs manusia',
    sendTypingPresence: true,
    markMessagesAsRead: true,
    workingHoursEnabled: false,
    workingHoursStart: '07:00',
    workingHoursEnd: '21:00',
    outsideHoursMode: 'kirim_pesan_tutup',
    outsideHoursMessage: 'Saat ini di luar jam operasional.',
    replyInPrivate: true,
    replyInGroups: true,
    groupTriggerPrefixOnly: true,
    groupPrefix: '!osn',
    analyzeIncomingImages: true,
    autoDownloadMediaPreviews: true,
    welcomeMessageEnabled: true,
    welcomeMessageText: 'Halo {{nama}}!',
    replyDelayMs: 600,
    contactFilterMode: 'blacklist',
    contactFilterList: ['6289900011122'],
    rules: [
      {
        id: 'r-img',
        name: 'Vision Soal',
        enabled: true,
        triggerType: 'media_image',
        triggerPattern: '',
        scope: 'private_only',
        actionType: 'ai_reply',
        actionPayload: 'Analisis foto soal',
        delaySeconds: 0,
        hitCount: 0,
      },
      {
        id: 'r-greet',
        name: 'Sambutan',
        enabled: true,
        triggerType: 'keyword',
        triggerPattern: 'halo, assalamualaikum, selamat pagi',
        scope: 'all',
        actionType: 'fixed_template',
        actionPayload: 'Halo {{nama}}, kirim soal atau ketik /bantuan!',
        delaySeconds: 0,
        hitCount: 0,
      },
      {
        id: 'r-any',
        name: 'AI Umum',
        enabled: true,
        triggerType: 'any_text',
        triggerPattern: '',
        scope: 'all',
        actionType: 'ai_reply',
        actionPayload: '',
        delaySeconds: 0,
        hitCount: 0,
      },
    ],
    updatedAt: '2026-11-17T00:00:00.000Z',
  };

  // Blacklisted contact is blocked
  const blocked = matchWorkflowRule({
    text: 'halo bot',
    isGroup: false,
    hasImage: false,
    jidOrPhone: '6289900011122@s.whatsapp.net',
    config: baseConfig,
  });
  assert.equal(blocked.allowed, false);

  // Private image triggers Vision rule
  const imgMatch = matchWorkflowRule({
    text: 'tolong bahas ini',
    isGroup: false,
    hasImage: true,
    jidOrPhone: '6281234567890@s.whatsapp.net',
    config: baseConfig,
  });
  assert.equal(imgMatch.allowed, true);
  assert.equal(imgMatch.matchedRule?.id, 'r-img');
  assert.equal(imgMatch.shouldTriggerAi, true);

  // Keyword rule triggers fixed template
  const greetMatch = matchWorkflowRule({
    text: 'Halo kak',
    isGroup: false,
    hasImage: false,
    jidOrPhone: '6281234567890@s.whatsapp.net',
    config: baseConfig,
  });
  assert.equal(greetMatch.matchedRule?.id, 'r-greet');
  assert.equal(greetMatch.shouldTriggerAi, false);

  // Group chatter without prefix is ignored for any_text rule
  const groupIgnored = matchWorkflowRule({
    text: 'besok jam berapa berangkat?',
    isGroup: true,
    hasImage: false,
    jidOrPhone: '1203630001@g.us',
    config: baseConfig,
  });
  assert.equal(groupIgnored.allowed, false);

  // Group message with prefix triggers AI rule
  const groupPrefixOk = matchWorkflowRule({
    text: '!osn hitung limit sin(x)/x',
    isGroup: true,
    hasImage: false,
    jidOrPhone: '1203630001@g.us',
    config: baseConfig,
  });
  assert.equal(groupPrefixOk.allowed, true);
  assert.equal(groupPrefixOk.matchedRule?.id, 'r-any');

  // Human handoff escalation keyword triggers handoff
  const handoff = matchWorkflowRule({
    text: 'Saya mau hubungi admin langsung',
    isGroup: false,
    hasImage: false,
    jidOrPhone: '6281234567890@s.whatsapp.net',
    config: baseConfig,
  });
  assert.equal(handoff.allowed, true);
  assert.equal(handoff.handoffTriggered, true);
  assert.equal(handoff.shouldTriggerAi, false);

  // Working hours outside-hours behavior
  const outsideCfg: BotAiWorkflowConfig = {
    ...baseConfig,
    workingHoursEnabled: true,
    workingHoursStart: '08:00',
    workingHoursEnd: '17:00',
    outsideHoursMode: 'kirim_pesan_tutup',
  };
  const outRes = matchWorkflowRule({
    text: 'Halo kak',
    isGroup: false,
    hasImage: false,
    jidOrPhone: '6281234567890@s.whatsapp.net',
    config: outsideCfg,
    currentMinutesOfDay: 22 * 60, // 22:00
  });
  assert.equal(outRes.allowed, true);
  assert.equal(outRes.outsideHoursTriggered, true);
});

test('SOP state tracking extracts variables, detects 2x frustration, and interpolates templates', () => {
  const extracted = extractParticipantVariables(
    'Nama saya Ibu Sari, nama ananda Ahmad Fauzi kelas 5 SD, ini ID Peserta OSN-2026-441',
  );
  assert.equal(extracted.namaWali, 'Ibu Sari');
  assert.equal(extracted.namaSiswa, 'Ahmad Fauzi');
  assert.equal(extracted.jenjangKelas, 'kelas 5 SD');
  assert.equal(extracted.idPeserta, 'OSN-2026-441');
  assert.equal(extracted.newlyDetectedId, true);

  const forgotId = extractParticipantVariables('Saya lupa id peserta anak saya');
  assert.equal(forgotId.idPeserta, '');
  assert.equal(forgotId.newlyDetectedId, false);

  assert.equal(detectFrustrationOrFailure('Bunda bingung masih gagal buka tombolnya'), true);
  assert.equal(inferNextFunnelPhase('MAU', 'prospek_iklan', false), 'panduan_langkah_1');
  assert.equal(inferNextFunnelPhase('SUDAH', 'panduan_langkah_1', false), 'panduan_langkah_2');
  assert.equal(inferNextFunnelPhase('OSN-9988', 'panduan_langkah_2', true), 'konfirmasi_id_simulasi');
  assert.equal(inferNextFunnelPhase('GAS', 'konfirmasi_id_simulasi', false), 'siap_simulasi');

  const config: BotAiWorkflowConfig = {
    sopVersion: 'lkp-prestasi-v1',
    botPersonaName: 'Asisten AI OSN',
    botRoleTitle: 'CS & Pemandu Pendaftaran',
    organizationName: 'LKP PRESTASI NUSANTARA',
    targetAudience: 'Orang tua/wali murid',
    personaTone: 'ramah_edukatif',
    primaryLanguage: 'id',
    emojiUsage: 'seimbang',
    systemInstruction: 'SOP',
    knowledgeBaseContext: '',
    forbiddenTopics: '',
    fallbackReplyText: 'Maaf',
    registrationPortalUrl: 'https://ujiancbt.ai.studio/',
    finalRegistrationUrl: 'https://ujiancbt.ai.studio/final',
    oneStepAtATime: true,
    visualAssistanceEnabled: true,
    nonHallucinationGuard: true,
    frustrationDetectionEnabled: true,
    frustrationThreshold: 2,
    enableStateTracking: true,
    autoFollowupScheduleEnabled: false,
    followupH2Template: '',
    followupDayHTemplate: '',
    closingFinalTemplate: '',
    thinkingLevel: 'HIGH',
    responseStyle: 'ringkas',
    maxContextMessages: 6,
    maxReplyChars: 1200,
    cooldownSecondsPerUser: 0,
    humanHandoffKeywords: 'hubungi admin',
    sendTypingPresence: true,
    markMessagesAsRead: true,
    workingHoursEnabled: false,
    workingHoursStart: '07:00',
    workingHoursEnd: '21:00',
    outsideHoursMode: 'tetap_balas_ai',
    outsideHoursMessage: '',
    replyInPrivate: true,
    replyInGroups: false,
    groupTriggerPrefixOnly: true,
    groupPrefix: '!osn',
    analyzeIncomingImages: true,
    autoDownloadMediaPreviews: true,
    welcomeMessageEnabled: true,
    welcomeMessageText: '',
    replyDelayMs: 500,
    contactFilterMode: 'all',
    contactFilterList: [],
    rules: [],
    updatedAt: '2026-11-17T00:00:00.000Z',
  };

  const state: ParticipantConversationState = {
    jidOrPhone: '62812345@s.whatsapp.net',
    senderName: 'Ibu Sari',
    namaWali: 'Ibu Sari',
    namaSiswa: 'Ahmad Fauzi',
    jenjangKelas: 'kelas 5 SD',
    idPeserta: 'OSN-2026-441',
    phase: 'konfirmasi_id_simulasi',
    failedAttempts: 2,
    updatedAt: '2026-11-17T00:00:00.000Z',
  };

  const idConfirm = evaluateSopSpecialTransition({
    text: 'OSN-2026-441',
    config,
    state,
    newlyDetectedId: true,
    isFailureMessage: false,
  });
  assert.equal(idConfirm?.isIdConfirmation, true);
  const rendered = renderWorkflowVariables(idConfirm?.replyTemplate || '', {
    senderName: 'Ibu Sari',
    config,
    state,
  });
  assert.equal(rendered.includes('Ahmad Fauzi'), true);
  assert.equal(rendered.includes('OSN-2026-441'), true);

  const frustration = evaluateSopSpecialTransition({
    text: 'Masih gagal terus pak',
    config,
    state,
    newlyDetectedId: false,
    isFailureMessage: true,
  });
  assert.equal(frustration?.isFrustrationFallback, true);
});

test('external app bridge helpers parse payloads, normalize WA phones, lookup participants, and ground AI replies', () => {
  assert.equal(normalizeWaPhoneDigits('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWaPhoneDigits('6281234567890@s.whatsapp.net'), '6281234567890');

  const parsed = parseExternalSyncPayload({
    peserta: [
      {
        idPeserta: 'OSN-2026-881',
        nama: 'Kirana Putri',
        wali: 'Ibu Dewi',
        wa: '0812-9988-7766',
        sekolah: 'SMPN 2 Bandung',
        jenjang: 'Kelas 8 SMP',
        bidang: 'Matematika',
        statusPendaftaran: 'Terverifikasi',
        sudahSimulasi: true,
        jadwalUjian: 'Sabtu, 08:00 WIB',
        ruangUjian: 'Ruang CBT-3',
        skorTerakhir: 92,
      },
    ],
    pengumuman: [
      {
        id: 'inf-1',
        kategori: 'jadwal',
        judul: 'Jadwal Penyisihan Gelombang 2',
        konten: 'Dilaksanakan serentak pukul 08:00 WIB via portal CBT.',
      },
    ],
  });

  assert.equal(parsed.participants.length, 1);
  assert.equal(parsed.participants[0].idPeserta, 'OSN-2026-881');
  assert.equal(parsed.participants[0].statusSimulasi, 'Sudah Simulasi');
  assert.equal(parsed.infoItems.length, 1);
  assert.equal(parsed.infoItems[0].kategori, 'jadwal');

  const byPhone = findSyncedParticipant(parsed.participants, {
    jidOrPhone: '6281299887766@s.whatsapp.net',
  });
  assert.equal(byPhone?.namaSiswa, 'Kirana Putri');

  const byTextId = findSyncedParticipant(parsed.participants, {
    text: 'Cek status peserta OSN-2026-881',
  });
  assert.equal(byTextId?.namaWali, 'Ibu Dewi');

  const byTextName = findSyncedParticipant(parsed.participants, {
    text: 'Saya lupa id anak saya Kirana Putri',
  });
  assert.equal(byTextName?.idPeserta, 'OSN-2026-881');

  const ctx = formatSyncedDatabaseContextForAi(byPhone, parsed.infoItems, 1);
  assert.equal(ctx.includes('OSN-2026-881'), true);
  assert.equal(ctx.includes('Ruang CBT-3'), true);
  assert.equal(ctx.includes('Jadwal Penyisihan Gelombang 2'), true);

  const lupaReply = buildLupaIdSyncedReply(byPhone!);
  assert.equal(lupaReply.includes('Kirana Putri'), true);
  assert.equal(lupaReply.includes('OSN-2026-881'), true);
});

test('ATMA Dashboard Login CBT OSN payload parser maps students, results, safe config and never leaks GEMINI_API_KEY', () => {
  const atmaPayload = {
    status: 'success',
    students: [
      {
        idSiswa: 'STU-0005',
        timestampDaftar: '2026-10-20 13:45:00',
        emailWali: 'agus@email.com',
        namaWali: 'AGUS SALIM',
        noWa: '6281234567805',
        namaAnak: 'EKO PRASETYO',
        namaSekolah: 'MTs Negeri 1',
        kota: 'BANDUNG',
        kategoriKelas: 'KATEGORI C (SMP/MTs)',
        pilihanMapel: 'Matematika, Bahasa Inggris',
        tokenAkses: 'OSN-2026E5',
        kuotaTerpakai: 0,
        batasKuota: 2,
        statusTiketFinal: 'TERKUNCI',
      },
      {
        idSiswa: 'STU-0001',
        timestampDaftar: '2026-10-19 09:00:00',
        emailWali: 'budi@email.com',
        namaWali: 'BUDI SANTOSO',
        noWa: '6281234567801',
        namaAnak: 'AHMAD FAUZAN',
        namaSekolah: 'SDN 1 Nusantara',
        kota: 'SURABAYA',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        pilihanMapel: 'Matematika',
        tokenAkses: 'OSN-2026A1',
        kuotaTerpakai: 1,
        batasKuota: 2,
        statusTiketFinal: 'AKTIF_LUNAS',
      },
    ],
    results: [
      {
        idHasil: 'RES-88291024',
        timestamp: '2026-10-21 14:10:00',
        tokenAkses: 'OSN-2026A1',
        namaAnak: 'AHMAD FAUZAN',
        namaSekolah: 'SDN 1 Nusantara',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Matematika',
        nilaiAkhir: 95,
        totalBenar: 19,
        totalSalah: 1,
        namaWali: 'BUDI SANTOSO',
        noWa: '6281234567801',
        statusTiketFinal: 'AKTIF_LUNAS',
      },
    ],
    questions: [
      { idSoal: 'Q1', mataPelajaran: 'Matematika', jenisUjian: 'Babak Penyisihan' },
      { idSoal: 'Q2', mataPelajaran: 'Bahasa Indonesia', jenisUjian: 'Babak Penyisihan' },
    ],
    config: {
      ANTI_CHEAT_ENABLED: 'TRUE',
      JADWAL_PENYISIHAN_MULAI: '2026-01-01T00:00',
      JADWAL_PENYISIHAN_SELESAI: '2027-12-31T23:59',
      JADWAL_FINAL_MULAI: '2026-01-01T00:00',
      JADWAL_FINAL_SELESAI: '2027-12-31T23:59',
      DURASI_UJIAN_MENIT: 20,
      BATAS_KUOTA_UJIAN: 2,
      REKENING_PEMBAYARAN: 'BCA 555-512-4926 A/N ATMA',
      WA_ADMIN_FINAL: '6281234567890',
      GEMINI_API_KEY: 'AIzaSySECRET_DO_NOT_LEAK_KEY',
    },
  };

  const parsed = parseExternalSyncPayload(atmaPayload);
  assert.equal(parsed.participants.length, 2);

  const eko = parsed.participants.find((p) => p.idPeserta === 'OSN-2026E5');
  assert.ok(eko);
  assert.equal(eko.namaSiswa, 'EKO PRASETYO');
  assert.equal(eko.sekolah, 'MTs Negeri 1');
  assert.equal(eko.jenjangKelas, 'KATEGORI C (SMP/MTs)');
  assert.equal(eko.statusPembayaran, 'Terkunci (Penyisihan)');
  assert.equal(eko.catatan?.includes('STU-0005'), true);

  const fauzan = parsed.participants.find((p) => p.idPeserta === 'OSN-2026A1');
  assert.ok(fauzan);
  assert.equal(fauzan.skorTerakhir, 95);
  assert.equal(fauzan.statusPembayaran, 'Aktif Lunas (Tiket Final)');
  assert.equal(fauzan.statusSimulasi.includes('Nilai 95'), true);

  // Lookup by Token, Student ID (STU-0005), phone, and name
  assert.equal(
    findSyncedParticipant(parsed.participants, { text: 'token saya OSN-2026E5' })?.namaSiswa,
    'EKO PRASETYO',
  );
  assert.equal(
    findSyncedParticipant(parsed.participants, { text: 'cek id STU-0005' })?.idPeserta,
    'OSN-2026E5',
  );
  assert.equal(
    findSyncedParticipant(parsed.participants, { jidOrPhone: '081234567805' })?.idPeserta,
    'OSN-2026E5',
  );
  assert.equal(
    findSyncedParticipant(parsed.participants, { text: 'cek nilai eko prasetyo' })?.idPeserta,
    'OSN-2026E5',
  );

  // Verify safe info items and ZERO secret or exam-duration leakage
  const serialized = JSON.stringify(parsed);
  assert.equal(serialized.includes('AIzaSySECRET_DO_NOT_LEAK_KEY'), false);
  assert.equal(serialized.includes('GEMINI_API_KEY'), false);
  assert.equal(serialized.includes('DURASI_UJIAN_MENIT'), false);
  assert.equal(serialized.includes('20 menit'), false);
  assert.equal(parsed.infoItems.some((i) => i.id === 'cbt-jadwal-penyisihan'), true);
  assert.equal(parsed.infoItems.some((i) => i.id === 'cbt-rekening-final'), true);
  assert.equal(parsed.infoItems.some((i) => i.id === 'cbt-bank-soal'), true);
});

test('canPinItem enforces max 5 pinned chats and max 5 pinned messages cleanly', () => {
  assert.equal(MAX_PINNED_CHATS, 5);
  assert.equal(MAX_PINNED_MESSAGES, 5);

  const pinnedFive = ['c1', 'c2', 'c3', 'c4', 'c5'];
  const rejectSixth = canPinItem(pinnedFive, 'c6', true, MAX_PINNED_MESSAGES);
  assert.equal(rejectSixth.allowed, false);
  assert.equal(rejectSixth.count, 5);
  assert.equal(Boolean(rejectSixth.error?.includes('Maksimal 5')), true);

  const alreadyOk = canPinItem(pinnedFive, 'c3', true, MAX_PINNED_MESSAGES);
  assert.equal(alreadyOk.allowed, true);
  assert.equal(alreadyOk.count, 5);

  const unpinOk = canPinItem(pinnedFive, 'c2', false, MAX_PINNED_MESSAGES);
  assert.equal(unpinOk.allowed, true);
  assert.equal(unpinOk.count, 4);

  const pinAfterFree = canPinItem(['c1', 'c3', 'c4', 'c5'], 'c6', true, MAX_PINNED_MESSAGES);
  assert.equal(pinAfterFree.allowed, true);
  assert.equal(pinAfterFree.count, 5);
});

test('groupBotConversations marks archived/pinned chats and sorts pinned first', () => {
  const messages: BotMessageItem[] = [
    {
      id: 1,
      participantUid: 'seed-raka',
      sender: 'user',
      phoneNumber: '+62812-3456-7890',
      bidang: 'Matematika',
      commandType: 'soal',
      messageText: 'Halo',
      createdAt: '2026-11-16T03:00:00.000Z',
    },
    {
      id: 2,
      participantUid: 'seed-nadia',
      sender: 'user',
      phoneNumber: '+62813-8821-4402',
      bidang: 'Matematika',
      commandType: 'peringkat',
      messageText: 'Cek skor',
      createdAt: '2026-11-16T05:00:00.000Z',
    },
  ];
  const convs = groupBotConversations(messages, [], {
    archivedPhones: ['+62813-8821-4402'],
    pinnedPhones: { '+62812-3456-7890': 1700000100000 },
    pinnedMessageIdsByPhone: { '+62812-3456-7890': { '1': 1700000200000 } },
  });

  assert.equal(convs.length, 2);
  assert.equal(convs[0].phoneNumber, '+62812-3456-7890');
  assert.equal(convs[0].isPinned, true);
  assert.equal(convs[0].pinnedMessagesCount, 1);
  assert.equal(convs[1].phoneNumber, '+62813-8821-4402');
  assert.equal(convs[1].isArchived, true);

  const sortedCustom = sortChatsPinnedFirst(
    [
      { id: 'a', isPinned: false, pinnedAt: null, ts: 500 },
      { id: 'b', isPinned: true, pinnedAt: 100, ts: 100 },
      { id: 'c', isPinned: true, pinnedAt: 200, ts: 50 },
    ],
    (x) => x.ts,
  );
  assert.deepEqual(
    sortedCustom.map((x) => x.id),
    ['c', 'b', 'a'],
  );
});

test('needsLiveCbtCrossCheck and formatSyncedDatabaseContextForAi enforce live cross-check and anti-fabrication', () => {
  assert.equal(needsLiveCbtCrossCheck('cek status pendaftaran anak saya', true), true);
  assert.equal(needsLiveCbtCrossCheck('halo apa kabar', false), true);
  assert.equal(needsLiveCbtCrossCheck('/soal Matematika', true), false);

  const unmatchedCtx = formatSyncedDatabaseContextForAi(null, [], 15, {
    crossCheckedLive: true,
    sourceUrl: 'https://ujiancbt.ai.studio/',
    checkedAt: '2026-12-02T07:00:00.000Z',
  });
  assert.equal(unmatchedCtx.includes('CROSS-CHECK LIVE BERHASIL'), true);
  assert.equal(unmatchedCtx.includes('https://ujiancbt.ai.studio/'), true);
  assert.equal(unmatchedCtx.includes('DILARANG KERAS mengarang'), true);
  assert.equal(unmatchedCtx.includes('DATA PESERTA BELUM DITEMUKAN'), true);
});

test('WhatsAppReplyQueue runs fast concurrent processing with low latency', async () => {
  const queue = new WhatsAppReplyQueue();
  const dispatched: string[] = [];
  const start = Date.now();
  const results = await Promise.all([
    queue.enqueue({
      jid: '628111@s.whatsapp.net',
      process: async () => 'reply-1',
      dispatch: async (val) => {
        dispatched.push(val);
      },
    }),
    queue.enqueue({
      jid: '628222@s.whatsapp.net',
      process: async () => 'reply-2',
      dispatch: async (val) => {
        dispatched.push(val);
      },
    }),
  ]);
  const elapsed = Date.now() - start;
  assert.equal(results.every((r) => r.ok), true);
  assert.equal(dispatched.length, 2);
  assert.equal(elapsed < 1200, true);
});

test('sanitizeExamDurationText removes exam duration details while keeping safe info intact', () => {
  const dirty = 'Jadwal Sabtu 08:00 WIB · Durasi ujian: 90 menit · Ruang CBT-1';
  const cleaned = sanitizeExamDurationText(dirty);
  assert.equal(cleaned.includes('90 menit'), false);
  assert.equal(cleaned.toLowerCase().includes('durasi'), false);
  assert.equal(cleaned.includes('Jadwal Sabtu 08:00 WIB'), true);
  assert.equal(cleaned.includes('Ruang CBT-1'), true);
});

test('renderWorkflowVariables always greets Bunda/Ayah instead of WhatsApp contact name', () => {
  const rendered = renderWorkflowVariables('Halo {{nama}}, Ananda [Variabel_Siswa] siap!', {
    senderName: 'Bapak Budi Santoso WA',
    state: {
      jidOrPhone: '62812@s.whatsapp.net',
      senderName: 'Bapak Budi Santoso WA',
      namaWali: 'Bapak Budi',
      namaSiswa: 'Rania',
      jenjangKelas: '5 SD',
      idPeserta: 'OSN-2026-101',
      phase: 'prospek_iklan',
      failedAttempts: 0,
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  });
  assert.equal(rendered.includes('Bunda/Ayah'), true);
  assert.equal(rendered.includes('Bapak Budi'), false);
  assert.equal(rendered.includes('Rania'), true);
});

test('computeAutoLabelsForContact accurately classifies all 12 OSN stages and merges manual labels', () => {
  const leadOnly = computeAutoLabelsForContact({
    participant: null,
    hasInboundChat: true,
    manualLabels: ['VIP'],
  });
  assert.deepEqual(leadOnly.autoLabels, ['Lead Baru Masuk']);
  assert.equal(leadOnly.mergedLabels.includes('VIP'), true);

  const belumSimulasi = computeAutoLabelsForContact({
    participant: {
      idPeserta: 'OSN-2026-10',
      namaSiswa: 'Andi',
      namaWali: 'Wali Andi',
      nomorWa: '628111111111',
      sekolah: 'SDN 1',
      jenjangKelas: '5 SD',
      bidang: 'Matematika',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Belum Simulasi',
      statusPembayaran: 'Terkunci (Penyisihan)',
      sourceAppId: 'test',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  });
  assert.equal(belumSimulasi.autoLabels.includes('Sudah Daftar'), true);
  assert.equal(belumSimulasi.autoLabels.includes('Belum Mengerjakan Babak Simulasi'), true);
  assert.equal(belumSimulasi.autoLabels.includes('Belum Mengerjakan Babak Penyisihan'), true);
  assert.equal(belumSimulasi.autoLabels.includes('Belum Closing Final'), true);
  assert.equal(belumSimulasi.autoLabels.includes('Belum Mengerjakan Babak Final'), true);

  const juaraFinal = computeAutoLabelsForContact({
    participant: {
      idPeserta: 'OSN-2026-11',
      namaSiswa: 'Sinta',
      namaWali: 'Wali Sinta',
      nomorWa: '628222222222',
      sekolah: 'SMPN 1',
      jenjangKelas: '8 SMP',
      bidang: 'IPA',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Sudah Simulasi · Babak Penyisihan Selesai · Babak Final Nilai 98',
      statusPembayaran: 'Aktif Lunas (Tiket Final)',
      skorTerakhir: 98,
      peringkat: 1,
      sourceAppId: 'test',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  });
  assert.equal(juaraFinal.autoLabels.includes('Sudah Daftar'), true);
  assert.equal(juaraFinal.autoLabels.includes('Sudah Mengerjakan Babak Simulasi'), true);
  assert.equal(juaraFinal.autoLabels.includes('Sudah Mengerjakan Babak Penyisihan'), true);
  assert.equal(juaraFinal.autoLabels.includes('Sudah Closing Final'), true);
  assert.equal(juaraFinal.autoLabels.includes('Sudah Mengerjakan Babak Final'), true);
  assert.equal(juaraFinal.autoLabels.includes('Pemenang Juara'), true);

  const nonWinnerFinal = computeAutoLabelsForContact({
    participant: {
      idPeserta: 'OSN-2026-12',
      namaSiswa: 'Dimas',
      namaWali: 'Wali Dimas',
      nomorWa: '628333333333',
      sekolah: 'SMAN 1',
      jenjangKelas: '10 SMA',
      bidang: 'Fisika',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Babak Final Nilai 65',
      statusPembayaran: 'Aktif Lunas',
      skorTerakhir: 65,
      peringkat: 25,
      sourceAppId: 'test',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  });
  assert.equal(nonWinnerFinal.autoLabels.includes('Sudah Mengerjakan Babak Final'), true);
  assert.equal(nonWinnerFinal.autoLabels.includes('Belum Juara'), true);
});

test('matchAutomationAutoReply & broadcast helpers handle keywords, CSV parsing, and WA formatting', () => {
  const rules = [
    {
      id: 'ar-1',
      keywords: 'daftar, info',
      matchMode: 'contains' as const,
      messageType: 'Text' as const,
      replyTemplate: 'Halo Bunda/Ayah!',
      status: true,
      hitCount: 0,
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ];
  const hit = matchAutomationAutoReply({
    text: 'Saya mau minta info lomba',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(hit.matched, true);
  assert.equal(hit.replyText, 'Halo Bunda/Ayah!');

  const replyAll = matchAutomationAutoReply({
    text: 'pertanyaan acak',
    enabled: true,
    mode: 'reply_all',
    autoReplyAllTemplate: 'Pesan semua Bunda/Ayah',
    rules,
  });
  assert.equal(replyAll.matched, true);
  assert.equal(replyAll.replyText, 'Pesan semua Bunda/Ayah');

  const phones = parseBroadcastPhoneListCsv('Nomor\n+62856-0774-6508, 085720881111\n6285607746508');
  assert.deepEqual(phones, ['6285607746508', '6285720881111']);
  assert.equal(buildExcelTemplateCsv().includes('+6281234567890'), true);

  const bolded = applyWhatsAppFormatting('Halo Bunda/Ayah', 5, 15, 'bold');
  assert.equal(bolded.nextText, 'Halo *Bunda/Ayah*');

  const labelScopedRules = [
    {
      id: 'ar-label',
      keywords: 'info',
      matchMode: 'contains' as const,
      messageType: 'Text' as const,
      targetLabel: 'Belum Mengerjakan Babak Simulasi',
      replyTemplate: 'Yuk simulasi dulu Bunda/Ayah!',
      status: true,
      hitCount: 0,
      createdAt: '2026-12-02T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    },
  ];
  const missLabel = matchAutomationAutoReply({
    text: 'info ujian',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules: labelScopedRules,
    contactLabels: ['Sudah Daftar', 'Sudah Mengerjakan Babak Simulasi'],
  });
  assert.equal(missLabel.matched, false);

  const hitLabel = matchAutomationAutoReply({
    text: 'info ujian',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules: labelScopedRules,
    contactLabels: ['Sudah Daftar', 'Belum Mengerjakan Babak Simulasi'],
  });
  assert.equal(hitLabel.matched, true);

  const replyWithLeak =
    'Halo Bunda/Ayah 🙏😊\nJadwal ujian tersedia minggu ini, waktu pengerjaan ujian adalah 90 menit dengan tenang.\n\nSemangat Ananda!';
  const scrubbed = sanitizeExamDurationFromReply(replyWithLeak);
  assert.equal(scrubbed.includes('90 menit'), false);
  assert.equal(scrubbed.includes('Halo Bunda/Ayah'), true);
  assert.equal(scrubbed.includes('Semangat Ananda!'), true);
});

test('OSN Menu 0-9 Automation rules preserve PDF priority, plain text, and route out-of-template queries to WA AI', () => {
  const rules = createOsnMenuAutomationRules('2026-12-04T00:00:00.000Z');
  assert.equal(OSN_AUTOMATION_MENU_RULES_SEED.length, 10);
  assert.equal(rules[0].id, 'osn-menu-1');
  assert.equal(rules[8].id, 'osn-menu-9');
  assert.equal(rules[9].id, 'osn-menu-0');
  assert.equal(rules[0].priority! < rules[9].priority!, true);

  for (const r of rules) {
    assert.equal(r.replyTemplate.includes('**'), false, `Rule ${r.id} should not contain markdown **`);
  }

  const menu1Hit = matchAutomationAutoReply({
    text: '1',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(menu1Hit.matched, true);
  assert.equal(menu1Hit.rule?.id, 'osn-menu-1');
  assert.equal(menu1Hit.replyText.includes('BCA 555-512-4926 A/N ATMA'), true);

  const menu0Hit = matchAutomationAutoReply({
    text: '0',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(menu0Hit.matched, true);
  assert.equal(menu0Hit.rule?.id, 'osn-menu-0');

  const leadAdHit = matchAutomationAutoReply({
    text: 'Halo! Bisa minta info lebih lanjut tentang ini?',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(leadAdHit.matched, true);
  assert.equal(leadAdHit.rule?.id, 'osn-menu-0');

  const menu6Hit = matchAutomationAutoReply({
    text: 'bayar final',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(menu6Hit.matched, true);
  assert.equal(menu6Hit.rule?.id, 'osn-menu-6');
  assert.equal(menu6Hit.replyText.includes('https://forms.gle/rtYc4vscQ2vfKfpAA'), true);

  const menu9Hit = matchAutomationAutoReply({
    text: 'hubungi admin',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(menu9Hit.matched, true);
  assert.equal(menu9Hit.rule?.id, 'osn-menu-9');

  // Digit inside ordinary chat / phone numbers must NOT trigger Menu 1-9 or Menu 0
  const class3Bypass = matchAutomationAutoReply({
    text: 'Anak saya kelas 3 SD apakah ikut Kategori B?',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(class3Bypass.matched, false);

  const phoneBypass = matchAutomationAutoReply({
    text: '081234567890',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(phoneBypass.matched, false);

  // Questions outside Automation template MUST bypass so WA AI answers dynamically
  const twoKidsBypass = matchAutomationAutoReply({
    text: 'Apakah dua anak kandung boleh daftar pakai 1 nomor WA?',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(twoKidsBypass.matched, false);

  const blurBypass = matchAutomationAutoReply({
    text: 'Kenapa layar ujian blur saat ada notif WA masuk?',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(blurBypass.matched, false);

  const loginTokenBypass = matchAutomationAutoReply({
    text: 'Apakah login siswa masih perlu kode token acak?',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(loginTokenBypass.matched, false);

  const slashBypass = matchAutomationAutoReply({
    text: '/soal Matematika',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: '',
    rules,
  });
  assert.equal(slashBypass.matched, false);
});

test('selectRelevantFaqContext retrieves authoritative 200 FAQ & User Guide details', () => {
  const loginCtx = selectRelevantFaqContext('Apakah login siswa masih pakai token acak?');
  assert.equal(loginCtx.includes('SUDAH DIHAPUS'), true);
  assert.equal(loginCtx.includes('Nama Lengkap Anak'), true);

  const blurCtx = selectRelevantFaqContext('Kenapa layar ujian blur saat notif WA masuk?');
  assert.equal(blurCtx.includes('Jangan Ganggu'), true);
  assert.equal(blurCtx.includes('10–30 menit'), true);

  const pixelCtx = selectRelevantFaqContext('Bagaimana konfigurasi Meta Pixel Purchase?');
  assert.equal(pixelCtx.includes('1813597179968233'), true);
  assert.equal(pixelCtx.includes('IDR 99.000'), true);
});

test('renderPersonalizationTemplate enforces Bunda/Ayah, fills synced OSN fields, and hides exam duration', () => {
  const rendered = renderPersonalizationTemplate(
    'Halo {{nama}}, nomor {{nomor}}, ID {{id_peserta}} bidang {{bidang}} status {{status}}. Durasi ujian 60 menit.',
    {
      target: '6285607746508',
      matchedParticipant: {
        idPeserta: 'OSN-2026-881',
        namaSiswa: 'Alya Putri',
        namaWali: 'Ibu Siti',
        jenjangKelas: 'SD Kelas 5',
        bidang: 'Matematika',
        nomorWa: '6285607746508',
        sekolah: 'SDN 1 Surabaya',
        statusPendaftaran: 'Terdaftar',
        statusSimulasi: 'Sudah Mengerjakan',
        statusPembayaran: 'Belum Lunas',
        skorTerakhir: 85,
        sourceAppId: 'ujiancbt.ai.studio',
        updatedAt: new Date().toISOString(),
      },
    },
  );
  assert.equal(rendered.includes('Halo Bunda/Ayah'), true);
  assert.equal(rendered.includes('Ibu Siti'), false);
  assert.equal(rendered.includes('OSN-2026-881'), true);
  assert.equal(rendered.includes('Matematika'), true);
  assert.equal(rendered.includes('+6285607746508'), true);
  assert.equal(rendered.includes('60 menit'), false);
});

test('rewriteBroadcastMessageFallback produces distinct non-repeating Bunda/Ayah variations', () => {
  const v0 = rewriteBroadcastMessageFallback({
    baseText: 'Halo Bunda/Ayah, yuk ikut simulasi di https://ujiancbt.ai.studio/.',
    participantInfo: { idPeserta: 'OSN-101', bidang: 'IPA' },
    variationIndex: 0,
  });
  const v1 = rewriteBroadcastMessageFallback({
    baseText: 'Halo Bunda/Ayah, yuk ikut simulasi di https://ujiancbt.ai.studio/.',
    participantInfo: { idPeserta: 'OSN-102', bidang: 'IPS' },
    variationIndex: 1,
  });
  assert.notEqual(v0, v1);
  assert.equal(v0.includes('Bunda/Ayah'), true);
  assert.equal(v1.includes('Bunda/Ayah'), true);
  assert.equal(v0.includes('OSN-101'), true);
  assert.equal(v1.includes('OSN-102'), true);
});

test('computeNextScheduleExecution calculates One-time, Daily, Weekly, and failure outcomes accurately', () => {
  const nowMs = Date.parse('2026-06-01T10:00:00.000Z');

  const onceDone = computeNextScheduleExecution({
    recurrence: 'One-time',
    currentStartTimeIso: '2026-06-01T09:59:00.000Z',
    nowMs,
    sentCount: 3,
    failedCount: 0,
  });
  assert.equal(onceDone.status, 'Completed');
  assert.equal(onceDone.nextStartTime, undefined);

  const dailyNext = computeNextScheduleExecution({
    recurrence: 'Daily',
    currentStartTimeIso: '2026-06-01T10:00:00.000Z',
    nowMs,
    sentCount: 2,
    failedCount: 0,
  });
  assert.equal(dailyNext.status, 'Pending');
  assert.equal(dailyNext.nextStartTime, '2026-06-02T10:00:00.000Z');

  const weeklyFailed = computeNextScheduleExecution({
    recurrence: 'Weekly',
    currentStartTimeIso: '2026-06-01T10:00:00.000Z',
    nowMs,
    sentCount: 0,
    failedCount: 2,
    lastErr: 'WhatsApp belum terhubung QR.',
  });
  assert.equal(weeklyFailed.status, 'Send failed');
  assert.equal(weeklyFailed.nextStartTime, '2026-06-08T10:00:00.000Z');
});

test('validateBroadcastPayload checks message, attachment, contact card, and voice note requirements', () => {
  assert.equal(
    validateBroadcastPayload({
      messageTemplate: '',
      includeAttachment: false,
      includeVoiceNote: false,
    }).valid,
    false,
  );
  assert.equal(
    validateBroadcastPayload({
      messageTemplate: 'Halo Bunda/Ayah',
      includeAttachment: true,
      attachment: { type: 'Gambar' },
    }).valid,
    false,
  );
  assert.equal(
    validateBroadcastPayload({
      messageTemplate: 'Halo Bunda/Ayah',
      includeAttachment: true,
      attachment: { type: 'Kontak', contactName: 'Admin', contactPhone: '12' },
    }).valid,
    false,
  );
  assert.equal(
    validateBroadcastPayload({
      messageTemplate: 'Halo Bunda/Ayah',
      includeVoiceNote: true,
      voiceAudioDataUrl: '',
    }).valid,
    false,
  );
  assert.equal(
    validateBroadcastPayload({
      messageTemplate: 'Halo Bunda/Ayah',
      includeAttachment: true,
      attachment: { type: 'Kontak', contactName: 'Admin OSN', contactPhone: '+6285607746508' },
    }).valid,
    true,
  );
});

test('matchAutomationAutoReply reply_all works even when custom rules list is empty', () => {
  const res = matchAutomationAutoReply({
    text: 'Halo kak mau tanya',
    enabled: true,
    mode: 'reply_all',
    autoReplyAllTemplate: 'Halo Bunda/Ayah, pesan sudah masuk!',
    rules: [],
  });
  assert.equal(res.matched, true);
  assert.equal(res.replyText, 'Halo Bunda/Ayah, pesan sudah masuk!');
  assert.equal(res.rule, null);
});










