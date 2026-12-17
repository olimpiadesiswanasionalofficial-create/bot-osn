import PDFDocument from 'pdfkit';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CbtMasterHandoverBundle } from '../app/core/osn-models';

const NAVY = '#0F294A';
const GOLD = '#C9972C';
const EMERALD = '#0F766E';
const RED = '#B91C1C';
const SLATE_DARK = '#1E293B';
const SLATE_MED = '#475569';
const SLATE_LIGHT = '#94A3B8';
const BG_SOFT = '#F8FAFC';
const BORDER = '#CBD5E1';

function safeText(val: unknown, fallback = '-'): string {
  const raw = String(val ?? '');
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += raw[i];
    } else {
      out += ' ';
    }
  }
  const s = out.replace(/\s+/g, ' ').trim();
  return s || fallback;
}

function formatDateId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return safeText(iso);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }).format(new Date(ms)) + ' WIB';
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export async function generateCbtMasterExportPdfBuffer(
  bundle: CbtMasterHandoverBundle,
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 54, bottom: 48, left: 36, right: 36 },
      bufferPages: true,
      info: {
        Title: `Rekap Super Detail Peserta & Ujian OSN 2026 - Export ${bundle.targetAppName}`,
        Author: 'LKP Prestasi Nusantara - ATMA OSN 2026 Command Center',
        Subject: `Export Master Data Peserta Terdaftar, Kontak Terformat, Hasil Ujian & History Percakapan untuk ${bundle.targetAppName}`,
        Keywords: 'OSN 2026, ATMA, DASHBOARD LOGIN CBT OSN, Puspresnas, Rekap Peserta, Hasil Ujian',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const leftX = doc.page.margins.left;

    const ensureSpace = (neededHeight: number) => {
      const bottomLimit = doc.page.height - doc.page.margins.bottom - 14;
      if (doc.y + neededHeight > bottomLimit) {
        doc.addPage();
      }
    };

    const drawSectionBanner = (babLabel: string, title: string, subtitle: string) => {
      ensureSpace(64);
      const y = doc.y;
      doc.save();
      doc.roundedRect(leftX, y, pageWidth, 46, 5).fill(NAVY);
      doc.rect(leftX, y, 5, 46).fill(GOLD);
      doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(8).text(babLabel.toUpperCase(), leftX + 14, y + 7);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(12).text(safeText(title), leftX + 14, y + 17, {
        width: pageWidth - 24,
      });
      doc.fillColor('#CBD5E1').font('Helvetica').fontSize(7.5).text(safeText(subtitle), leftX + 14, y + 32, {
        width: pageWidth - 24,
      });
      doc.restore();
      doc.y = y + 54;
    };

    const drawKpiRow = (cards: { label: string; value: string; sub: string; accent: string }[]) => {
      ensureSpace(66);
      const gap = 8;
      const cardW = (pageWidth - gap * (cards.length - 1)) / cards.length;
      const y = doc.y;
      cards.forEach((c, idx) => {
        const x = leftX + idx * (cardW + gap);
        doc.save();
        doc.roundedRect(x, y, cardW, 56, 4).fill(BG_SOFT).strokeColor(BORDER).lineWidth(0.7).stroke();
        doc.rect(x, y, cardW, 3.5).fill(c.accent);
        doc.fillColor(SLATE_MED).font('Helvetica-Bold').fontSize(7).text(safeText(c.label), x + 8, y + 9, {
          width: cardW - 16,
        });
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(15).text(safeText(c.value), x + 8, y + 21, {
          width: cardW - 16,
        });
        doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6.5).text(safeText(c.sub), x + 8, y + 41, {
          width: cardW - 16,
        });
        doc.restore();
      });
      doc.y = y + 64;
    };

    // ==================== COVER / HEADER BLOCK ====================
    const coverY = doc.y;
    doc.save();
    doc.roundedRect(leftX, coverY, pageWidth, 108, 6).fill(NAVY);
    doc.rect(leftX, coverY + 104, pageWidth, 4).fill(GOLD);
    doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(8.5).text(
      'DOKUMEN EXPORT MASTER RESMI - ATMA OSN 2026 (TERKURASI PUSPRESNAS)',
      leftX + 16,
      coverY + 12,
    );
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(15.5).text(
      'REKAP SUPER DETAIL PESERTA TERDAFTAR, KONTAK TERFORMAT, HASIL UJIAN & RIWAYAT PERCAKAPAN',
      leftX + 16,
      coverY + 26,
      { width: pageWidth - 32 },
    );
    doc.fillColor('#E2E8F0').font('Helvetica').fontSize(8.5).text(
      `Ditujukan Untuk Export & Handover Data Ke Aplikasi: ${bundle.targetAppName} (${bundle.targetBaseUrl})`,
      leftX + 16,
      coverY + 64,
      { width: pageWidth - 32 },
    );
    doc.fillColor('#94A3B8').font('Helvetica').fontSize(7.5).text(
      `Penyelenggara: LKP Prestasi Nusantara | Izin Kemendikbudristek No. 421.9/127/DISDIK/2023 | SK Kemenkumham AHU-051647.AH.01.30.Tahun 2023 | NPSN: K9997632`,
      leftX + 16,
      coverY + 78,
      { width: pageWidth - 32 },
    );
    doc.fillColor('#CBD5E1').font('Helvetica-Bold').fontSize(7.5).text(
      `Kode Dokumen: ${bundle.documentCode}  |  Target App ID: ${bundle.targetAppId}  |  Dicetak: ${formatDateId(bundle.generatedAt)}`,
      leftX + 16,
      coverY + 91,
      { width: pageWidth - 32 },
    );
    doc.restore();
    doc.y = coverY + 118;

    // ==================== BAB 1: RINGKASAN EKSEKUTIF ====================
    drawSectionBanner(
      'BAB 1 - RINGKASAN EKSEKUTIF',
      'Statistik Terkonsolidasi Master Data Export DASHBOARD LOGIN CBT OSN',
      'Seluruh data ditarik langsung secara valid dari sistem CBT, daftar manual WA, buku kontak terformat, rekap nilai ujian, & riwayat chat WA.',
    );

    const s = bundle.summary;
    drawKpiRow([
      {
        label: 'TOTAL PESERTA TERDAFTAR',
        value: String(s.totalRegisteredAll),
        sub: `Sistem CBT: ${s.totalRegisteredSystem} | Manual WA: ${s.totalRegisteredManualWa}`,
        accent: NAVY,
      },
      {
        label: 'KONTAK TERFORMAT RESMI',
        value: String(s.totalSavedFormattedContacts),
        sub: `Tersinkron WA: ${s.totalSavedContactsSyncedToWa} kontak`,
        accent: EMERALD,
      },
      {
        label: 'TOTAL REKAP HASIL UJIAN',
        value: String(s.totalExamResults),
        sub: `Peserta unik: ${s.totalExamParticipantsUnique} | Lolos >=70: ${s.totalLolosPenyisihan}`,
        accent: GOLD,
      },
    ]);

    drawKpiRow([
      {
        label: 'PROGRES BABAK UJIAN',
        value: `Sim ${s.totalSimulasiDone} / Pen ${s.totalPenyisihanDone}`,
        sub: `Final: ${s.totalFinalDone} | Nilai <70: ${s.totalGagalLolosPenyisihan}`,
        accent: EMERALD,
      },
      {
        label: 'HISTORY PERCAKAPAN WA',
        value: String(s.totalChatHistoryMessages),
        sub: `Dari ${s.totalChatHistoryContacts} kontak tercatat`,
        accent: NAVY,
      },
      {
        label: 'WAWASAN WA CS AI',
        value: `${s.totalLearnedTopics} Topik`,
        sub: `Komplain/kendala dipelajari: ${bundle.chatLearning.totalComplaintOrFrictionCount}`,
        accent: GOLD,
      },
    ]);

    // Handover status box
    ensureSpace(50);
    const hoY = doc.y;
    doc.save();
    doc.roundedRect(leftX, hoY, pageWidth, 38, 4).fill('#EFF6FF').strokeColor('#93C5FD').lineWidth(0.7).stroke();
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8).text(
      `STATUS PENYERAHAN DATA KE ${bundle.targetAppName} (${bundle.targetBaseUrl}):`,
      leftX + 10,
      hoY + 7,
    );
    const hoText = bundle.lastHandoverResult
      ? `${bundle.lastHandoverResult.pushedLive ? 'TERKIRIM LIVE' : 'SIAP IMPOR / EXPORT LENGKAP'} (${formatDateId(bundle.lastHandoverResult.attemptedAt)}) - ${safeText(bundle.lastHandoverResult.message)}`
      : `Paket data lengkap (${s.totalRegisteredAll} peserta terdaftar, ${s.totalSavedFormattedContacts} kontak terformat, ${s.totalExamResults} hasil ujian, ${s.totalChatHistoryContacts} catatan chat) siap diserahkan via tombol Handover / API JSON / PDF ini.`;
    doc.fillColor(SLATE_DARK).font('Helvetica').fontSize(7.5).text(hoText, leftX + 10, hoY + 19, {
      width: pageWidth - 20,
    });
    doc.restore();
    doc.y = hoY + 46;

    // ==================== BAB 2: SEMUA PESERTA TERDAFTAR (SISTEM + MANUAL WA) ====================
    drawSectionBanner(
      'BAB 2 - DATA PESERTA TERDAFTAR (SISTEM CBT + MANUAL WA)',
      `Daftar Super Rinci Semua Peserta Terdaftar (${bundle.registeredParticipants.length} Peserta)`,
      'Mencakup seluruh peserta terdaftar melalui sistem portal CBT, pendaftaran manual melalui format chat WhatsApp, dan kontak terformat resmi.',
    );

    if (bundle.registeredParticipants.length === 0) {
      doc.fillColor(SLATE_MED).font('Helvetica').fontSize(9).text('Belum ada data peserta terdaftar.', leftX, doc.y);
      doc.moveDown(1);
    } else {
      bundle.registeredParticipants.forEach((p, idx) => {
        ensureSpace(78);
        const y = doc.y;
        const sourceBadge =
          p.registrationSource === 'sistem_cbt'
            ? 'SISTEM CBT'
            : p.registrationSource === 'manual_wa'
              ? 'DAFTAR MANUAL WA'
              : 'KONTAK TERFORMAT';
        const badgeColor =
          p.registrationSource === 'sistem_cbt'
            ? EMERALD
            : p.registrationSource === 'manual_wa'
              ? GOLD
              : NAVY;

        doc.save();
        doc.roundedRect(leftX, y, pageWidth, 72, 4).fill(idx % 2 === 0 ? '#FFFFFF' : BG_SOFT).strokeColor(BORDER).lineWidth(0.6).stroke();
        doc.rect(leftX, y, 4, 72).fill(badgeColor);

        // Header line
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.5).text(
          `${idx + 1}. ${safeText(p.namaSiswa)}  [${safeText(p.idPeserta)}]`,
          leftX + 10,
          y + 6,
          { width: pageWidth - 130 },
        );
        doc.fillColor(badgeColor).font('Helvetica-Bold').fontSize(7).text(sourceBadge, leftX + pageWidth - 114, y + 6, {
          width: 106,
          align: 'right',
        });

        // Row 2: Identity & School
        doc.fillColor(SLATE_DARK).font('Helvetica').fontSize(7.3).text(
          `Wali: ${safeText(p.namaWali)} | No. WA: ${safeText(p.nomorWa)} | Email: ${safeText(p.email)} | Sekolah: ${safeText(p.sekolah)}`,
          leftX + 10,
          y + 18,
          { width: pageWidth - 18 },
        );

        // Row 3: Category, Mapel, Ticket & Exam status
        const examFlags = [
          `Simulasi: ${p.simulasiDone ? 'Sudah' : 'Belum'}`,
          `Penyisihan: ${p.penyisihanDone ? 'Sudah' : 'Belum'}`,
          `Final: ${p.finalDone ? 'Sudah' : 'Belum'}`,
          p.skorTerakhir !== null ? `Nilai Terakhir: ${p.skorTerakhir} (${p.statusKelulusan})` : 'Nilai: Belum Ujian',
        ].join(' | ');
        doc.fillColor(SLATE_DARK).font('Helvetica-Bold').fontSize(7.1).text(
          `Jenjang: ${safeText(p.jenjangKelas)} | Mapel: ${safeText(p.mapel)} | Tiket: ${safeText(p.statusTiketFinal)}`,
          leftX + 10,
          y + 29,
          { width: pageWidth - 18 },
        );
        doc.fillColor(SLATE_MED).font('Helvetica').fontSize(7).text(safeText(examFlags), leftX + 10, y + 39, {
          width: pageWidth - 18,
        });

        // Row 4: Formatted Contact Name & Labels / Notes
        doc.fillColor(NAVY).font('Helvetica').fontSize(6.7).text(
          `Format Kontak Resmi: ${safeText(p.formattedContactName)}`,
          leftX + 10,
          y + 49,
          { width: pageWidth - 18 },
        );
        const labelStr = p.waLabels.length > 0 ? p.waLabels.join(', ') : '-';
        doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6.6).text(
          `Label WA: ${safeText(labelStr)} | Catatan: ${safeText(p.catatan)} | Update: ${formatDateId(p.updatedAt)}`,
          leftX + 10,
          y + 59,
          { width: pageWidth - 18 },
        );
        doc.restore();
        doc.y = y + 76;
      });
    }

    // ==================== BAB 3: KONTAK TERSIMPAN BERFORMAT RESMI PESERTA TERDAFTAR ====================
    doc.addPage();
    drawSectionBanner(
      'BAB 3 - KONTAK TERSIMPAN FORMAT RESMI PESERTA TERDAFTAR',
      `Daftar Lengkap Kontak Tersimpan Terformat (${bundle.savedFormattedContacts.length} Kontak Peserta)`,
      'Format baku wajib: NAMA PESERTA - NAMA SEKOLAH - BUNDA "NAMA WALI" - KATEGORI - MAPEL (siap sinkron ke DASHBOARD LOGIN CBT OSN).',
    );

    if (bundle.savedFormattedContacts.length === 0) {
      doc.fillColor(SLATE_MED).font('Helvetica').fontSize(9).text('Belum ada kontak terformat peserta terdaftar.', leftX, doc.y);
      doc.moveDown(1);
    } else {
      // Table header
      const drawContactsHeader = () => {
        ensureSpace(24);
        const y = doc.y;
        doc.save();
        doc.rect(leftX, y, pageWidth, 18).fill(NAVY);
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7);
        doc.text('NO', leftX + 4, y + 5, { width: 20 });
        doc.text('ID / NO WA', leftX + 26, y + 5, { width: 92 });
        doc.text('NAMA KONTAK TERSIMPAN (FORMAT RESMI PESERTA TERDAFTAR)', leftX + 120, y + 5, { width: 320 });
        doc.text('STATUS SYNC WA', leftX + 444, y + 5, { width: 76 });
        doc.restore();
        doc.y = y + 20;
      };

      drawContactsHeader();
      bundle.savedFormattedContacts.forEach((c, idx) => {
        const nameText = safeText(c.formattedContactName);
        const rowH = nameText.length > 95 ? 30 : 22;
        if (doc.y + rowH > doc.page.height - doc.page.margins.bottom - 14) {
          doc.addPage();
          drawContactsHeader();
        }
        const y = doc.y;
        doc.save();
        doc.rect(leftX, y, pageWidth, rowH).fill(idx % 2 === 0 ? '#FFFFFF' : BG_SOFT).strokeColor(BORDER).lineWidth(0.4).stroke();
        doc.fillColor(SLATE_DARK).font('Helvetica-Bold').fontSize(7).text(String(idx + 1), leftX + 4, y + 5, { width: 20 });
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(6.7).text(safeText(c.idPeserta), leftX + 26, y + 4, { width: 92 });
        doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6.5).text(safeText(c.displayPhone || c.phoneDigits), leftX + 26, y + 12, { width: 92 });
        doc.fillColor(SLATE_DARK).font('Helvetica').fontSize(6.8).text(nameText, leftX + 120, y + 4, { width: 320 });
        doc.fillColor(c.syncedToWa ? EMERALD : GOLD).font('Helvetica-Bold').fontSize(6.7).text(
          c.syncedToWa ? 'TERSINKRON WA' : 'TERSIMPAN OSN',
          leftX + 444,
          y + 6,
          { width: 76 },
        );
        doc.restore();
        doc.y = y + rowH;
      });
    }

    // ==================== BAB 4: SEMUA PESERTA YANG SUDAH MENGERJAKAN UJIAN & HASIL NILAI ====================
    doc.addPage();
    drawSectionBanner(
      'BAB 4 - REKAP LENGKAP HASIL UJIAN PESERTA (NILAI, MAPEL, BABAK & PREDIKAT)',
      `Seluruh Peserta yang Sudah Mengerjakan Ujian (${bundle.examResults.length} Rekaman Hasil Ujian)`,
      'Mencatat nilai akhir (0-100), rincian benar/salah, mapel, kategori, babak, status kelulusan (>=70 LOLOS), grade psikometri & rekomendasi predikat.',
    );

    if (bundle.examResults.length === 0) {
      doc.fillColor(SLATE_MED).font('Helvetica').fontSize(9).text('Belum ada data hasil ujian tercatat.', leftX, doc.y);
      doc.moveDown(1);
    } else {
      bundle.examResults.forEach((er, idx) => {
        ensureSpace(64);
        const y = doc.y;
        const isPass = er.nilaiAkhir >= 70;
        const statusAccent = isPass ? EMERALD : RED;

        doc.save();
        doc.roundedRect(leftX, y, pageWidth, 58, 4).fill(idx % 2 === 0 ? '#FFFFFF' : BG_SOFT).strokeColor(BORDER).lineWidth(0.6).stroke();
        doc.rect(leftX, y, 4, 58).fill(statusAccent);

        // Score pill on right
        doc.roundedRect(leftX + pageWidth - 94, y + 7, 86, 44, 4).fill(isPass ? '#ECFDF5' : '#FEF2F2').strokeColor(statusAccent).lineWidth(0.6).stroke();
        doc.fillColor(statusAccent).font('Helvetica-Bold').fontSize(15).text(String(er.nilaiAkhir), leftX + pageWidth - 94, y + 11, {
          width: 86,
          align: 'center',
        });
        doc.fillColor(statusAccent).font('Helvetica-Bold').fontSize(6.3).text(
          isPass ? 'LOLOS (>= 70)' : 'BELUM LOLOS (< 70)',
          leftX + pageWidth - 94,
          y + 29,
          { width: 86, align: 'center' },
        );
        doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6).text(
          er.benar !== null && er.salah !== null ? `${er.benar} Benar / ${er.salah} Salah` : 'Skor Sistem',
          leftX + pageWidth - 94,
          y + 39,
          { width: 86, align: 'center' },
        );

        const contentW = pageWidth - 110;
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(8.5).text(
          `${idx + 1}. ${safeText(er.namaSiswa)}  [${safeText(er.idPeserta)}]`,
          leftX + 10,
          y + 6,
          { width: contentW },
        );
        doc.fillColor(SLATE_DARK).font('Helvetica').fontSize(7.2).text(
          `Sekolah: ${safeText(er.sekolah)} | Kategori: ${safeText(er.kategori)} | Wali: ${safeText(er.namaWali)} (${safeText(er.nomorWa)})`,
          leftX + 10,
          y + 18,
          { width: contentW },
        );
        doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(7.2).text(
          `Babak: ${safeText(er.babak)} | Mapel: ${safeText(er.mapel)} | Grade: ${safeText(er.gradeAkademik)} | ${safeText(er.rekomendasiPredikat)}`,
          leftX + 10,
          y + 29,
          { width: contentW },
        );
        doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6.8).text(
          `Tiket Final: ${safeText(er.statusTiketFinal)} | Kuota: ${safeText(er.kuotaInfo)} | Catatan: ${safeText(er.catatanDetail)}`,
          leftX + 10,
          y + 41,
          { width: contentW },
        );
        doc.restore();
        doc.y = y + 62;
      });
    }

    // ==================== BAB 5: CATATAN HISTORY PERCAKAPAN & PEMBELAJARAN WA CS AI ====================
    doc.addPage();
    drawSectionBanner(
      'BAB 5 - CATATAN HISTORY PERCAKAPAN & PEMBELAJARAN WA CS AI',
      `Analisis ${bundle.chatLearning.totalMessagesAnalyzed} Pesan & ${bundle.chatHistoryNotes.length} Kontak Riwayat Obrolan`,
      'Semua catatan penting dari history percakapan WA telah dirangkum dan dipelajari secara otomatis ke basis pengetahuan WA CS AI.',
    );

    // Sub-section 5.1: Top Learned Topics
    ensureSpace(40);
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9.5).text(
      '5.1 Topik & Pola Pertanyaan yang Dipelajari WA CS AI dari Seluruh Riwayat Obrolan',
      leftX,
      doc.y,
    );
    doc.moveDown(0.4);

    for (const topic of bundle.chatLearning.topTopics) {
      ensureSpace(36);
      const y = doc.y;
      doc.save();
      doc.roundedRect(leftX, y, pageWidth, 32, 3).fill(BG_SOFT).strokeColor(BORDER).lineWidth(0.5).stroke();
      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(7.5).text(
        `${safeText(topic.topic)}  (${topic.count} pesan${topic.complaintCount > 0 ? ` | ${topic.complaintCount} kendala/komplain` : ''})`,
        leftX + 8,
        y + 5,
        { width: pageWidth - 16 },
      );
      doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6.8).text(
        `Panduan AI: ${safeText(topic.guidanceNote)}${topic.sampleQuestions[0] ? ` | Contoh nyata: "${safeText(topic.sampleQuestions[0])}"` : ''}`,
        leftX + 8,
        y + 16,
        { width: pageWidth - 16 },
      );
      doc.restore();
      doc.y = y + 36;
    }

    if (bundle.chatLearning.frictionAndComplaintPatterns.length > 0) {
      ensureSpace(42);
      doc.moveDown(0.3);
      doc.fillColor(RED).font('Helvetica-Bold').fontSize(8.5).text(
        'Pola Kendala / Komplain Nyata yang Diidentifikasi untuk Pencegahan:',
        leftX,
        doc.y,
      );
      doc.moveDown(0.2);
      for (const fp of bundle.chatLearning.frictionAndComplaintPatterns.slice(0, 8)) {
        ensureSpace(14);
        doc.fillColor(SLATE_DARK).font('Helvetica').fontSize(7.1).text(`• ${safeText(fp)}`, leftX + 8, doc.y, {
          width: pageWidth - 16,
        });
      }
      doc.moveDown(0.5);
    }

    // Sub-section 5.2: Detailed Per-Contact Conversation Notes
    ensureSpace(40);
    doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(9.5).text(
      `5.2 Catatan Rinci History Percakapan Per Kontak (${bundle.chatHistoryNotes.length} Kontak Tercatat)`,
      leftX,
      doc.y,
    );
    doc.moveDown(0.4);

    // Include ALL contacts (up to 250 detailed cards to keep PDF rich yet snappy)
    const notesToRender = bundle.chatHistoryNotes.slice(0, 250);
    notesToRender.forEach((cn, idx) => {
      const notesLine = cn.keyNotes.length > 0 ? cn.keyNotes.join(' ; ') : `Pesan terakhir: ${cn.lastUserMessage}`;
      const cardH = notesLine.length > 150 ? 54 : 44;
      ensureSpace(cardH + 4);
      const y = doc.y;
      const sentColor =
        cn.sentimentSummary === 'frustrasi' ? RED : cn.sentimentSummary === 'positif' ? EMERALD : NAVY;

      doc.save();
      doc.roundedRect(leftX, y, pageWidth, cardH, 3).fill(idx % 2 === 0 ? '#FFFFFF' : BG_SOFT).strokeColor(BORDER).lineWidth(0.5).stroke();
      doc.rect(leftX, y, 3.5, cardH).fill(sentColor);

      doc.fillColor(NAVY).font('Helvetica-Bold').fontSize(7.5).text(
        `${idx + 1}. ${safeText(cn.displayPhone)} | Wali: ${safeText(cn.namaWali)} | Siswa: ${safeText(cn.namaSiswa)} ${cn.idPeserta ? `[${safeText(cn.idPeserta)}]` : ''}`,
        leftX + 9,
        y + 5,
        { width: pageWidth - 110 },
      );
      doc.fillColor(sentColor).font('Helvetica-Bold').fontSize(6.6).text(
        `${cn.messageCount} pesan | ${cn.sentimentSummary.toUpperCase()}`,
        leftX + pageWidth - 98,
        y + 5,
        { width: 90, align: 'right' },
      );
      doc.fillColor(SLATE_MED).font('Helvetica').fontSize(6.7).text(
        `Fase: ${safeText(cn.phase)} | Label: ${safeText(cn.labels.join(', '), '-')} | Terakhir: ${formatDateId(cn.lastMessageAt)}`,
        leftX + 9,
        y + 15,
        { width: pageWidth - 18 },
      );
      doc.fillColor(SLATE_DARK).font('Helvetica').fontSize(6.8).text(
        `Catatan: ${safeText(notesLine).slice(0, 290)}`,
        leftX + 9,
        y + 25,
        { width: pageWidth - 18 },
      );
      doc.restore();
      doc.y = y + cardH + 4;
    });

    // ==================== ADD RUNNING HEADERS & FOOTERS TO ALL PAGES ====================
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      // Top running header (skip cover page 0)
      if (i > 0) {
        doc.save();
        doc.fillColor(SLATE_LIGHT).font('Helvetica').fontSize(7);
        doc.text(`ATMA OSN 2026 - ${bundle.documentCode}`, leftX, 22, { width: pageWidth / 2 });
        doc.text(`Export Master Data -> ${bundle.targetAppName}`, leftX + pageWidth / 2, 22, {
          width: pageWidth / 2,
          align: 'right',
        });
        doc.moveTo(leftX, 34).lineTo(leftX + pageWidth, 34).strokeColor(BORDER).lineWidth(0.5).stroke();
        doc.restore();
      }
      // Footer
      const footerY = doc.page.height - 30;
      doc.save();
      doc.moveTo(leftX, footerY - 5).lineTo(leftX + pageWidth, footerY - 5).strokeColor(BORDER).lineWidth(0.5).stroke();
      doc.fillColor(SLATE_MED).font('Helvetica').fontSize(7);
      doc.text(
        `LKP Prestasi Nusantara | ATMA OSN 2026 (Terkurasi Puspresnas) - Export untuk ${bundle.targetAppName}`,
        leftX,
        footerY,
        { width: pageWidth - 90 },
      );
      doc.font('Helvetica-Bold').text(
        `Halaman ${i + 1} dari ${range.count}`,
        leftX + pageWidth - 90,
        footerY,
        { width: 90, align: 'right' },
      );
      doc.restore();
    }

    doc.end();
  });
}

export function saveStaticCbtExportPdfCopy(pdfBuffer: Buffer): {
  relativePublicUrl: string;
  absoluteDiskPath: string;
  byteLength: number;
} {
  const relativePublicUrl = '/assets/exports/Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf';
  const absoluteDiskPath = join(
    process.cwd(),
    'public',
    'assets',
    'exports',
    'Rekap_Super_Detail_OSN_2026_Dashboard_CBT.pdf',
  );
  try {
    mkdirSync(dirname(absoluteDiskPath), { recursive: true });
    writeFileSync(absoluteDiskPath, pdfBuffer);
  } catch {
    // Non-fatal on read-only runtime filesystems; dynamic API download still works
  }
  return {
    relativePublicUrl,
    absoluteDiskPath,
    byteLength: pdfBuffer.byteLength,
  };
}
