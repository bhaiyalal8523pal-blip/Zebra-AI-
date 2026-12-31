import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import { buildZipDataUrl } from '../../utils/zipBuilder';

export class CodingWorkstationTab {
  readonly element: HTMLDivElement;

  private fileTabsBar!: HTMLDivElement;
  private newFileInput!: HTMLInputElement;
  private editorArea!: HTMLTextAreaElement;
  private issuesBanner!: HTMLDivElement;
  private aiTaskInput!: HTMLInputElement;
  private aiResponseBox!: HTMLDivElement;
  private previewFrame!: HTMLIFrameElement;
  private statusEl!: HTMLParagraphElement;

  private askBtn!: HTMLButtonElement;
  private fixBtn!: HTMLButtonElement;
  private lastFilesKey = '';
  private lastActiveFileId = '';
  private lastIssuesKey = '__init__';
  private lastAssistSummary = '';
  private showPreview = true;

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. Project File Manager & Editor Card
    const ideCard = document.createElement('section');
    ideCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const topRow = document.createElement('div');
    topRow.className = 'flex flex-wrap items-center justify-between gap-2';
    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-amber-300';
    title.textContent = 'JEBRA AI · Coding Workstation IDE';

    const exportZipBtn = this.makeBtn(
      '📦 Export Workspace (.zip)',
      'border border-cyan-500/50 bg-cyan-500/15 text-cyan-100 font-bold',
      () => {
        const files = this.agent.codingWorkstation.getState().files;
        const zipDataUrl = buildZipDataUrl(files.map((f) => ({ path: f.name, content: f.content })));
        const b64 = (zipDataUrl.split(',')[1] || '').replace(/=+$/, '');
        const byteLength = Math.floor((b64.length * 3) / 4);
        const name = `jebra-code-workspace-${Date.now()}.zip`;
        const a = document.createElement('a');
        a.href = zipDataUrl;
        a.download = name;
        a.click();
        this.agent.registerDownload(name, 'code', 'application/zip', zipDataUrl, byteLength);
      }
    );
    topRow.append(title, exportZipBtn);

    const apiNote = document.createElement('p');
    apiNote.className =
      'text-[11px] text-cyan-200/85 bg-[#050914] border border-cyan-500/25 rounded-lg px-2.5 py-1.5';
    apiNote.textContent =
      'Free Local: Multi-file IDE, Static Syntax Check, Live Sandbox & ZIP Export · Demo Mode (Optional GEMINI_API_KEY): AI Explain & Auto-Fix.';

    const newFileRow = document.createElement('div');
    newFileRow.className = 'flex gap-1.5';
    this.newFileInput = document.createElement('input');
    this.newFileInput.type = 'text';
    this.newFileInput.placeholder = 'New file name (e.g., helper.js or Main.kt)';
    this.newFileInput.setAttribute('aria-label', 'New workspace file name');
    this.newFileInput.className =
      'min-w-0 flex-1 rounded-lg border border-cyan-500/35 bg-[#050914] px-2.5 py-1.5 text-xs text-slate-100';
    const addFileBtn = this.makeBtn(
      '+ New File',
      'border border-amber-500/50 bg-amber-500/20 text-amber-100 font-bold',
      () => {
        const nm = this.newFileInput.value.trim() || `module-${Date.now().toString().slice(-3)}.js`;
        this.agent.codingWorkstation.createFile(nm, `// ${nm} created in JEBRA AI Coding Workstation\n`);
        this.newFileInput.value = '';
      }
    );
    newFileRow.append(this.newFileInput, addFileBtn);

    this.fileTabsBar = document.createElement('div');
    this.fileTabsBar.className = 'no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1';

    this.editorArea = document.createElement('textarea');
    this.editorArea.rows = 10;
    this.editorArea.spellcheck = false;
    this.editorArea.setAttribute('aria-label', 'Workspace code editor');
    this.editorArea.className =
      'jebra-scroll w-full rounded-xl border border-cyan-500/35 bg-[#040712] p-2.5 text-xs font-mono text-cyan-100 leading-relaxed focus:border-amber-400 focus:outline-none';
    this.editorArea.addEventListener('input', () => {
      const active = this.agent.codingWorkstation.getActiveFile();
      this.agent.codingWorkstation.updateFileContent(active.id, this.editorArea.value);
    });

