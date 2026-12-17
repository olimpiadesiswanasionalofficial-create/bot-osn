import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import type {
  ManualWaRegistrationRecord,
  ManualWaRegistrationStatus,
} from '../core/osn-models';
import {OsnData} from '../services/osn-data';

type ManualStatusFilter = 'all' | ManualWaRegistrationStatus;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-manual-registrations-view',
  imports: [ReactiveFormsModule, MatIconModule],
  template: `
    <div class="space-y-5 pb-10">
      <!-- Top Header & Export Bar -->
      <section class="rounded-xl border border-[#E9EDEF] bg-white p-5 shadow-xs">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 class="text-lg font-semibold tracking-tight text-[#111B21]">
              List Data Pendaftaran Manual WA
            </h2>
            <p class="mt-1 text-xs text-[#667781]">
              Semua lead yang mengirim format pendaftaran manual melalui WhatsApp otomatis dicatat di tabel ini,
              diberi label <span class="font-semibold text-[#111B21]">DAFTAR MANUAL WA</span>, dan siap diekspor ke Excel atau PDF.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/api/manual-registrations/export.xlsx"
              download="daftar-manual-wa-osn-2026.xlsx"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">table_view</mat-icon>
              <span>Export Excel (.xlsx)</span>
            </a>

            <a
              href="/api/manual-registrations/export.pdf"
              download="daftar-manual-wa-osn-2026.pdf"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100"
            >
              <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">picture_as_pdf</mat-icon>
              <span>Export PDF (.pdf)</span>
            </a>

            <button
              type="button"
              (click)="openCreateModal()"
              class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008069] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#075E54]"
            >
              <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">person_add</mat-icon>
              <span>Tambah Data</span>
            </button>
          </div>
        </div>
      </section>

      <!-- 4-Column KPI Summary Strip -->
      <section class="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Total Daftar Manual WA
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-[#111B21]">
            {{ snapshot().totalCount }}
          </p>
          <p class="mt-1 text-xs text-[#667781]">Tercatat otomatis & input admin</p>
        </div>

        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Baru Masuk
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-indigo-700">
            {{ snapshot().baruCount }}
          </p>
          <p class="mt-1 text-xs text-[#667781]">Menunggu verifikasi panitia</p>
        </div>

        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Sedang Diproses
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-amber-700">
            {{ snapshot().diprosesCount }}
          </p>
          <p class="mt-1 text-xs text-[#667781]">Sedang diinput ke portal CBT</p>
        </div>

        <div class="rounded-xl border border-[#E9EDEF] bg-white p-4 shadow-xs">
          <p class="text-[11px] font-medium uppercase tracking-wider text-[#667781]">
            Terdaftar CBT
          </p>
          <p class="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
            {{ snapshot().terdaftarCount }}
          </p>
          <p class="mt-1 text-xs text-[#667781]">Sudah sinkron database peserta</p>
        </div>
      </section>

      <!-- Filter Toolbar & Data Table -->
      <section class="rounded-xl border border-[#E9EDEF] bg-white shadow-xs">
        <div class="flex flex-col gap-3 border-b border-[#E9EDEF] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex flex-wrap items-center gap-1.5">
            @for (tab of statusTabs; track tab.id) {
              <button
                type="button"
                (click)="statusFilter.set(tab.id)"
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

          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              [formControl]="mapelFilterControl"
              aria-label="Filter bidang mapel"
              class="h-9 rounded-lg border border-[#D1D7DB] bg-white px-2.5 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
            >
              <option value="">Semua Mapel</option>
              @for (m of availableMapels(); track m) {
                <option [value]="m">{{ m }}</option>
              }
            </select>

            <div class="relative w-full sm:w-64">
              <mat-icon class="pointer-events-none absolute left-2.5 top-2 !text-[17px] !w-[17px] !h-[17px] text-[#8696A0]">
                search
              </mat-icon>
              <input
                type="search"
                [formControl]="searchControl"
                placeholder="Cari nama anak, wali, alamat, WA..."
                aria-label="Cari data pendaftaran manual WA"
                class="h-9 w-full rounded-lg border border-[#D1D7DB] bg-white pl-8 pr-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full min-w-[1040px] border-collapse text-left text-xs">
            <thead>
              <tr class="border-b border-[#E9EDEF] bg-[#F7F8FA] text-[11px] font-semibold uppercase tracking-wide text-[#54656F]">
                <th class="px-3.5 py-2.5 w-10">No</th>
                <th class="px-3.5 py-2.5">Tanggal</th>
                <th class="px-3.5 py-2.5">Nama Anak</th>
                <th class="px-3.5 py-2.5">Nama Wali</th>
                <th class="px-3.5 py-2.5">No. WhatsApp</th>
                <th class="px-3.5 py-2.5">Asal Sekolah</th>
                <th class="px-3.5 py-2.5">Jenjang / Kelas</th>
                <th class="px-3.5 py-2.5">Mapel</th>
                <th class="px-3.5 py-2.5">Alamat / Domisili</th>
                <th class="px-3.5 py-2.5">Status</th>
                <th class="px-3.5 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E9EDEF]">
              @for (rec of filteredRecords(); track rec.id; let idx = $index) {
                <tr class="hover:bg-[#F7F8FA]/80">
                  <td class="px-3.5 py-3 align-top font-mono tabular-nums text-[#667781]">
                    {{ idx + 1 }}
                  </td>
                  <td class="px-3.5 py-3 align-top whitespace-nowrap text-[#667781] tabular-nums">
                    {{ formatDate(rec.registeredAt) }}
                  </td>
                  <td class="px-3.5 py-3 align-top">
                    <p class="font-semibold text-[#111B21]">{{ rec.namaAnak }}</p>
                    <p class="mt-0.5 text-[10px] text-[#667781]">
                      {{ rec.source === 'wa_auto' ? 'Otomatis Chat WA' : 'Input Admin' }}
                    </p>
                  </td>
                  <td class="px-3.5 py-3 align-top text-[#111B21]">{{ rec.namaWali }}</td>
                  <td class="px-3.5 py-3 align-top font-mono tabular-nums text-[#111B21]">
                    {{ rec.displayPhone }}
                  </td>
                  <td class="px-3.5 py-3 align-top text-[#111B21]">{{ rec.sekolah }}</td>
                  <td class="px-3.5 py-3 align-top text-[#111B21]">{{ rec.jenjangKelas }}</td>
                  <td class="px-3.5 py-3 align-top font-medium text-[#008069]">{{ rec.mapel }}</td>
                  <td class="px-3.5 py-3 align-top text-[#111B21] max-w-[180px]">
                    {{ rec.alamat }}
                  </td>
                  <td class="px-3.5 py-3 align-top">
                    <select
                      [value]="rec.status"
                      (change)="onInlineStatusChange(rec.id, $event)"
                      [attr.aria-label]="'Ubah status ' + rec.namaAnak"
                      class="h-7 rounded-md border px-2 text-[11px] font-semibold focus:outline-none"
                      [class]="statusSelectClass(rec.status)"
                    >
                      <option value="baru">Baru Masuk</option>
                      <option value="diproses">Diproses</option>
                      <option value="terdaftar_cbt">Terdaftar CBT</option>
                    </select>
                  </td>
                  <td class="px-3.5 py-3 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      (click)="openEditModal(rec)"
                      [attr.aria-label]="'Edit data ' + rec.namaAnak"
                      class="inline-flex h-7 w-7 items-center justify-center rounded border border-[#D1D7DB] bg-white text-[#54656F] hover:bg-[#F0F2F5] hover:text-[#111B21]"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">edit</mat-icon>
                    </button>
                    <button
                      type="button"
                      (click)="deleteRecord(rec)"
                      [attr.aria-label]="'Hapus data ' + rec.namaAnak"
                      class="ml-1 inline-flex h-7 w-7 items-center justify-center rounded border border-[#D1D7DB] bg-white text-[#54656F] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">delete</mat-icon>
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="11" class="px-4 py-12 text-center">
                    <mat-icon class="!text-[32px] !w-[32px] !h-[32px] text-[#8696A0]">assignment_ind</mat-icon>
                    <p class="mt-2 text-xs font-semibold text-[#111B21]">
                      Belum ada data pendaftaran manual WA
                    </p>
                    <p class="mt-1 text-xs text-[#667781]">
                      Saat Ayah/Bunda mengirim format pendaftaran manual di chat WhatsApp, data akan otomatis masuk ke tabel ini — atau klik Tambah Data di atas.
                    </p>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Add / Edit Manual Registration Modal -->
    @if (modalOpen()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="editingId() ? 'Edit Data Pendaftaran Manual WA' : 'Tambah Data Pendaftaran Manual WA'"
      >
        <div class="w-full max-w-xl rounded-2xl border border-[#D1D7DB] bg-white shadow-xl">
          <div class="flex items-center justify-between border-b border-[#E9EDEF] px-5 py-3.5">
            <h3 class="text-sm font-semibold text-[#111B21]">
              {{ editingId() ? 'Edit Data Pendaftaran Manual WA' : 'Tambah Data Pendaftaran Manual WA' }}
            </h3>
            <button
              type="button"
              aria-label="Tutup form pendaftaran manual"
              (click)="closeModal()"
              class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#54656F] hover:bg-[#F0F2F5]"
            >
              <mat-icon class="!text-[19px] !w-[19px] !h-[19px]">close</mat-icon>
            </button>
          </div>

          <form [formGroup]="entryForm" (ngSubmit)="submitEntry()" class="grid grid-cols-1 gap-3.5 p-5 sm:grid-cols-2">
            <div>
              <label for="mreg-anak" class="block text-xs font-medium text-[#54656F]">
                Nama Lengkap Anak *
              </label>
              <input
                id="mreg-anak"
                type="text"
                formControlName="namaAnak"
                placeholder="Contoh: Raisa Putri Kirana"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="mreg-wali" class="block text-xs font-medium text-[#54656F]">
                Nama Orang Tua / Wali
              </label>
              <input
                id="mreg-wali"
                type="text"
                formControlName="namaWali"
                placeholder="Contoh: Bunda Rina"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="mreg-wa" class="block text-xs font-medium text-[#54656F]">
                Nomor WhatsApp *
              </label>
              <input
                id="mreg-wa"
                type="text"
                formControlName="phoneNumber"
                placeholder="0812xxxxxxxx / 62812xxxxxxxx"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 font-mono text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="mreg-sekolah" class="block text-xs font-medium text-[#54656F]">
                Asal Sekolah
              </label>
              <input
                id="mreg-sekolah"
                type="text"
                formControlName="sekolah"
                placeholder="Contoh: SDN 01 Menteng"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="mreg-kelas" class="block text-xs font-medium text-[#54656F]">
                Jenjang / Kelas
              </label>
              <input
                id="mreg-kelas"
                type="text"
                formControlName="jenjangKelas"
                placeholder="Contoh: SD Kelas 4"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="mreg-mapel" class="block text-xs font-medium text-[#54656F]">
                Bidang / Mapel
              </label>
              <input
                id="mreg-mapel"
                type="text"
                formControlName="mapel"
                placeholder="Matematika, IPA, Bahasa Inggris..."
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2">
              <label for="mreg-alamat" class="block text-xs font-medium text-[#54656F]">
                Alamat / Domisili
              </label>
              <input
                id="mreg-alamat"
                type="text"
                formControlName="alamat"
                placeholder="Contoh: Bandung, Jawa Barat"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div>
              <label for="mreg-status" class="block text-xs font-medium text-[#54656F]">
                Status Pendaftaran
              </label>
              <select
                id="mreg-status"
                formControlName="status"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] bg-white px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              >
                <option value="baru">Baru Masuk</option>
                <option value="diproses">Diproses</option>
                <option value="terdaftar_cbt">Terdaftar CBT</option>
              </select>
            </div>

            <div>
              <label for="mreg-catatan" class="block text-xs font-medium text-[#54656F]">
                Catatan (Opsional)
              </label>
              <input
                id="mreg-catatan"
                type="text"
                formControlName="catatan"
                placeholder="Keterangan tambahan"
                class="mt-1 h-9 w-full rounded-lg border border-[#D1D7DB] px-3 text-xs text-[#111B21] focus:border-[#008069] focus:outline-none"
              />
            </div>

            <div class="sm:col-span-2 flex items-center justify-end gap-2 border-t border-[#E9EDEF] pt-3.5">
              <button
                type="button"
                (click)="closeModal()"
                class="inline-flex h-9 items-center rounded-lg border border-[#D1D7DB] bg-white px-3.5 text-xs font-medium text-[#111B21] hover:bg-[#F0F2F5]"
              >
                Batal
              </button>
              <button
                type="submit"
                [disabled]="entryForm.invalid || osnData.manualRegistrationsBusy()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#008069] px-4 text-xs font-semibold text-white hover:bg-[#075E54] disabled:opacity-50"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">save</mat-icon>
                <span>{{ editingId() ? 'Simpan Perubahan' : 'Simpan Data' }}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `,
})
export class ManualRegistrationsView {
  readonly osnData = inject(OsnData);
  readonly snapshot = this.osnData.manualRegistrationsSnapshot;

