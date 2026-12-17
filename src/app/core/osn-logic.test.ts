import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOsnMenuAutomationRules,
  OSN_AUTOMATION_MENU_RULES_SEED,
  selectRelevantFaqContext,
} from './osn-knowledge';
import {
  applyWhatsAppFormatting,
  assessChatAttentionFlag,
  buildCbtMasterHandoverBundle,
  buildChatHistoryLearningSnapshot,
  buildComplaintApologyRestructuringReply,
  buildContactConversationMemoryBlock,
  buildExcelTemplateCsv,
  buildLupaIdSyncedReply,
  buildManualRegistrationsPdfBytes,
  buildManualWaRegistrationConfirmationReply,
  buildOsnContactsVcf,
  buildRankedLeaderboard,
  buildRegistrationConfirmationMessage,
  buildSimulasiFollowUpMessage,
  buildStageReminderMessage,
  buildSyncedScheduleSummary,
  buildUniqueLegacyFollowUpCaption,
  buildUnregisteredLeadFollowUpMessage,
  calculatePracticeScore,
  canPinItem,
  classifyThinkingMode,
  classifyWaDisconnectAction,
  computeAutoLabelsForContact,
  computeHumanReplyDelayMs,
  computeNextScheduleExecution,
  computeTextSimilarity,
  deBotifyWhatsAppReply,
  deduplicateLegacyParticipants,
  detectAngerOrFrustrationSignal,
  detectFrustrationOrFailure,
  detectPreviousSeasonComplaint,
  detectUnintelligibleOrUnclearMessage,
  ensurePersonaFormatting,
  ensureViaPersonaFormatting,
  evaluateAntiBanLegacyFollowUpSlot,
  evaluateFollowUpAntiSpamGuard,
  evaluateOutboundDuplicateGuard,
  evaluateRegisteredSimulasiFollowUp,
  evaluateSopSpecialTransition,
  evaluateUnregisteredLeadFollowUp,
  extractAndStripAiStatusTag,
  extractParticipantVariables,
  filterParticipantsPendingRound,
  findSyncedParticipant,
  formatLegacyFollowUpContactCode,
  formatOsnParticipantContactName,
  formatSyncedDatabaseContextForAi,
  formatWhatsAppParagraphs,
  formatWibLeadContactName,
  getWibDateKey,
  getWibMinutesOfDay,
  groupBotConversations,
  hasLeadOptedOut,
  humanizeAutomationReplyFallback,
  inferNextFunnelPhase,
  injectSyncedScheduleIntoReply,
  isLowSignalAckMessage,
  isScheduleInquiryText,
  isValidRegisteredParticipantForConfirmation,
  matchAutomationAutoReply,
  matchWorkflowRule,
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
  needsLiveCbtCrossCheck,
  normalizeWaPhoneDigits,
  parseBroadcastPhoneListCsv,
  parseExternalSyncPayload,
  parseHhMmToMinutes,
  parseManualWaRegistration,
  parseWhatsAppCommand,
  pickRotatingFollowUpImage,
  renderPersonalizationTemplate,
  renderWorkflowVariables,
  rewriteBroadcastMessageFallback,
  sanitizeExamDurationFromReply,
  sanitizeExamDurationText,
  selectUnansweredChatsToReply,
  sortChatsPinnedFirst,
  validateBroadcastPayload,
  validateCompetitionInput,
  validateScoreReportInput,
} from './osn-logic';
import { WhatsAppReplyQueue } from './wa-reply-queue';
import type {
  BotAiWorkflowConfig,
  BotMessageItem,
  LeadFollowUpRecord,
  LegacyFollowUpConfig,
  LegacyFollowUpContact,
  LegacyFollowUpImageAsset,
  ParticipantConversationState,
  RegisteredParticipantAutomationRecord,
  ScoreReportItem,
  SyncedParticipantRecord,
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

test('formatWhatsAppParagraphs converts markdown bold, separates glued lists, and breaks walls of text', () => {
  const messy =
    'Halo **Bunda/Ayah**! Silakan ikuti langkah berikut ini ya. 1️⃣ Buka https://ujiancbt.ai.studio/ lewat browser HP 2️⃣ Klik tab Daftar Baru dan isi data wali 3️⃣ Pastikan bergabung ke grup WA resmi. Terima kasih banyak atas kerja samanya, semoga Ananda lolos hingga babak final nasional dengan nilai membanggakan serta membawa pulang medali emas untuk sekolah tercinta.';
  const formatted = formatWhatsAppParagraphs(messy);

  assert.equal(formatted.includes('**'), false);
  assert.equal(formatted.includes('*Bunda/Ayah*'), true);
  assert.equal(formatted.includes('https://ujiancbt.ai.studio/'), true);
  assert.equal(formatted.includes('\n1️⃣ '), true);
  assert.equal(formatted.includes('\n2️⃣ '), true);
  assert.equal(formatted.includes('\n3️⃣ '), true);
  assert.equal(formatted.includes('\n\n'), true);
});

test('classifyWaDisconnectAction prevents accidental auto-logout on spurious 401 and keeps credentials intact', () => {
  // Transient 401 glitches while credentials exist must NOT wipe AUTH_DIR
  const spurious401 = classifyWaDisconnectAction({
    statusCode: 401,
    hasSavedCreds: true,
    wasConnected: true,
    isExplicitManualLogout: false,
    consecutive401Count: 0,
    reconnectCount: 0,
    viewerActive: false,
  });
  assert.equal(spurious401.clearCreds, false);
  assert.equal(spurious401.action, 'soft_reconnect');
  assert.equal(spurious401.next401Count, 1);

  const second401 = classifyWaDisconnectAction({
    statusCode: 401,
    hasSavedCreds: true,
    wasConnected: false,
    isExplicitManualLogout: false,
    consecutive401Count: 1,
    reconnectCount: 1,
    viewerActive: false,
  });
  assert.equal(second401.clearCreds, false);
  assert.equal(second401.action, 'soft_reconnect');
  assert.equal(second401.next401Count, 2);

  // Explicit 3rd consecutive 401 revokes session cleanly
  const confirmedRevoked = classifyWaDisconnectAction({
    statusCode: 401,
    hasSavedCreds: true,
    wasConnected: false,
    isExplicitManualLogout: false,
    consecutive401Count: 2,
    reconnectCount: 2,
    viewerActive: true,
  });
  assert.equal(confirmedRevoked.clearCreds, true);
  assert.equal(confirmedRevoked.action, 'wipe_and_qr');

  // 440 stream conflict pauses without wiping credentials
  const conflict440 = classifyWaDisconnectAction({
    statusCode: 440,
    hasSavedCreds: true,
    wasConnected: true,
    isExplicitManualLogout: false,
    consecutive401Count: 0,
    reconnectCount: 0,
    viewerActive: false,
  });
  assert.equal(conflict440.clearCreds, false);
  assert.equal(conflict440.action, 'conflict_pause');
  assert.equal(conflict440.delayMs >= 10_000, true);

  // 515 restart required soft-reconnects rapidly without wiping credentials
  const restart515 = classifyWaDisconnectAction({
    statusCode: 515,
    hasSavedCreds: true,
    wasConnected: false,
    isExplicitManualLogout: false,
    consecutive401Count: 0,
    reconnectCount: 0,
    viewerActive: true,
  });
  assert.equal(restart515.clearCreds, false);
  assert.equal(restart515.action, 'soft_reconnect');
  assert.equal(restart515.delayMs, 800);
});

test('evaluateUnregisteredLeadFollowUp pursues unregistered leads and stops immediately once registered or opted out', () => {
  const baseMs = Date.parse('2026-12-07T01:00:00.000Z');
  const lead: LeadFollowUpRecord = {
    jid: '6281234567890@s.whatsapp.net',
    phoneDigits: '6281234567890',
    displayPhone: '+6281234567890',
    firstInboundAt: new Date(baseMs).toISOString(),
    lastInboundAt: new Date(baseMs).toISOString(),
    lastFollowUpAt: null,
    lastOutboundAt: new Date(baseMs).toISOString(),
    followUpStep: 0,
    nextDueAt: null,
    status: 'active',
    lastQuerySnippet: 'Halo kak cara daftar gimana ya',
    updatedAt: new Date(baseMs).toISOString(),
  };

  // Not yet due at +30 min
  const early = evaluateUnregisteredLeadFollowUp({
    record: lead,
    isRegisteredInCbt: false,
    nowMs: baseMs + 30 * 60_000,
    autoLeadFollowUpEnabled: true,
  });
  assert.equal(early.shouldSendNow, false);
  assert.equal(early.nextStatus, 'active');

  // Due at +95 min
  const due = evaluateUnregisteredLeadFollowUp({
    record: lead,
    isRegisteredInCbt: false,
    nowMs: baseMs + 95 * 60_000,
    autoLeadFollowUpEnabled: true,
  });
  assert.equal(due.shouldSendNow, true);
  assert.equal(due.nextStepToSend, 1);

  // Immediately stops when participant registers in CBT OSN
  const registered = evaluateUnregisteredLeadFollowUp({
    record: lead,
    isRegisteredInCbt: true,
    nowMs: baseMs + 95 * 60_000,
    autoLeadFollowUpEnabled: true,
  });
  assert.equal(registered.shouldSendNow, false);
  assert.equal(registered.nextStatus, 'registered');

  assert.equal(hasLeadOptedOut('Stop jangan kirim pesan lagi ya'), true);
  assert.equal(hasLeadOptedOut('Boleh kak bantu cara daftar'), false);

  const fuMsg = buildUnregisteredLeadFollowUpMessage({
    step: 1,
    portalUrl: 'https://ujiancbt.ai.studio/',
  });
  assert.equal(fuMsg.includes('Bunda/Ayah'), true);
  assert.equal(fuMsg.includes('https://ujiancbt.ai.studio/'), true);
  assert.equal(fuMsg.includes('\n\n'), true);
});

test('DOC-LEARN II knowledge & Menu 0-9 rules include Wajib Grup/Saluran WA, Puspresnas, and Bonus Closing gatekeeping', () => {
  const rules = createOsnMenuAutomationRules();
  const menu1 = rules.find((r) => r.id === 'osn-menu-1');
  const menu4 = rules.find((r) => r.id === 'osn-menu-4');
  const menu5 = rules.find((r) => r.id === 'osn-menu-5');
  assert.equal(Boolean(menu1?.replyTemplate.includes('https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2')), true);
  assert.equal(Boolean(menu1?.replyTemplate.includes('https://whatsapp.com/channel/0029Vb6GtXu5EjxzqMVRtU0m')), true);
  assert.equal(Boolean(menu4?.replyTemplate.includes('Mismatch Helper')), true);
  assert.equal(Boolean(menu5?.replyTemplate.includes('Puspresnas')), true);

  const bonusCtx = selectRelevantFaqContext('Mana link Google Drive bonus closing soal dan materi?');
  assert.equal(bonusCtx.includes('AKTIF_LUNAS'), true);
  assert.equal(bonusCtx.includes('555-512-4926'), true);

  const puspresnasCtx = selectRelevantFaqContext('Bagaimana verifikasi ke puspresnas dan aturan tie-breaker?');
  assert.equal(puspresnasCtx.includes('https://puspresnas-lovat.vercel.app/'), true);
  assert.equal(puspresnasCtx.toLowerCase().includes('waktu pengerjaan'), true);
  assert.equal(puspresnasCtx.includes('waktuDetik'), true);
});

test('formatOsnParticipantContactName and buildOsnContactsVcf enforce exact format NAMA PESERTA - NAMA SEKOLAH - BUNDA "NAMA WALI" - KATEGORI - MAPEL', () => {
  const sample: SyncedParticipantRecord = {
    idPeserta: 'OSN-2026A1',
    namaSiswa: 'Ahmad Fauzan',
    namaWali: 'Siti "Aminah" - Wali',
    nomorWa: '0812-3456-7801',
    sekolah: 'SDN 1 - Nusantara',
    jenjangKelas: 'KATEGORI B (SD/MI)',
    bidang: 'Matematika',
    statusPendaftaran: 'Terdaftar Valid',
    statusSimulasi: 'Belum Simulasi',
    statusPembayaran: 'TERKUNCI',
    updatedAt: '2026-12-08T01:00:00.000Z',
  };

  const formatted = formatOsnParticipantContactName(sample);
  assert.equal(
    formatted,
    'AHMAD FAUZAN - SDN 1 NUSANTARA - BUNDA "SITI AMINAH WALI" - KATEGORI B (SD/MI) - MATEMATIKA',
  );

  const vcf = buildOsnContactsVcf([
    {
      formattedContactName: formatted,
      displayPhone: '+6281234567801',
      phoneDigits: '6281234567801',
      sekolah: sample.sekolah,
      idPeserta: sample.idPeserta,
      kategori: sample.jenjangKelas,
      mapel: sample.bidang,
    },
  ]);
  assert.equal(vcf.includes('BEGIN:VCARD'), true);
  assert.equal(vcf.includes(`FN:${formatted}`), true);
  assert.equal(vcf.includes('waid=6281234567801:+6281234567801'), true);
  assert.equal(vcf.includes('END:VCARD'), true);
});

test('filterParticipantsPendingRound & buildStageReminderMessage filter unregistered or completed participants accurately', () => {
  const participants: SyncedParticipantRecord[] = [
    {
      idPeserta: 'OSN-001',
      namaSiswa: 'Raka Pratama',
      namaWali: 'Ibu Maya',
      nomorWa: '628111111111',
      sekolah: 'SDN 01',
      jenjangKelas: 'KATEGORI B',
      bidang: 'Matematika',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Belum Simulasi',
      statusPembayaran: 'TERKUNCI',
      updatedAt: '2026-12-08T01:00:00.000Z',
    },
    {
      idPeserta: 'OSN-002',
      namaSiswa: 'Nadia Putri',
      namaWali: 'Ibu Rina',
      nomorWa: '628222222222',
      sekolah: 'SMPN 2',
      jenjangKelas: 'KATEGORI C',
      bidang: 'IPA',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Sudah Simulasi · Nilai 85',
      statusPembayaran: 'AKTIF_LUNAS',
      skorTerakhir: 85,
      catatan: 'Sudah mengerjakan babak penyisihan nilai 85, belum final',
      updatedAt: '2026-12-08T01:00:00.000Z',
    },
    {
      idPeserta: 'OSN-003',
      namaSiswa: 'Bima Sakti',
      namaWali: 'Pak Joko',
      nomorWa: '628333333333',
      sekolah: 'SMPN 5',
      jenjangKelas: 'KATEGORI C',
      bidang: 'Bahasa Inggris',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Sudah Simulasi | Babak Penyisihan Selesai | Sudah Mengerjakan Babak Final · Juara 1 Medali Emas',
      statusPembayaran: 'AKTIF_LUNAS',
      skorTerakhir: 98,
      peringkat: 1,
      updatedAt: '2026-12-08T01:00:00.000Z',
    },
    {
      idPeserta: 'LEAD-004',
      namaSiswa: 'Calon Siswa',
      namaWali: 'Ibu Tini',
      nomorWa: '628444444444',
      sekolah: '-',
      jenjangKelas: 'KATEGORI A',
      bidang: 'Matematika',
      statusPendaftaran: 'Belum Daftar',
      statusSimulasi: 'Belum Simulasi',
      statusPembayaran: 'Belum Bayar',
      updatedAt: '2026-12-08T01:00:00.000Z',
    },
  ];

  const pendingSim = filterParticipantsPendingRound(participants, 'simulasi');
  assert.deepEqual(
    pendingSim.map((p) => p.idPeserta),
    ['OSN-001'],
  );

  const pendingPenyisihan = filterParticipantsPendingRound(participants, 'penyisihan');
  assert.deepEqual(
    pendingPenyisihan.map((p) => p.idPeserta),
    ['OSN-001'],
  );

  const pendingFinal = filterParticipantsPendingRound(participants, 'final');
  assert.deepEqual(
    pendingFinal.map((p) => p.idPeserta),
    ['OSN-001', 'OSN-002'],
  );

  const simMsg = buildStageReminderMessage('simulasi', participants[0]!);
  const penMsg = buildStageReminderMessage('penyisihan', participants[0]!);
  const finMsg = buildStageReminderMessage('final', participants[1]!);
  assert.equal(simMsg.includes('Bunda/Ayah'), true);
  assert.equal(simMsg.includes('Babak Simulasi'), true);
  assert.equal(simMsg.includes('https://ujiancbt.ai.studio/'), true);
  assert.equal(penMsg.includes('Babak Penyisihan'), true);
  assert.equal(finMsg.includes('Babak Final'), true);
});

test('isValidRegisteredParticipantForConfirmation, registration confirmation, and evaluateRegisteredSimulasiFollowUp work end-to-end', () => {
  const validParticipant: SyncedParticipantRecord = {
    idPeserta: 'STU-2026-77',
    namaSiswa: 'Zaki Maulana',
    namaWali: 'Ibu Laila',
    nomorWa: '081277788899',
    sekolah: 'SDIT Al Hikmah',
    jenjangKelas: 'KATEGORI B (SD/MI)',
    bidang: 'Matematika',
    statusPendaftaran: 'Terdaftar Valid',
    statusSimulasi: 'Belum Simulasi',
    statusPembayaran: 'TERKUNCI',
    updatedAt: '2026-12-08T02:00:00.000Z',
  };
  assert.equal(isValidRegisteredParticipantForConfirmation(validParticipant), true);
  assert.equal(
    isValidRegisteredParticipantForConfirmation({
      ...validParticipant,
      statusPendaftaran: 'Belum Daftar',
    }),
    false,
  );

  const confirmMsg = buildRegistrationConfirmationMessage(validParticipant);
  assert.equal(confirmMsg.includes('Bunda/Ayah'), true);
  assert.equal(confirmMsg.includes('STU-2026-77'), true);
  assert.equal(confirmMsg.includes('Zaki Maulana'), true);
  assert.equal(confirmMsg.includes('https://ujiancbt.ai.studio/'), true);
  assert.equal(confirmMsg.includes('https://chat.whatsapp.com/ETYMIwLRXuA0hXcRwyhhO2'), true);

  const baseMs = Date.parse('2026-12-08T02:00:00.000Z');
  const rec: RegisteredParticipantAutomationRecord = {
    key: '6281277788899',
    idPeserta: 'STU-2026-77',
    phoneDigits: '6281277788899',
    displayPhone: '+6281277788899',
    jid: '6281277788899@s.whatsapp.net',
    namaSiswa: 'Zaki Maulana',
    namaWali: 'Ibu Laila',
    sekolah: 'SDIT Al Hikmah',
    kategori: 'KATEGORI B (SD/MI)',
    mapel: 'Matematika',
    formattedContactName: formatOsnParticipantContactName(validParticipant),
    registrationValid: true,
    registrationConfirmedAt: new Date(baseMs).toISOString(),
    registrationConfirmStatus: 'sent',
    hasCompletedSimulasi: false,
    simulasiFollowUpStep: 0,
    lastSimulasiFollowUpAt: null,
    nextSimulasiFollowUpDueAt: null,
    simulasiFollowUpStatus: 'active',
    registeredAt: new Date(baseMs).toISOString(),
    updatedAt: new Date(baseMs).toISOString(),
  };

  const tooEarly = evaluateRegisteredSimulasiFollowUp({
    record: rec,
    hasCompletedSimulasi: false,
    nowMs: baseMs + 30 * 60_000,
    autoSimulasiFollowUpEnabled: true,
  });
  assert.equal(tooEarly.shouldSendNow, false);

  const dueNow = evaluateRegisteredSimulasiFollowUp({
    record: rec,
    hasCompletedSimulasi: false,
    nowMs: baseMs + 125 * 60_000,
    autoSimulasiFollowUpEnabled: true,
  });
  assert.equal(dueNow.shouldSendNow, true);
  assert.equal(dueNow.nextStepToSend, 1);

  const completedStop = evaluateRegisteredSimulasiFollowUp({
    record: rec,
    hasCompletedSimulasi: true,
    nowMs: baseMs + 125 * 60_000,
    autoSimulasiFollowUpEnabled: true,
  });
  assert.equal(completedStop.shouldSendNow, false);
  assert.equal(completedStop.nextStatus, 'completed');

  const simFuMsg = buildSimulasiFollowUpMessage({
    participant: validParticipant,
    step: 1,
    portalUrl: 'https://ujiancbt.ai.studio/',
  });
  assert.equal(simFuMsg.includes('Bunda/Ayah'), true);
  assert.equal(simFuMsg.includes('Babak Simulasi'), true);
  assert.equal(simFuMsg.includes('\n\n'), true);
});

test('parseExternalSyncPayload + computeAutoLabelsForContact strictly separate Simulasi, Penyisihan, and Final without false positives', () => {
  const liveLikePayload = {
    students: [
      {
        idSiswa: 'STU-0001',
        namaAnak: 'AHMAD FAUZAN',
        noWa: '6281234567801',
        namaSekolah: 'SDN MENTENG 01',
        kategoriKelas: 'KATEGORI B (SD/MI)',
        pilihanMapel: 'Bahasa Indonesia',
        tokenAkses: 'OSN-2026A1',
        kuotaTerpakai: 0,
        batasKuota: 2,
        statusTiketFinal: 'AKTIF_LUNAS',
      },
      {
        idSiswa: 'STU-0002',
        namaAnak: 'BUNGA CITRA LESTARI',
        noWa: '6281234567802',
        namaSekolah: 'SMPN 115 JAKARTA',
        kategoriKelas: 'KATEGORI C (SMP/MTs)',
        pilihanMapel: 'IPA / Sains',
        tokenAkses: 'OSN-2026B2',
        kuotaTerpakai: 0,
        batasKuota: 2,
        statusTiketFinal: 'TERKUNCI',
      },
      {
        idSiswa: 'STU-0003',
        namaAnak: 'CAHYA PRATAMA',
        noWa: '6281234567803',
        namaSekolah: 'TK PERTIWI',
        kategoriKelas: 'KATEGORI A (PAUD/TK/RA)',
        pilihanMapel: 'Matematika',
        tokenAkses: 'OSN-2026C3',
        kuotaTerpakai: 0,
        batasKuota: 2,
        statusTiketFinal: 'TERKUNCI',
      },
    ],
    results: [
      {
        idHasil: 'RES-88291024',
        tokenAkses: 'OSN-2026A1',
        namaAnak: 'AHMAD FAUZAN',
        noWa: '6281234567801',
        jenisUjian: 'Babak Penyisihan',
        mataPelajaran: 'Bahasa Indonesia',
        totalBenar: 19,
        totalSalah: 1,
        nilaiAkhir: 95,
        statusTiketFinal: 'AKTIF_LUNAS',
      },
      {
        idHasil: 'RES-88291048',
        tokenAkses: 'OSN-2026B2',
        namaAnak: 'BUNGA CITRA LESTARI',
        noWa: '6281234567802',
        jenisUjian: 'Simulasi Ujian',
        mataPelajaran: 'IPA / Sains',
        totalBenar: 17,
        totalSalah: 3,
        nilaiAkhir: 85,
        statusTiketFinal: 'TERKUNCI',
      },
    ],
  };

  const parsed = parseExternalSyncPayload(liveLikePayload, 'ujiancbt.ai.studio');
  const ahmad = parsed.participants.find((p) => p.idPeserta === 'OSN-2026A1')!;
  const bunga = parsed.participants.find((p) => p.idPeserta === 'OSN-2026B2')!;
  const cahya = parsed.participants.find((p) => p.idPeserta === 'OSN-2026C3')!;

  const ahmadLabels = computeAutoLabelsForContact({ participant: ahmad }).autoLabels;
  // Ahmad HANYA mengerjakan Babak Penyisihan — BELUM Simulasi & BELUM Final!
  assert.equal(ahmadLabels.includes('Sudah Daftar'), true);
  assert.equal(ahmadLabels.includes('Belum Mengerjakan Babak Simulasi'), true);
  assert.equal(ahmadLabels.includes('Sudah Mengerjakan Babak Simulasi'), false);
  assert.equal(ahmadLabels.includes('Sudah Mengerjakan Babak Penyisihan'), true);
  assert.equal(ahmadLabels.includes('Sudah Closing Final'), true);
  assert.equal(ahmadLabels.includes('Belum Mengerjakan Babak Final'), true);

  const bungaLabels = computeAutoLabelsForContact({ participant: bunga }).autoLabels;
  // Bunga HANYA mengerjakan Simulasi Ujian — BELUM Penyisihan & BELUM Closing Final!
  assert.equal(bungaLabels.includes('Sudah Mengerjakan Babak Simulasi'), true);
  assert.equal(bungaLabels.includes('Belum Mengerjakan Babak Penyisihan'), true);
  assert.equal(bungaLabels.includes('Sudah Mengerjakan Babak Penyisihan'), false);
  assert.equal(bungaLabels.includes('Belum Closing Final'), true);
  assert.equal(bungaLabels.includes('Belum Mengerjakan Babak Final'), true);

  const cahyaLabels = computeAutoLabelsForContact({ participant: cahya }).autoLabels;
  assert.equal(cahyaLabels.includes('Belum Mengerjakan Babak Simulasi'), true);
  assert.equal(cahyaLabels.includes('Belum Mengerjakan Babak Penyisihan'), true);
  assert.equal(cahyaLabels.includes('Belum Closing Final'), true);
  assert.equal(cahyaLabels.includes('Belum Mengerjakan Babak Final'), true);

  // Pengingat Simulasi wajib tetap memasukkan Ahmad & Cahya (yang belum simulasi), dan mengecualikan Bunga!
  const pendingSimIds = filterParticipantsPendingRound(parsed.participants, 'simulasi').map((p) => p.idPeserta);
  assert.deepEqual(pendingSimIds, ['OSN-2026A1', 'OSN-2026C3']);
});

test('formatWibLeadContactName, Puspresnas curation FAQ, and Naura persona intro + closing work accurately', () => {
  // 2026-12-09T09:53:00.000Z == 09/12/26 16:53 WIB (UTC+7)
  assert.equal(formatWibLeadContactName('2026-12-09T09:53:00.000Z'), 'Lead 09/12/26 16:53');

  const kurasiCtx = selectRelevantFaqContext('Apakah OSN 2026 sudah terkurasi Puspresnas?');
  assert.equal(kurasiCtx.toLowerCase().includes('terkurasi'), true);
  assert.equal(kurasiCtx.toLowerCase().includes('puspresnas'), true);

  const newLeadMsg = ensureViaPersonaFormatting('Untuk pendaftaran cukup lewat https://ujiancbt.ai.studio/ ya.', {
    isNewLead: true,
    seed: 0,
  });
  assert.equal(newLeadMsg.includes('Naura'), true);
  assert.equal(/perkenalkan/i.test(newLeadMsg), true);
  assert.equal(/ayah\/bunda siapa/i.test(newLeadMsg), true);
  assert.equal(newLeadMsg.includes('hubungi Naura kembali ya Ayah/Bunda ☺️'), true);

  const returningMsg = ensurePersonaFormatting('Baik Ayah/Bunda, datanya sedang dicek.', {
    isNewLead: false,
    seed: 0,
  });
  assert.equal(returningMsg.includes('Perkenalkan'), false);
  assert.equal(returningMsg.includes('hubungi Naura kembali ya Ayah/Bunda ☺️'), true);

  // Custom override still respected
  const customMsg = ensureViaPersonaFormatting('Halo Ayah/Bunda.', {
    isNewLead: false,
    personaName: 'Via',
    seed: 0,
  });
  assert.equal(customMsg.includes('hubungi Via kembali ya Ayah/Bunda ☺️'), true);
});

test('formatWhatsAppParagraphs adds 1 extra blank line between paragraphs for readability', () => {
  const formatted = formatWhatsAppParagraphs('Paragraf satu ya Ayah/Bunda.\n\nParagraf dua.\n\nParagraf tiga.');
  assert.equal(formatted.includes('\n\n\n'), true);
  assert.equal(formatted.split('\n\n\n').length >= 3, true);
});

test('parseManualWaRegistration detects filled WA manual registration format and ignores plain questions', () => {
  const filledMsg = [
    'Nama Lengkap Ananda: Siti Aisyah Putri',
    'Asal Sekolah: SDN 01 Bandung',
    'Jenjang / Kelas: SD Kelas 5',
    'Bidang / Mapel Lomba: Matematika',
    'Nama Ayah/Bunda: Bunda Dewi',
    'Domisili / Kota: Bandung',
    'No. WA Aktif: 081234567890',
  ].join('\n');

  const parsed = parseManualWaRegistration(filledMsg);
  assert.equal(parsed.isManualRegistration, true);
  assert.equal(parsed.namaSiswa, 'Siti Aisyah Putri');
  assert.equal(parsed.sekolah, 'SDN 01 Bandung');
  assert.equal(parsed.mapel, 'Matematika');
  assert.equal(parsed.domisili, 'Bandung');
  assert.equal(parsed.filledFieldCount, 7);

  const questionOnly = parseManualWaRegistration('Bagaimana cara daftar manual lewat WA kalau belum paham?');
  assert.equal(questionOnly.isManualRegistration, false);

  const blankTemplate = parseManualWaRegistration(
    'Nama Lengkap Ananda:\nAsal Sekolah:\nJenjang / Kelas:\nBidang / Mapel Lomba:',
  );
  assert.equal(blankTemplate.isManualRegistration, false);

  const confirmReply = buildManualWaRegistrationConfirmationReply(parsed, { isNewLead: false });
  assert.equal(confirmReply.includes('DAFTAR MANUAL WA'), true);
  assert.equal(confirmReply.includes('Siti Aisyah Putri'), true);
  assert.equal(confirmReply.includes('Naura'), true);
  assert.equal(confirmReply.includes('\n\n\n'), true);
});

test('computeAutoLabelsForContact assigns DAFTAR MANUAL WA and matchAutomationAutoReply bypasses templates for manual reg', () => {
  const leadWithManualReg = computeAutoLabelsForContact({
    participant: null,
    hasInboundChat: true,
    isManualWaRegistered: true,
  });
  assert.equal(leadWithManualReg.autoLabels.includes('Lead Baru Masuk'), true);
  assert.equal(leadWithManualReg.autoLabels.includes('DAFTAR MANUAL WA'), true);

  const menu0Rule = createOsnMenuAutomationRules().find((r) => r.id === 'osn-menu-0');
  assert.ok(menu0Rule);
  assert.equal(menu0Rule.replyTemplate.includes('Naura'), true);
  assert.equal(menu0Rule.replyTemplate.includes('FORMAT PENDAFTARAN MANUAL OSN 2026'), true);

  const filledMsg =
    'Nama Lengkap Ananda: Rafi Pratama\nAsal Sekolah: SMPN 2 Surabaya\nJenjang / Kelas: SMP Kelas 8\nBidang / Mapel Lomba: IPA';
  const matchRes = matchAutomationAutoReply({
    text: filledMsg,
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: 'Fallback',
    rules: createOsnMenuAutomationRules(),
  });
  assert.equal(matchRes.matched, false);
});

test('formatLegacyFollowUpContactCode and deduplicateLegacyParticipants normalize phones, merge duplicates, and assign FU OSN DATA codes', () => {
  assert.equal(formatLegacyFollowUpContactCode(1), 'FU OSN DATA 001');
  assert.equal(formatLegacyFollowUpContactCode(42), 'FU OSN DATA 042');
  assert.equal(formatLegacyFollowUpContactCode(961), 'FU OSN DATA 961');

  const deduped = deduplicateLegacyParticipants([
    {
      phone: '0812-3456-7890',
      namaWali: 'Bunda Rina',
      namaAnak: 'Alya Putri',
      sekolah: 'SDN 1 Bandung',
      kategori: 'KATEGORI B (SD/MI)',
      mapel: 'Matematika',
      kota: 'Bandung',
    },
    {
      phone: '+62 812 3456 7890',
      namaWali: 'Bunda Rina',
      namaAnak: 'Bima Putra',
      sekolah: 'SDN 1 Bandung',
      kategori: 'KATEGORI B (SD/MI)',
      mapel: 'IPA',
      kota: 'Bandung',
    },
    {
      phone: '12345',
      namaWali: 'Invalid',
      namaAnak: 'Invalid',
    },
    {
      phone: '6285711223344',
      namaWali: 'Ayah Hendra',
      namaAnak: 'Kirana',
      sekolah: 'SMPN 2 Surabaya',
      kategori: 'KATEGORI C (SMP/MTs)',
      mapel: 'Bahasa Inggris',
      kota: 'Surabaya',
    },
  ]);

  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].contactCode, 'FU OSN DATA 001');
  assert.equal(deduped[0].phoneDigits, '6281234567890');
  assert.deepEqual(deduped[0].childrenNames, ['Alya Putri', 'Bima Putra']);
  assert.equal(deduped[0].mapel.includes('Matematika'), true);
  assert.equal(deduped[0].mapel.includes('IPA'), true);
  assert.equal(deduped[0].status, 'pending');
  assert.equal(deduped[0].labels.includes('LEAD LAMA BUTUH FU'), true);
  assert.equal(deduped[1].contactCode, 'FU OSN DATA 002');
  assert.equal(deduped[1].phoneDigits, '6285711223344');
});

