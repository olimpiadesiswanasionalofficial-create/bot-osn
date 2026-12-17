import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {LegacyFollowUpContact, LegacyFollowUpStatus} from '../core/osn-models';
import {OsnData} from '../services/osn-data';

type StatusFilter = 'all' | 'pending' | 'sent' | 'registered' | 'complaint_admin' | 'paused';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-legacy-followup-view',
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div class="space-y-5 pb-10">
      <!-- Header & Primary Actions -->
      <section class="rounded-xl border border-[#E9EDEF] bg-white p-5 shadow-xs">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2.5">
              <h2 class="text-lg font-semibold tracking-tight text-[#111B21]">
                Follow-Up Lead Lama
              </h2>
              @if (snapshot()?.config?.enabled) {
                <span class="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                  BERJALAN AMAN
                </span>
              } @else {
                <span class="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                  STANDBY AMAN
                </span>
              }
            </div>
            <p class="mt-1 text-xs text-[#667781]">
              Database peserta season sebelumnya dengan penamaan kontak otomatis
              <span class="font-mono font-semibold text-[#111B21]">FU OSN DATA 001</span>, label
              <span class="font-semibold text-[#111B21]">LEAD LAMA BUTUH FU</span>, caption unik Naura setiap kontak,
              dan gambar promosi bergantian anti-spam.
            </p>
            @if (snapshot()?.config?.lastRunSummary) {
              <p class="mt-2 text-xs text-[#54656F]">
                {{ snapshot()?.config?.lastRunSummary }}
              </p>
            }
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="openPreviewModal()"
              [disabled]="previewLoading()"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D7DB] bg-white px-3.5 text-xs font-medium text-[#111B21] transition-colors hover:bg-[#F0F2F5] disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">preview</mat-icon>
              <span>Pratinjau Pesan Unik</span>
            </button>

            <button
              type="button"
              (click)="syncContactsBatch()"
              [disabled]="osnData.legacyFollowUpBusy()"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D7DB] bg-white px-3.5 text-xs font-medium text-[#111B21] transition-colors hover:bg-[#F0F2F5] disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">contacts</mat-icon>
              <span>Simpan Kontak WA (25 Batch)</span>
            </button>

            <label
              class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#D1D7DB] bg-white px-3.5 text-xs font-medium text-[#111B21] transition-colors hover:bg-[#F0F2F5]"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">upload_file</mat-icon>
              <span>Import PDF / Excel</span>
              <input
                type="file"
                accept=".pdf,.xlsx,.xls,.csv,.txt"
                class="hidden"
                (change)="onImportDatabaseFile($event)"
              />
            </label>

            @if (snapshot()?.config?.enabled) {
              <button
                type="button"
                (click)="osnData.toggleLegacyFollowUp(false)"
                [disabled]="osnData.legacyFollowUpBusy()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-amber-700 disabled:opacity-60"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">pause</mat-icon>
                <span>Jeda Follow-Up</span>
              </button>
            } @else {
              <button
                type="button"
                (click)="osnData.toggleLegacyFollowUp(true)"
                [disabled]="osnData.legacyFollowUpBusy()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008069] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#075E54] disabled:opacity-60"
              >
                <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">play_arrow</mat-icon>
                <span>Mulai Follow-Up Aman</span>
              </button>
            }
          </div>
        </div>
      </section>

      <!-- 4-Column KPI Strip -->
      <section class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Total Database Lama
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-[#111B21]">
            {{ snapshot()?.stats?.totalContacts ?? 0 }}
          </p>
          <p class="mt-1 text-xs text-[#667781] tabular-nums">
            {{ snapshot()?.stats?.syncedToWaCount ?? 0 }} tersimpan ke WA (FU OSN DATA)
          </p>
        </div>

        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Menunggu Follow-Up
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
            {{ snapshot()?.stats?.pendingCount ?? 0 }}
          </p>
          <p class="mt-1 text-xs text-[#667781] tabular-nums">
            Estimasi selesai ~{{ snapshot()?.stats?.estimatedDaysRemaining ?? 0 }} hari aman
          </p>
        </div>

        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Kuota Aman Hari Ini
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-[#008069]">
            {{ snapshot()?.config?.sentTodayCount ?? 0 }}
            <span class="text-sm font-medium text-[#667781]">
              / {{ snapshot()?.config?.dailyLimit ?? 35 }}
            </span>
          </p>
          <p class="mt-1 text-xs text-[#667781] tabular-nums">
            Total terkirim: {{ snapshot()?.stats?.sentCount ?? 0 }} peserta
          </p>
        </div>

        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Konversi & Eskalasi Admin
          </p>
          <div class="mt-1.5 flex items-baseline gap-3 tabular-nums">
            <span class="text-2xl font-bold text-emerald-700">
              {{ snapshot()?.stats?.registeredCount ?? 0 }}
            </span>
            <span class="text-xs font-medium text-emerald-700">Daftar</span>
            <span class="text-lg font-bold text-rose-600">
              {{ snapshot()?.stats?.complaintAdminCount ?? 0 }}
            </span>
            <span class="text-xs font-medium text-rose-600">Admin</span>
          </div>
          <p class="mt-1 text-xs text-[#667781]">
            Otomatis ganti kontak & label saat daftar/komplain
          </p>
        </div>
      </section>

      <!-- Two-Column Management: Promo Images Gallery + Anti-Ban Rules -->
      <section class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- Rotating Promo Images Gallery -->
        <div class="rounded-xl border border-[#E9EDEF] bg-white p-5 shadow-xs lg:col-span-5 flex flex-col">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-semibold text-[#111B21]">
                  Galeri Gambar Promosi Bergantian
                </h3>
                @if (images().length > 0) {
                  <span class="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 tabular-nums">
                    {{ snapshot()?.stats?.activeImagesCount ?? 0 }}/{{ images().length }} aktif
                  </span>
                }
              </div>
              <p class="mt-0.5 text-xs text-[#667781]">
                Setiap follow-up otomatis memakai gambar berbeda secara bergantian (#1 → #2 → #3) beserta caption unik.
              </p>
            </div>
            <label
              class="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#008069] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#075E54]"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">add_photo_alternate</mat-icon>
              <span>Unggah</span>
              <input
                type="file"
                accept="image/*"
                multiple
                class="hidden"
                (change)="onUploadPromoImages($event)"
              />
            </label>
          </div>

          @if (images().length === 0) {
            <div class="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#D1D7DB] bg-[#F7F8FA] p-6 text-center">
              <mat-icon class="!text-[32px] !w-[32px] !h-[32px] text-[#8696A0]">collections</mat-icon>
              <p class="mt-2 text-xs font-semibold text-[#111B21]">
                Belum ada gambar promosi yang diunggah
              </p>
              <p class="mt-1 max-w-xs text-[11px] leading-relaxed text-[#667781]">
                Unggah 2–5 poster/flyer OSN season bulan ini agar sistem dapat merotasi gambar di setiap pengiriman follow-up untuk mencegah deteksi spam.
              </p>
            </div>
          } @else {
            <div class="mt-4 max-h-[360px] overflow-y-auto pr-1">
              <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                @for (img of images(); track img.id; let idx = $index) {
                  <div
                    class="flex flex-col overflow-hidden rounded-lg border bg-white transition-colors"
                    [class]="img.enabled ? 'border-[#D1D7DB]' : 'border-[#E9EDEF] opacity-60'"
                  >
                    <div class="relative aspect-square w-full shrink-0 bg-[#F0F2F5]">
                      <img
                        [src]="img.dataUrl"
                        [alt]="img.name"
                        loading="lazy"
                        referrerpolicy="no-referrer"
                        class="h-full w-full object-cover"
                      />
                      <span class="absolute left-1.5 top-1.5 rounded bg-slate-900/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        #{{ idx + 1 }}
                      </span>
                    </div>
                    <div class="p-2">
                      <p class="truncate text-[11px] font-medium text-[#111B21]" [title]="img.name">
                        {{ img.name }}
                      </p>
                      <p class="mt-0.5 text-[10px] text-[#667781] tabular-nums">
                        Dipakai {{ img.usedCount }}x
                      </p>
                      <div class="mt-1.5 flex items-center justify-between gap-1">
                        <button
                          type="button"
                          (click)="osnData.toggleLegacyFollowUpImage(img.id)"
                          [attr.aria-label]="(img.enabled ? 'Nonaktifkan ' : 'Aktifkan ') + img.name"
                          class="rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors"
                          [class]="
                            img.enabled
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          "
                        >
                          {{ img.enabled ? 'Aktif' : 'Nonaktif' }}
                        </button>
                        <button
                          type="button"
                          (click)="osnData.deleteLegacyFollowUpImage(img.id)"
                          [attr.aria-label]="'Hapus gambar ' + img.name"
                          class="inline-flex h-6 w-6 items-center justify-center rounded text-[#667781] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete</mat-icon>
                        </button>
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>

        <!-- Anti-Ban Multi-Day Schedule Form -->
        <div class="rounded-xl border border-[#E9EDEF] bg-white p-5 shadow-xs lg:col-span-7">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="text-sm font-semibold text-[#111B21]">
                Perlindungan Akun & Jadwal Bertahap Multi-Hari
              </h3>
              <p class="mt-0.5 text-xs text-[#667781]">
                Pengiriman satu per satu dengan jeda acak, istirahat batch, simulasi mengetik, dan kuota harian aman agar nomor WhatsApp bebas suspend.
              </p>
            </div>
          </div>

          <form
            [formGroup]="configForm"
            (ngSubmit)="saveConfig()"
            class="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div class="sm:col-span-2 lg:col-span-3">
              <label for="lfu-season" class="block text-xs font-medium text-[#54656F]">
                Penawaran Season Bulan Ini
              </label>
              <input
                id="lfu-season"
                type="text"
                formControlName="seasonLabel"
                placeholder="Season Bulan Ini"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-daily" class="block text-xs font-medium text-[#54656F]">
                Batas Aman / Hari (5–80)
              </label>
              <input
                id="lfu-daily"
                type="number"
                min="5"
                max="80"
                formControlName="dailyLimit"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-min-delay" class="block text-xs font-medium text-[#54656F]">
                Jeda Acak Min (detik)
              </label>
              <input
                id="lfu-min-delay"
                type="number"
                min="60"
                max="1800"
                formControlName="minDelaySeconds"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-max-delay" class="block text-xs font-medium text-[#54656F]">
                Jeda Acak Maks (detik)
              </label>
              <input
                id="lfu-max-delay"
                type="number"
                min="90"
                max="3600"
                formControlName="maxDelaySeconds"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-start" class="block text-xs font-medium text-[#54656F]">
                Jam Aktif Mulai (WIB)
              </label>
              <input
                id="lfu-start"
                type="time"
                formControlName="activeHoursStart"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-end" class="block text-xs font-medium text-[#54656F]">
                Jam Aktif Selesai (WIB)
              </label>
              <input
                id="lfu-end"
                type="time"
                formControlName="activeHoursEnd"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-rest-after" class="block text-xs font-medium text-[#54656F]">
                Istirahat Setelah (pesan)
              </label>
              <input
                id="lfu-rest-after"
                type="number"
                min="3"
                max="30"
                formControlName="restAfterCount"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="lfu-rest-mins" class="block text-xs font-medium text-[#54656F]">
                Durasi Istirahat (menit)
              </label>
              <input
                id="lfu-rest-mins"
                type="number"
                min="5"
                max="90"
                formControlName="restMinutes"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs tabular-nums text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2 flex flex-col justify-center gap-2 pt-1">
              <label class="inline-flex items-center gap-2 text-xs text-[#111B21]">
                <input
                  type="checkbox"
                  formControlName="useAiUniqueRewrite"
                  class="h-4 w-4 rounded border-[#D1D7DB] accent-[#008069]"
                />
                <span>Tulis ulang caption unik otomatis via AI (Naura)</span>
              </label>
              <label class="inline-flex items-center gap-2 text-xs text-[#111B21]">
                <input
                  type="checkbox"
                  formControlName="respectActiveHours"
                  class="h-4 w-4 rounded border-[#D1D7DB] accent-[#008069]"
                />
                <span>Kirim hanya pada jam aktif WIB (hindari jam malam)</span>
              </label>
              <label class="inline-flex items-center gap-2 text-xs text-[#111B21]">
                <input
                  type="checkbox"
                  formControlName="requirePromoImage"
                  class="h-4 w-4 rounded border-[#D1D7DB] accent-[#008069]"
                />
                <span>Wajib ada gambar promosi aktif sebelum mengirim</span>
              </label>
            </div>

            <div class="sm:col-span-2 lg:col-span-3 flex items-center justify-between border-t border-[#E9EDEF] pt-3">
              <p class="text-[11px] text-[#667781]">
                Auto-jeda jika terjadi 3 kegagalan berturut-turut demi menjaga reputasi akun WA.
              </p>
              <button
                type="submit"
                [disabled]="osnData.legacyFollowUpBusy()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008069] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#075E54] disabled:opacity-60"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                <span>Simpan Pengaturan</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      <!-- Paginated Legacy Contacts Table -->
      <section class="rounded-xl border border-[#E9EDEF] bg-white shadow-xs">
        <div class="flex flex-col gap-3 border-b border-[#E9EDEF] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-wrap items-center gap-1.5">
            @for (tab of statusTabs; track tab.id) {
              <button
                type="button"
                (click)="setStatusFilter(tab.id)"
                class="rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                [class]="
                  statusFilter() === tab.id
                    ? 'bg-[#D9FDD3] text-[#008069]'
                    : 'text-[#54656F] hover:bg-[#F0F2F5]'
                "
              >
                {{ tab.label }}
              </button>
            }
          </div>

          <div class="relative w-full sm:w-72">
            <mat-icon class="pointer-events-none absolute left-2.5 top-2 !text-[17px] !w-[17px] !h-[17px] text-[#8696A0]">
              search
            </mat-icon>
            <input
              type="search"
              [formControl]="searchControl"
              placeholder="Cari FU OSN DATA, nama anak, sekolah, WA..."
              aria-label="Cari peserta database lama"
              class="h-9 w-full rounded-lg border border-[#D1D7DB] bg-white pl-8 pr-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
            />
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-[#E9EDEF] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wide text-[#54656F]">
                <th class="px-4 py-2.5">Kode / Nama Kontak</th>
                <th class="px-4 py-2.5">Ananda & Sekolah</th>
                <th class="px-4 py-2.5">No. WhatsApp</th>
                <th class="px-4 py-2.5">Mapel & Kota</th>
                <th class="px-4 py-2.5">Label Sistem</th>
                <th class="px-4 py-2.5">Status FU</th>
                <th class="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E9EDEF]">
              @for (c of pagedContacts(); track c.id) {
                <tr class="hover:bg-[#F7F8FA]/80">
                  <td class="px-4 py-3 align-top">
                    <p class="font-mono text-xs font-semibold text-[#111B21]">
                      {{ c.contactSavedName }}
                    </p>
                    <p class="mt-0.5 text-[11px] text-[#667781]">
                      {{ c.contactSyncedToWa ? 'Tersimpan di WA' : 'Siap simpan sebelum FU' }}
                    </p>
                  </td>
                  <td class="px-4 py-3 align-top">
                    <p class="font-medium text-[#111B21]">{{ c.namaAnak }}</p>
                    <p class="mt-0.5 text-[11px] text-[#667781]">
                      {{ c.sekolah }}
                      @if (c.childrenNames.length > 1) {
                        <span> · +{{ c.childrenNames.length - 1 }} anak lain</span>
                      }
                    </p>
                  </td>
                  <td class="px-4 py-3 align-top font-mono tabular-nums text-[#111B21]">
                    {{ c.displayPhone }}
                  </td>
                  <td class="px-4 py-3 align-top">
                    <p class="text-[#111B21]">{{ c.mapel }}</p>
                    <p class="mt-0.5 text-[11px] text-[#667781]">{{ c.kota }}</p>
                  </td>
                  <td class="px-4 py-3 align-top">
                    <div class="flex flex-wrap gap-1">
                      @for (lbl of c.labels.slice(0, 3); track lbl) {
                        <span
                          class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          [class]="labelBadgeClass(lbl)"
                        >
                          {{ lbl }}
                        </span>
                      }
                    </div>
                  </td>
                  <td class="px-4 py-3 align-top">
                    <span
                      class="inline-flex rounded px-2 py-0.5 text-[11px] font-semibold"
                      [class]="statusBadgeClass(c.status)"
                    >
                      {{ statusLabel(c.status) }}
                    </span>
                    @if (c.complaintReason) {
                      <p class="mt-1 max-w-[180px] truncate text-[10px] text-rose-700" [title]="c.complaintReason">
                        {{ c.complaintReason }}
                      </p>
                    }
                  </td>
                  <td class="px-4 py-3 align-top text-right">
                    <div class="inline-flex items-center gap-1">
                      <button
                        type="button"
                        (click)="openPreviewModal(c.id)"
                        [attr.aria-label]="'Pratinjau pesan unik untuk ' + c.contactCode"
                        class="inline-flex h-7 items-center gap-1 rounded border border-[#D1D7DB] bg-white px-2 text-[11px] font-medium text-[#111B21] hover:bg-[#F0F2F5]"
                      >
                        <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">visibility</mat-icon>
                        <span>Pratinjau</span>
                      </button>
                      @if (c.status === 'pending') {
                        <button
                          type="button"
                          (click)="setContactStatus(c.id, 'paused')"
                          [attr.aria-label]="'Jeda follow-up ' + c.contactCode"
                          class="inline-flex h-7 items-center rounded border border-[#D1D7DB] bg-white px-2 text-[11px] font-medium text-[#54656F] hover:bg-[#F0F2F5]"
                        >
                          Jeda
                        </button>
                      } @else if (c.status === 'paused' || c.status === 'failed' || c.status === 'skipped') {
                        <button
                          type="button"
                          (click)="setContactStatus(c.id, 'pending')"
                          [attr.aria-label]="'Lanjutkan follow-up ' + c.contactCode"
                          class="inline-flex h-7 items-center rounded border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          Lanjut
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="px-4 py-10 text-center text-xs text-[#667781]">
                    Tidak ada kontak database lama yang cocok dengan filter pencarian.
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Pagination Bar -->
        <div class="flex flex-col items-center justify-between gap-2 border-t border-[#E9EDEF] px-4 py-3 text-xs text-[#667781] sm:flex-row">
          <p class="tabular-nums">
            Menampilkan {{ pageStart() }}–{{ pageEnd() }} dari {{ filteredContacts().length }} kontak
          </p>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              (click)="prevPage()"
              [disabled]="currentPage() <= 1"
              class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#111B21] hover:bg-[#F0F2F5] disabled:opacity-40"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chevron_left</mat-icon>
              <span>Sebelumnya</span>
            </button>
            <span class="px-2 font-mono text-xs tabular-nums text-[#111B21]">
              {{ currentPage() }} / {{ totalPages() }}
            </span>
            <button
              type="button"
              (click)="nextPage()"
              [disabled]="currentPage() >= totalPages()"
              class="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs font-medium text-[#111B21] hover:bg-[#F0F2F5] disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">chevron_right</mat-icon>
            </button>
          </div>
        </div>
      </section>

      <!-- Recent Activity Logs -->
      @if ((snapshot()?.logs?.length ?? 0) > 0) {
        <section class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <h3 class="text-sm font-semibold text-[#111B21]">Riwayat Follow-Up & Eskalasi Terbaru</h3>
          <div class="mt-3 divide-y divide-[#E9EDEF]">
            @for (log of (snapshot()?.logs ?? []).slice(0, 10); track log.id) {
              <div class="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0">
                  <span class="font-mono font-semibold text-[#111B21]">{{ log.contactCode }}</span>
                  <span class="mx-1.5 text-[#8696A0]">·</span>
                  <span class="text-[#111B21]">{{ log.namaAnak }}</span>
                  <span class="mx-1.5 text-[#8696A0]">·</span>
                  <span class="text-[#667781]">{{ log.detail }}</span>
                </div>
                <span class="shrink-0 font-mono text-[11px] text-[#667781]">
                  {{ formatTime(log.timestamp) }}
                </span>
              </div>
            }
          </div>
        </section>
      }
    </div>

    <!-- Unique Caption & Rotating Image Preview Modal -->
    @if (previewOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Pratinjau Pesan Follow-Up Unik"
      >
        <div class="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#D1D7DB] bg-white shadow-xl">
          <div class="flex items-center justify-between border-b border-[#E9EDEF] px-5 py-3.5">
            <div>
              <h3 class="text-sm font-semibold text-[#111B21]">
                Pratinjau Pesan Follow-Up Unik (Naura)
              </h3>
              @if (previewData()?.contact; as c) {
                <p class="mt-0.5 text-xs text-[#667781]">
                  Target: <span class="font-mono font-semibold text-[#111B21]">{{ c.contactCode }}</span>
                  · {{ c.namaAnak }} ({{ c.displayPhone }})
                </p>
              }
            </div>
            <button
              type="button"
              aria-label="Tutup pratinjau pesan"
              (click)="closePreviewModal()"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#54656F] hover:bg-[#F0F2F5]"
            >
              <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">close</mat-icon>
            </button>
          </div>

          <div class="flex-1 overflow-y-auto bg-[#EFEAE2] p-5">
            @if (previewLoading()) {
              <div class="py-12 text-center text-xs text-[#54656F]">
                Menyusun variasi bahasa unik untuk peserta ini...
              </div>
            } @else if (previewData(); as pv) {
              <div class="mx-auto max-w-md rounded-xl bg-[#D9FDD3] p-3 shadow-xs">
                @if (pv.image) {
                  <div class="mb-2.5 overflow-hidden rounded-lg bg-[#F7F8FA]">
                    <img
                      [src]="pv.image.dataUrl"
                      [alt]="pv.image.name"
                      referrerpolicy="no-referrer"
                      class="max-h-72 w-full bg-[#F7F8FA] object-contain"
                    />
                    <div class="bg-slate-900/75 px-2.5 py-1 text-[10px] font-medium text-white">
                      Gambar Rotasi: {{ pv.image.name }} ({{ pv.totalActiveImages }} gambar aktif)
                    </div>
                  </div>
                } @else {
                  <div class="mb-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                    Belum ada gambar promosi aktif. Unggah poster OSN di Galeri Gambar agar pesan terkirim dengan gambar bergantian + caption ini.
                  </div>
                }
                <p class="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#111B21]">{{ pv.caption }}</p>
                <div class="mt-2 flex items-center justify-between text-[10px] text-[#54656F]">
                  <span>{{ pv.usedAi ? 'Variasi Unik AI (Naura)' : 'Variasi Unik Anti-Duplikasi' }}</span>
                  <span>Dry-run · Tidak dikirim ke WA</span>
                </div>
              </div>
            }
          </div>

          <div class="flex items-center justify-between border-t border-[#E9EDEF] bg-white px-5 py-3">
            <button
              type="button"
              (click)="regeneratePreview()"
              [disabled]="previewLoading()"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#D1D7DB] bg-white px-3.5 text-xs font-medium text-[#111B21] hover:bg-[#F0F2F5] disabled:opacity-60"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">autorenew</mat-icon>
              <span>Buat Variasi Lain</span>
            </button>
            <button
              type="button"
              (click)="closePreviewModal()"
              class="inline-flex h-9 items-center rounded-lg bg-[#008069] px-4 text-xs font-semibold text-white hover:bg-[#075E54]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class LegacyFollowupView {
  readonly osnData = inject(OsnData);

  readonly snapshot = this.osnData.legacyFollowUpSnapshot;
  readonly images = computed(() => this.snapshot()?.images ?? []);
  readonly statusFilter = signal<StatusFilter>('all');
  readonly searchControl = new FormControl('', {nonNullable: true});
  readonly searchQuery = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = 25;

  readonly previewOpen = signal(false);
  readonly previewLoading = signal(false);
  readonly previewContactId = signal<string | undefined>(undefined);
  readonly previewOffset = signal(0);
  readonly previewData = signal<{
    contact: LegacyFollowUpContact | null;
    caption: string;
    usedAi: boolean;
    image: {id: string; name: string; mimeType: string; dataUrl: string} | null;
    totalActiveImages: number;
  } | null>(null);

  readonly statusTabs: {id: StatusFilter; label: string}[] = [
    {id: 'all', label: 'Semua'},
    {id: 'pending', label: 'Menunggu FU'},
    {id: 'sent', label: 'Terkirim'},
    {id: 'registered', label: 'Sudah Daftar'},
    {id: 'complaint_admin', label: 'Komplain Admin'},
    {id: 'paused', label: 'Dijeda'},
  ];

  readonly configForm = new FormGroup({
    seasonLabel: new FormControl('Season Bulan Ini', {nonNullable: true}),
    dailyLimit: new FormControl(35, {nonNullable: true}),
    minDelaySeconds: new FormControl(180, {nonNullable: true}),
    maxDelaySeconds: new FormControl(420, {nonNullable: true}),
    activeHoursStart: new FormControl('08:00', {nonNullable: true}),
    activeHoursEnd: new FormControl('20:30', {nonNullable: true}),
    restAfterCount: new FormControl(10, {nonNullable: true}),
    restMinutes: new FormControl(20, {nonNullable: true}),
    useAiUniqueRewrite: new FormControl(true, {nonNullable: true}),
    respectActiveHours: new FormControl(true, {nonNullable: true}),
    requirePromoImage: new FormControl(false, {nonNullable: true}),
  });

  private formHydrated = false;

  readonly filteredContacts = computed(() => {
    const contacts = this.snapshot()?.contacts ?? [];
    const status = this.statusFilter();
    const q = this.searchQuery().trim().toLowerCase();

    return contacts.filter((c) => {
      if (status !== 'all') {
        if (status === 'paused') {
          if (c.status !== 'paused' && c.status !== 'skipped' && c.status !== 'failed') {
            return false;
          }
        } else if (c.status !== status) {
          return false;
        }
      }
      if (!q) return true;
      const hay = `${c.contactCode} ${c.contactSavedName} ${c.namaAnak} ${c.namaWali} ${c.sekolah} ${c.displayPhone} ${c.mapel} ${c.kota}`.toLowerCase();
      return hay.includes(q);
    });
  });

  readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredContacts().length / this.pageSize)),
  );

  readonly pagedContacts = computed(() => {
    const page = Math.min(this.currentPage(), this.totalPages());
    const start = (page - 1) * this.pageSize;
    return this.filteredContacts().slice(start, start + this.pageSize);
  });

  readonly pageStart = computed(() => {
    if (this.filteredContacts().length === 0) return 0;
    return (Math.min(this.currentPage(), this.totalPages()) - 1) * this.pageSize + 1;
  });

  readonly pageEnd = computed(() => {
    const total = this.filteredContacts().length;
    if (total === 0) return 0;
    return Math.min(total, Math.min(this.currentPage(), this.totalPages()) * this.pageSize);
  });

  constructor() {
    this.searchControl.valueChanges.subscribe((val) => {
      this.searchQuery.set(val);
      this.currentPage.set(1);
    });

    effect(() => {
      const cfg = this.snapshot()?.config;
      if (cfg && !this.formHydrated) {
        this.formHydrated = true;
        this.configForm.patchValue({
          seasonLabel: cfg.seasonLabel,
          dailyLimit: cfg.dailyLimit,
          minDelaySeconds: cfg.minDelaySeconds,
          maxDelaySeconds: cfg.maxDelaySeconds,
          activeHoursStart: cfg.activeHoursStart,
          activeHoursEnd: cfg.activeHoursEnd,
          restAfterCount: cfg.restAfterCount,
          restMinutes: cfg.restMinutes,
          useAiUniqueRewrite: cfg.useAiUniqueRewrite,
          respectActiveHours: cfg.respectActiveHours,
          requirePromoImage: cfg.requirePromoImage,
        });
      }
    });
  }

  setStatusFilter(status: StatusFilter): void {
    this.statusFilter.set(status);
    this.currentPage.set(1);
  }

  prevPage(): void {
    this.currentPage.update((p) => Math.max(1, p - 1));
  }

  nextPage(): void {
    this.currentPage.update((p) => Math.min(this.totalPages(), p + 1));
  }

  async saveConfig(): Promise<void> {
    const v = this.configForm.getRawValue();
    await this.osnData.updateLegacyFollowUpConfig({
      seasonLabel: v.seasonLabel,
      dailyLimit: Number(v.dailyLimit),
      minDelaySeconds: Number(v.minDelaySeconds),
      maxDelaySeconds: Number(v.maxDelaySeconds),
      activeHoursStart: v.activeHoursStart,
      activeHoursEnd: v.activeHoursEnd,
      restAfterCount: Number(v.restAfterCount),
      restMinutes: Number(v.restMinutes),
      useAiUniqueRewrite: v.useAiUniqueRewrite,
      respectActiveHours: v.respectActiveHours,
      requirePromoImage: v.requirePromoImage,
    });
  }

  async syncContactsBatch(): Promise<void> {
    await this.osnData.syncLegacyContactsBatch(25);
  }

  async onUploadPromoImages(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;

    const uploaded: {name: string; mimeType: string; dataUrl: string}[] = [];
    for (const file of files.slice(0, 10)) {
      const dataUrl = await this.readFileAsDataUrl(file);
      if (dataUrl.startsWith('data:image/')) {
        uploaded.push({
          name: file.name,
          mimeType: file.type || 'image/jpeg',
          dataUrl,
        });
      }
    }
    input.value = '';
    if (uploaded.length > 0) {
      await this.osnData.uploadLegacyFollowUpImages(uploaded);
    }
  }

  async onImportDatabaseFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const dataUrl = await this.readFileAsDataUrl(file);
    input.value = '';
    await this.osnData.importLegacyFollowUpFile({
      fileName: file.name,
      dataBase64: dataUrl,
    });
  }

  async openPreviewModal(contactId?: string): Promise<void> {
    this.previewOpen.set(true);
    this.previewContactId.set(contactId);
    this.previewOffset.set(0);
    await this.fetchPreview();
  }

  async regeneratePreview(): Promise<void> {
    this.previewOffset.update((n) => n + 1);
    await this.fetchPreview();
  }

  closePreviewModal(): void {
    this.previewOpen.set(false);
  }

  private async fetchPreview(): Promise<void> {
    this.previewLoading.set(true);
    try {
      const data = await this.osnData.previewLegacyFollowUpMessage(
        this.previewContactId(),
        this.previewOffset(),
      );
      this.previewData.set(data);
    } finally {
      this.previewLoading.set(false);
    }
  }

  async setContactStatus(id: string, status: LegacyFollowUpStatus): Promise<void> {
    await this.osnData.updateLegacyFollowUpContactStatus(id, status);
  }

  statusLabel(status: LegacyFollowUpStatus): string {
    switch (status) {
      case 'pending':
        return 'Menunggu FU';
      case 'sent':
        return 'Terkirim';
      case 'registered':
        return 'Sudah Daftar';
      case 'complaint_admin':
        return 'Komplain Admin';
      case 'paused':
        return 'Dijeda';
      case 'skipped':
        return 'Dilewati';
      case 'failed':
        return 'Gagal';
    }
  }

  statusBadgeClass(status: LegacyFollowUpStatus): string {
    switch (status) {
      case 'pending':
        return 'bg-amber-50 text-amber-800 border border-amber-200';
      case 'sent':
        return 'bg-sky-50 text-sky-700 border border-sky-200';
      case 'registered':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
      case 'complaint_admin':
        return 'bg-rose-50 text-rose-700 border border-rose-200';
      case 'failed':
        return 'bg-rose-50 text-rose-700 border border-rose-200';
      default:
        return 'bg-slate-100 text-slate-700 border border-slate-200';
    }
  }

  labelBadgeClass(label: string): string {
    if (label === 'BUTUH PENANGANAN ADMIN') {
      return 'bg-rose-100 text-rose-800';
    }
    if (label === 'LEAD LAMA BUTUH FU') {
      return 'bg-amber-100 text-amber-800';
    }
    if (label === 'Sudah Daftar') {
      return 'bg-emerald-100 text-emerald-800';
    }
    if (label === 'DAFTAR MANUAL WA') {
      return 'bg-indigo-100 text-indigo-800';
    }
    return 'bg-slate-100 text-slate-700';
  }

  formatTime(iso: string): string {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '-';
    return new Date(ms).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
}
