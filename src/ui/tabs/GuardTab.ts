import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import type { BrainModelId, LanguageMode, PermissionPolicyState } from '../../types';

const PERM_LABELS: Array<{ key: keyof PermissionPolicyState; label: string; desc: string }> = [
  { key: 'microphone', label: 'Microphone Access', desc: 'Voice recognition, wake word & dictation' },
  { key: 'camera', label: 'Camera Vision Access', desc: 'Live camera preview & continuous frame analysis' },
  { key: 'screenCapture', label: 'Screen Share Access', desc: 'Live display capture & Screen AI' },
  { key: 'mobileControl', label: 'Mobile Control Automation', desc: 'Deep-link app launch & sensitive tasks' },
  { key: 'clipboard', label: 'Clipboard Integration', desc: 'Copy generated snippets automatically' },
];

export class GuardTab {
  readonly element: HTMLDivElement;

  private modelSelect!: HTMLSelectElement;
  private langSelect!: HTMLSelectElement;
  private pingBtn!: HTMLButtonElement;
  private pingResultEl!: HTMLParagraphElement;
  private sensorSummaryEl!: HTMLParagraphElement;
  private permCheckboxes = new Map<keyof PermissionPolicyState, HTMLInputElement>();
  private secLogsBox!: HTMLDivElement;
  private lastLogsKey = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. AI Brain Config & API Center (Lists 01 & 13)
    const brainCard = document.createElement('div');
    brainCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const bTitle = document.createElement('h3');
    bTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-purple-300';
    bTitle.textContent = 'AI Brain Config & API Center';

    const row = document.createElement('div');
    row.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2';

    this.modelSelect = document.createElement('select');
    this.modelSelect.setAttribute('aria-label', 'AI Brain Model');
    this.modelSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-1.5 text-xs text-slate-100';
    this.modelSelect.innerHTML = `
      <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Default)</option>
      <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fast)</option>
    `;
    this.modelSelect.addEventListener('change', () => {
      this.agent.setBrainModel(this.modelSelect.value as BrainModelId);
    });

    this.langSelect = document.createElement('select');
    this.langSelect.setAttribute('aria-label', 'Assistant Language Mode');
    this.langSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-1.5 text-xs text-slate-100';
    this.langSelect.innerHTML = `
      <option value="bilingual">Hindi + English</option>
      <option value="hindi">Hindi Only</option>
      <option value="english">English Only</option>
      <option value="hinglish">Hinglish</option>
    `;
    this.langSelect.addEventListener('change', () => {
      this.agent.setLanguageMode(this.langSelect.value as LanguageMode);
    });
    row.append(this.modelSelect, this.langSelect);

    this.pingBtn = document.createElement('button');
    this.pingBtn.type = 'button';
    this.pingBtn.className =
      'min-h-[40px] w-full rounded-lg border border-purple-500/45 bg-purple-500/15 hover:bg-purple-500/25 py-1.5 text-xs font-semibold text-purple-100 transition disabled:opacity-40';
    this.pingBtn.textContent = '🔌 Test AI / Demo Connection';
    this.pingBtn.addEventListener('click', async () => {
      this.pingBtn.disabled = true;
      this.pingBtn.textContent = 'Testing Connection...';
      await this.agent.testApiConnection();
      this.pingBtn.disabled = false;
      this.pingBtn.textContent = '🔌 Test AI / Demo Connection';
    });

    this.pingResultEl = document.createElement('p');
    this.pingResultEl.className = 'text-xs text-slate-300';
    this.pingResultEl.textContent =
      'Works without a paid key: verifies live Gemini API when configured, or Demo Mode engine cleanly.';

    brainCard.append(bTitle, row, this.pingBtn, this.pingResultEl);

    // 2. Security, Privacy & Hardware Permissions (List 14)
    const secCard = document.createElement('div');
    secCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const sTitle = document.createElement('h3');
    sTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    sTitle.textContent = 'Security, Privacy & Permissions';

    this.sensorSummaryEl = document.createElement('p');
    this.sensorSummaryEl.className =
      'rounded-lg border border-purple-500/20 bg-[#07070c] px-2.5 py-2 text-xs font-mono text-purple-200';