test('detectPreviousSeasonComplaint detects payment, trophy/medal, and prior-season issues while ignoring normal FAQ', () => {
  const payComplaint = detectPreviousSeasonComplaint(
    'Saya sudah transfer biaya final bulan kemarin tapi belum diverifikasi sampai sekarang, refund saja!',
  );
  assert.equal(payComplaint.isComplaint, true);
  assert.equal(payComplaint.category, 'pembayaran');

  const trophyComplaint = detectPreviousSeasonComplaint(
    'Piala dan sertifikat event sebelumnya belum dikirim sampai sekarang, gimana ini?',
  );
  assert.equal(trophyComplaint.isComplaint, true);
  assert.equal(trophyComplaint.category, 'piala_sertifikat');

  const priorSeasonComplaint = detectPreviousSeasonComplaint(
    'Saya kecewa dengan olimpiade season sebelumnya panitia kemarin tidak respon',
  );
  assert.equal(priorSeasonComplaint.isComplaint, true);

  const normalFaq = detectPreviousSeasonComplaint('Berapa biaya tiket final OSN 2026 ya kak?');
  assert.equal(normalFaq.isComplaint, false);

  const apology = buildComplaintApologyRestructuringReply({
    category: trophyComplaint.category,
    personaName: 'Naura',
  });
  assert.equal(apology.includes('Naura'), true);
  assert.equal(/ayah\/bunda/i.test(apology), true);
  assert.equal(apology.toLowerCase().includes('restrukturisasi'), true);
  assert.equal(apology.toLowerCase().includes('reorganisasi'), true);
  assert.equal(apology.toLowerCase().includes('panitia'), true);
  assert.equal(apology.includes('\n\n\n'), true);

  const autoRes = matchAutomationAutoReply({
    text: 'Saya komplain piala event sebelumnya belum dikirim dan pembayaran kemarin belum jelas',
    enabled: true,
    mode: 'matching_keywords',
    autoReplyAllTemplate: 'Fallback',
    rules: createOsnMenuAutomationRules(),
  });
  assert.equal(autoRes.matched, false);
});