  readonly statusFilter = signal<ManualStatusFilter>('all');
  readonly searchControl = new FormControl('', {nonNullable: true});
  readonly mapelFilterControl = new FormControl('', {nonNullable: true});
  readonly searchQuery = signal('');
  readonly mapelFilter = signal('');

  readonly modalOpen = signal(false);
  readonly editingId = signal<string | null>(null);

  readonly statusTabs: {id: ManualStatusFilter; label: string}[] = [
    {id: 'all', label: 'Semua'},
    {id: 'baru', label: 'Baru Masuk'},
    {id: 'diproses', label: 'Diproses'},
    {id: 'terdaftar_cbt', label: 'Terdaftar CBT'},
  ];

  readonly entryForm = new FormGroup({
    namaAnak: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    namaWali: new FormControl('', {nonNullable: true}),
    phoneNumber: new FormControl('', {nonNullable: true, validators: [Validators.required]}),
    sekolah: new FormControl('', {nonNullable: true}),
    jenjangKelas: new FormControl('', {nonNullable: true}),
    mapel: new FormControl('', {nonNullable: true}),
    alamat: new FormControl('', {nonNullable: true}),
    status: new FormControl<ManualWaRegistrationStatus>('baru', {nonNullable: true}),
    catatan: new FormControl('', {nonNullable: true}),
  });

