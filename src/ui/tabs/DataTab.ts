import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import type { HistoryStatus } from '../../types';

export class DataTab {
  readonly element: HTMLDivElement;

  private subMode: 'memory' | 'history' = 'memory';
  private memBtn!: HTMLButtonElement;
  private histBtn!: HTMLButtonElement;

  private memSection!: HTMLDivElement;
  private memSearchInput!: HTMLInputElement;
  private memListBox!: HTMLDivElement;
  private importMsgEl!: HTMLParagraphElement;

  private histSection!: HTMLDivElement;
  private histFilterSelect!: HTMLSelectElement;
  private histSearchInput!: HTMLInputElement;
  private histListBox!: HTMLDivElement;

  private latestSnap: ZyvraSnapshot | null = null;
  private lastMemKey = '';
  private lastHistKey = '';
  private editingMemId: string | null = null;

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    const switcher = document.createElement('div');
    switcher.className = 'grid grid-cols-2 gap-2';

    this.memBtn = document.createElement('button');
    this.memBtn.type = 'button';
    this.memBtn.textContent = '🧠 Memory & Backup';
    this.memBtn.addEventListener('click', () => {
      this.subMode = 'memory';
      this.refreshMode();
    });

    this.histBtn = document.createElement('button');
    this.histBtn.type = 'button';
    this.histBtn.textContent = '📜 History & Export';
    this.histBtn.addEventListener('click', () => {
      this.subMode = 'history';
      this.refreshMode();
    });

    switcher.append(this.memBtn, this.histBtn);

    // MEMORY SECTION
    this.memSection = document.createElement('div');
    this.memSection.className = 'space-y-3';

    const form = document.createElement('form');
    form.className = 'zyvra-card rounded-xl border p-3 space-y-2';
    const formTitle = document.createElement('h3');
    formTitle.className = 'font-display text-xs font-semibold uppercase text-rose-300';
    formTitle.textContent = 'Add Persistent Memory';

    const keyInput = document.createElement('input');
    keyInput.type = 'text';
    keyInput.placeholder = 'Topic / Key (e.g., Favorite Tea)';
    keyInput.setAttribute('aria-label', 'Memory key');
    keyInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';