test('pickRotatingFollowUpImage rotates strictly across enabled images and skips disabled assets', () => {
  const images: LegacyFollowUpImageAsset[] = [
    {
      id: 'img-1',
      name: 'Poster 1',
      mimeType: 'image/jpeg',
      dataUrl: 'data:image/jpeg;base64,AAA',
      enabled: true,
      usedCount: 0,
      uploadedAt: '2026-12-12T00:00:00.000Z',
    },
    {
      id: 'img-2',
      name: 'Poster 2 (nonaktif)',
      mimeType: 'image/jpeg',
      dataUrl: 'data:image/jpeg;base64,BBB',
      enabled: false,
      usedCount: 0,
      uploadedAt: '2026-12-12T00:00:00.000Z',
    },
    {
      id: 'img-3',
      name: 'Poster 3',
      mimeType: 'image/jpeg',
      dataUrl: 'data:image/jpeg;base64,CCC',
      enabled: true,
      usedCount: 0,
      uploadedAt: '2026-12-12T00:00:00.000Z',
    },
  ];

  const first = pickRotatingFollowUpImage(images, 0);
  assert.equal(first.image?.id, 'img-1');
  assert.equal(first.nextCursor, 1);

  const second = pickRotatingFollowUpImage(images, first.nextCursor);
  assert.equal(second.image?.id, 'img-3');
  assert.equal(second.nextCursor, 2);

  const third = pickRotatingFollowUpImage(images, second.nextCursor);
  assert.equal(third.image?.id, 'img-1');
  assert.equal(third.nextCursor, 3);
});

