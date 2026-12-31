import { ROOM_LIGHTING_PRESETS } from '../../constants';
import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import { FEATURE_API_KEY_CATALOG } from '../../modules/DemoModeFallbacks';
import type { BrainModelId, LanguageMode } from '../../types';

export class ControlCenterTab {
  readonly element: HTMLDivElement;

  private nameInput!: HTMLInputElement;
  private locationInput!: HTMLInputElement;
  private roleInput!: HTMLInputElement;

  private langSelect!: HTMLSelectElement;
  private modelSelect!: HTMLSelectElement;
  private toastToggle!: HTMLInputElement;
  private soundToggle!: HTMLInputElement;
  private taskToggle!: HTMLInputElement;

  private lightingBtns = new Map<string, HTMLButtonElement>();
  private lightIntensityInput!: HTMLInputElement;
  private lightIntensityLabel!: HTMLSpanElement;

  private tierBadge!: HTMLSpanElement;
  private trialProgressEl!: HTMLDivElement;
  private licenseStatusEl!: HTMLParagraphElement;
  private licenseKeyInput!: HTMLInputElement;
  private activateBtn!: HTMLButtonElement;

  private apiStatusBadge!: HTMLSpanElement;
  private demoModeToggle!: HTMLInputElement;
  private testConnBtn!: HTMLButtonElement;
  private testConnResultEl!: HTMLParagraphElement;

  private downloadsBox!: HTMLDivElement;
  private lastDlKey = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 0. API Key & Demo Mode Transparency Matrix
    const apiCard = document.createElement('section');
    apiCard.className = 'jebra-card rounded-xl border border-cyan-500/40 p-3 space-y-2.5';

    const apiHead = document.createElement('div');
    apiHead.className = 'flex flex-wrap items-center justify-between gap-2';
    const apiTitle = document.createElement('h3');
    apiTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    apiTitle.textContent = 'API Key & Demo Mode Matrix';
    this.apiStatusBadge = document.createElement('span');
    this.apiStatusBadge.className =
      'rounded px-2 py-0.5 font-mono text-[10px] font-bold border border-cyan-400/50 bg-cyan-950/60 text-cyan-200';
    this.apiStatusBadge.textContent = 'DEMO MODE ACTIVE';
    apiHead.append(apiTitle, this.apiStatusBadge);

    const apiIntro = document.createElement('p');
    apiIntro.className = 'text-[11px] text-slate-300 leading-relaxed';
    apiIntro.textContent =
      'No paid API key is required. All JEBRA AI workstations run with Free Local engines and automatic Demo Mode.';

    this.demoModeToggle = this.addCheckRow(
      apiCard,
      'Force Demo Mode (Offline / No API Key)',
      false,
      (v) => this.agent.setDemoModeForced(v)
    );

    const connRow = document.createElement('div');
    connRow.className = 'flex flex-wrap items-center gap-2';
    this.testConnBtn = document.createElement('button');
    this.testConnBtn.type = 'button';
    this.testConnBtn.className =
      'min-h-[36px] shrink-0 rounded-lg border border-cyan-500/50 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 text-xs font-bold text-cyan-100 transition disabled:opacity-40';
    this.testConnBtn.textContent = '🔌 Test Connection';
    this.testConnBtn.addEventListener('click', async () => {
      this.testConnBtn.disabled = true;
      this.testConnBtn.textContent = 'Testing...';
      await this.agent.testApiConnection();
      this.testConnBtn.disabled = false;
      this.testConnBtn.textContent = '🔌 Test Connection';
    });
    this.testConnResultEl = document.createElement('p');
    this.testConnResultEl.className = 'text-[11px] text-slate-300 flex-1 min-w-0';
    this.testConnResultEl.textContent = 'Checks Live Gemini API or verifies Demo Mode response cleanly.';
    connRow.append(this.testConnBtn, this.testConnResultEl);

