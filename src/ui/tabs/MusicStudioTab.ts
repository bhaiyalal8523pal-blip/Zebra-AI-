import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';

export class MusicStudioTab {
  readonly element: HTMLDivElement;

  private playStopBtn!: HTMLButtonElement;
  private bpmInput!: HTMLInputElement;
  private bpmLabel!: HTMLSpanElement;
  private seqGridBox!: HTMLDivElement;

  private recordBtn!: HTMLButtonElement;
  private trimStartInput!: HTMLInputElement;
  private trimEndInput!: HTMLInputElement;
  private lowpassInput!: HTMLInputElement;
  private exportWavBtn!: HTMLButtonElement;
  private exportLoadedBtn!: HTMLButtonElement;
  private audioEl!: HTMLAudioElement;
  private downloadLink!: HTMLAnchorElement;
  private statusEl!: HTMLParagraphElement;

  private lastGridKey = '';
  private lastExportUrl = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. 16-Step Sequencer & SFX Pads
    const seqCard = document.createElement('section');
    seqCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const topRow = document.createElement('div');
    topRow.className = 'flex flex-wrap items-center justify-between gap-2';
    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-pink-300';
    title.textContent = 'JEBRA AI · Music & Audio Studio';

    this.playStopBtn = this.makeBtn('▶ Play Beat', 'jebra-neon-btn font-bold', () => {
      if (this.agent.musicStudio.getState().playing) this.agent.musicStudio.stopSequencer();
      else this.agent.musicStudio.startSequencer();
    });
    topRow.append(title, this.playStopBtn);

    const honestNote = document.createElement('p');
    honestNote.className =
      'text-[11px] text-amber-200/90 bg-[#060a17] border border-amber-500/30 rounded-lg px-2.5 py-1.5';
    honestNote.textContent =
      'Capability Notice: Paid cloud music generation (Lyria) requires paid API keys (declined). This Music Studio synthesizes live 16-step Web Audio beats, SFX, mic takes, audio trim/lowpass filters & real PCM16 .WAV export locally.';

    const bpmRow = document.createElement('div');
    bpmRow.className = 'flex items-center gap-2 text-xs';
    const bpmText = document.createElement('span');
    bpmText.className = 'w-12 text-slate-300';
    bpmText.textContent = 'BPM';
    this.bpmInput = document.createElement('input');
    this.bpmInput.type = 'range';
    this.bpmInput.min = '60';
    this.bpmInput.max = '180';
    this.bpmInput.value = '118';
    this.bpmInput.setAttribute('aria-label', 'Tempo BPM');
    this.bpmInput.className = 'flex-1 accent-pink-500';
    this.bpmInput.addEventListener('input', () => {
      this.agent.musicStudio.updateSettings({ bpm: Number(this.bpmInput.value) });
    });
    this.bpmLabel = document.createElement('span');
    this.bpmLabel.className = 'w-14 text-right font-mono text-cyan-200 tabular-nums';
    this.bpmLabel.textContent = '118 BPM';
    bpmRow.append(bpmText, this.bpmInput, this.bpmLabel);

    this.seqGridBox = document.createElement('div');
    this.seqGridBox.className = 'space-y-1.5 overflow-x-auto pb-1';

    // 4 SFX Trigger Pads
    const sfxRow = document.createElement('div');
    sfxRow.className = 'grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1';
    const sfxPads: Array<{ id: 'laser' | 'chime' | 'bass_drop' | 'cyber_ui'; label: string }> = [
      { id: 'laser', label: '⚡ Laser SFX' },
      { id: 'chime', label: '🔔 Cyber Chime' },
      { id: 'bass_drop', label: '💥 Bass Drop' },
      { id: 'cyber_ui', label: '🎛️ UI Pulse' },
    ];
    for (const pad of sfxPads) {
      sfxRow.appendChild(
        this.makeBtn(pad.label, 'border border-purple-500/40 bg-[#0d162d] text-purple-100', () =>
          this.agent.musicStudio.triggerSfx(pad.id)
        )
      );
    }

    seqCard.append(topRow, honestNote, bpmRow, this.seqGridBox, sfxRow);

