import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {AnalyticsView} from './components/analytics-view';
import {AutomationView} from './components/automation-view';
import {BroadcastView} from './components/broadcast-view';
import {IntegrationsView} from './components/integrations-view';
import {LegacyFollowupView} from './components/legacy-followup-view';
import {ManualRegistrationsView} from './components/manual-registrations-view';
import {WarmingView} from './components/warming-view';
import {WhatsappBotPanel} from './components/whatsapp-bot-panel';
import {WorkflowView} from './components/workflow-view';
import {FirebaseClient} from './services/firebase-client';
import {OsnData} from './services/osn-data';

type ActiveTab =
  | 'bot'
  | 'automation'
  | 'broadcast'
  | 'legacy-followup'
  | 'manual-registrations'
  | 'workflow'
  | 'warming'
  | 'analytics'
  | 'integrations';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [
    MatIconModule,
    WhatsappBotPanel,
    AutomationView,
    BroadcastView,
    LegacyFollowupView,
    ManualRegistrationsView,
    WorkflowView,
    WarmingView,
    AnalyticsView,
    IntegrationsView,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly osnData = inject(OsnData);
  readonly firebase = inject(FirebaseClient);

  readonly activeTab = signal<ActiveTab>('bot');
  readonly mobileMenuOpen = signal(false);

  readonly navItems: {id: ActiveTab; label: string; icon: string}[] = [
    {id: 'bot', label: 'Bot WhatsApp OSN', icon: 'chat'},
    {id: 'automation', label: 'Automation', icon: 'bolt'},
    {id: 'broadcast', label: 'Broadcast Pesan', icon: 'campaign'},
    {id: 'legacy-followup', label: 'Follow-Up Lead Lama', icon: 'groups'},
    {id: 'manual-registrations', label: 'Daftar Manual WA', icon: 'assignment_ind'},
    {id: 'workflow', label: 'Workflow & AI Bot', icon: 'account_tree'},
    {id: 'warming', label: 'Warm Pesan', icon: 'local_fire_department'},
    {id: 'analytics', label: 'Analitik Pesan', icon: 'analytics'},
    {id: 'integrations', label: 'Gateway WA & API', icon: 'hub'},
  ];

  readonly activeTabTitle = computed(() => {
    const found = this.navItems.find((item) => item.id === this.activeTab());
    return found?.label ?? 'Bot WhatsApp OSN';
  });

  readonly showWhatsappGateFullscreen = computed(() => false);

  selectTab(tab: ActiveTab): void {
    this.activeTab.set(tab);
    this.mobileMenuOpen.set(false);
  }
}