    const permList = document.createElement('div');
    permList.className = 'space-y-2';
    for (const item of PERM_LABELS) {
      const lbl = document.createElement('label');
      lbl.className =
        'flex items-center justify-between gap-2 rounded-lg border border-purple-500/20 bg-[#07070c] px-2.5 py-2.5 cursor-pointer hover:border-rose-500/40 transition';
      const txt = document.createElement('div');
      const t1 = document.createElement('p');
      t1.className = 'text-xs font-semibold text-slate-100';
      t1.textContent = item.label;
      const t2 = document.createElement('p');
      t2.className = 'text-[11px] text-slate-400';
      t2.textContent = item.desc;
      txt.append(t1, t2);

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'h-4 w-4 accent-rose-500 shrink-0';
      cb.addEventListener('change', () => {
        this.agent.setPermissionPolicy(item.key, cb.checked);
      });
      this.permCheckboxes.set(item.key, cb);

      lbl.append(txt, cb);
      permList.appendChild(lbl);
    }

    const emergencyBtn = document.createElement('button');
    emergencyBtn.type = 'button';
    emergencyBtn.className =
      'min-h-[42px] w-full rounded-xl bg-rose-600 hover:bg-rose-500 py-2 text-xs font-bold text-white shadow-[0_0_20px_rgba(255,42,85,0.35)] transition';
    emergencyBtn.textContent = '🛑 EMERGENCY STOP ALL SENSORS & TASKS';
    emergencyBtn.addEventListener('click', () => this.agent.emergencyStopAll());

    secCard.append(sTitle, this.sensorSummaryEl, permList, emergencyBtn);

    // 3. Security Activity Logs
    const logHead = document.createElement('p');
    logHead.className = 'font-display text-[11px] uppercase text-purple-300';
    logHead.textContent = 'Security & Privacy Logs';
    this.secLogsBox = document.createElement('div');
    this.secLogsBox.className = 'space-y-1.5';

    this.element.append(brainCard, secCard, logHead, this.secLogsBox);
  }

  update(snap: ZyvraSnapshot): void {
    this.modelSelect.value = snap.brainModel;
    this.langSelect.value = snap.languageMode;

    if (snap.apiPingResult) {
      this.pingResultEl.textContent = snap.apiPingResult.message;
      this.pingResultEl.className = snap.apiPingResult.ok
        ? 'text-xs text-emerald-300'
        : 'text-xs text-rose-300';
    }

    const micOn = snap.dictating || snap.liveVoiceActive || snap.wakeWordActive;
    const camOn = snap.vision.active;
    const scrOn = snap.screen.active;
    this.sensorSummaryEl.textContent = `Hardware Privacy: MIC ${micOn ? 'ACTIVE' : 'OFF'} · CAM ${camOn ? 'ACTIVE' : 'OFF'} · SCREEN ${scrOn ? 'ACTIVE' : 'OFF'}`;

    for (const [key, cb] of this.permCheckboxes.entries()) {
      cb.checked = snap.permissions[key];
    }

    const logKey = snap.securityLogs.map((l) => `${l.timestamp}:${l.event}`).join('|');
    if (logKey !== this.lastLogsKey) {
      this.lastLogsKey = logKey;
      this.secLogsBox.innerHTML = '';
      if (snap.securityLogs.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-slate-500';
        empty.textContent = 'No security policy events logged yet.';
        this.secLogsBox.appendChild(empty);
      } else {
        for (const l of snap.securityLogs.slice(0, 12)) {
          const row = document.createElement('div');
          row.className =
            'zyvra-card rounded-lg border px-2.5 py-1.5 text-xs flex items-center justify-between gap-2';
          const ev = document.createElement('span');
          ev.className = l.level === 'warn' ? 'text-rose-300' : 'text-purple-200';
          ev.textContent = l.event;
          const ts = document.createElement('span');
          ts.className = 'font-mono text-[10px] text-slate-500 shrink-0';
          ts.textContent = new Date(l.timestamp).toLocaleTimeString();
          row.append(ev, ts);
          this.secLogsBox.appendChild(row);
        }
      }
    }
  }
}
