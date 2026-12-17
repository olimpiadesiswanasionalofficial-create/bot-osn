import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {
  MAX_PINNED_CHATS,
  MAX_PINNED_MESSAGES,
} from '../core/osn-logic';
import {
  OSN_BIDANG_LIST,
  type BotMessageItem,
  type ChatAttentionFlag,
  type ChatFlagColor,
  type OsnBidang,
  type RealWaMessageItem,
  type WaChannelItem,
  type WaStatusEntry,
} from '../core/osn-models';
import {FirebaseClient} from '../services/firebase-client';
import {OsnData} from '../services/osn-data';
import {ConfirmDialog} from './confirm-dialog';

@Component({
  selector: 'app-whatsapp-bot-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, DatePipe, ConfirmDialog],
  host: {
    '(document:keydown.escape)': 'onEscapeKey($event)',
  },
  template: `
    @if (!isConsoleUnlocked()) {
      <!-- Authentic Full-Viewport WhatsApp Web QR Barcode Pairing Screen -->
      <div data-testid="wa-barcode-gate" class="min-h-screen bg-[#EAE6DF] pb-12">
        <!-- Signature WhatsApp Web Emerald Top Ribbon -->
        <header class="h-[222px] w-full bg-[#00A884]">
          <div class="mx-auto flex max-w-[1000px] items-center justify-between gap-4 px-4 pt-6 sm:px-8 sm:pt-7">
            <div class="flex items-center gap-3 text-white">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#00A884]">
                <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 0 0-8.65 15l-1.3 4.75 4.88-1.28A10 10 0 1 0 12 2zm5.2 14.1c-.22.62-1.28 1.18-1.78 1.25-.46.07-1.05.1-1.7-.1-.4-.13-.9-.3-1.56-.58-2.74-1.18-4.53-3.95-4.67-4.13-.14-.18-1.12-1.49-1.12-2.84 0-1.35.7-2.01.95-2.28.25-.27.55-.34.73-.34h.53c.17 0 .4-.06.62.47.22.54.78 1.9.85 2.04.07.14.11.31.02.5-.09.18-.14.3-.28.46-.14.16-.29.36-.42.48-.14.14-.28.29-.12.56.16.27.71 1.17 1.53 1.9 1.05.94 1.93 1.23 2.2 1.37.27.14.43.11.59-.07.16-.18.68-.8.86-1.07.18-.27.36-.23.61-.14.25.09 1.59.75 1.86.88.27.14.45.2.52.32.07.12.07.68-.15 1.3z" />
                </svg>
              </div>
              <span class="font-display text-sm font-semibold tracking-wide text-white uppercase">
                WHATSAPP BOT OLIMPIADE OSN
              </span>
            </div>
          </div>
        </header>

        <!-- Floating WhatsApp Web Pairing Paper Card -->
        <main class="mx-auto -mt-[126px] max-w-[960px] px-4 sm:px-6">
          <div class="rounded-lg bg-white p-6 shadow-[0_17px_50px_0_rgba(11,20,26,0.19),0_12px_15px_0_rgba(11,20,26,0.24)] sm:p-12">
            <!-- Multi-Akun WhatsApp Switcher Bar (selalu terlihat meski sedang scan QR akun baru) -->
            <div
              data-testid="qr-multi-session-bar"
              class="-mx-6 -mt-6 mb-6 rounded-t-lg border-b border-[#E9EDEF] bg-[#F8FAFC] px-6 py-3.5 sm:-mx-12 sm:-mt-12 sm:mb-8 sm:px-12"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2 text-xs font-semibold text-[#111B21]">
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px] text-[#008069]">
                    manage_accounts
                  </mat-icon>
                  <span>
                    Multi-Sesi Akun WhatsApp ({{ osnData.waSessionsSnapshot().connectedCount }}/{{
                      osnData.waSessionsSnapshot().sessions.length || 1
                    }} terhubung)
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="logout-all-wa-sessions-btn"
                    (click)="requestLogoutAllSessions()"
                    [disabled]="osnData.waSessionSwitching() || osnData.qrRefreshing()"
                    title="Logout dan hapus seluruh kredensial sesi WhatsApp yang tersimpan"
                    class="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_sweep</mat-icon>
                    <span>Logout &amp; Hapus Semua Sesi</span>
                  </button>
                  <button
                    type="button"
                    data-testid="qr-add-account-btn"
                    (click)="toggleAddAccountForm()"
                    [disabled]="osnData.waSessionSwitching() || osnData.waSessionsSnapshot().sessions.length >= maxWaSessions"
                    class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#00A884] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#008069] disabled:opacity-50 whitespace-nowrap"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">person_add</mat-icon>
                    <span>{{ showAddAccountForm() ? 'Tutup Form' : '+ Login Akun Baru' }}</span>
                  </button>
                </div>
              </div>

              @if (osnData.waSessionsSnapshot().sessions.length > 0) {
                <div class="mt-2.5 flex flex-wrap items-center gap-2">
                  @for (acc of osnData.waSessionsSnapshot().sessions; track acc.id) {
                    <div
                      class="inline-flex items-center rounded-lg border text-xs transition-colors"
                      [class]="
                        acc.id === osnData.waSessionsSnapshot().activeSessionId
                          ? 'border-[#00A884] bg-[#E7FCE3] text-[#008069]'
                          : 'border-[#D1D7DB] bg-white text-[#3B4A54]'
                      "
                    >
                      <button
                        type="button"
                        [attr.data-testid]="'qr-session-pill-' + acc.id"
                        (click)="onSwitchSession(acc.id)"
                        [disabled]="osnData.waSessionSwitching()"
                        class="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium hover:opacity-90 disabled:opacity-60"
                      >
                        <span
                          class="h-2 w-2 shrink-0 rounded-full"
                          [class]="
                            acc.status === 'connected'
                              ? 'bg-[#25D366]'
                              : acc.status === 'error'
                                ? 'bg-rose-500'
                                : 'bg-amber-400'
                          "
                        ></span>
                        <span class="max-w-[140px] truncate font-semibold">{{ acc.label }}</span>
                        @if (acc.pairedPhone) {
                          <span class="font-mono text-[10px] opacity-80">({{ acc.pairedPhone }})</span>
                        } @else if (acc.status === 'connected') {
                          <span class="text-[10px] font-semibold">Terhubung</span>
                        }
                        @if (acc.unreadTotal > 0) {
                          <span class="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 font-mono text-[10px] font-bold text-white">
                            {{ acc.unreadTotal }}
                          </span>
                        }
                      </button>
                      @if (!acc.isDefault) {
                        <button
                          type="button"
                          [attr.data-testid]="'qr-remove-session-' + acc.id"
                          (click)="requestRemoveSession(acc.id, acc.label)"
                          [attr.aria-label]="'Hapus sesi ' + acc.label"
                          title="Hapus Sesi Akun"
                          class="inline-flex h-7 w-7 items-center justify-center border-l border-current/15 text-[#667781] hover:text-rose-600"
                        >
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">close</mat-icon>
                        </button>
                      }
                    </div>
                  }
                </div>
              }

              @if (showAddAccountForm()) {
                <form
                  [formGroup]="addAccountForm"
                  (ngSubmit)="onCreateNewAccount()"
                  class="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E9EDEF] pt-3"
                >
                  <label for="qr-new-acc-label" class="sr-only">Nama Akun WhatsApp Baru</label>
                  <input
                    id="qr-new-acc-label"
                    data-testid="new-wa-account-label-input"
                    type="text"
                    formControlName="label"
                    placeholder="Contoh: Admin CS 2 / Nomor Cadangan"
                    class="h-8 min-w-[200px] flex-1 rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                  />
                  <button
                    type="submit"
                    data-testid="submit-new-wa-account-btn"
                    [disabled]="osnData.waSessionSwitching() || addAccountForm.invalid"
                    class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#008069] px-3 text-xs font-semibold text-white hover:bg-[#006D59] disabled:opacity-50"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">qr_code_2</mat-icon>
                    <span>Buat Slot &amp; Scan QR</span>
                  </button>
                  <button
                    type="button"
                    (click)="showAddAccountForm.set(false)"
                    class="inline-flex h-8 items-center rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#54656F] hover:bg-[#F0F2F5]"
                  >
                    Batal
                  </button>
                </form>
              }
            </div>

            <div class="grid grid-cols-1 items-center gap-10 md:grid-cols-12">
              <!-- Left: Pairing Instructions -->
              <div class="space-y-6 md:col-span-7">
                <div>
                  <h1 class="font-display text-2xl font-light tracking-tight text-[#41525D] sm:text-[28px] sm:leading-9">
                    Gunakan Bot WhatsApp OSN di browser Anda
                  </h1>
                  <p class="mt-2.5 text-sm leading-relaxed text-[#667781]">
                    Tautkan akun WhatsApp Anda untuk menyinkronkan daftar chat asli, foto profil kontak/grup, riwayat percakapan lama, serta menjalankan auto-reply Bot WA Olimpiade OSN secara otomatis.
                  </p>
                </div>

                <ol class="space-y-4 text-[15px] leading-relaxed text-[#3B4A54]">
                  <li class="flex items-start gap-3">
                    <span class="mt-0.5 font-mono text-sm font-semibold text-[#008069]">1.</span>
                    <span>Buka aplikasi <strong>WhatsApp</strong> di ponsel Anda.</span>
                  </li>
                  <li class="flex items-start gap-3">
                    <span class="mt-0.5 font-mono text-sm font-semibold text-[#008069]">2.</span>
                    <span>
                      Ketuk <strong>Menu</strong>
                      <mat-icon class="mx-0.5 inline-block align-middle !text-[18px] !w-[18px] !h-[18px] text-[#54656F]">more_vert</mat-icon>
                      di Android atau <strong>Pengaturan</strong>
                      <mat-icon class="mx-0.5 inline-block align-middle !text-[17px] !w-[17px] !h-[17px] text-[#54656F]">settings</mat-icon>
                      di iPhone.
                    </span>
                  </li>
                  <li class="flex items-start gap-3">
                    <span class="mt-0.5 font-mono text-sm font-semibold text-[#008069]">3.</span>
                    <span>
                      Pilih <strong>Perangkat Tertaut</strong>, ketuk <strong>Tautkan Perangkat</strong>, lalu arahkan ponsel Anda ke layar ini untuk memindai barcode QR.
                    </span>
                  </li>
                </ol>

                <div class="space-y-3 border-t border-[#E9EDEF] pt-5">
                  <div class="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      data-testid="confirm-scan-btn"
                      (click)="confirmBarcodeScan()"
                      [disabled]="linking()"
                      class="inline-flex h-11 items-center gap-2 rounded-lg bg-[#00A884] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#008069] disabled:opacity-50"
                    >
                      <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">check_circle</mat-icon>
                      <span>{{ linking() ? 'Menghubungkan Perangkat...' : 'Konfirmasi Scan Barcode & Masuk WA' }}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="refresh-qr-btn"
                      (click)="rotateBarcode()"
                      [disabled]="osnData.qrRefreshing()"
                      class="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[#D1D7DB] bg-white px-4 text-xs font-semibold text-[#3B4A54] transition-colors hover:bg-[#F0F2F5] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <mat-icon
                        class="!text-[17px] !w-[17px] !h-[17px]"
                        [class.animate-spin]="osnData.qrRefreshing()"
                      >
                        refresh
                      </mat-icon>
                      <span>{{ osnData.qrRefreshing() ? 'Memperbarui...' : 'Perbarui Barcode' }}</span>
                    </button>
                  </div>

                  <div>
                    <button
                      type="button"
                      data-testid="toggle-pair-phone-btn"
                      (click)="showPhonePairing.set(!showPhonePairing())"
                      class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008069] hover:underline"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">phonelink_setup</mat-icon>
                      <span>
                        {{
                          showPhonePairing()
                            ? 'Tutup opsi tautan nomor telepon'
                            : 'Kamera bermasalah? Tautkan dengan nomor telepon (kode 8 digit)'
                        }}
                      </span>
                    </button>

                    @if (showPhonePairing()) {
                      <div class="mt-3 rounded-xl border border-[#E9EDEF] bg-[#F8FAFC] p-3.5">
                        <p class="text-xs text-[#54656F]">
                          Masukkan nomor WhatsApp Anda (contoh: <span class="font-mono">081234567890</span>), lalu masukkan kode 8-digit di HP pada menu <strong>Perangkat Tertaut → Tautkan dengan nomor telepon</strong>.
                        </p>
                        <form
                          [formGroup]="pairPhoneForm"
                          (ngSubmit)="onRequestPairingCode()"
                          class="mt-2.5 flex flex-wrap items-center gap-2"
                        >
                          <label for="pair-phone-input" class="sr-only">Nomor WhatsApp untuk Kode Tautan</label>
                          <input
                            id="pair-phone-input"
                            type="tel"
                            formControlName="phoneNumber"
                            placeholder="081234567890"
                            class="h-9 flex-1 min-w-[180px] rounded-lg border border-[#D1D7DB] bg-white px-3 font-mono text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                          />
                          <button
                            type="submit"
                            data-testid="request-pair-code-btn"
                            [disabled]="osnData.qrRefreshing() || pairPhoneForm.invalid"
                            class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008069] px-3.5 text-xs font-semibold text-white hover:bg-[#006D59] disabled:opacity-50 whitespace-nowrap"
                          >
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">pin</mat-icon>
                            <span>Dapatkan Kode</span>
                          </button>
                        </form>
                        @if (pairPhoneError(); as pErr) {
                          <p class="mt-2 text-xs font-medium text-rose-600">{{ pErr }}</p>
                        }
                        @if (osnData.waQr().pairingCode; as pCode) {
                          <div class="mt-3 flex items-center justify-between rounded-lg border border-[#00A884]/40 bg-[#E7FCE3] px-3.5 py-2.5">
                            <span class="text-xs font-medium text-[#008069]">Kode Tautan Anda:</span>
                            <span class="font-mono text-lg font-bold tracking-widest text-[#111B21]">{{ pCode }}</span>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              </div>

              <!-- Right: Real Scannable WhatsApp Multi-Device QR Code -->
              <div class="flex flex-col items-center justify-center md:col-span-5">
                <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
                  @if (osnData.waQr().qrDataUrl; as qrUrl) {
                    <img
                      data-testid="wa-qr-barcode"
                      [src]="qrUrl"
                      alt="Barcode QR WhatsApp Bot OSN"
                      referrerpolicy="no-referrer"
                      style="image-rendering: pixelated;"
                      class="h-64 w-64 rounded-sm bg-white object-contain"
                    />
                  } @else {
                    <div
                      data-testid="wa-qr-barcode"
                      class="flex h-64 w-64 flex-col items-center justify-center gap-2.5 rounded-lg bg-[#F0F2F5] p-4 text-center"
                    >
                      <mat-icon
                        class="!text-[34px] !w-[34px] !h-[34px]"
                        [class]="osnData.waQr().status === 'error' ? 'text-rose-600' : 'text-[#00A884]'"
                      >
                        {{ osnData.waQr().status === 'error' ? 'error_outline' : 'qr_code_scanner' }}
                      </mat-icon>
                      <p class="text-xs font-medium text-[#3B4A54]">
                        {{
                          osnData.waQr().errorMessage ||
                            'Menghubungkan ke server WhatsApp untuk mengambil QR baru...'
                        }}
                      </p>
                      @if (osnData.waQr().status === 'error') {
                        <button
                          type="button"
                          (click)="rotateBarcode()"
                          class="mt-1 inline-flex h-8 items-center gap-1 rounded-lg bg-[#00A884] px-3 text-xs font-semibold text-white hover:bg-[#008069]"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">refresh</mat-icon>
                          <span>Buat QR Baru</span>
                        </button>
                      }
                    </div>
                  }
                </div>

                <div class="mt-4 text-center">
                  <p class="text-xs font-medium text-[#008069]">
                    @if (osnData.waQr().status === 'connecting' && osnData.waQr().errorMessage) {
                      {{ osnData.waQr().errorMessage }}
                    } @else if (osnData.waQr().mode === 'baileys_md' && osnData.waQr().qrDataUrl) {
                      Siap dipindai via WhatsApp → Perangkat Tertaut (QR aktif otomatis)
                    } @else if (osnData.waQr().status === 'error') {
                      Sesi QR terputus — klik Perbarui Barcode
                    } @else {
                      Memuat sesi WhatsApp Multi-Device...
                    }
                  </p>
                  <p class="mt-1 font-mono text-[11px] text-[#667781] tabular-nums">
                    {{ osnData.activeWaSession()?.label || 'Akun Utama' }} · {{ osnData.botConfig().botPhoneNumber }} · Sinkronisasi QR Real-Time
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    } @else {
      <!-- Authentic Full-Viewport WhatsApp Web 2-Pane Bot Console -->
      <section
        data-testid="wa-bot-console"
        class="flex w-full flex-col bg-white lg:flex-row"
        [class]="
          compact()
            ? 'h-[580px] overflow-hidden rounded-2xl border border-[#D1D7DB]'
            : 'min-h-0 flex-1 overflow-hidden'
        "
      >
        <!-- Left Pane: WhatsApp Chats Sidebar -->
        <aside
          class="flex w-full flex-col border-r border-[#D1D7DB] bg-white lg:w-[370px] xl:w-[400px] lg:shrink-0"
          [class]="mobileShowChat() ? 'hidden lg:flex' : 'flex flex-1 lg:flex-none'"
        >
          <!-- WhatsApp Left Pane Header (#F0F2F5) -->
          <div class="flex h-[60px] shrink-0 items-center justify-between gap-2 bg-[#F0F2F5] px-4">
            <div class="flex min-w-0 items-center gap-3">
              @if (isRealWaConnected() && osnData.realWaState().selfAvatarUrl && !selfAvatarFailed()) {
                <img
                  [src]="osnData.realWaState().selfAvatarUrl"
                  alt="Foto Profil WhatsApp Anda"
                  referrerpolicy="no-referrer"
                  (error)="selfAvatarFailed.set(true)"
                  class="h-10 w-10 shrink-0 rounded-full bg-[#DFE5E7] object-cover"
                />
              } @else {
                <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-sm font-semibold text-white">
                  @if (isRealWaConnected() && osnData.realWaState().selfName; as sName) {
                    {{ getInitials(sName) }}
                  } @else {
                    <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">smart_toy</mat-icon>
                  }
                </div>
              }
              <div class="min-w-0">
                <h2 class="truncate text-sm font-semibold text-[#111B21]">
                  @if (isRealWaConnected()) {
                    {{ osnData.realWaState().selfName || osnData.botConfig().botName }}
                  } @else {
                    {{ osnData.botConfig().botName }}
                  }
                </h2>
                <p class="truncate text-[11px] text-[#667781]">
                  @if (isRealWaConnected()) {
                    @if (
                      osnData.realWaState().historySyncProgress !== null &&
                      (osnData.realWaState().historySyncProgress ?? 100) < 100
                    ) {
                      Sinkronisasi riwayat {{ osnData.realWaState().historySyncProgress }}% · {{ osnData.realWaState().chats.length }} chat
                    } @else {
                      {{ osnData.realWaState().selfPhone || osnData.botConfig().botPhoneNumber }} · {{ osnData.realWaState().chats.length }} chat
                    }
                  } @else {
                    {{ osnData.botConfig().autoReplyEnabled ? 'Auto-Reply Aktif' : 'Auto-Reply Jeda' }} · {{ osnData.botConfig().botPhoneNumber }}
                  }
                </p>
              </div>
            </div>

            <div class="flex items-center gap-1 shrink-0 text-[#54656F]">
              @if (isRealWaConnected()) {
                <button
                  type="button"
                  (click)="syncRealChatsNow()"
                  [disabled]="osnData.syncingChats()"
                  aria-label="Muat ulang daftar chat dan foto profil WhatsApp"
                  title="Sinkronkan Ulang Chat & Foto Profil WhatsApp"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[#E9EDEF] disabled:opacity-50"
                >
                  <mat-icon
                    class="!text-[20px] !w-[20px] !h-[20px]"
                    [class.animate-spin]="osnData.syncingChats()"
                  >
                    sync
                  </mat-icon>
                </button>
              }
              <button
                type="button"
                (click)="toggleAutoReply()"
                [attr.aria-label]="osnData.botConfig().autoReplyEnabled ? 'Jeda Auto-Reply Bot' : 'Aktifkan Auto-Reply Bot'"
                title="Aktif/Nonaktifkan Auto-Reply Bot"
                class="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[#E9EDEF]"
                [class]="osnData.botConfig().autoReplyEnabled ? 'text-[#008069]' : 'text-[#54656F]'"
              >
                <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">
                  {{ osnData.botConfig().autoReplyEnabled ? 'bolt' : 'pause_circle' }}
                </mat-icon>
              </button>
              @if (!isRealWaConnected()) {
                <button
                  type="button"
                  (click)="showBroadcastModal.set(true)"
                  aria-label="Broadcast WhatsApp"
                  title="Kirim Broadcast Pengingat WA"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[#E9EDEF]"
                >
                  <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">campaign</mat-icon>
                </button>
                <button
                  type="button"
                  (click)="showNewChatForm.set(!showNewChatForm())"
                  aria-label="Tambah chat peserta baru"
                  title="Tambah Chat Peserta Baru"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-[#E9EDEF]"
                >
                  <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">person_add</mat-icon>
                </button>
              }
              <button
                type="button"
                data-testid="unlink-wa-btn"
                (click)="requestUnlinkActiveSession()"
                aria-label="Putuskan tautan WhatsApp"
                title="Putuskan Tautan &amp; Scan Barcode Ulang"
                class="inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-rose-50 hover:text-rose-600"
              >
                <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">logout</mat-icon>
              </button>
            </div>
          </div>

          <!-- Multi-Akun WhatsApp Switcher Strip -->
          <div
            data-testid="console-multi-session-bar"
            class="shrink-0 border-b border-[#E9EDEF] bg-[#F8FAFC] px-3 py-2"
          >
            <div class="flex items-center gap-1.5">
              <div class="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                @for (acc of osnData.waSessionsSnapshot().sessions; track acc.id) {
                  <div
                    class="inline-flex shrink-0 items-center rounded-lg border text-[11px] transition-colors"
                    [class]="
                      acc.id === osnData.waSessionsSnapshot().activeSessionId
                        ? 'border-[#00A884] bg-[#E7FCE3] text-[#008069] font-semibold'
                        : 'border-[#D1D7DB] bg-white text-[#3B4A54]'
                    "
                  >
                    <button
                      type="button"
                      [attr.data-testid]="'session-pill-' + acc.id"
                      (click)="onSwitchSession(acc.id)"
                      [disabled]="osnData.waSessionSwitching()"
                      [title]="(acc.pairedPhone || acc.label) + ' (' + (acc.status === 'connected' ? 'Terhubung' : 'Menunggu QR') + ')'"
                      class="inline-flex items-center gap-1.5 px-2 py-1 whitespace-nowrap hover:opacity-90 disabled:opacity-60"
                    >
                      <span
                        class="h-2 w-2 shrink-0 rounded-full"
                        [class]="
                          acc.status === 'connected'
                            ? 'bg-[#25D366]'
                            : acc.status === 'error'
                              ? 'bg-rose-500'
                              : 'bg-amber-400'
                        "
                      ></span>
                      <span class="max-w-[96px] truncate">{{ acc.label }}</span>
                      @if (acc.unreadTotal > 0) {
                        <span class="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                          {{ acc.unreadTotal }}
                        </span>
                      }
                    </button>
                    @if (!acc.isDefault && acc.id === osnData.waSessionsSnapshot().activeSessionId) {
                      <button
                        type="button"
                        [attr.data-testid]="'remove-session-' + acc.id"
                        (click)="requestRemoveSession(acc.id, acc.label)"
                        [attr.aria-label]="'Hapus sesi ' + acc.label"
                        title="Hapus Sesi Akun Ini"
                        class="inline-flex h-6 w-6 items-center justify-center border-l border-[#00A884]/25 text-[#54656F] hover:text-rose-600"
                      >
                        <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">close</mat-icon>
                      </button>
                    }
                  </div>
                }
              </div>

              @if (osnData.activeWaSession(); as activeAcc) {
                <button
                  type="button"
                  data-testid="rename-active-session-btn"
                  (click)="startRenameSession(activeAcc.id, activeAcc.label)"
                  aria-label="Ubah nama akun WhatsApp aktif"
                  title="Ubah Nama Akun Aktif"
                  class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#D1D7DB] bg-white text-[#54656F] hover:bg-[#E9EDEF] hover:text-[#111B21]"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">edit</mat-icon>
                </button>
              }

              <button
                type="button"
                data-testid="add-wa-session-btn"
                (click)="toggleAddAccountForm()"
                [disabled]="osnData.waSessionSwitching() || osnData.waSessionsSnapshot().sessions.length >= maxWaSessions"
                aria-label="Tambah akun WhatsApp baru"
                title="Login Akun WhatsApp Baru"
                class="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#00A884] px-2 text-[11px] font-semibold text-white hover:bg-[#008069] disabled:opacity-50 whitespace-nowrap"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">person_add</mat-icon>
                <span>Akun</span>
              </button>

              <button
                type="button"
                data-testid="console-logout-all-wa-sessions-btn"
                (click)="requestLogoutAllSessions()"
                [disabled]="osnData.waSessionSwitching() || osnData.qrRefreshing()"
                aria-label="Logout dan hapus semua sesi WhatsApp"
                title="Logout & Hapus Semua Sesi WA"
                class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">delete_sweep</mat-icon>
              </button>
            </div>

            @if (showAddAccountForm()) {
              <form
                [formGroup]="addAccountForm"
                (ngSubmit)="onCreateNewAccount()"
                class="mt-2 flex items-center gap-1.5 border-t border-[#E9EDEF] pt-2"
              >
                <label for="console-new-acc-label" class="sr-only">Nama Akun Baru</label>
                <input
                  id="console-new-acc-label"
                  data-testid="new-wa-account-label-input"
                  type="text"
                  formControlName="label"
                  placeholder="Nama akun baru (mis. Admin OSN 2)"
                  class="h-7 min-w-0 flex-1 rounded-md border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="submit-new-wa-account-btn"
                  [disabled]="osnData.waSessionSwitching() || addAccountForm.invalid"
                  class="inline-flex h-7 items-center gap-1 rounded-md bg-[#008069] px-2.5 text-[11px] font-semibold text-white hover:bg-[#006D59] disabled:opacity-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">qr_code_2</mat-icon>
                  <span>Tambah</span>
                </button>
                <button
                  type="button"
                  (click)="showAddAccountForm.set(false)"
                  aria-label="Batal tambah akun"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D1D7DB] bg-white text-[#54656F] hover:bg-[#F0F2F5]"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">close</mat-icon>
                </button>
              </form>
            }

            @if (renameSessionTarget(); as rTarget) {
              <form
                [formGroup]="renameSessionForm"
                (ngSubmit)="onSaveSessionRename()"
                class="mt-2 flex items-center gap-1.5 border-t border-[#E9EDEF] pt-2"
              >
                <label for="console-rename-acc" class="sr-only">Ubah Nama Akun {{ rTarget.label }}</label>
                <input
                  id="console-rename-acc"
                  data-testid="rename-wa-account-input"
                  type="text"
                  formControlName="label"
                  placeholder="Nama baru akun WhatsApp"
                  class="h-7 min-w-0 flex-1 rounded-md border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="save-rename-wa-account-btn"
                  [disabled]="renameSessionForm.invalid"
                  class="inline-flex h-7 items-center gap-1 rounded-md bg-[#008069] px-2.5 text-[11px] font-semibold text-white hover:bg-[#006D59] disabled:opacity-50 whitespace-nowrap"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">check</mat-icon>
                  <span>Simpan</span>
                </button>
                <button
                  type="button"
                  (click)="renameSessionTarget.set(null)"
                  aria-label="Batal ubah nama akun"
                  class="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D1D7DB] bg-white text-[#54656F] hover:bg-[#F0F2F5]"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">close</mat-icon>
                </button>
              </form>
            }
          </div>

          <!-- Sub-Navigation Tabs: Chat / Status / Saluran -->
          <div
            class="grid shrink-0 grid-cols-3 border-b border-[#E9EDEF] bg-white"
            role="tablist"
            aria-label="Tampilan WhatsApp"
          >
            <button
              type="button"
              role="tab"
              data-testid="wa-subtab-chats"
              [attr.aria-selected]="sidebarView() === 'chats'"
              (click)="switchSidebarView('chats')"
              class="flex h-10 items-center justify-center gap-1.5 border-b-2 text-xs font-semibold transition-colors"
              [class]="
                sidebarView() === 'chats'
                  ? 'border-[#00A884] text-[#008069]'
                  : 'border-transparent text-[#54656F] hover:text-[#111B21]'
              "
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chat</mat-icon>
              <span>Chat</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="wa-subtab-status"
              [attr.aria-selected]="sidebarView() === 'status'"
              (click)="switchSidebarView('status')"
              class="flex h-10 items-center justify-center gap-1.5 border-b-2 text-xs font-semibold transition-colors"
              [class]="
                sidebarView() === 'status'
                  ? 'border-[#00A884] text-[#008069]'
                  : 'border-transparent text-[#54656F] hover:text-[#111B21]'
              "
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">donut_large</mat-icon>
              <span>Status ({{ osnData.realWaState().statuses.length }})</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="wa-subtab-channels"
              [attr.aria-selected]="sidebarView() === 'channels'"
              (click)="switchSidebarView('channels')"
              class="flex h-10 items-center justify-center gap-1.5 border-b-2 text-xs font-semibold transition-colors"
              [class]="
                sidebarView() === 'channels'
                  ? 'border-[#00A884] text-[#008069]'
                  : 'border-transparent text-[#54656F] hover:text-[#111B21]'
              "
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">campaign</mat-icon>
              <span>Saluran ({{ osnData.realWaState().channels.length }})</span>
            </button>
          </div>

          <!-- Optional Add Participant Chat Form (Simulation Mode) -->
          @if (showNewChatForm() && !isRealWaConnected() && sidebarView() === 'chats') {
            <form
              [formGroup]="newChatForm"
              (ngSubmit)="onCreateNewChat()"
              class="shrink-0 space-y-2 border-b border-[#E9EDEF] bg-[#F0F2F5]/70 p-3"
            >
              <p class="text-xs font-semibold text-[#111B21]">Mulai Chat Peserta OSN Baru</p>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label for="new-wa-name" class="sr-only">Nama Peserta</label>
                  <input
                    id="new-wa-name"
                    type="text"
                    formControlName="participantName"
                    placeholder="Nama Peserta"
                    class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="new-wa-phone" class="sr-only">Nomor WhatsApp</label>
                  <input
                    id="new-wa-phone"
                    type="text"
                    formControlName="phoneNumber"
                    placeholder="+62812-xxxx"
                    class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 font-mono text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                  />
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label for="new-wa-school" class="sr-only">Asal Sekolah</label>
                  <input
                    id="new-wa-school"
                    type="text"
                    formControlName="school"
                    placeholder="Sekolah"
                    class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <div>
                  <label for="new-wa-bidang" class="sr-only">Bidang OSN</label>
                  <select
                    id="new-wa-bidang"
                    formControlName="bidang"
                    class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                  >
                    @for (b of bidangList; track b) {
                      <option [value]="b">{{ b }}</option>
                    }
                  </select>
                </div>
              </div>
              <div class="flex justify-end gap-2">
                <button
                  type="button"
                  (click)="showNewChatForm.set(false)"
                  class="rounded-md px-2.5 py-1 text-xs text-[#54656F] hover:bg-white"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  [disabled]="sending() || newChatForm.invalid"
                  class="inline-flex items-center gap-1 rounded-md bg-[#00A884] px-3 py-1 text-xs font-semibold text-white hover:bg-[#008069] disabled:opacity-50"
                >
                  <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">chat</mat-icon>
                  <span>Mulai Chat</span>
                </button>
              </div>
            </form>
          }

          <!-- Search & Filter Bar -->
          <div class="shrink-0 space-y-2 border-b border-[#E9EDEF] bg-white px-3 py-2">
            <label for="wa-chat-search" class="sr-only">Cari percakapan WhatsApp</label>
            <div class="relative">
              <mat-icon class="pointer-events-none absolute left-3 top-2 !text-[17px] !w-[17px] !h-[17px] text-[#54656F]">
                search
              </mat-icon>
              <input
                id="wa-chat-search"
                type="search"
                [value]="chatSearch()"
                (input)="chatSearch.set($any($event.target).value)"
                [placeholder]="
                  sidebarView() === 'status'
                    ? 'Cari pembaruan status...'
                    : sidebarView() === 'channels'
                      ? 'Cari saluran WhatsApp...'
                      : 'Cari atau mulai chat'
                "
                class="h-9 w-full rounded-lg bg-[#F0F2F5] pl-10 pr-3 text-xs text-[#111B21] placeholder:text-[#667781] focus:bg-white focus:ring-1 focus:ring-[#00A884] focus:outline-none"
              />
            </div>

            @if (sidebarView() === 'chats') {
              <div class="flex flex-wrap items-center justify-between gap-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="filter-all-btn"
                    (click)="chatFilter.set('all')"
                    class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                    [class]="chatFilter() === 'all' ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'"
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    data-testid="filter-participant-btn"
                    (click)="chatFilter.set('participant')"
                    class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                    [class]="chatFilter() === 'participant' ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'"
                  >
                    {{ isRealWaConnected() ? 'Pribadi' : 'Peserta' }}
                  </button>
                  <button
                    type="button"
                    data-testid="filter-group-btn"
                    (click)="chatFilter.set('group')"
                    class="rounded-full px-3 py-1 text-xs font-medium transition-colors"
                    [class]="chatFilter() === 'group' ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'"
                  >
                    Grup
                  </button>
                  <button
                    type="button"
                    data-testid="filter-yellow-btn"
                    (click)="chatFilter.set('yellow')"
                    title="Chat bertanda Kuning: CS AI belum memahami maksud pesan / perlu dicek admin"
                    class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                    [class]="
                      chatFilter() === 'yellow'
                        ? 'bg-amber-400 text-amber-950 font-semibold'
                        : yellowFlagCount() > 0
                          ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                          : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'
                    "
                  >
                    <span class="h-2 w-2 rounded-full bg-amber-500"></span>
                    <span>Kuning ({{ yellowFlagCount() }})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="filter-red-btn"
                    (click)="chatFilter.set('red')"
                    title="Chat bertanda Merah: terindikasi komplain, marah, sebal, atau frustasi"
                    class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                    [class]="
                      chatFilter() === 'red'
                        ? 'bg-rose-600 text-white font-semibold'
                        : redFlagCount() > 0
                          ? 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                          : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'
                    "
                  >
                    <span class="h-2 w-2 rounded-full bg-rose-500"></span>
                    <span>Merah ({{ redFlagCount() }})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="filter-archived-btn"
                    (click)="chatFilter.set('archived')"
                    class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors"
                    [class]="chatFilter() === 'archived' ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-[#F0F2F5] text-[#54656F] hover:bg-[#E9EDEF]'"
                  >
                    <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">inventory_2</mat-icon>
                    <span>Diarsipkan ({{ archivedCount() }})</span>
                  </button>
                </div>
                @if (pinnedChatsCount() > 0) {
                  <span
                    class="font-mono text-[11px] font-semibold text-[#008069] tabular-nums"
                    title="Maksimal 5 chat disematkan"
                  >
                    Disematkan {{ pinnedChatsCount() }}/{{ maxPinnedChats }}
                  </span>
                }
              </div>

              <div class="flex items-center gap-1.5">
                <label for="wa-label-filter" class="sr-only">Filter Label OSN</label>
                <select
                  id="wa-label-filter"
                  data-testid="filter-label-select"
                  [value]="labelFilter()"
                  (change)="labelFilter.set($any($event.target).value)"
                  class="h-8 w-full rounded-lg border border-[#E9EDEF] bg-[#F8FAFC] px-2.5 text-xs text-[#3B4A54] focus:border-[#00A884] focus:bg-white focus:outline-none"
                >
                  <option value="">Semua Label CBT OSN ({{ osnData.labelsSnapshot().definitions.length }})</option>
                  @for (def of osnData.labelsSnapshot().definitions; track def.name) {
                    <option [value]="def.name">{{ def.name }}</option>
                  }
                </select>
                @if (labelFilter()) {
                  <button
                    type="button"
                    (click)="labelFilter.set('')"
                    title="Reset filter label"
                    aria-label="Reset filter label"
                    class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E9EDEF] bg-white text-[#54656F] hover:bg-[#F0F2F5]"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">close</mat-icon>
                  </button>
                }
              </div>

              @if (isRealWaConnected() && unansweredPrivateCount() > 0) {
                <button
                  type="button"
                  data-testid="reply-unanswered-btn"
                  (click)="onReplyUnansweredChats()"
                  [disabled]="osnData.unansweredSweepBusy()"
                  aria-label="Balas pesan chat yang belum terbalas secara otomatis"
                  class="flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-[#00A884]/35 bg-[#E7FCE3] px-2.5 text-xs font-semibold text-[#008069] transition-colors hover:bg-[#D5F8CE] disabled:opacity-60"
                >
                  <span class="inline-flex min-w-0 items-center gap-1.5 truncate">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px] shrink-0">mark_chat_unread</mat-icon>
                    <span class="truncate">
                      {{
                        osnData.unansweredSweepBusy()
                          ? 'Memproses balasan tertunda...'
                          : 'Balas Belum Terbalas (' + unansweredPrivateCount() + ')'
                      }}
                    </span>
                  </span>
                  <span class="shrink-0 rounded bg-[#008069] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    Auto CS
                  </span>
                </button>
              }
            }
          </div>

          <!-- Left Sidebar List Area: Chats / Status / Saluran -->
          <div
            class="min-h-0 flex-1 divide-y divide-[#F0F2F5] overflow-y-auto"
            data-testid="wa-conversation-list"
          >
            @if (sidebarView() === 'chats') {
              @if (isRealWaConnected()) {
                <!-- REAL WHATSAPP SYNCED CHATS + PROFILE PICTURES -->
                @for (chat of filteredRealChats(); track chat.jid) {
                  <div
                    class="group flex w-full items-center gap-1.5 px-2.5 py-2 transition-colors"
                    [attr.data-flag]="chat.attentionFlag?.color || 'none'"
                    [class]="getChatRowClass(osnData.selectedWaJid() === chat.jid, chat.attentionFlag?.color)"
                  >
                    <button
                      type="button"
                      (click)="selectRealChat(chat.jid)"
                      class="flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
                    >
                      @if (hasValidAvatar(chat.jid, chat.profilePicUrl)) {
                        <img
                          [src]="chat.profilePicUrl"
                          [alt]="chat.name"
                          referrerpolicy="no-referrer"
                          (error)="markAvatarFailed(chat.jid)"
                          class="h-12 w-12 shrink-0 rounded-full bg-[#DFE5E7] object-cover"
                        />
                      } @else {
                        <div
                          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                          [class]="chat.isGroup ? 'bg-[#008069] text-white' : 'bg-[#DFE5E7] text-[#3B4A54]'"
                        >
                          @if (chat.isGroup) {
                            <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">groups</mat-icon>
                          } @else {
                            {{ getInitials(chat.name) }}
                          }
                        </div>
                      }

                      <div class="min-w-0 flex-1">
                        <div class="flex items-center justify-between gap-2">
                          <span class="flex min-w-0 items-center gap-1 truncate text-[15px] font-medium text-[#111B21]">
                            @if (chat.isPinned) {
                              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] shrink-0 text-[#008069]">
                                push_pin
                              </mat-icon>
                            }
                            <span class="truncate">{{ chat.name }}</span>
                          </span>
                          @if (chat.lastTimestamp > 0) {
                            <span
                              class="font-mono text-[11px] tabular-nums shrink-0"
                              [class]="chat.unreadCount > 0 ? 'font-semibold text-[#00A884]' : 'text-[#667781]'"
                            >
                              {{ chat.lastTimestamp | date: 'dd/MM HH:mm' }}
                            </span>
                          }
                        </div>
                        <div class="mt-0.5 flex items-center justify-between gap-2">
                          <p class="flex min-w-0 items-center gap-1 truncate text-[13px] text-[#667781]">
                            @if (chat.lastSender === 'bot') {
                              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] shrink-0 text-[#53BDEB]">
                                done_all
                              </mat-icon>
                            }
                            <span class="truncate">{{ chat.lastMessage }}</span>
                          </p>
                          @if (chat.unreadCount > 0) {
                            <span class="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#25D366] px-1.5 font-mono text-[11px] font-bold text-white tabular-nums">
                              {{ chat.unreadCount }}
                            </span>
                          }
                        </div>
                        @if ((chat.labels?.length ?? 0) > 0 || (chat.attentionFlag && chat.attentionFlag.color !== 'none')) {
                          <div class="mt-1 flex flex-wrap items-center gap-1">
                            @if (chat.attentionFlag?.color === 'red') {
                              <span
                                class="inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                [title]="chat.attentionFlag?.reason || 'Indikasi komplain / marah'"
                              >
                                <mat-icon class="!text-[11px] !w-[11px] !h-[11px]">report</mat-icon>
                                <span>Merah · Komplain</span>
                              </span>
                            } @else if (chat.attentionFlag?.color === 'yellow') {
                              <span
                                class="inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950"
                                [title]="chat.attentionFlag?.reason || 'CS AI belum yakin'"
                              >
                                <mat-icon class="!text-[11px] !w-[11px] !h-[11px]">help_outline</mat-icon>
                                <span>Kuning · Perlu Cek</span>
                              </span>
                            }
                            @for (lbl of (chat.labels ?? []).slice(0, 2); track lbl) {
                              <span
                                class="inline-flex max-w-[140px] items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-medium bg-[#F0F2F5] text-[#3B4A54]"
                                [title]="lbl"
                              >
                                <span
                                  class="h-1.5 w-1.5 shrink-0 rounded-full"
                                  [style.background-color]="getLabelColor(lbl)"
                                ></span>
                                <span class="truncate">{{ lbl }}</span>
                              </span>
                            }
                            @if ((chat.labels?.length ?? 0) > 2) {
                              <span class="text-[10px] font-mono font-semibold text-[#667781]">
                                +{{ (chat.labels?.length ?? 0) - 2 }}
                              </span>
                            }
                          </div>
                        }
                      </div>
                    </button>

                    <!-- Row Quick Actions: Pin (max 5), Archive, Delete -->
                    <div class="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        (click)="onTogglePinChat(chat.jid, !chat.isPinned, true)"
                        [attr.aria-label]="chat.isPinned ? 'Lepas sematan chat ' + chat.name : 'Sematkan chat ' + chat.name"
                        [title]="chat.isPinned ? 'Lepas Sematan Chat' : 'Sematkan Chat (Maks 5)'"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors"
                        [class]="chat.isPinned ? 'bg-[#E7FCE3] text-[#008069]' : 'text-[#667781] hover:bg-[#E9EDEF] hover:text-[#111B21]'"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">push_pin</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="onToggleArchiveChat(chat.jid, !chat.isArchived, true)"
                        [attr.aria-label]="chat.isArchived ? 'Keluarkan dari arsip ' + chat.name : 'Arsipkan chat ' + chat.name"
                        [title]="chat.isArchived ? 'Keluarkan dari Arsip' : 'Arsipkan Pesan'"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors"
                        [class]="chat.isArchived ? 'bg-[#E7FCE3] text-[#008069]' : 'text-[#667781] hover:bg-[#E9EDEF] hover:text-[#111B21]'"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">
                          {{ chat.isArchived ? 'unarchive' : 'archive' }}
                        </mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="requestDeleteChat(chat.jid, chat.name, true)"
                        [attr.aria-label]="'Hapus chat ' + chat.name"
                        title="Hapus Chat"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#667781] transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>
                } @empty {
                  <div class="px-4 py-10 text-center text-xs text-[#667781]">
                    @if (chatFilter() === 'archived') {
                      <p>Belum ada chat yang diarsipkan.</p>
                    } @else {
                      <p>Menunggu sinkronisasi daftar chat WhatsApp...</p>
                      <button
                        type="button"
                        (click)="syncRealChatsNow()"
                        class="mt-3 inline-flex items-center gap-1 rounded-lg bg-[#00A884] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#008069]"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">refresh</mat-icon>
                        <span>Muat Daftar Chat</span>
                      </button>
                    }
                  </div>
                }
              } @else {
                <!-- OSN BOT SIMULATION CHATS -->
                @for (conv of filteredConversations(); track conv.phoneNumber) {
                  <div
                    class="group flex w-full items-center gap-1.5 px-2.5 py-2 transition-colors"
                    [attr.data-flag]="conv.attentionFlag?.color || 'none'"
                    [class]="getChatRowClass(osnData.selectedPhone() === conv.phoneNumber, conv.attentionFlag?.color)"
                  >
                    <button
                      type="button"
                      (click)="selectConversation(conv.phoneNumber, conv.bidang)"
                      class="flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
                    >
                      <div
                        class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                        [class]="
                          conv.isGroup
                            ? 'bg-[#008069] text-white'
                            : 'bg-[#DFE5E7] text-[#3B4A54]'
                        "
                      >
                        @if (conv.isGroup) {
                          <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">groups</mat-icon>
                        } @else {
                          {{ getInitials(conv.participantName) }}
                        }
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center justify-between gap-2">
                          <span class="flex min-w-0 items-center gap-1 truncate text-[15px] font-medium text-[#111B21]">
                            @if (conv.isPinned) {
                              <mat-icon class="!text-[14px] !w-[14px] !h-[14px] shrink-0 text-[#008069]">
                                push_pin
                              </mat-icon>
                            }
                            <span class="truncate">{{ conv.participantName }}</span>
                          </span>
                          <span class="font-mono text-[11px] text-[#667781] tabular-nums shrink-0">
                            {{ conv.lastTimestamp | date: 'HH:mm' }}
                          </span>
                        </div>
                        <div class="mt-0.5 flex items-center justify-between gap-2">
                          <p class="flex min-w-0 items-center gap-1 truncate text-[13px] text-[#667781]">
                            @if (conv.lastSender === 'bot') {
                              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] shrink-0 text-[#53BDEB]">
                                done_all
                              </mat-icon>
                            }
                            <span class="truncate">{{ conv.lastMessage }}</span>
                          </p>
                          @if (conv.dailyPoints > 0) {
                            <span class="shrink-0 font-mono text-[11px] font-semibold text-[#008069] tabular-nums">
                              {{ conv.dailyPoints }} pts
                            </span>
                          }
                        </div>
                        @if ((conv.labels?.length ?? 0) > 0 || (conv.attentionFlag && conv.attentionFlag.color !== 'none')) {
                          <div class="mt-1 flex flex-wrap items-center gap-1">
                            @if (conv.attentionFlag?.color === 'red') {
                              <span
                                class="inline-flex items-center gap-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                                [title]="conv.attentionFlag?.reason || 'Indikasi komplain / marah'"
                              >
                                <mat-icon class="!text-[11px] !w-[11px] !h-[11px]">report</mat-icon>
                                <span>Merah · Komplain</span>
                              </span>
                            } @else if (conv.attentionFlag?.color === 'yellow') {
                              <span
                                class="inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950"
                                [title]="conv.attentionFlag?.reason || 'CS AI belum yakin'"
                              >
                                <mat-icon class="!text-[11px] !w-[11px] !h-[11px]">help_outline</mat-icon>
                                <span>Kuning · Perlu Cek</span>
                              </span>
                            }
                            @for (lbl of (conv.labels ?? []).slice(0, 2); track lbl) {
                              <span
                                class="inline-flex max-w-[140px] items-center gap-1 truncate rounded px-1.5 py-0.5 text-[10px] font-medium bg-[#F0F2F5] text-[#3B4A54]"
                                [title]="lbl"
                              >
                                <span
                                  class="h-1.5 w-1.5 shrink-0 rounded-full"
                                  [style.background-color]="getLabelColor(lbl)"
                                ></span>
                                <span class="truncate">{{ lbl }}</span>
                              </span>
                            }
                            @if ((conv.labels?.length ?? 0) > 2) {
                              <span class="text-[10px] font-mono font-semibold text-[#667781]">
                                +{{ (conv.labels?.length ?? 0) - 2 }}
                              </span>
                            }
                          </div>
                        }
                      </div>
                    </button>

                    <!-- Row Quick Actions: Pin (max 5), Archive, Delete -->
                    <div class="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        (click)="onTogglePinChat(conv.phoneNumber, !conv.isPinned, false)"
                        [attr.aria-label]="conv.isPinned ? 'Lepas sematan chat ' + conv.participantName : 'Sematkan chat ' + conv.participantName"
                        [title]="conv.isPinned ? 'Lepas Sematan Chat' : 'Sematkan Chat (Maks 5)'"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors"
                        [class]="conv.isPinned ? 'bg-[#E7FCE3] text-[#008069]' : 'text-[#667781] hover:bg-[#E9EDEF] hover:text-[#111B21]'"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">push_pin</mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="onToggleArchiveChat(conv.phoneNumber, !conv.isArchived, false)"
                        [attr.aria-label]="conv.isArchived ? 'Keluarkan dari arsip ' + conv.participantName : 'Arsipkan chat ' + conv.participantName"
                        [title]="conv.isArchived ? 'Keluarkan dari Arsip' : 'Arsipkan Pesan'"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors"
                        [class]="conv.isArchived ? 'bg-[#E7FCE3] text-[#008069]' : 'text-[#667781] hover:bg-[#E9EDEF] hover:text-[#111B21]'"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">
                          {{ conv.isArchived ? 'unarchive' : 'archive' }}
                        </mat-icon>
                      </button>
                      <button
                        type="button"
                        (click)="requestDeleteChat(conv.phoneNumber, conv.participantName, false)"
                        [attr.aria-label]="'Hapus chat ' + conv.participantName"
                        title="Hapus Chat"
                        class="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#667781] transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete_outline</mat-icon>
                      </button>
                    </div>
                  </div>
                } @empty {
                  <p class="px-4 py-10 text-center text-xs text-[#667781]">
                    {{
                      chatFilter() === 'archived'
                        ? 'Belum ada percakapan yang diarsipkan.'
                        : 'Belum ada percakapan yang cocok.'
                    }}
                  </p>
                }
              }
            } @else if (sidebarView() === 'status') {
              <!-- WHATSAPP STATUS UPDATES LIST + COMPOSER -->
              <div class="bg-[#F8FAFC] p-3">
                <div class="flex items-center justify-between gap-2">
                  <div>
                    <p class="text-xs font-semibold text-[#111B21]">Status Saya</p>
                    <p class="text-[11px] text-[#667781]">
                      Terbitkan teks atau foto/video ke Status WhatsApp
                    </p>
                  </div>
                  @if (isRealWaConnected()) {
                    <button
                      type="button"
                      data-testid="toggle-status-composer-btn"
                      (click)="showStatusComposer.set(!showStatusComposer())"
                      class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#00A884] px-3 text-xs font-semibold text-white hover:bg-[#008069] whitespace-nowrap shrink-0"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">add_circle</mat-icon>
                      <span>{{ showStatusComposer() ? 'Tutup' : 'Buat Status' }}</span>
                    </button>
                  }
                </div>

                @if (showStatusComposer() && isRealWaConnected()) {
                  <form [formGroup]="statusForm" (ngSubmit)="onPostStatus()" class="mt-3 space-y-2.5 border-t border-[#E9EDEF] pt-3">
                    <textarea
                      rows="2"
                      formControlName="text"
                      placeholder="Tulis update Status WhatsApp atau caption..."
                      class="w-full rounded-lg border border-[#D1D7DB] bg-white p-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                    ></textarea>

                    @if (pendingStatusMedia(); as sm) {
                      <div class="flex items-center justify-between rounded-lg border border-[#D1D7DB] bg-white px-2.5 py-1.5 text-xs">
                        <span class="truncate text-[#111B21]">{{ sm.fileName }}</span>
                        <button
                          type="button"
                          (click)="pendingStatusMedia.set(null)"
                          class="text-rose-600 hover:underline shrink-0"
                        >
                          Hapus
                        </button>
                      </div>
                    }

                    <div class="flex items-center justify-between gap-2">
                      <input
                        #statusMediaInput
                        type="file"
                        accept="image/*,video/*"
                        class="hidden"
                        (change)="onStatusMediaSelected($event)"
                      />
                      <button
                        type="button"
                        (click)="statusMediaInput.click()"
                        class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#3B4A54] hover:bg-[#F0F2F5]"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">image</mat-icon>
                        <span>Foto / Video</span>
                      </button>

                      <button
                        type="submit"
                        [disabled]="statusPosting() || (!pendingStatusMedia() && !statusForm.controls.text.value.trim())"
                        class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#008069] px-3 text-xs font-semibold text-white hover:bg-[#006D59] disabled:opacity-50"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">send</mat-icon>
                        <span>{{ statusPosting() ? 'Menerbitkan...' : 'Terbitkan' }}</span>
                      </button>
                    </div>
                  </form>
                }
              </div>

              @for (st of filteredStatuses(); track st.id) {
                <button
                  type="button"
                  (click)="selectStatus(st.id)"
                  class="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors"
                  [class]="selectedStatusId() === st.id ? 'bg-[#F0F2F5]' : 'bg-white hover:bg-[#F5F6F6]'"
                >
                  @if (hasValidAvatar(st.authorJid, st.authorAvatarUrl)) {
                    <img
                      [src]="st.authorAvatarUrl"
                      [alt]="st.authorName"
                      referrerpolicy="no-referrer"
                      (error)="markAvatarFailed(st.authorJid)"
                      class="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-[#00A884] ring-offset-2"
                    />
                  } @else {
                    <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E7FCE3] text-xs font-bold text-[#008069] ring-2 ring-[#00A884] ring-offset-2">
                      {{ getInitials(st.authorName) }}
                    </div>
                  }
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="truncate text-[14px] font-semibold text-[#111B21]">
                        {{ st.fromMe ? 'Status Saya' : st.authorName }}
                      </span>
                      <span class="font-mono text-[11px] text-[#667781] tabular-nums shrink-0">
                        {{ st.timestamp | date: 'dd/MM HH:mm' }}
                      </span>
                    </div>
                    <p class="mt-0.5 truncate text-xs text-[#667781]">
                      {{ st.caption || st.text || '[Pembaruan Status]' }}
                    </p>
                  </div>
                </button>
              } @empty {
                <div class="px-4 py-10 text-center text-xs text-[#667781]">
                  <mat-icon class="!text-[32px] !w-[32px] !h-[32px] text-[#8696A0]">donut_large</mat-icon>
                  <p class="mt-2 font-medium text-[#3B4A54]">Belum ada pembaruan Status</p>
                  <p class="mt-1">
                    Status kontak WhatsApp yang masuk atau Status yang Anda terbitkan akan langsung tampil di sini.
                  </p>
                </div>
              }
            } @else {
              <!-- WHATSAPP CHANNELS (SALURAN / @newsletter) -->
              @if (isRealWaConnected()) {
                <div class="space-y-2 bg-[#F8FAFC] p-3">
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="open-join-channel-btn"
                      (click)="showChannelModal.set(showChannelModal() === 'join' ? null : 'join')"
                      class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-semibold text-[#111B21] hover:bg-[#F0F2F5]"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">link</mat-icon>
                      <span>Ikuti Link</span>
                    </button>
                    <button
                      type="button"
                      data-testid="open-create-channel-btn"
                      (click)="showChannelModal.set(showChannelModal() === 'create' ? null : 'create')"
                      class="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#00A884] px-2.5 text-xs font-semibold text-white hover:bg-[#008069]"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">add</mat-icon>
                      <span>Buat Saluran</span>
                    </button>
                  </div>

                  @if (showChannelModal() === 'join') {
                    <form [formGroup]="joinChannelForm" (ngSubmit)="onJoinChannel()" class="space-y-2 border-t border-[#E9EDEF] pt-2.5">
                      <input
                        type="text"
                        formControlName="invite"
                        placeholder="Link https://whatsapp.com/channel/... atau kode undangan"
                        class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                      />
                      <button
                        type="submit"
                        [disabled]="channelBusy() || joinChannelForm.invalid"
                        class="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#008069] text-xs font-semibold text-white hover:bg-[#006D59] disabled:opacity-50"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">check</mat-icon>
                        <span>{{ channelBusy() ? 'Memproses...' : 'Ikuti Saluran' }}</span>
                      </button>
                    </form>
                  } @else if (showChannelModal() === 'create') {
                    <form [formGroup]="createChannelForm" (ngSubmit)="onCreateChannel()" class="space-y-2 border-t border-[#E9EDEF] pt-2.5">
                      <input
                        type="text"
                        formControlName="name"
                        placeholder="Nama Saluran (contoh: Info Resmi OSN Nusantara)"
                        class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                      />
                      <input
                        type="text"
                        formControlName="description"
                        placeholder="Deskripsi singkat saluran (opsional)"
                        class="h-8 w-full rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#00A884] focus:outline-none"
                      />
                      <button
                        type="submit"
                        [disabled]="channelBusy() || createChannelForm.invalid"
                        class="inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-[#008069] text-xs font-semibold text-white hover:bg-[#006D59] disabled:opacity-50"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">campaign</mat-icon>
                        <span>{{ channelBusy() ? 'Membuat...' : 'Buat Saluran Baru' }}</span>
                      </button>
                    </form>
                  }
                </div>
              }

              @for (ch of filteredChannels(); track ch.jid) {
                <button
                  type="button"
                  (click)="selectChannel(ch.jid)"
                  class="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors"
                  [class]="selectedChannelJid() === ch.jid ? 'bg-[#F0F2F5]' : 'bg-white hover:bg-[#F5F6F6]'"
                >
                  <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white">
                    <mat-icon class="!text-[22px] !w-[22px] !h-[22px]">campaign</mat-icon>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="flex min-w-0 items-center gap-1 truncate text-[14px] font-semibold text-[#111B21]">
                        <span class="truncate">{{ ch.name }}</span>
                        @if (ch.verified) {
                          <mat-icon class="!text-[14px] !w-[14px] !h-[14px] shrink-0 text-[#00A884]">verified</mat-icon>
                        }
                      </span>
                      @if (ch.lastTimestamp > 0) {
                        <span class="font-mono text-[11px] text-[#667781] tabular-nums shrink-0">
                          {{ ch.lastTimestamp | date: 'dd/MM HH:mm' }}
                        </span>
                      }
                    </div>
                    <p class="mt-0.5 truncate text-xs text-[#667781]">
                      {{ ch.subscribersCount }} pengikut · {{ ch.posts.at(-1)?.text || ch.description || 'Saluran WhatsApp' }}
                    </p>
                  </div>
                </button>
              } @empty {
                <div class="px-4 py-10 text-center text-xs text-[#667781]">
                  <mat-icon class="!text-[32px] !w-[32px] !h-[32px] text-[#8696A0]">campaign</mat-icon>
                  <p class="mt-2 font-medium text-[#3B4A54]">Belum ada Saluran (Channel)</p>
                  <p class="mt-1">
                    Ikuti Saluran WhatsApp lewat link atau buat Saluran OSN baru untuk menyiarkan pengumuman resmi.
                  </p>
                </div>
              }
            }
          </div>
        </aside>

        <!-- Right Pane: Active WhatsApp Chat / Status Viewer / Channel Feed / Empty State -->
        <div
          class="min-h-0 min-w-0 flex-1 flex-col bg-[#EFEAE2]"
          [class]="mobileShowChat() && hasRightPaneContent() ? 'flex' : 'hidden lg:flex'"
        >
          @if (sidebarView() === 'status') {
            @if (activeStatus(); as st) {
              <!-- Status Viewer Header -->
              <div class="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#D1D7DB] bg-[#F0F2F5] px-4">
                <div class="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    aria-label="Kembali ke daftar status"
                    (click)="closeStatusOrChannel()"
                    class="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#54656F] hover:bg-[#E9EDEF] lg:hidden shrink-0"
                  >
                    <mat-icon>arrow_back</mat-icon>
                  </button>
                  <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-xs font-bold text-white">
                    {{ getInitials(st.authorName) }}
                  </div>
                  <div class="min-w-0">
                    <h3 class="truncate text-[15px] font-semibold text-[#111B21]">
                      {{ st.fromMe ? 'Status Saya' : st.authorName }}
                    </h3>
                    <p class="font-mono text-xs text-[#667781] tabular-nums">
                      {{ st.timestamp | date: 'dd MMM yyyy HH:mm' }}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  (click)="closeStatusOrChannel()"
                  title="Tutup Status (Esc)"
                  class="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#54656F] hover:bg-[#E9EDEF]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
                  <span class="hidden sm:inline">Esc</span>
                </button>
              </div>

              <!-- Status Viewer Stage -->
              <div class="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[#0B141A] p-6 text-white">
                @if (st.mediaType === 'image' && (st.mediaUrl || st.thumbnailDataUrl)) {
                  <img
                    [src]="st.mediaUrl || st.thumbnailDataUrl || ''"
                    [alt]="st.caption || st.authorName"
                    referrerpolicy="no-referrer"
                    class="max-h-[65vh] max-w-full rounded-xl object-contain shadow-lg"
                  />
                } @else if (st.mediaType === 'video' && st.mediaUrl) {
                  <video
                    controls
                    autoplay
                    playsinline
                    [src]="st.mediaUrl"
                    class="max-h-[65vh] max-w-full rounded-xl"
                  ></video>
                } @else {
                  <div class="max-w-lg rounded-2xl bg-[#008069] px-8 py-12 text-center shadow-lg">
                    <p class="whitespace-pre-line text-lg font-medium leading-relaxed text-white">
                      {{ st.caption || st.text }}
                    </p>
                  </div>
                }

                @if ((st.mediaType === 'image' || st.mediaType === 'video') && (st.caption || st.text)) {
                  <p class="mt-4 max-w-xl text-center text-sm text-white/90">
                    {{ st.caption || st.text }}
                  </p>
                }
              </div>
            } @else {
              <div class="flex flex-1 flex-col items-center justify-center border-b-[6px] border-b-[#00A884] bg-[#F0F2F5] px-6 text-center">
                <div class="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#00A884] shadow-xs">
                  <mat-icon class="!text-[40px] !w-[40px] !h-[40px]">donut_large</mat-icon>
                </div>
                <h3 class="mt-6 font-display text-2xl font-light text-[#41525D]">
                  Pembaruan Status WhatsApp
                </h3>
                <p class="mt-2.5 max-w-md text-sm leading-relaxed text-[#667781]">
                  Pilih Status kontak di sebelah kiri untuk melihatnya, atau klik "Buat Status" untuk menerbitkan info pendaftaran OSN ke Status WhatsApp Anda.
                </p>
              </div>
            }
          } @else if (sidebarView() === 'channels') {
            @if (activeChannel(); as ch) {
              <!-- Channel Feed Header -->
              <div class="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#D1D7DB] bg-[#F0F2F5] px-4">
                <div class="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    aria-label="Kembali ke daftar saluran"
                    (click)="closeStatusOrChannel()"
                    class="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#54656F] hover:bg-[#E9EDEF] lg:hidden shrink-0"
                  >
                    <mat-icon>arrow_back</mat-icon>
                  </button>
                  <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white">
                    <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">campaign</mat-icon>
                  </div>
                  <div class="min-w-0">
                    <h3 class="flex items-center gap-1 truncate text-[15px] font-semibold text-[#111B21]">
                      <span class="truncate">{{ ch.name }}</span>
                      @if (ch.verified) {
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-[#00A884]">verified</mat-icon>
                      }
                    </h3>
                    <p class="truncate font-mono text-xs text-[#667781] tabular-nums">
                      {{ ch.subscribersCount }} pengikut · {{ ch.role.toUpperCase() }}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  (click)="closeStatusOrChannel()"
                  title="Tutup Saluran (Esc)"
                  class="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#54656F] hover:bg-[#E9EDEF]"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
                  <span class="hidden sm:inline">Esc</span>
                </button>
              </div>

              <!-- Channel Posts Stream -->
              <div class="wa-chat-wallpaper min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-10">
                @if (ch.description) {
                  <div class="mx-auto max-w-lg rounded-xl bg-white/95 px-4 py-2.5 text-center text-xs text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                    {{ ch.description }}
                  </div>
                }
                @for (post of ch.posts; track post.id) {
                  <div class="mx-auto max-w-xl rounded-xl bg-white p-4 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                    @if (post.mediaType === 'image' && (post.mediaUrl || post.thumbnailDataUrl)) {
                      <img
                        [src]="post.mediaUrl || post.thumbnailDataUrl || ''"
                        [alt]="post.caption || ch.name"
                        referrerpolicy="no-referrer"
                        class="mb-2.5 max-h-72 w-full rounded-lg object-contain bg-slate-50"
                      />
                    }
                    <p class="whitespace-pre-line text-sm leading-relaxed text-[#111B21]">
                      {{ post.caption || post.text }}
                    </p>
                    <div class="mt-2 flex items-center justify-end gap-3 font-mono text-[11px] text-[#667781] tabular-nums">
                      @if (post.viewsCount) {
                        <span>{{ post.viewsCount }} tayangan</span>
                      }
                      <span>{{ post.timestamp | date: 'dd/MM HH:mm' }}</span>
                    </div>
                  </div>
                } @empty {
                  <div class="mx-auto max-w-md rounded-xl bg-white/95 p-5 text-center text-xs text-[#667781] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                    Belum ada postingan pada Saluran ini.
                  </div>
                }
              </div>

              @if (ch.role === 'owner' || ch.role === 'admin') {
                <form
                  [formGroup]="channelPostForm"
                  (ngSubmit)="onSendChannelPost()"
                  class="flex shrink-0 items-center gap-2 border-t border-[#D1D7DB] bg-[#F0F2F5] px-4 py-2.5"
                >
                  <label for="channel-post-input" class="sr-only">Kirim postingan ke saluran</label>
                  <input
                    id="channel-post-input"
                    type="text"
                    formControlName="text"
                    placeholder="Kirim pengumuman ke pengikut Saluran..."
                    class="h-10 flex-1 rounded-lg bg-white px-4 text-sm text-[#111B21] placeholder:text-[#667781] focus:ring-1 focus:ring-[#00A884] focus:outline-none"
                  />
                  <button
                    type="submit"
                    [disabled]="channelBusy() || channelPostForm.invalid"
                    class="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#00A884] px-4 text-sm font-semibold text-white hover:bg-[#008069] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">send</mat-icon>
                    <span>Terbitkan</span>
                  </button>
                </form>
              }
            } @else {
              <div class="flex flex-1 flex-col items-center justify-center border-b-[6px] border-b-[#00A884] bg-[#F0F2F5] px-6 text-center">
                <div class="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#00A884] shadow-xs">
                  <mat-icon class="!text-[40px] !w-[40px] !h-[40px]">campaign</mat-icon>
                </div>
                <h3 class="mt-6 font-display text-2xl font-light text-[#41525D]">
                  Saluran (Channel) WhatsApp OSN
                </h3>
                <p class="mt-2.5 max-w-md text-sm leading-relaxed text-[#667781]">
                  Kelola Saluran WhatsApp resmi Anda atau ikuti saluran via link untuk memantau dan menyiarkan jadwal OSN kepada ratusan wali murid sekaligus.
                </p>
              </div>
            }
          } @else if (hasOpenConversation()) {
            <!-- Authentic WhatsApp Chat Room Header (#F0F2F5) -->
            <div class="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-[#D1D7DB] bg-[#F0F2F5] px-4">
              <div class="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  aria-label="Kembali ke daftar chat"
                  (click)="closeCurrentConversation()"
                  class="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#54656F] hover:bg-[#E9EDEF] lg:hidden shrink-0"
                >
                  <mat-icon>arrow_back</mat-icon>
                </button>

                @if (isRealWaConnected()) {
                  @if (activeRealChat(); as realChat) {
                    @if (hasValidAvatar(realChat.jid, realChat.profilePicUrl)) {
                      <img
                        [src]="realChat.profilePicUrl"
                        [alt]="realChat.name"
                        referrerpolicy="no-referrer"
                        (error)="markAvatarFailed(realChat.jid)"
                        class="h-10 w-10 shrink-0 rounded-full bg-[#DFE5E7] object-cover"
                      />
                    } @else {
                      <div
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                        [class]="realChat.isGroup ? 'bg-[#008069] text-white' : 'bg-[#DFE5E7] text-[#3B4A54]'"
                      >
                        @if (realChat.isGroup) {
                          <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">groups</mat-icon>
                        } @else {
                          {{ getInitials(realChat.name) }}
                        }
                      </div>
                    }
                    <div class="min-w-0">
                      <h3 class="truncate text-[15px] font-semibold text-[#111B21]">
                        {{ realChat.name }}
                      </h3>
                      <p class="truncate text-xs text-[#667781]">
                        {{ realChat.isGroup ? 'Grup WhatsApp' : realChat.phoneNumber }} ·
                        {{ activeRealMessages().length }} pesan tersinkron
                      </p>
                    </div>
                  }
                } @else {
                  @if (activeConversation(); as activeConv) {
                    <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DFE5E7] text-xs font-bold text-[#3B4A54]">
                      {{ getInitials(activeConv.participantName) }}
                    </div>
                    <div class="min-w-0">
                      <h3 class="truncate text-[15px] font-semibold text-[#111B21]">
                        {{ activeConv.participantName }}
                      </h3>
                      <p class="truncate text-xs text-[#667781]">
                        {{ activeConv.phoneNumber }} · {{ activeConv.bidang }} · {{ activeConv.school }}
                      </p>
                    </div>
                  }
                }
              </div>

              <div class="flex items-center gap-1.5 shrink-0">
                @if (isRealWaConnected()) {
                  @if (activeRealChat(); as realChat) {
                    <button
                      type="button"
                      data-testid="header-label-chat-btn"
                      (click)="openLabelEditor(realChat.phoneNumber || realChat.jid, realChat.jid, realChat.name, realChat.labels ?? [])"
                      aria-label="Atur label chat ini"
                      title="Atur Label Chat OSN"
                      class="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#3B4A54] transition-colors hover:bg-[#E9EDEF] shrink-0"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-[#008069]">label</mat-icon>
                      <span class="hidden md:inline">Label ({{ realChat.labels?.length ?? 0 }})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="header-flag-yellow-btn"
                      (click)="onSetChatFlag(realChat.jid, realChat.attentionFlag?.color === 'yellow' ? 'none' : 'yellow', true)"
                      [attr.aria-label]="realChat.attentionFlag?.color === 'yellow' ? 'Hapus tanda kuning chat ini' : 'Tandai kuning chat ini'"
                      [title]="realChat.attentionFlag?.color === 'yellow' ? 'Hapus Tanda Kuning' : 'Tandai Kuning (Perlu Dicek)'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0"
                      [class]="realChat.attentionFlag?.color === 'yellow' ? 'border-amber-400 bg-amber-100 text-amber-800' : 'border-[#D1D7DB] bg-white text-amber-600 hover:bg-amber-50'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">flag</mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-flag-red-btn"
                      (click)="onSetChatFlag(realChat.jid, realChat.attentionFlag?.color === 'red' ? 'none' : 'red', true)"
                      [attr.aria-label]="realChat.attentionFlag?.color === 'red' ? 'Hapus tanda merah chat ini' : 'Tandai merah chat ini'"
                      [title]="realChat.attentionFlag?.color === 'red' ? 'Hapus Tanda Merah' : 'Tandai Merah (Komplain / Emosi)'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0"
                      [class]="realChat.attentionFlag?.color === 'red' ? 'border-rose-500 bg-rose-100 text-rose-700' : 'border-[#D1D7DB] bg-white text-rose-600 hover:bg-rose-50'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">report</mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-pin-chat-btn"
                      (click)="onTogglePinChat(realChat.jid, !realChat.isPinned, true)"
                      [attr.aria-label]="realChat.isPinned ? 'Lepas sematan chat ini' : 'Sematkan chat ini'"
                      [title]="realChat.isPinned ? 'Lepas Sematan Chat' : 'Sematkan Chat (Maks 5)'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D1D7DB] transition-colors shrink-0"
                      [class]="realChat.isPinned ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-white text-[#54656F] hover:bg-[#E9EDEF]'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">push_pin</mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-archive-chat-btn"
                      (click)="onToggleArchiveChat(realChat.jid, !realChat.isArchived, true)"
                      [attr.aria-label]="realChat.isArchived ? 'Keluarkan dari arsip' : 'Arsipkan chat ini'"
                      [title]="realChat.isArchived ? 'Keluarkan dari Arsip' : 'Arsipkan Chat'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D1D7DB] transition-colors shrink-0"
                      [class]="realChat.isArchived ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-white text-[#54656F] hover:bg-[#E9EDEF]'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">
                        {{ realChat.isArchived ? 'unarchive' : 'archive' }}
                      </mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-delete-chat-btn"
                      (click)="requestDeleteChat(realChat.jid, realChat.name, true)"
                      aria-label="Hapus chat ini"
                      title="Hapus Chat"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D1D7DB] bg-white text-rose-600 transition-colors hover:bg-rose-50 shrink-0"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">delete_outline</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="loadOlderHistory(realChat.jid)"
                      [disabled]="osnData.loadingOlderHistory()"
                      class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs font-medium text-[#111B21] transition-colors hover:bg-[#E9EDEF] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">history</mat-icon>
                      <span class="hidden sm:inline">{{ osnData.loadingOlderHistory() ? 'Memuat...' : 'Muat Riwayat' }}</span>
                    </button>
                  }
                } @else {
                  @if (activeConversation(); as activeConv) {
                    <button
                      type="button"
                      data-testid="header-label-chat-btn"
                      (click)="openLabelEditor(activeConv.phoneNumber, undefined, activeConv.participantName, activeConv.labels ?? [])"
                      aria-label="Atur label chat ini"
                      title="Atur Label Chat OSN"
                      class="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#3B4A54] transition-colors hover:bg-[#E9EDEF] shrink-0"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-[#008069]">label</mat-icon>
                      <span class="hidden md:inline">Label ({{ activeConv.labels?.length ?? 0 }})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="header-flag-yellow-btn"
                      (click)="onSetChatFlag(activeConv.phoneNumber, activeConv.attentionFlag?.color === 'yellow' ? 'none' : 'yellow', false)"
                      [attr.aria-label]="activeConv.attentionFlag?.color === 'yellow' ? 'Hapus tanda kuning chat ini' : 'Tandai kuning chat ini'"
                      [title]="activeConv.attentionFlag?.color === 'yellow' ? 'Hapus Tanda Kuning' : 'Tandai Kuning (Perlu Dicek)'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0"
                      [class]="activeConv.attentionFlag?.color === 'yellow' ? 'border-amber-400 bg-amber-100 text-amber-800' : 'border-[#D1D7DB] bg-white text-amber-600 hover:bg-amber-50'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">flag</mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-flag-red-btn"
                      (click)="onSetChatFlag(activeConv.phoneNumber, activeConv.attentionFlag?.color === 'red' ? 'none' : 'red', false)"
                      [attr.aria-label]="activeConv.attentionFlag?.color === 'red' ? 'Hapus tanda merah chat ini' : 'Tandai merah chat ini'"
                      [title]="activeConv.attentionFlag?.color === 'red' ? 'Hapus Tanda Merah' : 'Tandai Merah (Komplain / Emosi)'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors shrink-0"
                      [class]="activeConv.attentionFlag?.color === 'red' ? 'border-rose-500 bg-rose-100 text-rose-700' : 'border-[#D1D7DB] bg-white text-rose-600 hover:bg-rose-50'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">report</mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-pin-chat-btn"
                      (click)="onTogglePinChat(activeConv.phoneNumber, !activeConv.isPinned, false)"
                      [attr.aria-label]="activeConv.isPinned ? 'Lepas sematan chat ini' : 'Sematkan chat ini'"
                      [title]="activeConv.isPinned ? 'Lepas Sematan Chat' : 'Sematkan Chat (Maks 5)'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D1D7DB] transition-colors shrink-0"
                      [class]="activeConv.isPinned ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-white text-[#54656F] hover:bg-[#E9EDEF]'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">push_pin</mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-archive-chat-btn"
                      (click)="onToggleArchiveChat(activeConv.phoneNumber, !activeConv.isArchived, false)"
                      [attr.aria-label]="activeConv.isArchived ? 'Keluarkan dari arsip' : 'Arsipkan chat ini'"
                      [title]="activeConv.isArchived ? 'Keluarkan dari Arsip' : 'Arsipkan Chat'"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D1D7DB] transition-colors shrink-0"
                      [class]="activeConv.isArchived ? 'bg-[#E7FCE3] text-[#008069]' : 'bg-white text-[#54656F] hover:bg-[#E9EDEF]'"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">
                        {{ activeConv.isArchived ? 'unarchive' : 'archive' }}
                      </mat-icon>
                    </button>
                    <button
                      type="button"
                      data-testid="header-delete-chat-btn"
                      (click)="requestDeleteChat(activeConv.phoneNumber, activeConv.participantName, false)"
                      aria-label="Hapus chat ini"
                      title="Hapus Chat"
                      class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D1D7DB] bg-white text-rose-600 transition-colors hover:bg-rose-50 shrink-0"
                    >
                      <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">delete_outline</mat-icon>
                    </button>
                  }
                  <!-- Interaction Mode Switcher (Simulation Mode) -->
                  <div class="hidden sm:flex items-center gap-1 rounded-lg bg-[#E9EDEF] p-0.5 shrink-0">
                    <button
                      type="button"
                      (click)="composerMode.set('participant')"
                      class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      [class]="
                        composerMode() === 'participant'
                          ? 'bg-white text-[#111B21] shadow-xs'
                          : 'text-[#54656F] hover:text-[#111B21]'
                      "
                    >
                      Simulasi Peserta
                    </button>
                    <button
                      type="button"
                      (click)="composerMode.set('admin_reply')"
                      class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                      [class]="
                        composerMode() === 'admin_reply'
                          ? 'bg-white text-[#111B21] shadow-xs'
                          : 'text-[#54656F] hover:text-[#111B21]'
                      "
                    >
                      Balas Admin
                    </button>
                  </div>
                }

                <button
                  type="button"
                  data-testid="close-chat-btn"
                  (click)="closeCurrentConversation()"
                  title="Tutup percakapan ini (Esc)"
                  aria-label="Keluar dari percakapan (Esc)"
                  class="inline-flex h-9 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#54656F] transition-colors hover:bg-[#E9EDEF] hover:text-[#111B21] whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
                  <span class="hidden sm:inline">Esc</span>
                </button>
              </div>
            </div>

            <!-- Automatic Yellow / Red Chat Attention Alert Banner -->
            @if (activeAttentionFlag(); as flag) {
              @if (flag.color === 'red' || flag.color === 'yellow') {
                <div
                  data-testid="active-chat-attention-banner"
                  class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
                  [class]="
                    flag.color === 'red'
                      ? 'border-rose-200 bg-rose-50 text-rose-900'
                      : 'border-amber-200 bg-amber-50 text-amber-950'
                  "
                >
                  <div class="flex min-w-0 items-start gap-2">
                    <mat-icon
                      class="!text-[18px] !w-[18px] !h-[18px] shrink-0 mt-0.5"
                      [class]="flag.color === 'red' ? 'text-rose-600' : 'text-amber-600'"
                    >
                      {{ flag.color === 'red' ? 'report' : 'help_outline' }}
                    </mat-icon>
                    <div class="min-w-0">
                      <p class="font-semibold">
                        {{
                          flag.color === 'red'
                            ? 'Penandaan Merah · Terindikasi Komplain / Marah / Jawaban Tidak Sesuai'
                            : 'Penandaan Kuning · CS AI Belum Yakin Memahami Maksud Pesan'
                        }}
                      </p>
                      <p class="mt-0.5 text-[11px] opacity-90">
                        {{ flag.reason }}
                        @if (flag.detectedAt) {
                          <span class="ml-1 font-mono opacity-75">· {{ flag.detectedAt | date: 'dd/MM HH:mm' }}</span>
                        }
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="resolve-chat-flag-btn"
                    (click)="onClearActiveChatFlag()"
                    class="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
                    [class]="
                      flag.color === 'red'
                        ? 'border-rose-300 bg-white text-rose-700 hover:bg-rose-100'
                        : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                    "
                  >
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">check_circle</mat-icon>
                    <span>Tandai Selesai</span>
                  </button>
                </div>
              }
            }

            <!-- Pinned Messages Sticky Strip (Max 5 per Chat) -->
            @if (activePinnedMessageCount() > 0) {
              <div
                data-testid="pinned-messages-bar"
                class="shrink-0 border-b border-[#D1D7DB] bg-[#E7FCE3]/85 px-4 py-2"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 text-xs font-semibold text-[#008069]">
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">push_pin</mat-icon>
                    <span>Pesan Disematkan ({{ activePinnedMessageCount() }}/{{ maxPinnedMessages }} maks)</span>
                  </div>
                </div>
                <div class="mt-1.5 flex flex-wrap gap-1.5">
                  @if (isRealWaConnected()) {
                    @for (pm of activePinnedRealMessages(); track pm.id) {
                      <div class="flex max-w-full items-center gap-1.5 rounded-lg border border-[#00A884]/30 bg-white px-2.5 py-1 text-xs text-[#111B21] shadow-2xs">
                        <span class="max-w-[220px] truncate">{{ pm.caption || pm.text || '[Media]' }}</span>
                        <button
                          type="button"
                          (click)="onTogglePinMessage(pm.id, false, true)"
                          aria-label="Lepas sematan pesan"
                          title="Lepas sematan pesan"
                          class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#54656F] hover:bg-[#F0F2F5] hover:text-rose-600"
                        >
                          <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">close</mat-icon>
                        </button>
                      </div>
                    }
                  } @else {
                    @for (pm of activePinnedSimMessages(); track pm.id) {
                      <div class="flex max-w-full items-center gap-1.5 rounded-lg border border-[#00A884]/30 bg-white px-2.5 py-1 text-xs text-[#111B21] shadow-2xs">
                        <span class="max-w-[220px] truncate">{{ pm.messageText }}</span>
                        <button
                          type="button"
                          (click)="onTogglePinMessage(pm.id, false, false)"
                          aria-label="Lepas sematan pesan"
                          title="Lepas sematan pesan"
                          class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#54656F] hover:bg-[#F0F2F5] hover:text-rose-600"
                        >
                          <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">close</mat-icon>
                        </button>
                      </div>
                    }
                  }
                </div>
              </div>
            }

            <!-- Authentic WhatsApp Chat Wallpaper & Bubbles -->
            <div
              #chatScroll
              (scroll)="onChatScroll()"
              class="wa-chat-wallpaper relative min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4 sm:px-10"
              data-testid="wa-chat-thread"
            >
              @if (isRealWaConnected()) {
                @if (activeRealChat(); as realChat) {
                  <div class="mb-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      (click)="loadOlderHistory(realChat.jid)"
                      [disabled]="osnData.loadingOlderHistory()"
                      class="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1 text-[11px] font-medium text-[#008069] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] hover:bg-white disabled:opacity-50"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">history</mat-icon>
                      <span>
                        {{
                          osnData.loadingOlderHistory()
                            ? 'Menarik pesan lama dari WhatsApp...'
                            : 'Muat Pesan Lebih Lama (' + activeRealMessages().length + ' pesan)'
                        }}
                      </span>
                    </button>
                  </div>

                  @for (msg of activeRealMessages(); track msg.id) {
                    <div
                      class="flex flex-col"
                      [class.items-start]="!msg.fromMe"
                      [class.items-end]="msg.fromMe"
                    >
                      <div
                        class="max-w-[85%] sm:max-w-[70%] rounded-lg px-3 py-2 text-sm leading-relaxed shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]"
                        [class]="
                          msg.fromMe
                            ? 'rounded-tr-none bg-[#D9FDD3] text-[#111B21]'
                            : 'rounded-tl-none bg-white text-[#111B21]'
                        "
                      >
                        @if (!msg.fromMe) {
                          <p class="mb-1 text-[12px] font-semibold text-[#008069]">
                            {{ msg.senderName }}
                          </p>
                        }

                        @if (msg.mediaType === 'image' || msg.mediaType === 'sticker') {
                          @if (msg.mediaUrl || msg.thumbnailDataUrl; as imgSrc) {
                            <button
                              type="button"
                              (click)="openLightbox(msg.mediaUrl || msg.thumbnailDataUrl || '', msg.caption || msg.senderName)"
                              class="mb-1.5 block w-full overflow-hidden rounded-lg bg-slate-100 text-left focus:outline-none"
                            >
                              <img
                                [src]="imgSrc"
                                [alt]="msg.caption || 'Foto WhatsApp'"
                                referrerpolicy="no-referrer"
                                (load)="onChatMediaLoaded()"
                                (error)="onMediaImgError($event, msg.thumbnailDataUrl)"
                                class="max-h-72 w-full object-contain"
                              />
                            </button>
                          }
                        } @else if (msg.mediaType === 'video') {
                          @if (msg.mediaUrl) {
                            <div class="mb-1.5 overflow-hidden rounded-lg bg-black">
                              <video
                                controls
                                playsinline
                                preload="metadata"
                                [poster]="msg.thumbnailDataUrl || ''"
                                [src]="msg.mediaUrl"
                                class="max-h-72 w-full rounded-lg"
                              ></video>
                            </div>
                          } @else if (msg.thumbnailDataUrl) {
                            <img
                              [src]="msg.thumbnailDataUrl"
                              alt="Thumbnail Video WhatsApp"
                              referrerpolicy="no-referrer"
                              (load)="onChatMediaLoaded()"
                              class="mb-1.5 max-h-60 w-full rounded-lg object-cover"
                            />
                          }
                        } @else if (msg.mediaType === 'audio' && msg.mediaUrl) {
                          <div class="mb-1.5 pt-0.5">
                            <audio
                              controls
                              preload="metadata"
                              [src]="msg.mediaUrl"
                              class="w-full min-w-[220px] max-w-[300px]"
                            ></audio>
                          </div>
                        } @else if (msg.mediaType === 'document' && msg.mediaUrl) {
                          <a
                            [href]="msg.mediaUrl"
                            [download]="msg.caption || 'dokumen'"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="mb-1.5 flex items-center gap-2 rounded-lg border border-black/10 bg-black/5 px-3 py-2 text-xs font-medium text-[#111B21] hover:bg-black/10"
                          >
                            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">
                              description
                            </mat-icon>
                            <span class="truncate">{{ msg.caption || 'Unduh Dokumen' }}</span>
                          </a>
                        }

                        @if (shouldShowMessageText(msg)) {
                          <p class="whitespace-pre-line break-words text-[14px] leading-[1.45] text-[#111B21]">
                            {{ msg.caption || msg.text }}
                          </p>
                        }
                        <div class="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-[#667781]">
                          <button
                            type="button"
                            (click)="onTogglePinMessage(msg.id, !msg.isPinned, true)"
                            [attr.aria-label]="msg.isPinned ? 'Lepas sematan pesan ini' : 'Sematkan pesan ini'"
                            [title]="msg.isPinned ? 'Lepas Sematan Pesan' : 'Sematkan Pesan (Maks 5)'"
                            class="inline-flex h-5 w-5 items-center justify-center rounded-full transition-colors"
                            [class]="msg.isPinned ? 'bg-[#E7FCE3] text-[#008069]' : 'text-[#8696A0] hover:bg-black/5 hover:text-[#111B21]'"
                          >
                            <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">push_pin</mat-icon>
                          </button>
                          <span class="font-mono tabular-nums">{{ msg.timestamp | date: 'dd/MM HH:mm' }}</span>
                          @if (msg.fromMe) {
                            <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-[#53BDEB]">
                              done_all
                            </mat-icon>
                          }
                        </div>
                      </div>
                    </div>
                  } @empty {
                    <div class="mx-auto my-6 max-w-md rounded-xl border border-[#D1D7DB] bg-white/95 p-4 text-center shadow-xs">
                      <p class="text-xs font-medium text-[#111B21]">
                        Belum ada riwayat pesan pada percakapan ini.
                      </p>
                      <p class="mt-1 text-[11px] text-[#667781]">
                        Jika sesi ini ditautkan sebelum pembaruan sinkronisasi riwayat penuh, tautkan ulang barcode QR agar WhatsApp mengirim seluruh daftar chat dan riwayat pesan lama.
                      </p>
                      <div class="mt-3 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          (click)="syncRealChatsNow()"
                          class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs font-medium text-[#111B21] hover:bg-[#F0F2F5]"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">sync</mat-icon>
                          <span>Sinkronkan Ulang</span>
                        </button>
                        <button
                          type="button"
                          (click)="disconnectBarcode()"
                          class="inline-flex h-8 items-center gap-1 rounded-lg bg-[#00A884] px-3 text-xs font-semibold text-white hover:bg-[#008069]"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">qr_code_2</mat-icon>
                          <span>Scan QR Ulang</span>
                        </button>
                      </div>
                    </div>
                  }
                }
              } @else {
                <div class="mb-3 flex justify-center">
                  <span class="rounded-lg bg-white/95 px-3 py-1 text-[11px] font-medium text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                    HARI INI · BOT WHATSAPP OSN AKTIF
                  </span>
                </div>

                @for (msg of activeThreadMessages(); track msg.id) {
                  <div
                    class="flex flex-col"
                    [class.items-start]="msg.sender === 'user'"
                    [class.items-end]="msg.sender === 'bot'"
                  >
                    <div
                      class="max-w-[85%] sm:max-w-[70%] rounded-lg px-3.5 py-2 text-sm leading-relaxed shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]"
                      [class]="
                        msg.sender === 'bot'
                          ? 'rounded-tr-none bg-[#D9FDD3] text-[#111B21]'
                          : 'rounded-tl-none bg-white text-[#111B21]'
                      "
                    >
                      @if (msg.sender === 'user') {
                        <p class="mb-0.5 text-[12px] font-semibold text-[#008069]">
                          @if (activeConversation(); as activeConv) {
                            {{ activeConv.participantName }}
                          } @else {
                            Peserta
                          }
                        </p>
                      }
                      <p class="whitespace-pre-line break-words text-[14px] leading-[1.45] text-[#111B21]">
                        {{ msg.messageText }}
                      </p>
                      <div class="mt-1 flex items-center justify-end gap-1.5 text-[11px] text-[#667781]">
                        <button
                          type="button"
                          (click)="onTogglePinMessage(msg.id, !msg.isPinned, false)"
                          [attr.aria-label]="msg.isPinned ? 'Lepas sematan pesan ini' : 'Sematkan pesan ini'"
                          [title]="msg.isPinned ? 'Lepas Sematan Pesan' : 'Sematkan Pesan (Maks 5)'"
                          class="inline-flex h-5 w-5 items-center justify-center rounded-full transition-colors"
                          [class]="msg.isPinned ? 'bg-[#E7FCE3] text-[#008069]' : 'text-[#8696A0] hover:bg-black/5 hover:text-[#111B21]'"
                        >
                          <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">push_pin</mat-icon>
                        </button>
                        @if (msg.thinkingSummary) {
                          <span class="text-[10px] text-[#008069]">{{ msg.thinkingSummary }}</span>
                          <span aria-hidden="true">·</span>
                        }
                        <span class="font-mono tabular-nums">{{ msg.createdAt | date: 'HH:mm' }}</span>
                        @if (msg.sender === 'bot') {
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px] text-[#53BDEB]">
                            done_all
                          </mat-icon>
                        }
                      </div>
                    </div>
                  </div>
                } @empty {
                  <p class="py-12 text-center text-xs text-[#54656F]">
                    Belum ada pesan di ruang chat ini. Kirim soal latihan atau perintah /jadwal dan /materi.
                  </p>
                }
              }

              @if (showScrollToBottom()) {
                <div class="sticky bottom-2 z-10 flex justify-end pointer-events-none">
                  <button
                    type="button"
                    data-testid="scroll-to-latest-btn"
                    (click)="scrollChatToBottomNow(false)"
                    aria-label="Gulir ke pesan terbaru"
                    title="Ke Pesan Terbaru"
                    class="pointer-events-auto inline-flex h-9 items-center gap-1 rounded-xl border border-[#D1D7DB] bg-white/95 px-3 text-xs font-semibold text-[#008069] shadow-sm transition-colors hover:bg-[#E7FCE3]"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">keyboard_double_arrow_down</mat-icon>
                    <span class="hidden sm:inline">Pesan Terbaru</span>
                  </button>
                </div>
              }
            </div>

            @if (botError()) {
              <div class="shrink-0 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
                {{ botError() }}
              </div>
            }

            <!-- Quick Slash Command Bar & Bottom Composer (#F0F2F5) -->
            <div class="shrink-0 border-t border-[#D1D7DB] bg-[#F0F2F5]">
              @if (!isRealWaConnected()) {
                <div class="flex items-center gap-1.5 overflow-x-auto px-4 pt-2.5 pb-1">
                  <span class="shrink-0 text-[11px] font-medium text-[#667781]">Perintah:</span>
                  @for (cmd of quickCommands; track cmd.command) {
                    <button
                      type="button"
                      (click)="onQuickCommandClick(cmd.command)"
                      [disabled]="sending()"
                      class="inline-flex items-center gap-1 rounded-full border border-[#D1D7DB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3B4A54] transition-colors hover:border-[#00A884] hover:text-[#008069] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <mat-icon class="!text-[13px] !w-[13px] !h-[13px]">{{ cmd.icon }}</mat-icon>
                      <span>{{ cmd.label }}</span>
                    </button>
                  }
                </div>
              }

              @if (pendingMedia(); as media) {
                <div class="flex items-center justify-between gap-3 border-b border-[#D1D7DB] bg-white px-4 py-2.5">
                  <div class="flex min-w-0 items-center gap-3">
                    @if (media.isVideo) {
                      <video
                        [src]="media.dataUrl"
                        controls
                        class="h-14 w-20 shrink-0 rounded-lg bg-black object-cover"
                      ></video>
                    } @else {
                      <img
                        [src]="media.dataUrl"
                        [alt]="media.fileName"
                        referrerpolicy="no-referrer"
                        class="h-14 w-14 shrink-0 rounded-lg object-cover"
                      />
                    }
                    <div class="min-w-0">
                      <p class="truncate text-xs font-semibold text-[#111B21]">
                        {{ media.fileName }}
                      </p>
                      <p class="text-[11px] text-[#667781]">
                        {{ media.isVideo ? 'Siap kirim pratinjau video' : 'Siap kirim pratinjau gambar' }}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    (click)="pendingMedia.set(null)"
                    aria-label="Hapus lampiran"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#54656F] hover:bg-[#F0F2F5]"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
                  </button>
                </div>
              }

              <form
                [formGroup]="chatForm"
                (ngSubmit)="onSendMessage()"
                class="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center"
              >
                @if (!isRealWaConnected()) {
                  <label for="bot-bidang-select" class="sr-only">Pilih Bidang OSN</label>
                  <select
                    id="bot-bidang-select"
                    formControlName="bidang"
                    class="h-10 rounded-lg border border-[#E9EDEF] bg-white px-2.5 text-xs font-medium text-[#111B21] focus:border-[#00A884] focus:outline-none sm:w-36"
                  >
                    @for (b of bidangList; track b) {
                      <option [value]="b">{{ b }}</option>
                    }
                  </select>
                }

                <div class="flex flex-1 items-center gap-2">
                  @if (isRealWaConnected()) {
                    <input
                      #mediaFileInput
                      type="file"
                      accept="image/*,video/*"
                      class="hidden"
                      (change)="onMediaFileSelected($event)"
                    />
                    <button
                      type="button"
                      (click)="mediaFileInput.click()"
                      aria-label="Lampirkan foto atau video"
                      title="Kirim Foto atau Video"
                      class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D1D7DB] bg-white text-[#54656F] transition-colors hover:bg-[#E9EDEF] hover:text-[#111B21]"
                    >
                      <mat-icon class="!text-[20px] !w-[20px] !h-[20px]">attach_file</mat-icon>
                    </button>
                  }

                  <label for="bot-message-input" class="sr-only">Pesan WhatsApp</label>
                  <input
                    #messageInput
                    id="bot-message-input"
                    type="text"
                    formControlName="messageText"
                    [placeholder]="
                      pendingMedia()
                        ? 'Tambahkan keterangan gambar/video (opsional)...'
                        : isRealWaConnected()
                          ? 'Ketik pesan WhatsApp...'
                          : composerMode() === 'admin_reply'
                            ? 'Ketik balasan manual admin ke peserta...'
                            : 'Ketik soal latihan atau perintah (/jadwal, /materi, /peringkat)...'
                    "
                    class="h-10 w-full rounded-lg bg-white px-4 text-sm text-[#111B21] placeholder:text-[#667781] focus:ring-1 focus:ring-[#00A884] focus:outline-none"
                  />
                  <button
                    type="submit"
                    [disabled]="sending() || (!pendingMedia() && !chatForm.controls.messageText.value.trim())"
                    class="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#00A884] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#008069] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                      {{ sending() ? 'hourglass_top' : 'send' }}
                    </mat-icon>
                    <span>{{ sending() ? 'Mengirim...' : 'Kirim' }}</span>
                  </button>
                </div>
              </form>
            </div>
          } @else {
            <!-- Authentic WhatsApp Web Empty State when No Conversation Is Open (or Exited via Esc) -->
            <div
              data-testid="wa-empty-state"
              class="flex flex-1 flex-col items-center justify-center border-b-[6px] border-b-[#00A884] bg-[#F0F2F5] px-6 text-center"
            >
              <div class="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#00A884] shadow-xs">
                <mat-icon class="!text-[40px] !w-[40px] !h-[40px]">forum</mat-icon>
              </div>
              <h3 class="mt-6 font-display text-2xl font-light text-[#41525D]">
                Bot AI WhatsApp OSN
              </h3>
              <p class="mt-2.5 max-w-md text-sm leading-relaxed text-[#667781]">
                Pilih percakapan di sebelah kiri untuk melihat riwayat pesan atau mengirim balasan. Tekan tombol <kbd class="rounded border border-[#D1D7DB] bg-white px-1.5 py-0.5 font-mono text-xs text-[#3B4A54]">Esc</kbd> kapan saja untuk keluar dari percakapan yang sedang terbuka.
              </p>
              <p class="mt-6 text-xs text-[#8696A0]">
                Mesin bot AI tetap berjalan otomatis di latar belakang tanpa membuka percakapan.
              </p>
            </div>
          }
        </div>
      </section>

      <!-- Full-Size Image Lightbox Preview Modal -->
      @if (lightboxMedia(); as lb) {
        <div
          class="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Gambar WhatsApp"
        >
          <div class="mb-3 flex w-full max-w-4xl items-center justify-between text-white">
            <p class="truncate text-sm font-medium">{{ lb.caption || 'Pratinjau Gambar' }}</p>
            <button
              type="button"
              (click)="lightboxMedia.set(null)"
              aria-label="Tutup pratinjau gambar"
              class="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <mat-icon>close</mat-icon>
            </button>
          </div>
          <img
            [src]="lb.url"
            [alt]="lb.caption || 'Pratinjau Gambar WhatsApp'"
            referrerpolicy="no-referrer"
            class="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>
      }

      <!-- Broadcast Modal (Simulation Mode) -->
      @if (showBroadcastModal()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bc-modal-title"
        >
          <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 id="bc-modal-title" class="text-base font-semibold text-slate-900">
                Broadcast Pengingat WhatsApp
              </h3>
              <button
                type="button"
                aria-label="Tutup modal broadcast"
                (click)="showBroadcastModal.set(false)"
                class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
              </button>
            </div>
            <form [formGroup]="broadcastForm" (ngSubmit)="onSendBroadcast()" class="mt-4 space-y-3">
              <div>
                <label for="bc-title" class="block text-xs font-medium text-slate-700">
                  Judul Pengumuman
                </label>
                <input
                  id="bc-title"
                  type="text"
                  formControlName="title"
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-[#00A884] focus:outline-none"
                />
              </div>
              <div>
                <label for="bc-body" class="block text-xs font-medium text-slate-700">
                  Isi Pesan Broadcast WhatsApp
                </label>
                <textarea
                  id="bc-body"
                  rows="3"
                  formControlName="messageText"
                  class="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-900 focus:border-[#00A884] focus:outline-none"
                ></textarea>
              </div>
              <div class="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  (click)="showBroadcastModal.set(false)"
                  class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  [disabled]="broadcasting() || broadcastForm.invalid"
                  class="inline-flex items-center gap-1.5 rounded-lg bg-[#00A884] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008069] disabled:opacity-50"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">campaign</mat-icon>
                  <span>{{ broadcasting() ? 'Mengirim...' : 'Kirim Broadcast WA' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Label Assignment Modal -->
      @if (labelEditorTarget(); as target) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          data-testid="wa-label-editor-modal"
        >
          <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div class="min-w-0">
                <h3 class="text-base font-semibold text-slate-900">Label Pesan &amp; Status OSN</h3>
                <p class="truncate font-mono text-[11px] text-slate-500">
                  Bunda/Ayah · {{ target.title }}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal label"
                (click)="labelEditorTarget.set(null)"
                class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
              </button>
            </div>

            <div class="mt-3 flex items-center gap-2">
              <input
                type="text"
                [value]="newLabelInput()"
                (input)="newLabelInput.set($any($event.target).value)"
                placeholder="Buat label kustom baru..."
                class="h-8 flex-1 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
              />
              <button
                type="button"
                (click)="onQuickCreateLabelInModal()"
                [disabled]="!newLabelInput().trim() || osnData.labelsBusy()"
                class="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-[#008069] hover:bg-emerald-100 disabled:opacity-50"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">add</mat-icon>
                <span>Tambah</span>
              </button>
            </div>

            <div class="mt-3 max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
              @for (def of osnData.labelsSnapshot().definitions; track def.name) {
                <label class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50">
                  <div class="flex min-w-0 items-center gap-2">
                    <span
                      class="h-2.5 w-2.5 shrink-0 rounded-full"
                      [style.background-color]="def.color"
                    ></span>
                    <span class="truncate font-medium text-slate-800">{{ def.name }}</span>
                  </div>
                  <input
                    type="checkbox"
                    [checked]="draftLabels().includes(def.name)"
                    (change)="toggleDraftLabel(def.name, $any($event.target).checked)"
                    class="h-4 w-4 accent-[#00A884]"
                  />
                </label>
              }
            </div>

            <div class="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                (click)="labelEditorTarget.set(null)"
                class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="save-chat-labels-btn"
                [disabled]="osnData.labelsBusy()"
                (click)="saveChatLabels()"
                class="inline-flex items-center gap-1.5 rounded-lg bg-[#00A884] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008069] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                <span>Simpan Label</span>
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Delete Chat Confirmation Dialog -->
      <app-confirm-dialog
        [open]="deleteConfirmTarget() !== null"
        title="Hapus Percakapan &amp; Pesan"
        [description]="
          'Anda yakin ingin menghapus seluruh riwayat percakapan ' +
          (deleteConfirmTarget()?.label ?? '') +
          '?'
        "
        detail="Riwayat pesan yang dihapus tidak dapat dipulihkan kembali."
        confirmLabel="Hapus Chat"
        (confirmed)="confirmDeleteChat()"
        (cancelled)="deleteConfirmTarget.set(null)"
      />
    }

    <!-- Remove Multi-Session Account Confirmation Dialog (accessible from both QR & Console) -->
    <app-confirm-dialog
      [open]="removeSessionConfirmTarget() !== null"
      title="Hapus Sesi Akun WhatsApp"
      [description]="
        'Anda yakin ingin memutuskan tautan & menghapus sesi akun ' +
        (removeSessionConfirmTarget()?.label ?? '') +
        '?'
      "
      detail="Akun WhatsApp lainnya akan tetap login dan berjalan normal di latar belakang."
      confirmLabel="Hapus Sesi"
      (confirmed)="confirmRemoveSession()"
      (cancelled)="removeSessionConfirmTarget.set(null)"
    />

    <!-- Unlink Active Account Confirmation Dialog -->
    <app-confirm-dialog
      [open]="unlinkConfirmTarget() !== null"
      title="Putuskan Tautan Perangkat WhatsApp"
      [description]="
        'Putuskan tautan WhatsApp untuk akun ' +
        (unlinkConfirmTarget()?.label ?? '') +
        '?'
      "
      detail="Anda perlu scan barcode QR ulang untuk menghubungkan kembali akun ini. Akun WA lain tetap aktif."
      confirmLabel="Putuskan Tautan"
      (confirmed)="confirmUnlinkActiveSession()"
      (cancelled)="unlinkConfirmTarget.set(null)"
    />

    <!-- Logout & Delete All WA Sessions Confirmation Dialog -->
    <app-confirm-dialog
      [open]="logoutAllConfirmOpen()"
      title="Logout &amp; Hapus Semua Sesi WhatsApp"
      description="Anda yakin ingin mengeluarkan seluruh akun WhatsApp yang pernah login dan menghapus semua file sesi?"
      detail="Semua kredensial sesi WhatsApp lama akan dibersihkan total sehingga Anda dapat scan barcode QR baru yang lebih stabil."
      confirmLabel="Logout &amp; Hapus Semua"
      (confirmed)="confirmLogoutAllSessions()"
      (cancelled)="logoutAllConfirmOpen.set(false)"
    />
  `,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        min-height: 0;
        flex: 1 1 auto;
      }

      .wa-chat-wallpaper {
        background-color: #efeae2;
        background-image:
          radial-gradient(rgba(11, 20, 26, 0.05) 1px, transparent 0),
          radial-gradient(rgba(0, 128, 105, 0.035) 1px, transparent 0);
        background-size: 24px 24px;
        background-position: 0 0, 12px 12px;
      }
    `,
  ],
})
export class WhatsappBotPanel {
  readonly compact = input<boolean>(false);

  private readonly fb = inject(FormBuilder);
  private readonly firebase = inject(FirebaseClient);
  readonly osnData = inject(OsnData);

  readonly bidangList = OSN_BIDANG_LIST;
  readonly maxPinnedChats = MAX_PINNED_CHATS;
  readonly maxPinnedMessages = MAX_PINNED_MESSAGES;
  readonly maxWaSessions = 8;
  readonly sending = signal(false);
  readonly linking = signal(false);
  readonly broadcasting = signal(false);
  readonly botError = signal<string | null>(null);
  readonly showAddAccountForm = signal(false);
  readonly renameSessionTarget = signal<{id: string; label: string} | null>(null);
  readonly removeSessionConfirmTarget = signal<{id: string; label: string} | null>(null);
  readonly unlinkConfirmTarget = signal<{id: string; label: string} | null>(null);
  readonly logoutAllConfirmOpen = signal(false);
  readonly chatSearch = signal('');
  readonly chatFilter = signal<'all' | 'participant' | 'group' | 'archived' | 'yellow' | 'red'>('all');
  readonly labelFilter = signal<string>('');
  readonly labelEditorTarget = signal<{
    keyOrPhone: string;
    jid?: string;
    title: string;
  } | null>(null);
  readonly draftLabels = signal<string[]>([]);
  readonly newLabelInput = signal<string>('');
  readonly deleteConfirmTarget = signal<{
    id: string;
    label: string;
    isRealWa: boolean;
  } | null>(null);
  readonly sidebarView = signal<'chats' | 'status' | 'channels'>('chats');
  readonly selectedStatusId = signal<string | null>(null);
  readonly selectedChannelJid = signal<string | null>(null);
  readonly showStatusComposer = signal<boolean>(false);
  readonly showChannelModal = signal<'join' | 'create' | null>(null);
  readonly statusPosting = signal<boolean>(false);
  readonly channelBusy = signal<boolean>(false);
  readonly pendingStatusMedia = signal<{
    dataUrl: string;
    fileName: string;
    isVideo: boolean;
  } | null>(null);
  readonly composerMode = signal<'participant' | 'admin_reply'>('participant');
  readonly showNewChatForm = signal(false);
  readonly showBroadcastModal = signal(false);
  readonly mobileShowChat = signal(true);
  readonly selfAvatarFailed = signal(false);
  readonly failedAvatarJids = signal<Set<string>>(new Set());
  readonly lightboxMedia = signal<{url: string; caption?: string} | null>(null);
  readonly pendingMedia = signal<{
    dataUrl: string;
    mimeType: string;
    fileName: string;
    isVideo: boolean;
  } | null>(null);

  readonly chatScroll = viewChild<ElementRef<HTMLDivElement>>('chatScroll');
  readonly messageInput = viewChild<ElementRef<HTMLInputElement>>('messageInput');

  readonly isRealWaConnected = computed(() => this.osnData.realWaState().connected);

  readonly isConsoleUnlocked = computed(
    () =>
      this.osnData.botConfig().gatewayConnected ||
      this.osnData.realWaState().connected,
  );

  // Real WhatsApp Synced Chats, Statuses & Channels
  readonly filteredStatuses = computed((): WaStatusEntry[] => {
    const q = this.chatSearch().trim().toLowerCase();
    const list = this.osnData.realWaState().statuses;
    if (!q) return list;
    return list.filter(
      (s) =>
        s.authorName.toLowerCase().includes(q) ||
        s.text.toLowerCase().includes(q) ||
        (s.caption ?? '').toLowerCase().includes(q),
    );
  });

  readonly activeStatus = computed((): WaStatusEntry | null => {
    const id = this.selectedStatusId();
    if (!id) return null;
    return this.osnData.realWaState().statuses.find((s) => s.id === id) ?? null;
  });

  readonly filteredChannels = computed((): WaChannelItem[] => {
    const q = this.chatSearch().trim().toLowerCase();
    const list = this.osnData.realWaState().channels;
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q),
    );
  });

  readonly activeChannel = computed((): WaChannelItem | null => {
    const jid = this.selectedChannelJid();
    if (!jid) return null;
    return this.osnData.realWaState().channels.find((c) => c.jid === jid) ?? null;
  });

  readonly hasRightPaneContent = computed(() => {
    if (this.sidebarView() === 'status') return Boolean(this.activeStatus());
    if (this.sidebarView() === 'channels') return Boolean(this.activeChannel());
    return this.hasOpenConversation();
  });

  readonly archivedCount = computed(() =>
    this.isRealWaConnected()
      ? this.osnData.realWaState().chats.filter((c) => Boolean(c.isArchived)).length
      : this.conversations().filter((c) => Boolean(c.isArchived)).length,
  );

  readonly pinnedChatsCount = computed(() =>
    this.isRealWaConnected()
      ? this.osnData.realWaState().chats.filter((c) => Boolean(c.isPinned)).length
      : this.conversations().filter((c) => Boolean(c.isPinned)).length,
  );

  readonly yellowFlagCount = computed(() =>
    this.isRealWaConnected()
      ? this.osnData.realWaState().chats.filter(
          (c) => !c.isArchived && c.attentionFlag?.color === 'yellow',
        ).length
      : this.conversations().filter(
          (c) => !c.isArchived && c.attentionFlag?.color === 'yellow',
        ).length,
  );

  readonly redFlagCount = computed(() =>
    this.isRealWaConnected()
      ? this.osnData.realWaState().chats.filter(
          (c) => !c.isArchived && c.attentionFlag?.color === 'red',
        ).length
      : this.conversations().filter(
          (c) => !c.isArchived && c.attentionFlag?.color === 'red',
        ).length,
  );

  readonly unansweredPrivateCount = computed(() => {
    if (!this.isRealWaConnected()) return 0;
    const now = Date.now();
    const maxAgeMs = 48 * 60 * 60_000;
    return this.osnData.realWaState().chats.filter((c) => {
      if (c.isGroup || c.isArchived) return false;
      if (c.lastSender !== 'user') return false;
      const msg = (c.lastMessage || '').trim();
      if (!msg || msg.toLowerCase().startsWith('[pesan terenkripsi')) return false;
      const ts = c.lastTimestamp < 1e12 ? c.lastTimestamp * 1000 : c.lastTimestamp;
      return ts > 0 && now - ts <= maxAgeMs;
    }).length;
  });

  readonly filteredRealChats = computed(() => {
    const q = this.chatSearch().trim().toLowerCase();
    const filter = this.chatFilter();
    const lbl = this.labelFilter();
    return this.osnData.realWaState().chats.filter((c) => {
      const archived = Boolean(c.isArchived);
      if (filter === 'archived') {
        if (!archived) return false;
      } else {
        if (archived) return false;
        if (filter === 'participant' && c.isGroup) return false;
        if (filter === 'group' && !c.isGroup) return false;
        if (filter === 'yellow' && c.attentionFlag?.color !== 'yellow') return false;
        if (filter === 'red' && c.attentionFlag?.color !== 'red') return false;
      }
      if (lbl && !(c.labels ?? []).includes(lbl)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q) ||
        (c.labels ?? []).some((x) => x.toLowerCase().includes(q))
      );
    });
  });

  readonly activeRealChat = computed(() => {
    const jid = this.osnData.selectedWaJid();
    if (!jid) return null;
    const chats = this.osnData.realWaState().chats;
    return chats.find((c) => c.jid === jid) ?? null;
  });

  readonly activeRealMessages = computed(() => {
    const chat = this.activeRealChat();
    if (!chat) return [];
    return this.osnData.realWaState().messagesByJid[chat.jid] ?? [];
  });

  readonly activePinnedRealMessages = computed((): RealWaMessageItem[] =>
    this.activeRealMessages()
      .filter((m) => Boolean(m.isPinned))
      .sort((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0)),
  );

  // Fallback Simulation Mode Conversations & Messages
  readonly conversations = computed(() => this.osnData.conversations());

  readonly filteredConversations = computed(() => {
    const q = this.chatSearch().trim().toLowerCase();
    const filter = this.chatFilter();
    const lbl = this.labelFilter();
    return this.conversations().filter((c) => {
      const archived = Boolean(c.isArchived);
      if (filter === 'archived') {
        if (!archived) return false;
      } else {
        if (archived) return false;
        if (filter === 'participant' && c.isGroup) return false;
        if (filter === 'group' && !c.isGroup) return false;
        if (filter === 'yellow' && c.attentionFlag?.color !== 'yellow') return false;
        if (filter === 'red' && c.attentionFlag?.color !== 'red') return false;
      }
      if (lbl && !(c.labels ?? []).includes(lbl)) return false;
      if (!q) return true;
      return (
        c.participantName.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        c.bidang.toLowerCase().includes(q) ||
        (c.labels ?? []).some((x) => x.toLowerCase().includes(q))
      );
    });
  });

  readonly activeConversation = computed(() => {
    const selected = this.osnData.selectedPhone();
    if (!selected) return null;
    return this.conversations().find((c) => c.phoneNumber === selected) ?? null;
  });

  readonly activeAttentionFlag = computed((): ChatAttentionFlag | null =>
    this.isRealWaConnected()
      ? (this.activeRealChat()?.attentionFlag ?? null)
      : (this.activeConversation()?.attentionFlag ?? null),
  );

  readonly hasOpenConversation = computed(() =>
    this.isRealWaConnected()
      ? Boolean(this.activeRealChat())
      : Boolean(this.activeConversation()),
  );

  readonly activeThreadMessages = computed(() => {
    const phone = this.osnData.selectedPhone();
    if (!phone) return [];
    const all = this.osnData.summary()?.botMessages ?? [];
    return all.filter((m) => m.phoneNumber === phone);
  });

  readonly activePinnedSimMessages = computed((): BotMessageItem[] =>
    this.activeThreadMessages()
      .filter((m) => Boolean(m.isPinned))
      .sort((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0)),
  );

  readonly activePinnedMessageCount = computed(() =>
    this.isRealWaConnected()
      ? this.activePinnedRealMessages().length
      : this.activePinnedSimMessages().length,
  );

  readonly quickCommands = [
    {label: '/tanya Soal', command: '/tanya', icon: 'psychology'},
    {label: '/soal', command: '/soal', icon: 'quiz'},
    {label: '/jadwal', command: '/jadwal', icon: 'event'},
    {label: '/materi', command: '/materi', icon: 'menu_book'},
    {label: '/peringkat', command: '/peringkat', icon: 'leaderboard'},
    {label: '/skor', command: '/skor', icon: 'insights'},
    {label: '/bantuan', command: '/bantuan', icon: 'help_outline'},
  ];

  readonly chatForm = this.fb.nonNullable.group({
    bidang: ['Matematika' as OsnBidang],
    messageText: [''],
  });

  readonly statusForm = this.fb.nonNullable.group({
    text: [''],
  });

  readonly joinChannelForm = this.fb.nonNullable.group({
    invite: ['', [Validators.required, Validators.minLength(4)]],
  });

  readonly createChannelForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(3)]],
    description: [''],
  });

  readonly channelPostForm = this.fb.nonNullable.group({
    text: ['', [Validators.required, Validators.minLength(1)]],
  });

  readonly newChatForm = this.fb.nonNullable.group({
    participantName: ['', [Validators.required, Validators.minLength(2)]],
    phoneNumber: ['+62812-9000-1122', [Validators.required, Validators.minLength(6)]],
    school: ['SMA Negeri 2 Bandung', [Validators.required]],
    bidang: ['Informatika' as OsnBidang],
  });

  readonly broadcastForm = this.fb.nonNullable.group({
    title: ['Pengingat Tryout Harian OSN', [Validators.required, Validators.minLength(3)]],
    messageText: [
      'Sesi pemanasan OSN hari ini sudah dibuka! Kirim soal latihan ke Bot WA OSN untuk pembahasan lengkap atau ketik /jadwal.',
      [Validators.required, Validators.minLength(5)],
    ],
  });

  readonly showPhonePairing = signal(false);
  readonly pairPhoneError = signal<string | null>(null);
  readonly pairPhoneForm = this.fb.nonNullable.group({
    phoneNumber: ['', [Validators.required, Validators.minLength(8)]],
  });
  readonly addAccountForm = this.fb.nonNullable.group({
    label: ['', [Validators.required, Validators.minLength(2)]],
  });
  readonly renameSessionForm = this.fb.nonNullable.group({
    label: ['', [Validators.required, Validators.minLength(2)]],
  });

  readonly showScrollToBottom = signal(false);

  private lastScrolledThreadId = '';
  private lastScrolledTailKey = '';
  private forceScrollBottomNext = false;
  private preserveAnchorOnPrepend: {
    firstMsgId: string;
    prevHeight: number;
    prevTop: number;
  } | null = null;

  constructor() {
    effect((onCleanup) => {
      if (this.isConsoleUnlocked()) return;
      if (typeof window === 'undefined') return;
      const timer = setInterval(() => {
        if (!this.isConsoleUnlocked() && this.osnData.waQr().status !== 'connected') {
          void this.osnData.loadWaQr();
        }
      }, 40000);
      onCleanup(() => clearInterval(timer));
    });

    effect(() => {
      const container = this.chatScroll()?.nativeElement;
      const hasOpen = this.hasOpenConversation();
      const realConnected = this.isRealWaConnected();
      const realMsgs = realConnected ? this.activeRealMessages() : [];
      const simMsgs = realConnected ? [] : this.activeThreadMessages();
      const threadId = realConnected
        ? (this.activeRealChat()?.jid ?? '')
        : this.osnData.selectedPhone();
      const firstId = realConnected ? (realMsgs[0]?.id ?? '') : String(simMsgs[0]?.id ?? '');
      const tailId = realConnected
        ? (realMsgs.at(-1)?.id ?? '')
        : String(simMsgs.at(-1)?.id ?? '');
      const count = realConnected ? realMsgs.length : simMsgs.length;
      const tailKey = `${threadId}:${tailId}:${count}`;

      if (!hasOpen || !threadId) {
        this.lastScrolledThreadId = '';
        this.lastScrolledTailKey = '';
        this.forceScrollBottomNext = false;
        this.showScrollToBottom.set(false);
        return;
      }

      if (!container) {
        return;
      }

      if (
        this.preserveAnchorOnPrepend &&
        firstId &&
        firstId !== this.preserveAnchorOnPrepend.firstMsgId
      ) {
        const anchor = this.preserveAnchorOnPrepend;
        this.preserveAnchorOnPrepend = null;
        this.lastScrolledThreadId = threadId;
        this.lastScrolledTailKey = tailKey;
        queueMicrotask(() => {
          const el = this.chatScroll()?.nativeElement;
          if (!el) return;
          const delta = el.scrollHeight - anchor.prevHeight;
          el.scrollTop = Math.max(0, anchor.prevTop + delta);
        });
        return;
      }

      const threadChanged = threadId !== this.lastScrolledThreadId;
      const tailChanged = tailKey !== this.lastScrolledTailKey;

      if (this.forceScrollBottomNext || threadChanged || tailChanged) {
        this.lastScrolledThreadId = threadId;
        this.lastScrolledTailKey = tailKey;
        this.forceScrollBottomNext = false;
        this.scrollChatToBottomNow(true);
      }
    });
  }

  scrollChatToBottomNow(withFollowUpPasses = true): void {
    const applyScroll = () => {
      const el = this.chatScroll()?.nativeElement;
      if (!el) return;
      el.scrollTop = el.scrollHeight;
      this.showScrollToBottom.set(false);
    };

    applyScroll();
    queueMicrotask(applyScroll);
    if (withFollowUpPasses && typeof window !== 'undefined') {
      requestAnimationFrame(applyScroll);
      setTimeout(applyScroll, 45);
      setTimeout(applyScroll, 180);
    }
  }

  onChatScroll(): void {
    const el = this.chatScroll()?.nativeElement;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    this.showScrollToBottom.set(distanceFromBottom > 160);
  }

  onChatMediaLoaded(): void {
    const el = this.chatScroll()?.nativeElement;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 320 || !this.showScrollToBottom()) {
      el.scrollTop = el.scrollHeight;
      this.showScrollToBottom.set(false);
    }
  }

  async rotateBarcode(): Promise<void> {
    this.pairPhoneError.set(null);
    await this.osnData.refreshWaQr();
  }

  async onRequestPairingCode(): Promise<void> {
    if (this.pairPhoneForm.invalid) return;
    this.pairPhoneError.set(null);
    try {
      const phone = this.pairPhoneForm.controls.phoneNumber.value.trim();
      await this.osnData.requestWaPairingCode(phone);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.pairPhoneError.set(
        e?.error?.error || e?.message || 'Gagal meminta kode tautan 8-digit.',
      );
    }
  }

  async confirmBarcodeScan(): Promise<void> {
    this.linking.set(true);
    try {
      await this.osnData.updateBotConfig({gatewayConnected: true});
      await this.osnData.loadRealWaState();
    } finally {
      this.linking.set(false);
    }
  }

  async disconnectBarcode(): Promise<void> {
    await this.osnData.disconnectWaGateway(this.osnData.waSessionsSnapshot().activeSessionId);
  }

  toggleAddAccountForm(): void {
    const next = !this.showAddAccountForm();
    this.showAddAccountForm.set(next);
    if (next) {
      this.renameSessionTarget.set(null);
      const count = this.osnData.waSessionsSnapshot().sessions.length || 1;
      this.addAccountForm.reset({label: `Akun OSN ${count + 1}`});
    }
  }

  async onCreateNewAccount(): Promise<void> {
    if (this.addAccountForm.invalid) return;
    const label = this.addAccountForm.controls.label.value.trim();
    this.showAddAccountForm.set(false);
    this.selfAvatarFailed.set(false);
    this.failedAvatarJids.set(new Set());
    try {
      await this.osnData.createWaSession(label);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal membuat sesi akun WhatsApp baru.',
      );
    }
  }

  async onSwitchSession(sessionId: string): Promise<void> {
    if (sessionId === this.osnData.waSessionsSnapshot().activeSessionId) return;
    this.showAddAccountForm.set(false);
    this.renameSessionTarget.set(null);
    this.selfAvatarFailed.set(false);
    this.failedAvatarJids.set(new Set());
    this.pendingMedia.set(null);
    this.botError.set(null);
    try {
      await this.osnData.switchWaSession(sessionId);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal berpindah akun WhatsApp.',
      );
    }
  }

  startRenameSession(id: string, label: string): void {
    this.showAddAccountForm.set(false);
    this.renameSessionTarget.set({id, label});
    this.renameSessionForm.reset({label});
  }

  async onSaveSessionRename(): Promise<void> {
    const target = this.renameSessionTarget();
    if (!target || this.renameSessionForm.invalid) return;
    const nextLabel = this.renameSessionForm.controls.label.value.trim();
    try {
      await this.osnData.renameWaSession(target.id, nextLabel);
      this.renameSessionTarget.set(null);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal mengubah nama akun WhatsApp.',
      );
    }
  }

  requestRemoveSession(id: string, label: string): void {
    this.removeSessionConfirmTarget.set({id, label});
  }

  async confirmRemoveSession(): Promise<void> {
    const target = this.removeSessionConfirmTarget();
    this.removeSessionConfirmTarget.set(null);
    if (!target) return;
    try {
      await this.osnData.removeWaSession(target.id, false);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal menghapus sesi akun WhatsApp.',
      );
    }
  }

  requestUnlinkActiveSession(): void {
    const active = this.osnData.activeWaSession();
    this.unlinkConfirmTarget.set({
      id: active?.id ?? this.osnData.waSessionsSnapshot().activeSessionId ?? 'default',
      label: active?.label ?? 'Akun Utama',
    });
  }

  async confirmUnlinkActiveSession(): Promise<void> {
    const target = this.unlinkConfirmTarget();
    this.unlinkConfirmTarget.set(null);
    if (!target) return;
    await this.osnData.disconnectWaGateway(target.id);
  }

  requestLogoutAllSessions(): void {
    this.logoutAllConfirmOpen.set(true);
  }

  async confirmLogoutAllSessions(): Promise<void> {
    this.logoutAllConfirmOpen.set(false);
    this.selfAvatarFailed.set(false);
    this.failedAvatarJids.set(new Set());
    this.pendingMedia.set(null);
    this.botError.set(null);
    try {
      await this.osnData.logoutAndDeleteAllWaSessions();
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal logout dan menghapus seluruh sesi WhatsApp.',
      );
    }
  }

  async syncRealChatsNow(): Promise<void> {
    this.selfAvatarFailed.set(false);
    this.failedAvatarJids.set(new Set());
    await this.osnData.syncAllWaAvatarsAndChats();
  }

  async loadOlderHistory(jid: string): Promise<void> {
    const el = this.chatScroll()?.nativeElement;
    const firstId = this.activeRealMessages()[0]?.id ?? '';
    if (el && firstId) {
      this.preserveAnchorOnPrepend = {
        firstMsgId: firstId,
        prevHeight: el.scrollHeight,
        prevTop: el.scrollTop,
      };
    }
    await this.osnData.loadOlderWaHistory(jid);
  }

  switchSidebarView(view: 'chats' | 'status' | 'channels'): void {
    this.sidebarView.set(view);
    if (view === 'chats') {
      this.mobileShowChat.set(this.hasOpenConversation());
    } else if (view === 'status') {
      this.mobileShowChat.set(Boolean(this.selectedStatusId()));
    } else {
      this.mobileShowChat.set(Boolean(this.selectedChannelJid()));
    }
  }

  selectStatus(id: string): void {
    this.selectedStatusId.set(id);
    this.mobileShowChat.set(true);
  }

  selectChannel(jid: string): void {
    this.selectedChannelJid.set(jid);
    this.mobileShowChat.set(true);
  }

  closeStatusOrChannel(): void {
    if (this.sidebarView() === 'status') {
      this.selectedStatusId.set(null);
    } else if (this.sidebarView() === 'channels') {
      this.selectedChannelJid.set(null);
    }
    this.mobileShowChat.set(false);
  }

  onStatusMediaSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      this.osnData.showBanner('error', 'Ukuran media status maksimal 14 MB.');
      if (inputEl) inputEl.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      this.pendingStatusMedia.set({
        dataUrl,
        fileName: file.name || 'status',
        isVideo: file.type.startsWith('video/'),
      });
    };
    reader.readAsDataURL(file);
    if (inputEl) inputEl.value = '';
  }

  async onPostStatus(): Promise<void> {
    const text = this.statusForm.controls.text.value.trim();
    const media = this.pendingStatusMedia();
    if (!text && !media) return;
    this.statusPosting.set(true);
    try {
      await this.osnData.postWaStatus({
        text: media ? undefined : text,
        dataUrl: media?.dataUrl,
        caption: media ? text || undefined : undefined,
      });
      this.statusForm.reset({text: ''});
      this.pendingStatusMedia.set(null);
      this.showStatusComposer.set(false);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner('error', e?.error?.error || e?.message || 'Gagal menerbitkan Status.');
    } finally {
      this.statusPosting.set(false);
    }
  }

  async onJoinChannel(): Promise<void> {
    if (this.joinChannelForm.invalid) return;
    this.channelBusy.set(true);
    try {
      await this.osnData.joinWaChannel(this.joinChannelForm.controls.invite.value.trim());
      this.joinChannelForm.reset({invite: ''});
      this.showChannelModal.set(null);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner('error', e?.error?.error || e?.message || 'Gagal mengikuti Saluran.');
    } finally {
      this.channelBusy.set(false);
    }
  }

  async onCreateChannel(): Promise<void> {
    if (this.createChannelForm.invalid) return;
    this.channelBusy.set(true);
    try {
      const v = this.createChannelForm.getRawValue();
      await this.osnData.createWaChannel({name: v.name.trim(), description: v.description.trim()});
      this.createChannelForm.reset({name: '', description: ''});
      this.showChannelModal.set(null);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner('error', e?.error?.error || e?.message || 'Gagal membuat Saluran.');
    } finally {
      this.channelBusy.set(false);
    }
  }

  async onSendChannelPost(): Promise<void> {
    const ch = this.activeChannel();
    if (!ch || this.channelPostForm.invalid) return;
    this.channelBusy.set(true);
    try {
      const text = this.channelPostForm.controls.text.value.trim();
      await this.osnData.sendWaChannelMessage({channelJid: ch.jid, text});
      this.channelPostForm.reset({text: ''});
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner('error', e?.error?.error || e?.message || 'Gagal mengirim postingan Saluran.');
    } finally {
      this.channelBusy.set(false);
    }
  }

  selectRealChat(jid: string): void {
    this.preserveAnchorOnPrepend = null;
    this.forceScrollBottomNext = true;
    this.osnData.waChatManuallyClosed.set(false);
    this.osnData.selectedWaJid.set(jid);
    this.mobileShowChat.set(true);
    this.scrollChatToBottomNow(true);
    void this.osnData.markRealWaChatRead(jid);
  }

  closeCurrentConversation(): void {
    this.osnData.closeOpenConversation();
    this.mobileShowChat.set(false);
    this.pendingMedia.set(null);
    this.botError.set(null);
    if (typeof document !== 'undefined') {
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && typeof activeEl.blur === 'function') {
        activeEl.blur();
      }
    }
  }

  onEscapeKey(event: Event): void {
    if (this.logoutAllConfirmOpen()) {
      event.preventDefault();
      this.logoutAllConfirmOpen.set(false);
      return;
    }
    if (this.unlinkConfirmTarget()) {
      event.preventDefault();
      this.unlinkConfirmTarget.set(null);
      return;
    }
    if (this.removeSessionConfirmTarget()) {
      event.preventDefault();
      this.removeSessionConfirmTarget.set(null);
      return;
    }
    if (this.showAddAccountForm() || this.renameSessionTarget()) {
      event.preventDefault();
      this.showAddAccountForm.set(false);
      this.renameSessionTarget.set(null);
      return;
    }
    if (this.labelEditorTarget()) {
      event.preventDefault();
      this.labelEditorTarget.set(null);
      return;
    }
    if (this.deleteConfirmTarget()) {
      event.preventDefault();
      this.deleteConfirmTarget.set(null);
      return;
    }
    if (this.lightboxMedia()) {
      event.preventDefault();
      this.lightboxMedia.set(null);
      return;
    }
    if (this.showBroadcastModal() || this.showNewChatForm() || this.showStatusComposer() || this.showChannelModal()) {
      event.preventDefault();
      this.showBroadcastModal.set(false);
      this.showNewChatForm.set(false);
      this.showStatusComposer.set(false);
      this.showChannelModal.set(null);
      return;
    }
    if (this.isConsoleUnlocked() && this.sidebarView() === 'status' && this.activeStatus()) {
      event.preventDefault();
      this.closeStatusOrChannel();
      return;
    }
    if (this.isConsoleUnlocked() && this.sidebarView() === 'channels' && this.activeChannel()) {
      event.preventDefault();
      this.closeStatusOrChannel();
      return;
    }
    if (this.isConsoleUnlocked() && this.hasOpenConversation()) {
      event.preventDefault();
      this.closeCurrentConversation();
    }
  }

  hasValidAvatar(jid: string, url: string | null): boolean {
    return Boolean(url && !this.failedAvatarJids().has(jid));
  }

  markAvatarFailed(jid: string): void {
    this.failedAvatarJids.update((prev) => {
      const next = new Set(prev);
      next.add(jid);
      return next;
    });
  }

  openLightbox(url: string, caption?: string): void {
    if (!url) return;
    this.lightboxMedia.set({url, caption});
  }

  onMediaImgError(event: Event, fallbackThumb?: string | null): void {
    const img = event.target as HTMLImageElement | null;
    if (!img) return;
    if (fallbackThumb && img.src !== fallbackThumb) {
      img.src = fallbackThumb;
    }
  }

  shouldShowMessageText(msg: RealWaMessageItem): boolean {
    const hasRenderedMediaPreview =
      ((msg.mediaType === 'image' || msg.mediaType === 'sticker') &&
        Boolean(msg.mediaUrl || msg.thumbnailDataUrl)) ||
      (msg.mediaType === 'video' && Boolean(msg.mediaUrl || msg.thumbnailDataUrl)) ||
      (msg.mediaType === 'audio' && Boolean(msg.mediaUrl)) ||
      (msg.mediaType === 'document' && Boolean(msg.mediaUrl));

    const txt = (msg.caption || msg.text || '').trim();
    if (!txt) return false;
    if (
      hasRenderedMediaPreview &&
      ['[Foto]', '[Video]', '[Stiker]', '[Audio / Voice Note]', '[Dokumen]'].includes(txt)
    ) {
      return false;
    }
    return true;
  }

  onMediaFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const file = inputEl?.files?.[0];
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      this.botError.set('Ukuran file media maksimal 14 MB.');
      if (inputEl) inputEl.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      this.pendingMedia.set({
        dataUrl,
        mimeType: file.type || 'application/octet-stream',
        fileName: file.name || 'lampiran',
        isVideo: file.type.startsWith('video/'),
      });
      this.botError.set(null);
    };
    reader.readAsDataURL(file);
    if (inputEl) inputEl.value = '';
  }

  getInitials(name: string): string {
    const parts = name.trim().split(' ').filter(Boolean);
    if (parts.length === 0) return 'OS';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  selectConversation(phone: string, bidang: OsnBidang): void {
    this.preserveAnchorOnPrepend = null;
    this.forceScrollBottomNext = true;
    this.osnData.waChatManuallyClosed.set(false);
    this.osnData.selectedPhone.set(phone);
    this.chatForm.controls.bidang.setValue(bidang);
    this.mobileShowChat.set(true);
    this.scrollChatToBottomNow(true);
  }

  getChatRowClass(isSelected: boolean, flagColor?: ChatFlagColor | null): string {
    if (flagColor === 'red') {
      return isSelected
        ? 'border-l-4 border-l-rose-600 bg-rose-100/90'
        : 'border-l-4 border-l-rose-500 bg-rose-50/90 hover:bg-rose-100/75';
    }
    if (flagColor === 'yellow') {
      return isSelected
        ? 'border-l-4 border-l-amber-500 bg-amber-100/90'
        : 'border-l-4 border-l-amber-400 bg-amber-50/90 hover:bg-amber-100/75';
    }
    return isSelected ? 'bg-[#F0F2F5]' : 'bg-white hover:bg-[#F5F6F6]';
  }

  async onSetChatFlag(
    targetId: string,
    color: ChatFlagColor,
    isRealWa: boolean,
  ): Promise<void> {
    await this.osnData.setChatAttentionFlag(targetId, color, isRealWa);
  }

  async onClearActiveChatFlag(): Promise<void> {
    if (this.isRealWaConnected()) {
      const chat = this.activeRealChat();
      if (chat) {
        await this.osnData.setChatAttentionFlag(chat.jid, 'none', true);
      }
      return;
    }
    const conv = this.activeConversation();
    if (conv) {
      await this.osnData.setChatAttentionFlag(conv.phoneNumber, 'none', false);
    }
  }

  async onReplyUnansweredChats(): Promise<void> {
    await this.osnData.triggerReplyUnansweredChats(5, false);
  }

  async onTogglePinChat(
    targetId: string,
    pinned: boolean,
    isRealWa: boolean,
  ): Promise<void> {
    await this.osnData.togglePinChat(targetId, pinned, isRealWa);
  }

  async onToggleArchiveChat(
    targetId: string,
    archived: boolean,
    isRealWa: boolean,
  ): Promise<void> {
    const ok = await this.osnData.toggleArchiveChat(targetId, archived, isRealWa);
    if (ok && archived) {
      if (isRealWa && this.osnData.selectedWaJid() === targetId) {
        const next = this.osnData.realWaState().chats.find((c) => !c.isArchived && c.jid !== targetId);
        this.osnData.selectedWaJid.set(next?.jid ?? null);
      } else if (!isRealWa && this.osnData.selectedPhone() === targetId) {
        const next = this.conversations().find((c) => !c.isArchived && c.phoneNumber !== targetId);
        this.osnData.selectedPhone.set(next?.phoneNumber ?? '');
      }
    }
  }

  requestDeleteChat(targetId: string, label: string, isRealWa: boolean): void {
    this.deleteConfirmTarget.set({id: targetId, label, isRealWa});
  }

  async confirmDeleteChat(): Promise<void> {
    const target = this.deleteConfirmTarget();
    this.deleteConfirmTarget.set(null);
    if (!target) return;
    await this.osnData.deleteChat(target.id, target.isRealWa);
  }

  async onTogglePinMessage(
    messageId: string | number,
    pinned: boolean,
    isRealWa: boolean,
  ): Promise<void> {
    const targetId = isRealWa
      ? this.activeRealChat()?.jid
      : this.activeConversation()?.phoneNumber;
    if (!targetId) return;
    await this.osnData.togglePinMessage(targetId, messageId, pinned, isRealWa);
  }

  getLabelColor(name: string): string {
    const found = this.osnData
      .labelsSnapshot()
      .definitions.find((d) => d.name === name);
    return found?.color || '#008069';
  }

  openLabelEditor(
    keyOrPhone: string,
    jid: string | undefined,
    title: string,
    currentLabels: string[],
  ): void {
    this.labelEditorTarget.set({keyOrPhone, jid, title});
    this.draftLabels.set([...currentLabels]);
    this.newLabelInput.set('');
  }

  toggleDraftLabel(name: string, checked: boolean): void {
    this.draftLabels.update((prev) =>
      checked ? Array.from(new Set([...prev, name])) : prev.filter((x) => x !== name),
    );
  }

  async onQuickCreateLabelInModal(): Promise<void> {
    const name = this.newLabelInput().trim();
    if (!name) return;
    await this.osnData.createCustomLabel({name, color: '#008069'});
    this.draftLabels.update((prev) => Array.from(new Set([...prev, name])));
    this.newLabelInput.set('');
  }

  async saveChatLabels(): Promise<void> {
    const target = this.labelEditorTarget();
    if (!target) return;
    const normDigits = target.keyOrPhone.replace(/\D+/g, '');
    const record = this.osnData
      .labelsSnapshot()
      .contacts.find(
        (c) =>
          c.key === target.keyOrPhone ||
          (normDigits && c.key.replace(/\D+/g, '') === normDigits) ||
          (target.jid && c.jid === target.jid),
      );
    const chosen = new Set(this.draftLabels());
    const autoLabels = record?.autoLabels ?? [];
    const suppressedAuto = autoLabels.filter((a) => !chosen.has(a));
    const manualLabels = Array.from(chosen).filter((l) => !autoLabels.includes(l));

    await this.osnData.assignContactLabels({
      keyOrPhone: record?.key || target.keyOrPhone,
      jid: target.jid ?? record?.jid ?? undefined,
      manualLabels,
      suppressedAutoLabels: suppressedAuto,
      namaSiswa: record?.namaSiswa,
    });
    this.labelEditorTarget.set(null);
  }

  async toggleAutoReply(): Promise<void> {
    const current = this.osnData.botConfig().autoReplyEnabled;
    await this.osnData.updateBotConfig({autoReplyEnabled: !current});
  }

  async onCreateNewChat(): Promise<void> {
    if (this.newChatForm.invalid) return;
    const val = this.newChatForm.getRawValue();
    this.osnData.waChatManuallyClosed.set(false);
    this.osnData.selectedPhone.set(val.phoneNumber.trim());
    this.chatForm.controls.bidang.setValue(val.bidang);
    this.showNewChatForm.set(false);
    this.mobileShowChat.set(true);
    await this.dispatchBotMessage('/bantuan', {
      participantName: val.participantName.trim(),
      school: val.school.trim(),
      phoneNumber: val.phoneNumber.trim(),
      bidang: val.bidang,
    });
    this.newChatForm.patchValue({participantName: ''});
  }

  async onQuickCommandClick(cmd: string): Promise<void> {
    if (cmd === '/tanya') {
      this.chatForm.controls.messageText.setValue('/tanya ');
      this.messageInput()?.nativeElement.focus();
      return;
    }
    const bidang = this.chatForm.controls.bidang.value;
    const finalCmd =
      cmd === '/soal' || cmd === '/materi' ? `${cmd} ${bidang}` : cmd;
    await this.dispatchBotMessage(finalCmd);
  }

  async onSendMessage(): Promise<void> {
    const text = this.chatForm.controls.messageText.value.trim();
    const media = this.pendingMedia();
    if (!text && !media) return;
    this.chatForm.controls.messageText.setValue('');

    if (this.isRealWaConnected()) {
      const chat = this.activeRealChat();
      if (!chat) return;
      this.sending.set(true);
      this.botError.set(null);
      try {
        if (media) {
          this.pendingMedia.set(null);
          await this.osnData.sendRealWaMedia({
            jid: chat.jid,
            dataUrl: media.dataUrl,
            fileName: media.fileName,
            caption: text || undefined,
          });
        } else {
          await this.osnData.sendRealWaMessage(chat.jid, text);
        }
      } catch (err: unknown) {
        const e = err as {error?: {error?: string}; message?: string};
        this.botError.set(
          e?.error?.error || e?.message || 'Gagal mengirim pesan WhatsApp.',
        );
      } finally {
        this.sending.set(false);
      }
      return;
    }

    if (text) {
      await this.dispatchBotMessage(text);
    }
  }

  async onSendBroadcast(): Promise<void> {
    if (this.broadcastForm.invalid) return;
    this.broadcasting.set(true);
    try {
      const val = this.broadcastForm.getRawValue();
      await this.osnData.sendBotBroadcast({
        title: val.title,
        messageText: val.messageText,
        bidang: this.chatForm.controls.bidang.value,
      });
      this.showBroadcastModal.set(false);
    } finally {
      this.broadcasting.set(false);
    }
  }

  private async dispatchBotMessage(
    messageText: string,
    override?: {
      participantName: string;
      school: string;
      phoneNumber: string;
      bidang: OsnBidang;
    },
  ): Promise<void> {
    this.sending.set(true);
    this.botError.set(null);
    const active = this.activeConversation();
    try {
      await this.osnData.sendBotMessage({
        bidang: override?.bidang ?? this.chatForm.controls.bidang.value,
        messageText,
        participantName:
          override?.participantName ??
          active?.participantName ??
          this.firebase.user()?.displayName ??
          'Peserta OSN',
        school: override?.school ?? active?.school ?? 'SMA Negeri 1 Yogyakarta',
        phoneNumber:
          override?.phoneNumber ?? active?.phoneNumber ?? this.osnData.selectedPhone(),
        mode: override ? 'participant' : this.composerMode(),
      });
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.botError.set(
        e?.error?.error ||
          e?.message ||
          'Gagal memproses pesan bot. Periksa koneksi atau konfigurasi AI.',
      );
    } finally {
      this.sending.set(false);
    }
  }
}
