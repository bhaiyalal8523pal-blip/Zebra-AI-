import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';

export class ModulesTab {
  readonly element: HTMLDivElement;

  private perfGrid!: HTMLDivElement;
  private diagBtn!: HTMLButtonElement;
  private diagBox!: HTMLDivElement;
  private modulesBox!: HTMLDivElement;
  private lastKey = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. Performance Telemetry + Self-Test Runner (List 01 & List 15)
    const topCard = document.createElement('div');
    topCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const headRow = document.createElement('div');
    headRow.className = 'flex items-center justify-between gap-2';
    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    title.textContent = 'System Performance & Diagnostics';

    this.diagBtn = document.createElement('button');
    this.diagBtn.type = 'button';
    this.diagBtn.className =
      'zyvra-neon-btn min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-40';
    this.diagBtn.textContent = '🧪 Run Self-Test';
    this.diagBtn.addEventListener('click', async () => {
      this.diagBtn.disabled = true;
      this.diagBtn.textContent = 'Testing...';
      await this.agent.runDiagnostics();
      this.diagBtn.disabled = false;
      this.diagBtn.textContent = '🧪 Run Self-Test';
    });
    headRow.append(title, this.diagBtn);

    this.perfGrid = document.createElement('div');
    this.perfGrid.className = 'grid grid-cols-3 gap-2 text-center text-xs';

    this.diagBox = document.createElement('div');
    this.diagBox.className = 'space-y-1.5';

    topCard.append(headRow, this.perfGrid, this.diagBox);

    // 2. 18 Core Modules Matrix
    const modIntro = document.createElement('p');
    modIntro.className = 'text-xs text-purple-200/80 pt-1';
    modIntro.textContent = '18 Autonomous Multimodal Modules powering JEBRA AI:';

    this.modulesBox = document.createElement('div');
    this.modulesBox.className = 'space-y-2';

    this.element.append(topCard, modIntro, this.modulesBox);
  }

  update(snap: ZyvraSnapshot): void {
    const key = [
      snap.performance.brainCalls,
      snap.performance.avgBrainLatencyMs,
      snap.performance.completedTasks,
      snap.performance.failedTasks,
      snap.diagnostics?.ranAt ?? 'no-diag',
      ...snap.modules.map((m) => `${m.id}:${m.status}:${m.lastActivity ?? ''}`),
    ].join('|');

    if (key === this.lastKey) return;
    this.lastKey = key;

    // Performance grid
    this.perfGrid.innerHTML = '';
    const metrics = [
      { label: 'Brain Calls', val: String(snap.performance.brainCalls) },
      { label: 'Avg Latency', val: `${snap.performance.avgBrainLatencyMs} ms` },
      { label: 'Tasks OK / Err', val: `${snap.performance.completedTasks} / ${snap.performance.failedTasks}` },
    ];
    for (const m of metrics) {
      const cell = document.createElement('div');
      cell.className = 'rounded-lg border border-purple-500/20 bg-[#07070c] p-2';
      const v = document.createElement('p');
      v.className = 'font-mono font-bold text-slate-100 tabular-nums';
      v.textContent = m.val;
      const l = document.createElement('p');
      l.className = 'text-[10px] text-slate-400';
      l.textContent = m.label;
      cell.append(v, l);
      this.perfGrid.appendChild(cell);
    }

    // Diagnostics report
    this.diagBox.innerHTML = '';
    if (snap.diagnostics) {
      const hdr = document.createElement('p');
      hdr.className = 'text-xs font-semibold text-emerald-300';
      hdr.textContent = `Verification Report: ${snap.diagnostics.passedCount}/${snap.diagnostics.totalCount} Passed`;
      this.diagBox.appendChild(hdr);
      for (const chk of snap.diagnostics.checks) {
        const row = document.createElement('div');
        row.className =
          'rounded-lg border border-purple-500/20 bg-[#07070c] px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs';
        const left = document.createElement('div');
        const nm = document.createElement('p');
        nm.className = 'font-medium text-slate-200';
        nm.textContent = `${chk.passed ? '✅' : '⚠️'} ${chk.name}`;
        const dt = document.createElement('p');
        dt.className = 'text-[11px] text-slate-400';
        dt.textContent = chk.detail;
        left.append(nm, dt);
        row.appendChild(left);
        this.diagBox.appendChild(row);
      }
    }

    // 18 Modules list
    this.modulesBox.innerHTML = '';
    for (const mod of snap.modules) {
      const row = document.createElement('div');
      row.className =
        'zyvra-card rounded-xl border p-3 flex items-start justify-between gap-2';

      const info = document.createElement('div');
      info.className = 'space-y-0.5 min-w-0';
      const title = document.createElement('p');
      title.className = 'font-display text-xs font-bold text-slate-100';
      title.textContent = `${mod.index}. ${mod.name}`;
      const hi = document.createElement('p');
      hi.className = 'text-xs text-purple-200/90';
      hi.textContent = mod.roleHi;
      const en = document.createElement('p');
      en.className = 'text-[11px] text-slate-400';
      en.textContent = mod.lastActivity ? `${mod.roleEn} (${mod.lastActivity})` : mod.roleEn;
      info.append(title, hi, en);

      const badge = document.createElement('span');
      badge.className =
        mod.status === 'active'
          ? 'shrink-0 rounded border border-purple-500/40 px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/20 text-purple-200'
          : mod.status === 'error'
            ? 'shrink-0 rounded border border-rose-500/40 px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/20 text-rose-300'
            : mod.status === 'waiting'
              ? 'shrink-0 rounded border border-rose-500/40 px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/20 text-rose-200'
              : 'shrink-0 rounded border border-emerald-500/30 px-1.5 py-0.5 font-mono text-[10px] bg-emerald-500/15 text-emerald-300';
      badge.textContent = mod.status.toUpperCase();

      row.append(info, badge);
      this.modulesBox.appendChild(row);
    }
  }
}
