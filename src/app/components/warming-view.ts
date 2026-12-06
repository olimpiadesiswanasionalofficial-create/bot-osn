import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {FormBuilder, FormControl, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {WarmMessageMode, WarmTargetItem} from '../core/osn-models';
import {
  formatWarmCountdownSeconds,
  formatWarmIntervalLabel,
} from '../core/wa-warming';
import {OsnData} from '../services/osn-data';

@Component({
  selector: 'app-warming-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ReactiveFormsModule, MatIconModule],
  template: `
    <div class="space-y-6" data-testid="warming-view">
      <!-- Header & Master Auto-Warm Toggle -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 class="font-display text-xl font-bold tracking-tight text-slate-900">
              Warm Pesan WhatsApp Otomatis 24/7
            </h2>
            <p class="mt-1 text-sm text-slate-500">
              Mengirim pesan motivasi unik penuh emoji secara otomatis di latar belakang setiap jeda {{ intervalDisplayLabel() }} secara bergantian dengan jaminan pesan selalu berbeda satu sama lain.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="toggle-auto-warm-btn"
              (click)="toggleAutoWarmEnabled()"
              [disabled]="osnData.warmBusy()"
              class="inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
              [class]="
                snapshot()?.config?.enabled
                  ? 'border-[#00A884] bg-[#E7FCE3] text-[#008069]'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              "
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                {{ snapshot()?.config?.enabled ? 'local_fire_department' : 'pause_circle' }}
              </mat-icon>
              <span>
                {{
                  snapshot()?.config?.enabled
                    ? 'Auto-Warm: AKTIF'
                    : 'Auto-Warm: NONAKTIF'
                }}
              </span>
            </button>

            <button
              type="button"
              data-testid="trigger-warm-now-btn"
              (click)="triggerNow()"
              [disabled]="osnData.warmBusy()"
              class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#00A884] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#008069] disabled:opacity-50 whitespace-nowrap"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">send</mat-icon>
              <span>{{ osnData.warmBusy() ? 'Memproses...' : 'Kirim Warm Sekarang' }}</span>
            </button>
          </div>
        </div>
      </section>

      @if (snapshot(); as s) {
        <!-- 4 KPI Strip -->
        <section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Nomor Tujuan Terdaftar</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">contacts</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {{ s.stats.activeTargets }} / {{ s.stats.totalTargets }}
            </p>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              Aktif menerima warm otomatis
            </p>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Terkirim Hari Ini (WIB)</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-emerald-600">mark_chat_read</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {{ s.stats.sentTodayTotal }}
            </p>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              @if (s.config.dailyLimitPerTarget <= 0) {
                Tanpa batas harian (terus menerus)
              } @else {
                Batas {{ s.config.dailyLimitPerTarget }} pesan / nomor / hari
              }
            </p>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Jeda &amp; Anti-Duplikat</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-slate-700">shuffle</mat-icon>
            </div>
            <p class="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {{ intervalDisplayLabel() }}
            </p>
            <p class="mt-1 text-xs text-slate-500 tabular-nums">
              {{ s.config.messageMode === 'ai_varied' ? 'Motivasi AI Unik + Emoji' : 'Pool Motivasi Unik + Emoji' }} · Total {{ s.stats.totalSentAllTime }}
            </p>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Latar Belakang &amp; Koneksi WA</span>
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">schedule</mat-icon>
            </div>
            <p class="mt-2 font-mono text-base font-bold text-slate-900 tabular-nums">
              @if (s.config.enabled && s.stats.activeTargets > 0 && nextRunCountdownText()) {
                {{ nextRunCountdownText() }}
              } @else if (s.config.enabled && s.stats.activeTargets === 0) {
                Menunggu Nomor Tujuan
              } @else {
                Siaga Manual
              }
            </p>
            <p class="mt-1 text-xs text-slate-500">
              Gateway WA:
              <span
                class="font-semibold"
                [class]="s.stats.waConnected ? 'text-emerald-700' : 'text-amber-700'"
              >
                {{ s.stats.waConnected ? 'Terhubung (Daemon 24/7)' : 'Menunggu Scan QR' }}
              </span>
            </p>
          </div>
        </section>

        <!-- Main 2-Column Workspace -->
        <section class="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <!-- Left: Destination Numbers Management -->
          <div class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-6">
            <div class="border-b border-slate-100 pb-3.5">
              <h3 class="text-base font-bold text-slate-900">
                1. Daftar Nomor Tujuan Warm
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Masukkan nomor WA tujuan satu per satu atau banyak sekaligus (pisahkan baris atau koma, contoh: <code class="font-mono">081234567890 - Admin 2</code>).
              </p>
            </div>

            <form [formGroup]="addTargetForm" (ngSubmit)="submitNewTargets()" class="space-y-3">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div class="sm:col-span-5">
                  <label for="warm-target-label" class="block text-xs font-medium text-slate-700">
                    Nama / Label Kontak
                  </label>
                  <input
                    id="warm-target-label"
                    type="text"
                    formControlName="label"
                    placeholder="Mis. Admin Cadangan"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div class="sm:col-span-7">
                  <label for="warm-target-phone" class="block text-xs font-medium text-slate-700">
                    Nomor WA Tujuan (Tunggal / Massal)
                  </label>
                  <textarea
                    id="warm-target-phone"
                    rows="3"
                    formControlName="phoneOrBulk"
                    placeholder="081234567890 atau beberapa baris:&#10;081234567890 - Admin 2&#10;628571112223 - Pembina Sekolah"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>
              </div>

              @if (targetFormError(); as tErr) {
                <p class="text-xs font-medium text-rose-600">{{ tErr }}</p>
              }

              <div class="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="submit"
                  data-testid="add-warm-target-btn"
                  [disabled]="addTargetForm.invalid || osnData.warmBusy()"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">person_add</mat-icon>
                  <span>Tambah Nomor Tujuan</span>
                </button>

                @if (syncedWaPrivateChats().length > 0) {
                  <div class="flex items-center gap-2">
                    <label for="quick-pick-wa" class="sr-only">Ambil dari kontak chat WhatsApp</label>
                    <select
                      id="quick-pick-wa"
                      [formControl]="quickPickControl"
                      (change)="addFromQuickPick()"
                      class="h-9 max-w-[210px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="">+ Ambil dari Chat WA...</option>
                      @for (c of syncedWaPrivateChats(); track c.jid) {
                        <option [value]="c.jid + '||' + c.name">
                          {{ c.name }} ({{ c.phoneNumber }})
                        </option>
                      }
                    </select>
                  </div>
                }
              </div>
            </form>

            <!-- Target List Table -->
            <div class="overflow-hidden rounded-xl border border-slate-200">
              <div class="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
                @for (t of s.targets; track t.id) {
                  <div
                    class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50"
                    [attr.data-testid]="'warm-target-row-' + t.phoneNumber"
                  >
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-2">
                        <span class="truncate text-xs font-semibold text-slate-900">
                          {{ t.label }}
                        </span>
                        <span aria-hidden="true" class="text-slate-300">·</span>
                        <span class="font-mono text-xs text-slate-600 tabular-nums">
                          {{ t.phoneNumber }}
                        </span>
                      </div>
                      <p class="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                        {{ t.enabled ? 'Aktif' : 'Dijeda' }}
                        <span aria-hidden="true"> · </span>
                        Hari ini {{ t.sentToday }}@if (s.config.dailyLimitPerTarget > 0) {/{{ s.config.dailyLimitPerTarget }}} @else { (∞)}
                        <span aria-hidden="true"> · </span>
                        Total {{ t.totalSent }} terkirim
                        @if (t.lastSentAt) {
                          <span aria-hidden="true"> · </span>
                          Terakhir {{ t.lastSentAt | date: 'dd MMM HH:mm:ss' : '+0700' }}
                        }
                      </p>
                      @if (t.lastError) {
                        <p class="mt-0.5 truncate text-[11px] text-amber-700">
                          {{ t.lastError }}
                        </p>
                      }
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        (click)="triggerNow(t.id)"
                        [disabled]="osnData.warmBusy()"
                        [attr.aria-label]="'Kirim warm sekarang ke ' + t.label"
                        title="Kirim 1 pesan warm ke nomor ini sekarang"
                        class="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-[#008069] hover:bg-emerald-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">send</mat-icon>
                        <span>Kirim</span>
                      </button>

                      <button
                        type="button"
                        (click)="toggleTarget(t.id)"
                        [attr.aria-label]="(t.enabled ? 'Jeda warm untuk ' : 'Aktifkan warm untuk ') + t.label"
                        [title]="t.enabled ? 'Jeda nomor ini' : 'Aktifkan nomor ini'"
                        class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">
                          {{ t.enabled ? 'pause' : 'play_arrow' }}
                        </mat-icon>
                      </button>

                      <button
                        type="button"
                        (click)="removeTarget(t.id)"
                        [attr.aria-label]="'Hapus ' + t.label"
                        title="Hapus nomor tujuan"
                        class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>
                } @empty {
                  <div class="px-4 py-8 text-center">
                    <mat-icon class="!text-[28px] !w-[28px] !h-[28px] text-slate-300">contact_phone</mat-icon>
                    <p class="mt-2 text-xs font-medium text-slate-700">
                      Belum ada nomor tujuan warm yang ditentukan
                    </p>
                    <p class="mt-0.5 text-[11px] text-slate-500">
                      Tambahkan nomor WA di formulir atas agar sistem dapat melakukan warm pesan otomatis sesuai jadwal.
                    </p>
                  </div>
                }
              </div>
            </div>
          </div>

          <!-- Right: Schedule, Anti-Spam Pacing & Message Content -->
          <div class="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-6">
            <div class="border-b border-slate-100 pb-3.5">
              <h3 class="text-base font-bold text-slate-900">
                2. Pengaturan Jeda ({{ intervalDisplayLabel() }}) &amp; Isi Pesan Motivasi
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Setiap pesan dijamin berbeda, penuh motivasi &amp; emoji, serta terus berjalan otomatis di latar belakang 24/7 meski browser ditutup (7200 detik = 2 jam).
              </p>
            </div>

            <form [formGroup]="configForm" (ngSubmit)="saveConfig()" class="space-y-4">
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label for="warm-min-seconds" class="block text-xs font-medium text-slate-700">
                    Jeda Acak Min (Detik)
                  </label>
                  <input
                    id="warm-min-seconds"
                    type="number"
                    min="5"
                    max="86400"
                    formControlName="minIntervalSeconds"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="warm-max-seconds" class="block text-xs font-medium text-slate-700">
                    Jeda Acak Maks (Detik)
                  </label>
                  <input
                    id="warm-max-seconds"
                    type="number"
                    min="5"
                    max="86400"
                    formControlName="maxIntervalSeconds"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="warm-daily-limit" class="block text-xs font-medium text-slate-700">
                    Batas / Hari (0 = Tanpa Batas)
                  </label>
                  <input
                    id="warm-daily-limit"
                    type="number"
                    min="0"
                    max="1000"
                    formControlName="dailyLimitPerTarget"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label for="warm-start-hour" class="block text-xs font-medium text-slate-700">
                    Jam Mulai (WIB)
                  </label>
                  <input
                    id="warm-start-hour"
                    type="time"
                    formControlName="activeHoursStart"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="warm-end-hour" class="block text-xs font-medium text-slate-700">
                    Jam Selesai (WIB)
                  </label>
                  <input
                    id="warm-end-hour"
                    type="time"
                    formControlName="activeHoursEnd"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="warm-mode" class="block text-xs font-medium text-slate-700">
                    Mode Kalimat Motivasi
                  </label>
                  <select
                    id="warm-mode"
                    formControlName="messageMode"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#00A884] focus:outline-none"
                  >
                    <option value="ai_varied">Motivasi AI Unik + Emoji (Anti-Duplikat)</option>
                    <option value="template_rotation">Pool Motivasi Unik + Emoji</option>
                  </select>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-5 pt-0.5 text-xs text-slate-700">
                <label class="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    formControlName="respectActiveHours"
                    class="h-4 w-4 rounded border-slate-300 text-[#00A884] focus:ring-[#00A884]"
                  />
                  <span>Batasi jam aktif WIB (nonaktifkan agar jalan 24/7)</span>
                </label>

                <label class="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    formControlName="simulateTyping"
                    class="h-4 w-4 rounded border-slate-300 text-[#00A884] focus:ring-[#00A884]"
                  />
                  <span>Simulasi mengetik sebelum kirim</span>
                </label>
              </div>

              @if (configForm.controls.messageMode.value === 'ai_varied') {
                <div>
                  <label for="warm-ai-topic" class="block text-xs font-medium text-slate-700">
                    Arahan Tema Motivasi AI (Selalu Berbeda Setiap Pesan)
                  </label>
                  <input
                    id="warm-ai-topic"
                    type="text"
                    formControlName="aiTopicHint"
                    placeholder="Pesan motivasi harian yang menggugah semangat, penuh doa baik & emoji"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
              } @else {
                <div>
                  <label for="warm-templates" class="block text-xs font-medium text-slate-700">
                    Daftar Pool Motivasi Unik (1 baris = 1 pesan · Variabel: {{ templateVarsHint }})
                  </label>
                  <textarea
                    id="warm-templates"
                    rows="4"
                    formControlName="templatesText"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>
              }

              <div class="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  data-testid="save-warm-config-btn"
                  [disabled]="configForm.invalid || osnData.warmBusy()"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                  <span>Simpan Pengaturan Warm</span>
                </button>

                <button
                  type="button"
                  data-testid="preview-warm-btn"
                  (click)="generatePreview()"
                  [disabled]="previewLoading()"
                  class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">visibility</mat-icon>
                  <span>{{ previewLoading() ? 'Menyusun...' : 'Buat Pratinjau Pesan' }}</span>
                </button>
              </div>
            </form>

            @if (previewResult(); as prev) {
              <div
                data-testid="warm-preview-box"
                class="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs"
              >
                <div class="flex items-center justify-between gap-2 text-[11px] font-medium text-emerald-900">
                  <span>
                    Pratinjau untuk {{ prev.target.label }} ({{ prev.target.phoneNumber }})
                  </span>
                  <span class="font-mono">
                    {{ prev.modeUsed === 'ai_varied' ? 'Variasi AI' : 'Template Rotasi' }}
                  </span>
                </div>
                <p class="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-800">
                  {{ prev.messageText }}
                </p>
              </div>
            }
          </div>
        </section>

        <!-- Execution Logs -->
        <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div class="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center">
            <div>
              <h3 class="text-base font-bold text-slate-900">
                Riwayat Pengiriman Warm Pesan
              </h3>
              <p class="text-xs text-slate-500">
                Menampilkan {{ filteredLogs().length }} dari {{ s.logs.length }} aktivitas pengiriman warm otomatis &amp; manual
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <label for="warm-log-search" class="sr-only">Cari riwayat warm pesan</label>
              <input
                id="warm-log-search"
                type="search"
                [formControl]="logSearchControl"
                placeholder="Cari nomor, label, atau isi pesan..."
                class="h-9 w-56 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
              />

              <label for="warm-log-status" class="sr-only">Filter status warm</label>
              <select
                id="warm-log-status"
                [formControl]="logStatusControl"
                class="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#00A884] focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="terkirim">Terkirim</option>
                <option value="menunggu_wa">Menunggu Scan QR</option>
                <option value="gagal">Gagal</option>
              </select>

              @if (s.logs.length > 0) {
                <button
                  type="button"
                  (click)="clearLogs()"
                  class="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_sweep</mat-icon>
                  <span>Bersihkan Log</span>
                </button>
              }
            </div>
          </div>

          <div class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th class="py-2.5 pr-3">Waktu</th>
                  <th class="py-2.5 pr-3">Nomor Tujuan</th>
                  <th class="py-2.5 pr-3">Isi Pesan Warm</th>
                  <th class="py-2.5 pr-3">Mode</th>
                  <th class="py-2.5 text-right">Status &amp; Keterangan</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (log of filteredLogs(); track log.id) {
                  <tr class="hover:bg-slate-50/80">
                    <td class="py-3 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {{ log.timestamp | date: 'dd MMM HH:mm:ss' : '+0700' }}
                    </td>
                    <td class="py-3 pr-3 whitespace-nowrap">
                      <p class="font-semibold text-slate-900">{{ log.targetLabel }}</p>
                      <p class="font-mono text-[11px] text-slate-500 tabular-nums">{{ log.phoneNumber }}</p>
                    </td>
                    <td class="max-w-[340px] py-3 pr-3">
                      <p class="line-clamp-2 text-slate-800">{{ log.messageText }}</p>
                    </td>
                    <td class="py-3 pr-3 whitespace-nowrap text-slate-600">
                      {{ log.mode === 'ai_varied' ? 'Motivasi AI Unik' : 'Motivasi Unik' }}
                    </td>
                    <td class="py-3 text-right">
                      <p
                        class="font-semibold"
                        [class]="
                          log.status === 'terkirim'
                            ? 'text-emerald-700'
                            : log.status === 'menunggu_wa'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        "
                      >
                        {{ formatLogStatus(log.status) }}
                      </p>
                      <p class="text-[11px] text-slate-500">{{ log.detail }}</p>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="py-10 text-center text-xs text-slate-500">
                      Belum ada riwayat pengiriman warm pesan. Tambahkan nomor tujuan dan klik "Kirim Warm Sekarang" atau aktifkan Auto-Warm.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      } @else {
        <div class="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat konfigurasi Auto-Warm Pesan WhatsApp...
        </div>
      }
    </div>
  `,
})
export class WarmingView {
  readonly osnData = inject(OsnData);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly templateVarsHint = '{{nama}}, {{waktu}}, {{hari}}, {{urutan}}';
  readonly snapshot = this.osnData.warmSnapshot;
  private readonly nowMs = signal<number>(Date.now());

  readonly targetFormError = signal<string | null>(null);
  readonly previewLoading = signal<boolean>(false);
  readonly previewResult = signal<{
    target: WarmTargetItem;
    messageText: string;
    modeUsed: WarmMessageMode;
  } | null>(null);

  readonly quickPickControl = new FormControl('', {nonNullable: true});
  readonly logSearchControl = new FormControl('', {nonNullable: true});
  readonly logStatusControl = new FormControl('all', {nonNullable: true});
  private readonly logSearchTerm = signal('');
  private readonly logStatusFilter = signal('all');

  readonly addTargetForm = this.fb.nonNullable.group({
    label: [''],
    phoneOrBulk: ['', [Validators.required, Validators.minLength(8)]],
  });

  readonly configForm = this.fb.nonNullable.group({
    minIntervalSeconds: [7200, [Validators.required, Validators.min(5), Validators.max(86400)]],
    maxIntervalSeconds: [7200, [Validators.required, Validators.min(5), Validators.max(86400)]],
    dailyLimitPerTarget: [0, [Validators.required, Validators.min(0), Validators.max(1000)]],
    respectActiveHours: [false],
    activeHoursStart: ['00:00', [Validators.required]],
    activeHoursEnd: ['23:59', [Validators.required]],
    simulateTyping: [true],
    messageMode: ['ai_varied' as WarmMessageMode],
    aiTopicHint: [''],
    templatesText: [''],
  });

  readonly intervalDisplayLabel = computed(() => {
    const cfg = this.snapshot()?.config;
    return formatWarmIntervalLabel(
      cfg?.minIntervalSeconds ?? 7200,
      cfg?.maxIntervalSeconds ?? 7200,
    );
  });

  readonly nextRunCountdownText = computed(() => {
    const s = this.snapshot();
    if (!s?.config.enabled || !s.config.nextRunAt) return null;
    const nextMs = Date.parse(s.config.nextRunAt);
    if (Number.isNaN(nextMs)) return null;
    const diffSec = Math.max(0, Math.ceil((nextMs - this.nowMs()) / 1000));
    return formatWarmCountdownSeconds(diffSec);
  });

  readonly syncedWaPrivateChats = computed(() =>
    this.osnData
      .realWaState()
      .chats.filter((c) => !c.isGroup && c.phoneNumber.length >= 8)
      .slice(0, 30),
  );

  readonly filteredLogs = computed(() => {
    const s = this.snapshot();
    if (!s) return [];
    const q = this.logSearchTerm().trim().toLowerCase();
    const st = this.logStatusFilter();
    return s.logs.filter((log) => {
      if (st !== 'all' && log.status !== st) return false;
      if (!q) return true;
      return (
        log.targetLabel.toLowerCase().includes(q) ||
        log.phoneNumber.toLowerCase().includes(q) ||
        log.messageText.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q)
      );
    });
  });

  constructor() {
    const ticker = setInterval(() => {
      this.nowMs.set(Date.now());
    }, 1000);
    this.destroyRef.onDestroy(() => clearInterval(ticker));

    this.logSearchControl.valueChanges.subscribe((v) => this.logSearchTerm.set(v));
    this.logStatusControl.valueChanges.subscribe((v) => this.logStatusFilter.set(v));

    effect(() => {
      const snap = this.snapshot();
      if (!snap) return;
      if (!this.configForm.dirty) {
        this.configForm.patchValue(
          {
            minIntervalSeconds: snap.config.minIntervalSeconds ?? 7200,
            maxIntervalSeconds: snap.config.maxIntervalSeconds ?? 7200,
            dailyLimitPerTarget: snap.config.dailyLimitPerTarget ?? 0,
            respectActiveHours: snap.config.respectActiveHours,
            activeHoursStart: snap.config.activeHoursStart,
            activeHoursEnd: snap.config.activeHoursEnd,
            simulateTyping: snap.config.simulateTyping,
            messageMode: snap.config.messageMode,
            aiTopicHint: snap.config.aiTopicHint,
            templatesText: snap.config.templates.join('\n'),
          },
          {emitEvent: false},
        );
      }
    });
  }

  async submitNewTargets(): Promise<void> {
    if (this.addTargetForm.invalid) return;
    this.targetFormError.set(null);
    const val = this.addTargetForm.getRawValue();
    try {
      await this.osnData.addWarmTargets({
        phoneOrBulk: val.phoneOrBulk,
        label: val.label || undefined,
      });
      this.addTargetForm.reset({label: '', phoneOrBulk: ''});
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal menambahkan nomor tujuan warm. Periksa format nomor.';
      this.targetFormError.set(msg);
    }
  }

  async addFromQuickPick(): Promise<void> {
    const val = this.quickPickControl.value;
    if (!val) return;
    const [jid, name] = val.split('||');
    this.quickPickControl.setValue('', {emitEvent: false});
    if (!jid) return;
    try {
      await this.osnData.addWarmTargets({
        phoneOrBulk: jid,
        label: name || undefined,
      });
    } catch {
      // handled gracefully
    }
  }

  async toggleAutoWarmEnabled(): Promise<void> {
    const current = this.snapshot()?.config.enabled ?? false;
    await this.osnData.updateWarmConfig({enabled: !current});
  }

  async saveConfig(): Promise<void> {
    if (this.configForm.invalid) return;
    const raw = this.configForm.getRawValue();
    const minSec = Math.max(5, Number(raw.minIntervalSeconds) || 7200);
    const maxSec = Math.max(minSec, Number(raw.maxIntervalSeconds) || 7200);
    const templates = raw.templatesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    await this.osnData.updateWarmConfig({
      minIntervalSeconds: minSec,
      maxIntervalSeconds: maxSec,
      dailyLimitPerTarget: Math.max(0, Number(raw.dailyLimitPerTarget) || 0),
      respectActiveHours: Boolean(raw.respectActiveHours),
      activeHoursStart: raw.activeHoursStart,
      activeHoursEnd: raw.activeHoursEnd,
      simulateTyping: Boolean(raw.simulateTyping),
      messageMode: raw.messageMode,
      aiTopicHint: raw.aiTopicHint,
      ...(templates.length > 0 ? {templates} : {}),
    });
    this.configForm.markAsPristine();
  }

  async generatePreview(): Promise<void> {
    this.previewLoading.set(true);
    try {
      const res = await this.osnData.previewWarmMessage();
      this.previewResult.set(res);
    } finally {
      this.previewLoading.set(false);
    }
  }

  async triggerNow(targetId?: string): Promise<void> {
    await this.osnData.triggerWarmNow({targetId});
  }

  async toggleTarget(id: string): Promise<void> {
    await this.osnData.toggleWarmTarget(id);
  }

  async removeTarget(id: string): Promise<void> {
    await this.osnData.deleteWarmTarget(id);
  }

  async clearLogs(): Promise<void> {
    await this.osnData.clearWarmLogs();
  }

  formatLogStatus(status: string): string {
    switch (status) {
      case 'terkirim':
        return 'Terkirim';
      case 'menunggu_wa':
        return 'Menunggu Scan QR';
      case 'gagal':
        return 'Gagal';
      default:
        return 'Dilewati';
    }
  }
}
