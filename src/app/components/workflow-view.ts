import {DatePipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {OSN_CORE_KNOWLEDGE_SUMMARY} from '../core/osn-knowledge';
import type {
  AiThinkingPreset,
  BotWorkflowRule,
  EmojiUsageMode,
  FunnelPhase,
  OutsideHoursMode,
  ParticipantConversationState,
  PersonaLanguage,
  PersonaTone,
  WorkflowActionType,
  WorkflowScope,
  WorkflowTriggerType,
} from '../core/osn-models';
import {OsnData} from '../services/osn-data';

interface PersonaPreset {
  id: string;
  label: string;
  subtitle: string;
  patch: {
    botPersonaName: string;
    botRoleTitle: string;
    organizationName: string;
    targetAudience: string;
    personaTone: PersonaTone;
    primaryLanguage: PersonaLanguage;
    emojiUsage: EmojiUsageMode;
    thinkingLevel: AiThinkingPreset;
    responseStyle: 'ringkas' | 'terstruktur' | 'komunikatif' | 'mendalam';
    maxReplyChars: number;
    registrationPortalUrl: string;
    finalRegistrationUrl: string;
    oneStepAtATime: boolean;
    visualAssistanceEnabled: boolean;
    nonHallucinationGuard: boolean;
    frustrationDetectionEnabled: boolean;
    frustrationThreshold: number;
    enableStateTracking: boolean;
    systemInstruction: string;
    knowledgeBaseContext: string;
    forbiddenTopics: string;
    fallbackReplyText: string;
  };
}

const PERSONA_PRESETS: PersonaPreset[] = [
  {
    id: 'sop-lkp-prestasi',
    label: 'Kak Pendamping OSN (Bunda/Ayah · 200 FAQ & Panduan Resmi)',
    subtitle: 'SOP v7 · Menu 0–9 + WA AI 200 FAQ & Panduan Pengguna ATMA OSN 2026',
    patch: {
      botPersonaName: 'Kak Pendamping OSN',
      botRoleTitle:
        'Sahabat Pendamping Orang Tua & Pembina Pendaftaran OSN',
      organizationName: 'LKP PRESTASI NUSANTARA',
      targetAudience: 'Bunda/Ayah orang tua/wali murid yang penuh kasih (selalu disapa Bunda/Ayah)',
      personaTone: 'sabar_hangat_humble',
      primaryLanguage: 'id',
      emojiUsage: 'ekspresif',
      thinkingLevel: 'LOW',
      responseStyle: 'komunikatif',
      maxReplyChars: 850,
      registrationPortalUrl: 'https://ujiancbt.ai.studio/',
      finalRegistrationUrl: 'https://forms.gle/rtYc4vscQ2vfKfpAA',
      oneStepAtATime: false,
      visualAssistanceEnabled: true,
      nonHallucinationGuard: true,
      frustrationDetectionEnabled: true,
      frustrationThreshold: 5,
      enableStateTracking: true,
      systemInstruction:
        'Anda adalah Kak Pendamping OSN dari LKP PRESTASI NUSANTARA yang berbicara layaknya CS manusia asli yang rendah hati (humble), ramah, hangat, responsif, penuh empati, dan pantang menyerah. Selalu sapa lawan bicara dengan "Bunda/Ayah" (dilarang memanggil nama kontak WA). Berikan balasan komunikatif agak panjang (±480-820 karakter) dengan emoji natural yang hangat, dan jangan mengulangi kalimat template yang sama berulang kali. Wajib mengacu pada Panduan Resmi 200 FAQ & Panduan Pengguna ATMA OSN 2026 serta cross-check database Dashboard Login CBT OSN (https://ujiancbt.ai.studio/), DILARANG KERAS mengarang data, dan JANGAN PERNAH membagikan data waktu pengerjaan siswa (waktuDetik).',
      knowledgeBaseContext: OSN_CORE_KNOWLEDGE_SUMMARY,
      forbiddenTopics:
        'data waktu pengerjaan ujian siswa (waktuDetik / lama siswa mengerjakan), memanggil nama kontak/profil WA selain Bunda/Ayah, mengarang ID/token/skor/jadwal peserta di luar database Dashboard Login CBT OSN (https://ujiancbt.ai.studio/) & Pedoman Resmi ATMA OSN 2026, kunci jawaban ujian aktif, SARA',
      fallbackReplyText:
        'Halo Bunda/Ayah, mohon izin membantu dengan senang hati ya 🙏😊✨. Portal resmi ATMA CBT OSN: https://ujiancbt.ai.studio/ (login cukup pakai *Nama Lengkap Anak* & *No. WA Terdaftar*). Silakan kirimkan Nama Lengkap Ananda dan Nomor WA Terdaftar agar langsung kami bantu cek sampai beres ya Bunda/Ayah 🌟.',
    },
  },
  {
    id: 'osn-mentor',
    label: 'Pembina OSN Akademis',
    subtitle: 'Penalaran HIGH · Pembahasan soal langkah demi langkah',
    patch: {
      botPersonaName: 'OSN Assistant AI',
      botRoleTitle: 'Pembina & Asisten Olimpiade Sains Nasional',
      organizationName: 'Tim Pembinaan OSN Indonesia',
      targetAudience: 'Peserta didik & pembina OSN',
      personaTone: 'ramah_edukatif',
      primaryLanguage: 'id',
      emojiUsage: 'seimbang',
      thinkingLevel: 'HIGH',
      responseStyle: 'terstruktur',
      maxReplyChars: 1400,
      registrationPortalUrl: 'https://ujiancbt.ai.studio/',
      finalRegistrationUrl: 'https://ujiancbt.ai.studio/',
      oneStepAtATime: false,
      visualAssistanceEnabled: true,
      nonHallucinationGuard: true,
      frustrationDetectionEnabled: true,
      frustrationThreshold: 5,
      enableStateTracking: true,
      systemInstruction:
        'Anda adalah Pembina Olimpiade Sains Nasional (OSN) Indonesia. Jelaskan langkah penyelesaian soal secara logis, akurat, sabar, pantang menyerah membimbing hingga paham, dan selalu cross-check data peserta/jadwal ke https://ujiancbt.ai.studio/.',
      knowledgeBaseContext:
        'Portal resmi: https://ujiancbt.ai.studio/. Sesi bimbingan daring berlangsung Senin–Sabtu pukul 19:00 WIB. Gunakan /soal untuk latihan, /jadwal untuk agenda resmi, dan kirim foto soal untuk analisis otomatis.',
      forbiddenTopics: 'mengarang data peserta di luar CBT OSN, kunci jawaban ujian aktif, SARA',
      fallbackReplyText:
        'Mari kita selesaikan bersama 😊. Kirim ulang detail soal atau ID Peserta Anda agar langsung kami bantu cek di portal https://ujiancbt.ai.studio/.',
    },
  },
  {
    id: 'fast-cs',
    label: 'Customer Service Cepat',
    subtitle: 'Penalaran LOW · Ringkas, Cross-Check Live & Solutif',
    patch: {
      botPersonaName: 'Admin CS Otomatis',
      botRoleTitle: 'Customer Service & Informasi Resmi',
      organizationName: 'Sekretariat Layanan WhatsApp',
      targetAudience: 'Pendaftar & orang tua peserta',
      personaTone: 'formal_profesional',
      primaryLanguage: 'id',
      emojiUsage: 'seimbang',
      thinkingLevel: 'LOW',
      responseStyle: 'ringkas',
      maxReplyChars: 650,
      registrationPortalUrl: 'https://ujiancbt.ai.studio/',
      finalRegistrationUrl: 'https://ujiancbt.ai.studio/',
      oneStepAtATime: false,
      visualAssistanceEnabled: true,
      nonHallucinationGuard: true,
      frustrationDetectionEnabled: true,
      frustrationThreshold: 5,
      enableStateTracking: true,
      systemInstruction:
        'Anda adalah petugas Customer Service WhatsApp resmi yang cepat, santun, pantang menyerah, dan solutif. Berikan jawaban singkat dan langsung membantu kebutuhan pengguna dengan verifikasi database https://ujiancbt.ai.studio/.',
      knowledgeBaseContext:
        'Portal resmi CBT OSN: https://ujiancbt.ai.studio/. Jam layanan admin aktif pukul 07:00–21:00 WIB. Selalu verifikasi ID Peserta sebelum menyampaikan status pendaftaran atau nilai.',
      forbiddenTopics: 'mengarang jadwal/biaya/skor resmi di luar database CBT OSN, SARA',
      fallbackReplyText:
        'Terima kasih sudah menghubungi kami 🙏. Mohon infokan Nama Siswa atau ID Peserta agar kami bantu cek langsung melalui https://ujiancbt.ai.studio/.',
    },
  },
  {
    id: 'study-group',
    label: 'Asisten Grup Belajar',
    subtitle: 'Penalaran MEDIUM · Santai, akrab & kolaboratif',
    patch: {
      botPersonaName: 'Kak Mentor Grup',
      botRoleTitle: 'Moderator & Tutor Diskusi Grup',
      organizationName: 'Komunitas Belajar Olimpiade',
      targetAudience: 'Anggota grup belajar WhatsApp',
      personaTone: 'santai_akrab',
      primaryLanguage: 'bilingual',
      emojiUsage: 'ekspresif',
      thinkingLevel: 'MEDIUM',
      responseStyle: 'terstruktur',
      maxReplyChars: 1000,
      registrationPortalUrl: 'https://ujiancbt.ai.studio/',
      finalRegistrationUrl: 'https://ujiancbt.ai.studio/',
      oneStepAtATime: false,
      visualAssistanceEnabled: true,
      nonHallucinationGuard: true,
      frustrationDetectionEnabled: false,
      frustrationThreshold: 5,
      enableStateTracking: false,
      systemInstruction:
        'Anda adalah kakak mentor di grup belajar WhatsApp. Jawab dengan nada akrab, suportif, memicu diskusi aktif antar anggota grup, dan jelaskan istilah sulit secara sederhana.',
      knowledgeBaseContext:
        'Di grup WhatsApp, gunakan awalan !osn atau /tanya untuk memanggil bot agar diskusi antar peserta tidak terganggu. Info CBT resmi di https://ujiancbt.ai.studio/.',
      forbiddenTopics: 'spam, SARA, mengarang data peserta, kunci jawaban ujian aktif',
      fallbackReplyText:
        'Siap bantu terus! Coba kirimkan detail pertanyaan atau ID Peserta supaya langsung kami bantu cek 😊.',
    },
  },
];

@Component({
  selector: 'app-workflow-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, DatePipe],
  template: `
    <div class="space-y-6" data-testid="workflow-view">
      <!-- Top Summary Header & Always-On Background Daemon Strip -->
      <div class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 class="font-display text-xl font-bold tracking-tight text-slate-900">
              Pengaturan Mesin Bot &amp; Persona AI WhatsApp
            </h2>
            <p class="mt-1 text-sm text-slate-500">
              SOP Kak Pendamping OSN LKP Prestasi Nusantara: layanan latar belakang 24/7, gaya bahasa rendah hati penuh motivasi wali, panduan daftar utuh sekaligus, state tracking 4 variabel, &amp; follow-up otomatis.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              data-testid="wf-global-autoreply-btn"
              (click)="toggleGlobalAutoReply()"
              class="inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors whitespace-nowrap"
              [class]="
                osnData.botConfig().autoReplyEnabled
                  ? 'border-[#00A884] bg-[#E7FCE3] text-[#008069]'
                  : 'border-slate-300 bg-slate-100 text-slate-700'
              "
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">
                {{ osnData.botConfig().autoReplyEnabled ? 'bolt' : 'pause_circle' }}
              </mat-icon>
              <span>
                {{
                  osnData.botConfig().autoReplyEnabled
                    ? 'Mesin Auto-Reply: AKTIF'
                    : 'Mesin Auto-Reply: JEDA'
                }}
              </span>
            </button>

            <button
              type="button"
              (click)="openNewRuleForm()"
              class="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#00A884] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#008069] whitespace-nowrap"
            >
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">add_circle</mat-icon>
              <span>Tambah Aturan Workflow</span>
            </button>
          </div>
        </div>

        <!-- Clean 4-Metric Background Daemon & SOP Engine Strip -->
        <div
          class="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4"
          data-testid="daemon-status-strip"
        >
          <div class="rounded-xl bg-slate-50 px-4 py-3">
            <p class="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Layanan Latar Belakang
            </p>
            <p class="mt-1 text-sm font-bold text-[#008069]">
              {{ osnData.daemonStatus().daemonActive ? 'AKTIF TANPA BUKA APP' : 'SIAGA' }}
            </p>
            <p class="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              Uptime {{ formatUptime(osnData.daemonStatus().uptimeSeconds) }} ·
              {{ osnData.daemonStatus().messagesProcessedInBackground }} balasan latar belakang
            </p>
          </div>

          <div class="rounded-xl bg-slate-50 px-4 py-3">
            <p class="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Persona &amp; Sesi WA
            </p>
            <p class="mt-1 truncate text-sm font-bold text-slate-900">
              {{ osnData.workflowConfig().botPersonaName }}
            </p>
            <p class="mt-0.5 truncate text-[11px] text-slate-500">
              {{ osnData.workflowConfig().organizationName }} ·
              {{
                osnData.daemonStatus().waConnected
                  ? 'WA Terhubung'
                  : osnData.daemonStatus().hasSavedSession
                    ? 'Auto-Reconnect'
                    : 'Menunggu QR'
              }}
            </p>
          </div>

          <div class="rounded-xl bg-slate-50 px-4 py-3">
            <p class="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              SOP Guardrails &amp; Memori
            </p>
            <p class="mt-1 font-mono text-sm font-bold text-[#008069]">
              {{ osnData.workflowConfig().oneStepAtATime ? '1-Step SOP' : 'Langkah Utuh' }} ·
              {{ osnData.workflowConfig().thinkingLevel }}
            </p>
            <p class="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              {{ osnData.participantStates().length }} state · {{ osnData.externalBridge().participants.length }} DB 8a591da2 · Frustrasi {{ osnData.workflowConfig().frustrationThreshold }}x
            </p>
          </div>

          <div class="rounded-xl bg-slate-50 px-4 py-3">
            <p class="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Aturan &amp; Cakupan Aktif
            </p>
            <p class="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
              {{ enabledRulesCount() }} / {{ osnData.workflowConfig().rules.length }} aturan
            </p>
            <p class="mt-0.5 text-[11px] text-slate-500">
              {{ osnData.workflowConfig().replyInPrivate ? 'Pribadi' : '-' }} /
              {{ osnData.workflowConfig().replyInGroups ? 'Grup' : '-' }} ·
              {{ osnData.workflowConfig().workingHoursEnabled ? 'Jam Kerja Aktif' : '24 Jam' }}
            </p>
          </div>
        </div>
      </div>

      <!-- Main 2-Column Configuration & Sandbox Layout -->
      <div class="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <!-- Left Column: Detailed Bot Engine + Persona AI + Workflow Rules -->
        <div class="space-y-6 xl:col-span-7">
          <!-- Detailed Bot Engine & AI Persona Section -->
          <section
            class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            data-testid="bot-engine-persona-section"
          >
            <div class="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <h3 class="text-base font-bold text-slate-900">
                  Pengaturan Mesin Bot &amp; Persona AI
                </h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Konfigurasi karakter LKP Prestasi Nusantara, aturan SOP wali murid, memori variabel, jam kerja, dan template follow-up.
                </p>
              </div>
            </div>

            <!-- 1-Click Persona Presets -->
            <div class="mt-4">
              <p class="text-xs font-semibold text-slate-700">
                Preset Persona Cepat (Terapkan ke Form)
              </p>
              <div class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                @for (preset of personaPresets; track preset.id) {
                  <button
                    type="button"
                    [attr.data-testid]="'preset-' + preset.id"
                    (click)="applyPersonaPreset(preset)"
                    class="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-[#00A884] hover:bg-[#E7FCE3]/50"
                  >
                    <p class="text-xs font-bold text-slate-900">{{ preset.label }}</p>
                    <p class="mt-0.5 text-[11px] text-slate-500">{{ preset.subtitle }}</p>
                  </button>
                }
              </div>
            </div>

            <form [formGroup]="settingsForm" (ngSubmit)="onSaveSettings()" class="mt-5 space-y-6">
              <!-- SUB-SECTION 1: Identitas Persona, Target Audiens & Pengetahuan -->
              <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                <div class="flex items-center gap-2 border-b border-slate-200/80 pb-2.5">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">psychology</mat-icon>
                  <h4 class="text-xs font-bold uppercase tracking-wider text-slate-800">
                    1. Identitas Persona, Audiens &amp; Basis Pengetahuan
                  </h4>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label for="wf-persona-name" class="block text-xs font-medium text-slate-700">
                      Nama Bot (SOP)
                    </label>
                    <input
                      id="wf-persona-name"
                      type="text"
                      formControlName="botPersonaName"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-org-name" class="block text-xs font-medium text-slate-700">
                      Afiliasi / Lembaga Resmi
                    </label>
                    <input
                      id="wf-org-name"
                      type="text"
                      formControlName="organizationName"
                      placeholder="LKP PRESTASI NUSANTARA"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-role-title" class="block text-xs font-medium text-slate-700">
                      Peran Bot
                    </label>
                    <input
                      id="wf-role-title"
                      type="text"
                      formControlName="botRoleTitle"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-target-audience" class="block text-xs font-medium text-slate-700">
                      Target Audiens Utama
                    </label>
                    <input
                      id="wf-target-audience"
                      type="text"
                      formControlName="targetAudience"
                      placeholder="Orang tua/wali murid (Mayoritas awam teknologi)"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label for="wf-persona-tone" class="block text-xs font-medium text-slate-700">
                      Nada Bicara (Tone)
                    </label>
                    <select
                      id="wf-persona-tone"
                      formControlName="personaTone"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="sabar_hangat_humble">Sabar, Hangat, Humble &amp; Responsif (Bunda/Ayah)</option>
                      <option value="ramah_edukatif">Super Ramah, Sabar &amp; Edukatif</option>
                      <option value="formal_profesional">Formal &amp; Profesional</option>
                      <option value="santai_akrab">Santai &amp; Akrab</option>
                      <option value="tegas_ringkas">Tegas &amp; Langsung Inti</option>
                    </select>
                  </div>
                  <div>
                    <label for="wf-primary-lang" class="block text-xs font-medium text-slate-700">
                      Bahasa Utama
                    </label>
                    <select
                      id="wf-primary-lang"
                      formControlName="primaryLanguage"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="id">Bahasa Indonesia (Ayah/Bunda)</option>
                      <option value="en">English</option>
                      <option value="bilingual">Bilingual (ID + Istilah EN)</option>
                    </select>
                  </div>
                  <div>
                    <label for="wf-emoji-usage" class="block text-xs font-medium text-slate-700">
                      Penggunaan Emoji WA
                    </label>
                    <select
                      id="wf-emoji-usage"
                      formControlName="emojiUsage"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="tanpa_emoji">Tanpa Emoji (Polos)</option>
                      <option value="seimbang">Seimbang (1–2 Emoji)</option>
                      <option value="ekspresif">Ekspresif &amp; Interaktif</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label for="wf-sys-prompt" class="block text-xs font-medium text-slate-700">
                    System Instruction (Karakter &amp; Tugas Inti AI)
                  </label>
                  <textarea
                    id="wf-sys-prompt"
                    rows="3"
                    formControlName="systemInstruction"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>

                <div>
                  <label for="wf-kb-context" class="block text-xs font-medium text-slate-700">
                    Basis Pengetahuan / FAQ Resmi (Diinjeksikan ke AI)
                  </label>
                  <textarea
                    id="wf-kb-context"
                    rows="3"
                    formControlName="knowledgeBaseContext"
                    placeholder="Masukkan fakta, jadwal, manfaat OSN, portal pendaftaran, atau FAQ resmi agar AI tidak berhalusinasi."
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label for="wf-forbidden-topics" class="block text-xs font-medium text-slate-700">
                      Topik Terlarang (Guardrail Penolakan)
                    </label>
                    <input
                      id="wf-forbidden-topics"
                      type="text"
                      formControlName="forbiddenTopics"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-fallback-reply" class="block text-xs font-medium text-slate-700">
                      Pesan Cadangan Jika AI Sibuk / Di Luar Pengetahuan
                    </label>
                    <input
                      id="wf-fallback-reply"
                      type="text"
                      formControlName="fallbackReplyText"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <!-- SUB-SECTION 2: Aturan SOP, Portal Web & Guardrails Wali Murid -->
              <div
                class="space-y-4 rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-4"
                data-testid="sop-guardrails-section"
              >
                <div class="flex items-center gap-2 border-b border-emerald-200/70 pb-2.5">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">verified_user</mat-icon>
                  <h4 class="text-xs font-bold uppercase tracking-wider text-slate-800">
                    2. Aturan SOP, Portal Pendaftaran &amp; Guardrails Wali Murid
                  </h4>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label for="wf-portal-url" class="block text-xs font-medium text-slate-700">
                      Link Web Pendaftaran &amp; Simulasi
                    </label>
                    <input
                      id="wf-portal-url"
                      type="text"
                      formControlName="registrationPortalUrl"
                      placeholder="https://ujiancbt.ai.studio/"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-final-url" class="block text-xs font-medium text-slate-700">
                      Link Pendaftaran Babak Final
                    </label>
                    <input
                      id="wf-final-url"
                      type="text"
                      formControlName="finalRegistrationUrl"
                      placeholder="https://ujiancbt.ai.studio/final"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-frustration-threshold" class="block text-xs font-medium text-slate-700">
                      Batas Deteksi Frustrasi (x Gagal)
                    </label>
                    <input
                      id="wf-frustration-threshold"
                      type="number"
                      min="1"
                      max="10"
                      formControlName="frustrationThreshold"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">POTONG LANGKAH (1 STEP / PESAN)</span>
                      <span class="block text-[11px] text-slate-500">Nonaktif = kirim seluruh langkah lengkap sekaligus (Disarankan)</span>
                    </div>
                    <input type="checkbox" formControlName="oneStepAtATime" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">VISUAL ASSISTANCE</span>
                      <span class="block text-[11px] text-slate-500">Sebutkan warna &amp; letak tombol spesifik</span>
                    </div>
                    <input type="checkbox" formControlName="visualAssistanceEnabled" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">NON-HALUSINASI</span>
                      <span class="block text-[11px] text-slate-500">Teruskan ke tim pusat bila di luar SOP</span>
                    </div>
                    <input type="checkbox" formControlName="nonHallucinationGuard" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">DETEKSI FRUSTRASI</span>
                      <span class="block text-[11px] text-slate-500">Tawarkan bantuan manual setelah gagal 2x</span>
                    </div>
                    <input type="checkbox" formControlName="frustrationDetectionEnabled" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 sm:col-span-2">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">MANAJEMEN MEMORI / STATE TRACKING (4 VARIABEL)</span>
                      <span class="block text-[11px] text-slate-500">Ekstrak &amp; simpan [Variabel_Wali], [Variabel_Siswa], [Variabel_Jenjang], [Variabel_ID] per kontak</span>
                    </div>
                    <input type="checkbox" formControlName="enableStateTracking" class="h-4 w-4 accent-[#00A884]" />
                  </label>
                </div>
              </div>

              <!-- SUB-SECTION 3: Parameter Mesin Bot, Memori & Anti-Spam -->
              <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                <div class="flex items-center gap-2 border-b border-slate-200/80 pb-2.5">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">tune</mat-icon>
                  <h4 class="text-xs font-bold uppercase tracking-wider text-slate-800">
                    3. Parameter Mesin Bot, Memori Percakapan &amp; Eskalasi Admin
                  </h4>
                </div>

                <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <span class="block text-xs font-medium text-slate-700">
                      Kedalaman Penalaran Gemini AI
                    </span>
                    <div class="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-200/70 p-1">
                      @for (lvl of thinkingLevels; track lvl) {
                        <button
                          type="button"
                          (click)="settingsForm.controls.thinkingLevel.setValue(lvl)"
                          class="rounded-md py-1.5 text-xs font-semibold transition-colors"
                          [class]="
                            settingsForm.controls.thinkingLevel.value === lvl
                              ? 'bg-white text-[#008069] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          "
                        >
                          {{ lvl }}
                        </button>
                      }
                    </div>
                  </div>

                  <div>
                    <label for="wf-response-style" class="block text-xs font-medium text-slate-700">
                      Format Struktur Jawaban
                    </label>
                    <select
                      id="wf-response-style"
                      formControlName="responseStyle"
                      class="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="komunikatif">Komunikatif Humanis (Agak Panjang, Hangat &amp; Beremoji)</option>
                      <option value="ringkas">Ringkas Layar HP (Maks 2–3 Paragraf Pendek)</option>
                      <option value="terstruktur">Terstruktur Rapi (Inti + Langkah)</option>
                      <option value="mendalam">Mendalam &amp; Lengkap (Pembuktian)</option>
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div>
                    <label for="wf-context-msgs" class="block text-[11px] font-medium text-slate-700">
                      Memori Konteks (Pesan)
                    </label>
                    <input
                      id="wf-context-msgs"
                      type="number"
                      min="0"
                      max="20"
                      formControlName="maxContextMessages"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-max-chars" class="block text-[11px] font-medium text-slate-700">
                      Batas Karakter Balasan
                    </label>
                    <input
                      id="wf-max-chars"
                      type="number"
                      min="120"
                      max="4000"
                      step="50"
                      formControlName="maxReplyChars"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-cooldown-sec" class="block text-[11px] font-medium text-slate-700">
                      Cooldown Anti-Spam (dtk)
                    </label>
                    <input
                      id="wf-cooldown-sec"
                      type="number"
                      min="0"
                      max="300"
                      formControlName="cooldownSecondsPerUser"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-delay-ms" class="block text-[11px] font-medium text-slate-700">
                      Jeda Balas (ms)
                    </label>
                    <input
                      id="wf-delay-ms"
                      type="number"
                      min="0"
                      max="15000"
                      step="100"
                      formControlName="replyDelayMs"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label for="wf-handoff-keywords" class="block text-xs font-medium text-slate-700">
                    Kata Kunci Eskalasi ke Admin Manusia (Human Handoff, pisahkan koma)
                  </label>
                  <input
                    id="wf-handoff-keywords"
                    type="text"
                    formControlName="humanHandoffKeywords"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Status "Sedang Mengetik..."</span>
                      <span class="block text-[11px] text-slate-500">Kirim typing presence ke WA</span>
                    </div>
                    <input type="checkbox" formControlName="sendTypingPresence" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Tandai Pesan Terbaca</span>
                      <span class="block text-[11px] text-slate-500">Otomatis centang biru saat diproses</span>
                    </div>
                    <input type="checkbox" formControlName="markMessagesAsRead" class="h-4 w-4 accent-[#00A884]" />
                  </label>
                </div>
              </div>

              <!-- SUB-SECTION 4: Jam Operasional & Di Luar Jam Kerja -->
              <div class="space-y-3 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                  <div class="flex items-center gap-2">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">schedule</mat-icon>
                    <h4 class="text-xs font-bold uppercase tracking-wider text-slate-800">
                      4. Jadwal Jam Operasional Bot (WIB)
                    </h4>
                  </div>
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input type="checkbox" formControlName="workingHoursEnabled" class="h-4 w-4 accent-[#00A884]" />
                    <span>Batasi Jam Operasional</span>
                  </label>
                </div>

                @if (settingsForm.controls.workingHoursEnabled.value) {
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label for="wf-wh-start" class="block text-[11px] font-medium text-slate-700">
                        Jam Mulai (WIB)
                      </label>
                      <input
                        id="wf-wh-start"
                        type="time"
                        formControlName="workingHoursStart"
                        class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="wf-wh-end" class="block text-[11px] font-medium text-slate-700">
                        Jam Selesai (WIB)
                      </label>
                      <input
                        id="wf-wh-end"
                        type="time"
                        formControlName="workingHoursEnd"
                        class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label for="wf-wh-mode" class="block text-[11px] font-medium text-slate-700">
                        Aksi Di Luar Jam Kerja
                      </label>
                      <select
                        id="wf-wh-mode"
                        formControlName="outsideHoursMode"
                        class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                      >
                        <option value="tetap_balas_ai">Tetap Balas via AI 24/7</option>
                        <option value="kirim_pesan_tutup">Kirim Pesan Tutup Otomatis</option>
                        <option value="abaikan">Diamkan (Jangan Balas)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label for="wf-wh-msg" class="block text-[11px] font-medium text-slate-700">
                      Pesan Otomatis Di Luar Jam Operasional
                    </label>
                    <input
                      id="wf-wh-msg"
                      type="text"
                      formControlName="outsideHoursMessage"
                      [placeholder]="'Gunakan {{nama}} atau {{nama_bot}} bila diperlukan'"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                } @else {
                  <p class="text-[11px] text-slate-500">
                    Saat ini bot aktif 24 jam penuh di latar belakang untuk membalas pesan masuk.
                  </p>
                }
              </div>

              <!-- SUB-SECTION 5: Cakupan Chat, Vision Media & Filter Kontak -->
              <div class="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                <div class="flex items-center gap-2 border-b border-slate-200/80 pb-2.5">
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">filter_alt</mat-icon>
                  <h4 class="text-xs font-bold uppercase tracking-wider text-slate-800">
                    5. Cakupan Chat, Media Vision &amp; Filter Kontak
                  </h4>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Balas Chat Pribadi</span>
                      <span class="block text-[11px] text-slate-500">Auto-reply pesan DM langsung</span>
                    </div>
                    <input type="checkbox" formControlName="replyInPrivate" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Balas Grup WhatsApp</span>
                      <span class="block text-[11px] text-slate-500">Aktif di percakapan grup</span>
                    </div>
                    <input type="checkbox" formControlName="replyInGroups" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Wajib Prefix di Grup</span>
                      <span class="block text-[11px] text-slate-500">Hanya merespons awalan khusus</span>
                    </div>
                    <input type="checkbox" formControlName="groupTriggerPrefixOnly" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Analisis Foto / Screenshot</span>
                      <span class="block text-[11px] text-slate-500">Baca screenshot kendala wali (Vision)</span>
                    </div>
                    <input type="checkbox" formControlName="analyzeIncomingImages" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Pratinjau Media Otomatis</span>
                      <span class="block text-[11px] text-slate-500">Muat preview gambar &amp; video</span>
                    </div>
                    <input type="checkbox" formControlName="autoDownloadMediaPreviews" class="h-4 w-4 accent-[#00A884]" />
                  </label>

                  <label class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                    <div>
                      <span class="block text-xs font-semibold text-slate-900">Pesan Sambutan</span>
                      <span class="block text-[11px] text-slate-500">Sapa kontak baru otomatis</span>
                    </div>
                    <input type="checkbox" formControlName="welcomeMessageEnabled" class="h-4 w-4 accent-[#00A884]" />
                  </label>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label for="wf-group-prefix" class="block text-xs font-medium text-slate-700">
                      Prefix Khusus Grup
                    </label>
                    <input
                      id="wf-group-prefix"
                      type="text"
                      formControlName="groupPrefix"
                      placeholder="!osn"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div class="sm:col-span-2">
                    <label for="wf-welcome-text" class="block text-xs font-medium text-slate-700">
                      Template Pesan Sambutan
                    </label>
                    <input
                      id="wf-welcome-text"
                      type="text"
                      formControlName="welcomeMessageText"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>

                <div class="space-y-3 rounded-lg border border-slate-200 bg-white p-3.5">
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-center">
                    <div>
                      <label for="wf-filter-mode" class="block text-xs font-semibold text-slate-800">
                        Filter Kontak (Blacklist / Whitelist)
                      </label>
                      <p class="text-[11px] text-slate-500">
                        Batasi nomor mana saja yang dilayani oleh Bot AI.
                      </p>
                    </div>
                    <select
                      id="wf-filter-mode"
                      formControlName="contactFilterMode"
                      class="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="all">Izinkan Semua Kontak &amp; Grup</option>
                      <option value="blacklist">Blacklist (Abaikan nomor di bawah)</option>
                      <option value="whitelist">Whitelist (Hanya balas nomor di bawah)</option>
                    </select>
                  </div>

                  @if (settingsForm.controls.contactFilterMode.value !== 'all') {
                    <div>
                      <label for="wf-filter-list" class="block text-[11px] font-medium text-slate-700">
                        Daftar Nomor WhatsApp (pisahkan koma atau baris baru, mis. 628123456789)
                      </label>
                      <textarea
                        id="wf-filter-list"
                        rows="2"
                        formControlName="contactFilterText"
                        placeholder="6281234567890, 6285611223344"
                        class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                      ></textarea>
                    </div>
                  }
                </div>
              </div>

              <!-- SUB-SECTION 6: Template Follow-Up Fase 4 & Closing Tiket Final Fase 5 -->
              <div class="space-y-3 rounded-xl border border-slate-200 bg-slate-50/40 p-4">
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                  <div class="flex items-center gap-2">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] text-[#008069]">campaign</mat-icon>
                    <h4 class="text-xs font-bold uppercase tracking-wider text-slate-800">
                      6. Template Follow-Up Penyisihan (Fase 4) &amp; Closing Final (Fase 5)
                    </h4>
                  </div>
                  <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      formControlName="autoFollowupScheduleEnabled"
                      class="h-4 w-4 accent-[#00A884]"
                    />
                    <span>Jadwal Otomatis Aktif</span>
                  </label>
                </div>

                <div>
                  <label for="wf-h2-tpl" class="block text-xs font-medium text-slate-700">
                    Template Follow-Up H-2 Penyisihan (Belum Simulasi)
                  </label>
                  <textarea
                    id="wf-h2-tpl"
                    rows="2"
                    formControlName="followupH2Template"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>

                <div>
                  <label for="wf-dayh-tpl" class="block text-xs font-medium text-slate-700">
                    Template Panggilan Terakhir Hari H Penyisihan
                  </label>
                  <textarea
                    id="wf-dayh-tpl"
                    rows="2"
                    formControlName="followupDayHTemplate"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>

                <div>
                  <label for="wf-final-tpl" class="block text-xs font-medium text-slate-700">
                    Template Closing Tiket Babak Final (Fase 5 · Urgensi 48 Jam)
                  </label>
                  <textarea
                    id="wf-final-tpl"
                    rows="3"
                    formControlName="closingFinalTemplate"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>
              </div>

              <div class="flex justify-end pt-1">
                <button
                  type="submit"
                  data-testid="save-workflow-settings-btn"
                  [disabled]="savingSettings()"
                  class="inline-flex h-10 items-center gap-2 rounded-xl bg-[#00A884] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#008069] disabled:opacity-50"
                >
                  <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">save</mat-icon>
                  <span>{{ savingSettings() ? 'Menyimpan...' : 'Simpan Pengaturan Mesin Bot & Persona AI' }}</span>
                </button>
              </div>
            </form>
          </section>

          <!-- Workflow Rules Manager -->
          <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 class="text-base font-bold text-slate-900">
                  Alur Aturan Otomatis (Workflow Rules SOP)
                </h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Dievaluasi berurutan dari aturan teratas: Kendala FAQ → Fase 2 ('MAU'/'SUDAH') → Fase 3 ('GAS') → Fase 1 Prospek → AI Fallback.
                </p>
              </div>
              <button
                type="button"
                data-testid="add-workflow-rule-btn"
                (click)="openNewRuleForm()"
                class="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">add</mat-icon>
                <span>Aturan Baru</span>
              </button>
            </div>

            <!-- Inline Add/Edit Rule Form -->
            @if (showRuleEditor()) {
              <form
                [formGroup]="ruleForm"
                (ngSubmit)="onSaveRule()"
                data-testid="workflow-rule-form"
                class="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
              >
                <div class="flex items-center justify-between">
                  <h4 class="text-xs font-bold uppercase tracking-wider text-[#008069]">
                    {{ editingRuleId() ? 'Edit Aturan Workflow' : 'Buat Aturan Workflow Baru' }}
                  </h4>
                  <button
                    type="button"
                    (click)="showRuleEditor.set(false)"
                    class="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-white"
                    aria-label="Tutup editor aturan"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
                  </button>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label for="wf-rule-name" class="block text-xs font-medium text-slate-700">
                      Nama Aturan
                    </label>
                    <input
                      id="wf-rule-name"
                      type="text"
                      formControlName="name"
                      placeholder="Contoh: Auto-Balas Info Jadwal Tryout"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label for="wf-rule-scope" class="block text-xs font-medium text-slate-700">
                      Cakupan Chat
                    </label>
                    <select
                      id="wf-rule-scope"
                      formControlName="scope"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="all">Semua Chat (Pribadi &amp; Grup)</option>
                      <option value="private_only">Hanya Chat Pribadi</option>
                      <option value="group_only">Hanya Grup WhatsApp</option>
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label for="wf-rule-trigger" class="block text-xs font-medium text-slate-700">
                      Jenis Pemicu (Trigger)
                    </label>
                    <select
                      id="wf-rule-trigger"
                      formControlName="triggerType"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="keyword">Kata Kunci (mengandung kata)</option>
                      <option value="prefix">Awalan / Prefix (mis. !osn, /jadwal)</option>
                      <option value="media_image">Pesan Gambar / Foto Masuk</option>
                      <option value="any_text">Semua Pesan Teks Masuk</option>
                    </select>
                  </div>
                  <div>
                    <label for="wf-rule-pattern" class="block text-xs font-medium text-slate-700">
                      Pola Kata Kunci / Prefix (pisah koma)
                    </label>
                    <input
                      id="wf-rule-pattern"
                      type="text"
                      formControlName="triggerPattern"
                      placeholder="mis: mau, sudah, gas, lupa id"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label for="wf-rule-action" class="block text-xs font-medium text-slate-700">
                      Aksi Bot (Action)
                    </label>
                    <select
                      id="wf-rule-action"
                      formControlName="actionType"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    >
                      <option value="ai_reply">Jawab dengan Gemini AI</option>
                      <option value="fixed_template">Balas Template Teks Tetap</option>
                      <option value="command_route">Jalankan Router Perintah OSN</option>
                    </select>
                  </div>
                  <div>
                    <label for="wf-rule-delay" class="block text-xs font-medium text-slate-700">
                      Jeda Tambahan (detik)
                    </label>
                    <input
                      id="wf-rule-delay"
                      type="number"
                      min="0"
                      max="30"
                      formControlName="delaySeconds"
                      class="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label for="wf-rule-payload" class="block text-xs font-medium text-slate-700">
                    Isi Template Balasan atau Instruksi Prompt AI Khusus
                  </label>
                  <textarea
                    id="wf-rule-payload"
                    rows="3"
                    formControlName="actionPayload"
                    [placeholder]="'Variabel tersedia: [Variabel_Wali], [Variabel_Siswa], [Variabel_Jenjang], [Variabel_ID], {{link_pendaftaran}}, [Link Final]'"
                    class="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  ></textarea>
                </div>

                <div class="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    (click)="showRuleEditor.set(false)"
                    class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">close</mat-icon>
                    <span>Batal</span>
                  </button>
                  <button
                    type="submit"
                    [disabled]="savingRule() || ruleForm.invalid"
                    class="inline-flex items-center gap-1.5 rounded-lg bg-[#00A884] px-4 py-2 text-xs font-semibold text-white hover:bg-[#008069] disabled:opacity-50"
                  >
                    <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">check</mat-icon>
                    <span>{{ savingRule() ? 'Menyimpan...' : 'Simpan Aturan' }}</span>
                  </button>
                </div>
              </form>
            }

            <!-- Rules List -->
            <div class="mt-4 divide-y divide-slate-100" data-testid="workflow-rules-list">
              @for (rule of osnData.workflowConfig().rules; track rule.id) {
                <div class="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <span
                        class="truncate text-sm font-semibold"
                        [class]="rule.enabled ? 'text-slate-900' : 'text-slate-400 line-through'"
                      >
                        {{ rule.name }}
                      </span>
                      <span class="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {{ rule.hitCount }}x dipicu
                      </span>
                    </div>
                    <p class="mt-0.5 text-xs text-slate-500">
                      {{ formatTriggerLabel(rule.triggerType) }}
                      @if (rule.triggerPattern) {
                        <span class="font-mono text-slate-700">({{ rule.triggerPattern }})</span>
                      }
                      · {{ formatScopeLabel(rule.scope) }} · {{ formatActionLabel(rule.actionType) }}
                    </p>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      (click)="onToggleRule(rule.id)"
                      [attr.aria-label]="rule.enabled ? 'Nonaktifkan aturan' : 'Aktifkan aturan'"
                      class="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors"
                      [class]="
                        rule.enabled
                          ? 'border-emerald-200 bg-emerald-50 text-[#008069]'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      "
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">
                        {{ rule.enabled ? 'toggle_on' : 'toggle_off' }}
                      </mat-icon>
                      <span>{{ rule.enabled ? 'Aktif' : 'Nonaktif' }}</span>
                    </button>

                    <button
                      type="button"
                      (click)="openEditRuleForm(rule)"
                      aria-label="Edit aturan workflow"
                      class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">edit</mat-icon>
                    </button>

                    <button
                      type="button"
                      (click)="onDeleteRule(rule.id)"
                      aria-label="Hapus aturan workflow"
                      class="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                    >
                      <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">delete_outline</mat-icon>
                    </button>
                  </div>
                </div>
              } @empty {
                <p class="py-6 text-center text-xs text-slate-500">
                  Belum ada aturan workflow. Klik "Aturan Baru" untuk menambahkan.
                </p>
              }
            </div>
          </section>
        </div>

        <!-- Right Column: Sandbox Tester + Fase 4/5 Broadcast + State Tracking + Logs -->
        <div class="space-y-6 xl:col-span-5">
          <!-- Sandbox Tester -->
          <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div class="border-b border-slate-100 pb-3">
              <h3 class="text-base font-bold text-slate-900">
                Uji Simulasi Alur SOP &amp; Persona AI (Sandbox)
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Tes percakapan wali murid dari Fase 1, 2, 3, FAQ Kendala, hingga deteksi frustrasi 2x dan ekstraksi 4 variabel.
              </p>
            </div>

            <!-- Quick SOP Test Phrases -->
            <div class="mt-3 flex flex-wrap gap-1.5">
              @for (sample of sandboxSamples; track sample.label) {
                <button
                  type="button"
                  (click)="fillSandboxSample(sample.text)"
                  class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-[#00A884] hover:bg-[#E7FCE3]/60"
                >
                  <mat-icon class="!text-[13px] !w-[13px] !h-[13px] text-[#008069]">bolt</mat-icon>
                  <span>{{ sample.label }}</span>
                </button>
              }
            </div>

            <form [formGroup]="sandboxForm" (ngSubmit)="onRunSandbox()" class="mt-3 space-y-3">
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="sandboxForm.controls.isGroup.setValue(false)"
                  class="flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors"
                  [class]="
                    !sandboxForm.controls.isGroup.value
                      ? 'border-[#00A884] bg-[#E7FCE3] text-[#008069]'
                      : 'border-slate-200 bg-white text-slate-600'
                  "
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">person</mat-icon>
                  <span>Chat Pribadi</span>
                </button>
                <button
                  type="button"
                  (click)="sandboxForm.controls.isGroup.setValue(true)"
                  class="flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors"
                  [class]="
                    sandboxForm.controls.isGroup.value
                      ? 'border-[#00A884] bg-[#E7FCE3] text-[#008069]'
                      : 'border-slate-200 bg-white text-slate-600'
                  "
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">groups</mat-icon>
                  <span>Grup WhatsApp</span>
                </button>
              </div>

              <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label for="sb-phone" class="block text-xs font-medium text-slate-700">
                    Nomor / JID Uji
                  </label>
                  <input
                    id="sb-phone"
                    type="text"
                    formControlName="jidOrPhone"
                    class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                  />
                </div>
                <label class="mt-5 flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 h-9">
                  <input type="checkbox" formControlName="hasImage" class="h-4 w-4 accent-[#00A884]" />
                  <span class="text-xs font-medium text-slate-700">Sertakan Screenshot/Foto</span>
                </label>
              </div>

              <div>
                <label for="sb-text" class="block text-xs font-medium text-slate-700">
                  Simulasi Isi Pesan Masuk
                </label>
                <textarea
                  id="sb-text"
                  rows="2"
                  formControlName="text"
                  placeholder="Contoh: Halo! Bisa minta info lebih lanjut tentang ini?"
                  class="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                ></textarea>
              </div>

              <button
                type="submit"
                data-testid="run-workflow-sandbox-btn"
                [disabled]="testingSandbox()"
                class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">play_arrow</mat-icon>
                <span>{{ testingSandbox() ? 'Menjalankan Simulasi...' : 'Uji Respons Mesin & Persona' }}</span>
              </button>
            </form>

            @if (sandboxResult(); as res) {
              <div
                data-testid="workflow-sandbox-output"
                class="mt-4 rounded-xl border p-4 space-y-2.5"
                [class]="
                  res.allowed
                    ? 'border-emerald-200 bg-[#EFEAE2]'
                    : 'border-amber-200 bg-amber-50'
                "
              >
                @if (res.allowed) {
                  <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#008069]">
                    <span>
                      @if (res.handoffTriggered) {
                        Eskalasi Admin Manusia
                      } @else if (res.outsideHoursTriggered) {
                        Di Luar Jam Operasional
                      } @else {
                        Cocok: {{ res.matchedRule?.name || 'Persona AI SOP' }}
                      }
                    </span>
                    <span class="font-mono text-slate-600">{{ res.modelUsed }}</span>
                  </div>
                  <div class="rounded-lg rounded-tr-none bg-[#D9FDD3] p-3 text-xs leading-relaxed text-[#111B21] shadow-xs whitespace-pre-line">
                    {{ res.replyPreview }}
                  </div>

                  @if (res.participantState; as st) {
                    <div class="rounded-lg border border-emerald-200/80 bg-white/90 p-2.5 text-[11px] text-slate-700">
                      <p class="font-bold text-[#008069]">
                        Memori Terdeteksi ({{ formatPhaseLabel(st.phase) }})
                      </p>
                      <div class="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px]">
                        <span>Wali: {{ st.namaWali || '-' }}</span>
                        <span>Siswa: {{ st.namaSiswa || '-' }}</span>
                        <span>Jenjang: {{ st.jenjangKelas || '-' }}</span>
                        <span>ID: {{ st.idPeserta || '-' }}</span>
                      </div>
                    </div>
                  }
                } @else {
                  <div class="flex items-start gap-2 text-xs text-amber-900">
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px] shrink-0">block</mat-icon>
                    <div>
                      <p class="font-semibold">Pesan Diabaikan (Tidak Dibalas)</p>
                      <p class="mt-0.5 text-amber-800">{{ res.blockReason }}</p>
                    </div>
                  </div>
                }
              </div>
            }
          </section>

          <!-- Fase 4 & 5 Auto-Broadcast Trigger Panel -->
          <section
            class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            data-testid="followup-broadcast-section"
          >
            <div class="border-b border-slate-100 pb-3">
              <h3 class="text-base font-bold text-slate-900">
                Follow-Up Penyisihan &amp; Closing Tiket Final (Fase 4 &amp; 5)
              </h3>
              <p class="mt-0.5 text-xs text-slate-500">
                Kirim pengingat otomatis dengan variabel [Variabel_Siswa], [Variabel_ID], {{ '{{link_pendaftaran}}' }}, dan [Link Final] ke peserta di state tracker atau nomor spesifik.
              </p>
            </div>

            <div class="mt-3 space-y-3">
              <div>
                <label for="fu-target" class="block text-xs font-medium text-slate-700">
                  Target JID / Nomor Spesifik (kosongkan untuk broadcast semua state terdaftar)
                </label>
                <input
                  id="fu-target"
                  type="text"
                  [formControl]="followupTargetControl"
                  placeholder="Kosongkan untuk semua peserta terdaftar, atau isi 62812..."
                  class="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs text-slate-900 focus:border-[#00A884] focus:outline-none"
                />
              </div>

              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="trigger-followup-h2-btn"
                  [disabled]="dispatchingFollowup()"
                  (click)="onDispatchFollowup('h2')"
                  class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 whitespace-nowrap hover:border-[#00A884] hover:bg-[#E7FCE3] disabled:opacity-50"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] text-[#008069]">alarm</mat-icon>
                  <span>Follow-Up H-2</span>
                </button>
                <button
                  type="button"
                  data-testid="trigger-followup-dayh-btn"
                  [disabled]="dispatchingFollowup()"
                  (click)="onDispatchFollowup('dayh')"
                  class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-900 whitespace-nowrap hover:bg-amber-100 disabled:opacity-50"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">notification_important</mat-icon>
                  <span>Siaga Hari H</span>
                </button>
                <button
                  type="button"
                  data-testid="trigger-closing-final-btn"
                  [disabled]="dispatchingFollowup()"
                  (click)="onDispatchFollowup('closing_final')"
                  class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#00A884] px-3 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#008069] disabled:opacity-50"
                >
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">emoji_events</mat-icon>
                  <span>Closing Final</span>
                </button>
              </div>

              @if (followupPreview(); as fp) {
                <div
                  data-testid="followup-preview-box"
                  class="rounded-xl border border-emerald-200 bg-[#EFEAE2] p-3 text-xs space-y-1.5"
                >
                  <div class="flex items-center justify-between text-[11px] font-semibold text-[#008069]">
                    <span>Terkirim / Diproses ke {{ fp.sentCount }} kontak</span>
                    <span>{{ fp.deliveredViaWa ? 'WA Live' : 'Log Sistem' }}</span>
                  </div>
                  <div class="rounded-lg bg-[#D9FDD3] p-2.5 text-[#111B21] whitespace-pre-line leading-relaxed">
                    {{ fp.previewMessage }}
                  </div>
                </div>
              }
            </div>
          </section>

          <!-- Live Participant State Tracking Memory (4 Variabel SOP) -->
          <section
            class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
            data-testid="participant-states-section"
          >
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 class="text-base font-bold text-slate-900">
                  Memori Konteks Peserta (State Tracking)
                </h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Data otomatis: [Variabel_Wali], [Variabel_Siswa], [Variabel_Jenjang], [Variabel_ID] &amp; Fase Funnel.
                </p>
              </div>
              <span class="font-mono text-xs font-semibold text-[#008069] tabular-nums">
                {{ osnData.participantStates().length }} aktif
              </span>
            </div>

            <div class="mt-3 max-h-[280px] divide-y divide-slate-100 overflow-y-auto">
              @for (st of osnData.participantStates(); track st.jidOrPhone) {
                <div class="py-3 text-xs">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <p class="font-semibold text-slate-900 truncate">
                        {{ st.namaSiswa || st.senderName }}
                        <span class="font-mono text-[11px] text-[#008069]">
                          {{ st.idPeserta ? '· ' + st.idPeserta : '' }}
                        </span>
                      </p>
                      <p class="mt-0.5 text-[11px] text-slate-500 truncate">
                        Wali: {{ st.namaWali || '-' }} · Jenjang: {{ st.jenjangKelas || '-' }} · Gagal: {{ st.failedAttempts }}x
                      </p>
                      <p class="mt-0.5 font-mono text-[10px] text-slate-400 truncate">
                        {{ formatPhaseLabel(st.phase) }} · {{ st.jidOrPhone }}
                      </p>
                    </div>
                    <button
                      type="button"
                      (click)="onClearParticipantState(st.jidOrPhone)"
                      class="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50 shrink-0"
                    >
                      <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">restart_alt</mat-icon>
                      <span>Reset</span>
                    </button>
                  </div>
                </div>
              } @empty {
                <p class="py-6 text-center text-xs text-slate-500">
                  Belum ada memori peserta yang tersimpan. Mulai chat WA atau uji Sandbox untuk melacak variabel.
                </p>
              }
            </div>
          </section>

          <!-- Real-Time Workflow Execution Logs -->
          <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div class="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 class="text-base font-bold text-slate-900">Log Eksekusi Mesin Bot</h3>
                <p class="mt-0.5 text-xs text-slate-500">
                  Jejak eksekusi pesan WhatsApp masuk terbaru (termasuk di latar belakang).
                </p>
              </div>
              <span class="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                {{ osnData.workflowLogs().length }} log
              </span>
            </div>

            <div class="mt-3 max-h-[340px] divide-y divide-slate-100 overflow-y-auto">
              @for (log of osnData.workflowLogs(); track log.id) {
                <div class="py-2.5 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-semibold text-slate-900 truncate">{{ log.ruleName }}</span>
                    <span
                      class="font-mono text-[11px] font-semibold shrink-0"
                      [class]="log.status === 'terkirim' ? 'text-[#008069]' : 'text-slate-400'"
                    >
                      {{ log.status === 'terkirim' ? 'TERKIRIM' : 'DILEWATI' }}
                    </span>
                  </div>
                  <p class="mt-0.5 text-slate-600 truncate">
                    {{ log.senderName }} ({{ log.scope }}) · "{{ log.triggerText }}"
                  </p>
                  <p class="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                    {{ log.timestamp | date: 'dd/MM HH:mm:ss' }}
                  </p>
                </div>
              } @empty {
                <p class="py-8 text-center text-xs text-slate-500">
                  Belum ada pesan masuk yang diproses oleh mesin bot saat ini.
                </p>
              }
            </div>
          </section>
        </div>
      </div>
    </div>
  `,
})
export class WorkflowView {
  readonly osnData = inject(OsnData);
  private readonly fb = inject(FormBuilder);

  readonly thinkingLevels: AiThinkingPreset[] = ['LOW', 'MEDIUM', 'HIGH'];
  readonly personaPresets = PERSONA_PRESETS;
  readonly sandboxSamples = [
    {label: 'Fase 1: Prospek', text: 'Halo! Bisa minta info lebih lanjut tentang ini?'},
    {label: "Balas 'MAU'", text: 'MAU'},
    {label: "Balas 'SUDAH'", text: 'SUDAH'},
    {
      label: 'Kirim ID & Siswa',
      text: 'Nama saya Ibu Siti, nama ananda Ahmad Fauzi kelas 5 SD, ID Peserta OSN-2026-777',
    },
    {label: "Balas 'GAS'", text: 'GAS'},
    {label: 'Kendala Lupa ID', text: 'lupa id peserta pak'},
    {label: 'Kendala Gagal (Frustrasi)', text: 'gagal gak bisa dibuka terus nih'},
  ];

  readonly savingSettings = signal(false);
  readonly savingRule = signal(false);
  readonly testingSandbox = signal(false);
  readonly dispatchingFollowup = signal(false);
  readonly showRuleEditor = signal(false);
  readonly editingRuleId = signal<string | null>(null);
  readonly sandboxResult = signal<{
    allowed: boolean;
    blockReason: string | null;
    matchedRule: BotWorkflowRule | null;
    replyPreview: string | null;
    modelUsed: string | null;
    handoffTriggered?: boolean;
    outsideHoursTriggered?: boolean;
    participantState?: ParticipantConversationState;
  } | null>(null);
  readonly followupPreview = signal<{
    sentCount: number;
    previewMessage: string;
    deliveredViaWa: boolean;
  } | null>(null);

  readonly followupTargetControl = this.fb.nonNullable.control('');

  readonly enabledRulesCount = computed(
    () => this.osnData.workflowConfig().rules.filter((r) => r.enabled).length,
  );

  readonly settingsForm = this.fb.nonNullable.group({
    botPersonaName: ['Asisten AI OSN', [Validators.required]],
    botRoleTitle: [
      'Customer Service, Pemandu Pendaftaran, Edukator, dan Sales (Closing) OSN',
    ],
    organizationName: ['LKP PRESTASI NUSANTARA'],
    targetAudience: ['Orang tua/wali murid (Mayoritas awam teknologi)'],
    personaTone: ['sabar_hangat_humble' as PersonaTone],
    primaryLanguage: ['id' as PersonaLanguage],
    emojiUsage: ['ekspresif' as EmojiUsageMode],
    systemInstruction: ['', [Validators.required]],
    knowledgeBaseContext: [''],
    forbiddenTopics: [''],
    fallbackReplyText: [''],
    registrationPortalUrl: ['https://ujiancbt.ai.studio/'],
    finalRegistrationUrl: ['https://ujiancbt.ai.studio/'],
    oneStepAtATime: [false],
    visualAssistanceEnabled: [true],
    nonHallucinationGuard: [true],
    frustrationDetectionEnabled: [true],
    frustrationThreshold: [5],
    enableStateTracking: [true],
    autoFollowupScheduleEnabled: [false],
    followupH2Template: [''],
    followupDayHTemplate: [''],
    closingFinalTemplate: [''],
    thinkingLevel: ['LOW' as AiThinkingPreset],
    responseStyle: ['komunikatif' as 'ringkas' | 'terstruktur' | 'komunikatif' | 'mendalam'],
    maxContextMessages: [8],
    maxReplyChars: [850],
    cooldownSecondsPerUser: [0],
    humanHandoffKeywords: [
      'hubungi admin, bicara manusia, operator, tim pusat, minta cs',
    ],
    sendTypingPresence: [true],
    markMessagesAsRead: [true],
    workingHoursEnabled: [false],
    workingHoursStart: ['07:00'],
    workingHoursEnd: ['21:00'],
    outsideHoursMode: ['tetap_balas_ai' as OutsideHoursMode],
    outsideHoursMessage: [''],
    replyInPrivate: [true],
    replyInGroups: [true],
    groupTriggerPrefixOnly: [true],
    groupPrefix: ['!osn'],
    analyzeIncomingImages: [true],
    autoDownloadMediaPreviews: [true],
    welcomeMessageEnabled: [true],
    welcomeMessageText: [''],
    replyDelayMs: [600],
    contactFilterMode: ['all' as 'all' | 'blacklist' | 'whitelist'],
    contactFilterText: [''],
  });

  readonly ruleForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    triggerType: ['keyword' as WorkflowTriggerType],
    triggerPattern: [''],
    scope: ['all' as WorkflowScope],
    actionType: ['fixed_template' as WorkflowActionType],
    actionPayload: [''],
    delaySeconds: [0],
    enabled: [true],
  });

  readonly sandboxForm = this.fb.nonNullable.group({
    text: ['Halo! Bisa minta info lebih lanjut tentang ini?'],
    isGroup: [false],
    hasImage: [false],
    jidOrPhone: ['6281288990011@s.whatsapp.net'],
  });

  private hydratedUpdatedAt = '';

  constructor() {
    effect(() => {
      const cfg = this.osnData.workflowConfig();
      if (!cfg.updatedAt || cfg.updatedAt === this.hydratedUpdatedAt) return;
      this.hydratedUpdatedAt = cfg.updatedAt;
      this.settingsForm.patchValue({
        botPersonaName: cfg.botPersonaName,
        botRoleTitle: cfg.botRoleTitle,
        organizationName: cfg.organizationName,
        targetAudience: cfg.targetAudience,
        personaTone: cfg.personaTone,
        primaryLanguage: cfg.primaryLanguage,
        emojiUsage: cfg.emojiUsage,
        systemInstruction: cfg.systemInstruction,
        knowledgeBaseContext: cfg.knowledgeBaseContext,
        forbiddenTopics: cfg.forbiddenTopics,
        fallbackReplyText: cfg.fallbackReplyText,
        registrationPortalUrl: cfg.registrationPortalUrl,
        finalRegistrationUrl: cfg.finalRegistrationUrl,
        oneStepAtATime: cfg.oneStepAtATime,
        visualAssistanceEnabled: cfg.visualAssistanceEnabled,
        nonHallucinationGuard: cfg.nonHallucinationGuard,
        frustrationDetectionEnabled: cfg.frustrationDetectionEnabled,
        frustrationThreshold: cfg.frustrationThreshold,
        enableStateTracking: cfg.enableStateTracking,
        autoFollowupScheduleEnabled: cfg.autoFollowupScheduleEnabled,
        followupH2Template: cfg.followupH2Template,
        followupDayHTemplate: cfg.followupDayHTemplate,
        closingFinalTemplate: cfg.closingFinalTemplate,
        thinkingLevel: cfg.thinkingLevel,
        responseStyle: cfg.responseStyle,
        maxContextMessages: cfg.maxContextMessages,
        maxReplyChars: cfg.maxReplyChars,
        cooldownSecondsPerUser: cfg.cooldownSecondsPerUser,
        humanHandoffKeywords: cfg.humanHandoffKeywords,
        sendTypingPresence: cfg.sendTypingPresence,
        markMessagesAsRead: cfg.markMessagesAsRead,
        workingHoursEnabled: cfg.workingHoursEnabled,
        workingHoursStart: cfg.workingHoursStart,
        workingHoursEnd: cfg.workingHoursEnd,
        outsideHoursMode: cfg.outsideHoursMode,
        outsideHoursMessage: cfg.outsideHoursMessage,
        replyInPrivate: cfg.replyInPrivate,
        replyInGroups: cfg.replyInGroups,
        groupTriggerPrefixOnly: cfg.groupTriggerPrefixOnly,
        groupPrefix: cfg.groupPrefix,
        analyzeIncomingImages: cfg.analyzeIncomingImages,
        autoDownloadMediaPreviews: cfg.autoDownloadMediaPreviews,
        welcomeMessageEnabled: cfg.welcomeMessageEnabled,
        welcomeMessageText: cfg.welcomeMessageText,
        replyDelayMs: cfg.replyDelayMs,
        contactFilterMode: cfg.contactFilterMode,
        contactFilterText: cfg.contactFilterList.join(', '),
      });
    });
  }

  applyPersonaPreset(preset: PersonaPreset): void {
    this.settingsForm.patchValue(preset.patch);
    this.osnData.showBanner(
      'success',
      `Preset "${preset.label}" diterapkan ke form. Klik Simpan untuk mengaktifkan.`,
    );
  }

  fillSandboxSample(text: string): void {
    this.sandboxForm.controls.text.setValue(text);
  }

  formatUptime(seconds: number): string {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return `${h}j ${m}m`;
    if (m > 0) return `${m}m ${rem}d`;
    return `${rem}d`;
  }

  formatPhaseLabel(phase: FunnelPhase): string {
    switch (phase) {
      case 'prospek_iklan':
        return 'Fase 1: Prospek Iklan';
      case 'panduan_langkah_1':
        return 'Fase 2.1: Link Pendaftaran';
      case 'panduan_langkah_2':
        return 'Fase 2.2: Isi Form Daftar';
      case 'konfirmasi_id_simulasi':
        return 'Fase 3: Konfirmasi ID & Ajakan Simulasi';
      case 'siap_simulasi':
        return 'Fase 3: Login Ujian Simulasi';
      case 'penyisihan_reminder':
        return 'Fase 4: Follow-Up Penyisihan';
      case 'closing_final':
        return 'Fase 5: Closing Tiket Final';
    }
  }

  async toggleGlobalAutoReply(): Promise<void> {
    const current = this.osnData.botConfig().autoReplyEnabled;
    await this.osnData.updateBotConfig({autoReplyEnabled: !current});
  }

  openNewRuleForm(): void {
    this.editingRuleId.set(null);
    this.ruleForm.reset({
      name: '',
      triggerType: 'keyword',
      triggerPattern: '',
      scope: 'all',
      actionType: 'fixed_template',
      actionPayload: '',
      delaySeconds: 0,
      enabled: true,
    });
    this.showRuleEditor.set(true);
  }

  openEditRuleForm(rule: BotWorkflowRule): void {
    this.editingRuleId.set(rule.id);
    this.ruleForm.patchValue({
      name: rule.name,
      triggerType: rule.triggerType,
      triggerPattern: rule.triggerPattern,
      scope: rule.scope,
      actionType: rule.actionType,
      actionPayload: rule.actionPayload,
      delaySeconds: rule.delaySeconds,
      enabled: rule.enabled,
    });
    this.showRuleEditor.set(true);
  }

  async onSaveRule(): Promise<void> {
    if (this.ruleForm.invalid) return;
    this.savingRule.set(true);
    try {
      const val = this.ruleForm.getRawValue();
      await this.osnData.saveWorkflowRule({
        id: this.editingRuleId() ?? undefined,
        name: val.name,
        triggerType: val.triggerType,
        triggerPattern: val.triggerPattern,
        scope: val.scope,
        actionType: val.actionType,
        actionPayload: val.actionPayload,
        delaySeconds: Number(val.delaySeconds) || 0,
        enabled: val.enabled,
      });
      this.showRuleEditor.set(false);
    } finally {
      this.savingRule.set(false);
    }
  }

  async onToggleRule(id: string): Promise<void> {
    await this.osnData.toggleWorkflowRule(id);
  }

  async onDeleteRule(id: string): Promise<void> {
    await this.osnData.deleteWorkflowRule(id);
  }

  async onSaveSettings(): Promise<void> {
    if (this.settingsForm.invalid) return;
    this.savingSettings.set(true);
    try {
      const val = this.settingsForm.getRawValue();
      const contactFilterList = val.contactFilterText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      await this.osnData.updateWorkflowConfig({
        botPersonaName: val.botPersonaName,
        botRoleTitle: val.botRoleTitle,
        organizationName: val.organizationName,
        targetAudience: val.targetAudience,
        personaTone: val.personaTone,
        primaryLanguage: val.primaryLanguage,
        emojiUsage: val.emojiUsage,
        systemInstruction: val.systemInstruction,
        knowledgeBaseContext: val.knowledgeBaseContext,
        forbiddenTopics: val.forbiddenTopics,
        fallbackReplyText: val.fallbackReplyText,
        registrationPortalUrl: val.registrationPortalUrl,
        finalRegistrationUrl: val.finalRegistrationUrl,
        oneStepAtATime: val.oneStepAtATime,
        visualAssistanceEnabled: val.visualAssistanceEnabled,
        nonHallucinationGuard: val.nonHallucinationGuard,
        frustrationDetectionEnabled: val.frustrationDetectionEnabled,
        frustrationThreshold: Math.max(1, Number(val.frustrationThreshold) || 5),
        enableStateTracking: val.enableStateTracking,
        autoFollowupScheduleEnabled: val.autoFollowupScheduleEnabled,
        followupH2Template: val.followupH2Template,
        followupDayHTemplate: val.followupDayHTemplate,
        closingFinalTemplate: val.closingFinalTemplate,
        thinkingLevel: val.thinkingLevel,
        responseStyle: val.responseStyle,
        maxContextMessages: Number(val.maxContextMessages) || 0,
        maxReplyChars: Number(val.maxReplyChars) || 950,
        cooldownSecondsPerUser: Number(val.cooldownSecondsPerUser) || 0,
        humanHandoffKeywords: val.humanHandoffKeywords,
        sendTypingPresence: val.sendTypingPresence,
        markMessagesAsRead: val.markMessagesAsRead,
        workingHoursEnabled: val.workingHoursEnabled,
        workingHoursStart: val.workingHoursStart,
        workingHoursEnd: val.workingHoursEnd,
        outsideHoursMode: val.outsideHoursMode,
        outsideHoursMessage: val.outsideHoursMessage,
        replyInPrivate: val.replyInPrivate,
        replyInGroups: val.replyInGroups,
        groupTriggerPrefixOnly: val.groupTriggerPrefixOnly,
        groupPrefix: val.groupPrefix,
        analyzeIncomingImages: val.analyzeIncomingImages,
        autoDownloadMediaPreviews: val.autoDownloadMediaPreviews,
        welcomeMessageEnabled: val.welcomeMessageEnabled,
        welcomeMessageText: val.welcomeMessageText,
        replyDelayMs: Number(val.replyDelayMs) || 0,
        contactFilterMode: val.contactFilterMode,
        contactFilterList,
      });
    } finally {
      this.savingSettings.set(false);
    }
  }

  async onRunSandbox(): Promise<void> {
    this.testingSandbox.set(true);
    try {
      const val = this.sandboxForm.getRawValue();
      const res = await this.osnData.testWorkflowSandbox({
        text: val.text,
        isGroup: val.isGroup,
        hasImage: val.hasImage,
        jidOrPhone: val.jidOrPhone,
        senderName: 'Bunda/Ayah Uji',
      });
      this.sandboxResult.set(res);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal menjalankan simulasi workflow.',
      );
    } finally {
      this.testingSandbox.set(false);
    }
  }

  async onDispatchFollowup(stage: 'h2' | 'dayh' | 'closing_final'): Promise<void> {
    this.dispatchingFollowup.set(true);
    try {
      const target = this.followupTargetControl.value.trim();
      const res = await this.osnData.dispatchFollowupBroadcast({
        stage,
        targetJidOrPhone: target || undefined,
      });
      this.followupPreview.set(res);
    } catch (err: unknown) {
      const e = err as {error?: {error?: string}; message?: string};
      this.osnData.showBanner(
        'error',
        e?.error?.error || e?.message || 'Gagal memproses broadcast follow-up.',
      );
    } finally {
      this.dispatchingFollowup.set(false);
    }
  }

  async onClearParticipantState(jidOrPhone: string): Promise<void> {
    await this.osnData.clearParticipantState(jidOrPhone);
  }

  formatTriggerLabel(t: WorkflowTriggerType): string {
    switch (t) {
      case 'keyword':
        return 'Kata kunci';
      case 'prefix':
        return 'Prefix';
      case 'media_image':
        return 'Gambar masuk';
      case 'any_text':
        return 'Semua teks';
    }
  }

  formatScopeLabel(s: WorkflowScope): string {
    switch (s) {
      case 'all':
        return 'Semua chat';
      case 'private_only':
        return 'Pribadi saja';
      case 'group_only':
        return 'Grup saja';
    }
  }

  formatActionLabel(a: WorkflowActionType): string {
    switch (a) {
      case 'ai_reply':
        return 'Balas Gemini AI';
      case 'fixed_template':
        return 'Template tetap';
      case 'command_route':
        return 'Router perintah';
    }
  }
}
