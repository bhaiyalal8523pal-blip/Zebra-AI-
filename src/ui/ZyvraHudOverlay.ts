import {
  CREATOR_IDENTITY,
  QUICK_COMMAND_PRESETS,
  ROOM_LIGHTING_PRESETS,
  WORKSTATION_METADATA,
} from '../constants';
import type { AiAgentModule, ZyvraSnapshot } from '../modules/AiAgentModule';
import type { DrawerTab, LanguageMode } from '../types';
import { OutfitPanel } from './OutfitPanel';
import { CodingWorkstationTab } from './tabs/CodingWorkstationTab';
import { ControlCenterTab } from './tabs/ControlCenterTab';
import { DataTab } from './tabs/DataTab';
import { DeliverableTab } from './tabs/DeliverableTab';
import { GuardTab } from './tabs/GuardTab';
import { LiveTab } from './tabs/LiveTab';
import { ModulesTab } from './tabs/ModulesTab';
import { MusicStudioTab } from './tabs/MusicStudioTab';
import { PhotoStudioTab } from './tabs/PhotoStudioTab';
import { StudioTab } from './tabs/StudioTab';
import { VideoStudioTab } from './tabs/VideoStudioTab';
import { VisionTab } from './tabs/VisionTab';

const STATE_LABELS: Record<
  ZyvraSnapshot['agentState'],
  { label: string; badgeClass: string; activePulse: boolean }
> = {
  idle: {
    label: 'READY',
    badgeClass: 'border-cyan-500/45 bg-cyan-950/50 text-cyan-200',
    activePulse: false,
  },
  listening: {
    label: 'LISTENING',
    badgeClass: 'border-rose-500/70 bg-rose-950/70 text-rose-200',
    activePulse: true,
  },
  thinking: {
    label: 'THINKING',
    badgeClass: 'border-purple-400/70 bg-purple-900/60 text-purple-100',
    activePulse: true,
  },
  planning: {
    label: 'PLANNING',
    badgeClass: 'border-fuchsia-500/60 bg-fuchsia-950/60 text-fuchsia-200',
    activePulse: true,
  },
  executing: {
    label: 'EXECUTING',
    badgeClass: 'border-rose-500/70 bg-rose-900/60 text-rose-100',
    activePulse: true,
  },
  paused: {
    label: 'PAUSED',
    badgeClass: 'border-slate-600 bg-slate-900 text-slate-300',
    activePulse: false,
  },
  speaking: {
    label: 'SPEAKING',
    badgeClass: 'border-purple-400/70 bg-purple-950/70 text-purple-100',
    activePulse: true,
  },
  awaiting_permission: {
    label: 'SECURITY GATE',
    badgeClass: 'border-red-500/80 bg-red-950/80 text-red-200',
    activePulse: true,
  },
  error: {
    label: 'ATTENTION',
    badgeClass: 'border-red-500/70 bg-red-950/70 text-red-200',
    activePulse: false,
  },
};

const NAV_TABS: Array<{ id: DrawerTab; label: string }> = [
  { id: 'live', label: 'Voice AI' },
  { id: 'photo', label: 'Photo' },
  { id: 'video', label: 'Video' },
  { id: 'android', label: 'Android' },
  { id: 'website', label: 'Website' },
  { id: 'coding', label: 'Coding' },
  { id: 'music', label: 'Music' },
  { id: 'vision', label: 'Vision' },
  { id: 'modules', label: '18 Modules' },
  { id: 'data', label: 'Memory' },
  { id: 'guard', label: 'Guard' },
  { id: 'control', label: 'Control Center' },
];

/**
 * JEBRA AI 3D Computer Operating Environment HUD.
 * Coordinates top command bar, workstation nav dock, character posture controls,
 * RGB lighting cycler, animated toast stack, slide-over workstation drawers,
 * bottom voice/text command dock, and security confirmation modal.
 */
export class ZyvraHudOverlay {
  private root: HTMLDivElement;
  private statePillEl!: HTMLDivElement;
  private stateBadgeEl!: HTMLSpanElement;
  private deskBadgeEl!: HTMLSpanElement;
  private trialHeaderBadgeEl!: HTMLSpanElement;
  private apiBadgeEl!: HTMLButtonElement;
  private privacySensorEl!: HTMLSpanElement;
  private emergencyHeaderBtn!: HTMLButtonElement;
  private postureStandBtn!: HTMLButtonElement;
  private postureSitBtn!: HTMLButtonElement;
  private rgbCycleBtn!: HTMLButtonElement;
  private outfitToggleBtn!: HTMLButtonElement;
  private ttsToggleBtn!: HTMLButtonElement;
  private fullscreenBtn!: HTMLButtonElement;
  private dockToggleBtn!: HTMLButtonElement;
  private outfitPanel!: OutfitPanel;

  private overviewNavBtn!: HTMLButtonElement;
  private drawerTitleEl!: HTMLSpanElement;
  private toastStackEl!: HTMLDivElement;

  private footerEl!: HTMLElement;
  private presetRowEl!: HTMLDivElement;
  private dockCollapsed = false;
  private drawerExpandedMobile = false;
  private drawerExpandBtn!: HTMLButtonElement;
  private navEl!: HTMLElement;
  private bannerBoxEl!: HTMLDivElement;

  private liveVoiceBtn!: HTMLButtonElement;
  private dictateBtn!: HTMLButtonElement;
  private langSelect!: HTMLSelectElement;
  private commandForm!: HTMLFormElement;
  private commandInput!: HTMLInputElement;
  private executeBtn!: HTMLButtonElement;

  private progressTitleEl!: HTMLSpanElement;
  private progressPctEl!: HTMLSpanElement;
  private progressFillEl!: HTMLDivElement;
  private dockPauseBtn!: HTMLButtonElement;
  private dockStopBtn!: HTMLButtonElement;