test('buildUniqueLegacyFollowUpCaption generates unique captions with Naura intro, season offer, Puspresnas, and extra paragraph spacing', () => {
  const contact: LegacyFollowUpContact = {
    id: 'legacy_6281234567890',
    sequenceNumber: 1,
    contactCode: 'FU OSN DATA 001',
    phoneDigits: '6281234567890',
    displayPhone: '+6281234567890',
    jid: '6281234567890@s.whatsapp.net',
    namaWali: 'Bunda Sari',
    namaAnak: 'Naufal Pratama',
    childrenNames: ['Naufal Pratama'],
    sekolah: 'SDN 01 Bandung',
    alamat: 'Bandung',
    kota: 'Bandung',
    mapel: 'Matematika',
    kategori: 'KATEGORI B (SD/MI)',
    email: 'sari@example.com',
    eventTimestamp: '2026-10-01',
    status: 'pending',
    contactSavedName: 'FU OSN DATA 001',
    contactSyncedToWa: false,
    labels: ['LEAD LAMA BUTUH FU'],
    followUpCount: 0,
    lastFollowUpAt: null,
    lastCaptionSent: null,
    lastImageId: null,
    lastImageName: null,
    lastError: null,
    registeredParticipantId: null,
    complaintReason: null,
    updatedAt: '2026-12-12T00:00:00.000Z',
  };

  const c0 = buildUniqueLegacyFollowUpCaption(contact, 0, {
    seasonLabel: 'Season Bulan Ini',
    portalUrl: 'https://ujiancbt.ai.studio/',
  });
  const c1 = buildUniqueLegacyFollowUpCaption(contact, 1, {
    seasonLabel: 'Season Bulan Ini',
    portalUrl: 'https://ujiancbt.ai.studio/',
  });

  assert.notEqual(c0, c1);
  for (const caption of [c0, c1]) {
    assert.equal(caption.includes('Naura'), true);
    assert.equal(/ayah\/bunda/i.test(caption), true);
    assert.equal(caption.includes('Puspresnas'), true);
    assert.equal(caption.includes('https://ujiancbt.ai.studio/'), true);
    assert.equal(caption.includes('\n\n\n'), true);
  }
});