    // 2. Audio Upload / Voice Recorder / Trim & Filter WAV Exporter
    const editCard = document.createElement('section');
    editCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const editHead = document.createElement('div');
    editHead.className = 'flex flex-wrap items-center justify-between gap-2';
    const editTitle = document.createElement('h4');
    editTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    editTitle.textContent = 'Voice Recorder, Trim, Filter & .WAV Export';

    const uploadLabel = document.createElement('label');
    uploadLabel.className =
      'min-h-[34px] inline-flex items-center cursor-pointer rounded-lg border border-cyan-500/40 bg-[#0d162d] px-2.5 py-1 text-xs font-semibold text-cyan-100 hover:border-pink-400 transition';
    uploadLabel.textContent = '📂 Load Audio File';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'audio/*';
    fileInput.setAttribute('aria-label', 'Upload audio file for editing');
    fileInput.className = 'sr-only';
    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      void this.agent.musicStudio.loadAudioFile(f);
      fileInput.value = '';
    });
    uploadLabel.appendChild(fileInput);
    editHead.append(editTitle, uploadLabel);

    const filterGrid = document.createElement('div');
    filterGrid.className = 'grid grid-cols-3 gap-2 text-xs';

    const tsLbl = document.createElement('label');
    tsLbl.className = 'space-y-1 text-slate-300';
    tsLbl.textContent = 'Trim Start %';
    this.trimStartInput = document.createElement('input');
    this.trimStartInput.type = 'number';
    this.trimStartInput.min = '0';
    this.trimStartInput.max = '90';
    this.trimStartInput.value = '0';
    this.trimStartInput.className =
      'w-full rounded-lg border border-cyan-500/35 bg-[#050914] px-2 py-1 text-xs text-slate-100';
    this.trimStartInput.addEventListener('input', () =>
      this.agent.musicStudio.updateSettings({ trimStartPct: Number(this.trimStartInput.value) })
    );
    tsLbl.appendChild(this.trimStartInput);

    const teLbl = document.createElement('label');
    teLbl.className = 'space-y-1 text-slate-300';
    teLbl.textContent = 'Trim End %';
    this.trimEndInput = document.createElement('input');
    this.trimEndInput.type = 'number';
    this.trimEndInput.min = '10';
    this.trimEndInput.max = '100';
    this.trimEndInput.value = '100';
    this.trimEndInput.className =
      'w-full rounded-lg border border-cyan-500/35 bg-[#050914] px-2 py-1 text-xs text-slate-100';
    this.trimEndInput.addEventListener('input', () =>
      this.agent.musicStudio.updateSettings({ trimEndPct: Number(this.trimEndInput.value) })
    );
    teLbl.appendChild(this.trimEndInput);

    const lpLbl = document.createElement('label');
    lpLbl.className = 'space-y-1 text-slate-300';
    lpLbl.textContent = 'Filter Hz';
    this.lowpassInput = document.createElement('input');
    this.lowpassInput.type = 'number';
    this.lowpassInput.min = '400';
    this.lowpassInput.max = '12000';
    this.lowpassInput.step = '200';
    this.lowpassInput.value = '9500';
    this.lowpassInput.className =
      'w-full rounded-lg border border-cyan-500/35 bg-[#050914] px-2 py-1 text-xs text-slate-100';
    this.lowpassInput.addEventListener('input', () =>
      this.agent.musicStudio.updateSettings({ lowpassHz: Number(this.lowpassInput.value) })
    );
    lpLbl.appendChild(this.lowpassInput);
    filterGrid.append(tsLbl, teLbl, lpLbl);

    const actionRow = document.createElement('div');
    actionRow.className = 'flex flex-wrap gap-1.5';

    this.recordBtn = this.makeBtn(
      '🎙️ Record Mic Take',
      'border border-rose-500/55 bg-rose-500/20 text-rose-100 font-semibold',
      () => void this.agent.musicStudio.toggleMicRecording()
    );
    this.exportWavBtn = this.makeBtn(
      '⬇ Export Beat .WAV',
      'border border-emerald-500/55 bg-emerald-600/20 text-emerald-100 font-bold',
      () => {
        const res = this.agent.musicStudio.exportWav(false);
        this.agent.registerDownload(res.fileName, 'audio', 'audio/wav', res.url, res.byteLength);
      }
    );
    this.exportLoadedBtn = this.makeBtn(
      '✂️ Export Edited Audio .WAV',
      'border border-purple-500/50 bg-purple-600/20 text-purple-100 font-semibold',
      () => {
        const res = this.agent.musicStudio.exportWav(true);
        this.agent.registerDownload(res.fileName, 'audio', 'audio/wav', res.url, res.byteLength);
      }
    );
    actionRow.append(this.recordBtn, this.exportWavBtn, this.exportLoadedBtn);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    this.audioEl = document.createElement('audio');
    this.audioEl.controls = true;
    this.audioEl.className = 'hidden w-full h-9';

    this.downloadLink = document.createElement('a');
    this.downloadLink.className =
      'hidden inline-flex items-center text-xs font-bold text-emerald-300 hover:underline';
    this.downloadLink.textContent = '⬇ Download Latest Audio Mix';

    editCard.append(editHead, filterGrid, actionRow, this.statusEl, this.audioEl, this.downloadLink);
    this.element.append(seqCard, editCard);
  }

  private makeBtn(label: string, classes: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = `min-h-[36px] rounded-lg px-2.5 py-1 text-xs transition hover:brightness-110 disabled:opacity-40 ${classes}`;
    btn.addEventListener('click', onClick);
    return btn;
  }

  update(snap: ZyvraSnapshot): void {
    const m = snap.music;
    this.playStopBtn.textContent = m.playing ? '⏹ Stop Beat' : '▶ Play Beat';
    this.bpmInput.value = String(m.settings.bpm);
    this.bpmLabel.textContent = `${m.settings.bpm} BPM`;
    this.recordBtn.textContent = m.recordingMic ? '⏹ Stop Mic Rec' : '🎙️ Record Mic Take';
    this.exportLoadedBtn.disabled = !m.hasLoadedAudio;

    if (m.lastError) {
      this.statusEl.textContent = m.lastError;
      this.statusEl.classList.remove('hidden');
    } else {
      this.statusEl.classList.add('hidden');
    }

    if (m.lastExportUrl && this.lastExportUrl !== m.lastExportUrl) {
      this.lastExportUrl = m.lastExportUrl;
      this.audioEl.src = m.lastExportUrl;
      this.audioEl.classList.remove('hidden');
      this.downloadLink.href = m.lastExportUrl;
      this.downloadLink.download = m.lastExportTitle;
      this.downloadLink.textContent = `⬇ Download ${m.lastExportTitle}`;
      this.downloadLink.classList.remove('hidden');
    }

    const gridKey =
      `${m.currentStep}|` +
      m.tracks.map((t) => `${t.id}:${t.steps.map((s) => (s ? '1' : '0')).join('')}`).join(',');
    if (gridKey !== this.lastGridKey) {
      this.lastGridKey = gridKey;
      this.seqGridBox.innerHTML = '';
      for (const track of m.tracks) {
        const row = document.createElement('div');
        row.className = 'flex items-center gap-0.5 sm:gap-1 w-full min-w-0';
        const lbl = document.createElement('span');
        lbl.className = 'w-10 sm:w-12 shrink-0 text-[10px] sm:text-[11px] font-semibold text-slate-300 truncate';
        lbl.textContent = track.label;
        row.appendChild(lbl);

        track.steps.forEach((active, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('aria-label', `${track.label} step ${idx + 1}`);
          btn.setAttribute('aria-pressed', String(active));
          const isPlayhead = m.currentStep === idx;
          btn.className = active
            ? `h-7 flex-1 min-w-0 rounded border ${isPlayhead ? 'border-white bg-cyan-400' : 'border-pink-400 bg-pink-500/80'} transition`
            : `h-7 flex-1 min-w-0 rounded border ${isPlayhead ? 'border-cyan-400 bg-cyan-950/60' : 'border-purple-500/25 bg-[#050914]'} hover:border-cyan-400/60 transition`;
          btn.addEventListener('click', () => this.agent.musicStudio.toggleStep(track.id, idx));
          row.appendChild(btn);
        });
        this.seqGridBox.appendChild(row);
      }
    }
  }
}
