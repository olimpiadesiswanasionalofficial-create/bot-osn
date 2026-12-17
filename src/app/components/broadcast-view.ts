import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {
  applyWhatsAppFormatting,
  buildExcelTemplateCsv,
  normalizeWaPhoneDigits,
  parseBroadcastPhoneListCsv,
  validateBroadcastPayload,
} from '../core/osn-logic';
import type {
  BroadcastAttachmentPayload,
  BroadcastAttachmentType,
  BroadcastTargetMode,
  WaAccountSessionSummary,
} from '../core/osn-models';
import {
  formatBroadcastSenderSummary,
  isPrimaryWaSession,
  selectBroadcastEligibleSessions,
} from '../core/wa-multi-session';
import {OsnData} from '../services/osn-data';

@Component({
  selector: 'app-broadcast-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, DatePipe],
  template: `
    <div
      class="rounded-2xl border border-slate-200 bg-white shadow-xs"
      data-testid="broadcast-view"
    >
      <!-- Top Header -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
        <div>
          <h2 class="font-display text-lg font-bold text-slate-900">
            Broadcast Pesan WhatsApp
          </h2>
          <p class="mt-0.5 text-xs text-slate-500">
            Kirim pesan massal personal ke kontak, unggahan Excel/CSV, anggota grup satu per satu, atau segmen Label CBT OSN.
          </p>
        </div>

        <div class="flex items-center gap-2">
          @if (activeView() === 'compose') {
            <button
              type="button"
              data-testid="open-broadcast-stats-btn"
              (click)="activeView.set('stats'); osnData.loadBroadcasts()"
              class="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-[#16A34A] hover:bg-emerald-100"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">bar_chart</mat-icon>
              <span>Statistik →</span>
            </button>
          } @else {
            <button
              type="button"
              data-testid="back-to-broadcast-compose-btn"
              (click)="activeView.set('compose')"
              class="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">arrow_back</mat-icon>
              <span>Kembali ke Broadcast</span>
            </button>
          }
        </div>
      </div>

      @if (activeView() === 'compose') {
        <div class="space-y-6 p-6" data-testid="broadcast-compose-panel">
          <!-- Pengirim Broadcast: Khusus Akun ke-2 & Akun ke-3 (Akun Utama Dilindungi) -->
          <div
            class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
            data-testid="broadcast-sender-accounts-card"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-emerald-600">
                  swap_horiz
                </mat-icon>
                <h3 class="text-sm font-bold text-slate-900">
                  Akun Pengirim Broadcast (Khusus Akun ke-2 &amp; Akun ke-3)
                </h3>
              </div>
              <span
                class="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                data-testid="primary-account-protected-badge"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px] text-amber-600">shield</mat-icon>
                <span>Akun Utama Dilindungi · Tidak Dipakai Broadcast</span>
              </span>
            </div>

            <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
              <!-- Slot 1: Akun Utama (Dilindungi / Nonaktif untuk Broadcast) -->
              <div
                class="rounded-lg border border-slate-200 bg-slate-100/80 p-3 opacity-85"
                data-testid="sender-slot-primary"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-700">
                    1. {{ primarySession()?.label || 'Akun Utama' }}
                  </span>
                  <span class="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    <mat-icon class="!text-[12px] !w-[12px] !h-[12px]">lock</mat-icon>
                    Diblokir
                  </span>
                </div>
                <p class="mt-1 font-mono text-[11px] text-slate-500">
                  {{ primarySession()?.pairedPhone || 'Nomor CS Utama' }}
                </p>
                <p class="mt-1.5 text-[11px] text-slate-500">
                  Khusus layanan CS AI &amp; balasan chat peserta. Tidak digunakan untuk broadcast.
                </p>
              </div>

              <!-- Slot 2: Akun ke-2 -->
              @let acc2 = secondarySlotTwo();
              <div
                class="rounded-lg border p-3 transition-colors"
                [class]="
                  acc2 && acc2.status === 'connected' && isSecondarySelected(acc2.id)
                    ? 'border-emerald-300 bg-emerald-50/70'
                    : 'border-slate-200 bg-white'
                "
                data-testid="sender-slot-2"
              >
                @if (acc2) {
                  <label class="flex cursor-pointer items-start justify-between gap-2">
                    <div class="flex items-start gap-2">
                      <input
                        type="checkbox"
                        [checked]="acc2.status === 'connected' && isSecondarySelected(acc2.id)"
                        [disabled]="acc2.status !== 'connected'"
                        (change)="toggleSecondarySender(acc2.id, $any($event.target).checked)"
                        class="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#22C55E]"
                      />
                      <div>
                        <span class="block text-xs font-bold text-slate-900">
                          2. {{ acc2.label }}
                        </span>
                        <span class="block font-mono text-[11px] text-slate-500">
                          {{ acc2.pairedPhone || 'Belum scan QR' }}
                        </span>
                      </div>
                    </div>
                    <span
                      class="rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap"
                      [class]="
                        acc2.status === 'connected'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      "
                    >
                      {{ acc2.status === 'connected' ? 'Terhubung' : 'Belum QR' }}
                    </span>
                  </label>
                } @else {
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-slate-700">2. Akun WA 2</span>
                    <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      Belum Dibuat
                    </span>
                  </div>
                  <p class="mt-1 text-[11px] text-slate-500">
                    Buat slot Akun ke-2 lalu scan QR di menu Live Chat WA.
                  </p>
                  <button
                    type="button"
                    data-testid="create-broadcast-account-2-btn"
                    [disabled]="creatingSlot()"
                    (click)="onCreateSecondaryAccount(2)"
                    class="mt-2 inline-flex h-7 items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">add_circle_outline</mat-icon>
                    <span>Buat Akun ke-2</span>
                  </button>
                }
              </div>

              <!-- Slot 3: Akun ke-3 -->
              @let acc3 = secondarySlotThree();
              <div
                class="rounded-lg border p-3 transition-colors"
                [class]="
                  acc3 && acc3.status === 'connected' && isSecondarySelected(acc3.id)
                    ? 'border-emerald-300 bg-emerald-50/70'
                    : 'border-slate-200 bg-white'
                "
                data-testid="sender-slot-3"
              >
                @if (acc3) {
                  <label class="flex cursor-pointer items-start justify-between gap-2">
                    <div class="flex items-start gap-2">
                      <input
                        type="checkbox"
                        [checked]="acc3.status === 'connected' && isSecondarySelected(acc3.id)"
                        [disabled]="acc3.status !== 'connected'"
                        (change)="toggleSecondarySender(acc3.id, $any($event.target).checked)"
                        class="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#22C55E]"
                      />
                      <div>
                        <span class="block text-xs font-bold text-slate-900">
                          3. {{ acc3.label }}
                        </span>
                        <span class="block font-mono text-[11px] text-slate-500">
                          {{ acc3.pairedPhone || 'Belum scan QR' }}
                        </span>
                      </div>
                    </div>
                    <span
                      class="rounded px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap"
                      [class]="
                        acc3.status === 'connected'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      "
                    >
                      {{ acc3.status === 'connected' ? 'Terhubung' : 'Belum QR' }}
                    </span>
                  </label>
                } @else {
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-slate-700">3. Akun WA 3</span>
                    <span class="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                      Belum Dibuat
                    </span>
                  </div>
                  <p class="mt-1 text-[11px] text-slate-500">
                    Buat slot Akun ke-3 untuk rotasi otomatis bersama Akun ke-2.
                  </p>
                  <button
                    type="button"
                    data-testid="create-broadcast-account-3-btn"
                    [disabled]="creatingSlot()"
                    (click)="onCreateSecondaryAccount(3)"
                    class="mt-2 inline-flex h-7 items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">add_circle_outline</mat-icon>
                    <span>Buat Akun ke-3</span>
                  </button>
                }
              </div>
            </div>

            @if (selectedConnectedSenders().length > 0) {
              <div
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900"
                data-testid="broadcast-sender-ready-banner"
              >
                <span class="inline-flex items-center gap-1.5 font-medium">
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-emerald-600">
                    check_circle
                  </mat-icon>
                  <span>
                    Pengirim aktif: <strong>{{ selectedSenderSummary() }}</strong>
                    @if (selectedConnectedSenders().length === 2) {
                      (pesan dibagi bergantian otomatis untuk menghindari spam)
                    }
                  </span>
                </span>
              </div>
            } @else {
              <div
                class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                data-testid="broadcast-sender-warning-banner"
              >
                <span class="inline-flex items-center gap-1.5">
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-amber-600">
                    warning_amber
                  </mat-icon>
                  <span>
                    @if (connectedSecondarySenders().length === 0) {
                      Hubungkan QR <strong>Akun ke-2</strong> dan/atau <strong>Akun ke-3</strong> terlebih dahulu. Broadcast tidak akan pernah menggunakan Akun Utama.
                    } @else {
                      Centang minimal 1 akun pengirim (Akun ke-2 atau Akun ke-3) yang sudah terhubung.
                    }
                  </span>
                </span>
              </div>
            }
          </div>

          <!-- Kirim ke: Kontak vs Grup & Komunitas -->
          <div class="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-5">
            <span class="text-sm font-medium text-slate-700">Kirim ke</span>
            <div class="grid w-full max-w-xl grid-cols-2 overflow-hidden rounded-lg border border-slate-200">
              <button
                type="button"
                data-testid="broadcast-target-kontak-btn"
                (click)="targetMode.set('kontak')"
                class="h-10 text-xs font-semibold transition-colors"
                [class]="
                  targetMode() === 'kontak'
                    ? 'bg-[#2196F3] text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                "
              >
                Kontak
              </button>
              <button
                type="button"
                data-testid="broadcast-target-grup-btn"
                (click)="targetMode.set('grup_komunitas')"
                class="h-10 border-l border-slate-200 text-xs font-semibold transition-colors"
                [class]="
                  targetMode() === 'grup_komunitas'
                    ? 'bg-[#2196F3] text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                "
              >
                Grup &amp; Komunitas
              </button>
            </div>
          </div>

          @if (targetMode() === 'kontak') {
            <!-- 1. Nomor WhatsApp -->
            <div class="space-y-2">
              <label for="bc-manual-phones" class="block text-sm font-bold text-slate-900">
                Nomor WhatsApp
              </label>
              <p class="text-xs text-slate-500">
                Awali dengan kode negara dan pisahkan dengan koma, contoh: +6285607746508,+6285720881111
              </p>
              <input
                id="bc-manual-phones"
                type="text"
                [value]="manualPhones()"
                (input)="manualPhones.set($any($event.target).value)"
                placeholder="+6285607746508,+6285720881111"
                class="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#22C55E] focus:outline-none"
              />
            </div>

            <!-- 2. File Excel nomor WhatsApp -->
            <div class="space-y-2.5">
              <h3 class="text-sm font-bold text-slate-900">File Excel nomor WhatsApp</h3>
              <p class="text-xs text-slate-500">
                ① Unduh templat Excel; ② Isi; ③ Unggah Excel
              </p>
              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="download-excel-template-btn"
                  (click)="downloadExcelTemplate()"
                  class="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#22C55E] bg-white px-4 text-xs font-semibold text-[#22C55E] transition-colors hover:bg-emerald-50"
                >
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">download</mat-icon>
                  <span>Templat Excel</span>
                </button>

                <input
                  #excelInput
                  type="file"
                  accept=".csv,.txt,.tsv"
                  class="hidden"
                  (change)="onExcelFileSelected($event)"
                />
                <button
                  type="button"
                  data-testid="upload-excel-btn"
                  (click)="excelInput.click()"
                  class="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#22C55E] bg-white px-4 text-xs font-semibold text-[#22C55E] transition-colors hover:bg-emerald-50"
                >
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">upload_file</mat-icon>
                  <span>
                    {{
                      excelPhones().length > 0
                        ? excelFileName() + ' (' + excelPhones().length + ' nomor)'
                        : 'Unggah Excel'
                    }}
                  </span>
                </button>
              </div>
              @if (excelPhones().length > 0) {
                <div class="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <span>
                    Berhasil memuat <strong>{{ excelPhones().length }}</strong> nomor dari {{ excelFileName() }}.
                  </span>
                  <button
                    type="button"
                    (click)="excelPhones.set([]); excelFileName.set('')"
                    class="font-semibold text-rose-600 hover:underline"
                  >
                    Hapus file
                  </button>
                </div>
              }
            </div>

            <!-- 3. Kirim ke anggota grup satu per satu -->
            <div class="space-y-2">
              <label for="bc-group-members-select" class="block text-sm font-bold text-slate-900">
                Kirim ke anggota grup satu per satu
              </label>
              <select
                id="bc-group-members-select"
                [value]="selectedGroupForMembers()"
                (change)="selectedGroupForMembers.set($any($event.target).value)"
                class="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-xs text-slate-800 focus:border-[#22C55E] focus:outline-none"
              >
                <option value="">Pilih grup yang Anda ikuti untuk mengirim pesan</option>
                @for (grp of osnData.broadcastSnapshot().groups; track grp.jid) {
                  <option [value]="grp.jid">
                    {{ grp.name }} ({{ grp.memberCount }} anggota)
                  </option>
                }
              </select>
            </div>

            <!-- 4. Kirim ke anggota label satu per satu -->
            <div class="space-y-2">
              <label for="bc-label-select" class="block text-sm font-bold text-slate-900">
                Kirim ke anggota label satu per satu
              </label>
              <select
                id="bc-label-select"
                [value]="selectedLabelTarget()"
                (change)="selectedLabelTarget.set($any($event.target).value)"
                class="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-xs text-slate-800 focus:border-[#22C55E] focus:outline-none"
              >
                <option value="">Pilih label yang telah Anda buat</option>
                @for (def of osnData.labelsSnapshot().definitions; track def.name) {
                  <option [value]="def.name">
                    {{ def.name }} ({{ getLabelCount(def.name) }} kontak)
                  </option>
                }
              </select>
            </div>
          } @else {
            <!-- Grup & Komunitas Selector -->
            <div class="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-sm font-bold text-slate-900">
                    Pilih Grup &amp; Komunitas WhatsApp Tujuan
                  </h3>
                  <p class="text-xs text-slate-500">
                    Pesan akan dikirimkan langsung ke ruang obrolan grup yang dicentang.
                  </p>
                </div>
                <div class="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    (click)="selectAllCommunities()"
                    class="font-semibold text-[#16A34A] hover:underline"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    (click)="clearSelectedCommunities()"
                    class="text-slate-500 hover:underline"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div class="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                @for (grp of osnData.broadcastSnapshot().groups; track grp.jid) {
                  <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:bg-slate-50">
                    <div class="min-w-0">
                      <p class="truncate font-semibold text-slate-800">{{ grp.name }}</p>
                      <p class="text-[11px] text-slate-500">{{ grp.memberCount }} anggota</p>
                    </div>
                    <input
                      type="checkbox"
                      [checked]="selectedCommunityJids().has(grp.jid)"
                      (change)="toggleCommunityGroup(grp.jid, $any($event.target).checked)"
                      class="h-4 w-4 accent-[#22C55E]"
                    />
                  </label>
                } @empty {
                  <p class="col-span-2 py-4 text-center text-xs text-slate-500">
                    Belum ada grup WhatsApp tersinkron. Pastikan perangkat WhatsApp sudah tertaut.
                  </p>
                }
              </div>
            </div>
          }

          <!-- Teks pesan -->
          <div class="space-y-3 border-t border-slate-100 pt-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-3">
                <h3 class="text-sm font-bold text-slate-900">Teks pesan</h3>
                <button
                  type="button"
                  role="switch"
                  data-testid="broadcast-ai-rewrite-toggle"
                  [attr.aria-checked]="rewriteWithAi()"
                  (click)="rewriteWithAi.set(!rewriteWithAi())"
                  class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                  [class]="rewriteWithAi() ? 'bg-[#22C55E]' : 'bg-slate-900'"
                >
                  <span
                    class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                    [class]="rewriteWithAi() ? 'translate-x-4' : 'translate-x-0.5'"
                  ></span>
                </button>
                <span class="text-xs font-semibold text-slate-900">Tulis ulang dengan AI</span>
                <span class="rounded-full bg-[#F87171] px-2 py-0.5 text-[10px] font-bold text-white">
                  new
                </span>
                <span class="text-xs text-slate-500">
                  Buat salinan yang dipersonalisasi untuk setiap kontak setelah diaktifkan
                </span>
              </div>
            </div>

            <!-- Template Picker & Simpan/Hapus templat -->
            <div class="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Pilih templat pesan"
                [value]="selectedTemplateId()"
                (change)="onSelectTemplate($any($event.target).value)"
                class="h-10 min-w-[240px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700 focus:border-[#22C55E] focus:outline-none"
              >
                <option value="">Pilih templat</option>
                @for (tpl of osnData.broadcastSnapshot().templates; track tpl.id) {
                  <option [value]="tpl.id">{{ tpl.name }}</option>
                }
              </select>

              @if (selectedTemplateId()) {
                <button
                  type="button"
                  data-testid="delete-broadcast-template-btn"
                  title="Hapus templat terpilih"
                  (click)="onDeleteSelectedTemplate()"
                  class="inline-flex h-10 items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete_outline</mat-icon>
                  <span>Hapus</span>
                </button>
              }

              <button
                type="button"
                data-testid="open-save-template-btn"
                (click)="showSaveTemplateBox.set(!showSaveTemplateBox())"
                class="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#22C55E] bg-white px-4 text-xs font-semibold text-[#16A34A] hover:bg-emerald-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">bookmark_add</mat-icon>
                <span>Simpan sebagai templat</span>
              </button>
            </div>

            @if (showSaveTemplateBox()) {
              <div class="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                <input
                  type="text"
                  [value]="newTemplateName()"
                  (input)="newTemplateName.set($any($event.target).value)"
                  placeholder="Nama templat baru (contoh: Pengingat Penyisihan)"
                  class="h-9 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs"
                />
                <button
                  type="button"
                  (click)="onSaveAsTemplate()"
                  class="inline-flex h-9 items-center gap-1 rounded-lg bg-[#22C55E] px-4 text-xs font-semibold text-white hover:bg-[#16A34A]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                  <span>Simpan Templat</span>
                </button>
              </div>
            }

            <!-- Dipersonalisasi Token Chips -->
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-medium text-[#16A34A]">Dipersonalisasi:</span>
              @for (tok of personalizationTokens; track tok.token) {
                <button
                  type="button"
                  (click)="insertTokenAtCursor(tok.token)"
                  class="rounded-md bg-[#4CAF50] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#43A047]"
                >
                  {{ tok.label }}
                </button>
              }
            </div>

            <!-- Rich Textarea Composer with Formatting Toolbar & Bottom Quick Actions -->
            <div class="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <!-- Toolbar -->
              <div class="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-slate-700">
                <button
                  type="button"
                  title="Tebal (*teks*)"
                  (click)="formatSelection('bold')"
                  class="inline-flex h-7 w-8 items-center justify-center rounded text-xs font-bold hover:bg-slate-200/70"
                >
                  B
                </button>
                <button
                  type="button"
                  title="Miring (_teks_)"
                  (click)="formatSelection('italic')"
                  class="inline-flex h-7 w-8 items-center justify-center rounded text-xs italic font-serif hover:bg-slate-200/70"
                >
                  I
                </button>
                <button
                  type="button"
                  title="Coret (~teks~)"
                  (click)="formatSelection('strike')"
                  class="inline-flex h-7 w-8 items-center justify-center rounded text-xs line-through hover:bg-slate-200/70"
                >
                  S
                </button>
                <button
                  type="button"
                  title="Daftar poin"
                  (click)="formatSelection('bullet')"
                  class="inline-flex h-7 w-8 items-center justify-center rounded text-xs font-bold hover:bg-slate-200/70"
                >
                  •
                </button>
                <button
                  type="button"
                  title="Daftar bernomor"
                  (click)="formatSelection('number')"
                  class="inline-flex h-7 w-8 items-center justify-center rounded text-xs font-semibold hover:bg-slate-200/70"
                >
                  1.
                </button>
                <button
                  type="button"
                  title="Kutipan (> teks)"
                  (click)="formatSelection('quote')"
                  class="inline-flex h-7 w-8 items-center justify-center rounded text-xs font-semibold hover:bg-slate-200/70"
                >
                  &gt;
                </button>
                <button
                  type="button"
                  title="Monospace"
                  (click)="formatSelection('code')"
                  class="inline-flex h-7 w-9 items-center justify-center rounded font-mono text-xs font-semibold hover:bg-slate-200/70"
                >
                  &lt;/&gt;
                </button>
              </div>

              <textarea
                #messageBox
                rows="6"
                [value]="messageText()"
                (input)="messageText.set($any($event.target).value)"
                placeholder="Tulis pesan broadcast ramah untuk Bunda/Ayah..."
                class="w-full resize-y border-0 bg-white p-4 text-sm leading-relaxed text-slate-800 focus:outline-none"
              ></textarea>

              <!-- Bottom Quick Buttons matching Screenshot -->
              <div class="flex flex-wrap items-center justify-end gap-2 bg-[#ECFCCB]/70 px-3 py-2">
                <button
                  type="button"
                  data-testid="append-apology-btn"
                  (click)="appendApologyNote()"
                  class="inline-flex h-8 items-center gap-1 rounded-md border border-[#84CC16] bg-white px-3 text-xs font-medium text-[#16A34A] hover:bg-emerald-50"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">sentiment_satisfied</mat-icon>
                  <span>Minta maaf atas gangguan</span>
                </button>
                <button
                  type="button"
                  data-testid="append-timestamp-btn"
                  (click)="appendTimestamp()"
                  class="inline-flex h-8 items-center gap-1 rounded-md border border-[#84CC16] bg-white px-3 text-xs font-medium text-[#16A34A] hover:bg-emerald-50"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">schedule</mat-icon>
                  <span>Tambahkan stempel waktu di akhir</span>
                </button>
              </div>
            </div>

            <!-- Kirim lampiran + Pesan suara -->
            <div class="space-y-3 pt-1">
              <div class="flex flex-wrap items-center gap-4">
                <div class="flex items-center gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    data-testid="broadcast-attachment-toggle"
                    [attr.aria-checked]="includeAttachment()"
                    (click)="includeAttachment.set(!includeAttachment())"
                    class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                    [class]="includeAttachment() ? 'bg-[#22C55E]' : 'bg-slate-900'"
                  >
                    <span
                      class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                      [class]="includeAttachment() ? 'translate-x-4' : 'translate-x-0.5'"
                    ></span>
                  </button>
                  <span class="text-xs font-medium text-slate-900">Kirim lampiran</span>
                </div>

                <div class="flex flex-wrap items-center gap-4 text-xs">
                  @for (opt of attachmentTypes; track opt) {
                    <label
                      class="inline-flex cursor-pointer items-center gap-1.5"
                      [class]="includeAttachment() ? 'text-slate-800' : 'text-slate-400'"
                    >
                      <input
                        type="radio"
                        name="bcAttachmentType"
                        [value]="opt"
                        [disabled]="!includeAttachment()"
                        [checked]="attachmentType() === opt"
                        (change)="attachmentType.set(opt)"
                        class="accent-[#22C55E]"
                      />
                      <span>{{ opt }}</span>
                    </label>
                  }
                </div>
              </div>

              @if (includeAttachment()) {
                <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                  @if (attachmentType() === 'Kontak') {
                    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        [value]="contactCardName()"
                        (input)="contactCardName.set($any($event.target).value)"
                        placeholder="Nama Kontak (contoh: Admin Pusat OSN)"
                        class="h-9 rounded-lg border border-slate-200 bg-white px-3"
                      />
                      <input
                        type="text"
                        [value]="contactCardPhone()"
                        (input)="contactCardPhone.set($any($event.target).value)"
                        placeholder="Nomor WA Kontak (contoh: 628112026051)"
                        class="h-9 rounded-lg border border-slate-200 bg-white px-3 font-mono"
                      />
                    </div>
                  } @else {
                    <div class="flex flex-wrap items-center gap-3">
                      <input
                        #attachInput
                        type="file"
                        [accept]="attachmentAcceptAttr()"
                        class="hidden"
                        (change)="onAttachmentSelected($event)"
                      />
                      <button
                        type="button"
                        (click)="attachInput.click()"
                        class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#22C55E] bg-white px-3.5 font-semibold text-[#16A34A] hover:bg-emerald-50"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">attach_file</mat-icon>
                        <span>Pilih {{ attachmentType() }}</span>
                      </button>
                      @if (attachmentFileName()) {
                        <span class="font-medium text-slate-700">{{ attachmentFileName() }}</span>
                        <button
                          type="button"
                          (click)="clearAttachment()"
                          class="font-semibold text-rose-600 hover:underline"
                        >
                          Hapus
                        </button>
                      } @else {
                        <span class="text-slate-500">Maksimal 14 MB</span>
                      }
                    </div>
                  }
                </div>
              }

              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5">
                  <button
                    type="button"
                    role="switch"
                    data-testid="broadcast-voice-toggle"
                    [attr.aria-checked]="includeVoiceNote()"
                    (click)="includeVoiceNote.set(!includeVoiceNote())"
                    class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                    [class]="includeVoiceNote() ? 'bg-[#22C55E]' : 'bg-slate-900'"
                  >
                    <span
                      class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                      [class]="includeVoiceNote() ? 'translate-x-4' : 'translate-x-0.5'"
                    ></span>
                  </button>
                  <span class="text-xs font-medium text-slate-900">Pesan suara</span>
                  @if (voiceAudioName()) {
                    <span class="font-mono text-[11px] text-[#16A34A]">{{ voiceAudioName() }}</span>
                    <button
                      type="button"
                      (click)="clearVoiceAudio()"
                      class="text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      Hapus
                    </button>
                  }
                </div>

                <div>
                  <input
                    #voiceInput
                    type="file"
                    accept="audio/*"
                    class="hidden"
                    (change)="onVoiceAudioSelected($event)"
                  />
                  <button
                    type="button"
                    data-testid="upload-voice-audio-btn"
                    (click)="voiceInput.click()"
                    class="relative inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#52B728] px-5 text-xs font-semibold text-white hover:bg-[#439F1F]"
                  >
                    <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">cloud_upload</mat-icon>
                    <span>Unggah audio</span>
                    <span class="ml-1 rounded-full bg-[#F87171] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      new
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Pengaturan pengiriman -->
          <div class="space-y-4 border-t border-slate-100 pt-5" data-testid="broadcast-interval-config">
            <div class="flex flex-wrap items-center gap-6">
              <span class="w-40 text-sm font-bold text-slate-900">Pengaturan pengiriman</span>
              <span class="text-xs text-slate-500">
                Jeda dikirim sangat acak (anti-pola) dalam rentang ini + jeda istirahat alami otomatis tiap 4–8 pesan agar aman dari deteksi spam WhatsApp.
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-4">
              <span class="w-40 text-xs font-medium text-slate-600">Interval pengiriman</span>
              <div class="flex flex-wrap items-center gap-2">
                <div class="inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <button
                    type="button"
                    aria-label="Kurangi interval minimum"
                    (click)="adjustMinInterval(-1)"
                    class="h-full w-9 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  >
                    -
                  </button>
                  <span class="w-12 text-center font-mono text-xs font-semibold text-slate-900">
                    {{ minIntervalSeconds() }}
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah interval minimum"
                    (click)="adjustMinInterval(1)"
                    class="h-full w-9 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  >
                    +
                  </button>
                </div>

                <span class="text-slate-400">~</span>

                <div class="inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <button
                    type="button"
                    aria-label="Kurangi interval maksimum"
                    (click)="adjustMaxInterval(-1)"
                    class="h-full w-9 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  >
                    -
                  </button>
                  <span class="w-12 text-center font-mono text-xs font-semibold text-slate-900">
                    {{ maxIntervalSeconds() }}
                  </span>
                  <button
                    type="button"
                    aria-label="Tambah interval maksimum"
                    (click)="adjustMaxInterval(1)"
                    class="h-full w-9 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  >
                    +
                  </button>
                </div>

                <span class="text-xs text-slate-600">detik</span>
              </div>
            </div>

            <div
              class="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs"
              [class]="
                estimatedTargetCount() > 0
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
              "
              data-testid="broadcast-target-estimate"
            >
              <span>
                @if (estimatedTargetCount() > 0) {
                  Estimasi target siap kirim: <strong>{{ estimatedTargetCount() }}</strong>
                  {{ targetMode() === 'grup_komunitas' ? 'grup/komunitas' : 'kontak unik' }}
                } @else {
                  Belum ada target dipilih. Isi nomor WhatsApp, unggah Excel, pilih grup, atau pilih label.
                }
              </span>
              @if (rewriteWithAi()) {
                <span class="font-medium text-[#16A34A]">AI Anti-Duplikat Aktif ✨</span>
              }
            </div>

            <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
              <button
                type="button"
                data-testid="send-broadcast-btn"
                [disabled]="osnData.broadcastBusy()"
                (click)="onSendBroadcast()"
                class="inline-flex h-11 min-w-[260px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#22C55E] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#16A34A] disabled:opacity-50"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">send</mat-icon>
                <span>{{ osnData.broadcastBusy() ? 'Memproses Antrean...' : 'Kirim' }}</span>
              </button>

              <button
                type="button"
                (click)="activeView.set('stats'); osnData.loadBroadcasts()"
                class="px-4 text-sm font-semibold text-[#22C55E] underline underline-offset-4 hover:text-[#16A34A]"
              >
                Statistik →
              </button>
            </div>
          </div>
        </div>
      } @else {
        <!-- STATISTIK BROADCAST VIEW -->
        <div class="space-y-5 p-6" data-testid="broadcast-stats-panel">
          @for (job of osnData.broadcastSnapshot().jobs; track job.id) {
            <div class="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="text-sm font-bold text-slate-900">{{ job.title }}</h3>
                    <span
                      class="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                      [class]="
                        job.status === 'selesai'
                          ? 'bg-emerald-100 text-emerald-800'
                          : job.status === 'berjalan'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-slate-200 text-slate-700'
                      "
                    >
                      {{ job.status.toUpperCase() }}
                    </span>
                  </div>
                  <p class="mt-0.5 font-mono text-[11px] text-slate-500">
                    {{ job.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }} · Jeda acak
                    {{ job.minIntervalSeconds }}–{{ job.maxIntervalSeconds }} dtk
                    {{ job.rewriteWithAi ? '· Tulis Ulang AI Aktif' : '' }}
                  </p>
                  @if (job.senderSummary) {
                    <p class="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">swap_horiz</mat-icon>
                      <span>{{ job.senderSummary }}</span>
                    </p>
                  }
                </div>

                @if (job.status === 'berjalan') {
                  <button
                    type="button"
                    (click)="osnData.stopBroadcastCampaign(job.id)"
                    class="inline-flex h-8 items-center gap-1 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">stop_circle</mat-icon>
                    <span>Hentikan</span>
                  </button>
                } @else {
                  <button
                    type="button"
                    (click)="osnData.deleteBroadcastJob(job.id)"
                    class="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_outline</mat-icon>
                    <span>Hapus Riwayat</span>
                  </button>
                }
              </div>

              <!-- Counters + Progress Bar -->
              <div class="grid grid-cols-3 gap-3 text-center text-xs">
                <div class="rounded-lg border border-emerald-200 bg-white py-2">
                  <p class="font-mono text-base font-bold text-emerald-700">{{ job.sentCount }}</p>
                  <p class="text-[11px] text-slate-500">Terkirim</p>
                </div>
                <div class="rounded-lg border border-rose-200 bg-white py-2">
                  <p class="font-mono text-base font-bold text-rose-600">{{ job.failedCount }}</p>
                  <p class="text-[11px] text-slate-500">Gagal</p>
                </div>
                <div class="rounded-lg border border-slate-200 bg-white py-2">
                  <p class="font-mono text-base font-bold text-slate-700">{{ job.queuedCount }}</p>
                  <p class="text-[11px] text-slate-500">Antrean</p>
                </div>
              </div>

              <div class="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  class="h-full bg-[#22C55E] transition-all"
                  [style.width.%]="progressPercent(job.sentCount + job.failedCount, job.totalTargets)"
                ></div>
              </div>

              <!-- Recipients Detail -->
              <div class="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                <table class="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr class="border-b border-slate-100 bg-slate-50 text-slate-600">
                      <th class="px-3 py-2 font-semibold">Target</th>
                      <th class="px-3 py-2 font-semibold">Pengirim</th>
                      <th class="px-3 py-2 font-semibold">Status</th>
                      <th class="px-3 py-2 font-semibold">Pesan &amp; Keterangan</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    @for (rec of job.recipients; track rec.target) {
                      <tr>
                        <td class="px-3 py-2 align-top font-mono text-[11px] text-slate-800 whitespace-nowrap">
                          {{ rec.target }}
                        </td>
                        <td class="px-3 py-2 align-top whitespace-nowrap">
                          @if (rec.senderLabel) {
                            <span class="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {{ rec.senderLabel }}
                            </span>
                          } @else {
                            <span class="text-[10px] text-slate-400">—</span>
                          }
                        </td>
                        <td class="px-3 py-2 align-top whitespace-nowrap">
                          <span
                            class="rounded px-2 py-0.5 text-[10px] font-semibold"
                            [class]="
                              rec.status === 'terkirim'
                                ? 'bg-emerald-50 text-emerald-700'
                                : rec.status === 'gagal'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                            "
                          >
                            {{ rec.status }}
                          </span>
                        </td>
                        <td class="px-3 py-2 align-top text-slate-600">
                          <p class="line-clamp-2 text-[11px]">{{ rec.renderedMessage }}</p>
                          <p class="mt-0.5 text-[10px] text-slate-400">{{ rec.detail }}</p>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          } @empty {
            <div class="py-16 text-center text-xs text-slate-400">
              Belum ada riwayat kampanye Broadcast yang dikirim.
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class BroadcastView {
  readonly osnData = inject(OsnData);

  readonly messageBox = viewChild<ElementRef<HTMLTextAreaElement>>('messageBox');

  readonly activeView = signal<'compose' | 'stats'>('compose');
  readonly targetMode = signal<BroadcastTargetMode>('kontak');

  // Kontak target inputs
  readonly manualPhones = signal('');
  readonly excelPhones = signal<string[]>([]);
  readonly excelFileName = signal('');
  readonly selectedGroupForMembers = signal('');
  readonly selectedLabelTarget = signal('');

  // Grup & Komunitas target input
  readonly selectedCommunityJids = signal<Set<string>>(new Set());

  // Message composer
  readonly rewriteWithAi = signal(false);
  readonly selectedTemplateId = signal('');
  readonly showSaveTemplateBox = signal(false);
  readonly newTemplateName = signal('');
  readonly messageText = signal(
    'Halo Bunda/Ayah 🙏😊, kami dari LKP Prestasi Nusantara ingin menginformasikan jadwal & panduan Simulasi CBT OSN 2026 di https://ujiancbt.ai.studio/ untuk Ananda tercinta! ✨\n\n1️⃣ Buka *https://ujiancbt.ai.studio/* melalui Google Chrome / Safari\n2️⃣ Pilih tab *Login Siswa* lalu masukkan *Nama Lengkap Anak* & *Nomor WA Terdaftar*\n\nJika ada kendala atau butuh bantuan pengecekan data Ananda, silakan balas pesan ini kapan saja ya Bunda/Ayah! 🤗📘',
  );

  // Attachment & Voice Note
  readonly attachmentTypes: BroadcastAttachmentType[] = [
    'Gambar',
    'Video',
    'Dokumen',
    'Kontak',
  ];
  readonly includeAttachment = signal(false);
  readonly attachmentType = signal<BroadcastAttachmentType>('Gambar');
  readonly attachmentDataUrl = signal('');
  readonly attachmentFileName = signal('');
  readonly attachmentMimeType = signal('');
  readonly contactCardName = signal('');
  readonly contactCardPhone = signal('');

  readonly includeVoiceNote = signal(false);
  readonly voiceAudioDataUrl = signal('');
  readonly voiceAudioName = signal('');
  readonly voiceAudioMime = signal('');

  // Interval Settings (safer anti-spam default: 15-42 detik + jeda istirahat alami)
  readonly minIntervalSeconds = signal(15);
  readonly maxIntervalSeconds = signal(42);

  readonly personalizationTokens = [
    {label: 'Nomor WhatsApp', token: '{{nomor}}'},
    {label: 'Bunda/Ayah', token: '{{nama}}'},
    {label: 'ID Peserta', token: '{{id_peserta}}'},
    {label: 'Bidang', token: '{{bidang}}'},
    {label: 'Status', token: '{{status}}'},
  ];

  readonly attachmentAcceptAttr = computed(() => {
    switch (this.attachmentType()) {
      case 'Gambar':
        return 'image/*';
      case 'Video':
        return 'video/*';
      case 'Dokumen':
        return '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';
      case 'Kontak':
        return '*/*';
    }
  });

  readonly estimatedTargetCount = computed(() => {
    if (this.targetMode() === 'grup_komunitas') {
      return this.selectedCommunityJids().size;
    }
    const keys = new Set<string>();
    for (const phone of parseBroadcastPhoneListCsv(this.manualPhones())) {
      const d = normalizeWaPhoneDigits(phone);
      if (d) keys.add(d);
    }
    for (const phone of this.excelPhones()) {
      const d = normalizeWaPhoneDigits(phone);
      if (d) keys.add(d);
    }
    const groupJid = this.selectedGroupForMembers();
    if (groupJid) {
      const grp = this.osnData.broadcastSnapshot().groups.find((g) => g.jid === groupJid);
      for (const m of grp?.members ?? []) {
        const d = normalizeWaPhoneDigits(m.phoneNumber || m.jid);
        keys.add(d || m.jid);
      }
    }
    const lbl = this.selectedLabelTarget();
    if (lbl) {
      for (const c of this.osnData.labelsSnapshot().contacts) {
        if (c.labels.includes(lbl)) {
          keys.add(c.phoneDigits || c.key);
        }
      }
    }
    return keys.size;
  });

  // Secondary broadcast account selection (strictly Akun ke-2 & Akun ke-3)
  readonly disabledSecondaryIds = signal<Set<string>>(new Set());
  readonly creatingSlot = signal(false);

  readonly primarySession = computed<WaAccountSessionSummary | null>(() => {
    return (
      this.osnData
        .waSessionsSnapshot()
        .sessions.find((s) => isPrimaryWaSession(s)) ?? null
    );
  });

  readonly eligibleSecondarySenders = computed<WaAccountSessionSummary[]>(() =>
    selectBroadcastEligibleSessions(this.osnData.waSessionsSnapshot().sessions),
  );

  readonly secondarySlotTwo = computed<WaAccountSessionSummary | null>(
    () => this.eligibleSecondarySenders()[0] ?? null,
  );

  readonly secondarySlotThree = computed<WaAccountSessionSummary | null>(
    () => this.eligibleSecondarySenders()[1] ?? null,
  );

  readonly connectedSecondarySenders = computed<WaAccountSessionSummary[]>(() =>
    this.eligibleSecondarySenders().filter((s) => s.status === 'connected'),
  );

  readonly selectedConnectedSenders = computed<WaAccountSessionSummary[]>(() => {
    const disabled = this.disabledSecondaryIds();
    return this.connectedSecondarySenders().filter((s) => !disabled.has(s.id));
  });

  readonly selectedSenderSummary = computed(() =>
    formatBroadcastSenderSummary(this.selectedConnectedSenders()),
  );

  constructor() {
    void this.osnData.loadWaSessions();
    void this.osnData.loadBroadcasts();
    void this.osnData.loadLabels();
  }

  isSecondarySelected(sessionId: string): boolean {
    return !this.disabledSecondaryIds().has(sessionId);
  }

  toggleSecondarySender(sessionId: string, checked: boolean): void {
    this.disabledSecondaryIds.update((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });
  }

  async onCreateSecondaryAccount(slotNumber: 2 | 3): Promise<void> {
    if (this.creatingSlot()) return;
    this.creatingSlot.set(true);
    try {
      await this.osnData.createWaSession(`Akun WA ${slotNumber}`);
      await this.osnData.loadWaSessions();
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || `Gagal membuat Akun WA ${slotNumber}.`,
      );
    } finally {
      this.creatingSlot.set(false);
    }
  }

  downloadExcelTemplate(): void {
    const csv = buildExcelTemplateCsv();
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'templat-nomor-whatsapp-osn.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.osnData.showBanner('success', 'Templat Excel/CSV berhasil diunduh.');
  }

  onExcelFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseBroadcastPhoneListCsv(text);
      this.excelPhones.set(parsed);
      this.excelFileName.set(file.name);
      if (parsed.length === 0) {
        this.osnData.showBanner(
          'error',
          'Tidak ditemukan nomor WhatsApp valid di dalam file CSV/Excel tersebut.',
        );
      } else {
        this.osnData.showBanner(
          'success',
          `${parsed.length} nomor WhatsApp dimuat dari ${file.name}.`,
        );
      }
    };
    reader.readAsText(file);
    if (input) input.value = '';
  }

  toggleCommunityGroup(jid: string, checked: boolean): void {
    this.selectedCommunityJids.update((prev) => {
      const next = new Set(prev);
      if (checked) next.add(jid);
      else next.delete(jid);
      return next;
    });
  }

  selectAllCommunities(): void {
    const all = this.osnData.broadcastSnapshot().groups.map((g) => g.jid);
    this.selectedCommunityJids.set(new Set(all));
  }

  onSelectTemplate(tplId: string): void {
    this.selectedTemplateId.set(tplId);
    if (!tplId) return;
    const found = this.osnData
      .broadcastSnapshot()
      .templates.find((t) => t.id === tplId);
    if (found) {
      this.messageText.set(found.content);
    }
  }

  async onSaveAsTemplate(): Promise<void> {
    const name = this.newTemplateName().trim();
    const content = this.messageText().trim();
    if (!name || !content) {
      this.osnData.showBanner('error', 'Isi nama templat dan teks pesan terlebih dahulu.');
      return;
    }
    await this.osnData.saveBroadcastTemplate(name, content);
    this.newTemplateName.set('');
    this.showSaveTemplateBox.set(false);
  }

  async onDeleteSelectedTemplate(): Promise<void> {
    const id = this.selectedTemplateId();
    if (!id) return;
    await this.osnData.deleteBroadcastTemplate(id);
    this.selectedTemplateId.set('');
  }

  clearAttachment(): void {
    this.attachmentDataUrl.set('');
    this.attachmentFileName.set('');
    this.attachmentMimeType.set('');
    this.contactCardName.set('');
    this.contactCardPhone.set('');
  }

  clearVoiceAudio(): void {
    this.voiceAudioDataUrl.set('');
    this.voiceAudioName.set('');
    this.voiceAudioMime.set('');
    this.includeVoiceNote.set(false);
  }

  insertTokenAtCursor(token: string): void {
    const el = this.messageBox()?.nativeElement;
    const cur = this.messageText();
    if (!el) {
      this.messageText.set(`${cur} ${token}`);
      return;
    }
    const start = el.selectionStart ?? cur.length;
    const end = el.selectionEnd ?? cur.length;
    const next = cur.slice(0, start) + token + cur.slice(end);
    this.messageText.set(next);
    queueMicrotask(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  getLabelCount(name: string): number {
    return this.osnData.labelsSnapshot().countsByLabel[name] || 0;
  }

  clearSelectedCommunities(): void {
    this.selectedCommunityJids.set(new Set());
  }

  formatSelection(
    fmt: 'bold' | 'italic' | 'strike' | 'bullet' | 'number' | 'quote' | 'code',
  ): void {
    const el = this.messageBox()?.nativeElement;
    const cur = this.messageText();
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    const res = applyWhatsAppFormatting(cur, start, end, fmt);
    this.messageText.set(res.nextText);
    queueMicrotask(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(res.cursorPos, res.cursorPos);
      }
    });
  }

  appendApologyNote(): void {
    const cur = this.messageText().trimEnd();
    const note =
      '\n\nMohon maaf apabila pesan ini sempat mengganggu waktu istirahat Bunda/Ayah 🙏😊. Jika tidak berkenan menerima info lanjutan, cukup balas "Tidak" ya Bunda/Ayah.';
    if (!cur.includes('Mohon maaf apabila pesan ini sempat mengganggu')) {
      this.messageText.set(cur + note);
    }
  }

  appendTimestamp(): void {
    const cur = this.messageText().trimEnd();
    const now = new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    this.messageText.set(`${cur}\n\n🕒 Dikirim: ${now} WIB`);
  }

  onAttachmentSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      this.osnData.showBanner('error', 'Ukuran lampiran maksimal 14 MB.');
      if (input) input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      this.attachmentDataUrl.set(dataUrl);
      this.attachmentFileName.set(file.name);
      this.attachmentMimeType.set(file.type || 'application/octet-stream');
    };
    reader.readAsDataURL(file);
    if (input) input.value = '';
  }

  onVoiceAudioSelected(event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      this.osnData.showBanner('error', 'Ukuran audio maksimal 14 MB.');
      if (input) input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      this.voiceAudioDataUrl.set(dataUrl);
      this.voiceAudioName.set(file.name);
      this.voiceAudioMime.set(file.type || 'audio/ogg');
      this.includeVoiceNote.set(true);
    };
    reader.readAsDataURL(file);
    if (input) input.value = '';
  }

  adjustMinInterval(delta: number): void {
    const next = Math.max(1, Math.min(300, this.minIntervalSeconds() + delta));
    this.minIntervalSeconds.set(next);
    if (this.maxIntervalSeconds() < next) {
      this.maxIntervalSeconds.set(next);
    }
  }

  adjustMaxInterval(delta: number): void {
    const next = Math.max(
      this.minIntervalSeconds(),
      Math.min(300, this.maxIntervalSeconds() + delta),
    );
    this.maxIntervalSeconds.set(next);
  }

  progressPercent(done: number, total: number): number {
    if (total <= 0) return 0;
    return Math.min(100, Math.round((done / total) * 100));
  }

  async onSendBroadcast(): Promise<void> {
    const selectedSenders = this.selectedConnectedSenders();
    if (selectedSenders.length === 0) {
      this.osnData.showBanner(
        'error',
        this.connectedSecondarySenders().length === 0
          ? 'Broadcast wajib menggunakan Akun ke-2 dan/atau Akun ke-3 (bukan Akun Utama). Hubungkan QR Akun ke-2 atau Akun ke-3 terlebih dahulu.'
          : 'Centang minimal 1 akun pengirim (Akun ke-2 atau Akun ke-3) sebelum mengirim broadcast.',
      );
      return;
    }

    const attachPayload: BroadcastAttachmentPayload | null = this.includeAttachment()
      ? {
          type: this.attachmentType(),
          fileName: this.attachmentFileName() || undefined,
          mimeType: this.attachmentMimeType() || undefined,
          dataUrl: this.attachmentDataUrl() || undefined,
          contactName: this.contactCardName() || undefined,
          contactPhone: this.contactCardPhone() || undefined,
        }
      : null;

    if (this.estimatedTargetCount() === 0) {
      this.osnData.showBanner(
        'error',
        this.targetMode() === 'grup_komunitas'
          ? 'Centang minimal 1 Grup atau Komunitas WhatsApp tujuan terlebih dahulu.'
          : 'Isi minimal 1 Nomor WhatsApp, unggah Excel, pilih grup, atau pilih label tujuan.',
      );
      return;
    }

    const validation = validateBroadcastPayload({
      messageTemplate: this.messageText(),
      includeAttachment: this.includeAttachment(),
      attachment: attachPayload,
      includeVoiceNote: this.includeVoiceNote(),
      voiceAudioDataUrl: this.voiceAudioDataUrl() || undefined,
    });
    if (!validation.valid) {
      this.osnData.showBanner('error', validation.error || 'Periksa kembali data broadcast.');
      return;
    }

    try {
      await this.osnData.startBroadcastCampaign({
        title:
          this.targetMode() === 'grup_komunitas'
            ? 'Broadcast Grup & Komunitas'
            : this.selectedLabelTarget()
              ? `Broadcast Label: ${this.selectedLabelTarget()}`
              : 'Broadcast Kontak OSN',
        targetMode: this.targetMode(),
        manualPhones: this.manualPhones(),
        excelPhones: this.excelPhones(),
        selectedGroupJid: this.selectedGroupForMembers() || undefined,
        selectedLabels: this.selectedLabelTarget()
          ? [this.selectedLabelTarget()]
          : undefined,
        groupCommunityJids: Array.from(this.selectedCommunityJids()),
        senderSessionIds: selectedSenders.map((s) => s.id),
        messageTemplate: this.messageText(),
        rewriteWithAi: this.rewriteWithAi(),
        includeAttachment: this.includeAttachment(),
        attachment: attachPayload,
        includeVoiceNote: this.includeVoiceNote(),
        voiceAudioDataUrl: this.voiceAudioDataUrl() || undefined,
        voiceAudioName: this.voiceAudioName() || undefined,
        voiceAudioMime: this.voiceAudioMime() || undefined,
        minIntervalSeconds: this.minIntervalSeconds(),
        maxIntervalSeconds: this.maxIntervalSeconds(),
      });
      this.activeView.set('stats');
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal memulai broadcast pesan.',
      );
    }
  }
}
