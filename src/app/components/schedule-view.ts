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
import {
  OSN_BIDANG_LIST,
  type CompetitionItem,
  type OsnBidang,
  type OsnStage,
} from '../core/osn-models';
import {FirebaseClient} from '../services/firebase-client';
import {OsnData} from '../services/osn-data';
import {ConfirmDialog} from './confirm-dialog';

@Component({
  selector: 'app-schedule-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, DatePipe, ConfirmDialog],
  template: `
    <div class="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <!-- Competition Schedule List -->
      <section class="rounded-2xl border border-slate-200 bg-white xl:col-span-7">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
          <div>
            <h2 class="text-base font-semibold text-slate-900">
              Pemantauan Jadwal Kompetisi OSN
            </h2>
            <p class="text-xs text-slate-500">
              Sinkronisasi jadwal OSN-K, OSN-P, OSN-N dengan pengingat Bot WA &amp; Google Calendar
            </p>
          </div>
          <span class="font-mono text-xs text-slate-500 tabular-nums">
            {{ competitions().length }} agenda aktif
          </span>
        </div>

        <div class="divide-y divide-slate-100">
          @for (comp of competitions(); track comp.id) {
            <article class="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span class="font-semibold text-slate-900">{{ comp.stage }}</span>
                  <span aria-hidden="true">·</span>
                  <span>{{ comp.bidang }}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    class="font-medium"
                    [class]="
                      comp.status === 'Berlangsung'
                        ? 'text-emerald-700'
                        : comp.status === 'Pendaftaran'
                          ? 'text-amber-700'
                          : 'text-slate-700'
                    "
                  >
                    {{ comp.status }}
                  </span>
                </div>
                <h3 class="mt-1 text-sm font-semibold text-slate-900">{{ comp.title }}</h3>
                <p class="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                  {{ comp.eventDate }} · {{ comp.location }}
                </p>
                <p class="mt-1 text-xs text-slate-500">
                  Notifikasi: {{ comp.notifyWhatsapp ? 'WhatsApp Aktif' : 'WA Nonaktif' }} ·
                  {{ comp.notifyEmail ? 'Email Aktif' : 'Email Nonaktif' }}
                </p>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  (click)="requestCalendarSync(comp)"
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">event_available</mat-icon>
                  <span>Ke Calendar</span>
                </button>
                <button
                  type="button"
                  (click)="deleteComp(comp.id)"
                  [attr.aria-label]="'Hapus jadwal ' + comp.title"
                  class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete_outline</mat-icon>
                </button>
              </div>
            </article>
          } @empty {
            <p class="p-8 text-center text-sm text-slate-500">
              Belum ada jadwal kompetisi tersimpan.
            </p>
          }
        </div>
      </section>

      <!-- Add Schedule & Notification History -->
      <aside class="space-y-6 xl:col-span-5">
        <section class="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 class="text-base font-semibold text-slate-900">Tambah Jadwal &amp; Pengingat</h3>
          <form [formGroup]="compForm" (ngSubmit)="onAddCompetition()" class="mt-4 space-y-3">
            <div>
              <label for="comp-title" class="block text-xs font-medium text-slate-700">
                Nama Kompetisi / Tahapan
              </label>
              <input
                id="comp-title"
                type="text"
                formControlName="title"
                placeholder="Contoh: Uji Coba OSN-P Informatika"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="comp-stage" class="block text-xs font-medium text-slate-700">
                  Tahap
                </label>
                <select
                  id="comp-stage"
                  formControlName="stage"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="OSN-K">OSN-K</option>
                  <option value="OSN-P">OSN-P</option>
                  <option value="OSN-N">OSN-N</option>
                  <option value="Pelatnas">Pelatnas</option>
                </select>
              </div>
              <div>
                <label for="comp-bidang" class="block text-xs font-medium text-slate-700">
                  Bidang
                </label>
                <select
                  id="comp-bidang"
                  formControlName="bidang"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="Semua Bidang">Semua Bidang</option>
                  @for (b of bidangList; track b) {
                    <option [value]="b">{{ b }}</option>
                  }
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="comp-date" class="block text-xs font-medium text-slate-700">
                  Waktu Pelaksanaan
                </label>
                <input
                  id="comp-date"
                  type="text"
                  formControlName="eventDate"
                  placeholder="2026-12-05 08:00 WIB"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label for="comp-location" class="block text-xs font-medium text-slate-700">
                  Lokasi / Platform
                </label>
                <input
                  id="comp-location"
                  type="text"
                  formControlName="location"
                  placeholder="Portal Daring ANBK"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-5 pt-1">
              <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  formControlName="notifyWhatsapp"
                  class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Kirim Broadcast Bot WA</span>
              </label>
              <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  formControlName="notifyEmail"
                  class="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Aktifkan Pengingat Email</span>
              </label>
            </div>

            @if (formError()) {
              <p class="text-xs font-medium text-rose-600">{{ formError() }}</p>
            }

            <button
              type="submit"
              [disabled]="saving()"
              class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">add_alert</mat-icon>
              <span>{{ saving() ? 'Menyimpan...' : 'Simpan Jadwal & Aktifkan Notifikasi' }}</span>
            </button>
          </form>
        </section>

        <!-- Real-Time Notification Dispatch Feed -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="text-sm font-semibold text-slate-900">Riwayat Notifikasi Otomatis</h3>
            <span class="font-mono text-xs text-slate-500 tabular-nums">
              {{ notifications().length }} log
            </span>
          </div>
          <div class="mt-3 max-h-80 space-y-3 overflow-y-auto pr-1">
            @for (n of notifications(); track n.id) {
              <div class="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                <div class="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span class="font-semibold text-slate-700">
                    {{ n.recipientChannel.toUpperCase() }} · {{ n.recipientName }}
                  </span>
                  <span class="font-mono tabular-nums">{{ n.createdAt | date: 'HH:mm' }}</span>
                </div>
                <p class="mt-1 text-xs font-semibold text-slate-900">{{ n.title }}</p>
                <p class="mt-0.5 text-xs leading-relaxed text-slate-600">{{ n.body }}</p>
              </div>
            }
          </div>
        </section>
      </aside>
    </div>

    <app-confirm-dialog
      [open]="pendingCalendarComp() !== null"
      title="Tambahkan ke Google Calendar?"
      description="Aplikasi akan membuat acara pengingat kompetisi pada Google Calendar utama Anda dengan izin akses pengguna."
      [detail]="pendingCalendarComp()?.title || ''"
      confirmLabel="Sinkronkan ke Calendar"
      (confirmed)="confirmCalendarSync()"
      (cancelled)="pendingCalendarComp.set(null)"
    />
  `,
})
export class ScheduleView {
  private readonly fb = inject(FormBuilder);
  private readonly firebase = inject(FirebaseClient);
  readonly osnData = inject(OsnData);