    this.issuesBanner = document.createElement('div');
    this.issuesBanner.className = 'rounded-lg border p-2 text-xs';

    // AI Code Assistant controls
    const aiRow = document.createElement('div');
    aiRow.className = 'flex flex-wrap gap-1.5';
    this.aiTaskInput = document.createElement('input');
    this.aiTaskInput.type = 'text';
    this.aiTaskInput.placeholder = 'Ask AI Assistant (e.g., Fix syntax errors or add neon animation)...';
    this.aiTaskInput.setAttribute('aria-label', 'AI coding assistant instruction');
    this.aiTaskInput.className =
      'min-w-0 basis-full sm:basis-auto sm:flex-1 rounded-lg border border-purple-500/35 bg-[#050914] px-2.5 py-2 text-xs text-slate-100';

    this.askBtn = this.makeBtn('🤖 Explain / Check', 'jebra-neon-btn font-bold', () =>
      void this.agent.codingWorkstation.askCodeAssistant(
        this.aiTaskInput.value.trim() || 'Check this file for syntax or logic bugs and explain briefly.',
        false
      )
    );
    this.fixBtn = this.makeBtn(
      '🛠️ Auto-Fix File',
      'border border-emerald-500/55 bg-emerald-600/20 text-emerald-100 font-bold',
      () =>
        void this.agent.codingWorkstation.askCodeAssistant(
          this.aiTaskInput.value.trim() || 'Fix any bugs, syntax errors, and clean up formatting.',
          true
        )
    );
    const runPreviewBtn = this.makeBtn(
      '▶ Run Live Preview',
      'border border-cyan-500/50 bg-cyan-600/20 text-cyan-100 font-bold',
      () => {
        this.showPreview = true;
        this.refreshPreview();
      }
    );

    aiRow.append(this.aiTaskInput, this.askBtn, this.fixBtn, runPreviewBtn);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    this.aiResponseBox = document.createElement('div');
    this.aiResponseBox.className =
      'hidden rounded-xl border border-purple-500/35 bg-[#060a17] p-2.5 space-y-1 text-xs text-slate-200';

    ideCard.append(
      topRow,
      apiNote,
      newFileRow,
      this.fileTabsBar,
      this.editorArea,
      this.issuesBanner,
      aiRow,
      this.statusEl,
      this.aiResponseBox
    );

    // 2. Live Sandbox Execution Iframe
    const previewCard = document.createElement('section');
    previewCard.className = 'jebra-card rounded-xl border p-3 space-y-2';

    const prevHead = document.createElement('div');
    prevHead.className = 'flex items-center justify-between';
    const prevTitle = document.createElement('h4');
    prevTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    prevTitle.textContent = 'Live Workspace Output Sandbox';
    const refreshBtn = this.makeBtn(
      '↻ Refresh',
      'border border-cyan-500/40 bg-[#0d162d] text-cyan-200',
      () => this.refreshPreview()
    );
    prevHead.append(prevTitle, refreshBtn);

    this.previewFrame = document.createElement('iframe');
    this.previewFrame.title = 'JEBRA AI Coding Workstation Output';
    this.previewFrame.setAttribute('sandbox', 'allow-scripts');
    this.previewFrame.className = 'w-full h-64 rounded-xl border border-cyan-500/30 bg-white';
    this.refreshPreview();

    previewCard.append(prevHead, this.previewFrame);

