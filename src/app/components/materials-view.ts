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
  type OsnBidang,
  type OsnStage,
  type PracticeQuestionItem,
  type StudyMaterialItem,
} from '../core/osn-models';
import {FirebaseClient} from '../services/firebase-client';
import {OsnData} from '../services/osn-data';
import {ConfirmDialog} from './confirm-dialog';

@Component({
  selector: 'app-materials-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, ConfirmDialog],
  template: `
    <div class="space-y-6">
      <!-- Bidang Filter Bar -->
      <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            (click)="selectedBidang.set('Semua')"
            class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            [class]="
              selectedBidang() === 'Semua'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            "
          >
            Semua Bidang
          </button>
          @for (b of bidangList; track b) {
            <button
              type="button"
              (click)="selectedBidang.set(b)"
              class="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              [class]="
                selectedBidang() === b
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              "
            >
              {{ b }}
            </button>
          }
        </div>
      </div>

      <div class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- Left: Study Materials Library & AI Module Generator -->
        <section class="space-y-6 xl:col-span-7">
          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 class="text-base font-semibold text-slate-900">
              Susun Modul Persiapan Baru dengan AI
            </h2>
            <p class="mt-1 text-xs text-slate-500">
              Menghasilkan rangkuman teorema, strategi, dan contoh soal OSN menggunakan Gemini penalaran tinggi.
            </p>
            <form [formGroup]="genForm" (ngSubmit)="onGenerateMaterial()" class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div class="sm:col-span-3">
                <label for="mat-bidang" class="sr-only">Bidang</label>
                <select
                  id="mat-bidang"
                  formControlName="bidang"
                  class="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  @for (b of bidangList; track b) {
                    <option [value]="b">{{ b }}</option>
                  }
                </select>
              </div>
              <div class="sm:col-span-3">
                <label for="mat-level" class="sr-only">Tingkat</label>
                <select
                  id="mat-level"
                  formControlName="level"
                  class="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="OSN-K">OSN-K</option>
                  <option value="OSN-P">OSN-P</option>
                  <option value="OSN-N">OSN-N</option>
                  <option value="Pelatnas">Pelatnas</option>
                </select>
              </div>
              <div class="sm:col-span-6 flex gap-2">
                <label for="mat-topic" class="sr-only">Topik Materi</label>
                <input
                  id="mat-topic"
                  type="text"
                  formControlName="topic"
                  placeholder="Topik: mis. Invariant & Monovariant"
                  class="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="submit"
                  [disabled]="generating()"
                  class="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">auto_awesome</mat-icon>
                  <span>{{ generating() ? 'Menyusun...' : 'Buat Materi' }}</span>
                </button>
              </div>
            </form>
            @if (genError()) {
              <p class="mt-2 text-xs font-medium text-rose-600">{{ genError() }}</p>
            }
          </div>

          <div class="space-y-4">
            @for (mat of filteredMaterials(); track mat.id) {
              <article class="rounded-2xl border border-slate-200 bg-white p-5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p class="text-xs font-medium text-slate-500">
                      {{ mat.bidang }} · {{ mat.level }}
                    </p>
                    <h3 class="mt-1 text-base font-semibold text-slate-900">{{ mat.title }}</h3>
                  </div>
                  <button
                    type="button"
                    (click)="requestDocsExport(mat)"
                    class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">description</mat-icon>
                    <span>Simpan ke Google Docs</span>
                  </button>
                </div>
                <p class="mt-2 text-sm text-slate-600">{{ mat.summary }}</p>
                <pre class="mt-3 whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50 p-3.5 font-sans text-xs leading-relaxed text-slate-700">{{ mat.contentMarkdown }}</pre>
              </article>
            }
          </div>
        </section>

        <!-- Right: Contoh Soal & Pembahasan Persiapan (Non-Exam Reference) -->
        <aside class="space-y-4 xl:col-span-5">
          <div class="rounded-2xl border border-slate-200 bg-white p-5">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 class="text-base font-semibold text-slate-900">
                  Bank Contoh Soal &amp; Pembahasan OSN
                </h2>
                <p class="text-xs text-slate-500">
                  Referensi soal latihan &amp; pembahasan siap kirim melalui Bot WhatsApp
                </p>
              </div>
            </div>

            <div class="mt-4 space-y-4">
              @for (q of filteredQuestions(); track q.id) {
                <article class="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div class="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span class="font-semibold text-slate-800">{{ q.bidang }} · {{ q.stage }}</span>
                    <button
                      type="button"
                      (click)="requestFormsExport(q)"
                      class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">assignment</mat-icon>
                      <span>Ekspor ke Google Forms</span>
                    </button>
                  </div>
                  <p class="mt-2 text-sm font-medium leading-relaxed text-slate-900">
                    {{ q.questionText }}
                  </p>
                  <ul class="mt-2.5 space-y-1 text-xs text-slate-600">
                    @for (opt of q.options; track opt.key) {
                      <li>
                        <strong class="font-mono text-slate-800">{{ opt.key }}.</strong> {{ opt.text }}
                      </li>
                    }
                  </ul>

                  <div class="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      (click)="toggleSolution(q.id)"
                      class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">
                        {{ revealedSolutions()[q.id] ? 'visibility_off' : 'visibility' }}
                      </mat-icon>
                      <span>{{ revealedSolutions()[q.id] ? 'Sembunyikan Pembahasan' : 'Lihat Pembahasan' }}</span>
                    </button>
                  </div>

                  @if (revealedSolutions()[q.id]) {
                    <div class="mt-3 rounded-lg border border-emerald-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
                      <p class="font-semibold text-emerald-800">
                        Kunci: {{ q.correctOption }}
                      </p>
                      <p class="mt-1">{{ q.explanation }}</p>
                    </div>
                  }
                </article>
              }
            </div>
          </div>
        </aside>
      </div>
    </div>

    <app-confirm-dialog
      [open]="pendingDocMaterial() !== null"
      title="Buat Dokumen di Google Docs?"
      description="Aplikasi akan membuat dokumen baru di akun Google Docs Anda berisi materi persiapan ini."
      [detail]="pendingDocMaterial()?.title || ''"
      confirmLabel="Ekspor ke Google Docs"
      (confirmed)="confirmDocsExport()"
      (cancelled)="pendingDocMaterial.set(null)"
    />

    <app-confirm-dialog
      [open]="pendingFormQuestion() !== null"
      title="Buat Kuis di Google Forms?"
      description="Aplikasi akan membuat formulir kuis baru di Google Forms Anda untuk soal latihan ini."
      [detail]="pendingFormQuestion()?.questionText || ''"
      confirmLabel="Buat Google Form"
      (confirmed)="confirmFormsExport()"
      (cancelled)="pendingFormQuestion.set(null)"
    />
  `,
})
export class MaterialsView {
  private readonly fb = inject(FormBuilder);
  private readonly firebase = inject(FirebaseClient);
  readonly osnData = inject(OsnData);