    const catalogList = document.createElement('div');
    catalogList.className = 'space-y-1.5 pt-1';
    for (const item of FEATURE_API_KEY_CATALOG) {
      const row = document.createElement('div');
      row.className = 'rounded-lg border border-cyan-500/20 bg-[#050914] p-2 space-y-1 text-[11px]';

      const rTop = document.createElement('div');
      rTop.className = 'flex flex-wrap items-center justify-between gap-1.5';
      const rName = document.createElement('span');
      rName.className = 'font-semibold text-slate-100';
      rName.textContent = item.featureName;

      const rBadge = document.createElement('span');
      rBadge.className =
        item.tier === 'free_local'
          ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold border border-emerald-500/45 bg-emerald-950/55 text-emerald-200'
          : item.tier === 'standard_key_demo'
            ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold border border-cyan-500/45 bg-cyan-950/55 text-cyan-200'
            : 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold border border-amber-500/45 bg-amber-950/55 text-amber-200';
      rBadge.textContent = item.tierLabel;
      rTop.append(rName, rBadge);

      const rApi = document.createElement('p');
      rApi.className = 'font-mono text-[10px] text-purple-200/90';
      rApi.textContent = `Key Requirement: ${item.apiNeeded}`;

      const rDesc = document.createElement('p');
      rDesc.className = 'text-slate-400 leading-snug';
      rDesc.textContent = item.howItWorksNow;

      row.append(rTop, rApi, rDesc);
      catalogList.appendChild(row);
    }

    apiCard.insertBefore(apiHead, this.demoModeToggle.parentElement);
    apiCard.insertBefore(apiIntro, this.demoModeToggle.parentElement);
    apiCard.append(connRow, catalogList);

    // 1. User Profile Card
    const profileCard = document.createElement('section');
    profileCard.className = 'jebra-card rounded-xl border p-3 space-y-2';
    const pTitle = document.createElement('h3');
    pTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    pTitle.textContent = 'Control Center · Profile';

    const pForm = document.createElement('form');
    pForm.className = 'grid grid-cols-1 sm:grid-cols-3 gap-2';
    this.nameInput = this.makeInput('Your Name', 'Profile user name');
    this.locationInput = this.makeInput('Location', 'Profile location');
    this.roleInput = this.makeInput('Role Title', 'Profile role title');
    pForm.append(this.nameInput, this.locationInput, this.roleInput);