    this.element.append(ideCard, previewCard);
  }

  private refreshPreview(): void {
    if (!this.showPreview) return;
    this.previewFrame.srcdoc = this.agent.codingWorkstation.buildPreviewHtml();
  }

  private makeBtn(label: string, classes: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = `min-h-[36px] rounded-lg px-2.5 py-1 text-xs transition hover:brightness-110 disabled:opacity-40 shrink-0 ${classes}`;
    btn.addEventListener('click', onClick);
    return btn;
  }

  update(snap: ZyvraSnapshot): void {
    const c = snap.coding;
    this.askBtn.disabled = c.busy;
    this.fixBtn.disabled = c.busy;
    this.askBtn.textContent = c.busy ? 'Thinking...' : '🤖 Explain / Check';

    if (c.lastError) {
      this.statusEl.textContent = c.lastError;
      this.statusEl.classList.remove('hidden');
    } else {
      this.statusEl.classList.add('hidden');
    }

    const filesKey = c.files.map((f) => `${f.id}:${f.name}`).join('|') + `|active:${c.activeFileId}`;
    if (filesKey !== this.lastFilesKey) {
      this.lastFilesKey = filesKey;
      this.fileTabsBar.innerHTML = '';
      for (const file of c.files) {
        const wrap = document.createElement('div');
        wrap.className = 'inline-flex items-center shrink-0';

        const tab = document.createElement('button');
        tab.type = 'button';
        tab.textContent = file.name;
        const active = file.id === c.activeFileId;
        tab.className = active
          ? 'min-h-[32px] rounded-lg border border-amber-400/75 bg-amber-500/20 px-2.5 py-1 text-xs font-mono font-bold text-amber-100'
          : 'min-h-[32px] rounded-lg border border-cyan-500/25 bg-[#050914] px-2.5 py-1 text-xs font-mono text-slate-300 hover:text-white';
        tab.addEventListener('click', () => this.agent.codingWorkstation.selectFile(file.id));
        wrap.appendChild(tab);

        if (c.files.length > 1) {
          const del = document.createElement('button');
          del.type = 'button';
          del.textContent = '×';
          del.setAttribute('aria-label', `Delete ${file.name}`);
          del.className =
            'ml-1 rounded px-1.5 py-0.5 text-xs text-rose-300 hover:bg-rose-500/20';
          del.addEventListener('click', () => this.agent.codingWorkstation.deleteFile(file.id));
          wrap.appendChild(del);
        }
        this.fileTabsBar.appendChild(wrap);
      }
    }

    const activeFile = c.files.find((f) => f.id === c.activeFileId) ?? c.files[0];
    if (activeFile && (this.lastActiveFileId !== activeFile.id || document.activeElement !== this.editorArea)) {
      this.lastActiveFileId = activeFile.id;
      if (this.editorArea.value !== activeFile.content) {
        this.editorArea.value = activeFile.content;
      }
    }

    const issuesKey = c.issues.map((i) => `${i.fileName}:${i.severity}:${i.message}`).join('|');
    if (issuesKey !== this.lastIssuesKey) {
      this.lastIssuesKey = issuesKey;
      this.issuesBanner.innerHTML = '';
      if (c.issues.length === 0) {
        this.issuesBanner.className =
          'rounded-lg border border-emerald-500/35 bg-emerald-950/30 p-2 text-xs text-emerald-200';
        this.issuesBanner.textContent = '✓ Static Syntax Check Passed: 0 errors detected across workspace files.';
      } else {
        this.issuesBanner.className =
          'rounded-lg border border-rose-500/60 bg-rose-950/40 p-2 space-y-1 text-xs text-rose-200';
        for (const issue of c.issues) {
          const p = document.createElement('p');
          p.textContent = `⚠️ [${issue.fileName}] ${issue.message}`;
          this.issuesBanner.appendChild(p);
        }
      }
    }

    const assistKey = c.lastAssistResult?.summary || '';
    if (assistKey !== this.lastAssistSummary) {
      this.lastAssistSummary = assistKey;
      this.aiResponseBox.innerHTML = '';
      if (c.lastAssistResult) {
        this.aiResponseBox.classList.remove('hidden');
        const hi = document.createElement('p');
        hi.className = 'font-semibold text-cyan-200';
        hi.textContent = c.lastAssistResult.explanationHi;
        const en = document.createElement('p');
        en.className = 'text-slate-300';
        en.textContent = c.lastAssistResult.explanationEn;
        this.aiResponseBox.append(hi, en);
      } else {
        this.aiResponseBox.classList.add('hidden');
      }
    }
  }
}