test('evaluateAntiBanLegacyFollowUpSlot enforces enabled flag, daily cap, WIB hours, batch rest, and cooldown', () => {
  const noonWibMs = Date.parse('2026-12-12T05:00:00.000Z'); // 12:00 WIB
  assert.equal(getWibDateKey(noonWibMs), '2026-12-12');
  assert.equal(getWibMinutesOfDay(noonWibMs), 12 * 60);
  assert.equal(parseHhMmToMinutes('08:30'), 510);

  const baseConfig: LegacyFollowUpConfig = {
    enabled: true,
    dailyLimit: 35,
    minDelaySeconds: 180,
    maxDelaySeconds: 420,
    activeHoursStart: '08:00',
    activeHoursEnd: '20:30',
    respectActiveHours: true,
    restAfterCount: 10,
    restMinutes: 20,
    useAiUniqueRewrite: true,
    requirePromoImage: false,
    seasonLabel: 'Season Bulan Ini',
    sentTodayCount: 4,
    sentTodayDateWib: '2026-12-12',
    batchSentSinceRest: 4,
    restUntilIso: null,
    nextRunAt: new Date(noonWibMs - 1_000).toISOString(),
    lastRunAt: null,
    lastRunSummary: null,
    consecutiveErrors: 0,
    rotationCursor: 0,
    updatedAt: '2026-12-12T00:00:00.000Z',
  };

  assert.equal(
    evaluateAntiBanLegacyFollowUpSlot({ ...baseConfig, enabled: false }, noonWibMs).canSendNow,
    false,
  );

  assert.equal(
    evaluateAntiBanLegacyFollowUpSlot({ ...baseConfig, sentTodayCount: 35 }, noonWibMs).canSendNow,
    false,
  );

  // 22:00 WIB = 15:00 UTC
  const lateNightWibMs = Date.parse('2026-12-12T15:00:00.000Z');
  assert.equal(evaluateAntiBanLegacyFollowUpSlot(baseConfig, lateNightWibMs).canSendNow, false);

  assert.equal(
    evaluateAntiBanLegacyFollowUpSlot(
      { ...baseConfig, restUntilIso: new Date(noonWibMs + 600_000).toISOString() },
      noonWibMs,
    ).canSendNow,
    false,
  );

  assert.equal(
    evaluateAntiBanLegacyFollowUpSlot({ ...baseConfig, consecutiveErrors: 3 }, noonWibMs).canSendNow,
    false,
  );

  const allowed = evaluateAntiBanLegacyFollowUpSlot(baseConfig, noonWibMs);
  assert.equal(allowed.canSendNow, true);
});

test('computeAutoLabelsForContact assigns LEAD LAMA BUTUH FU, switches on registration, and preserves BUTUH PENANGANAN ADMIN', () => {
  const legacyUnregistered = computeAutoLabelsForContact({
    participant: null,
    isLegacyLead: true,
    hasInboundChat: false,
  });
  assert.equal(legacyUnregistered.autoLabels.includes('LEAD LAMA BUTUH FU'), true);
  assert.equal(legacyUnregistered.autoLabels.includes('Sudah Daftar'), false);

  const legacyRegistered = computeAutoLabelsForContact({
    participant: {
      idPeserta: 'OSN-2026-99',
      namaSiswa: 'Alya Putri',
      namaWali: 'Bunda Rina',
      nomorWa: '6281234567890',
      sekolah: 'SDN 1 Bandung',
      jenjangKelas: 'SD Kelas 5',
      bidang: 'Matematika',
      statusPendaftaran: 'Terdaftar',
      statusSimulasi: 'Belum Simulasi',
      statusPembayaran: 'Terkunci (Penyisihan)',
      sourceAppId: 'test',
      updatedAt: '2026-12-12T00:00:00.000Z',
    },
    isLegacyLead: true,
  });
  assert.equal(legacyRegistered.autoLabels.includes('LEAD LAMA BUTUH FU'), false);
  assert.equal(legacyRegistered.autoLabels.includes('Sudah Daftar'), true);
  assert.equal(legacyRegistered.autoLabels.includes('Belum Mengerjakan Babak Simulasi'), true);

  const complaintContact = computeAutoLabelsForContact({
    participant: null,
    isLegacyLead: true,
    hasInboundChat: true,
    needsAdminHandling: true,
  });
  assert.equal(complaintContact.autoLabels.includes('BUTUH PENANGANAN ADMIN'), true);
});

test('buildManualRegistrationsPdfBytes produces a valid multi-page PDF 1.4 without external dependencies', () => {
  const bytes = buildManualRegistrationsPdfBytes({
    records: Array.from({ length: 22 }, (_, i) => ({
      registeredAt: '2026-12-12T05:00:00.000Z',
      namaAnak: `Peserta Manual ${i + 1}`,
      namaWali: `Bunda Wali ${i + 1}`,
      displayPhone: `+62812000000${String(i).padStart(2, '0')}`,
      sekolah: 'SDN 1 Nusantara',
      jenjangKelas: 'SD Kelas 5',
      mapel: 'Matematika',
      alamat: 'Bandung',
      status: i % 2 === 0 ? 'baru' : 'terdaftar_cbt',
    })),
    totalCount: 22,
    baruCount: 11,
    diprosesCount: 0,
    terdaftarCount: 11,
    printedAtLabel: '13/12/2026 13:00',
  });
  const text = new TextDecoder('latin1').decode(bytes);
  assert.equal(text.startsWith('%PDF-1.4\n'), true);
  assert.equal(text.includes('/Count 2'), true);
  assert.equal(text.includes('Peserta Manual 1'), true);
  assert.equal(text.includes('Peserta Manual 22'), true);
  assert.equal(text.includes('%%EOF'), true);
});

test('Requirement 1: outbound duplicate guard blocks exact, near-duplicate, burst spam, and low-signal ack replies', () => {
  const now = Date.parse('2026-12-13T10:00:00.000Z');
  const prevReply =
    'Halo Ayah/Bunda ☺️ Untuk pendaftaran OSN 2026 gratis melalui https://ujiancbt.ai.studio/ ya.';

  assert.equal(isLowSignalAckMessage('oke makasih kak 🙏'), true);
  assert.equal(isLowSignalAckMessage('kapan jadwal babak penyisihan?'), false);
  assert.equal(computeTextSimilarity(prevReply, prevReply) >= 0.99, true);

  const exact = evaluateOutboundDuplicateGuard({
    candidateText: prevReply,
    recentBotReplies: [{ text: prevReply, timestampMs: now - 60_000 }],
    nowMs: now,
  });
  assert.equal(exact.allowed, false);
  assert.equal(exact.reason, 'exact_duplicate');

  const similar = evaluateOutboundDuplicateGuard({
    candidateText:
      'Halo Ayah/Bunda ☺️ Untuk pendaftaran OSN 2026 gratis melalui portal https://ujiancbt.ai.studio/ ya!',
    recentBotReplies: [{ text: prevReply, timestampMs: now - 120_000 }],
    nowMs: now,
  });
  assert.equal(similar.allowed, false);
  assert.equal(similar.reason, 'high_similarity_duplicate');

  const ackSuppressed = evaluateOutboundDuplicateGuard({
    candidateText: 'Sama-sama Ayah/Bunda, senang bisa membantu!',
    inboundText: 'baik terima kasih',
    recentBotReplies: [{ text: prevReply, timestampMs: now - 30_000 }],
    lastBotSentAtMs: now - 30_000,
    nowMs: now,
  });
  assert.equal(ackSuppressed.allowed, false);
  assert.equal(ackSuppressed.reason, 'low_signal_ack_suppressed');

  const distinct = evaluateOutboundDuplicateGuard({
    candidateText:
      'Jadwal Babak Penyisihan berlangsung 1 Desember sampai 25 Desember 2026 via portal CBT resmi ya Ayah/Bunda.',
    inboundText: 'Kapan babak penyisihan?',
    recentBotReplies: [{ text: prevReply, timestampMs: now - 60_000 }],
    lastBotSentAtMs: now - 60_000,
    nowMs: now,
  });
  assert.equal(distinct.allowed, true);
  assert.equal(distinct.reason, 'ok');
});