    const saveProfileBtn = document.createElement('button');
    saveProfileBtn.type = 'submit';
    saveProfileBtn.className =
      'jebra-neon-btn min-h-[38px] w-full rounded-lg text-xs font-bold transition';
    saveProfileBtn.textContent = 'Save Profile';
    pForm.appendChild(saveProfileBtn);
    pForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.agent.controlCenter.updateProfile({
        userName: this.nameInput.value,
        location: this.locationInput.value,
        roleTitle: this.roleInput.value,
      });
    });
    profileCard.append(pTitle, pForm);

    // 2. 3D Room RGB Lighting & Intensity
    const lightCard = document.createElement('section');
    lightCard.className = 'jebra-card rounded-xl border p-3 space-y-2';
    const lTitle = document.createElement('h3');
    lTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-purple-300';
    lTitle.textContent = '3D Gaming Room RGB Lighting';

    const presetGrid = document.createElement('div');
    presetGrid.className = 'grid grid-cols-2 sm:grid-cols-3 gap-1.5';
    for (const preset of ROOM_LIGHTING_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'min-h-[38px] flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#050914] px-2 py-1.5 text-xs text-slate-200 transition';
      const swatch = document.createElement('span');
      swatch.className = 'h-3 w-3 rounded-full shrink-0';
      swatch.style.backgroundColor = preset.primaryHex;
      const lbl = document.createElement('span');
      lbl.className = 'truncate font-medium';
      lbl.textContent = preset.name;
      btn.append(swatch, lbl);
      btn.addEventListener('click', () => this.agent.setRoomLighting(preset.id));
      this.lightingBtns.set(preset.id, btn);
      presetGrid.appendChild(btn);
    }

    const intRow = document.createElement('div');
    intRow.className = 'flex items-center gap-2 text-xs';
    const intLbl = document.createElement('span');
    intLbl.className = 'text-slate-300 w-16';
    intLbl.textContent = 'Intensity';
    this.lightIntensityInput = document.createElement('input');
    this.lightIntensityInput.type = 'range';
    this.lightIntensityInput.min = '0.3';
    this.lightIntensityInput.max = '1.5';
    this.lightIntensityInput.step = '0.1';
    this.lightIntensityInput.value = '1';
    this.lightIntensityInput.setAttribute('aria-label', '3D Room RGB Intensity');
    this.lightIntensityInput.className = 'flex-1 accent-cyan-400';
    this.lightIntensityInput.addEventListener('input', () => {
      const st = this.agent.controlCenter.getState();
      this.agent.setRoomLighting(st.lightingPreset, Number(this.lightIntensityInput.value));
    });
    this.lightIntensityLabel = document.createElement('span');
    this.lightIntensityLabel.className = 'font-mono text-cyan-200 w-10 text-right';
    this.lightIntensityLabel.textContent = '100%';
    intRow.append(intLbl, this.lightIntensityInput, this.lightIntensityLabel);

    lightCard.append(lTitle, presetGrid, intRow);

    // 3. Language, Model & Notification Preferences
    const sysCard = document.createElement('section');
    sysCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';
    const sTitle = document.createElement('h3');
    sTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    sTitle.textContent = 'Language, Brain & Notifications';

    const selRow = document.createElement('div');
    selRow.className = 'grid grid-cols-2 gap-2';
    this.langSelect = document.createElement('select');
    this.langSelect.setAttribute('aria-label', 'Language Selector');
    this.langSelect.className =
      'min-h-[36px] rounded-lg border border-cyan-500/35 bg-[#050914] px-2 text-xs text-slate-100';
    this.langSelect.innerHTML = `
      <option value="bilingual">Hindi + English</option>
      <option value="hindi">Hindi Only</option>
      <option value="english">English Only</option>
      <option value="hinglish">Hinglish</option>
    `;
    this.langSelect.addEventListener('change', () =>
      this.agent.setLanguageMode(this.langSelect.value as LanguageMode)
    );

    this.modelSelect = document.createElement('select');
    this.modelSelect.setAttribute('aria-label', 'Gemini Model');
    this.modelSelect.className =
      'min-h-[36px] rounded-lg border border-cyan-500/35 bg-[#050914] px-2 text-xs text-slate-100';
    this.modelSelect.innerHTML = `
      <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
      <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite</option>
    `;
    this.modelSelect.addEventListener('change', () =>
      this.agent.setBrainModel(this.modelSelect.value as BrainModelId)
    );
    selRow.append(this.langSelect, this.modelSelect);

    this.toastToggle = this.addCheckRow(sysCard, 'Animated Toast Alerts', true, (v) =>
      this.agent.controlCenter.updateNotifications({ toastEnabled: v })
    );
    this.soundToggle = this.addCheckRow(sysCard, 'UI Sound Effects on Save', true, (v) =>
      this.agent.controlCenter.updateNotifications({ soundAlertsEnabled: v })
    );
    this.taskToggle = this.addCheckRow(sysCard, 'Task Completion Alerts', true, (v) =>
      this.agent.controlCenter.updateNotifications({ taskCompleteAlerts: v })
    );
    sysCard.insertBefore(sTitle, this.toastToggle.parentElement);
    sysCard.insertBefore(selRow, this.toastToggle.parentElement);

    // 4. Premium & 7-Day Trial / License System
    const licCard = document.createElement('section');
    licCard.className = 'jebra-card rounded-xl border border-amber-500/35 p-3 space-y-2.5';
    const licHead = document.createElement('div');
    licHead.className = 'flex items-center justify-between gap-2';
    const licTitle = document.createElement('h3');
    licTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-amber-300';
    licTitle.textContent = 'Premium & License System';
    this.tierBadge = document.createElement('span');
    this.tierBadge.className =
      'rounded px-2 py-0.5 font-mono text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/50';
    licHead.append(licTitle, this.tierBadge);

    const track = document.createElement('div');
    track.className = 'h-2 w-full rounded-full bg-[#050914] overflow-hidden';
    this.trialProgressEl = document.createElement('div');
    this.trialProgressEl.className = 'h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all';
    track.appendChild(this.trialProgressEl);

    this.licenseStatusEl = document.createElement('p');
    this.licenseStatusEl.className = 'text-xs text-slate-200';

    const keyRow = document.createElement('div');
    keyRow.className = 'flex flex-wrap gap-1.5';
    this.licenseKeyInput = document.createElement('input');
    this.licenseKeyInput.type = 'text';
    this.licenseKeyInput.placeholder = 'Enter License Key (try JEBRA-PRO-2026-VIP)';
    this.licenseKeyInput.setAttribute('aria-label', 'JEBRA AI license key');
    this.licenseKeyInput.className =
      'min-w-0 basis-full sm:basis-auto sm:flex-1 rounded-lg border border-amber-500/35 bg-[#050914] px-2.5 py-2 text-xs font-mono text-slate-100';

    this.activateBtn = document.createElement('button');
    this.activateBtn.type = 'button';
    this.activateBtn.className =
      'jebra-neon-btn min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition';
    this.activateBtn.textContent = 'Activate Key';
    this.activateBtn.addEventListener('click', async () => {
      this.activateBtn.disabled = true;
      await this.agent.controlCenter.verifyLicenseKey(this.licenseKeyInput.value);
      this.activateBtn.disabled = false;
    });

    const resetTrialBtn = document.createElement('button');
    resetTrialBtn.type = 'button';
    resetTrialBtn.className =
      'min-h-[38px] rounded-lg border border-cyan-500/40 bg-[#0d162d] px-2.5 py-1.5 text-xs text-cyan-200';
    resetTrialBtn.textContent = 'Reset 7d Trial';
    resetTrialBtn.addEventListener('click', () => this.agent.controlCenter.resetTrial());
    keyRow.append(this.licenseKeyInput, this.activateBtn, resetTrialBtn);

    const matrix = document.createElement('div');
    matrix.className =
      'rounded-lg border border-cyan-500/20 bg-[#050914] p-2 text-[11px] text-slate-300 space-y-1';
    matrix.innerHTML = `
      <p class="font-semibold text-cyan-200">Tier Matrix: Standard Trial vs Pro Sandbox</p>
      <p>• Standard Trial (7 Days): 3D Gaming Room, Voice AI, Coding IDE, Music WAV, Photo/Video Studio, Android/Web Builders</p>
      <p>• Pro Sandbox (JEBRA-PRO-2026-VIP): Extended Pro badge & workspace export presets (live payment checkout not integrated)</p>
    `;

    licCard.append(licHead, track, this.licenseStatusEl, keyRow, matrix);

    // 5. Download Manager Card
    const dlCard = document.createElement('section');
    dlCard.className = 'jebra-card rounded-xl border p-3 space-y-2';
    const dlTitle = document.createElement('h3');
    dlTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-emerald-300';
    dlTitle.textContent = 'Download Manager & Export History';
    this.downloadsBox = document.createElement('div');
    this.downloadsBox.className = 'space-y-1.5';
    dlCard.append(dlTitle, this.downloadsBox);

    this.element.append(apiCard, profileCard, lightCard, sysCard, licCard, dlCard);
  }

  private makeInput(placeholder: string, ariaLabel: string): HTMLInputElement {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = placeholder;
    inp.setAttribute('aria-label', ariaLabel);
    inp.className =
      'rounded-lg border border-cyan-500/35 bg-[#050914] px-2.5 py-1.5 text-xs text-slate-100';
    return inp;
  }

  private addCheckRow(
    parent: HTMLElement,
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void
  ): HTMLInputElement {
    const lbl = document.createElement('label');
    lbl.className =
      'flex items-center justify-between gap-2 rounded-lg border border-cyan-500/20 bg-[#050914] px-2.5 py-2 text-xs text-slate-200 cursor-pointer';
    const span = document.createElement('span');
    span.textContent = label;
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = checked;
    cb.className = 'h-4 w-4 accent-cyan-400';
    cb.addEventListener('change', () => onChange(cb.checked));
    lbl.append(span, cb);
    parent.appendChild(lbl);
    return cb;
  }

  update(snap: ZyvraSnapshot): void {
    const c = snap.control;
    this.demoModeToggle.checked = snap.demoModeForced;
    if (snap.demoModeActive) {
      this.apiStatusBadge.textContent = snap.demoModeForced
        ? 'DEMO MODE LOCKED'
        : 'DEMO MODE ACTIVE (NO KEY NEEDED)';
      this.apiStatusBadge.className =
        'rounded px-2 py-0.5 font-mono text-[10px] font-bold border border-cyan-400/50 bg-cyan-950/60 text-cyan-200';
    } else {
      this.apiStatusBadge.textContent = 'GEMINI STANDARD KEY LIVE';
      this.apiStatusBadge.className =
        'rounded px-2 py-0.5 font-mono text-[10px] font-bold border border-emerald-400/50 bg-emerald-950/60 text-emerald-200';
    }
    if (snap.apiPingResult) {
      this.testConnResultEl.textContent = snap.apiPingResult.message;
      this.testConnResultEl.className = snap.apiPingResult.ok
        ? 'text-[11px] text-emerald-300 flex-1 min-w-0'
        : 'text-[11px] text-rose-300 flex-1 min-w-0';
    }

    if (document.activeElement !== this.nameInput) this.nameInput.value = c.profile.userName;
    if (document.activeElement !== this.locationInput) this.locationInput.value = c.profile.location;
    if (document.activeElement !== this.roleInput) this.roleInput.value = c.profile.roleTitle;

    this.langSelect.value = snap.languageMode;
    this.modelSelect.value = snap.brainModel;
    this.toastToggle.checked = c.notifications.toastEnabled;
    this.soundToggle.checked = c.notifications.soundAlertsEnabled;
    this.taskToggle.checked = c.notifications.taskCompleteAlerts;

    for (const [id, btn] of this.lightingBtns.entries()) {
      const active = id === c.lightingPreset;
      btn.className = active
        ? 'min-h-[38px] flex items-center gap-1.5 rounded-lg border border-cyan-400 bg-cyan-500/20 px-2 py-1.5 text-xs font-bold text-white transition'
        : 'min-h-[38px] flex items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-[#050914] px-2 py-1.5 text-xs text-slate-300 transition';
    }
    this.lightIntensityInput.value = String(c.lightingIntensity);
    this.lightIntensityLabel.textContent = `${Math.round(c.lightingIntensity * 100)}%`;

    this.tierBadge.textContent =
      c.license.tier === 'pro'
        ? `PRO UNLOCKED (${c.license.licenseKeyMasked})`
        : c.license.tier === 'expired'
          ? 'TRIAL EXPIRED'
          : `TRIAL · ${c.trialDaysLeft}D LEFT`;
    const pct =
      c.license.tier === 'pro' ? 100 : Math.round((c.trialDaysLeft / Math.max(1, c.license.trialDaysTotal)) * 100);
    this.trialProgressEl.style.width = `${pct}%`;
    this.licenseStatusEl.textContent = c.license.statusMessage;

    const dlKey = c.downloads.map((d) => d.id).join(',');
    if (dlKey !== this.lastDlKey) {
      this.lastDlKey = dlKey;
      this.downloadsBox.innerHTML = '';
      if (c.downloads.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-slate-400 py-2';
        empty.textContent = 'Export a Website, Android ZIP, Photo PNG, Video WebM, or Audio WAV to track downloads here.';
        this.downloadsBox.appendChild(empty);
      } else {
        for (const item of c.downloads) {
          const row = document.createElement('div');
          row.className =
            'flex items-center justify-between gap-2 rounded-lg border border-cyan-500/20 bg-[#050914] px-2.5 py-2 text-xs';
          const left = document.createElement('div');
          left.className = 'min-w-0';
          const nm = document.createElement('p');
          nm.className = 'font-medium text-slate-100 truncate';
          nm.textContent = item.fileName;
          const meta = document.createElement('p');
          meta.className = 'text-[10px] font-mono text-slate-400';
          meta.textContent = `${item.category.toUpperCase()} · ${item.sizeLabel}`;
          left.append(nm, meta);

          const a = document.createElement('a');
          a.href = item.dataUrl;
          a.download = item.fileName;
          a.className = 'shrink-0 text-emerald-300 font-bold hover:underline';
          a.textContent = '⬇ Save';
          row.append(left, a);
          this.downloadsBox.appendChild(row);
        }
      }
    }
  }
}