  readonly bidangList = OSN_BIDANG_LIST;
  readonly selectedBidang = signal<OsnBidang | 'Semua'>('Semua');
  readonly generating = signal(false);
  readonly genError = signal<string | null>(null);
  readonly revealedSolutions = signal<Record<number, boolean>>({});

  readonly pendingDocMaterial = signal<StudyMaterialItem | null>(null);
  readonly pendingFormQuestion = signal<PracticeQuestionItem | null>(null);

  readonly filteredMaterials = computed(() => {
    const mats = this.osnData.summary()?.materials ?? [];
    const b = this.selectedBidang();
    return b === 'Semua' ? mats : mats.filter((m) => m.bidang === b);
  });

  readonly filteredQuestions = computed(() => {
    const qs = this.osnData.summary()?.questions ?? [];
    const b = this.selectedBidang();
    return b === 'Semua' ? qs : qs.filter((q) => q.bidang === b);
  });

  readonly genForm = this.fb.nonNullable.group({
    bidang: ['Matematika' as OsnBidang],
    level: ['OSN-P' as OsnStage],
    topic: ['', [Validators.required, Validators.minLength(3)]],
  });

  async onGenerateMaterial(): Promise<void> {
    this.genError.set(null);
    if (this.genForm.invalid) {
      this.genError.set('Masukkan topik materi minimal 3 karakter.');
      return;
    }
    this.generating.set(true);
    try {
      const val = this.genForm.getRawValue();
      await this.osnData.generateStudyMaterial(val);
      this.genForm.patchValue({topic: ''});
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.genError.set(
        e?.error?.error || e?.message || 'Gagal menyusun materi dengan Gemini.',
      );
    } finally {
      this.generating.set(false);
    }
  }

  toggleSolution(id: number): void {
    this.revealedSolutions.update((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }

  requestDocsExport(mat: StudyMaterialItem): void {
    if (!this.firebase.workspaceToken()) {
      this.osnData.showBanner(
        'error',
        'Masuk dengan Google terlebih dahulu untuk mengekspor materi ke Google Docs.',
      );
      return;
    }
    this.pendingDocMaterial.set(mat);
  }

  async confirmDocsExport(): Promise<void> {
    const mat = this.pendingDocMaterial();
    this.pendingDocMaterial.set(null);
    if (!mat) return;
    try {
      const res = await this.osnData.exportMaterialToDocs(mat);
      this.osnData.showBanner(
        'success',
        `Materi berhasil dibuat di Google Docs (${res.documentUrl ?? 'tersimpan'}).`,
      );
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Gagal ekspor ke Google Docs.',
      );
    }
  }

  requestFormsExport(q: PracticeQuestionItem): void {
    if (!this.firebase.workspaceToken()) {
      this.osnData.showBanner(
        'error',
        'Masuk dengan Google terlebih dahulu untuk membuat kuis di Google Forms.',
      );
      return;
    }
    this.pendingFormQuestion.set(q);
  }

  async confirmFormsExport(): Promise<void> {
    const q = this.pendingFormQuestion();
    this.pendingFormQuestion.set(null);
    if (!q) return;
    try {
      const res = await this.osnData.createPracticeForm(q);
      this.osnData.showBanner(
        'success',
        `Kuis Google Forms berhasil dibuat (${res.responderUri ?? 'siap dibagikan'}).`,
      );
    } catch (err: unknown) {
      this.osnData.showBanner(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat Google Forms.',
      );
    }
  }
}
