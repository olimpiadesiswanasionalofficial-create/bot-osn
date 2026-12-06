import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {FormControl, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {MessageCategory, MessageSentiment} from '../core/osn-models';
import {MESSAGE_CATEGORY_LABELS} from '../core/wa-analytics';
import {OsnData} from '../services/osn-data';

@Component({
  selector: 'app-analytics-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, MatIconModule],
  template: `
    <div class="space-y-6" data-testid="analytics-view">
      <!-- Top Header -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 class="font-display text-xl font-bold tracking-tight text-slate-900">
              Analitik &amp; Identifikasi Pesan Masuk WhatsApp
            </h2>
            <p class="mt-1 text-sm text-slate-500">
              Klasifikasi niat pesan wali murid secara otomatis, target balasan AI minimal 90%, pemantauan antrean cepat, dan cross-check live Dashboard Login CBT OSN (https://ujiancbt.ai.studio/).
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="refresh-analytics-btn"
              (click)="refreshNow()"
              [disabled]="osnData.analyticsLoading()"
              class="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <mat-icon
                class="!text-[18px] !w-[18px] !h-[18px]"
                [class.animate-spin]="osnData.analyticsLoading()"
              >
                refresh
              </mat-icon>
              <span>{{ osnData.analyticsLoading() ? 'Memuat...' : 'Segarkan Analitik' }}</span>
            </button>
          </div>
        </div>
      </section>

      @if (summary(); as s) {
        <!-- 4 KPI Strip -->
        <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Pesan Masuk</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">inbox</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {{ s.totalIncoming }}
            </p>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              {{ s.uniqueContacts }} kontak · {{ s.privateCount }} pribadi · {{ s.groupCount }} grup
            </p>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Tingkat Balasan AI (Target ≥ 90%)</span>
              <mat-icon
                class="!text-[18px] !w-[18px] !h-[18px]"
                [class]="s.totalIncoming === 0 || s.successRatePct >= 90 ? 'text-emerald-600' : 'text-amber-600'"
              >
                verified
              </mat-icon>
            </div>
            <div class="mt-2 flex items-baseline justify-between gap-2">
              <p
                class="font-mono text-2xl font-bold tabular-nums"
                [class]="s.totalIncoming === 0 || s.successRatePct >= 90 ? 'text-emerald-700' : 'text-amber-700'"
              >
                {{ s.successRatePct }}%
              </p>
              <span
                data-testid="analytics-sla-status"
                class="rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold"
                [class]="
                  s.totalIncoming === 0 || s.successRatePct >= 90
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                "
              >
                {{ s.totalIncoming === 0 || s.successRatePct >= 90 ? 'SLA ≥ 90% TERJAGA' : 'BELUM 90%' }}
              </span>
            </div>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              {{ s.sentCount }} terkirim · {{ s.failedCount }} gagal · {{ s.skippedCount }} dilewati
            </p>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Kecepatan Respons AI</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-slate-700">speed</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {{ s.avgResponseMs }} ms
            </p>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              Puncak paralel {{ s.queueStats.maxConcurrentObserved }} pesan bersamaan
            </p>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Antrean Anti-Spam (Queue)</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">queue</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold text-[#008069] tabular-nums">
              {{ s.queueStats.completed }} selesai
            </p>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              {{ s.queueStats.queued }} antre · {{ s.queueStats.processing }} proses · {{ s.queueStats.retried }} retry
            </p>
          </div>
        </section>

        <!-- Category Identification & Sentiment/Funnel Summary -->
        <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <!-- Left: Intent Categories -->
          <div class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-7">
            <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <h3 class="text-base font-bold text-slate-900">
                  Identifikasi Kategori Pesan Masuk
                </h3>
                <p class="text-xs text-slate-500">
                  Pemetaan otomatis topik pertanyaan Ayah/Bunda &amp; peserta OSN
                </p>
              </div>
              <span class="font-mono text-xs text-slate-500 tabular-nums">
                {{ s.categoryBreakdown.length }} kategori aktif
              </span>
            </div>

            <div class="mt-4 space-y-3.5">
              @for (item of s.categoryBreakdown; track item.category) {
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-medium text-slate-800">{{ item.label }}</span>
                    <span class="font-mono text-slate-600 tabular-nums">
                      {{ item.count }} pesan ({{ item.percentage }}%)
                    </span>
                  </div>
                  <div class="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      class="h-full rounded-full bg-[#00A884] transition-all duration-300"
                      [style.width.%]="item.percentage"
                    ></div>
                  </div>
                </div>
              } @empty {
                <p class="py-6 text-center text-xs text-slate-500">
                  Belum ada data kategori pesan masuk.
                </p>
              }
            </div>
          </div>

          <!-- Right: Sentiment, Funnel & Sync Status -->
          <div class="space-y-6 xl:col-span-5">
            <div class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 class="text-base font-bold text-slate-900">
                Sentimen Wali &amp; Deteksi Frustrasi
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Memantau emosi orang tua untuk eskalasi cepat ke admin manusia
              </p>

              <div class="mt-4 grid grid-cols-3 gap-3">
                <div class="rounded-xl bg-emerald-50/70 p-3">
                  <p class="text-[11px] font-medium text-emerald-800">Antusias</p>
                  <p class="mt-1 font-mono text-xl font-bold text-emerald-900 tabular-nums">
                    {{ s.sentimentCounts.antusias }}
                  </p>
                </div>
                <div class="rounded-xl bg-amber-50/80 p-3">
                  <p class="text-[11px] font-medium text-amber-800">Bingung / Kendala</p>
                  <p class="mt-1 font-mono text-xl font-bold text-amber-900 tabular-nums">
                    {{ s.sentimentCounts.bingung_frustrasi }}
                  </p>
                </div>
                <div class="rounded-xl bg-slate-100 p-3">
                  <p class="text-[11px] font-medium text-slate-600">Netral</p>
                  <p class="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {{ s.sentimentCounts.netral }}
                  </p>
                </div>
              </div>
            </div>

            <div class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-base font-bold text-slate-900">
                  Funnel &amp; Cross-Check CBT OSN
                </h3>
                <span class="font-mono text-xs font-semibold text-[#008069] tabular-nums">
                  {{ s.externalParticipantCount }} DB peserta
                </span>
              </div>
              <p class="mt-0.5 text-xs text-slate-500">
                Status bridge (<code class="font-mono">https://ujiancbt.ai.studio/</code>): <span class="font-semibold text-slate-700">{{ s.externalSyncStatus }}</span>
              </p>

              <div class="mt-4 space-y-2">
                @for (f of s.funnelBreakdown; track f.phase) {
                  <div class="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs">
                    <span class="font-medium text-slate-700">{{ formatPhaseLabel(f.phase) }}</span>
                    <span class="font-mono font-semibold text-slate-900 tabular-nums">
                      {{ f.count }} kontak
                    </span>
                  </div>
                } @empty {
                  <p class="py-4 text-center text-xs text-slate-500">
                    Belum ada state peserta terekam.
                  </p>
                }
              </div>
            </div>
          </div>
        </section>

        <!-- Detailed Message Identification Table -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
            <div>
              <h3 class="text-base font-bold text-slate-900">
                Log Identifikasi Pesan Masuk Real-Time
              </h3>
              <p class="text-xs text-slate-500">
                Menampilkan {{ filteredRecords().length }} dari {{ s.records.length }} pesan terakhir yang dianalisis sistem
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <label for="an-search" class="sr-only">Cari pesan atau pengirim</label>
              <input
                id="an-search"
                type="search"
                [formControl]="searchControl"
                placeholder="Cari pengirim, isi pesan, atau tag..."
                class="h-9 w-56 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
              />

              <label for="an-cat" class="sr-only">Filter kategori pesan</label>
              <select
                id="an-cat"
                [formControl]="categoryControl"
                class="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#00A884] focus:outline-none"
              >
                <option value="all">Semua Kategori</option>
                @for (cat of categoryKeys; track cat) {
                  <option [value]="cat">{{ getCategoryLabel(cat) }}</option>
                }
              </select>

              <label for="an-sent" class="sr-only">Filter sentimen pesan</label>
              <select
                id="an-sent"
                [formControl]="sentimentControl"
                class="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#00A884] focus:outline-none"
              >
                <option value="all">Semua Sentimen</option>
                <option value="antusias">Antusias</option>
                <option value="bingung_frustrasi">Bingung / Kendala</option>
                <option value="netral">Netral</option>
              </select>
            </div>
          </div>

          @if (filteredRecords().length === 0) {
            <div class="py-12 text-center">
              <mat-icon class="!text-[36px] !w-[36px] !h-[36px] text-slate-300">analytics</mat-icon>
              <p class="mt-2 text-sm font-medium text-slate-700">
                Belum ada riwayat pesan masuk yang cocok
              </p>
              <p class="mt-1 text-xs text-slate-500">
                Setiap pesan WhatsApp yang masuk ke perangkat tertaut akan langsung diklasifikasikan dan tercatat di tabel ini.
              </p>
            </div>
          } @else {
            <div class="mt-4 overflow-x-auto">
              <table class="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr class="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th class="py-2.5 pr-3">Waktu</th>
                    <th class="py-2.5 px-3">Pengirim</th>
                    <th class="py-2.5 px-3">Pesan &amp; Tag Topik</th>
                    <th class="py-2.5 px-3">Kategori</th>
                    <th class="py-2.5 px-3">Sentimen</th>
                    <th class="py-2.5 pl-3 text-right">Status &amp; Latensi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  @for (rec of filteredRecords(); track rec.id) {
                    <tr class="hover:bg-slate-50/70">
                      <td class="py-3 pr-3 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {{ rec.timestamp | date: 'dd/MM HH:mm:ss' }}
                      </td>
                      <td class="py-3 px-3">
                        <p class="font-semibold text-slate-900">{{ rec.senderName }}</p>
                        <p class="font-mono text-[11px] text-slate-500 tabular-nums">
                          {{ rec.phoneNumber }} · {{ rec.scope }}
                          @if (rec.matchedParticipantId) {
                            <span class="font-semibold text-[#008069]"> · {{ rec.matchedParticipantId }}</span>
                          }
                        </p>
                      </td>
                      <td class="max-w-xs py-3 px-3">
                        <p class="line-clamp-2 text-slate-800">
                          {{ rec.rawText || (rec.hasMedia ? '[Lampiran Media/Foto]' : '-') }}
                        </p>
                        @if (rec.topicTags.length > 0) {
                          <p class="mt-0.5 font-mono text-[10px] text-slate-500">
                            #{{ rec.topicTags.join(' #') }}
                          </p>
                        }
                      </td>
                      <td class="py-3 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {{ getCategoryLabel(rec.category) }}
                      </td>
                      <td
                        class="py-3 px-3 font-semibold whitespace-nowrap"
                        [class]="
                          rec.sentiment === 'antusias'
                            ? 'text-emerald-700'
                            : rec.sentiment === 'bingung_frustrasi'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        "
                      >
                        {{ formatSentiment(rec.sentiment) }}
                      </td>
                      <td class="py-3 pl-3 text-right whitespace-nowrap">
                        <p
                          class="font-semibold"
                          [class]="
                            rec.status === 'terkirim'
                              ? 'text-[#008069]'
                              : rec.status === 'gagal'
                                ? 'text-rose-700'
                                : 'text-slate-500'
                          "
                        >
                          {{ rec.status.toUpperCase() }} ({{ rec.repliedBy }})
                        </p>
                        <p class="font-mono text-[11px] text-slate-500 tabular-nums">
                          {{ rec.queueLatencyMs }} ms
                        </p>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      } @else {
        <div class="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat data analitik pesan masuk...
        </div>
      }
    </div>
  `,
})
export class AnalyticsView {
  readonly osnData = inject(OsnData);

  readonly searchControl = new FormControl('', {nonNullable: true});
  readonly categoryControl = new FormControl<'all' | MessageCategory>('all', {nonNullable: true});
  readonly sentimentControl = new FormControl<'all' | MessageSentiment>('all', {nonNullable: true});

  private readonly searchText = signal('');
  private readonly selectedCategory = signal<'all' | MessageCategory>('all');
  private readonly selectedSentiment = signal<'all' | MessageSentiment>('all');

  readonly categoryKeys = Object.keys(MESSAGE_CATEGORY_LABELS) as MessageCategory[];
  readonly summary = computed(() => this.osnData.analyticsSummary());

  readonly filteredRecords = computed(() => {
    const records = this.summary()?.records ?? [];
    const q = this.searchText().trim().toLowerCase();
    const cat = this.selectedCategory();
    const sent = this.selectedSentiment();

    return records.filter((r) => {
      if (cat !== 'all' && r.category !== cat) return false;
      if (sent !== 'all' && r.sentiment !== sent) return false;
      if (!q) return true;
      return (
        r.senderName.toLowerCase().includes(q) ||
        r.phoneNumber.toLowerCase().includes(q) ||
        r.rawText.toLowerCase().includes(q) ||
        (r.matchedParticipantId ?? '').toLowerCase().includes(q) ||
        r.topicTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  });

  constructor() {
    this.searchControl.valueChanges.subscribe((val) => this.searchText.set(val));
    this.categoryControl.valueChanges.subscribe((val) => this.selectedCategory.set(val));
    this.sentimentControl.valueChanges.subscribe((val) => this.selectedSentiment.set(val));
    void this.osnData.loadAnalytics();
  }

  async refreshNow(): Promise<void> {
    await this.osnData.loadAnalytics();
  }

  getCategoryLabel(cat: MessageCategory): string {
    return MESSAGE_CATEGORY_LABELS[cat] ?? cat;
  }

  formatSentiment(s: MessageSentiment): string {
    if (s === 'antusias') return 'Antusias';
    if (s === 'bingung_frustrasi') return 'Bingung / Kendala';
    return 'Netral';
  }

  formatPhaseLabel(phase: string): string {
    const map: Record<string, string> = {
      prospek_iklan: 'Prospek / Sapaan Awal',
      panduan_langkah_1: 'Panduan Pendaftaran',
      panduan_langkah_2: 'Proses Registrasi',
      konfirmasi_id_simulasi: 'Konfirmasi ID & Simulasi',
      siap_simulasi: 'Siap Ujian Simulasi',
      penyisihan_reminder: 'Persiapan Penyisihan',
      closing_final: 'Menuju Babak Final',
    };
    return map[phase] ?? phase;
  }
}
