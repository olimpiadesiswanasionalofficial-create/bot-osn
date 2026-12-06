import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {
  AutomationAutoReplyRule,
  ContactLabelRecord,
  ScheduledMessageItem,
  ScheduledMessageStatus,
  ScheduledRecurrence,
} from '../core/osn-models';
import {OsnData} from '../services/osn-data';

type AutomationSubTab = 'auto_reply' | 'schedule_message' | 'contact_tracking';

const ALL_SCHEDULE_STATUSES: ScheduledMessageStatus[] = [
  'Pending',
  'Completed',
  'Resent',
  'Send failed',
  'Overdue',
  'Check send result',
];

@Component({
  selector: 'app-automation-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, DatePipe],
  template: `
    <div
      class="rounded-2xl border border-slate-200 bg-white shadow-xs"
      data-testid="automation-view"
    >
      <!-- Top Header -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
        <div>
          <h2 class="font-display text-lg font-bold text-slate-900">Automation</h2>
          <p class="mt-0.5 text-xs text-slate-500">
            Kelola balasan kata kunci otomatis, penjadwalan pesan WhatsApp, dan pelacakan label kontak CBT OSN.
          </p>
        </div>
        <div class="flex items-center gap-2 text-xs">
          <button
            type="button"
            (click)="osnData.loadAutomation()"
            class="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50"
          >
            <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">refresh</mat-icon>
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      <!-- Sub-Navigation Tabs matching Reference -->
      <nav
        class="flex flex-wrap items-center gap-6 border-b border-slate-200 px-6"
        role="tablist"
        aria-label="Tab Automation"
      >
        <button
          type="button"
          role="tab"
          data-testid="auto-tab-autoreply"
          [attr.aria-selected]="subTab() === 'auto_reply'"
          (click)="subTab.set('auto_reply')"
          class="border-b-2 py-3 text-sm font-medium transition-colors whitespace-nowrap"
          [class]="
            subTab() === 'auto_reply'
              ? 'border-[#22C55E] text-[#16A34A]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          "
        >
          Auto Reply
        </button>

        <button
          type="button"
          role="tab"
          data-testid="auto-tab-schedule"
          [attr.aria-selected]="subTab() === 'schedule_message'"
          (click)="subTab.set('schedule_message')"
          class="border-b-2 py-3 text-sm font-medium transition-colors whitespace-nowrap"
          [class]="
            subTab() === 'schedule_message'
              ? 'border-[#22C55E] text-[#16A34A]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          "
        >
          Schedule Message
        </button>

        <button
          type="button"
          role="tab"
          data-testid="auto-tab-broadcast"
          (click)="openBroadcast.emit()"
          class="border-b-2 border-transparent py-3 text-sm font-medium text-slate-600 transition-colors hover:text-[#16A34A] whitespace-nowrap"
        >
          Broadcast Message
        </button>

        <button
          type="button"
          role="tab"
          data-testid="auto-tab-tracking"
          [attr.aria-selected]="subTab() === 'contact_tracking'"
          (click)="subTab.set('contact_tracking')"
          class="border-b-2 py-3 text-sm font-medium transition-colors whitespace-nowrap"
          [class]="
            subTab() === 'contact_tracking'
              ? 'border-[#22C55E] text-[#16A34A]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          "
        >
          Contact tracking ({{ osnData.labelsSnapshot().contacts.length }})
        </button>
      </nav>

      <!-- TAB 1: AUTO REPLY -->
      @if (subTab() === 'auto_reply') {
        <div class="space-y-4 p-6" data-testid="automation-autoreply-panel">
          <!-- Auto Reply Setting Card -->
          <div class="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
            <div class="flex items-center gap-2.5">
              <mat-icon class="!text-[20px] !w-[20px] !h-[20px] text-[#16A34A]">smart_toy</mat-icon>
              <span class="text-sm font-semibold text-slate-800">Auto Reply Setting</span>
            </div>

            <div class="flex items-center gap-3">
              <span class="text-xs font-medium text-slate-500">Start or stop</span>
              <button
                type="button"
                role="switch"
                data-testid="auto-reply-master-toggle"
                [attr.aria-checked]="osnData.automationSnapshot().autoReplyEnabled"
                aria-label="Start or stop Auto Reply"
                (click)="toggleAutoReplyMaster()"
                class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                [class]="
                  osnData.automationSnapshot().autoReplyEnabled
                    ? 'bg-[#22C55E]'
                    : 'bg-slate-300'
                "
              >
                <span
                  class="inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform"
                  [class]="
                    osnData.automationSnapshot().autoReplyEnabled
                      ? 'translate-x-5'
                      : 'translate-x-0.5'
                  "
                ></span>
              </button>
            </div>
          </div>

          <!-- Info Banner: Menu 0-9 PDF + WA AI Diluar Template -->
          <div class="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0 text-[#16A34A] mt-0.5">
              auto_awesome
            </mat-icon>
            <div class="min-w-0 flex-1 space-y-0.5">
              <p class="font-semibold text-emerald-900">
                Rangkuman Auto-Reply Menu 0–9 Aktif &amp; WA AI Menjawab Pertanyaan di Luar Template
              </p>
              <p class="text-[11px] leading-relaxed text-emerald-800">
                <span class="font-semibold">Menu 1–9</span> berada di prioritas atas dan <span class="font-semibold">Menu 0</span> di prioritas bawah sesuai dokumen resmi. Semua pertanyaan spesifik di luar template Menu (cek status/nilai anak, kendala teknis, atau tanya jawab aturan) otomatis dijawab dinamis oleh <span class="font-semibold">WA AI</span> berdasar <span class="font-semibold">Panduan 200 FAQ</span>, <span class="font-semibold">Panduan Pengguna ATMA OSN 2026</span>, dan sinkronisasi <span class="font-semibold">DASHBOARD LOGIN CBT OSN</span>.
              </p>
            </div>
          </div>

          <!-- Mode Switcher & + Add Keywords Reply -->
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                data-testid="mode-matching-keywords-btn"
                (click)="setAutoReplyMode('matching_keywords')"
                class="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
                [class]="
                  osnData.automationSnapshot().autoReplyMode === 'matching_keywords'
                    ? 'border border-[#22C55E] bg-emerald-50/60 text-[#16A34A]'
                    : 'text-slate-600 hover:text-slate-900'
                "
              >
                Matching Keywords
              </button>
              <button
                type="button"
                data-testid="mode-reply-all-btn"
                (click)="setAutoReplyMode('reply_all')"
                title="Balas semua chat pribadi masuk menggunakan template Reply All sebelum dialihkan ke AI."
                class="inline-flex items-center gap-1 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors"
                [class]="
                  osnData.automationSnapshot().autoReplyMode === 'reply_all'
                    ? 'border border-[#22C55E] bg-emerald-50/60 text-[#16A34A]'
                    : 'text-slate-600 hover:text-slate-900'
                "
              >
                <span>Reply All</span>
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] text-slate-400">info</mat-icon>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="apply-osn-preset-btn"
                [disabled]="osnData.automationBusy()"
                (click)="onApplyOsnPreset()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-[#16A34A] transition-colors hover:bg-emerald-100 disabled:opacity-50"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">menu_book</mat-icon>
                <span>Terapkan Menu 0–9 PDF</span>
              </button>

              <button
                type="button"
                data-testid="add-keywords-reply-btn"
                (click)="openNewRuleModal()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22C55E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#16A34A]"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">add</mat-icon>
                <span>Add Keywords Reply</span>
              </button>
            </div>
          </div>

          @if (osnData.automationSnapshot().autoReplyMode === 'reply_all') {
            <div class="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <label for="reply-all-tpl" class="text-xs font-semibold text-emerald-900">
                  Template Balasan Mode "Reply All" (Sapaan Wajib: Bunda/Ayah)
                </label>
                <button
                  type="button"
                  (click)="saveReplyAllTemplate()"
                  class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#00A884] px-3 text-xs font-semibold text-white hover:bg-[#008069]"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">save</mat-icon>
                  <span>Simpan Template</span>
                </button>
              </div>
              <textarea
                id="reply-all-tpl"
                rows="3"
                [value]="replyAllDraft()"
                (input)="replyAllDraft.set($any($event.target).value)"
                class="w-full rounded-lg border border-emerald-200 bg-white p-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
              ></textarea>
            </div>
          }

          <!-- Rules Table -->
          <div class="overflow-x-auto rounded-xl border border-slate-200">
            <table class="w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th class="px-4 py-3 font-semibold">Reply Template</th>
                  <th class="px-4 py-3 font-semibold">Keywords</th>
                  <th class="px-4 py-3 font-semibold">Message type</th>
                  <th class="px-4 py-3 font-semibold">Status</th>
                  <th class="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (rule of osnData.automationSnapshot().rules; track rule.id) {
                  <tr class="hover:bg-slate-50/70">
                    <td class="max-w-[360px] px-4 py-3 align-top text-slate-800">
                      @if (rule.menuTitle) {
                        <div class="mb-1 flex flex-wrap items-center gap-1.5">
                          <span class="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-[#15803D]">
                            {{ rule.menuTitle }}
                          </span>
                          <span
                            class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                            [class]="
                              (rule.priority ?? 100) >= 900
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-sky-50 text-sky-700 border border-sky-200'
                            "
                          >
                            {{ (rule.priority ?? 100) >= 900 ? 'Prioritas Bawah' : 'Prioritas Atas' }}
                          </span>
                        </div>
                      }
                      <p class="line-clamp-3 whitespace-pre-line leading-relaxed">
                        {{ rule.replyTemplate }}
                      </p>
                      <div class="mt-1 flex flex-wrap items-center gap-1.5">
                        <span class="font-mono text-[10px] text-slate-400">
                          Dipicu {{ rule.hitCount }}x · {{ rule.matchMode === 'exact' ? 'Persis' : 'Mengandung kata' }}
                        </span>
                        @if (rule.targetLabel) {
                          <span
                            class="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                            [style.background-color]="getLabelColor(rule.targetLabel)"
                          >
                            Label: {{ rule.targetLabel }}
                          </span>
                        }
                      </div>
                    </td>
                    <td class="max-w-[220px] px-4 py-3 align-top text-slate-700">
                      <p class="whitespace-pre-line leading-relaxed">{{ rule.keywords }}</p>
                    </td>
                    <td class="px-4 py-3 align-top text-slate-700 whitespace-nowrap">
                      {{ rule.messageType }}
                    </td>
                    <td class="px-4 py-3 align-top">
                      <button
                        type="button"
                        role="switch"
                        [attr.aria-checked]="rule.status"
                        [attr.aria-label]="'Toggle rule ' + rule.keywords"
                        (click)="osnData.toggleAutomationRule(rule.id)"
                        class="relative inline-flex h-5 w-9 cursor-pointer items-center rounded-full transition-colors"
                        [class]="rule.status ? 'bg-[#22C55E]' : 'bg-slate-300'"
                      >
                        <span
                          class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                          [class]="rule.status ? 'translate-x-4' : 'translate-x-0.5'"
                        ></span>
                      </button>
                    </td>
                    <td class="px-4 py-3 text-right align-top whitespace-nowrap">
                      <div class="inline-flex items-center gap-1">
                        <button
                          type="button"
                          (click)="openEditRuleModal(rule)"
                          aria-label="Edit aturan Auto Reply"
                          class="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">edit</mat-icon>
                        </button>
                        <button
                          type="button"
                          (click)="osnData.deleteAutomationRule(rule.id)"
                          aria-label="Hapus aturan Auto Reply"
                          class="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_outline</mat-icon>
                        </button>
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="px-4 py-10 text-center text-slate-400">
                      No Data
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- TAB 2: SCHEDULE MESSAGE -->
      @if (subTab() === 'schedule_message') {
        <div class="space-y-4 p-6" data-testid="automation-schedule-panel">
          <!-- Search + Multi-Status Filter Row -->
          <div class="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start">
            <div class="lg:col-span-5">
              <label for="sched-search" class="sr-only">Cari jadwal pesan</label>
              <input
                id="sched-search"
                type="search"
                [value]="scheduleSearchDraft()"
                (input)="scheduleSearchDraft.set($any($event.target).value)"
                placeholder="Please enter schedule title or WhatsApp"
                class="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#22C55E] focus:outline-none"
              />
            </div>

            <div class="relative lg:col-span-5">
              <button
                type="button"
                (click)="statusDropdownOpen.set(!statusDropdownOpen())"
                class="flex min-h-10 w-full flex-wrap items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs"
              >
                <div class="flex flex-wrap items-center gap-1.5">
                  @for (st of selectedStatuses(); track st) {
                    <span class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      <span>{{ st }}</span>
                      <span
                        role="button"
                        tabindex="0"
                        (click)="$event.stopPropagation(); toggleStatusFilter(st)"
                        (keydown.enter)="$event.stopPropagation(); toggleStatusFilter(st)"
                        class="text-slate-400 hover:text-slate-700"
                      >
                        ×
                      </span>
                    </span>
                  } @empty {
                    <span class="text-slate-400">Semua status jadwal...</span>
                  }
                </div>
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-slate-400 shrink-0">
                  expand_more
                </mat-icon>
              </button>

              @if (statusDropdownOpen()) {
                <div class="absolute right-0 left-0 z-20 mt-1 rounded-xl border border-slate-200 bg-white p-2 shadow-md">
                  <div class="flex items-center justify-between border-b border-slate-100 pb-1.5 mb-1.5 text-[11px]">
                    <button
                      type="button"
                      (click)="selectAllStatuses()"
                      class="font-semibold text-[#16A34A] hover:underline"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      (click)="selectedStatuses.set([])"
                      class="text-slate-500 hover:underline"
                    >
                      Kosongkan
                    </button>
                  </div>
                  @for (st of allStatuses; track st) {
                    <label class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                      <input
                        type="checkbox"
                        [checked]="selectedStatuses().includes(st)"
                        (change)="toggleStatusFilter(st)"
                        class="h-3.5 w-3.5 accent-[#22C55E]"
                      />
                      <span class="text-slate-800">{{ st }}</span>
                    </label>
                  }
                </div>
              }
            </div>

            <div class="flex items-center gap-2 lg:col-span-2">
              <button
                type="button"
                data-testid="schedule-search-btn"
                (click)="applyScheduleSearch()"
                class="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#22C55E] px-4 text-xs font-semibold text-white hover:bg-[#16A34A]"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">search</mat-icon>
                <span>Search</span>
              </button>
            </div>
          </div>

          <!-- + Schedule Message & Delete Actions -->
          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="open-schedule-modal-btn"
              (click)="openNewScheduleModal()"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#22C55E] px-4 text-xs font-semibold text-white hover:bg-[#16A34A]"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">add</mat-icon>
              <span>Schedule Message</span>
            </button>

            <button
              type="button"
              data-testid="bulk-delete-schedule-btn"
              [disabled]="checkedScheduleIds().size === 0"
              (click)="onBulkDeleteSchedules()"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#FB7185] px-4 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-45"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete_outline</mat-icon>
              <span>Delete{{ checkedScheduleIds().size > 0 ? ' (' + checkedScheduleIds().size + ')' : '' }}</span>
            </button>
          </div>

          <!-- Schedule Table -->
          <div class="overflow-x-auto rounded-xl border border-slate-200">
            <table class="w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th class="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua jadwal"
                      [checked]="allVisibleSchedulesChecked()"
                      (change)="toggleCheckAllVisibleSchedules($any($event.target).checked)"
                      class="h-4 w-4 accent-[#22C55E]"
                    />
                  </th>
                  <th class="px-3 py-3 font-semibold">Send To</th>
                  <th class="px-3 py-3 font-semibold">Message Title</th>
                  <th class="px-3 py-3 font-semibold">Start Time</th>
                  <th class="px-3 py-3 font-semibold">Recurrence</th>
                  <th class="px-3 py-3 font-semibold">Status</th>
                  <th class="px-3 py-3 font-semibold">Message</th>
                  <th class="px-3 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (item of pagedSchedules(); track item.id) {
                  <tr class="hover:bg-slate-50/70">
                    <td class="px-3 py-3 align-top">
                      <input
                        type="checkbox"
                        [attr.aria-label]="'Pilih jadwal ' + item.messageTitle"
                        [checked]="checkedScheduleIds().has(item.id)"
                        (change)="toggleCheckSchedule(item.id, $any($event.target).checked)"
                        class="h-4 w-4 accent-[#22C55E]"
                      />
                    </td>
                    <td class="px-3 py-3 align-top font-mono text-[11px] text-slate-800">
                      @if (item.sendToType === 'label' && item.sendToLabel) {
                        <span class="font-sans font-semibold text-[#008069]">
                          Label: {{ item.sendToLabel }}
                        </span>
                      } @else {
                        <span>{{ item.sendTo }}</span>
                      }
                    </td>
                    <td class="px-3 py-3 align-top font-semibold text-slate-900">
                      {{ item.messageTitle }}
                    </td>
                    <td class="px-3 py-3 align-top font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {{ item.startTime | date: 'dd/MM/yyyy HH:mm' }}
                    </td>
                    <td class="px-3 py-3 align-top text-slate-700 whitespace-nowrap">
                      {{ item.recurrence }}
                    </td>
                    <td class="px-3 py-3 align-top whitespace-nowrap">
                      <span
                        class="inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold"
                        [class]="scheduleStatusClass(item.status)"
                      >
                        {{ item.status }}
                      </span>
                      @if (item.resultDetail) {
                        <p class="mt-1 max-w-[160px] truncate text-[10px] text-slate-500" [title]="item.resultDetail">
                          {{ item.resultDetail }}
                        </p>
                      }
                    </td>
                    <td class="max-w-[240px] px-3 py-3 align-top text-slate-700">
                      <p class="line-clamp-2 whitespace-pre-line">{{ item.messageBody }}</p>
                    </td>
                    <td class="px-3 py-3 text-right align-top whitespace-nowrap">
                      <button
                        type="button"
                        (click)="osnData.resendScheduledMessage(item.id)"
                        class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">replay</mat-icon>
                        <span>Resend</span>
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="8" class="px-4 py-14 text-center text-sm text-slate-400">
                      No Data
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Pagination Footer matching Reference -->
          <div class="flex flex-wrap items-center justify-end gap-3 pt-1 text-xs text-slate-600">
            <span class="font-mono tabular-nums">Total {{ filteredSchedules().length }}</span>
            <select
              aria-label="Jumlah baris per halaman"
              [value]="pageSize()"
              (change)="setPageSize($any($event.target).value)"
              class="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none"
            >
              <option value="10">10/page</option>
              <option value="20">20/page</option>
              <option value="50">50/page</option>
            </select>

            <div class="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Halaman sebelumnya"
                [disabled]="currentPage() <= 1"
                (click)="currentPage.set(currentPage() - 1)"
                class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chevron_left</mat-icon>
              </button>
              <span class="inline-flex h-8 min-w-[28px] items-center justify-center font-mono font-semibold text-[#16A34A]">
                {{ currentPage() }}
              </span>
              <button
                type="button"
                aria-label="Halaman berikutnya"
                [disabled]="currentPage() >= totalPages()"
                (click)="currentPage.set(currentPage() + 1)"
                class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chevron_right</mat-icon>
              </button>
            </div>

            <div class="inline-flex items-center gap-1.5">
              <span>Go to</span>
              <input
                type="number"
                min="1"
                [max]="totalPages()"
                [value]="currentPage()"
                (change)="goToPage($any($event.target).value)"
                class="h-8 w-14 rounded-lg border border-slate-200 bg-white px-2 text-center font-mono text-xs text-slate-900 focus:border-[#22C55E] focus:outline-none"
              />
            </div>
          </div>
        </div>
      }

      <!-- TAB 4: CONTACT TRACKING & AUTO LABELS CBT OSN -->
      @if (subTab() === 'contact_tracking') {
        <div class="space-y-4 p-6" data-testid="automation-tracking-panel">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2.5">
              <input
                type="search"
                [value]="trackingSearch()"
                (input)="trackingSearch.set($any($event.target).value)"
                placeholder="Cari nomor WA, nama siswa, ID CBT..."
                class="h-9 w-64 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#22C55E] focus:outline-none"
              />
              <select
                aria-label="Filter berdasarkan label"
                [value]="trackingLabelFilter()"
                (change)="trackingLabelFilter.set($any($event.target).value)"
                class="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-[#22C55E] focus:outline-none"
              >
                <option value="">Semua Label ({{ osnData.labelsSnapshot().contacts.length }})</option>
                @for (def of osnData.labelsSnapshot().definitions; track def.name) {
                  <option [value]="def.name">
                    {{ def.name }} ({{ getLabelCount(def.name) }})
                  </option>
                }
              </select>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="open-new-label-btn"
                (click)="showNewLabelBox.set(!showNewLabelBox())"
                class="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">new_label</mat-icon>
                <span>+ Label Baru</span>
              </button>

              <button
                type="button"
                data-testid="recompute-labels-cbt-btn"
                [disabled]="osnData.labelsBusy()"
                (click)="osnData.recomputeLabelsFromCbt()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#00A884] px-3.5 text-xs font-semibold text-white hover:bg-[#008069] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]" [class.animate-spin]="osnData.labelsBusy()">
                  sync
                </mat-icon>
                <span>Sinkron Label CBT OSN</span>
              </button>
            </div>
          </div>

          @if (showNewLabelBox()) {
            <form
              [formGroup]="newLabelForm"
              (ngSubmit)="onCreateCustomLabel()"
              class="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5"
            >
              <div class="min-w-[200px] flex-1">
                <label for="custom-label-name" class="block text-[11px] font-semibold text-slate-700">
                  Nama Label Khusus
                </label>
                <input
                  id="custom-label-name"
                  type="text"
                  formControlName="name"
                  placeholder="Contoh: Prioritas Sekolah Mitra"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                />
              </div>
              <div>
                <label for="custom-label-color" class="block text-[11px] font-semibold text-slate-700">
                  Warna
                </label>
                <input
                  id="custom-label-color"
                  type="color"
                  formControlName="color"
                  class="mt-1 h-9 w-14 rounded-lg border border-slate-200 bg-white p-1"
                />
              </div>
              <button
                type="submit"
                [disabled]="newLabelForm.invalid || osnData.labelsBusy()"
                class="inline-flex h-9 items-center gap-1 rounded-lg bg-[#22C55E] px-4 text-xs font-semibold text-white hover:bg-[#16A34A] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">check</mat-icon>
                <span>Simpan Label</span>
              </button>
            </form>
          }

          <div class="overflow-x-auto rounded-xl border border-slate-200">
            <table class="w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th class="px-4 py-3 font-semibold">Kontak &amp; Nomor WA</th>
                  <th class="px-4 py-3 font-semibold">Siswa &amp; ID CBT OSN</th>
                  <th class="px-4 py-3 font-semibold">Bidang</th>
                  <th class="px-4 py-3 font-semibold">Label Otomatis &amp; Manual</th>
                  <th class="px-4 py-3 text-right font-semibold">Kelola Label</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (contact of filteredTrackedContacts(); track contact.key) {
                  <tr class="hover:bg-slate-50/70">
                    <td class="px-4 py-3 align-top">
                      <p class="font-semibold text-slate-900">Bunda/Ayah</p>
                      <p class="font-mono text-[11px] text-slate-500">{{ contact.displayPhone }}</p>
                    </td>
                    <td class="px-4 py-3 align-top">
                      <p class="font-medium text-slate-800">{{ contact.namaSiswa || '-' }}</p>
                      @if (contact.matchedParticipantId) {
                        <span class="font-mono text-[11px] font-semibold text-[#008069]">
                          {{ contact.matchedParticipantId }}
                        </span>
                      }
                    </td>
                    <td class="px-4 py-3 align-top text-slate-700 whitespace-nowrap">
                      {{ contact.bidang || 'OSN' }}
                    </td>
                    <td class="px-4 py-3 align-top">
                      <div class="flex flex-wrap gap-1.5">
                        @for (lbl of contact.labels; track lbl) {
                          <span
                            class="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                            [style.background-color]="getLabelColor(lbl)"
                          >
                            {{ lbl }}
                          </span>
                        } @empty {
                          <span class="text-slate-400">Belum ada label</span>
                        }
                      </div>
                    </td>
                    <td class="px-4 py-3 text-right align-top whitespace-nowrap">
                      <button
                        type="button"
                        (click)="openContactLabelEditor(contact)"
                        class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">label</mat-icon>
                        <span>Atur Label</span>
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="px-4 py-12 text-center text-slate-400">
                      Belum ada kontak yang tercatat. Data otomatis tersinkron saat chat masuk atau sinkronisasi CBT OSN berjalan.
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>

    <!-- MODAL: ADD / EDIT KEYWORDS REPLY -->
    @if (showRuleModal()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="font-display text-base font-bold text-slate-900">
              {{ editingRuleId() ? 'Edit Keywords Reply' : 'Add Keywords Reply' }}
            </h3>
            <button
              type="button"
              aria-label="Tutup modal"
              (click)="showRuleModal.set(false)"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <form [formGroup]="ruleForm" (ngSubmit)="onSaveRule()" class="mt-4 space-y-3.5 text-xs">
            <div>
              <label for="auto-rule-keywords" class="block font-semibold text-slate-700">
                Keywords (pisahkan dengan koma)
              </label>
              <input
                id="auto-rule-keywords"
                type="text"
                formControlName="keywords"
                placeholder="Contoh: info lanjut, daftar osn, cara login"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900 focus:border-[#22C55E] focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="auto-rule-match" class="block font-semibold text-slate-700">
                  Mode Pencocokan
                </label>
                <select
                  id="auto-rule-match"
                  formControlName="matchMode"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-slate-900"
                >
                  <option value="contains">Mengandung Kata Kunci</option>
                  <option value="exact">Persis Sama</option>
                </select>
              </div>
              <div>
                <label for="auto-rule-type" class="block font-semibold text-slate-700">
                  Message Type
                </label>
                <select
                  id="auto-rule-type"
                  formControlName="messageType"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-slate-900"
                >
                  <option value="Text">Text</option>
                  <option value="Template">Template</option>
                </select>
              </div>
            </div>

            <div>
              <label for="auto-rule-label" class="block font-semibold text-slate-700">
                Target Label Kontak OSN (Opsional)
              </label>
              <select
                id="auto-rule-label"
                formControlName="targetLabel"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-slate-900"
              >
                <option value="">Semua Kontak (Tanpa Filter Label)</option>
                @for (def of osnData.labelsSnapshot().definitions; track def.name) {
                  <option [value]="def.name">
                    {{ def.name }} ({{ getLabelCount(def.name) }} kontak)
                  </option>
                }
              </select>
            </div>

            <div>
              <label for="auto-rule-tpl" class="block font-semibold text-slate-700">
                Reply Template (Gunakan sapaan Bunda/Ayah)
              </label>
              <textarea
                id="auto-rule-tpl"
                rows="4"
                formControlName="replyTemplate"
                placeholder="Halo Bunda/Ayah 🙏😊..."
                class="mt-1 w-full rounded-lg border border-slate-200 p-3 text-slate-900 focus:border-[#22C55E] focus:outline-none"
              ></textarea>
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                (click)="showRuleModal.set(false)"
                class="h-9 rounded-lg border border-slate-200 bg-white px-4 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                [disabled]="ruleForm.invalid || osnData.automationBusy()"
                class="inline-flex h-9 items-center gap-1 rounded-lg bg-[#22C55E] px-4 font-semibold text-white hover:bg-[#16A34A] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                <span>Simpan Aturan</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL: + SCHEDULE MESSAGE -->
    @if (showScheduleModal()) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="font-display text-base font-bold text-slate-900">
              Schedule Message
            </h3>
            <button
              type="button"
              aria-label="Tutup modal jadwal"
              (click)="showScheduleModal.set(false)"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <form [formGroup]="scheduleForm" (ngSubmit)="onSaveSchedule()" class="mt-4 space-y-3.5 text-xs">
            <div class="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                (click)="scheduleForm.controls.sendToType.setValue('manual')"
                class="rounded-md py-1.5 font-semibold transition-colors"
                [class]="
                  scheduleForm.controls.sendToType.value === 'manual'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600'
                "
              >
                Nomor WhatsApp Manual
              </button>
              <button
                type="button"
                (click)="scheduleForm.controls.sendToType.setValue('label')"
                class="rounded-md py-1.5 font-semibold transition-colors"
                [class]="
                  scheduleForm.controls.sendToType.value === 'label'
                    ? 'bg-white text-[#16A34A] shadow-2xs'
                    : 'text-slate-600'
                "
              >
                Berdasarkan Label OSN
              </button>
            </div>

            @if (scheduleForm.controls.sendToType.value === 'label') {
              <div>
                <label for="sched-label" class="block font-semibold text-slate-700">
                  Pilih Label Target
                </label>
                <select
                  id="sched-label"
                  formControlName="sendToLabel"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-slate-900"
                >
                  @for (def of osnData.labelsSnapshot().definitions; track def.name) {
                    <option [value]="def.name">
                      {{ def.name }} ({{ getLabelCount(def.name) }} kontak)
                    </option>
                  }
                </select>
              </div>
            } @else {
              <div>
                <label for="sched-sendto" class="block font-semibold text-slate-700">
                  Send To (Nomor WA, pisahkan koma jika banyak)
                </label>
                <input
                  id="sched-sendto"
                  type="text"
                  formControlName="sendTo"
                  placeholder="6285607746508, 6285720881111"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-slate-900 focus:border-[#22C55E] focus:outline-none"
                />
              </div>
            }

            <div>
              <label for="sched-title" class="block font-semibold text-slate-700">
                Message Title
              </label>
              <input
                id="sched-title"
                type="text"
                formControlName="messageTitle"
                placeholder="Pengingat Simulasi CBT OSN"
                class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-slate-900 focus:border-[#22C55E] focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="sched-time" class="block font-semibold text-slate-700">
                  Start Time
                </label>
                <input
                  id="sched-time"
                  type="datetime-local"
                  formControlName="startTime"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 font-mono text-slate-900"
                />
              </div>
              <div>
                <label for="sched-rec" class="block font-semibold text-slate-700">
                  Recurrence
                </label>
                <select
                  id="sched-rec"
                  formControlName="recurrence"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-slate-900"
                >
                  <option value="One-time">One-time</option>
                  <option value="Daily">Daily</option>
                  <option value="Weekly">Weekly</option>
                </select>
              </div>
            </div>

            <div>
              <label for="sched-body" class="block font-semibold text-slate-700">
                Message (Otomatis menyapa Bunda/Ayah · mendukung {{ scheduleVarsHint }})
              </label>
              <textarea
                id="sched-body"
                rows="4"
                formControlName="messageBody"
                placeholder="Halo Bunda/Ayah 🙏😊..."
                class="mt-1 w-full rounded-lg border border-slate-200 p-3 text-slate-900 focus:border-[#22C55E] focus:outline-none"
              ></textarea>
            </div>

            <div class="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                (click)="showScheduleModal.set(false)"
                class="h-9 rounded-lg border border-slate-200 bg-white px-4 font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                [disabled]="osnData.automationBusy()"
                class="inline-flex h-9 items-center gap-1 rounded-lg bg-[#22C55E] px-4 font-semibold text-white hover:bg-[#16A34A] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">schedule_send</mat-icon>
                <span>Simpan Jadwal</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    <!-- MODAL: ASSIGN CONTACT LABELS -->
    @if (editingContact(); as contact) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
        <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 class="font-display text-base font-bold text-slate-900">Atur Label Kontak</h3>
              <p class="font-mono text-[11px] text-slate-500">
                Bunda/Ayah · {{ contact.displayPhone }}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup editor label"
              (click)="editingContact.set(null)"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>

          <div class="mt-4 max-h-[340px] space-y-2 overflow-y-auto pr-1">
            @for (def of osnData.labelsSnapshot().definitions; track def.name) {
              <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50">
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="h-3 w-3 shrink-0 rounded-full"
                    [style.background-color]="def.color"
                  ></span>
                  <span class="truncate font-medium text-slate-800">{{ def.name }}</span>
                </div>
                <input
                  type="checkbox"
                  [checked]="draftContactLabels().includes(def.name)"
                  (change)="toggleDraftContactLabel(def.name, $any($event.target).checked)"
                  class="h-4 w-4 accent-[#22C55E]"
                />
              </label>
            }
          </div>

          <div class="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              (click)="editingContact.set(null)"
              class="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              [disabled]="osnData.labelsBusy()"
              (click)="saveContactLabels()"
              class="inline-flex h-9 items-center gap-1 rounded-lg bg-[#22C55E] px-4 text-xs font-semibold text-white hover:bg-[#16A34A] disabled:opacity-50"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
              <span>Simpan Label</span>
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class AutomationView {
  readonly osnData = inject(OsnData);
  private readonly fb = inject(FormBuilder);

  readonly openBroadcast = output<void>();

  readonly subTab = signal<AutomationSubTab>('auto_reply');
  readonly scheduleVarsHint = '{{nama}}, {{id_peserta}}, {{bidang}}, {{status}}';
  readonly replyAllDraft = signal('');
  readonly showRuleModal = signal(false);
  readonly editingRuleId = signal<string | null>(null);

  // Schedule Message signals
  readonly allStatuses = ALL_SCHEDULE_STATUSES;
  readonly selectedStatuses = signal<ScheduledMessageStatus[]>([...ALL_SCHEDULE_STATUSES]);
  readonly statusDropdownOpen = signal(false);
  readonly scheduleSearchDraft = signal('');
  readonly scheduleSearchApplied = signal('');
  readonly checkedScheduleIds = signal<Set<string>>(new Set());
  readonly pageSize = signal(10);
  readonly currentPage = signal(1);
  readonly showScheduleModal = signal(false);

  // Contact tracking signals
  readonly trackingSearch = signal('');
  readonly trackingLabelFilter = signal('');
  readonly showNewLabelBox = signal(false);
  readonly editingContact = signal<ContactLabelRecord | null>(null);
  readonly draftContactLabels = signal<string[]>([]);

  readonly ruleForm = this.fb.nonNullable.group({
    keywords: ['', [Validators.required, Validators.minLength(1)]],
    matchMode: ['contains' as 'contains' | 'exact'],
    messageType: ['Text' as 'Text' | 'Template'],
    targetLabel: [''],
    replyTemplate: ['', [Validators.required, Validators.minLength(3)]],
  });

  readonly scheduleForm = this.fb.nonNullable.group({
    sendToType: ['manual' as 'manual' | 'label'],
    sendTo: [''],
    sendToLabel: ['Belum Mengerjakan Babak Simulasi'],
    messageTitle: ['Pengingat Simulasi CBT OSN', [Validators.required]],
    startTime: [this.defaultLocalDateTime()],
    recurrence: ['One-time' as ScheduledRecurrence],
    messageBody: [
      'Halo Bunda/Ayah 🙏😊, jangan lupa ajak Ananda mencoba Simulasi Ujian CBT OSN di https://ujiancbt.ai.studio/ ya agar semakin siap!',
      [Validators.required],
    ],
  });

  readonly newLabelForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    color: ['#008069'],
  });

  readonly filteredSchedules = computed((): ScheduledMessageItem[] => {
    const q = this.scheduleSearchApplied().trim().toLowerCase();
    const allowed = new Set(this.selectedStatuses());
    return this.osnData.automationSnapshot().schedules.filter((item) => {
      if (allowed.size > 0 && !allowed.has(item.status)) return false;
      if (!q) return true;
      return (
        item.messageTitle.toLowerCase().includes(q) ||
        item.sendTo.toLowerCase().includes(q) ||
        (item.sendToLabel ?? '').toLowerCase().includes(q) ||
        item.messageBody.toLowerCase().includes(q)
      );
    });
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredSchedules().length / this.pageSize())),
  );

  readonly pagedSchedules = computed(() => {
    const page = Math.min(this.currentPage(), this.totalPages());
    const start = (page - 1) * this.pageSize();
    return this.filteredSchedules().slice(start, start + this.pageSize());
  });

  readonly allVisibleSchedulesChecked = computed(() => {
    const visible = this.pagedSchedules();
    if (visible.length === 0) return false;
    const set = this.checkedScheduleIds();
    return visible.every((v) => set.has(v.id));
  });

  readonly filteredTrackedContacts = computed(() => {
    const q = this.trackingSearch().trim().toLowerCase();
    const lbl = this.trackingLabelFilter();
    return this.osnData.labelsSnapshot().contacts.filter((c) => {
      if (lbl && !c.labels.includes(lbl)) return false;
      if (!q) return true;
      return (
        c.displayPhone.toLowerCase().includes(q) ||
        c.namaSiswa.toLowerCase().includes(q) ||
        (c.matchedParticipantId ?? '').toLowerCase().includes(q) ||
        c.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  });

  constructor() {
    void this.osnData.loadAutomation();
    void this.osnData.loadLabels();
    effect(() => {
      const tpl = this.osnData.automationSnapshot().autoReplyAllTemplate;
      if (tpl && !this.replyAllDraft()) {
        this.replyAllDraft.set(tpl);
      }
    });
  }

  private defaultLocalDateTime(): string {
    const d = new Date(Date.now() + 10 * 60_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async toggleAutoReplyMaster(): Promise<void> {
    const cur = this.osnData.automationSnapshot().autoReplyEnabled;
    await this.osnData.updateAutomationConfig({autoReplyEnabled: !cur});
  }

  async setAutoReplyMode(mode: 'matching_keywords' | 'reply_all'): Promise<void> {
    if (mode === 'reply_all' && !this.replyAllDraft()) {
      this.replyAllDraft.set(this.osnData.automationSnapshot().autoReplyAllTemplate);
    }
    await this.osnData.updateAutomationConfig({autoReplyMode: mode});
  }

  async saveReplyAllTemplate(): Promise<void> {
    await this.osnData.updateAutomationConfig({
      autoReplyAllTemplate: this.replyAllDraft().trim(),
    });
  }

  async onApplyOsnPreset(): Promise<void> {
    await this.osnData.applyOsnAutomationPreset();
  }

  openNewRuleModal(): void {
    this.editingRuleId.set(null);
    this.ruleForm.reset({
      keywords: '',
      matchMode: 'contains',
      messageType: 'Text',
      targetLabel: '',
      replyTemplate:
        'Halo Bunda/Ayah 🙏😊, terima kasih sudah menghubungi kami! Silakan kirimkan Nama Lengkap Ananda atau ID Peserta agar kami bantu cek di https://ujiancbt.ai.studio/ ya ✨',
    });
    this.showRuleModal.set(true);
  }

  openEditRuleModal(rule: AutomationAutoReplyRule): void {
    this.editingRuleId.set(rule.id);
    this.ruleForm.patchValue({
      keywords: rule.keywords,
      matchMode: rule.matchMode,
      messageType: rule.messageType,
      targetLabel: rule.targetLabel ?? '',
      replyTemplate: rule.replyTemplate,
    });
    this.showRuleModal.set(true);
  }

  async onSaveRule(): Promise<void> {
    if (this.ruleForm.invalid) return;
    const v = this.ruleForm.getRawValue();
    await this.osnData.saveAutomationRule({
      id: this.editingRuleId() ?? undefined,
      keywords: v.keywords,
      matchMode: v.matchMode,
      messageType: v.messageType,
      targetLabel: v.targetLabel,
      replyTemplate: v.replyTemplate,
    });
    this.showRuleModal.set(false);
  }

  toggleStatusFilter(st: ScheduledMessageStatus): void {
    this.selectedStatuses.update((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st],
    );
    this.currentPage.set(1);
  }

  selectAllStatuses(): void {
    this.selectedStatuses.set([...ALL_SCHEDULE_STATUSES]);
    this.currentPage.set(1);
  }

  applyScheduleSearch(): void {
    this.scheduleSearchApplied.set(this.scheduleSearchDraft());
    this.statusDropdownOpen.set(false);
    this.currentPage.set(1);
  }

  setPageSize(raw: string): void {
    const n = Number(raw) || 10;
    this.pageSize.set(n);
    this.currentPage.set(1);
  }

  goToPage(raw: string): void {
    const n = Math.max(1, Math.min(this.totalPages(), Number(raw) || 1));
    this.currentPage.set(n);
  }

  toggleCheckSchedule(id: string, checked: boolean): void {
    this.checkedScheduleIds.update((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  toggleCheckAllVisibleSchedules(checked: boolean): void {
    const visible = this.pagedSchedules();
    this.checkedScheduleIds.update((prev) => {
      const next = new Set(prev);
      for (const v of visible) {
        if (checked) next.add(v.id);
        else next.delete(v.id);
      }
      return next;
    });
  }

  openNewScheduleModal(): void {
    const firstLabel =
      this.osnData.labelsSnapshot().definitions[0]?.name ??
      'Belum Mengerjakan Babak Simulasi';
    this.scheduleForm.patchValue({
      startTime: this.defaultLocalDateTime(),
      sendToLabel: firstLabel,
    });
    this.showScheduleModal.set(true);
  }

  async onSaveSchedule(): Promise<void> {
    if (this.scheduleForm.invalid) return;
    const v = this.scheduleForm.getRawValue();
    if (v.sendToType === 'manual' && !v.sendTo.trim()) {
      this.osnData.showBanner('error', 'Nomor WhatsApp tujuan wajib diisi.');
      return;
    }
    const isoTime = v.startTime ? new Date(v.startTime).toISOString() : new Date().toISOString();
    await this.osnData.createScheduledMessage({
      sendToType: v.sendToType,
      sendTo: v.sendToType === 'label' ? `Label: ${v.sendToLabel}` : v.sendTo,
      sendToLabel: v.sendToType === 'label' ? v.sendToLabel : undefined,
      messageTitle: v.messageTitle,
      messageBody: v.messageBody,
      startTime: isoTime,
      recurrence: v.recurrence,
    });
    this.showScheduleModal.set(false);
  }

  async onBulkDeleteSchedules(): Promise<void> {
    const ids = Array.from(this.checkedScheduleIds());
    if (ids.length === 0) return;
    await this.osnData.deleteScheduledMessagesBulk(ids);
    this.checkedScheduleIds.set(new Set());
  }

  scheduleStatusClass(status: ScheduledMessageStatus): string {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'Pending':
        return 'bg-amber-50 text-amber-800 border border-amber-200';
      case 'Resent':
        return 'bg-sky-50 text-sky-700 border border-sky-200';
      case 'Send failed':
      case 'Overdue':
        return 'bg-rose-50 text-rose-700 border border-rose-200';
      case 'Check send result':
        return 'bg-slate-100 text-slate-700 border border-slate-200';
    }
  }

  getLabelCount(name: string): number {
    return this.osnData.labelsSnapshot().countsByLabel[name] || 0;
  }

  getLabelColor(name: string): string {
    const found = this.osnData
      .labelsSnapshot()
      .definitions.find((d) => d.name === name);
    return found?.color || '#008069';
  }

  async onCreateCustomLabel(): Promise<void> {
    if (this.newLabelForm.invalid) return;
    const v = this.newLabelForm.getRawValue();
    await this.osnData.createCustomLabel({name: v.name, color: v.color});
    this.newLabelForm.reset({name: '', color: '#008069'});
    this.showNewLabelBox.set(false);
  }

  openContactLabelEditor(contact: ContactLabelRecord): void {
    this.editingContact.set(contact);
    this.draftContactLabels.set([...contact.labels]);
  }

  toggleDraftContactLabel(labelName: string, checked: boolean): void {
    this.draftContactLabels.update((prev) =>
      checked
        ? Array.from(new Set([...prev, labelName]))
        : prev.filter((l) => l !== labelName),
    );
  }

  async saveContactLabels(): Promise<void> {
    const contact = this.editingContact();
    if (!contact) return;
    const chosen = new Set(this.draftContactLabels());
    const suppressedAuto = contact.autoLabels.filter((a) => !chosen.has(a));
    const manual = Array.from(chosen).filter((l) => !contact.autoLabels.includes(l));
    await this.osnData.assignContactLabels({
      keyOrPhone: contact.key,
      jid: contact.jid ?? undefined,
      manualLabels: manual,
      suppressedAutoLabels: suppressedAuto,
      namaSiswa: contact.namaSiswa,
    });
    this.editingContact.set(null);
  }
}