test('Requirement 2: classifyThinkingMode separates fast thinking (LOW) vs deep thinking (HIGH)', () => {
  const fastGreeting = classifyThinkingMode({ text: 'Halo kak' });
  assert.equal(fastGreeting.mode, 'fast');
  assert.equal(fastGreeting.thinkingLevel, 'LOW');

  const deepTech = classifyThinkingMode({
    text: 'Kenapa layar ujian anak saya blur dan muncul peringatan anti-cheat padahal baru mulai?',
  });
  assert.equal(deepTech.mode, 'deep');
  assert.equal(deepTech.thinkingLevel, 'HIGH');

  const deepMulti = classifyThinkingMode({
    text: 'Anak saya kelas 4 SD mau daftar Matematika, jadwal penyisihan kapan dan biayanya gratis atau bayar?',
  });
  assert.equal(deepMulti.mode, 'deep');
  assert.equal(deepMulti.thinkingLevel, 'HIGH');
});

test('Requirement 3: automatic Yellow & Red chat attention flagging prioritizes Red over Yellow and strips AI tags', () => {
  const stripped = extractAndStripAiStatusTag(
    'Mohon maaf Ayah/Bunda, admin kami segera cek ya. [[STATUS_CHAT:RED|Peserta kecewa dengan jawaban]]',
  );
  assert.equal(stripped.cleanText.includes('STATUS_CHAT'), false);
  assert.equal(stripped.tag?.color, 'red');

  assert.equal(
    detectAngerOrFrustrationSignal('Jawaban tidak sesuai terus, sebel banget muter-muter kayak bot!').detected,
    true,
  );
  assert.equal(detectUnintelligibleOrUnclearMessage({ text: 'qwrtpsdfg zxcvbnm' }).unclear, true);
  assert.equal(
    detectUnintelligibleOrUnclearMessage({ text: '', mediaType: 'audio' }).unclear,
    true,
  );

  const yellow = assessChatAttentionFlag({ inboundText: 'asdfghjkl qwrtyp' });
  assert.equal(yellow?.color, 'yellow');

  const red = assessChatAttentionFlag({
    inboundText: 'Saya frustasi banget jawabannya gak nyambung sama sekali!',
  });
  assert.equal(red?.color, 'red');

  const redPriority = assessChatAttentionFlag({
    inboundText: 'Saya komplain piala event sebelumnya belum datang dan kesal sekali!',
    aiStatusTag: { color: 'yellow', reason: 'kurang yakin' },
  });
  assert.equal(redPriority?.color, 'red');

  const normal = assessChatAttentionFlag({
    inboundText: 'Halo kak, bagaimana cara daftar OSN Matematika SD?',
  });
  assert.equal(normal, null);
});

test('Requirement 4: live synced schedule from ujiancbt.ai.studio parses /api/schedules, formats dates, and redacts exam duration', () => {
  const parsed = parseExternalSyncPayload({
    status: 'success',
    schedules: {
      simulasi: { status: 'BUKA_24_7', durasiMenit: 20 },
      penyisihan: { mulai: '2026-12-01T00:00', selesai: '2026-12-25T23:59', durasiMenit: 20 },
      final: { mulai: '2026-12-26T00:00', selesai: '2026-12-28T23:59', durasiMenit: 20 },
    },
  });

  const serialized = JSON.stringify(parsed);
  assert.equal(serialized.includes('20 menit'), false);
  assert.equal(serialized.includes('durasiMenit'), false);

  const summary = buildSyncedScheduleSummary(parsed.infoItems, 'https://ujiancbt.ai.studio/');
  assert.equal(summary.hasSyncedDates, true);
  assert.equal(summary.penyisihanText.includes('Desember 2026'), true);
  assert.equal(summary.finalText.includes('Desember 2026'), true);
  assert.equal(summary.formattedBlock.includes('20 menit'), false);

  assert.equal(isScheduleInquiryText('Kapan jadwal pelaksanaan lomba OSN?'), true);
  assert.equal(isScheduleInquiryText('3'), true);

  const injected = injectSyncedScheduleIntoReply(
    'Halo Ayah/Bunda, berikut informasi tahapan ujian:\n\n1. Tiga Tahapan Ujian',
    parsed.infoItems,
    'https://ujiancbt.ai.studio/',
  );
  assert.equal(injected.includes('Tersinkron Live dari https://ujiancbt.ai.studio/'), true);
  assert.equal(injected.includes('Desember 2026'), true);
});

test('Requirement 5, 6, 7: anti-spam follow-up guard, unique non-duplicate automation humanizer, 1-5s delay, and de-botifier', () => {
  const now = Date.parse('2026-12-13T10:00:00.000Z');

  assert.equal(computeHumanReplyDelayMs(1000, 5000, () => 0), 1000);
  assert.equal(computeHumanReplyDelayMs(1000, 5000, () => 0.9999), 5000);
  const midDelay = computeHumanReplyDelayMs(1000, 5000, () => 0.5);
  assert.equal(midDelay >= 1000 && midDelay <= 5000, true);

  const cleaned = deBotifyWhatsAppReply(
    '[Auto-reply] [Jadwal Kompetisi OSN]\n=====\nNavigasi lanjutan: ketik angka 0 untuk kembali ke menu utama.',
    'Naura',
  );
  assert.equal(cleaned.includes('[Auto-reply]'), false);
  assert.equal(cleaned.includes('[Jadwal Kompetisi'), false);
  assert.equal(cleaned.includes('====='), false);
  assert.equal(cleaned.includes('Navigasi lanjutan:'), false);
  assert.equal(cleaned.includes('Naura'), true);

  const baseTemplate =
    'Halo Ayah/Bunda, pendaftaran OSN 2026 GRATIS melalui https://ujiancbt.ai.studio/. Silakan isi data Ananda dengan lengkap ya.';
  const replyPhoneA = humanizeAutomationReplyFallback({
    baseReply: baseTemplate,
    phoneOrJid: '628111111111@s.whatsapp.net',
    ruleId: 'osn-menu-1',
    recentSentTexts: [],
    personaName: 'Naura',
  });
  const replyPhoneB = humanizeAutomationReplyFallback({
    baseReply: baseTemplate,
    phoneOrJid: '628222222222@s.whatsapp.net',
    ruleId: 'osn-menu-1',
    recentSentTexts: [replyPhoneA],
    personaName: 'Naura',
  });
  assert.notEqual(replyPhoneA, replyPhoneB);
  assert.equal(replyPhoneA.includes('https://ujiancbt.ai.studio/'), true);
  assert.equal(replyPhoneB.includes('https://ujiancbt.ai.studio/'), true);

  assert.equal(
    evaluateFollowUpAntiSpamGuard({
      candidateText: 'Halo Ayah/Bunda, yuk ikut simulasi OSN.',
      jidOrPhone: '628111',
      recentSentTexts: [],
      nowMs: now,
      attentionFlagColor: 'red',
    }).allowed,
    false,
  );
  assert.equal(
    evaluateFollowUpAntiSpamGuard({
      candidateText: 'Halo Ayah/Bunda, yuk ikut simulasi OSN.',
      jidOrPhone: '628111',
      recentSentTexts: [],
      lastFollowUpAtMs: now - 30 * 60_000,
      nowMs: now,
    }).allowed,
    false,
  );
  assert.equal(
    evaluateFollowUpAntiSpamGuard({
      candidateText: 'Halo Ayah/Bunda, yuk ikut simulasi OSN hari ini di portal CBT.',
      jidOrPhone: '628222',
      recentSentTexts: ['Halo Ayah/Bunda, yuk ikut simulasi OSN hari ini di portal CBT.'],
      nowMs: now,
    }).allowed,
    false,
  );
  assert.equal(
    evaluateFollowUpAntiSpamGuard({
      candidateText: "Assalamu'alaikum Ayah/Bunda, Naura mau ingatkan latihan simulasi Ananda.",
      jidOrPhone: '628333',
      recentSentTexts: ['Selamat siang, pendaftaran babak final dibuka mulai pekan depan.'],
      nowMs: now,
    }).allowed,
    true,
  );
});

test('Requirement 8: selectUnansweredChatsToReply selects valid waiting private chats and skips groups, archived, replied, and low-signal acks', () => {
  const now = Date.parse('2026-12-13T10:00:00.000Z');
  const selected = selectUnansweredChatsToReply({
    chats: [
      { id: '628111@s.whatsapp.net', isGroup: false, archived: false },
      { id: '628222@s.whatsapp.net', isGroup: false, archived: false },
      { id: '628333@s.whatsapp.net', isGroup: false, archived: false },
      { id: '628444@s.whatsapp.net', isGroup: false, archived: true },
      { id: '120363999@g.us', isGroup: true, archived: false },
      { id: '628555@s.whatsapp.net', isGroup: false, archived: false },
    ],
    messagesByJid: {
      '628111@s.whatsapp.net': [
        { id: 'm1', fromMe: false, text: 'Halo kak, bagaimana cara daftar OSN?', timestamp: now - 120_000 },
      ],
      '628222@s.whatsapp.net': [
        { id: 'm2a', fromMe: false, text: 'Halo', timestamp: now - 300_000 },
        { id: 'm2b', fromMe: true, text: 'Halo Ayah/Bunda!', timestamp: now - 200_000 },
      ],
      '628333@s.whatsapp.net': [
        { id: 'm3a', fromMe: true, text: 'Ini link daftarnya ya', timestamp: now - 300_000 },
        { id: 'm3b', fromMe: false, text: 'oke makasih kak', timestamp: now - 120_000 },
      ],
      '628444@s.whatsapp.net': [
        { id: 'm4', fromMe: false, text: 'Mau daftar', timestamp: now - 120_000 },
      ],
      '120363999@g.us': [
        { id: 'm5', fromMe: false, text: 'Halo semua', timestamp: now - 120_000 },
      ],
      '628555@s.whatsapp.net': [
        { id: 'm6', fromMe: false, text: 'Halo lama sekali', timestamp: now - 72 * 60 * 60_000 },
      ],
    },
    nowMs: now,
  });

  assert.equal(selected.length, 1);
  assert.equal(selected[0].jid, '628111@s.whatsapp.net');
  assert.equal(selected[0].lastMessageId, 'm1');
});