    const valInput = document.createElement('input');
    valInput.type = 'text';
    valInput.placeholder = 'Value (e.g., Masala Chai at 7 AM)';
    valInput.setAttribute('aria-label', 'Memory value');
    valInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className =
      'zyvra-neon-btn min-h-[38px] w-full rounded-lg py-1.5 text-xs font-bold transition';
    saveBtn.textContent = 'Save Memory';

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!keyInput.value.trim() || !valInput.value.trim()) return;
      this.agent.addMemoryManual(keyInput.value, valInput.value);
      keyInput.value = '';
      valInput.value = '';
    });
    form.append(formTitle, keyInput, valInput, saveBtn);

    const memTools = document.createElement('div');
    memTools.className = 'space-y-2';
    this.memSearchInput = document.createElement('input');
    this.memSearchInput.type = 'search';
    this.memSearchInput.placeholder = 'Search memories...';
    this.memSearchInput.setAttribute('aria-label', 'Search saved memories');
    this.memSearchInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';
    this.memSearchInput.addEventListener('input', () => {
      this.lastMemKey = '';
      if (this.latestSnap) this.renderMemories();
    });

    const backupRow = document.createElement('div');
    backupRow.className = 'flex flex-wrap gap-1.5';
    const exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className =
      'min-h-[38px] rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25';
    exportBtn.textContent = '⬇ Export Backup JSON';
    exportBtn.addEventListener('click', () => {
      this.downloadJson(this.agent.memorySystem.exportJson(), 'jebra-memories-backup.json');
    });

    const importLabel = document.createElement('label');
    importLabel.className =
      'min-h-[38px] inline-flex items-center cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25';
    importLabel.textContent = '⬆ Restore JSON';
    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.json,application/json';
    importInput.className = 'sr-only';
    importInput.addEventListener('change', () => {
      const f = importInput.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const count = this.agent.importMemories(String(reader.result || ''));
          this.importMsgEl.textContent = `Restored ${count} memories successfully.`;
          this.importMsgEl.className = 'text-xs text-emerald-300';
        } catch (err) {
          this.importMsgEl.textContent = err instanceof Error ? err.message : 'Restore failed.';
          this.importMsgEl.className = 'text-xs text-rose-300';
        } finally {
          importInput.value = '';
        }
      };
      reader.readAsText(f);
    });
    importLabel.appendChild(importInput);
    backupRow.append(exportBtn, importLabel);

    this.importMsgEl = document.createElement('p');
    this.importMsgEl.className = 'text-xs text-slate-400';

    memTools.append(this.memSearchInput, backupRow, this.importMsgEl);
    this.memListBox = document.createElement('div');
    this.memListBox.className = 'space-y-2';
    this.memSection.append(form, memTools, this.memListBox);

    // HISTORY SECTION
    this.histSection = document.createElement('div');
    this.histSection.className = 'hidden space-y-2.5';

    const histControls = document.createElement('div');
    histControls.className = 'flex flex-wrap items-center gap-1.5';

    this.histFilterSelect = document.createElement('select');
    this.histFilterSelect.setAttribute('aria-label', 'Filter history by status');
    this.histFilterSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2 py-1.5 text-xs text-slate-100';
    for (const st of ['all', 'completed', 'pending', 'denied', 'failed', 'cancelled']) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st.toUpperCase();
      this.histFilterSelect.appendChild(opt);
    }
    this.histFilterSelect.addEventListener('change', () => {
      this.lastHistKey = '';
      if (this.latestSnap) this.renderHistory();
    });

    this.histSearchInput = document.createElement('input');
    this.histSearchInput.type = 'search';
    this.histSearchInput.placeholder = 'Filter history...';
    this.histSearchInput.setAttribute('aria-label', 'Search command history');
    this.histSearchInput.className =
      'min-w-0 flex-1 rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';
    this.histSearchInput.addEventListener('input', () => {
      this.lastHistKey = '';
      if (this.latestSnap) this.renderHistory();
    });

    const histExportBtn = document.createElement('button');
    histExportBtn.type = 'button';
    histExportBtn.className =
      'min-h-[38px] rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25';
    histExportBtn.textContent = '⬇ Export';
    histExportBtn.addEventListener('click', () => {
      this.downloadJson(this.agent.historySystem.exportJson(), 'jebra-history-export.json');
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className =
      'min-h-[38px] rounded-lg border border-rose-500/35 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/15 transition';
    clearBtn.textContent = 'Clear';
    clearBtn.addEventListener('click', () => this.agent.clearHistory());

    histControls.append(this.histFilterSelect, this.histSearchInput, histExportBtn, clearBtn);

    this.histListBox = document.createElement('div');
    this.histListBox.className = 'space-y-2';
    this.histSection.append(histControls, this.histListBox);

    this.element.append(switcher, this.memSection, this.histSection);
    this.refreshMode();
  }

  private refreshMode(): void {
    const active =
      'zyvra-neon-btn min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition';
    const idle =
      'min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium bg-[#12121d] border border-purple-500/30 text-slate-300 hover:text-white transition';
    this.memBtn.className = this.subMode === 'memory' ? active : idle;
    this.histBtn.className = this.subMode === 'history' ? active : idle;

    if (this.subMode === 'memory') {
      this.memSection.classList.remove('hidden');
      this.histSection.classList.add('hidden');
    } else {
      this.memSection.classList.add('hidden');
      this.histSection.classList.remove('hidden');
    }
  }

  update(snap: ZyvraSnapshot): void {
    this.latestSnap = snap;
    this.renderMemories();
    this.renderHistory();
  }

  private renderMemories(): void {
    const query = this.memSearchInput.value.trim();
    const list = this.agent.memorySystem.search(query);
    const key = `${query}|${this.editingMemId}|${list.map((m) => `${m.id}:${m.value}`).join('|')}`;
    if (key === this.lastMemKey) return;
    this.lastMemKey = key;

    this.memListBox.innerHTML = '';
    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'text-xs text-slate-400 py-3 text-center';
      empty.textContent = 'No matching memories found.';
      this.memListBox.appendChild(empty);
      return;
    }

    for (const mem of list) {
      const item = document.createElement('div');
      item.className =
        'zyvra-card rounded-xl border p-3 flex items-start justify-between gap-2';
      const left = document.createElement('div');
      left.className = 'min-w-0 flex-1 space-y-1';
      const k = document.createElement('p');
      k.className = 'text-xs font-bold text-purple-300';
      k.textContent = mem.key;
      left.appendChild(k);

      if (this.editingMemId === mem.id && !mem.pinned) {
        const editInput = document.createElement('input');
        editInput.type = 'text';
        editInput.value = mem.value;
        editInput.setAttribute('aria-label', `Edit value for ${mem.key}`);
        editInput.className =
          'w-full rounded-lg border border-rose-500/60 bg-[#07070c] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none';

        const commitEdit = () => {
          this.agent.updateMemory(mem.id, editInput.value);
          this.editingMemId = null;
          this.lastMemKey = '';
          this.renderMemories();
        };

        editInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitEdit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            this.editingMemId = null;
            this.lastMemKey = '';
            this.renderMemories();
          }
        });

        const saveEdit = document.createElement('button');
        saveEdit.type = 'button';
        saveEdit.className =
          'zyvra-neon-btn mt-1.5 min-h-[32px] rounded-lg px-3 py-1 text-[11px] font-bold';
        saveEdit.textContent = 'Save';
        saveEdit.addEventListener('click', commitEdit);
        left.append(editInput, saveEdit);
      } else {
        const v = document.createElement('p');
        v.className = 'text-xs text-slate-100 break-words';
        v.textContent = mem.value;
        left.appendChild(v);
      }
      item.appendChild(left);

      if (!mem.pinned) {
        const btns = document.createElement('div');
        btns.className = 'flex items-center gap-1.5 shrink-0';
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'min-h-[32px] rounded px-1.5 text-xs text-purple-300 hover:text-purple-100';
        editBtn.textContent = this.editingMemId === mem.id ? 'Cancel' : 'Edit';
        editBtn.addEventListener('click', () => {
          this.editingMemId = this.editingMemId === mem.id ? null : mem.id;
          this.lastMemKey = '';
          this.renderMemories();
        });

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'min-h-[32px] rounded px-1.5 text-xs text-rose-300 hover:text-rose-200';
        del.textContent = 'Delete';
        del.setAttribute('aria-label', `Delete memory ${mem.key}`);
        del.addEventListener('click', () => this.agent.deleteMemory(mem.id));
        btns.append(editBtn, del);
        item.appendChild(btns);
      } else {
        const pin = document.createElement('span');
        pin.className = 'rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-mono text-rose-300 shrink-0';
        pin.textContent = 'CORE';
        item.appendChild(pin);
      }
      this.memListBox.appendChild(item);
    }
  }

  private renderHistory(): void {
    const statusFilter = (this.histFilterSelect.value || 'all') as 'all' | HistoryStatus;
    const query = this.histSearchInput.value.trim();
    const entries = this.agent.historySystem.filter(statusFilter, query);
    const key = `${statusFilter}|${query}|${entries.map((h) => `${h.id}:${h.status}:${h.deliverableSummary ?? ''}`).join('|')}`;
    if (key === this.lastHistKey) return;
    this.lastHistKey = key;

    this.histListBox.innerHTML = '';
    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'text-xs text-slate-400 py-4 text-center';
      empty.textContent = 'No matching history records.';
      this.histListBox.appendChild(empty);
      return;
    }

    for (const entry of entries) {
      const row = document.createElement('div');
      row.className = 'zyvra-card rounded-xl border p-3 space-y-1.5';
      const head = document.createElement('div');
      head.className = 'flex items-center justify-between gap-2';
      const cmd = document.createElement('p');
      cmd.className = 'text-xs font-semibold text-slate-100 truncate';
      cmd.textContent = entry.command;
      const badge = document.createElement('span');
      badge.className =
        entry.status === 'completed'
          ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-emerald-500/20 text-emerald-300'
          : entry.status === 'denied' || entry.status === 'failed' || entry.status === 'cancelled'
            ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/20 text-rose-300'
            : 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/20 text-purple-200';
      badge.textContent = entry.status.toUpperCase();
      head.append(cmd, badge);

      const reply = document.createElement('p');
      reply.className = 'text-xs text-slate-300 line-clamp-2';
      reply.textContent = entry.deliverableSummary || entry.replyHi;

      const rerun = document.createElement('button');
      rerun.type = 'button';
      rerun.className = 'min-h-[30px] text-[11px] font-medium text-purple-300 hover:text-rose-300 hover:underline';
      rerun.textContent = '↻ Re-run command';
      rerun.addEventListener('click', () => void this.agent.executeCommand(entry.command));

      row.append(head, reply, rerun);
      this.histListBox.appendChild(row);
    }
  }

  private downloadJson(content: string, filename: string): void {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    this.agent.registerDownload(filename, 'backup', 'application/json', url, blob.size);
  }
}