  private drawerEl!: HTMLElement;
  private drawerBodyEl!: HTMLDivElement;
  private tabButtons = new Map<DrawerTab, HTMLButtonElement>();
  private tabViews!: Record<
    DrawerTab,
    { element: HTMLElement; update: (snap: ZyvraSnapshot) => void }
  >;

  private securityModalEl!: HTMLElement;
  private securityDescEl!: HTMLParagraphElement;
  private securityReasonEl!: HTMLParagraphElement;
  private securityApproveBtn!: HTMLButtonElement;
  private securityDenyBtn!: HTMLButtonElement;

  private latestSnapshot: ZyvraSnapshot | null = null;
  private lastBannerKey = '';
  private lastToastKey = '';
  private lastNavScrollKey = '';
  private unsubscribe?: () => void;

  constructor(private agent: AiAgentModule) {
    this.root = document.createElement('div');
    this.root.id = 'jebra-hud-root';
    this.root.className =
      'fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-1.5 sm:p-3.5 select-none overflow-hidden';
    this.buildDom();
    document.body.appendChild(this.root);
    this.unsubscribe = this.agent.subscribe((snap) => this.render(snap));
  }

  private buildDom(): void {
    // 1. JEBRA AI Cyber Obsidian Command Header
    const header = document.createElement('header');
    header.className =
      'jebra-obsidian pointer-events-auto flex flex-col gap-1 sm:gap-1.5 rounded-2xl border px-2 py-1.5 sm:px-3.5 sm:py-2 max-w-full';

    const topRow = document.createElement('div');
    topRow.className = 'flex flex-wrap items-center justify-between gap-1 sm:gap-1.5 min-w-0';

    const brandCluster = document.createElement('div');
    brandCluster.className = 'flex items-center gap-2 min-w-0 shrink-0';

    const emblemBadge = document.createElement('span');
    emblemBadge.className =
      'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/35 via-purple-600/35 to-rose-500/35 border border-cyan-400/60 text-cyan-200 text-xs font-display font-bold shadow-[0_0_12px_rgba(6,182,212,0.35)]';
    emblemBadge.textContent = 'JX';
    emblemBadge.setAttribute('aria-hidden', 'true');

    const titleWrap = document.createElement('div');
    titleWrap.className = 'min-w-0';
    const titleEl = document.createElement('h1');
    titleEl.className =
      'font-display text-sm sm:text-base font-bold tracking-wider text-slate-50 leading-tight whitespace-nowrap';
    titleEl.textContent = 'JEBRA AI';
    const subEl = document.createElement('p');
    subEl.className = 'text-[10px] sm:text-[11px] text-cyan-200/80 whitespace-nowrap truncate max-w-[165px] sm:max-w-none';
    subEl.textContent = `3D AI OS · ${CREATOR_IDENTITY.creatorName}`;
    titleWrap.append(titleEl, subEl);
    brandCluster.append(emblemBadge, titleWrap);

    const statusCluster = document.createElement('div');
    statusCluster.className = 'flex flex-wrap items-center justify-end gap-1 ml-auto min-w-0';

    this.statePillEl = document.createElement('div');
    this.statePillEl.className =
      'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-mono border-cyan-500/45 bg-cyan-950/50 text-cyan-200';
    this.stateBadgeEl = document.createElement('span');
    this.stateBadgeEl.textContent = 'READY';
    this.statePillEl.appendChild(this.stateBadgeEl);

    this.deskBadgeEl = document.createElement('span');
    this.deskBadgeEl.className =
      'inline-flex items-center rounded-lg border border-purple-500/35 bg-[#080d1e] px-2 py-1 text-[10px] font-mono text-purple-200';
    this.deskBadgeEl.textContent = 'ROOM · STANDING';

    this.trialHeaderBadgeEl = document.createElement('span');
    this.trialHeaderBadgeEl.className =
      'hidden md:inline-flex items-center rounded-lg border border-amber-500/45 bg-amber-950/40 px-2 py-1 text-[10px] font-mono text-amber-200';
    this.trialHeaderBadgeEl.textContent = '7D TRIAL';

    this.apiBadgeEl = document.createElement('button');
    this.apiBadgeEl.type = 'button';
    this.apiBadgeEl.className =
      'inline-flex items-center min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-500/35 bg-black/60 px-2 py-1 text-[10px] font-mono text-cyan-200 hover:border-cyan-300 transition';
    this.apiBadgeEl.textContent = 'DEMO MODE';
    this.apiBadgeEl.setAttribute('aria-label', 'Open API Key and Demo Mode Transparency Matrix');
    this.apiBadgeEl.addEventListener('click', () => this.agent.setDrawer(true, 'control'));

    this.privacySensorEl = document.createElement('span');
    this.privacySensorEl.className =
      'hidden items-center rounded-lg border border-rose-500/60 bg-rose-600/25 px-2 py-1 text-[10px] font-mono text-rose-200 animate-pulse';

    this.emergencyHeaderBtn = document.createElement('button');
    this.emergencyHeaderBtn.type = 'button';
    this.emergencyHeaderBtn.className =
      'hidden min-h-[34px] whitespace-nowrap rounded-lg border border-rose-500/80 bg-rose-600 hover:bg-rose-500 px-2 py-1 text-[11px] font-bold text-white transition';
    this.emergencyHeaderBtn.textContent = '⏹ STOP';
    this.emergencyHeaderBtn.setAttribute('aria-label', 'Emergency stop all active tasks and sensors');
    this.emergencyHeaderBtn.addEventListener('click', () => this.agent.emergencyStopAll());

    this.postureStandBtn = this.makeHeaderBtn('Stand', 'Command character to stand', () =>
      this.agent.commandCharacter('standing')
    );
    this.postureSitBtn = this.makeHeaderBtn('Sit Desk', 'Command character to sit and type at active desk', () => {
      const ws = this.latestSnapshot?.activeWorkstation;
      if (!ws || ws === 'overview') {
        this.agent.focusWorkstation('coding', {
          posture: 'sitting',
          openDrawer: false,
          quiet: true,
        });
      } else {
        this.agent.commandCharacter('sitting');
      }
    });

    this.rgbCycleBtn = this.makeHeaderBtn('🎨 RGB', 'Cycle 3D room RGB lighting preset', () => {
      const curr = this.latestSnapshot?.roomLightingPreset ?? 'cyber_cyan';
      const idx = ROOM_LIGHTING_PRESETS.findIndex((p) => p.id === curr);
      const next = ROOM_LIGHTING_PRESETS[(idx + 1) % ROOM_LIGHTING_PRESETS.length];
      this.agent.setRoomLighting(next.id);
    });

    this.outfitToggleBtn = document.createElement('button');
    this.outfitToggleBtn.type = 'button';
    this.outfitToggleBtn.className =
      'min-h-[34px] whitespace-nowrap rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-100 transition';
    this.outfitToggleBtn.textContent = '👗 Outfit';
    this.outfitToggleBtn.setAttribute('aria-label', 'Customize JEBRA character outfit');
    this.outfitToggleBtn.addEventListener('click', () => {
      const next = !(this.latestSnapshot?.outfitPanelOpen ?? false);
      this.agent.setOutfitPanelOpen(next);
    });

    this.ttsToggleBtn = this.makeHeaderBtn('🔊 Voice', 'Toggle Hindi and English Voice Output', () => {
      const next = !(this.latestSnapshot?.ttsEnabled ?? true);
      this.agent.setTtsEnabled(next);
    });

    this.fullscreenBtn = this.makeHeaderBtn('⛶ Full', 'Toggle fullscreen display mode', () => {
      void this.toggleFullscreen();
    });
    this.fullscreenBtn.classList.add('hidden', 'sm:inline-flex', 'items-center');

    this.dockToggleBtn = this.makeHeaderBtn('3D View', 'Toggle bottom command dock visibility', () => {
      this.dockCollapsed = !this.dockCollapsed;
      this.footerEl.classList.toggle('hidden', this.dockCollapsed);
      this.dockToggleBtn.textContent = this.dockCollapsed ? 'Show Bar' : '3D View';
    });

    statusCluster.append(
      this.statePillEl,
      this.deskBadgeEl,
      this.trialHeaderBadgeEl,
      this.apiBadgeEl,
      this.privacySensorEl,
      this.emergencyHeaderBtn,
      this.postureStandBtn,
      this.postureSitBtn,
      this.rgbCycleBtn,
      this.outfitToggleBtn,
      this.ttsToggleBtn,
      this.fullscreenBtn,
      this.dockToggleBtn
    );
    topRow.append(brandCluster, statusCluster);

    // Single-line horizontally scrollable workstation nav rail with mobile step arrows
    const navWrap = document.createElement('div');
    navWrap.className = 'flex items-center gap-1 max-w-full min-w-0';

    const navLeftBtn = document.createElement('button');
    navLeftBtn.type = 'button';
    navLeftBtn.textContent = '‹';
    navLeftBtn.setAttribute('aria-label', 'Scroll workstation tabs left');
    navLeftBtn.className =
      'sm:hidden shrink-0 inline-flex items-center justify-center h-[32px] w-7 rounded-lg border border-cyan-500/35 bg-[#080d1e] text-cyan-200 font-bold hover:border-cyan-400 transition';
    navLeftBtn.addEventListener('click', () => {
      this.navEl.scrollBy({ left: -160, behavior: 'smooth' });
    });

    this.navEl = document.createElement('nav');
    this.navEl.className = 'no-scrollbar flex flex-1 min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5';
    this.navEl.setAttribute('aria-label', 'JEBRA AI 3D Workstations and Panels');

    this.overviewNavBtn = document.createElement('button');
    this.overviewNavBtn.type = 'button';
    this.overviewNavBtn.textContent = '🖥️ 3D Room';
    this.overviewNavBtn.setAttribute('aria-label', 'Return to 3D Room Overview');
    this.overviewNavBtn.className =
      'whitespace-nowrap shrink-0 min-h-[32px] sm:min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-bold border border-cyan-400/75 bg-cyan-500/20 text-cyan-100 transition';
    this.overviewNavBtn.addEventListener('click', () => {
      this.agent.focusWorkstation('overview');
    });
    this.navEl.appendChild(this.overviewNavBtn);

    for (const t of NAV_TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = t.label;
      btn.dataset.navTab = t.id;
      btn.className =
        'whitespace-nowrap shrink-0 min-h-[32px] sm:min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium border border-purple-500/25 bg-[#0a0f21] text-slate-300 hover:text-white hover:border-cyan-400/60 transition';
      btn.addEventListener('click', () => {
        this.agent.setDrawer(true, t.id);
      });
      this.tabButtons.set(t.id, btn);
      this.navEl.appendChild(btn);
    }

    const navRightBtn = document.createElement('button');
    navRightBtn.type = 'button';
    navRightBtn.textContent = '›';
    navRightBtn.setAttribute('aria-label', 'Scroll workstation tabs right');
    navRightBtn.className =
      'sm:hidden shrink-0 inline-flex items-center justify-center h-[32px] w-7 rounded-lg border border-cyan-500/35 bg-[#080d1e] text-cyan-200 font-bold hover:border-cyan-400 transition';
    navRightBtn.addEventListener('click', () => {
      this.navEl.scrollBy({ left: 160, behavior: 'smooth' });
    });

    navWrap.append(navLeftBtn, this.navEl, navRightBtn);
    header.append(topRow, navWrap);

    // 2. Middle Workspace Area: Toast Stack + Slide-Over Drawer + Outfit Panel
    const middleArea = document.createElement('div');
    middleArea.className =
      'relative flex-1 min-h-0 flex justify-end items-stretch py-1 sm:py-2 pointer-events-none';

    this.toastStackEl = document.createElement('div');
    this.toastStackEl.setAttribute('aria-live', 'polite');
    this.toastStackEl.className =
      'pointer-events-none absolute top-1.5 right-2 max-w-[260px] sm:top-2 sm:left-2 sm:right-auto sm:max-w-none sm:w-80 z-30 flex flex-col gap-1.5';

    this.drawerEl = document.createElement('aside');
    this.drawerEl.setAttribute('aria-label', 'JEBRA AI Workstation Panel');
    this.drawerEl.className =
      'jebra-obsidian jebra-panel-enter pointer-events-auto hidden self-end sm:self-stretch w-full sm:max-w-[530px] h-[min(100%,56vh)] sm:h-auto sm:max-h-full flex-col rounded-2xl border overflow-hidden';

    const drawerHeader = document.createElement('div');
    drawerHeader.className =
      'flex items-center justify-between gap-2 border-b border-cyan-500/25 px-3 py-1.5 sm:px-3.5 sm:py-2 bg-[#060a17] shrink-0';
    this.drawerTitleEl = document.createElement('span');
    this.drawerTitleEl.className =
      'font-display text-xs font-bold uppercase tracking-wider text-cyan-200 truncate min-w-0';
    this.drawerTitleEl.textContent = 'JEBRA AI WORKSTATION';

    const drawerHeadActions = document.createElement('div');
    drawerHeadActions.className = 'flex items-center gap-1.5 shrink-0';

    this.drawerExpandBtn = document.createElement('button');
    this.drawerExpandBtn.type = 'button';
    this.drawerExpandBtn.className =
      'sm:hidden min-h-[32px] rounded-lg border border-purple-500/40 bg-[#0e152b] px-2.5 py-1 text-[11px] font-semibold text-purple-200 hover:border-cyan-400 transition';
    this.drawerExpandBtn.textContent = '⤢ Full';
    this.drawerExpandBtn.setAttribute('aria-label', 'Toggle full-height drawer on mobile');
    this.drawerExpandBtn.addEventListener('click', () => {
      this.drawerExpandedMobile = !this.drawerExpandedMobile;
      this.applyDrawerSizeClass();
    });

    const closeDrawerBtn = document.createElement('button');
    closeDrawerBtn.type = 'button';
    closeDrawerBtn.className =
      'min-h-[32px] sm:min-h-[34px] rounded-lg border border-cyan-500/35 bg-[#0e152b] px-2.5 sm:px-3 py-1 text-xs font-semibold text-slate-100 hover:border-rose-500/60 hover:text-white transition';
    closeDrawerBtn.textContent = 'Back to Room';
    closeDrawerBtn.setAttribute('aria-label', 'Close workstation drawer and return to 3D overview');
    closeDrawerBtn.addEventListener('click', () => this.agent.focusWorkstation('overview'));
    drawerHeadActions.append(this.drawerExpandBtn, closeDrawerBtn);
    drawerHeader.append(this.drawerTitleEl, drawerHeadActions);

    this.drawerBodyEl = document.createElement('div');
    this.drawerBodyEl.className = 'jebra-scroll flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 text-sm';

    this.tabViews = {
      live: new LiveTab(this.agent),
      photo: new PhotoStudioTab(this.agent),
      video: new VideoStudioTab(this.agent),
      android: new DeliverableTab(this.agent, 'android'),
      website: new DeliverableTab(this.agent, 'website'),
      coding: new CodingWorkstationTab(this.agent),
      music: new MusicStudioTab(this.agent),
      vision: new VisionTab(this.agent),
      studio: new StudioTab(this.agent),
      deliverable: new DeliverableTab(this.agent, 'all'),
      modules: new ModulesTab(this.agent),
      data: new DataTab(this.agent),
      guard: new GuardTab(this.agent),
      control: new ControlCenterTab(this.agent),
    };
    for (const view of Object.values(this.tabViews)) {
      view.element.classList.add('hidden');
      this.drawerBodyEl.appendChild(view.element);
    }

    this.drawerEl.append(drawerHeader, this.drawerBodyEl);
    this.outfitPanel = new OutfitPanel(this.agent);
    middleArea.append(this.toastStackEl, this.outfitPanel.element, this.drawerEl);

    // 3. Bottom Compact Voice-First Neon Command Dock (Responsive >= 44px touch targets on primary action buttons)
    this.footerEl = document.createElement('footer');
    this.footerEl.className =
      'jebra-obsidian pointer-events-auto mx-auto w-full max-w-3xl rounded-2xl border p-2 sm:p-3 space-y-1.5 sm:space-y-2';

    this.bannerBoxEl = document.createElement('div');
    this.bannerBoxEl.className = 'hidden';

    const progressWrap = document.createElement('div');
    progressWrap.className = 'space-y-1';
    const progressTop = document.createElement('div');
    progressTop.className = 'flex items-center justify-between gap-2 text-xs';
    this.progressTitleEl = document.createElement('span');
    this.progressTitleEl.className = 'text-slate-200 truncate flex-1';
    this.progressTitleEl.textContent = 'तैयार है — बोलें, लिखें या 3D डेस्क पर क्लिक करें।';

    const progressRight = document.createElement('div');
    progressRight.className = 'flex items-center gap-1.5 shrink-0';

    this.dockPauseBtn = document.createElement('button');
    this.dockPauseBtn.type = 'button';
    this.dockPauseBtn.className =
      'hidden rounded-lg px-2 py-1 text-[11px] font-bold bg-purple-600/25 text-purple-200 border border-purple-500/50';
    this.dockPauseBtn.textContent = '⏸ Pause';
    this.dockPauseBtn.addEventListener('click', () => {
      if (this.latestSnapshot?.agentState === 'paused') this.agent.resumeTask();
      else this.agent.pauseTask();
    });

    this.dockStopBtn = document.createElement('button');
    this.dockStopBtn.type = 'button';
    this.dockStopBtn.className =
      'hidden rounded-lg px-2 py-1 text-[11px] font-bold bg-rose-600/25 text-rose-200 border border-rose-500/60';
    this.dockStopBtn.textContent = '⏹ Stop';
    this.dockStopBtn.addEventListener('click', () => this.agent.emergencyStopAll());

    this.progressPctEl = document.createElement('span');
    this.progressPctEl.className = 'font-mono tabular-nums text-cyan-300 font-semibold';
    this.progressPctEl.textContent = '0%';
    progressRight.append(this.dockPauseBtn, this.dockStopBtn, this.progressPctEl);
    progressTop.append(this.progressTitleEl, progressRight);

    const track = document.createElement('div');
    track.className = 'h-1.5 w-full rounded-full bg-[#0c1328] overflow-hidden';
    this.progressFillEl = document.createElement('div');
    this.progressFillEl.className =
      'h-full w-0 rounded-full bg-gradient-to-r from-cyan-400 via-purple-500 to-rose-500 transition-all duration-200';
    track.appendChild(this.progressFillEl);
    progressWrap.append(progressTop, track);

    this.presetRowEl = document.createElement('div');
    this.presetRowEl.className = 'flex items-center gap-1.5 max-w-full';

    const chipRail = document.createElement('div');
    chipRail.className = 'no-scrollbar flex flex-1 min-w-0 items-center gap-1.5 overflow-x-auto';
    for (const preset of QUICK_COMMAND_PRESETS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = preset.label;
      chip.className =
        'whitespace-nowrap shrink-0 rounded-lg border border-cyan-500/25 bg-[#0a1022] hover:border-cyan-400 px-2.5 py-1 text-[11px] text-slate-200 transition';
      chip.addEventListener('click', () => {
        this.commandInput.value = preset.command;
        void this.agent.executeCommand(preset.command);
      });
      chipRail.appendChild(chip);
    }

    this.langSelect = document.createElement('select');
    this.langSelect.setAttribute('aria-label', 'Language Mode');
    this.langSelect.className =
      'shrink-0 min-h-[34px] rounded-lg border border-cyan-500/40 bg-[#0a1022] px-2 py-1 text-[11px] text-cyan-200 focus:border-rose-500 focus:outline-none';
    this.langSelect.innerHTML = `
      <option value="bilingual">HI + EN</option>
      <option value="hinglish">Hinglish</option>
      <option value="hindi">हिंदी</option>
      <option value="english">English</option>
    `;
    this.langSelect.addEventListener('change', () => {
      this.agent.setLanguageMode(this.langSelect.value as LanguageMode);
    });
    this.presetRowEl.append(chipRail, this.langSelect);

    this.commandForm = document.createElement('form');
    this.commandForm.className = 'flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2';
    this.commandForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = this.commandInput.value.trim();
      if (!val) return;
      this.commandInput.value = '';
      void this.agent.executeCommand(val);
    });

    this.dictateBtn = document.createElement('button');
    this.dictateBtn.type = 'button';
    this.dictateBtn.className =
      'min-h-[44px] whitespace-nowrap shrink-0 rounded-xl border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-semibold text-rose-200 transition';
    this.dictateBtn.textContent = '🎤 बोलें';
    this.dictateBtn.setAttribute('aria-label', 'Speak Hindi, Hinglish, or English voice command');
    this.dictateBtn.addEventListener('click', () => this.agent.toggleDictation());

    this.liveVoiceBtn = document.createElement('button');
    this.liveVoiceBtn.type = 'button';
    this.liveVoiceBtn.className =
      'min-h-[44px] whitespace-nowrap shrink-0 rounded-xl border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-2 text-xs font-semibold text-cyan-200 transition';
    this.liveVoiceBtn.textContent = 'Live Voice';
    this.liveVoiceBtn.setAttribute('aria-label', 'Toggle Gemini Live real-time voice conversation');
    this.liveVoiceBtn.addEventListener('click', () => void this.agent.toggleLiveVoiceSession());

    const inputLabel = document.createElement('label');
    inputLabel.htmlFor = 'jebra-command-input';
    inputLabel.className = 'sr-only';
    inputLabel.textContent = 'Enter Hindi, Hinglish, or English command for JEBRA AI';

    this.commandInput = document.createElement('input');
    this.commandInput.id = 'jebra-command-input';
    this.commandInput.type = 'text';
    this.commandInput.placeholder = 'Hindi, Hinglish या English में बोलें या लिखें...';
    this.commandInput.className =
      'order-first sm:order-none basis-full sm:basis-0 sm:flex-1 min-w-0 min-h-[44px] rounded-xl border border-cyan-500/35 bg-[#050914] px-3 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none';

    this.executeBtn = document.createElement('button');
    this.executeBtn.type = 'submit';
    this.executeBtn.className =
      'jebra-neon-btn min-h-[44px] whitespace-nowrap ml-auto sm:ml-0 shrink-0 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition disabled:opacity-45';
    this.executeBtn.textContent = 'Execute';

    this.commandForm.append(
      this.dictateBtn,
      this.liveVoiceBtn,
      inputLabel,
      this.commandInput,
      this.executeBtn
    );

    this.footerEl.append(this.bannerBoxEl, progressWrap, this.presetRowEl, this.commandForm);

    // 4. Security Confirmation Modal
    this.securityModalEl = document.createElement('section');
    this.securityModalEl.setAttribute('role', 'dialog');
    this.securityModalEl.setAttribute('aria-modal', 'true');
    this.securityModalEl.setAttribute('aria-labelledby', 'jebra-security-heading');
    this.securityModalEl.className =
      'pointer-events-auto hidden fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4';

    const modalCard = document.createElement('div');
    modalCard.className =
      'jebra-obsidian w-full max-w-md rounded-2xl border border-rose-500/70 p-5 space-y-4';

    const modalHeading = document.createElement('h2');
    modalHeading.id = 'jebra-security-heading';
    modalHeading.className = 'font-display text-lg font-bold text-rose-300 flex items-center gap-2';
    modalHeading.textContent = '🔒 Security Permission Required';

    this.securityDescEl = document.createElement('p');
    this.securityDescEl.className = 'text-sm font-semibold text-slate-100';

    this.securityReasonEl = document.createElement('p');
    this.securityReasonEl.className = 'text-xs text-slate-300 leading-relaxed';

    const modalActions = document.createElement('div');
    modalActions.className = 'flex items-center justify-end gap-2.5 pt-2';

    this.securityDenyBtn = document.createElement('button');
    this.securityDenyBtn.type = 'button';
    this.securityDenyBtn.className =
      'min-h-[44px] rounded-xl border border-rose-500/60 bg-rose-600/20 hover:bg-rose-600/35 px-4 py-2 text-xs font-bold text-rose-200 transition';
    this.securityDenyBtn.textContent = 'Deny (रोकें)';
    this.securityDenyBtn.addEventListener('click', () => this.agent.resolvePendingPermission(false));

    this.securityApproveBtn = document.createElement('button');
    this.securityApproveBtn.type = 'button';
    this.securityApproveBtn.className =
      'min-h-[44px] rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:brightness-110 px-4 py-2 text-xs font-bold text-white transition';
    this.securityApproveBtn.textContent = 'Approve (अनुमति दें)';
    this.securityApproveBtn.addEventListener('click', () => this.agent.resolvePendingPermission(true));

    modalActions.append(this.securityDenyBtn, this.securityApproveBtn);
    modalCard.append(modalHeading, this.securityDescEl, this.securityReasonEl, modalActions);
    this.securityModalEl.appendChild(modalCard);

    this.root.append(header, middleArea, this.footerEl, this.securityModalEl);
  }

  private applyDrawerSizeClass(): void {
    const isOpen = Boolean(this.latestSnapshot?.drawerOpen);
    const mobileHeight = this.drawerExpandedMobile ? 'h-full' : 'h-[min(100%,56vh)]';
    this.drawerEl.className = `jebra-obsidian jebra-panel-enter pointer-events-auto ${isOpen ? 'flex' : 'hidden'} self-end sm:self-stretch w-full sm:max-w-[530px] ${mobileHeight} sm:h-auto sm:max-h-full flex-col rounded-2xl border overflow-hidden`;
    this.drawerExpandBtn.textContent = this.drawerExpandedMobile ? '⤡ Half' : '⤢ Full';
  }

  private makeHeaderBtn(label: string, ariaLabel: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.setAttribute('aria-label', ariaLabel);
    btn.className =
      'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-500/35 bg-[#0a1022] hover:border-cyan-400 px-2 py-1 text-[10px] sm:text-[11px] font-medium text-slate-100 transition';
    btn.addEventListener('click', onClick);
    return btn;
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      this.agent.pushToast(
        'Fullscreen Notice',
        'Fullscreen was blocked by embedded iframe permissions.',
        'warn'
      );
    }
  }

  private renderToasts(snap: ZyvraSnapshot): void {
    const toasts = snap.control.toasts;
    const key = toasts.map((t) => t.id).join(',');
    if (key === this.lastToastKey) return;
    this.lastToastKey = key;

    this.toastStackEl.innerHTML = '';
    for (const toast of toasts) {
      const box = document.createElement('div');
      box.className =
        'jebra-obsidian jebra-toast-enter pointer-events-auto rounded-xl border px-3 py-2 flex items-start justify-between gap-2 text-xs';
      const txt = document.createElement('div');
      txt.className = 'min-w-0';
      const tTitle = document.createElement('p');
      tTitle.className =
        toast.kind === 'warn'
          ? 'font-bold text-amber-300'
          : toast.kind === 'success'
            ? 'font-bold text-emerald-300'
            : 'font-bold text-cyan-200';
      tTitle.textContent = toast.title;
      const tMsg = document.createElement('p');
      tMsg.className = 'text-[11px] text-slate-300 truncate';
      tMsg.textContent = toast.message;
      txt.append(tTitle, tMsg);

      const close = document.createElement('button');
      close.type = 'button';
      close.textContent = '×';
      close.setAttribute('aria-label', `Dismiss notification ${toast.title}`);
      close.className = 'shrink-0 rounded px-1.5 text-slate-400 hover:text-white';
      close.addEventListener('click', () => this.agent.dismissToast(toast.id));
      box.append(txt, close);
      this.toastStackEl.appendChild(box);
    }
  }

  private renderBanners(snap: ZyvraSnapshot): void {
    const key = snap.errorBanner
      ? `err:${snap.errorBanner.id}`
      : snap.completionBanner
        ? `done:${snap.completionBanner.id}`
        : 'none';
    if (key === this.lastBannerKey) return;
    this.lastBannerKey = key;

    this.bannerBoxEl.innerHTML = '';
    if (snap.errorBanner) {
      const eb = snap.errorBanner;
      this.bannerBoxEl.className =
        'rounded-xl border border-rose-500/60 bg-rose-950/55 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';
      const txt = document.createElement('div');
      txt.className = 'min-w-0 flex-1';
      const title = document.createElement('p');
      title.className = 'font-bold text-rose-200';
      title.textContent = `⚠️ ${eb.titleHi} — ${eb.titleEn}`;
      const sug = document.createElement('p');
      sug.className = 'text-[11px] text-rose-100/80';
      sug.textContent = eb.suggestion;
      txt.append(title, sug);

      const btns = document.createElement('div');
      btns.className = 'flex items-center gap-1.5 shrink-0';
      if (eb.canRetry) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className =
          'rounded-lg bg-rose-500 hover:bg-rose-400 px-2.5 py-1 text-[11px] font-bold text-white';
        retry.textContent = '↻ Retry';
        retry.addEventListener('click', () => void this.agent.retryLastCommand());
        btns.appendChild(retry);
      }
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className =
        'rounded-lg border border-rose-400/40 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-900/50';
      dismiss.textContent = 'Dismiss';
      dismiss.addEventListener('click', () => this.agent.dismissBanners());
      btns.appendChild(dismiss);
      this.bannerBoxEl.append(txt, btns);
      return;
    }

    if (snap.completionBanner) {
      const cb = snap.completionBanner;
      this.bannerBoxEl.className =
        'rounded-xl border border-cyan-500/55 bg-cyan-950/45 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';
      const txt = document.createElement('div');
      txt.className = 'min-w-0 flex-1';
      const title = document.createElement('p');
      title.className = 'font-bold text-cyan-100';
      title.textContent = `✅ ${cb.titleHi} (${cb.titleEn})`;
      const detail = document.createElement('p');
      detail.className = 'text-[11px] text-cyan-200/85 truncate';
      detail.textContent = cb.detail;
      txt.append(title, detail);

      const btns = document.createElement('div');
      btns.className = 'flex items-center gap-1.5 shrink-0';
      if (cb.deliverableTab) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className =
          'rounded-lg bg-gradient-to-r from-cyan-500 to-purple-500 px-2.5 py-1 text-[11px] font-bold text-white';
        openBtn.textContent = 'View Result';
        openBtn.addEventListener('click', () => this.agent.setDrawer(true, cb.deliverableTab));
        btns.appendChild(openBtn);
      }
      const dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className =
        'rounded-lg border border-cyan-400/40 px-2 py-1 text-[11px] text-cyan-200 hover:bg-cyan-900/50';
      dismiss.textContent = 'OK';
      dismiss.addEventListener('click', () => this.agent.dismissBanners());
      btns.appendChild(dismiss);
      this.bannerBoxEl.append(txt, btns);
      return;
    }

    this.bannerBoxEl.className = 'hidden';
  }

  private render(snap: ZyvraSnapshot): void {
    this.latestSnapshot = snap;
    document.body.dataset.zyvraState = snap.agentState;
    document.body.dataset.zyvraModules = String(snap.modules.length);
    document.body.dataset.jebraWorkstation = snap.activeWorkstation;
    document.body.dataset.jebraPosture = snap.characterPosture;

    const stateMeta = STATE_LABELS[snap.agentState];
    this.stateBadgeEl.textContent = stateMeta.label;
    this.statePillEl.className = `inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-mono ${stateMeta.badgeClass} ${
      stateMeta.activePulse ? 'animate-pulse' : ''
    }`;

    const wsMeta = WORKSTATION_METADATA.find((w) => w.id === snap.activeWorkstation);
    this.deskBadgeEl.textContent =
      snap.activeWorkstation === 'overview'
        ? `ROOM · ${snap.characterPosture.toUpperCase()}`
        : `${wsMeta?.shortTag || snap.activeWorkstation.toUpperCase()} · ${snap.characterPosture.toUpperCase()}`;

    this.trialHeaderBadgeEl.textContent =
      snap.control.license.tier === 'pro'
        ? 'PRO SANDBOX'
        : snap.control.license.tier === 'expired'
          ? 'TRIAL ENDED'
          : `${snap.control.trialDaysLeft}D TRIAL`;

    if (snap.demoModeActive) {
      this.apiBadgeEl.textContent = snap.demoModeForced ? 'DEMO MODE (LOCKED)' : 'DEMO MODE';
      this.apiBadgeEl.className =
        'inline-flex items-center min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-400/55 bg-cyan-950/60 px-2 py-1 text-[10px] font-mono font-semibold text-cyan-200 hover:border-cyan-300 transition';
    } else if (snap.apiKeyConfigured === true) {
      this.apiBadgeEl.textContent = 'GEMINI LIVE';
      this.apiBadgeEl.className =
        'inline-flex items-center min-h-[34px] whitespace-nowrap rounded-lg border border-emerald-500/45 bg-emerald-950/50 px-2 py-1 text-[10px] font-mono text-emerald-200 hover:border-emerald-300 transition';
    } else {
      this.apiBadgeEl.textContent = 'CHECKING AI';
      this.apiBadgeEl.className =
        'inline-flex items-center min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-500/30 bg-black/60 px-2 py-1 text-[10px] font-mono text-cyan-200 transition';
    }

    const activeSensors: string[] = [];
    if (snap.dictating || snap.liveVoiceActive || snap.wakeWordActive) activeSensors.push('MIC');
    if (snap.vision.active) activeSensors.push('CAM');
    if (snap.screen.active) activeSensors.push('SCR');

    if (activeSensors.length > 0) {
      this.privacySensorEl.textContent = `● ${activeSensors.join('·')} LIVE`;
      this.privacySensorEl.classList.remove('hidden');
      this.privacySensorEl.classList.add('inline-flex');
      this.emergencyHeaderBtn.classList.remove('hidden');
    } else {
      this.privacySensorEl.classList.add('hidden');
      this.privacySensorEl.classList.remove('inline-flex');
      const busyTask =
        snap.agentState === 'thinking' ||
        snap.agentState === 'planning' ||
        snap.agentState === 'executing' ||
        snap.agentState === 'paused';
      this.emergencyHeaderBtn.classList.toggle('hidden', !busyTask);
    }

    const standing = snap.characterPosture === 'standing';
    this.postureStandBtn.className = standing
      ? 'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-400 bg-cyan-500/20 px-2 py-1 text-[10px] sm:text-[11px] font-bold text-cyan-100 transition'
      : 'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-500/35 bg-[#0a1022] px-2 py-1 text-[10px] sm:text-[11px] text-slate-200 transition';
    this.postureSitBtn.className = !standing
      ? 'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-purple-400 bg-purple-500/25 px-2 py-1 text-[10px] sm:text-[11px] font-bold text-purple-100 transition'
      : 'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-cyan-500/35 bg-[#0a1022] px-2 py-1 text-[10px] sm:text-[11px] text-slate-200 transition';

    this.outfitToggleBtn.setAttribute('aria-expanded', String(snap.outfitPanelOpen));
    this.outfitToggleBtn.className = snap.outfitPanelOpen
      ? 'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-rose-400/80 bg-gradient-to-r from-rose-600/40 to-purple-600/40 px-2 py-1 text-[10px] sm:text-[11px] font-bold text-white transition'
      : 'min-h-[30px] sm:min-h-[34px] whitespace-nowrap rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 text-[10px] sm:text-[11px] font-semibold text-rose-100 transition';

    this.ttsToggleBtn.textContent = snap.ttsEnabled ? '🔊 Voice' : '🔇 Muted';
    this.dictateBtn.textContent = snap.dictating ? '⏹ Stop Mic' : '🎤 बोलें';
    this.liveVoiceBtn.textContent = snap.liveVoiceActive ? '⏹ End Live' : 'Live Voice';
    this.langSelect.value = snap.languageMode;

    const busy =
      snap.agentState === 'thinking' ||
      snap.agentState === 'planning' ||
      snap.agentState === 'executing';
    const isPaused = snap.agentState === 'paused';
    this.executeBtn.disabled = busy || isPaused;
    this.executeBtn.textContent = busy ? 'Working...' : isPaused ? 'Paused' : 'Execute';

    if (busy || isPaused) {
      this.dockPauseBtn.classList.remove('hidden');
      this.dockStopBtn.classList.remove('hidden');
      this.dockPauseBtn.textContent = isPaused ? '▶ Resume' : '⏸ Pause';
    } else {
      this.dockPauseBtn.classList.add('hidden');
      this.dockStopBtn.classList.add('hidden');
    }

    this.progressTitleEl.textContent = `${snap.progress.activeModule}: ${snap.progress.statusHi}`;
    this.progressPctEl.textContent = `${snap.progress.percent}%`;
    this.progressFillEl.style.width = `${snap.progress.percent}%`;

    this.renderBanners(snap);
    this.renderToasts(snap);
    this.toastStackEl.classList.toggle(
      'max-sm:hidden',
      snap.drawerOpen || snap.outfitPanelOpen
    );
    this.presetRowEl.classList.toggle(
      'max-sm:hidden',
      snap.drawerOpen || snap.outfitPanelOpen
    );

    const inOverview = !snap.drawerOpen && snap.activeWorkstation === 'overview';
    this.overviewNavBtn.className = inOverview
      ? 'whitespace-nowrap shrink-0 min-h-[32px] sm:min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-bold border border-cyan-400 bg-cyan-500/25 text-white shadow-[0_0_12px_rgba(6,182,212,0.3)] transition'
      : 'whitespace-nowrap shrink-0 min-h-[32px] sm:min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium border border-purple-500/25 bg-[#0a0f21] text-slate-300 hover:text-white transition';

    let activeNavBtn: HTMLButtonElement | null = null;
    for (const [id, btn] of this.tabButtons.entries()) {
      const active =
        snap.drawerOpen &&
        (snap.activeTab === id ||
          (id === 'photo' && snap.activeTab === 'studio') ||
          (id === 'website' && snap.activeTab === 'deliverable'));
      if (active) activeNavBtn = btn;
      btn.className = active
        ? 'whitespace-nowrap shrink-0 min-h-[32px] sm:min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-bold border border-cyan-400/80 bg-gradient-to-r from-cyan-600/35 to-purple-600/35 text-white shadow-[0_0_12px_rgba(6,182,212,0.28)] transition'
        : 'whitespace-nowrap shrink-0 min-h-[32px] sm:min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium border border-purple-500/25 bg-[#0a0f21] text-slate-300 hover:text-white hover:border-cyan-400/60 transition';
    }

    const navScrollKey = `${snap.drawerOpen}:${snap.activeTab}:${snap.activeWorkstation}`;
    if (navScrollKey !== this.lastNavScrollKey) {
      this.lastNavScrollKey = navScrollKey;
      if (activeNavBtn) {
        activeNavBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      } else if (inOverview) {
        this.overviewNavBtn.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
      }
    }

    const activeNavMeta = NAV_TABS.find((n) => n.id === snap.activeTab);
    this.drawerTitleEl.textContent = `JEBRA AI · ${activeNavMeta?.label.toUpperCase() || snap.activeTab.toUpperCase()}`;

    if (snap.pendingPermission) {
      this.securityModalEl.classList.remove('hidden');
      this.securityDescEl.textContent = `${snap.pendingPermission.assessment.actionLabel}: "${snap.pendingPermission.command}"`;
      this.securityReasonEl.textContent = `${snap.pendingPermission.assessment.reasonHi} (${snap.pendingPermission.assessment.reasonEn})`;
    } else {
      this.securityModalEl.classList.add('hidden');
    }

    if (!snap.drawerOpen) {
      this.drawerExpandedMobile = false;
    }
    this.applyDrawerSizeClass();

    if (snap.drawerOpen) {
      for (const [tabId, view] of Object.entries(this.tabViews)) {
        if (tabId === snap.activeTab) {
          view.element.classList.remove('hidden');
          view.update(snap);
        } else {
          view.element.classList.add('hidden');
        }
      }
    }

    this.outfitPanel.update(snap);
  }

  dispose(): void {
    this.unsubscribe?.();
    this.root.remove();
  }
}