test('Master Knowledge Base v2.1 Modul 01 retrieves Per Siswa Per Mapel pricing, 2x quota per mapel, mandatory NISN, PAUD/TK fallback, E-Sertifikat lock, and refund/objection playbooks', () => {
  const multiMapelCtx = selectRelevantFaqContext(
    'Anak saya ikut 2 mapel Matematika dan Bahasa Indonesia, berapa biaya Tiket Final dan kuota ujiannya?',
  );
  assert.equal(multiMapelCtx.includes('Rp 99.000 PER SISWA PER MAPEL'), true);
  assert.equal(multiMapelCtx.includes('Rp 198.000'), true);
  assert.equal(multiMapelCtx.includes('2x PER SISWA PER MAPEL'), true);
  assert.equal(multiMapelCtx.includes('BCA 555-512-4926 A/N ATMA'), true);

  const nisnPaudCtx = selectRelevantFaqContext(
    'Anak saya masih PAUD/TK belum punya NISN Kemendikbud harus diisi apa sebelum closing?',
  );
  assert.equal(nisnPaudCtx.includes('4–20 karakter'), true);
  assert.equal(nisnPaudCtx.includes('Nomor Induk Siswa'), true);

  const lockedCertCtx = selectRelevantFaqContext(
    'Sudah AKTIF_LUNAS kenapa tombol unduh E-Sertifikat masih terkunci dan predikat tertulis strip?',
  );
  assert.equal(
    lockedCertCtx.includes(
      'Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN).',
    ),
    true,
  );
  assert.equal(lockedCertCtx.includes('OSN Playbook 1 Million Special Free'), true);

  const refundCtx = selectRelevantFaqContext(
    'Kalau sudah bayar Rp 99.000 tapi anak sakit berhalangan ikut ujian apakah bisa refund?',
  );
  assert.equal(refundCtx.includes('TIDAK dapat di-refund'), true);
  assert.equal(refundCtx.includes('+6281234567890'), true);
  assert.equal(refundCtx.includes('421.9/127/DISDIK/2023'), true);
  assert.equal(refundCtx.includes('AHU-051647.AH.01.30.Tahun 2023'), true);
  assert.equal(refundCtx.includes('K9997632'), true);

  // Exam duration privacy guardrail: knowledge base must never inject "20 menit" into AI prompts
  assert.equal(multiMapelCtx.toLowerCase().includes('20 menit'), false);
  assert.equal(nisnPaudCtx.toLowerCase().includes('20 menit'), false);
});

test('Master Knowledge Base v2.1 Modul 02 retrieves Exclusive Puspresnas Rp 199.000/mapel, 7-page document breakdown, psychometric scale A+..C, Anti-Screenshot Shield, and anti-overclaim PPDB rule', () => {
  const docCtx = selectRelevantFaqContext(
    'Apa isi paket Exclusive Dokumen Resmi Puspresnas Rp 199.000 dan skala penilaian psikometri A+ sampai C?',
  );
  assert.equal(docCtx.includes('Rp 199.000 PER SISWA PER MAPEL'), true);
  assert.equal(docCtx.includes('Surat Keterangan & Rekomendasi Kurasi Prestasi dan Portofolio Siswa (2 Halaman)'), true);
  assert.equal(docCtx.includes('Laporan Analisis Hasil & Pemetaan Capaian Akademik Siswa (5 Halaman)'), true);
  assert.equal(docCtx.includes('OSN/{KODE_BABAK}/{KODE_KATEGORI}/2026/{TOKEN}'), true);
  assert.equal(docCtx.includes('Istimewa (A+)'), true);
  assert.equal(docCtx.includes('Sangat Baik (A)'), true);
  assert.equal(docCtx.includes('Kompeten (B+)'), true);
  assert.equal(docCtx.includes('Cukup (B)'), true);
  assert.equal(docCtx.includes('Dasar (C)'), true);

  const shieldCtx = selectRelevantFaqContext(
    'Kenapa tampilan preview tidak ada tombol download dan layar gelap saat mau screenshot? Bisa bayar untuk 2 mapel?',
  );
  assert.equal(shieldCtx.includes('Anti-Screenshot Shield'), true);
  assert.equal(shieldCtx.includes('Forensic Watermark'), true);
  assert.equal(shieldCtx.includes('Rp 398.000'), true);
  assert.equal(shieldCtx.includes('Di Luar Paket Mapel Ini'), true);
  assert.equal(shieldCtx.includes('Dashboard Admin Pusat'), true);

  const ppdbOverclaimCtx = selectRelevantFaqContext(
    'Apakah kalau ambil paket Rp 199.000 dijamin pasti masuk sekolah negeri jalur prestasi dan bisa minta diskon?',
  );
  assert.equal(ppdbOverclaimCtx.includes('JANGAN OVERCLAIM'), true);
  assert.equal(ppdbOverclaimCtx.includes('kewenangan sekolah'), true);
  assert.equal(ppdbOverclaimCtx.includes('WA CS AI TIDAK PERNAH memiliki tombol/link download langsung'), true);

  const rules = createOsnMenuAutomationRules();
  const menu6 = rules.find((r) => r.id === 'osn-menu-6');
  const menu5 = rules.find((r) => r.id === 'osn-menu-5');
  assert.equal(Boolean(menu6?.replyTemplate.includes('Rp 99.000 PER SISWA PER MAPEL')), true);
  assert.equal(Boolean(menu6?.replyTemplate.includes('NISN')), true);
  assert.equal(Boolean(menu5?.replyTemplate.includes('Rp 199.000')), true);
});

test('Master Knowledge Base Modul 03, 04, 05 RAG retrieval covers cek lolos, anti-cheat, sekolah PIC, UU PDP, cetak sertifikat, and never leaks 20 menit', () => {
  const m3 = selectRelevantFaqContext(
    'Bagaimana cara cek data peserta lolos Babak Penyisihan tanpa login dan kenapa tombol E-Sertifikat Final terkunci?',
    5,
  );
  assert.equal(m3.includes('Cek Data Peserta Lolos & Data Juara'), true);
  assert.equal(m3.includes('8 Kolom Publik'), true);
  assert.equal(m3.includes('7 Kolom Sensitif'), true);
  assert.equal(
    m3.includes('Rekapitulasi nilai serta penentuan juara (menunggu pengesahan proses validasi dan kurasi panitia OSN).'),
    true,
  );
  assert.equal(m3.toLowerCase().includes('20 menit'), false);

  const m4 = selectRelevantFaqContext(
    'Kenapa login CBT tidak pakai password atau APK? Dan kalau ada telepon masuk 1x saat ujian apakah langsung diskualifikasi anti-cheat?',
    5,
  );
  assert.equal(m4.toLowerCase().includes('tanpa password'), true);
  assert.equal(m4.toLowerCase().includes('diskualifikasi'), true);
  assert.equal(m4.includes('45 detik'), true);
  assert.equal(m4.toLowerCase().includes('20 menit'), false);

  const m5 = selectRelevantFaqContext(
    'Saya guru pembimbing mau daftar rombongan 30 siswa minta proposal kemitraan, tips cetak E-Sertifikat A4, solusi Google Drive gagal buka di HP, dan UU PDP penghapusan data.',
    5,
  );
  assert.equal(m5.includes('> 20 Siswa'), true);
  assert.equal(m5.includes('Art Carton 230–260 gsm'), true);
  assert.equal(m5.includes('UU No. 27 Tahun 2022'), true);
  assert.equal(m5.includes('OSN/SIM/2026/'), true);
  assert.equal(m5.toLowerCase().includes('20 menit'), false);
});