  readonly bidangList = OSN_BIDANG_LIST;
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly pendingCalendarComp = signal<CompetitionItem | null>(null);

  readonly competitions = computed(() => this.osnData.summary()?.competitions ?? []);
  readonly notifications = computed(
    () => this.osnData.summary()?.notifications ?? [],
  );

  readonly compForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3)]],
    stage: ['OSN-P' as OsnStage],
    bidang: ['Semua Bidang' as OsnBidang | 'Semua Bidang'],
    eventDate: ['2026-12-12 08:00 WIB', [Validators.required]],
    location: ['Daring Nasional', [Validators.required]],
    notifyWhatsapp: [true],
    notifyEmail: [true],
  });

  async onAddCompetition(): Promise<void> {
    this.formError.set(null);
    if (this.compForm.invalid) {
      this.formError.set('Lengkapi judul, tanggal, dan lokasi kompetisi.');
      return;
    }

    const v = this.compForm.getRawValue();
    this.saving.set(true);
    try {
      await this.osnData.createCompetition({
        ...v,
        status: 'Terjadwal',
      });
      this.compForm.patchValue({title: ''});
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.formError.set(
        e?.error?.error || e?.message || 'Gagal menyimpan jadwal kompetisi.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async deleteComp(id: number): Promise<void> {
    await this.osnData.deleteCompetition(id);
  }

  requestCalendarSync(comp: CompetitionItem): void {
    if (!this.firebase.workspaceToken()) {
      this.osnData.showBanner(
        'error',
        'Masuk dengan Google terlebih dahulu untuk menyinkronkan ke Google Calendar.',
      );
      return;
    }
    this.pendingCalendarComp.set(comp);
  }

  async confirmCalendarSync(): Promise<void> {
    const comp = this.pendingCalendarComp();
    this.pendingCalendarComp.set(null);
    if (!comp) return;
    try {
      await this.osnData.syncCompetitionToCalendar(comp);
      this.osnData.showBanner(
        'success',
        `Jadwal "${comp.title}" berhasil ditambahkan ke Google Calendar Anda.`,
      );
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Gagal sinkronisasi ke Google Calendar.',
      );
    }
  }
}
