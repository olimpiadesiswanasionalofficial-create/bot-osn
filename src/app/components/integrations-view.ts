import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {FormBuilder, FormControl, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {
  OSN_BIDANG_LIST,
  type OsnBidang,
  type SyncedGeneralInfoItem,
} from '../core/osn-models';
import {FirebaseClient} from '../services/firebase-client';
import {OsnData} from '../services/osn-data';
import {ConfirmDialog} from './confirm-dialog';

@Component({
  selector: 'app-integrations-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, MatIconModule, ConfirmDialog],
  template: `
    <div class="space-y-6">
      <!-- MASTER EXPORT PDF SUPER DETAIL, HANDOVER DASHBOARD LOGIN CBT OSN & PEMBELAJARAN RIWAYAT OBROLAN CS AI -->
      <section
        class="rounded-2xl border border-slate-200 bg-white p-5"
        data-testid="cbt-master-export-section"
      >
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-semibold text-slate-900">
                Export PDF Super Detail &amp; Handover DASHBOARD LOGIN CBT OSN
              </h2>
              <span class="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                KB Modul 01–05 + Memori Chat AI
              </span>
            </div>
            <p class="mt-1 text-xs text-slate-500">
              Rangkuman super detail seluruh peserta terdaftar (Sistem CBT + Manual WA), kontak tersimpan terformat resmi, hasil ujian lengkap (skor, benar/salah, grade, predikat, status lolos ≥70), serta catatan &amp; pembelajaran mendalam riwayat obrolan WA CS AI.
            </p>
          </div>
          <button
            type="button"
            (click)="osnData.loadCbtExportBundle()"
            [disabled]="osnData.cbtExportLoading()"
            class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">refresh</mat-icon>
            <span>{{ osnData.cbtExportLoading() ? 'Memuat...' : 'Muat Ulang Data' }}</span>
          </button>
        </div>

        @let bundle = osnData.cbtExportBundle();

        <!-- 5 KPI Tiles -->
        <div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div class="text-[11px] font-medium text-slate-500">Peserta Terdaftar</div>
            <div class="mt-1 text-xl font-bold text-slate-900 tabular-nums" data-testid="kpi-total-registered">
              {{ bundle?.summary?.totalRegisteredAll ?? 0 }}
            </div>
            <div class="mt-0.5 text-[10px] text-slate-500">
              {{ bundle?.summary?.totalRegisteredSystem ?? 0 }} CBT · {{ bundle?.summary?.totalRegisteredManualWa ?? 0 }} Manual WA
            </div>
          </div>

          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div class="text-[11px] font-medium text-slate-500">Kontak Terformat Resmi</div>
            <div class="mt-1 text-xl font-bold text-emerald-700 tabular-nums" data-testid="kpi-saved-contacts">
              {{ bundle?.summary?.totalSavedFormattedContacts ?? 0 }}
            </div>
            <div class="mt-0.5 text-[10px] text-slate-500">Format resmi peserta OSN</div>
          </div>

          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div class="text-[11px] font-medium text-slate-500">Rekap Hasil Ujian</div>
            <div class="mt-1 text-xl font-bold text-slate-900 tabular-nums" data-testid="kpi-exam-results">
              {{ bundle?.summary?.totalExamResults ?? 0 }}
            </div>
            <div class="mt-0.5 text-[10px] text-emerald-700 font-medium">
              {{ bundle?.summary?.totalLolosPenyisihan ?? 0 }} Lolos (≥70) · {{ bundle?.summary?.totalGagalLolosPenyisihan ?? 0 }} &lt;70
            </div>
          </div>

          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div class="text-[11px] font-medium text-slate-500">Catatan History Obrolan</div>
            <div class="mt-1 text-xl font-bold text-slate-900 tabular-nums" data-testid="kpi-chat-notes">
              {{ bundle?.summary?.totalChatHistoryContacts ?? 0 }}
            </div>
            <div class="mt-0.5 text-[10px] text-slate-500">
              {{ bundle?.summary?.totalChatHistoryMessages ?? 0 }} pesan dianalisis
            </div>
          </div>

          <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div class="text-[11px] font-medium text-slate-500">Topik Dipelajari CS AI</div>
            <div class="mt-1 text-xl font-bold text-slate-900 tabular-nums" data-testid="kpi-learned-topics">
              {{ bundle?.chatLearning?.topTopics?.length ?? 0 }}
            </div>
            <div class="mt-0.5 text-[10px] text-slate-500">Aktif di prompt Naura AI</div>
          </div>
        </div>

        <!-- 4 Action Buttons -->
        <div class="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            (click)="osnData.downloadCbtExportPdf()"
            [disabled]="osnData.cbtPdfDownloading()"
            data-testid="btn-download-cbt-pdf"
            class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#008069] px-4 text-xs font-semibold text-white hover:bg-[#006e5a] disabled:opacity-50"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">picture_as_pdf</mat-icon>
            <span>{{ osnData.cbtPdfDownloading() ? 'Menyusun PDF...' : 'Unduh PDF Super Detail (Dashboard CBT)' }}</span>
          </button>

          <button
            type="button"
            (click)="osnData.handoverAllDataToCbtDashboard()"
            [disabled]="osnData.cbtHandoverLoading()"
            data-testid="btn-handover-cbt-dashboard"
            class="inline-flex h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">cloud_upload</mat-icon>
            <span>{{ osnData.cbtHandoverLoading() ? 'Menyerahkan Data...' : 'Serahkan Semua Data ke DASHBOARD LOGIN CBT OSN' }}</span>
          </button>

          <button
            type="button"
            (click)="osnData.downloadCbtExportJson()"
            data-testid="btn-download-cbt-json"
            class="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">download</mat-icon>
            <span>Unduh JSON Lengkap</span>
          </button>

          <button
            type="button"
            (click)="osnData.refreshChatHistoryLearning()"
            [disabled]="osnData.chatLearningLoading()"
            data-testid="btn-refresh-chat-learning"
            class="inline-flex h-10 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">psychology</mat-icon>
            <span>{{ osnData.chatLearningLoading() ? 'Mempelajari Obrolan...' : 'Pelajari Semua Riwayat Obrolan' }}</span>
          </button>
        </div>

        <!-- Last Handover Status -->
        @if (bundle?.lastHandoverResult; as ho) {
          <div
            class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
            [class]="
              ho.pushedLive
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                : 'border-amber-200 bg-amber-50/70 text-amber-900'
            "
            data-testid="cbt-handover-status"
          >
            <div class="flex items-center gap-2 min-w-0">
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] shrink-0">
                {{ ho.pushedLive ? 'verified' : 'sync_saved_locally' }}
              </mat-icon>
              <span>{{ ho.message }}</span>
            </div>
            <span class="font-mono text-[11px] opacity-80 whitespace-nowrap">
              {{ ho.attemptedAt | date: 'dd MMM HH:mm:ss' }} · {{ ho.totalParticipantsSent }} peserta · {{ ho.totalExamResultsSent }} ujian
            </span>
          </div>
        }

        <!-- Preview Tabs -->
        <div class="mt-5 border-t border-slate-100 pt-4">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="exportPreviewTab.set('exams')"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
              [class]="
                exportPreviewTab() === 'exams'
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              "
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">assignment_turned_in</mat-icon>
              <span>Hasil Ujian ({{ bundle?.examResults?.length ?? 0 }})</span>
            </button>
            <button
              type="button"
              (click)="exportPreviewTab.set('registered')"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
              [class]="
                exportPreviewTab() === 'registered'
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              "
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">groups</mat-icon>
              <span>Peserta &amp; Kontak Resmi ({{ bundle?.registeredParticipants?.length ?? 0 }})</span>
            </button>
            <button
              type="button"
              (click)="exportPreviewTab.set('learning')"
              class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
              [class]="
                exportPreviewTab() === 'learning'
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              "
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">auto_awesome</mat-icon>
              <span>Pembelajaran Riwayat Obrolan ({{ bundle?.chatHistoryNotes?.length ?? 0 }} kontak)</span>
            </button>
          </div>

          @if (exportPreviewTab() === 'exams') {
            <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table class="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead class="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th class="px-3 py-2">Peserta &amp; Sekolah</th>
                    <th class="px-3 py-2">Mapel / Babak</th>
                    <th class="px-3 py-2">Nilai</th>
                    <th class="px-3 py-2">Benar/Salah</th>
                    <th class="px-3 py-2">Status &amp; Grade</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 bg-white">
                  @for (ex of (bundle?.examResults ?? []).slice(0, 12); track ex.idPeserta + ex.mapel + ex.babak + ex.nilaiAkhir) {
                    <tr class="hover:bg-slate-50/60">
                      <td class="px-3 py-2">
                        <div class="font-semibold text-slate-900">{{ ex.namaSiswa }}</div>
                        <div class="text-[11px] text-slate-500">{{ ex.sekolah }} · {{ ex.kategori }}</div>
                      </td>
                      <td class="px-3 py-2">
                        <div class="font-medium text-slate-800">{{ ex.mapel }}</div>
                        <div class="text-[11px] text-slate-500">{{ ex.babak }}</div>
                      </td>
                      <td class="px-3 py-2 font-mono text-sm font-bold tabular-nums text-slate-900">
                        {{ ex.nilaiAkhir }}
                      </td>
                      <td class="px-3 py-2 font-mono text-xs text-slate-600 tabular-nums">
                        {{ ex.benar }}B / {{ ex.salah }}S
                      </td>
                      <td class="px-3 py-2">
                        <span
                          class="inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          [class]="
                            ex.nilaiAkhir >= 70
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-rose-50 text-rose-700'
                          "
                        >
                          {{ ex.statusKelulusan }}
                        </span>
                        <div class="mt-0.5 text-[10px] text-slate-500">{{ ex.gradeAkademik }}</div>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="5" class="px-3 py-4 text-center text-slate-500">
                        Belum ada data hasil ujian yang terekam.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @if (exportPreviewTab() === 'registered') {
            <div class="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table class="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead class="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th class="px-3 py-2">Nama Peserta &amp; Kontak Resmi</th>
                    <th class="px-3 py-2">No. WA &amp; Wali</th>
                    <th class="px-3 py-2">Jenjang / Mapel</th>
                    <th class="px-3 py-2">Sumber</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 bg-white">
                  @for (rp of (bundle?.registeredParticipants ?? []).slice(0, 12); track rp.idPeserta + rp.nomorWa + rp.namaSiswa) {
                    <tr class="hover:bg-slate-50/60">
                      <td class="px-3 py-2">
                        <div class="font-semibold text-slate-900">{{ rp.namaSiswa }}</div>
                        <div class="font-mono text-[10px] text-emerald-800">{{ rp.formattedContactName }}</div>
                      </td>
                      <td class="px-3 py-2">
                        <div class="font-mono text-xs text-slate-800">{{ rp.nomorWa }}</div>
                        <div class="text-[11px] text-slate-500">Wali: {{ rp.namaWali }}</div>
                      </td>
                      <td class="px-3 py-2">
                        <div class="font-medium text-slate-800">{{ rp.mapel }}</div>
                        <div class="text-[11px] text-slate-500">{{ rp.jenjangKelas }} · {{ rp.sekolah }}</div>
                      </td>
                      <td class="px-3 py-2">
                        <span class="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {{
                            rp.registrationSource === 'sistem_cbt'
                              ? 'Sistem CBT'
                              : rp.registrationSource === 'manual_wa'
                                ? 'Manual WA'
                                : 'Kontak Resmi'
                          }}
                        </span>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="4" class="px-3 py-4 text-center text-slate-500">
                        Belum ada data peserta terdaftar.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          @if (exportPreviewTab() === 'learning') {
            <div class="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <h4 class="text-xs font-semibold text-slate-900">
                  Topik Dominan Dipelajari WA CS AI ({{ bundle?.chatLearning?.totalMessagesAnalyzed ?? 0 }} pesan)
                </h4>
                <div class="mt-2.5 space-y-2">
                  @for (topic of (bundle?.chatLearning?.topTopics ?? []).slice(0, 6); track topic.topic) {
                    <div class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-semibold text-slate-900">{{ topic.topic }}</span>
                        <span class="font-mono text-[11px] font-semibold text-emerald-700">{{ topic.count }}x</span>
                      </div>
                      <p class="mt-0.5 text-[11px] text-slate-600">{{ topic.guidanceNote }}</p>
                    </div>
                  } @empty {
                    <p class="text-xs text-slate-500">Klik "Pelajari Semua Riwayat Obrolan" untuk menganalisis riwayat chat.</p>
                  }
                </div>
              </div>

              <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <h4 class="text-xs font-semibold text-slate-900">
                  Catatan Riwayat Percakapan Terbaru ({{ bundle?.chatHistoryNotes?.length ?? 0 }} kontak)
                </h4>
                <div class="mt-2.5 space-y-2">
                  @for (note of (bundle?.chatHistoryNotes ?? []).slice(0, 6); track note.phoneDigits) {
                    <div class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-semibold text-slate-900">{{ note.namaSiswa }} ({{ note.displayPhone }})</span>
                        <span class="font-mono text-[10px] text-slate-500">{{ note.messageCount }} pesan</span>
                      </div>
                      <p class="mt-0.5 text-[11px] text-slate-600">
                        {{ note.keyNotes[0] || note.lastUserMessage }}
                      </p>
                    </div>
                  } @empty {
                    <p class="text-xs text-slate-500">Belum ada catatan percakapan tersimpan.</p>
                  }
                </div>
              </div>
            </div>
          }
        </div>
      </section>

      <!-- TOP PRIORITY: External App Database Bridge (8a591da2-9b17-45c6-8274-ea1d5f924f88) -->
      <section
        class="rounded-2xl border border-slate-200 bg-white p-5"
        data-testid="external-app-bridge-section"
      >
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-base font-semibold text-slate-900">
                Koneksi Data Dashboard Login CBT OSN
              </h2>
              <code class="rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                ujiancbt.ai.studio
              </code>
            </div>
            <p class="mt-1 text-xs text-slate-500">
              Sinkronisasi otomatis data siswa, token login CBT, hasil ujian, rekening tiket final, dan jadwal resmi dari Dashboard Login CBT OSN agar Bot WA AI selalu menjawab sesuai data real-time.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span
              class="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold"
              [class]="statusBadgeClass()"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">
                {{
                  osnData.externalBridge().config.syncStatus === 'terhubung'
                    ? 'cloud_done'
                    : osnData.externalBridge().config.syncStatus === 'gagal'
                      ? 'error_outline'
                      : 'sync_problem'
                }}
              </mat-icon>
              <span>{{ statusLabel() }}</span>
            </span>
            <span class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-slate-700 tabular-nums">
              {{ osnData.externalBridge().participants.length }} peserta ·
              {{ osnData.externalBridge().infoItems.length }} info
            </span>
          </div>
        </div>

        @if (osnData.externalBridge().config.lastSyncMessage; as msg) {
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-700">
            <div class="flex items-center gap-2 min-w-0">
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px] shrink-0 text-[#008069]">info</mat-icon>
              <span class="truncate sm:whitespace-normal">{{ msg }}</span>
            </div>
            @if (osnData.externalBridge().config.lastSyncAt; as ts) {
              <span class="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                Sinkron: {{ ts | date: 'dd MMM HH:mm:ss' }}
              </span>
            }
          </div>
        }

        <div class="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-12">
          <!-- Left: Live Dashboard Login CBT OSN Endpoint Pull Config -->
          <form
            [formGroup]="bridgeForm"
            (ngSubmit)="saveBridgeConfig()"
            class="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/50 p-4 xl:col-span-6"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-slate-900">
                1. Tarik Data Otomatis (Dashboard Login CBT OSN)
              </h3>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  (click)="applyCbtOsnPreset()"
                  class="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Preset CBT OSN
                </button>
                <button
                  type="button"
                  (click)="toggleBridgeEnabled()"
                  class="rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap"
                  [class]="
                    osnData.externalBridge().config.enabled
                      ? 'bg-[#008069] text-white'
                      : 'border border-slate-200 bg-white text-slate-700'
                  "
                >
                  {{ osnData.externalBridge().config.enabled ? 'Sinkron Aktif' : 'Nonaktif' }}
                </button>
              </div>
            </div>

            <div>
              <label for="ext-base-url" class="block text-xs font-medium text-slate-700">
                URL Live App Dashboard Login CBT OSN
              </label>
              <input
                id="ext-base-url"
                type="url"
                formControlName="apiBaseUrl"
                placeholder="https://ujiancbt.ai.studio"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
              <p class="mt-1 text-[11px] text-slate-500">
                Terhubung ke domain live <code class="font-mono">https://ujiancbt.ai.studio</code> (atau URL Cloud Run lain yang menyediakan endpoint JSON publik).
              </p>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label for="ext-p-ep" class="block text-xs font-medium text-slate-700">
                  Endpoint Data Peserta &amp; Hasil
                </label>
                <input
                  id="ext-p-ep"
                  type="text"
                  formControlName="participantsEndpoint"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label for="ext-i-ep" class="block text-xs font-medium text-slate-700">
                  Endpoint Jadwal &amp; Config Publik
                </label>
                <input
                  id="ext-i-ep"
                  type="text"
                  formControlName="infoEndpoint"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div class="sm:col-span-2">
                <label for="ext-key" class="block text-xs font-medium text-slate-700">
                  API Key / Bearer Token (Opsional)
                </label>
                <input
                  id="ext-key"
                  type="password"
                  formControlName="syncApiKey"
                  placeholder="Kosongkan jika endpoint publik"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label for="ext-interval" class="block text-xs font-medium text-slate-700">
                  Interval (dtk)
                </label>
                <input
                  id="ext-interval"
                  type="number"
                  min="10"
                  max="3600"
                  formControlName="autoSyncIntervalSeconds"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                [disabled]="savingBridge()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                <span>{{ savingBridge() ? 'Menyimpan...' : 'Simpan Koneksi' }}</span>
              </button>

              <button
                type="button"
                (click)="syncExternalNow()"
                [disabled]="osnData.externalSyncing()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008069] px-3.5 text-xs font-semibold text-white hover:bg-[#006e5a] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">sync</mat-icon>
                <span>{{ osnData.externalSyncing() ? 'Menarik Data...' : 'Tarik & Sinkronkan Sekarang' }}</span>
              </button>
            </div>
          </form>

          <!-- Right: Inbound Webhook Push Integration for App 8a591da2 -->
          <div class="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 xl:col-span-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-sm font-semibold text-slate-900">
                2. Webhook Push Real-Time (Dari App 8a591da2 ke Bot WA)
              </h3>
              <button
                type="button"
                (click)="copyWebhookSnippet()"
                class="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">code</mat-icon>
                <span>Salin Kode Integrasi App 8a591da2</span>
              </button>
            </div>

            <p class="text-xs text-slate-600">
              Pasang snippet ini di aplikasi <code class="font-mono font-semibold">8a591da2</code> setiap kali peserta mendaftar, mengubah data, menyelesaikan simulasi, atau ada jadwal baru:
            </p>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <code class="truncate font-mono text-[11px] text-slate-800">
                  POST /api/external-app/webhook
                </code>
                <button
                  type="button"
                  (click)="copyEndpoint('/api/external-app/webhook')"
                  class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">content_copy</mat-icon>
                  <span>Salin URL</span>
                </button>
              </div>
              <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <code class="truncate font-mono text-[11px] text-slate-800">
                  Token: {{ osnData.externalBridge().config.inboundWebhookToken || 'Memuat...' }}
                </code>
                <button
                  type="button"
                  (click)="copyWebhookToken()"
                  class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">vpn_key</mat-icon>
                  <span>Salin Token</span>
                </button>
              </div>
            </div>

            <div class="rounded-lg border border-slate-200 bg-slate-950 p-3 text-[11px] text-emerald-300">
              <pre class="overflow-x-auto font-mono leading-relaxed whitespace-pre-wrap">{{ webhookSnippetPreview() }}</pre>
            </div>

            <div class="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2">
              <div class="min-w-0">
                <p class="text-[11px] font-semibold text-emerald-900">
                  Akses Terbuka CORS untuk App 8a591da2 (Scraping, Search &amp; Export Tanpa Blokir)
                </p>
                <code class="block truncate font-mono text-[11px] text-emerald-800">
                  GET /api/external-app/export · /scrape · /search?q=
                </code>
                <p class="mt-0.5 text-[10px] text-emerald-700">
                  Data peserta, nilai, &amp; label tersinkron otomatis. Data waktu pengerjaan/durasi ujian selalu disembunyikan demi privasi.
                </p>
              </div>
              <button
                type="button"
                (click)="copyEndpoint('/api/external-app/scrape')"
                class="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">content_copy</mat-icon>
                <span>Salin Scrape</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Synced Database Explorer & Manual/JSON Import -->
        <div class="mt-6 border-t border-slate-100 pt-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-sm font-semibold text-slate-900">
                Database Peserta &amp; Info Tersinkron (Aktif untuk Bot AI &amp; Cek ID)
              </h3>
              <p class="text-xs text-slate-500">
                Saat peserta chat di WhatsApp dengan kata kunci seperti "lupa id" atau "cek status", Bot otomatis mencocokkan nomor WA / Nama / ID dengan tabel di bawah ini.
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                (click)="showParticipantImport.set(!showParticipantImport())"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">person_add</mat-icon>
                <span>{{ showParticipantImport() ? 'Tutup Form Peserta' : '+ Tambah / Impor JSON Peserta' }}</span>
              </button>
              <button
                type="button"
                (click)="showInfoForm.set(!showInfoForm())"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">campaign</mat-icon>
                <span>{{ showInfoForm() ? 'Tutup Form Info' : '+ Tambah Info Resmi' }}</span>
              </button>
            </div>
          </div>

          @if (showParticipantImport()) {
            <div class="mt-4 grid grid-cols-1 gap-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 lg:grid-cols-12">
              <form
                [formGroup]="participantForm"
                (ngSubmit)="onAddSingleParticipant()"
                class="space-y-3 lg:col-span-6"
              >
                <p class="text-xs font-semibold text-slate-900">Input Data Peserta Satuan</p>
                <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label for="sp-id" class="block text-[11px] font-medium text-slate-700">ID Peserta</label>
                    <input
                      id="sp-id"
                      type="text"
                      formControlName="idPeserta"
                      placeholder="OSN-2026-101"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-wa" class="block text-[11px] font-medium text-slate-700">Nomor WA Wali/Peserta</label>
                    <input
                      id="sp-wa"
                      type="text"
                      formControlName="nomorWa"
                      placeholder="081234567890"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-siswa" class="block text-[11px] font-medium text-slate-700">Nama Siswa</label>
                    <input
                      id="sp-siswa"
                      type="text"
                      formControlName="namaSiswa"
                      placeholder="Ahmad Fauzi"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-wali" class="block text-[11px] font-medium text-slate-700">Nama Wali</label>
                    <input
                      id="sp-wali"
                      type="text"
                      formControlName="namaWali"
                      placeholder="Ibu Sari"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-sekolah" class="block text-[11px] font-medium text-slate-700">Sekolah</label>
                    <input
                      id="sp-sekolah"
                      type="text"
                      formControlName="sekolah"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-jenjang" class="block text-[11px] font-medium text-slate-700">Jenjang / Kelas</label>
                    <input
                      id="sp-jenjang"
                      type="text"
                      formControlName="jenjangKelas"
                      placeholder="Kelas 5 SD"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-bidang" class="block text-[11px] font-medium text-slate-700">Bidang</label>
                    <input
                      id="sp-bidang"
                      type="text"
                      formControlName="bidang"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-simulasi" class="block text-[11px] font-medium text-slate-700">Status Simulasi</label>
                    <select
                      id="sp-simulasi"
                      formControlName="statusSimulasi"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    >
                      <option value="Belum Simulasi">Belum Simulasi</option>
                      <option value="Sudah Simulasi">Sudah Simulasi</option>
                      <option value="Lulus ke Final">Lulus ke Final</option>
                    </select>
                  </div>
                  <div>
                    <label for="sp-jadwal" class="block text-[11px] font-medium text-slate-700">Jadwal Ujian (Opsional)</label>
                    <input
                      id="sp-jadwal"
                      type="text"
                      formControlName="jadwalUjian"
                      placeholder="Sabtu, 08:00 WIB"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="sp-ruang" class="block text-[11px] font-medium text-slate-700">Ruang Ujian (Opsional)</label>
                    <input
                      id="sp-ruang"
                      type="text"
                      formControlName="ruangUjian"
                      placeholder="Ruang CBT-1"
                      class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#008069] px-3 text-xs font-semibold text-white hover:bg-[#006e5a]"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">check</mat-icon>
                  <span>Simpan ke Database Sinkron</span>
                </button>
              </form>

              <div class="space-y-2.5 border-t border-emerald-200/70 pt-3 lg:col-span-6 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
                <p class="text-xs font-semibold text-slate-900">Atau Impor JSON Massal dari App 8a591da2</p>
                <textarea
                  [formControl]="bulkJsonControl"
                  rows="7"
                  placeholder='[{"idPeserta":"OSN-2026-101","namaSiswa":"Ahmad Fauzi","namaWali":"Ibu Sari","nomorWa":"081234567890","jenjangKelas":"Kelas 5 SD","bidang":"Matematika","statusSimulasi":"Sudah Simulasi"}]'
                  class="w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-900 focus:border-emerald-600 focus:outline-none"
                ></textarea>
                <button
                  type="button"
                  (click)="onImportBulkJson()"
                  class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">upload_file</mat-icon>
                  <span>Impor Array / Objek JSON</span>
                </button>
              </div>
            </div>
          }

          @if (showInfoForm()) {
            <form
              [formGroup]="infoForm"
              (ngSubmit)="onAddInfoItem()"
              class="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <p class="text-xs font-semibold text-slate-900">Tambah Informasi Resmi / Jadwal dari App 8a591da2</p>
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label for="inf-kat" class="block text-[11px] font-medium text-slate-700">Kategori</label>
                  <select
                    id="inf-kat"
                    formControlName="kategori"
                    class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="jadwal">Jadwal</option>
                    <option value="pengumuman">Pengumuman</option>
                    <option value="biaya">Biaya</option>
                    <option value="peraturan">Peraturan</option>
                    <option value="link_portal">Link Portal</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>
                <div class="sm:col-span-2">
                  <label for="inf-judul" class="block text-[11px] font-medium text-slate-700">Judul Info</label>
                  <input
                    id="inf-judul"
                    type="text"
                    formControlName="judul"
                    placeholder="Contoh: Jadwal Babak Penyisihan Gelombang 2"
                    class="mt-0.5 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label for="inf-konten" class="block text-[11px] font-medium text-slate-700">Isi Informasi Akurat</label>
                <textarea
                  id="inf-konten"
                  rows="2"
                  formControlName="konten"
                  placeholder="Contoh: Dilaksanakan Sabtu, 14 Desember 2026 pukul 08:00–10:00 WIB melalui https://ujiancbt.ai.studio/"
                  class="mt-0.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                ></textarea>
              </div>
              <button
                type="submit"
                class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#008069] px-3 text-xs font-semibold text-white hover:bg-[#006e5a]"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">add</mat-icon>
                <span>Simpan Informasi</span>
              </button>
            </form>
          }

          <div class="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
            <!-- Participants list -->
            <div class="space-y-2.5 lg:col-span-7">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-slate-700">
                  Peserta Tersinkron ({{ filteredSyncedParticipants().length }})
                </span>
                <input
                  type="search"
                  [formControl]="searchParticipantControl"
                  placeholder="Cari nama, ID peserta, sekolah, atau no WA..."
                  class="h-8 w-64 max-w-full rounded-lg border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              @if (filteredSyncedParticipants().length === 0) {
                <div class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  Belum ada data peserta tersinkron. Masukkan URL live app <code class="font-mono">8a591da2</code> di atas, kirim via Webhook Push, atau tambah manual.
                </div>
              } @else {
                <div class="max-h-72 space-y-2 overflow-y-auto pr-1">
                  @for (p of filteredSyncedParticipants(); track p.idPeserta) {
                    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <div class="min-w-0 flex-1 space-y-0.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="font-mono font-bold text-[#008069]">{{ p.idPeserta }}</span>
                          <span class="font-semibold text-slate-900">{{ p.namaSiswa }}</span>
                          <span class="text-slate-500">· {{ p.jenjangKelas }}</span>
                        </div>
                        <p class="truncate text-[11px] text-slate-600">
                          {{ p.sekolah }} · {{ p.bidang }}
                          @if (p.namaWali) {
                            <span> · Wali: {{ p.namaWali }}</span>
                          }
                          @if (p.nomorWa) {
                            <span class="font-mono"> · {{ p.nomorWa }}</span>
                          }
                        </p>
                        <p class="text-[11px] text-slate-500">
                          {{ p.statusPendaftaran }} · {{ p.statusSimulasi }}
                          @if (p.statusPembayaran) {
                            <span> · {{ p.statusPembayaran }}</span>
                          }
                          @if (p.jadwalUjian) {
                            <span> · {{ p.jadwalUjian }}</span>
                          }
                          @if (p.skorTerakhir !== null && p.skorTerakhir !== undefined) {
                            <span class="font-mono font-semibold text-slate-700"> · Skor {{ p.skorTerakhir }}</span>
                          }
                        </p>
                        @if (p.catatan) {
                          <p class="truncate text-[10px] font-mono text-slate-400">{{ p.catatan }}</p>
                        }
                      </div>
                      <button
                        type="button"
                        (click)="osnData.deleteExternalParticipant(p.idPeserta)"
                        class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">delete</mat-icon>
                        <span>Hapus</span>
                      </button>
                    </div>
                  }
                </div>
              }
            </div>

            <!-- Info items list -->
            <div class="space-y-2.5 lg:col-span-5">
              <span class="block text-xs font-semibold text-slate-700">
                Data Info &amp; Jadwal Tersinkron ({{ osnData.externalBridge().infoItems.length }})
              </span>
              @if (osnData.externalBridge().infoItems.length === 0) {
                <div class="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                  Belum ada item info eksternal. Info yang disinkronkan otomatis menjadi acuan Bot AI.
                </div>
              } @else {
                <div class="max-h-72 space-y-2 overflow-y-auto pr-1">
                  @for (inf of osnData.externalBridge().infoItems; track inf.id) {
                    <div class="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <span class="font-mono text-[10px] font-bold uppercase text-[#008069]">{{ inf.kategori }}</span>
                          <span class="font-semibold text-slate-900">{{ inf.judul }}</span>
                        </div>
                        <p class="mt-1 text-[11px] text-slate-600">{{ inf.konten }}</p>
                      </div>
                      <button
                        type="button"
                        (click)="osnData.deleteExternalInfoItem(inf.id)"
                        class="inline-flex h-7 items-center rounded-lg border border-slate-200 px-2 text-[11px] font-medium text-rose-700 hover:bg-rose-50 shrink-0"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">delete</mat-icon>
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- WhatsApp Bot Gateway & QR Device Pairing -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5">
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 class="text-base font-semibold text-slate-900">
              Gateway Bot WhatsApp &amp; Pairing Perangkat
            </h2>
            <p class="mt-1 text-xs text-slate-500">
              Kelola koneksi nomor Bot WhatsApp OSN, aturan auto-reply otomatis, serta endpoint webhook API.
            </p>
          </div>
          <div class="flex items-center gap-2 text-xs">
            <span class="font-semibold" [class]="osnData.botConfig().gatewayConnected ? 'text-emerald-700' : 'text-amber-700'">
              {{ osnData.botConfig().gatewayConnected ? 'Perangkat Terhubung' : 'Menunggu Scan QR' }}
            </span>
            <span aria-hidden="true" class="text-slate-300">·</span>
            <span class="font-mono text-slate-700 tabular-nums">{{ osnData.botConfig().botPhoneNumber }}</span>
          </div>
        </div>

        <div class="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <!-- Real Scannable QR Pairing Matrix -->
          <div class="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-4">
            @if (osnData.waQr().qrDataUrl; as qrUrl) {
              <img
                [src]="qrUrl"
                alt="Kode QR Pairing Bot WhatsApp OSN"
                referrerpolicy="no-referrer"
                style="image-rendering: pixelated;"
                class="h-44 w-44 rounded-lg border border-slate-200 bg-white p-2 object-contain"
              />
            } @else {
              <div class="flex h-44 w-44 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-3 text-center">
                <mat-icon
                  class="!text-[28px] !w-[28px] !h-[28px]"
                  [class]="osnData.waQr().status === 'error' ? 'text-rose-600' : 'text-[#008069]'"
                >
                  {{
                    osnData.botConfig().gatewayConnected
                      ? 'verified'
                      : osnData.waQr().status === 'error'
                        ? 'error_outline'
                        : 'qr_code_scanner'
                  }}
                </mat-icon>
                <span class="mt-1 text-[11px] font-medium text-slate-600">
                  {{
                    osnData.botConfig().gatewayConnected
                      ? 'Perangkat Tertaut'
                      : osnData.waQr().errorMessage || 'Memuat QR...'
                  }}
                </span>
              </div>
            }
            <p class="mt-2.5 text-center text-xs font-medium text-slate-700">
              {{ osnData.waQr().mode === 'baileys_md' ? 'Sesi WhatsApp Multi-Device' : 'Sesi Gateway Bot OSN' }}
            </p>
            <div class="mt-3 flex items-center gap-2">
              <button
                type="button"
                (click)="refreshQrAndReconnect()"
                [disabled]="osnData.qrRefreshing()"
                class="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">qr_code_2</mat-icon>
                <span>{{ osnData.qrRefreshing() ? 'Memperbarui...' : 'Perbarui QR' }}</span>
              </button>
            </div>
          </div>

          <!-- Gateway Auto-Reply & Endpoint Settings -->
          <div class="space-y-4 lg:col-span-8">
            <!-- Multi-Session Account Switcher -->
            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5" data-testid="integrations-multi-session-box">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="text-xs font-semibold text-slate-900">
                    Akun WhatsApp Multi-Sesi ({{ osnData.waSessionsSnapshot().connectedCount }}/{{
                      osnData.waSessionsSnapshot().sessions.length || 1
                    }} Terhubung)
                  </p>
                  <p class="text-[11px] text-slate-500">
                    Simpan &amp; jalankan beberapa akun WhatsApp bersamaan lalu ganti akun aktif kapan saja.
                  </p>
                </div>
                <button
                  type="button"
                  (click)="onCreateQuickWaSession()"
                  [disabled]="osnData.waSessionSwitching() || osnData.waSessionsSnapshot().sessions.length >= 8"
                  class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#008069] px-3 text-xs font-semibold text-white hover:bg-[#006e5a] disabled:opacity-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">person_add</mat-icon>
                  <span>+ Tambah Akun WA</span>
                </button>
              </div>
              @if (osnData.waSessionsSnapshot().sessions.length > 0) {
                <div class="mt-2.5 flex flex-wrap items-center gap-2">
                  @for (acc of osnData.waSessionsSnapshot().sessions; track acc.id) {
                    <div
                      class="inline-flex items-center rounded-lg border text-xs"
                      [class]="
                        acc.id === osnData.waSessionsSnapshot().activeSessionId
                          ? 'border-[#008069] bg-[#E7FCE3] text-[#008069] font-semibold'
                          : 'border-slate-200 bg-white text-slate-700'
                      "
                    >
                      <button
                        type="button"
                        (click)="osnData.switchWaSession(acc.id)"
                        [disabled]="osnData.waSessionSwitching()"
                        class="inline-flex items-center gap-1.5 px-2.5 py-1.5 hover:opacity-90 disabled:opacity-50"
                      >
                        <span
                          class="h-2 w-2 rounded-full"
                          [class]="
                            acc.status === 'connected'
                              ? 'bg-[#25D366]'
                              : acc.status === 'error'
                                ? 'bg-rose-500'
                                : 'bg-amber-400'
                          "
                        ></span>
                        <span>{{ acc.label }}</span>
                        @if (acc.pairedPhone) {
                          <span class="font-mono text-[10px] opacity-80">({{ acc.pairedPhone }})</span>
                        }
                      </button>
                      @if (!acc.isDefault) {
                        <button
                          type="button"
                          (click)="requestRemoveWaSession(acc.id, acc.label)"
                          [attr.aria-label]="'Hapus sesi ' + acc.label"
                          title="Hapus Sesi Akun"
                          class="inline-flex h-7 w-7 items-center justify-center border-l border-current/15 text-slate-500 hover:text-rose-600"
                        >
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">close</mat-icon>
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            </div>

            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div class="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                <div>
                  <p class="text-sm font-semibold text-slate-900">Auto-Reply Bot OSN</p>
                  <p class="text-xs text-slate-500">Balas otomatis /tanya, /soal, /jadwal, /materi, &amp; AI</p>
                </div>
                <button
                  type="button"
                  (click)="toggleConfigFlag('autoReplyEnabled')"
                  class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  [class]="
                    osnData.botConfig().autoReplyEnabled
                      ? 'bg-[#008069] text-white'
                      : 'border border-slate-200 bg-slate-100 text-slate-700'
                  "
                >
                  {{ osnData.botConfig().autoReplyEnabled ? 'Aktif' : 'Dijeda' }}
                </button>
              </div>

              <div class="flex items-center justify-between rounded-xl border border-slate-200 p-3.5">
                <div>
                  <p class="text-sm font-semibold text-slate-900">Pengingat Jadwal Otomatis</p>
                  <p class="text-xs text-slate-500">Broadcast jadwal OSN setiap {{ osnData.botConfig().dailyDigestTime }}</p>
                </div>
                <button
                  type="button"
                  (click)="toggleConfigFlag('autoNotifySchedule')"
                  class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  [class]="
                    osnData.botConfig().autoNotifySchedule
                      ? 'bg-[#008069] text-white'
                      : 'border border-slate-200 bg-slate-100 text-slate-700'
                  "
                >
                  {{ osnData.botConfig().autoNotifySchedule ? 'Aktif' : 'Nonaktif' }}
                </button>
              </div>
            </div>

            <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p class="text-xs font-semibold text-slate-900">Endpoint Webhook Gateway &amp; Sinkronisasi OSN</p>
              <div class="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <code class="truncate font-mono text-xs text-slate-700">POST /api/bot/message</code>
                  <button
                    type="button"
                    (click)="copyEndpoint('/api/bot/message')"
                    class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">content_copy</mat-icon>
                    <span>Salin</span>
                  </button>
                </div>
                <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <code class="truncate font-mono text-xs text-slate-700">POST /api/sync/webhook</code>
                  <button
                    type="button"
                    (click)="copyEndpoint('/api/sync/webhook')"
                    class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">content_copy</mat-icon>
                    <span>Salin</span>
                  </button>
                </div>
              </div>
              <p class="mt-2 text-[11px] text-slate-500">
                Perintah aktif: {{ osnData.botConfig().activeCommands.join(' · ') }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <!-- Left: OSN Dashboard API Sync Webhook Console -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-6">
        <div class="border-b border-slate-100 pb-4">
          <h2 class="text-base font-semibold text-slate-900">
            Sinkronisasi API Dashboard OSN &amp; Webhook Bot WA
          </h2>
          <p class="mt-1 text-xs text-slate-500">
            Uji endpoint <code class="font-mono text-emerald-700">POST /api/sync/webhook</code> untuk menyinkronkan skor peserta eksternal dan memicu notifikasi otomatis real-time.
          </p>
        </div>

        <form [formGroup]="webhookForm" (ngSubmit)="onSendWebhook()" class="mt-4 space-y-3">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label for="wh-name" class="block text-xs font-medium text-slate-700">
                Nama Peserta
              </label>
              <input
                id="wh-name"
                type="text"
                formControlName="participantName"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label for="wh-bidang" class="block text-xs font-medium text-slate-700">
                Bidang OSN
              </label>
              <select
                id="wh-bidang"
                formControlName="bidang"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              >
                @for (b of bidangList; track b) {
                  <option [value]="b">{{ b }}</option>
                }
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="sm:col-span-1">
              <label for="wh-correct" class="block text-xs font-medium text-slate-700">
                Benar
              </label>
              <input
                id="wh-correct"
                type="number"
                formControlName="correctCount"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div class="sm:col-span-1">
              <label for="wh-total" class="block text-xs font-medium text-slate-700">
                Total Soal
              </label>
              <input
                id="wh-total"
                type="number"
                formControlName="totalCount"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div class="sm:col-span-1">
              <label for="wh-school" class="block text-xs font-medium text-slate-700">
                Sekolah
              </label>
              <input
                id="wh-school"
                type="text"
                formControlName="school"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label for="wh-session" class="block text-xs font-medium text-slate-700">
              Sumber / Sesi Tryout API
            </label>
            <input
              id="wh-session"
              type="text"
              formControlName="sessionTitle"
              class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            [disabled]="syncing()"
            class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">sync</mat-icon>
            <span>{{ syncing() ? 'Menyinkronkan...' : 'Simulasikan Sinkronisasi API & Kirim Notifikasi' }}</span>
          </button>
        </form>

        @if (webhookResponse()) {
          <div class="mt-4 rounded-xl border border-slate-200 bg-slate-950 p-3.5 text-xs text-emerald-300">
            <p class="mb-1.5 font-mono font-semibold text-slate-300">Respons Webhook JSON</p>
            <pre class="overflow-x-auto font-mono leading-relaxed">{{ webhookResponse() }}</pre>
          </div>
        }
      </section>

      <!-- Right: Google Workspace Connected Actions -->
      <section class="space-y-5 xl:col-span-6">
        <div class="rounded-2xl border border-slate-200 bg-white p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 class="text-base font-semibold text-slate-900">
                Hub Google Workspace Terintegrasi
              </h2>
              <p class="mt-1 text-xs text-slate-500">
                Sheets · Gmail · Google Calendar · Google Docs · Google Forms · Contacts
              </p>
            </div>
            @if (!firebase.workspaceToken()) {
              <button
                type="button"
                (click)="firebase.signInWithGoogle()"
                class="gsi-material-button"
              >
                <div class="gsi-material-button-content-wrapper">
                  <div class="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style="display: block;">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    </svg>
                  </div>
                  <span class="gsi-material-button-contents">Sign in with Google</span>
                </div>
              </button>
            }
          </div>

          <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              (click)="requestSheetsExport()"
              class="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/50"
            >
              <div>
                <p class="text-sm font-semibold text-slate-900">Ekspor Google Sheets</p>
                <p class="text-xs text-slate-500">Rekap leaderboard harian ke Spreadsheet</p>
              </div>
              <mat-icon class="text-emerald-700">table_chart</mat-icon>
            </button>

            <button
              type="button"
              (click)="loadContacts()"
              class="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/50"
            >
              <div>
                <p class="text-sm font-semibold text-slate-900">Muat Google Contacts</p>
                <p class="text-xs text-slate-500">Daftar kontak pembina &amp; peserta WA</p>
              </div>
              <mat-icon class="text-emerald-700">contacts</mat-icon>
            </button>
          </div>

          <!-- Send Gmail Notification Form -->
          <form [formGroup]="gmailForm" (ngSubmit)="requestGmailSend()" class="mt-5 space-y-3 border-t border-slate-100 pt-4">
            <h3 class="text-sm font-semibold text-slate-900">Kirim Notifikasi Resmi via Gmail</h3>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label for="gm-to" class="block text-xs font-medium text-slate-700">Email Tujuan</label>
                <input
                  id="gm-to"
                  type="email"
                  formControlName="to"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label for="gm-subject" class="block text-xs font-medium text-slate-700">Subjek</label>
                <input
                  id="gm-subject"
                  type="text"
                  formControlName="subject"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label for="gm-body" class="block text-xs font-medium text-slate-700">Pesan Notifikasi</label>
              <textarea
                id="gm-body"
                rows="2"
                formControlName="body"
                class="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              ></textarea>
            </div>
            <button
              type="submit"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">mail</mat-icon>
              <span>Kirim Email via Gmail</span>
            </button>
          </form>

          @if (contactsList().length > 0) {
            <div class="mt-5 border-t border-slate-100 pt-4">
              <h3 class="text-xs font-semibold text-slate-900">Kontak Google Tersinkron</h3>
              <ul class="mt-2 divide-y divide-slate-100 text-xs">
                @for (c of contactsList(); track $index) {
                  <li class="flex items-center justify-between py-2">
                    <span class="font-medium text-slate-800">{{ c.name }}</span>
                    <span class="font-mono text-slate-500">{{ c.detail }}</span>
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </section>
      </div>
    </div>

    <app-confirm-dialog
      [open]="confirmAction() === 'sheets'"
      title="Buat Spreadsheet Leaderboard di Google Sheets?"
      description="Aplikasi akan membuat file Google Sheets baru di akun Anda berisi data peringkat harian OSN terkini."
      confirmLabel="Ekspor ke Google Sheets"
      (confirmed)="confirmSheetsExport()"
      (cancelled)="confirmAction.set(null)"
    />

    <app-confirm-dialog
      [open]="confirmAction() === 'gmail'"
      title="Kirim Email Melalui Akun Gmail Anda?"
      description="Pesan notifikasi OSN berikut akan dikirim langsung menggunakan alamat Gmail Anda yang terhubung."
      [detail]="'Kepada: ' + gmailForm.controls.to.value + ' · Subjek: ' + gmailForm.controls.subject.value"
      confirmLabel="Kirim Email Sekarang"
      (confirmed)="confirmGmailSend()"
      (cancelled)="confirmAction.set(null)"
    />

    <app-confirm-dialog
      [open]="removeSessionTarget() !== null"
      title="Hapus Sesi Akun WhatsApp?"
      [description]="
        'Anda yakin ingin menghapus sesi akun ' + (removeSessionTarget()?.label ?? '') + '?'
      "
      detail="Akun WhatsApp lainnya tetap aktif dan terhubung."
      confirmLabel="Hapus Sesi"
      (confirmed)="confirmRemoveWaSession()"
      (cancelled)="removeSessionTarget.set(null)"
    />
  `,
})
export class IntegrationsView {
  private readonly fb = inject(FormBuilder);
  readonly firebase = inject(FirebaseClient);
  readonly osnData = inject(OsnData);

  readonly bidangList = OSN_BIDANG_LIST;
  readonly syncing = signal(false);
  readonly savingBridge = signal(false);
  readonly showParticipantImport = signal(false);
  readonly showInfoForm = signal(false);
  readonly webhookResponse = signal<string | null>(null);
  readonly confirmAction = signal<'sheets' | 'gmail' | null>(null);
  readonly removeSessionTarget = signal<{id: string; label: string} | null>(null);
  readonly contactsList = signal<{name: string; detail: string}[]>([]);
  readonly searchParticipantQuery = signal('');

  readonly searchParticipantControl = new FormControl('', {nonNullable: true});
  readonly bulkJsonControl = new FormControl('', {nonNullable: true});

  readonly bridgeForm = this.fb.nonNullable.group({
    apiBaseUrl: ['https://ujiancbt.ai.studio'],
    participantsEndpoint: ['/api/admin/data', [Validators.required]],
    infoEndpoint: ['/api/config/public', [Validators.required]],
    syncApiKey: [''],
    autoSyncIntervalSeconds: [60, [Validators.required]],
  });

  readonly participantForm = this.fb.nonNullable.group({
    idPeserta: ['', [Validators.required]],
    nomorWa: ['', [Validators.required]],
    namaSiswa: ['', [Validators.required]],
    namaWali: [''],
    sekolah: ['Sekolah Terdaftar'],
    jenjangKelas: ['Kelas 5 SD'],
    bidang: ['Matematika'],
    statusSimulasi: ['Belum Simulasi'],
    jadwalUjian: [''],
    ruangUjian: [''],
  });

  readonly infoForm = this.fb.nonNullable.group({
    kategori: ['pengumuman' as SyncedGeneralInfoItem['kategori']],
    judul: ['', [Validators.required]],
    konten: ['', [Validators.required]],
  });

  readonly webhookForm = this.fb.nonNullable.group({
    participantName: ['Kevin Gunawan', [Validators.required]],
    school: ['SMA Sutomo 1 Medan', [Validators.required]],
    bidang: ['Informatika' as OsnBidang],
    sessionTitle: ['Sinkronisasi Portal Tryout OSN-P #4', [Validators.required]],
    correctCount: [9, [Validators.required]],
    totalCount: [10, [Validators.required]],
  });

  readonly gmailForm = this.fb.nonNullable.group({
    to: ['olimpiadesiswanasionalofficial@gmail.com', [Validators.required, Validators.email]],
    subject: ['Laporan Perkembangan Skor & Jadwal OSN Harian'],
    body: [
      'Halo Kontingen OSN, hasil latihan harian dan jadwal simulasi terbaru telah tersedia di Dashboard OSN & Bot WhatsApp.',
    ],
  });

  readonly statusLabel = computed(() => {
    const s = this.osnData.externalBridge().config.syncStatus;
    if (s === 'terhubung') return 'Terhubung & Tersinkron';
    if (s === 'sinkronisasi') return 'Menyinkronkan...';
    if (s === 'gagal') return 'Gagal Sinkron';
    return 'Menunggu URL Live / Push';
  });

  readonly statusBadgeClass = computed(() => {
    const s = this.osnData.externalBridge().config.syncStatus;
    if (s === 'terhubung') return 'bg-[#E7FCE3] text-[#008069]';
    if (s === 'gagal') return 'bg-rose-50 text-rose-700 border border-rose-200';
    return 'bg-amber-50 text-amber-800 border border-amber-200';
  });

  readonly filteredSyncedParticipants = computed(() => {
    const list = this.osnData.externalBridge().participants;
    const q = this.searchParticipantQuery().trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.idPeserta.toLowerCase().includes(q) ||
        p.namaSiswa.toLowerCase().includes(q) ||
        p.namaWali.toLowerCase().includes(q) ||
        p.nomorWa.toLowerCase().includes(q) ||
        p.sekolah.toLowerCase().includes(q) ||
        p.bidang.toLowerCase().includes(q),
    );
  });

  readonly webhookSnippetPreview = computed(() => {
    const cfg = this.osnData.externalBridge().config;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://URL-BOT-WA-ANDA';
    return `await fetch('${origin}/api/external-app/webhook', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-sync-token': '${cfg.inboundWebhookToken || 'TOKEN_SINKRON'}'
  },
  body: JSON.stringify({
    participants: [{ idPeserta, namaSiswa, namaWali, nomorWa, sekolah, jenjangKelas, bidang, statusPendaftaran, statusSimulasi, jadwalUjian, ruangUjian, skorTerakhir }],
    infoItems: [{ id, kategori: 'jadwal', judul, konten }]
  })
});`;
  });

  readonly exportPreviewTab = signal<'exams' | 'registered' | 'learning'>('exams');
  private bridgeConfigSynced = false;

  constructor() {
    void this.osnData.loadCbtExportBundle();

    this.searchParticipantControl.valueChanges.subscribe((val) => {
      this.searchParticipantQuery.set(val);
    });

    effect(() => {
      const cfg = this.osnData.externalBridge().config;
      if (!cfg.updatedAt) return;
      if (!this.bridgeConfigSynced || !this.bridgeForm.dirty) {
        this.bridgeForm.patchValue(
          {
            apiBaseUrl: cfg.apiBaseUrl,
            participantsEndpoint: cfg.participantsEndpoint,
            infoEndpoint: cfg.infoEndpoint,
            syncApiKey: cfg.syncApiKey,
            autoSyncIntervalSeconds: cfg.autoSyncIntervalSeconds,
          },
          {emitEvent: false},
        );
        this.bridgeConfigSynced = true;
      }
    });
  }

  async saveBridgeConfig(): Promise<void> {
    if (this.bridgeForm.invalid) return;
    this.savingBridge.set(true);
    try {
      const v = this.bridgeForm.getRawValue();
      await this.osnData.updateExternalBridgeConfig(v);
      this.bridgeForm.markAsPristine();
    } finally {
      this.savingBridge.set(false);
    }
  }

  async syncExternalNow(): Promise<void> {
    if (this.bridgeForm.dirty) {
      await this.saveBridgeConfig();
    }
    await this.osnData.syncExternalAppNow();
  }

  async applyCbtOsnPreset(): Promise<void> {
    this.bridgeForm.patchValue({
      apiBaseUrl: 'https://ujiancbt.ai.studio',
      participantsEndpoint: '/api/admin/data',
      infoEndpoint: '/api/config/public',
      autoSyncIntervalSeconds: 15,
    });
    this.savingBridge.set(true);
    try {
      const v = this.bridgeForm.getRawValue();
      await this.osnData.updateExternalBridgeConfig({
        ...v,
        targetAppName: 'Dashboard Login CBT OSN (ATMA)',
        enabled: true,
      });
      this.bridgeForm.markAsPristine();
    } finally {
      this.savingBridge.set(false);
    }
  }

  async toggleBridgeEnabled(): Promise<void> {
    const current = this.osnData.externalBridge().config.enabled;
    await this.osnData.updateExternalBridgeConfig({enabled: !current});
  }

  copyWebhookToken(): void {
    const tok = this.osnData.externalBridge().config.inboundWebhookToken;
    if (typeof navigator !== 'undefined' && navigator.clipboard && tok) {
      void navigator.clipboard.writeText(tok);
    }
    this.osnData.showBanner('success', 'Token webhook push disalin ke clipboard.');
  }

  copyWebhookSnippet(): void {
    const code = this.webhookSnippetPreview();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(code);
    }
    this.osnData.showBanner(
      'success',
      'Snippet kode integrasi untuk app 8a591da2 disalin ke clipboard.',
    );
  }

  async onAddSingleParticipant(): Promise<void> {
    if (this.participantForm.invalid) {
      this.osnData.showBanner(
        'error',
        'Lengkapi minimal ID Peserta, Nomor WA, dan Nama Siswa.',
      );
      return;
    }
    const v = this.participantForm.getRawValue();
    await this.osnData.importExternalParticipants({
      participants: [
        {
          ...v,
          statusPendaftaran: 'Terdaftar',
        },
      ],
    });
    this.participantForm.reset({
      idPeserta: '',
      nomorWa: '',
      namaSiswa: '',
      namaWali: '',
      sekolah: 'Sekolah Terdaftar',
      jenjangKelas: 'Kelas 5 SD',
      bidang: 'Matematika',
      statusSimulasi: 'Belum Simulasi',
      jadwalUjian: '',
      ruangUjian: '',
    });
  }

  async onImportBulkJson(): Promise<void> {
    const rawJson = this.bulkJsonControl.value.trim();
    if (!rawJson) {
      this.osnData.showBanner('error', 'Tempelkan JSON array/objek peserta terlebih dahulu.');
      return;
    }
    try {
      await this.osnData.importExternalParticipants({rawJson});
      this.bulkJsonControl.setValue('');
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Format JSON peserta tidak valid.',
      );
    }
  }

  async onAddInfoItem(): Promise<void> {
    if (this.infoForm.invalid) {
      this.osnData.showBanner('error', 'Judul dan isi informasi wajib diisi.');
      return;
    }
    await this.osnData.saveExternalInfoItem(this.infoForm.getRawValue());
    this.infoForm.reset({
      kategori: 'pengumuman',
      judul: '',
      konten: '',
    });
  }

  async refreshQrAndReconnect(): Promise<void> {
    await this.osnData.refreshWaQr();
  }

  async onCreateQuickWaSession(): Promise<void> {
    const count = this.osnData.waSessionsSnapshot().sessions.length || 1;
    await this.osnData.createWaSession(`Akun OSN ${count + 1}`);
  }

  requestRemoveWaSession(id: string, label: string): void {
    this.removeSessionTarget.set({id, label});
  }

  async confirmRemoveWaSession(): Promise<void> {
    const target = this.removeSessionTarget();
    this.removeSessionTarget.set(null);
    if (!target) return;
    await this.osnData.removeWaSession(target.id, false);
  }

  async toggleConfigFlag(flag: 'autoReplyEnabled' | 'autoNotifySchedule'): Promise<void> {
    const current = this.osnData.botConfig()[flag];
    await this.osnData.updateBotConfig({[flag]: !current});
  }

  copyEndpoint(path: string): void {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const full = `${origin}${path}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(full);
    }
    this.osnData.showBanner('success', `Endpoint ${path} disalin ke clipboard.`);
  }

  async onSendWebhook(): Promise<void> {
    if (this.webhookForm.invalid) return;
    this.syncing.set(true);
    try {
      const v = this.webhookForm.getRawValue();
      const res = await this.osnData.triggerApiWebhook({
        action: 'sync_score',
        ...v,
      });
      this.webhookResponse.set(JSON.stringify(res, null, 2));
    } catch (err: unknown) {
      this.webhookResponse.set(
        JSON.stringify({error: err instanceof Error ? err.message : 'Error'}, null, 2),
      );
    } finally {
      this.syncing.set(false);
    }
  }

  requestSheetsExport(): void {
    if (!this.firebase.workspaceToken()) {
      this.osnData.showBanner(
        'error',
        'Masuk dengan Google terlebih dahulu untuk membuat Google Sheets.',
      );
      return;
    }
    this.confirmAction.set('sheets');
  }

  async confirmSheetsExport(): Promise<void> {
    this.confirmAction.set(null);
    try {
      const res = await this.osnData.exportLeaderboardToSheets();
      this.osnData.showBanner(
        'success',
        `Spreadsheet Leaderboard berhasil dibuat (${res.spreadsheetUrl ?? 'siap dibuka'}).`,
      );
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat Google Sheets.',
      );
    }
  }

  requestGmailSend(): void {
    if (!this.firebase.workspaceToken()) {
      this.osnData.showBanner(
        'error',
        'Masuk dengan Google terlebih dahulu untuk mengirim email melalui Gmail.',
      );
      return;
    }
    if (this.gmailForm.invalid) return;
    this.confirmAction.set('gmail');
  }

  async confirmGmailSend(): Promise<void> {
    this.confirmAction.set(null);
    try {
      await this.osnData.sendGmailNotification(this.gmailForm.getRawValue());
      this.osnData.showBanner('success', 'Email notifikasi OSN berhasil dikirim via Gmail.');
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Gagal mengirim email via Gmail.',
      );
    }
  }

  async loadContacts(): Promise<void> {
    if (!this.firebase.workspaceToken()) {
      this.osnData.showBanner(
        'error',
        'Masuk dengan Google terlebih dahulu untuk membaca Google Contacts.',
      );
      return;
    }
    try {
      const data = await this.osnData.fetchGoogleContacts();
      const mapped = (data.connections ?? []).map((p) => ({
        name: p.names?.[0]?.displayName || 'Kontak Tanpa Nama',
        detail:
          p.phoneNumbers?.[0]?.value ||
          p.emailAddresses?.[0]?.value ||
          'Tanpa detail',
      }));
      this.contactsList.set(mapped);
      this.osnData.showBanner(
        'success',
        `${mapped.length} kontak berhasil dimuat dari Google Contacts.`,
      );
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat Google Contacts.',
      );
    }
  }
}