test('Chat History Learning Engine extracts topics/notes, redacts PII globally, and isolates active contact memory', () => {
  const snapshot = buildChatHistoryLearningSnapshot({
    analyticsRecords: [
      {
        id: 'a1',
        jid: '6281234567891@s.whatsapp.net',
        phoneNumber: '+6281234567891',
        senderName: 'Bunda Rina',
        rawText: 'Halo kak, anak saya tidak bisa login CBT pakai nomor 081234567891 dan email rina@example.com token OSN-882110',
        category: 'kendala_teknis',
        sentiment: 'bingung_frustrasi',
        topicTags: ['login_cbt'],
        timestamp: '2026-12-13T08:00:00.000Z',
      },
      {
        id: 'a2',
        jid: '6281299988877@s.whatsapp.net',
        phoneNumber: '+6281299988877',
        senderName: 'Bunda Sari',
        rawText: 'Bagaimana cara bayar Tiket Final Rp 99.000 dan cek lolos Babak Penyisihan?',
        category: 'pembayaran',
        sentiment: 'netral',
        topicTags: ['tiket_final'],
        timestamp: '2026-12-13T09:00:00.000Z',
      },
    ],
    botMessages: [],
    participantStates: [
      {
        jidOrPhone: '6281234567891',
        namaWali: 'Bunda Rina',
        namaSiswa: 'Aisyah Putri',
        jenjangKelas: 'SD Kelas 5',
        idPeserta: 'OSN-882110',
        phase: 'TROUBLESHOOTING',
        frustrationCount: 1,
        handedOffToAdmin: false,
        lastUpdatedAt: '2026-12-13T08:05:00.000Z',
      },
    ],
    contactLabels: [
      {
        key: '6281234567891',
        phoneDigits: '6281234567891',
        displayPhone: '+6281234567891',
        participantName: 'Aisyah Putri',
        namaSiswa: 'Aisyah Putri',
        bidang: 'Matematika',
        matchedParticipantId: 'OSN-882110',
        labels: ['Sudah Daftar', 'Belum Mengerjakan Babak Simulasi'],
        autoLabels: ['Sudah Daftar'],
        manualLabels: [],
        updatedAt: '2026-12-13T08:05:00.000Z',
      },
    ],
  });

  assert.equal(snapshot.totalMessagesAnalyzed, 2);
  assert.equal(snapshot.totalContactsAnalyzed, 2);
  assert.equal(snapshot.topTopics.length >= 2, true);
  // Global learned prompt block MUST NOT leak PII (phone, email, token)
  assert.equal(snapshot.learnedKnowledgePromptBlock.includes('081234567891'), false);
  assert.equal(snapshot.learnedKnowledgePromptBlock.includes('rina@example.com'), false);
  assert.equal(snapshot.learnedKnowledgePromptBlock.includes('OSN-882110'), false);

  // Per-contact memory returns only that contact's notes
  const memAisyah = buildContactConversationMemoryBlock('+6281234567891', snapshot);
  assert.equal(memAisyah.includes('Aisyah Putri'), true);
  assert.equal(memAisyah.includes('Bunda Rina'), true);
  const memOther = buildContactConversationMemoryBlock('+6281999999999', snapshot);
  assert.equal(memOther, '');
});

test('buildCbtMasterHandoverBundle consolidates system CBT, manual WA, saved formatted contacts, exam results, and chat notes without duplicates', () => {
  const learning = buildChatHistoryLearningSnapshot({
    analyticsRecords: [
      {
        id: 'c1',
        jid: '6281200011122@s.whatsapp.net',
        phoneNumber: '+6281200011122',
        senderName: 'Bunda Maya',
        rawText: 'Anak saya sudah selesai Babak Penyisihan Matematika nilai 95',
        category: 'hasil_ujian',
        sentiment: 'antusias',
        topicTags: ['penyisihan'],
        timestamp: '2026-12-13T10:00:00.000Z',
      },
    ],
    botMessages: [],
    participantStates: [],
  });

  const bundle = buildCbtMasterHandoverBundle({
    targetBaseUrl: 'https://ujiancbt.ai.studio',
    targetAppId: '8a591da2-9b17-45c6-8274-ea1d5f924f88',
    syncedParticipants: [
      {
        idPeserta: 'OSN-100001',
        nomorWa: '081200011122',
        namaSiswa: 'Nadia Kirana',
        namaWali: 'Maya Sari',
        sekolah: 'SDN 01 Menteng',
        jenjangKelas: 'KATEGORI B (SD/MI)',
        bidang: 'Matematika',
        statusPendaftaran: 'Terdaftar',
        statusSimulasi: 'Babak Penyisihan Matematika: Nilai 95 (19B/1S) [Kuota 1/2]',
        statusPembayaran: 'AKTIF_LUNAS',
        simulasiDone: true,
        penyisihanDone: true,
        finalDone: false,
        skorTerakhir: 95,
        sourceAppId: '8a591da2',
        updatedAt: '2026-12-13T10:00:00.000Z',
      },
    ],
    manualWaRegistrations: [
      {
        id: 'mwa-1',
        key: '6281355566677',
        phoneDigits: '6281355566677',
        displayPhone: '+6281355566677',
        namaAnak: 'Rafi Pratama',
        namaWali: 'Dewi Lestari',
        sekolah: 'SMPN 5 Bandung',
        jenjangKelas: 'KATEGORI C (SMP/MTs)',
        mapel: 'IPA',
        alamat: 'Bandung',
        status: 'baru',
        catatan: 'Daftar via WA',
        source: 'wa_auto',
        registeredAt: '2026-12-13T11:00:00.000Z',
        updatedAt: '2026-12-13T11:00:00.000Z',
      },
    ],
    savedOsnContacts: [
      {
        key: '6281200011122',
        phoneDigits: '6281200011122',
        displayPhone: '+6281200011122',
        jid: '6281200011122@s.whatsapp.net',
        idPeserta: 'OSN-100001',
        namaSiswa: 'Nadia Kirana',
        namaWali: 'Maya Sari',
        sekolah: 'SDN 01 Menteng',
        kategori: 'KATEGORI B (SD/MI)',
        mapel: 'Matematika',
        formattedContactName: 'NADIA KIRANA - SDN 01 MENTENG - BUNDA "MAYA SARI" - KATEGORI B (SD/MI) - MATEMATIKA',
        contactType: 'registered',
        syncedToWa: true,
        waSyncedAt: '2026-12-13T10:05:00.000Z',
        updatedAt: '2026-12-13T10:05:00.000Z',
      },
      {
        key: '6281499900011',
        phoneDigits: '6281499900011',
        displayPhone: '+6281499900011',
        jid: '6281499900011@s.whatsapp.net',
        idPeserta: 'OSN-200002',
        namaSiswa: 'Fajar Hakim',
        namaWali: 'Rini Wati',
        sekolah: 'SDIT Al Azhar',
        kategori: 'KATEGORI B (SD/MI)',
        mapel: 'Bahasa Inggris',
        formattedContactName: 'FAJAR HAKIM - SDIT AL AZHAR - BUNDA "RINI WATI" - KATEGORI B (SD/MI) - BAHASA INGGRIS',
        contactType: 'registered',
        syncedToWa: true,
        waSyncedAt: '2026-12-13T10:15:00.000Z',
        updatedAt: '2026-12-13T10:15:00.000Z',
      },
      {
        key: '6281500000001',
        phoneDigits: '6281500000001',
        displayPhone: '+6281500000001',
        jid: '6281500000001@s.whatsapp.net',
        idPeserta: '',
        namaSiswa: 'Lead Baru',
        namaWali: '-',
        sekolah: '-',
        kategori: '-',
        mapel: '-',
        formattedContactName: 'Lead 13/12/26 10:00',
        contactType: 'lead',
        syncedToWa: false,
        waSyncedAt: null,
        updatedAt: '2026-12-13T10:00:00.000Z',
      },
    ],
    dbScores: [],
    contactLabels: [],
    chatLearning: learning,
  });

  // 1 system + 1 manual + 1 extra saved registered (excluding Lead & deduplicating Nadia) = 3
  assert.equal(bundle.summary.totalRegisteredAll, 3);
  assert.equal(bundle.summary.totalRegisteredSystem, 1);
  assert.equal(bundle.summary.totalRegisteredManualWa, 1);
  assert.equal(bundle.summary.totalSavedFormattedContacts, 2);
  assert.equal(bundle.summary.totalExamResults, 1);
  assert.equal(bundle.summary.totalLolosPenyisihan, 1);
  assert.equal(bundle.examResults[0].nilaiAkhir, 95);
  assert.equal(bundle.examResults[0].benar, 19);
  assert.equal(bundle.examResults[0].salah, 1);
  assert.equal(bundle.examResults[0].gradeAkademik.includes('A+'), true);
  assert.equal(bundle.examResults[0].rekomendasiPredikat.includes('JUARA 1'), true);
  assert.equal(bundle.chatHistoryNotes.length, 1);
});

test('buildCbtMasterHandoverBundle splits multi-round pipe-separated statusSimulasi into distinct accurate exam records', () => {
  const emptyLearning = buildChatHistoryLearningSnapshot({
    analyticsRecords: [],
    botMessages: [],
    participantStates: [],
  });

  const bundle = buildCbtMasterHandoverBundle({
    targetBaseUrl: 'https://ujiancbt.ai.studio',
    targetAppId: '8a591da2-9b17-45c6-8274-ea1d5f924f88',
    syncedParticipants: [
      {
        idPeserta: 'OSN-300001',
        nomorWa: '081233344455',
        namaSiswa: 'Kaltsum Vignaradiata',
        namaWali: 'Bunda Kaltsum',
        sekolah: 'SDN 02 Makassar',
        jenjangKelas: 'KATEGORI B (SD/MI)',
        bidang: 'Matematika',
        statusPendaftaran: 'Terdaftar',
        statusSimulasi:
          'Babak Penyisihan · Matematika · Nilai 35 · (7B/13S) | Simulasi Ujian · Matematika · Nilai 90 · (18B/2S)',
        statusPembayaran: 'TERKUNCI',
        simulasiDone: true,
        penyisihanDone: true,
        finalDone: false,
        skorTerakhir: 90,
        sourceAppId: '8a591da2',
        updatedAt: '2026-12-13T12:00:00.000Z',
      },
    ],
    manualWaRegistrations: [],
    savedOsnContacts: [],
    dbScores: [],
    contactLabels: [],
    chatLearning: emptyLearning,
  });

  assert.equal(bundle.examResults.length, 2);
  const sim = bundle.examResults.find((r) => r.babak === 'Simulasi')!;
  const pen = bundle.examResults.find((r) => r.babak === 'Penyisihan')!;
  assert.ok(sim);
  assert.ok(pen);
  assert.equal(sim.nilaiAkhir, 90);
  assert.equal(sim.benar, 18);
  assert.equal(sim.salah, 2);
  assert.equal(pen.nilaiAkhir, 35);
  assert.equal(pen.benar, 7);
  assert.equal(pen.salah, 13);
  assert.equal(pen.statusKelulusan, 'GAGAL LOLOS (NILAI < 70)');
});
















