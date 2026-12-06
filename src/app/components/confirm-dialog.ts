import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
      >
        <div class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <mat-icon>verified_user</mat-icon>
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="text-base font-semibold text-slate-900">{{ title() }}</h3>
              <p class="mt-1.5 text-sm leading-relaxed text-slate-600">{{ description() }}</p>
              @if (detail()) {
                <div class="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  {{ detail() }}
                </div>
              }
            </div>
          </div>
          <div class="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              (click)="cancelled.emit()"
              class="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">close</mat-icon>
              <span>Batal</span>
            </button>
            <button
              type="button"
              (click)="confirmed.emit()"
              class="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">check</mat-icon>
              <span>{{ confirmLabel() }}</span>
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialog {
  readonly open = input.required<boolean>();
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly detail = input<string>('');
  readonly confirmLabel = input<string>('Konfirmasi & Lanjutkan');

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
