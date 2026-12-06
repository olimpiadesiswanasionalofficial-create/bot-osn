import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {OSN_BIDANG_LIST, type OsnBidang} from '../core/osn-models';
import {OsnData} from '../services/osn-data';

@Component({
  selector: 'app-leaderboard-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, DatePipe],
  template: `
    <div class="space-y-6">
      <!-- Top 3 Daily Podium -->
      <section aria-label="Podium Harian OSN" class="grid grid-cols-1 gap-4 md:grid-cols-3">
        @for (entry of podiumEntries(); track entry.participantUid) {
          <article class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span class="font-semibold text-slate-900">Peringkat #{{ entry.rank }}</span>
              <span>{{ entry.tierLabel }}</span>
            </div>
            <h3 class="mt-2 truncate text-lg font-bold text-slate-900">
              {{ entry.participantName }}
            </h3>
            <p class="truncate text-xs text-slate-500">
              {{ entry.school }} · {{ entry.bidang }}
            </p>
            <div class="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
              <div>
                <span class="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                  {{ entry.dailyPoints }}
                </span>
                <span class="ml-1 text-xs text-slate-500">pts hari ini</span>
              </div>
              <span class="font-mono text-xs font-medium text-slate-700 tabular-nums">
                Akurasi {{ entry.accuracyPct }}% · Streak {{ entry.streakDays }}
              </span>
            </div>
          </article>
        }
      </section>

      <!-- Main Grid: Competitive Table + Real-Time Score Form -->
      <div class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- Leaderboard Table -->
        <section class="rounded-2xl border border-slate-200 bg-white xl:col-span-8">
          <div class="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 class="text-base font-semibold text-slate-900">
                Leaderboard Kompetitif Harian
              </h2>
              <p class="text-xs text-slate-500">
                Diperbarui secara real-time setiap jawaban Bot WhatsApp &amp; kuis dashboard
              </p>
            </div>
            <div class="flex items-center gap-2">
              <label for="lb-search" class="sr-only">Cari peserta</label>
              <input
                id="lb-search"
                type="search"
                [value]="searchQuery()"
                (input)="searchQuery.set($any($event.target).value)"
                placeholder="Cari peserta atau sekolah..."
                class="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none sm:w-56"
              />
            </div>
          </div>

          <!-- Bidang Segmented Filter -->
          <div class="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
            <button
              type="button"
              (click)="osnData.activeBidangFilter.set('Semua')"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              [class]="
                osnData.activeBidangFilter() === 'Semua'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              "
            >
              Semua Bidang
            </button>
            @for (b of bidangList; track b) {
              <button
                type="button"
                (click)="osnData.activeBidangFilter.set(b)"
                class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                [class]="
                  osnData.activeBidangFilter() === b
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                "
              >
                {{ b }}
              </button>
            }
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm" data-testid="leaderboard-table">
              <thead>
                <tr class="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th class="px-5 py-3">Rank</th>
                  <th class="px-4 py-3">Peserta &amp; Sekolah</th>
                  <th class="px-4 py-3">Bidang</th>
                  <th class="px-4 py-3 text-right">Skor Harian</th>
                  <th class="px-4 py-3 text-right">Akurasi</th>
                  <th class="px-4 py-3 text-right">Streak</th>
                  <th class="px-5 py-3 text-right">Kategori</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (row of displayedRows(); track row.participantUid) {
                  <tr class="transition-colors hover:bg-slate-50/80">
                    <td class="px-5 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                      #{{ row.rank }}
                    </td>
                    <td class="px-4 py-3">
                      <div class="font-medium text-slate-900">{{ row.participantName }}</div>
                      <div class="text-xs text-slate-500">{{ row.school }}</div>
                    </td>
                    <td class="px-4 py-3 text-slate-700">{{ row.bidang }}</td>
                    <td class="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      {{ row.dailyPoints }} pts
                    </td>
                    <td class="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {{ row.accuracyPct }}%
                    </td>
                    <td class="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                      {{ row.streakDays }}
                    </td>
                    <td class="px-5 py-3 text-right text-xs font-medium text-slate-700">
                      {{ row.tierLabel }}
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7" class="px-5 py-10 text-center text-sm text-slate-500">
                      Belum ada peserta pada filter bidang ini.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Real-Time Score Report Form & Live Feed -->
        <aside class="space-y-6 xl:col-span-4">
          <section class="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 class="text-base font-semibold text-slate-900">
              Laporkan Skor Latihan Real-Time
            </h3>
            <p class="mt-1 text-xs text-slate-500">
              Catat hasil tryout peserta untuk memperbarui papan peringkat &amp; memicu notifikasi.
            </p>

            <form [formGroup]="scoreForm" (ngSubmit)="onSubmitScore()" class="mt-4 space-y-3">
              <div>
                <label for="score-name" class="block text-xs font-medium text-slate-700">
                  Nama Peserta
                </label>
                <input
                  id="score-name"
                  type="text"
                  formControlName="participantName"
                  placeholder="Contoh: Bagas Pratama"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="score-school" class="block text-xs font-medium text-slate-700">
                    Sekolah
                  </label>
                  <input
                    id="score-school"
                    type="text"
                    formControlName="school"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label for="score-bidang" class="block text-xs font-medium text-slate-700">
                    Bidang
                  </label>
                  <select
                    id="score-bidang"
                    formControlName="bidang"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    @for (b of bidangList; track b) {
                      <option [value]="b">{{ b }}</option>
                    }
                  </select>
                </div>
              </div>

              <div>
                <label for="score-session" class="block text-xs font-medium text-slate-700">
                  Judul Sesi Latihan
                </label>
                <input
                  id="score-session"
                  type="text"
                  formControlName="sessionTitle"
                  placeholder="Contoh: Tryout Kombinatorik OSN-P"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label for="score-correct" class="block text-xs font-medium text-slate-700">
                    Jawaban Benar
                  </label>
                  <input
                    id="score-correct"
                    type="number"
                    formControlName="correctCount"
                    min="0"
                    max="500"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label for="score-total" class="block text-xs font-medium text-slate-700">
                    Total Soal
                  </label>
                  <input
                    id="score-total"
                    type="number"
                    formControlName="totalCount"
                    min="1"
                    max="500"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              @if (formError()) {
                <p class="text-xs font-medium text-rose-600">{{ formError() }}</p>
              }

              <button
                type="submit"
                [disabled]="submitting()"
                class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">add_chart</mat-icon>
                <span>{{ submitting() ? 'Menyimpan...' : 'Kirim Laporan Skor' }}</span>
              </button>
            </form>
          </section>

          <section class="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 class="text-sm font-semibold text-slate-900">Aktivitas Skor Terkini</h3>
            <div class="mt-3 divide-y divide-slate-100">
              @for (s of recentScores(); track s.id) {
                <div class="py-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="truncate text-sm font-medium text-slate-900">
                      {{ s.participantName }}
                    </span>
                    <span class="font-mono text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                      +{{ s.scoreEarned }} pts
                    </span>
                  </div>
                  <p class="mt-0.5 truncate text-xs text-slate-500">
                    {{ s.bidang }} · {{ s.correctCount }}/{{ s.totalCount }} benar ·
                    {{ s.createdAt | date: 'HH:mm' }}
                  </p>
                </div>
              }
            </div>
          </section>
        </aside>
      </div>
    </div>
  `,
})
export class LeaderboardView {
  private readonly fb = inject(FormBuilder);
  readonly osnData = inject(OsnData);

