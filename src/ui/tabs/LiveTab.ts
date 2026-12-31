import { CREATOR_IDENTITY, VOICE_OPTIONS } from '../../constants';
import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import type { VoiceSettings } from '../../types';

const VOICE_STARTERS = [
  'Namaste JEBRA AI, apna parichay do',
  'Bhaiya Lal Pal ke liye AI Portfolio website banao',
  'Aaj ki top technology news Hindi mein batao',
];

export class LiveTab {
  readonly element: HTMLDivElement;

  private avatarCrestEl!: HTMLDivElement;
  private orbStateTitleEl!: HTMLParagraphElement;
  private orbSubTitleEl!: HTMLParagraphElement;
  private micStatusBadgeEl!: HTMLSpanElement;
  private liveTranscriptTextEl!: HTMLParagraphElement;
  private waveBars: HTMLSpanElement[] = [];
  private heroSpeakBtn!: HTMLButtonElement;
  private heroLiveBtn!: HTMLButtonElement;

  private pauseBtn!: HTMLButtonElement;
  private resumeBtn!: HTMLButtonElement;
  private stopBtn!: HTMLButtonElement;
  private retryBtn!: HTMLButtonElement;

  private genderSelect!: HTMLSelectElement;
  private voiceSelect!: HTMLSelectElement;
  private speedInput!: HTMLInputElement;
  private speedLabel!: HTMLSpanElement;
  private pitchInput!: HTMLInputElement;
  private pitchLabel!: HTMLSpanElement;
  private volInput!: HTMLInputElement;
  private volLabel!: HTMLSpanElement;
  private wakeWordBtn!: HTMLButtonElement;

  private planContainer!: HTMLDivElement;
  private subTab: 'transcript' | 'logs' = 'transcript';
  private transcriptBtn!: HTMLButtonElement;
  private logsBtn!: HTMLButtonElement;
  private feedContainer!: HTMLDivElement;

  private lastPlanKey = '';
  private lastFeedKey = '';
  private latestSnap: ZyvraSnapshot | null = null;

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. Premium Futuristic Voice Assistant Hero Screen
    const hero = document.createElement('section');
    hero.className =
      'zyvra-card relative overflow-hidden rounded-2xl border p-4 flex flex-col items-center text-center space-y-3';

    // Dark-blue & purple holographic female voice presence frame (NO pink orb or orbiting rings)
    const presenceFrame = document.createElement('div');
    presenceFrame.className = 'relative flex h-24 w-24 items-center justify-center';

    this.avatarCrestEl = document.createElement('div');
    this.avatarCrestEl.className =
      'relative flex h-20 w-20 items-center justify-center rounded-2xl border border-indigo-400/50 bg-gradient-to-br from-[#0b1332] via-[#1b1548] to-[#2e1065] shadow-[0_0_26px_rgba(99,102,241,0.42)] transition-transform duration-150';
    this.avatarCrestEl.setAttribute('aria-hidden', 'true');
    this.avatarCrestEl.innerHTML = `<svg viewBox="0 0 64 64" class="h-12 w-12 text-indigo-200" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 50c1.5-8.5 6.5-13 12-13s10.5 4.5 12 13" /><circle cx="32" cy="24" r="9" /><path d="M22 25c0-8 4.5-13 10-13s10 5 10 13" opacity="0.65" /><path d="M27 32.5c3 1.5 7 1.5 10 0" /></svg>`;

    presenceFrame.appendChild(this.avatarCrestEl);

