import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {computeAutoLabelsForContact, computeTextSimilarity} from './osn-logic';
import type {SyncedParticipantRecord} from './osn-models';
import {
  DEFAULT_OLYMPIAD_SCHEDULE,
  FINAL_TICKET_GATEKEEPING_FORM_URL,
  buildOfficialOlympiadScheduleSummary,
  buildUniqueFinalistClosingMessage,
  evaluateFinalistClosingFollowUp,
  formatOlympiadDateTimeCompact,
  formatOlympiadDateTimeIndonesian,
  hasParticipantClosedFinalTicket,
  hasParticipantCompletedFinalRound,
  isParticipantPassedPenyisihan,
  normalizeOlympiadDateTimeInput,
  normalizeOlympiadScheduleConfig,
  resolveGeminiReasoningPlan,
  shouldBypassTemplateForGeminiAi,
} from './osn-schedule-and-finalist';

function makeParticipant(
  overrides: Partial<SyncedParticipantRecord> = {},
): SyncedParticipantRecord {
  return {
    idPeserta: 'OSN-2026-101',
    namaSiswa: 'Aisyah Putri Ramadhani',
    namaWali: 'Bunda Rina',
    nomorWa: '6281234567891',
    jenjangKelas: 'KATEGORI B (SD/MI)',
    sekolah: 'SDN 01 Harapan Bangsa',
    bidang: 'Matematika',
    statusPendaftaran: 'Terdaftar Valid',
    statusSimulasi: 'Sudah Mengerjakan Babak Penyisihan (LOLOS)',
    statusPembayaran: 'Belum Closing Final (TERKUNCI)',
    skorTerakhir: 86,
    penyisihanDone: true,
    finalDone: false,
    sourceAppId: 'test-app',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('Olympiad Schedule Configuration & AI Synchronization', () => {
  it('normalizes ISO and Indonesian DD/MM/YYYY HH.mm schedule inputs cleanly', () => {
    assert.equal(
      normalizeOlympiadDateTimeInput('01/12/2026 00.00', DEFAULT_OLYMPIAD_SCHEDULE.penyisihanStart),
      '2026-12-01T00:00',
    );
    assert.equal(
      normalizeOlympiadDateTimeInput('24/12/2026 23.59', DEFAULT_OLYMPIAD_SCHEDULE.penyisihanEnd),
      '2026-12-24T23:59',
    );
    assert.equal(
      normalizeOlympiadDateTimeInput('2026-12-28T23:59', DEFAULT_OLYMPIAD_SCHEDULE.finalEnd),
      '2026-12-28T23:59',
    );
  });

  it('formats compact and Indonesian readable dates accurately', () => {
    assert.equal(formatOlympiadDateTimeCompact('2026-12-01T00:00'), '01/12/2026 00.00');
    assert.equal(formatOlympiadDateTimeCompact('2026-12-28T23:59'), '28/12/2026 23.59');
    assert.equal(
      formatOlympiadDateTimeIndonesian('2026-12-25T00:00'),
      '25 Desember 2026 pukul 00.00 WIB',
    );
  });

  it('prioritizes admin-configured Olympiad schedule over CBT info items', () => {
    const customSchedule = normalizeOlympiadScheduleConfig({
      penyisihanStart: '2026-12-05T08:00',
      penyisihanEnd: '2026-12-20T22:00',
      finalStart: '2026-12-26T09:00',
      finalEnd: '2026-12-29T21:30',
    });

    const summary = buildOfficialOlympiadScheduleSummary(customSchedule, [
      {
        id: 'cbt-old',
        judul: 'Jadwal Lama',
        kategori: 'jadwal',
        konten: 'Penyisihan 1 November 2026, Final 10 November 2026',
        updatedAt: '2026-11-01T00:00:00.000Z',
      },
    ]);

    assert.equal(summary.hasSyncedDates, true);
    assert.equal(summary.isAdminConfigured, true);
    assert.equal(summary.source, 'admin_setting');
    assert.match(summary.penyisihanWindow, /05\/12\/2026 08\.00/);
    assert.match(summary.penyisihanWindow, /20\/12\/2026 22\.00/);
    assert.match(summary.finalWindow, /26\/12\/2026 09\.00/);
    assert.match(summary.finalWindow, /29\/12\/2026 21\.30/);
    assert.match(summary.formattedReply, /5 Desember 2026 pukul 08\.00 WIB/);
    assert.match(summary.formattedReply, /29 Desember 2026 pukul 21\.30 WIB/);
    assert.equal(summary.formattedBlock, summary.formattedReply);
  });
});

describe('Finalist Closing Follow-Up Eligibility, Anti-Spam Uniqueness & Auto-Labels', () => {
  it('detects participants who passed Babak Penyisihan and transitions when closed/completed Final', () => {
    const passedNotClosed = makeParticipant({skorTerakhir: 84, penyisihanDone: true});
    assert.equal(isParticipantPassedPenyisihan(passedNotClosed), true);
    assert.equal(hasParticipantClosedFinalTicket(passedNotClosed), false);
    assert.equal(hasParticipantCompletedFinalRound(passedNotClosed), false);

    const lowScore = makeParticipant({
      skorTerakhir: 55,
      statusSimulasi: 'Sudah Mengerjakan Penyisihan',
      statusPendaftaran: 'Terdaftar Valid',
    });
    assert.equal(isParticipantPassedPenyisihan(lowScore), false);

    const closedFinal = makeParticipant({statusPembayaran: 'AKTIF_LUNAS'});
    assert.equal(hasParticipantClosedFinalTicket(closedFinal), true);

    const completedFinal = makeParticipant({
      statusPembayaran: 'AKTIF_LUNAS',
      finalDone: true,
      statusSimulasi: 'Sudah Mengerjakan Babak Final',
    });
    assert.equal(hasParticipantCompletedFinalRound(completedFinal), true);
  });

  it('evaluates follow-up due timing and stops immediately once closed or completed Final', () => {
    const nowMs = Date.parse('2026-12-15T12:00:00.000Z');
    const dueEval = evaluateFinalistClosingFollowUp({
      enabled: true,
      status: 'active',
      step: 0,
      eligibleSinceMs: nowMs - 20 * 60_000,
      lastFollowUpAtMs: null,
      hasClosedFinal: false,
      hasCompletedFinal: false,
      nowMs,
      delaysMinutes: [10, 720, 2160],
    });
    assert.equal(dueEval.shouldSend, true);
    assert.equal(dueEval.shouldSendNow, true);
    assert.equal(dueEval.nextStep, 1);
    assert.equal(dueEval.nextStepToSend, 1);

    const closedEval = evaluateFinalistClosingFollowUp({
      enabled: true,
      status: 'active',
      step: 1,
      eligibleSinceMs: nowMs - 2000 * 60_000,
      lastFollowUpAtMs: nowMs - 1000 * 60_000,
      hasClosedFinal: true,
      hasCompletedFinal: false,
      nowMs,
    });
    assert.equal(closedEval.shouldSend, false);
    assert.equal(closedEval.nextStatus, 'closed_final');

    const completedEval = evaluateFinalistClosingFollowUp({
      enabled: true,
      status: 'active',
      step: 1,
      eligibleSinceMs: nowMs - 2000 * 60_000,
      lastFollowUpAtMs: nowMs - 1000 * 60_000,
      hasClosedFinal: true,
      hasCompletedFinal: true,
      nowMs,
    });
    assert.equal(completedEval.shouldSend, false);
    assert.equal(completedEval.nextStatus, 'completed_final');
  });

  it('automatically assigns Sudah Closing Final and Sudah Mengerjakan Babak Final labels', () => {
    const closedParticipant = makeParticipant({
      statusPembayaran: 'AKTIF_LUNAS',
      finalDone: false,
    });
    const labelsClosed = computeAutoLabelsForContact({
      participant: closedParticipant,
      messages: [],
    });
    assert.ok(labelsClosed.autoLabels.includes('Sudah Closing Final'));
    assert.ok(!labelsClosed.autoLabels.includes('Sudah Mengerjakan Babak Final'));

    const finishedFinalParticipant = makeParticipant({
      statusPembayaran: 'AKTIF_LUNAS',
      finalDone: true,
      statusSimulasi: 'Sudah Mengerjakan Babak Final',
    });
    const labelsFinished = computeAutoLabelsForContact({
      participant: finishedFinalParticipant,
      messages: [],
    });
    assert.ok(labelsFinished.autoLabels.includes('Sudah Closing Final'));
    assert.ok(labelsFinished.autoLabels.includes('Sudah Mengerjakan Babak Final'));
  });

  it('generates unique motivational messages with official form URL, BCA account, winner benefits, and live Final schedule', () => {
    const p1 = makeParticipant({
      idPeserta: 'OSN-2026-101',
      namaSiswa: 'Aisyah Putri Ramadhani',
      bidang: 'Matematika',
      nomorWa: '6281234567891',
      skorTerakhir: 90,
    });
    const p2 = makeParticipant({
      idPeserta: 'OSN-2026-202',
      namaSiswa: 'Bima Pratama',
      bidang: 'IPA',
      nomorWa: '6281299887766',
      skorTerakhir: 82,
    });

    const customSchedule = normalizeOlympiadScheduleConfig({
      penyisihanStart: '2026-12-01T00:00',
      penyisihanEnd: '2026-12-24T23:59',
      finalStart: '2026-12-25T00:00',
      finalEnd: '2026-12-28T23:59',
    });

    const msg1 = buildUniqueFinalistClosingMessage({
      participant: p1,
      step: 1,
      schedule: customSchedule,
      formUrl: FINAL_TICKET_GATEKEEPING_FORM_URL,
      variantOffset: 0,
    });
    const msg2 = buildUniqueFinalistClosingMessage({
      participant: p2,
      step: 1,
      schedule: customSchedule,
      formUrl: FINAL_TICKET_GATEKEEPING_FORM_URL,
      variantOffset: 3,
    });
    const msg1Step2 = buildUniqueFinalistClosingMessage({
      participant: p1,
      step: 2,
      schedule: customSchedule,
      formUrl: FINAL_TICKET_GATEKEEPING_FORM_URL,
      variantOffset: 5,
    });

    for (const msg of [msg1, msg2, msg1Step2]) {
      assert.ok(msg.includes(FINAL_TICKET_GATEKEEPING_FORM_URL));
      assert.ok(msg.includes('555-512-4926'));
      assert.ok(msg.includes('99.000'));
      assert.match(msg, /Juara 1, Juara 2, dan Juara 3 Nasional/i);
      assert.match(msg, /Piala|Trophy|Medali/i);
      assert.match(msg, /E-Sertifikat/i);
      assert.match(msg, /Playbook/i);
      assert.match(msg, /Bank Soal/i);
      assert.match(msg, /25 Desember 2026/);
    }

    assert.notEqual(msg1, msg2);
    assert.notEqual(msg1, msg1Step2);
    assert.ok(
      computeTextSimilarity(msg1, msg2) < 0.85,
      'Messages across different finalists must stay meaningfully varied to avoid spam detection',
    );
  });
});

describe('Gemini 4 Hydrogen Adaptive Reasoning & Template Bypass Routing', () => {
  it('keeps short exact menu triggers on fast template path', () => {
    assert.equal(shouldBypassTemplateForGeminiAi({text: '1', hasImage: false}).bypassTemplate, false);
    assert.equal(shouldBypassTemplateForGeminiAi({text: 'menu', hasImage: false}).bypassTemplate, false);
    assert.equal(shouldBypassTemplateForGeminiAi({text: 'halo', hasImage: false}).bypassTemplate, false);
  });

  it('bypasses rigid keyword templates for nuanced, multi-question, or complex customer queries', () => {
    assert.equal(
      shouldBypassTemplateForGeminiAi({
        text: 'Kak anak saya ikut 2 mapel Matematika dan IPA tapi baru mau aktifkan 1 mapel dulu buat final, apakah yang satunya hangus dan bagaimana cara isi NISN karena TK belum punya?',
        hasImage: false,
      }).bypassTemplate,
      true,
    );
    assert.equal(
      shouldBypassTemplateForGeminiAi({
        text: 'Sudah transfer 99 ribu ke BCA ATMA tapi status masih terkunci padahal nama pengirim beda dengan nama anak, mohon dibantu cek',
        hasImage: false,
      }).bypassTemplate,
      true,
    );
    assert.equal(
      shouldBypassTemplateForGeminiAi({
        text: 'Ini bukti transfernya kak',
        hasImage: true,
      }).bypassTemplate,
      true,
    );
  });

  it('selects Gemini 4 Hydrogen with MEDIUM or HIGH thinking depth based on complexity', () => {
    const mediumPlan = resolveGeminiReasoningPlan({
      text: 'Apakah sertifikat OSN 2026 bisa digunakan untuk pendaftaran PPDB jalur prestasi?',
      configuredThinkingLevel: 'LOW',
    });
    assert.equal(mediumPlan.model, 'gemini-4-hydrogen');
    assert.equal(mediumPlan.thinkingLevel, 'MEDIUM');
    assert.equal(mediumPlan.interactionThinkingLevel, 'medium');

    const highPlan = resolveGeminiReasoningPlan({
      text: 'Anak saya 2 orang ikut masing-masing 2 mapel, kalau ambil tiket final dan dokumen exclusive puspresnas berapa total biayanya? Kenapa preview tidak bisa di screenshot dan status sertifikat masih terkunci?',
      configuredThinkingLevel: 'MEDIUM',
      bypassedTemplate: true,
    });
    assert.equal(highPlan.model, 'gemini-4-hydrogen');
    assert.equal(highPlan.thinkingLevel, 'HIGH');
    assert.equal(highPlan.interactionThinkingLevel, 'high');
  });
});