  readonly bidangList = OSN_BIDANG_LIST;
  readonly searchQuery = signal('');
  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);

  readonly podiumEntries = computed(() =>
    this.osnData.filteredLeaderboard().slice(0, 3),
  );

  readonly displayedRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const list = this.osnData.filteredLeaderboard();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.participantName.toLowerCase().includes(q) ||
        item.school.toLowerCase().includes(q) ||
        item.bidang.toLowerCase().includes(q),
    );
  });

  readonly recentScores = computed(() =>
    (this.osnData.summary()?.scores ?? []).slice(0, 6),
  );

  readonly scoreForm = this.fb.nonNullable.group({
    participantName: ['', [Validators.required, Validators.minLength(2)]],
    school: ['SMA Negeri 1', [Validators.required]],
    bidang: ['Matematika' as OsnBidang, [Validators.required]],
    sessionTitle: ['', [Validators.required, Validators.minLength(3)]],
    correctCount: [8, [Validators.required, Validators.min(0)]],
    totalCount: [10, [Validators.required, Validators.min(1)]],
  });

  async onSubmitScore(): Promise<void> {
    this.formError.set(null);
    if (this.scoreForm.invalid) {
      this.formError.set('Lengkapi seluruh kolom laporan skor dengan benar.');
      return;
    }

    const val = this.scoreForm.getRawValue();
    if (val.correctCount > val.totalCount) {
      this.formError.set('Jumlah jawaban benar tidak boleh melebihi total soal.');
      return;
    }

    this.submitting.set(true);
    try {
      await this.osnData.submitScoreReport({
        participantName: val.participantName,
        school: val.school,
        bidang: val.bidang,
        sessionTitle: val.sessionTitle,
        correctCount: Number(val.correctCount),
        totalCount: Number(val.totalCount),
        source: 'dashboard_quiz',
      });
      this.scoreForm.patchValue({
        participantName: '',
        sessionTitle: '',
      });
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.formError.set(e?.error?.error || e?.message || 'Gagal menyimpan skor.');
    } finally {
      this.submitting.set(false);
    }
  }
}