  readonly availableMapels = computed(() => {
    const set = new Set<string>();
    for (const r of this.snapshot().records) {
      if (r.mapel && r.mapel !== '-') set.add(r.mapel);
    }
    return Array.from(set).sort();
  });

  readonly filteredRecords = computed(() => {
    const rows = this.snapshot().records;
    const status = this.statusFilter();
    const mapel = this.mapelFilter().trim().toLowerCase();
    const q = this.searchQuery().trim().toLowerCase();

    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false;
      if (mapel && r.mapel.toLowerCase() !== mapel) return false;
      if (!q) return true;
      const hay = `${r.namaAnak} ${r.namaWali} ${r.displayPhone} ${r.sekolah} ${r.jenjangKelas} ${r.mapel} ${r.alamat} ${r.catatan}`.toLowerCase();
      return hay.includes(q);
    });
  });

  constructor() {
    this.searchControl.valueChanges.subscribe((v) => this.searchQuery.set(v));
    this.mapelFilterControl.valueChanges.subscribe((v) => this.mapelFilter.set(v));
  }

  openCreateModal(): void {
    this.editingId.set(null);
    this.entryForm.reset({
      namaAnak: '',
      namaWali: '',
      phoneNumber: '',
      sekolah: '',
      jenjangKelas: '',
      mapel: 'Matematika',
      alamat: '',
      status: 'baru',
      catatan: '',
    });
    this.modalOpen.set(true);
  }

  openEditModal(rec: ManualWaRegistrationRecord): void {
    this.editingId.set(rec.id);
    this.entryForm.reset({
      namaAnak: rec.namaAnak === '-' ? '' : rec.namaAnak,
      namaWali: rec.namaWali,
      phoneNumber: rec.displayPhone,
      sekolah: rec.sekolah === '-' ? '' : rec.sekolah,
      jenjangKelas: rec.jenjangKelas === '-' ? '' : rec.jenjangKelas,
      mapel: rec.mapel,
      alamat: rec.alamat === '-' ? '' : rec.alamat,
      status: rec.status,
      catatan: rec.catatan,
    });
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
  }

  async submitEntry(): Promise<void> {
    if (this.entryForm.invalid) return;
    const v = this.entryForm.getRawValue();
    const id = this.editingId();
    if (id) {
      await this.osnData.updateManualRegistration(id, {
        namaAnak: v.namaAnak,
        namaWali: v.namaWali,
        displayPhone: v.phoneNumber,
        sekolah: v.sekolah,
        jenjangKelas: v.jenjangKelas,
        mapel: v.mapel,
        alamat: v.alamat,
        status: v.status,
        catatan: v.catatan,
      });
    } else {
      await this.osnData.createManualRegistration({
        namaAnak: v.namaAnak,
        namaWali: v.namaWali,
        phoneNumber: v.phoneNumber,
        sekolah: v.sekolah,
        jenjangKelas: v.jenjangKelas,
        mapel: v.mapel,
        alamat: v.alamat,
        status: v.status,
        catatan: v.catatan,
      });
    }
    this.modalOpen.set(false);
  }

  async onInlineStatusChange(id: string, event: Event): Promise<void> {
    const val = (event.target as HTMLSelectElement).value as ManualWaRegistrationStatus;
    await this.osnData.updateManualRegistration(id, {status: val});
  }

  async deleteRecord(rec: ManualWaRegistrationRecord): Promise<void> {
    await this.osnData.deleteManualRegistration(rec.id);
  }

  statusSelectClass(status: ManualWaRegistrationStatus): string {
    if (status === 'terdaftar_cbt') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    }
    if (status === 'diproses') {
      return 'border-amber-200 bg-amber-50 text-amber-800';
    }
    return 'border-indigo-200 bg-indigo-50 text-indigo-800';
  }

  formatDate(iso: string): string {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '-';
    return new Date(ms).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
    });
  }
}