    // Reactive Audio Waveform Bars (14 bars in dark blue & purple)
    const waveWrap = document.createElement('div');
    waveWrap.className = 'flex h-7 items-center justify-center gap-1';
    waveWrap.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 14; i++) {
      const bar = document.createElement('span');
      bar.className =
        'w-1 rounded-full bg-gradient-to-t from-blue-500 via-indigo-400 to-purple-400 transition-all duration-100';
      bar.style.height = '6px';
      this.waveBars.push(bar);
      waveWrap.appendChild(bar);
    }

    const statusMeta = document.createElement('div');
    statusMeta.className = 'space-y-0.5';
    this.orbStateTitleEl = document.createElement('p');
    this.orbStateTitleEl.className = 'font-display text-sm font-bold text-slate-50';
    this.orbStateTitleEl.textContent = 'JEBRA AI VOICE ENGINE READY';
    this.orbSubTitleEl = document.createElement('p');
    this.orbSubTitleEl.className = 'text-xs text-purple-200/80';
    this.orbSubTitleEl.textContent = `${CREATOR_IDENTITY.creatorName} (${CREATOR_IDENTITY.creatorLocation}) · Hindi / Hinglish / English`;
    statusMeta.append(this.orbStateTitleEl, this.orbSubTitleEl);

    const heroActions = document.createElement('div');
    heroActions.className = 'grid grid-cols-2 gap-2 w-full';

    this.heroSpeakBtn = document.createElement('button');
    this.heroSpeakBtn.type = 'button';
    this.heroSpeakBtn.className =
      'zyvra-neon-btn min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold transition';
    this.heroSpeakBtn.textContent = '🎤 बोलें / Speak';
    this.heroSpeakBtn.addEventListener('click', () => this.agent.toggleDictation());

    this.heroLiveBtn = document.createElement('button');
    this.heroLiveBtn.type = 'button';
    this.heroLiveBtn.className =
      'min-h-[44px] rounded-xl border border-purple-500/60 bg-[#141122] hover:bg-[#1d1733] px-3 py-2 text-xs font-bold text-purple-100 transition';
    this.heroLiveBtn.textContent = '🎙️ Live Conversation';
    this.heroLiveBtn.addEventListener('click', () => void this.agent.toggleLiveVoiceSession());

    heroActions.append(this.heroSpeakBtn, this.heroLiveBtn);

    const apiNote = document.createElement('p');
    apiNote.className =
      'w-full text-[11px] text-cyan-200/85 bg-[#070a18] border border-cyan-500/25 rounded-lg px-2.5 py-1.5 text-left';
    apiNote.textContent =
      'Free Local: Browser Web Speech Dictation & Hindi/English Voice Output · Demo Mode (Optional GEMINI_API_KEY): Live Conversation & AI Brain.';

    const starterRail = document.createElement('div');
    starterRail.className = 'no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto pt-1';
    for (const s of VOICE_STARTERS) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className =
        'whitespace-nowrap shrink-0 rounded-lg border border-purple-500/30 bg-[#12121d] hover:border-rose-500/60 px-2.5 py-1 text-[11px] text-slate-200 transition';
      chip.textContent = s;
      chip.addEventListener('click', () => void this.agent.executeCommand(s));
      starterRail.appendChild(chip);
    }

    // Live Mic / Speaker Status + Real-time Transcription Panel
    const transcriptPanel = document.createElement('div');
    transcriptPanel.className =
      'w-full rounded-xl border border-purple-500/30 bg-[#07070c] p-2.5 text-left space-y-1.5';

    const trHead = document.createElement('div');
    trHead.className = 'flex items-center justify-between gap-2';
    const trLabel = document.createElement('span');
    trLabel.className = 'font-mono text-[10px] uppercase tracking-wider text-purple-300';
    trLabel.textContent = 'Live Transcription & Mic Status';

    this.micStatusBadgeEl = document.createElement('span');
    this.micStatusBadgeEl.className =
      'whitespace-nowrap shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/30 text-slate-300';
    this.micStatusBadgeEl.textContent = 'MIC OFF · IDLE';
    trHead.append(trLabel, this.micStatusBadgeEl);

    this.liveTranscriptTextEl = document.createElement('p');
    this.liveTranscriptTextEl.className =
      'text-xs text-slate-300 min-h-[20px] whitespace-pre-line leading-relaxed';
    this.liveTranscriptTextEl.textContent =
      'माइक्रोफोन दबाकर बोलें — आपकी आवाज का लाइव टेक्स्ट यहाँ दिखेगा।';

    transcriptPanel.append(trHead, this.liveTranscriptTextEl);

    hero.append(presenceFrame, waveWrap, statusMeta, heroActions, apiNote, transcriptPanel, starterRail);

    // 2. Autonomous Agent Task Controls (Pause / Resume / Emergency Stop / Retry)
    const taskControlsBox = document.createElement('div');
    taskControlsBox.className = 'zyvra-card rounded-xl border p-3 space-y-2';

    const ctrlHead = document.createElement('div');
    ctrlHead.className = 'flex items-center justify-between';
    const ctrlTitle = document.createElement('h3');
    ctrlTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    ctrlTitle.textContent = 'Execution Controls';
    ctrlHead.appendChild(ctrlTitle);

    const btnRow = document.createElement('div');
    btnRow.className = 'grid grid-cols-2 sm:grid-cols-4 gap-1.5';

    this.pauseBtn = this.makeBtn(
      '⏸ Pause',
      'border-purple-500/40 bg-purple-950/50 text-purple-200',
      () => this.agent.pauseTask()
    );
    this.resumeBtn = this.makeBtn(
      '▶ Resume',
      'border-purple-400/50 bg-purple-800/40 text-purple-100',
      () => this.agent.resumeTask()
    );
    this.stopBtn = this.makeBtn(
      '⏹ Stop',
      'border-rose-500/60 bg-rose-950/60 text-rose-200',
      () => this.agent.emergencyStopAll()
    );
    this.retryBtn = this.makeBtn(
      '↻ Retry',
      'border-fuchsia-500/45 bg-fuchsia-950/45 text-fuchsia-200',
      () => void this.agent.retryLastCommand()
    );

    btnRow.append(this.pauseBtn, this.resumeBtn, this.stopBtn, this.retryBtn);
    taskControlsBox.append(ctrlHead, btnRow);

    // 3. Voice Studio Settings (Collapsible)
    const voiceDetails = document.createElement('details');
    voiceDetails.className = 'zyvra-card rounded-xl border p-3';
    const voiceSummary = document.createElement('summary');
    voiceSummary.className =
      'cursor-pointer font-display text-xs font-semibold uppercase tracking-wide text-purple-300 flex items-center justify-between';
    voiceSummary.textContent = 'Voice Studio · Persona, Speed, Pitch & Wake Word';

    const voiceBody = document.createElement('div');
    voiceBody.className = 'pt-3 space-y-2.5 text-xs';

    const row1 = document.createElement('div');
    row1.className = 'grid grid-cols-2 gap-2';

    this.genderSelect = document.createElement('select');
    this.genderSelect.setAttribute('aria-label', 'Voice Gender');
    this.genderSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-1.5 text-xs text-slate-100';
    this.genderSelect.innerHTML = `<option value="female">Female Voice</option><option value="male">Male Voice</option>`;
    this.genderSelect.addEventListener('change', () => {
      const gender = this.genderSelect.value as 'female' | 'male';
      const matching = VOICE_OPTIONS.find((v) => v.gender === gender);
      this.agent.updateVoiceSettings({
        gender,
        voiceName: matching ? matching.voiceName : gender === 'male' ? 'Puck' : 'Kore',
      });
    });

    this.voiceSelect = document.createElement('select');
    this.voiceSelect.setAttribute('aria-label', 'Voice Persona');
    this.voiceSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-1.5 text-xs text-slate-100';
    for (const v of VOICE_OPTIONS) {
      const opt = document.createElement('option');
      opt.value = v.voiceName;
      opt.textContent = v.label;
      this.voiceSelect.appendChild(opt);
    }
    this.voiceSelect.addEventListener('change', () => {
      const voiceName = this.voiceSelect.value as VoiceSettings['voiceName'];
      const opt = VOICE_OPTIONS.find((v) => v.voiceName === voiceName);
      this.agent.updateVoiceSettings({
        voiceName,
        gender: opt?.gender ?? 'female',
      });
    });
    row1.append(this.genderSelect, this.voiceSelect);

    const speedRow = this.makeSliderRow('Speed', '0.6', '1.6', '0.1', '1.0', (val) => {
      this.agent.updateVoiceSettings({ speed: Number(val) });
    });
    this.speedInput = speedRow.input;
    this.speedLabel = speedRow.label;

    const pitchRow = this.makeSliderRow('Pitch', '0.7', '1.3', '0.05', '1.0', (val) => {
      this.agent.updateVoiceSettings({ pitch: Number(val) });
    });
    this.pitchInput = pitchRow.input;
    this.pitchLabel = pitchRow.label;

    const volRow = this.makeSliderRow('Volume', '0', '1', '0.1', '1.0', (val) => {
      this.agent.updateVoiceSettings({ volume: Number(val) });
    });
    this.volInput = volRow.input;
    this.volLabel = volRow.label;

    this.wakeWordBtn = document.createElement('button');
    this.wakeWordBtn.type = 'button';
    this.wakeWordBtn.className =
      'min-h-[40px] w-full rounded-lg border border-rose-500/45 bg-rose-500/15 hover:bg-rose-500/25 py-2 text-xs font-semibold text-rose-200 transition';
    this.wakeWordBtn.addEventListener('click', () => this.agent.toggleWakeWord());

    voiceBody.append(row1, speedRow.row, pitchRow.row, volRow.row, this.wakeWordBtn);
    voiceDetails.append(voiceSummary, voiceBody);

    // 4. Task Planner Steps Container
    this.planContainer = document.createElement('div');

    // 5. Transcript / Live Execution Logs Switcher
    const switchRow = document.createElement('div');
    switchRow.className = 'flex items-center gap-2 pt-1';

    this.transcriptBtn = document.createElement('button');
    this.transcriptBtn.type = 'button';
    this.transcriptBtn.textContent = 'Conversation';
    this.transcriptBtn.addEventListener('click', () => {
      this.subTab = 'transcript';
      this.lastFeedKey = '';
      this.updateSwitchStyles();
      if (this.latestSnap) this.renderFeed(this.latestSnap);
    });

    this.logsBtn = document.createElement('button');
    this.logsBtn.type = 'button';
    this.logsBtn.textContent = 'Execution Logs';
    this.logsBtn.addEventListener('click', () => {
      this.subTab = 'logs';
      this.lastFeedKey = '';
      this.updateSwitchStyles();
      if (this.latestSnap) this.renderFeed(this.latestSnap);
    });

    switchRow.append(this.transcriptBtn, this.logsBtn);
    this.updateSwitchStyles();

    this.feedContainer = document.createElement('div');
    this.feedContainer.className = 'space-y-2.5';

    this.element.append(
      hero,
      taskControlsBox,
      voiceDetails,
      this.planContainer,
      switchRow,
      this.feedContainer
    );
  }

  private makeBtn(label: string, colorClass: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = `min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition hover:brightness-110 disabled:opacity-40 ${colorClass}`;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makeSliderRow(
    title: string,
    min: string,
    max: string,
    step: string,
    val: string,
    onChange: (value: string) => void
  ) {
    const row = document.createElement('div');
    row.className = 'flex items-center gap-2';
    const nameEl = document.createElement('span');
    nameEl.className = 'w-14 text-slate-300 shrink-0';
    nameEl.textContent = title;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = val;
    input.setAttribute('aria-label', `Voice ${title}`);
    input.className = 'flex-1 accent-rose-500';
    const label = document.createElement('span');
    label.className = 'w-10 text-right font-mono text-purple-200 tabular-nums';
    label.textContent = val;
    input.addEventListener('input', () => {
      label.textContent = input.value;
      onChange(input.value);
    });
    row.append(nameEl, input, label);
    return { row, input, label };
  }

  private updateSwitchStyles(): void {
    const active =
      'min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold bg-gradient-to-r from-rose-600/35 to-purple-600/35 border border-rose-500/60 text-white';
    const idle =
      'min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-medium bg-[#10101a] border border-purple-500/25 text-slate-300 hover:text-white';
    this.transcriptBtn.className = this.subTab === 'transcript' ? active : idle;
    this.logsBtn.className = this.subTab === 'logs' ? active : idle;
  }

  update(snap: ZyvraSnapshot): void {
    this.latestSnap = snap;
    const busy =
      snap.agentState === 'thinking' ||
      snap.agentState === 'planning' ||
      snap.agentState === 'executing';

    // Update Female Voice Presence Crest & Waveform Bars
    const activeLevel =
      snap.voiceLevel > 0.02
        ? snap.voiceLevel
        : snap.agentState === 'speaking' || snap.agentState === 'listening'
          ? 0.55
          : busy
            ? 0.35
            : 0.08;
    const scale = 1 + activeLevel * 0.12;
    this.avatarCrestEl.style.transform = `scale(${scale.toFixed(2)})`;
    this.waveBars.forEach((bar, idx) => {
      const waveFactor = Math.abs(Math.sin((idx + 1) * 0.75 + activeLevel * 6));
      const h = Math.round(5 + activeLevel * 20 * (0.4 + 0.6 * waveFactor));
      bar.style.height = `${h}px`;
    });

    const stateMap: Record<ZyvraSnapshot['agentState'], string> = {
      idle: 'JEBRA AI VOICE ENGINE READY',
      listening: 'सुन रहा हूँ — बोलिए...',
      thinking: 'AI BRAIN सोच रहा है...',
      planning: 'TASK PLAN बन रहा है...',
      executing: 'कार्य पूरा किया जा रहा है...',
      paused: 'कार्य अभी PAUSED है',
      speaking: 'JEBRA AI बोल रहा है...',
      awaiting_permission: 'सुरक्षा अनुमति की प्रतीक्षा',
      error: 'ध्यान दें — समस्या आई',
    };
    this.orbStateTitleEl.textContent = stateMap[snap.agentState];
    this.orbSubTitleEl.textContent = snap.progress.active
      ? `${snap.progress.activeModule} (${snap.progress.percent}%)`
      : `${CREATOR_IDENTITY.creatorName} (${CREATOR_IDENTITY.creatorLocation}) · ${snap.languageMode.toUpperCase()}`;

    this.heroSpeakBtn.textContent = snap.dictating ? '⏹ Stop Mic' : '🎤 बोलें / Speak';
    this.heroLiveBtn.textContent = snap.liveVoiceActive ? '⏹ End Live Voice' : '🎙️ Live Conversation';

    if (snap.agentState === 'speaking') {
      this.micStatusBadgeEl.textContent = '🔊 SPEAKING (TTS / VOICE)';
      this.micStatusBadgeEl.className =
        'whitespace-nowrap shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/25 border border-purple-400/60 text-purple-100 animate-pulse';
    } else if (snap.dictating || snap.liveVoiceActive) {
      this.micStatusBadgeEl.textContent = snap.liveVoiceActive
        ? '● MIC LIVE VOICE'
        : '● MIC LISTENING';
      this.micStatusBadgeEl.className =
        'whitespace-nowrap shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/25 border border-rose-400/70 text-rose-100 animate-pulse';
    } else if (snap.wakeWordActive) {
      this.micStatusBadgeEl.textContent = '● WAKE WORD STANDBY';
      this.micStatusBadgeEl.className =
        'whitespace-nowrap shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/20 border border-purple-400/50 text-purple-200';
    } else {
      this.micStatusBadgeEl.textContent = 'MIC OFF · READY';
      this.micStatusBadgeEl.className =
        'whitespace-nowrap shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/30 text-slate-300';
    }

    const lt = snap.liveTranscript;
    if (lt.active || lt.userText || lt.assistantText) {
      const parts: string[] = [];
      if (lt.userText) parts.push(`You: ${lt.userText}`);
      if (lt.assistantText) parts.push(`JEBRA AI: ${lt.assistantText}`);
      this.liveTranscriptTextEl.textContent =
        parts.length > 0 ? parts.join('\n') : 'सुन रहा हूँ — अभी बोलिए...';
      this.liveTranscriptTextEl.className =
        'text-xs text-rose-100 min-h-[20px] whitespace-pre-line leading-relaxed';
    } else {
      const lastMsg = snap.messages[snap.messages.length - 1];
      this.liveTranscriptTextEl.textContent = lastMsg
        ? `${lastMsg.role === 'user' ? 'You' : 'JEBRA AI'}: ${lastMsg.textHi.slice(0, 140)}`
        : 'माइक्रोफोन दबाकर बोलें — आपकी आवाज का लाइव टेक्स्ट यहाँ दिखेगा।';
      this.liveTranscriptTextEl.className =
        'text-xs text-slate-300 min-h-[20px] whitespace-pre-line leading-relaxed';
    }

    this.pauseBtn.disabled = !busy || snap.agentState === 'paused';
    this.resumeBtn.disabled = snap.agentState !== 'paused';
    this.retryBtn.disabled = busy || !snap.lastCommand;

    this.genderSelect.value = snap.voiceSettings.gender;
    this.voiceSelect.value = snap.voiceSettings.voiceName;
    this.speedInput.value = String(snap.voiceSettings.speed);
    this.speedLabel.textContent = `${snap.voiceSettings.speed.toFixed(1)}x`;
    this.pitchInput.value = String(snap.voiceSettings.pitch);
    this.pitchLabel.textContent = `${snap.voiceSettings.pitch.toFixed(2)}`;
    this.volInput.value = String(snap.voiceSettings.volume);
    this.volLabel.textContent = `${Math.round(snap.voiceSettings.volume * 100)}%`;
    this.wakeWordBtn.textContent = snap.wakeWordActive
      ? '🎙️ Wake Word Listening ("Hey JEBRA") — Click to Stop'
      : '🎙️ Enable Wake Word ("Hey JEBRA" / "जेब्रा")';

    this.renderPlan(snap);
    this.renderFeed(snap);
  }

  private renderPlan(snap: ZyvraSnapshot): void {
    const planKey = snap.currentPlan
      ? `${snap.currentPlan.planTitle}:${snap.currentPlan.steps.map((s) => `${s.id}:${s.status}`).join(',')}`
      : 'none';
    if (planKey === this.lastPlanKey) return;
    this.lastPlanKey = planKey;

    this.planContainer.innerHTML = '';
    if (!snap.currentPlan) return;

    const planBox = document.createElement('div');
    planBox.className = 'zyvra-card rounded-xl border p-3 space-y-2';
    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    title.textContent = `Task Plan · ${snap.currentPlan.planTitle}`;
    planBox.appendChild(title);

    for (const step of snap.currentPlan.steps) {
      const row = document.createElement('div');
      row.className =
        'flex items-start justify-between gap-2 text-xs border-t border-purple-500/20 pt-2';
      const left = document.createElement('div');
      const hi = document.createElement('p');
      hi.className = 'text-slate-100 font-medium';
      hi.textContent = step.titleHi;
      const mod = document.createElement('p');
      mod.className = 'text-[11px] text-slate-400';
      mod.textContent = `${step.moduleName} · ${step.titleEn}`;
      left.append(hi, mod);

      const badge = document.createElement('span');
      badge.className =
        step.status === 'completed'
          ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/25 text-purple-200 border border-purple-400/40'
          : step.status === 'running'
            ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/25 text-rose-200 border border-rose-400/50 animate-pulse'
            : step.status === 'denied' || step.status === 'failed' || step.status === 'cancelled'
              ? 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-red-600/25 text-red-200'
              : 'shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#141422] text-slate-400';
      badge.textContent = step.status.toUpperCase();
      row.append(left, badge);
      planBox.appendChild(row);
    }
    this.planContainer.appendChild(planBox);
  }

  private renderFeed(snap: ZyvraSnapshot): void {
    const feedKey =
      this.subTab === 'transcript'
        ? `msg|${snap.messages.map((m) => m.id).join(',')}`
        : `log|${snap.executionLogs.map((l) => l.id).join(',')}`;
    if (feedKey === this.lastFeedKey) return;
    this.lastFeedKey = feedKey;

    this.feedContainer.innerHTML = '';

    if (this.subTab === 'logs') {
      if (snap.executionLogs.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-slate-400 text-center py-4';
        empty.textContent = 'No execution logs yet.';
        this.feedContainer.appendChild(empty);
        return;
      }
      for (const entry of snap.executionLogs) {
        const row = document.createElement('div');
        row.className =
          'zyvra-card rounded-lg border px-2.5 py-2 text-xs flex items-start justify-between gap-2';
        const left = document.createElement('div');
        left.className = 'min-w-0';
        const mod = document.createElement('span');
        mod.className = 'font-mono text-[10px] text-rose-300 mr-1.5';
        mod.textContent = `[${entry.moduleName}]`;
        const msg = document.createElement('span');
        msg.className =
          entry.level === 'error'
            ? 'text-rose-300'
            : entry.level === 'warn'
              ? 'text-fuchsia-200'
              : entry.level === 'success'
                ? 'text-purple-200'
                : 'text-slate-200';
        msg.textContent = entry.message;
        left.append(mod, msg);
        const time = document.createElement('span');
        time.className = 'shrink-0 font-mono text-[10px] text-slate-500';
        time.textContent = entry.timestamp;
        row.append(left, time);
        this.feedContainer.appendChild(row);
      }
      return;
    }

    for (const msg of snap.messages) {
      const card = document.createElement('div');
      card.className =
        msg.role === 'user'
          ? 'rounded-xl border border-rose-500/45 bg-rose-950/35 p-3 space-y-1'
          : msg.role === 'system'
            ? 'rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/25 p-3 space-y-1'
            : 'zyvra-card rounded-xl border p-3 space-y-1';

      const meta = document.createElement('div');
      meta.className = 'flex items-center justify-between text-[11px] text-slate-400';
      const who = document.createElement('span');
      who.className = 'font-semibold text-slate-200';
      who.textContent =
        msg.role === 'user' ? 'Bhaiya Lal Pal' : msg.role === 'system' ? 'System' : 'JEBRA AI';
      meta.appendChild(who);
      if (msg.moduleTag) {
        const tag = document.createElement('span');
        tag.className = 'font-mono text-[10px] text-purple-300';
        tag.textContent = msg.moduleTag;
        meta.appendChild(tag);
      }

      const hiText = document.createElement('p');
      hiText.className = 'text-sm text-slate-100 whitespace-pre-line leading-relaxed';
      hiText.textContent = msg.textHi;
      card.append(meta, hiText);

      if (msg.textEn && msg.textEn !== msg.textHi) {
        const enText = document.createElement('p');
        enText.className = 'text-xs text-slate-400 whitespace-pre-line';
        enText.textContent = msg.textEn;
        card.appendChild(enText);
      }
      this.feedContainer.appendChild(card);
    }
  }
}
