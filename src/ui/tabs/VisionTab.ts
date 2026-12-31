import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';

export class VisionTab {
  readonly element: HTMLDivElement;

  private camVideo!: HTMLVideoElement;
  private camPrivacyBadge!: HTMLSpanElement;
  private camTimerBadge!: HTMLSpanElement;
  private camErrorEl!: HTMLParagraphElement;
  private camStartBtn!: HTMLButtonElement;
  private camSwitchBtn!: HTMLButtonElement;
  private camPauseBtn!: HTMLButtonElement;
  private camFlashBtn!: HTMLButtonElement;
  private camZoomInput!: HTMLInputElement;
  private camZoomLabel!: HTMLSpanElement;
  private camQuestionInput!: HTMLInputElement;
  private camAnalyzeBtn!: HTMLButtonElement;
  private camContinuousBtn!: HTMLButtonElement;
  private camMemoryBox!: HTMLDivElement;
  private camResultsBox!: HTMLDivElement;

  private scrVideo!: HTMLVideoElement;
  private scrPreviewImg!: HTMLImageElement;
  private scrPrivacyBadge!: HTMLSpanElement;
  private scrErrorEl!: HTMLParagraphElement;
  private scrStartBtn!: HTMLButtonElement;
  private scrPauseBtn!: HTMLButtonElement;
  private scrClearBtn!: HTMLButtonElement;
  private scrQuestionInput!: HTMLInputElement;
  private scrAnalyzeBtn!: HTMLButtonElement;
  private scrResultsBox!: HTMLDivElement;

  private lastCamHistoryKey = '';
  private lastScrHistoryKey = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-4';
    this.buildDom();
  }

  private buildDom(): void {
    // SECTION A: Live Camera & Smart Continuous Vision (Lists 07 & 08)
    const camCard = document.createElement('section');
    camCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const camTop = document.createElement('div');
    camTop.className = 'flex items-center justify-between gap-2';
    const camTitle = document.createElement('h3');
    camTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    camTitle.textContent = 'Live Camera & Continuous Vision';

    const camBadges = document.createElement('div');
    camBadges.className = 'flex items-center gap-1.5';
    this.camPrivacyBadge = document.createElement('span');
    this.camPrivacyBadge.className =
      'rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/25 text-slate-300';
    this.camPrivacyBadge.textContent = 'CAMERA OFF';
    this.camTimerBadge = document.createElement('span');
    this.camTimerBadge.className =
      'rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/25 text-slate-400 tabular-nums';
    this.camTimerBadge.textContent = '00:00';
    camBadges.append(this.camPrivacyBadge, this.camTimerBadge);
    camTop.append(camTitle, camBadges);

    const camApiNote = document.createElement('p');
    camApiNote.className =
      'text-[11px] text-cyan-200/85 bg-[#070a18] border border-cyan-500/25 rounded-lg px-2.5 py-1.5';
    camApiNote.textContent =
      'Free Local: Camera Preview, Switch, Zoom, Torch & Timer · Demo Mode (Optional GEMINI_API_KEY): AI Frame & Object Q&A.';

    const camStage = document.createElement('div');
    camStage.className =
      'relative h-44 w-full overflow-hidden rounded-xl border border-purple-500/25 bg-[#050508] flex items-center justify-center';
    this.camVideo = document.createElement('video');
    this.camVideo.muted = true;
    this.camVideo.playsInline = true;
    this.camVideo.autoplay = true;
    this.camVideo.className = 'h-full w-full object-cover transition-transform duration-150';
    this.agent.liveVision.attachVideoElement(this.camVideo);

    const camStrictNote = document.createElement('span');
    camStrictNote.className =
      'absolute bottom-1.5 left-1.5 rounded bg-[#07070c]/90 border border-purple-500/25 px-2 py-0.5 text-[10px] text-slate-300';
    camStrictNote.textContent = 'Analyzes visible camera frame only';
    camStage.append(this.camVideo, camStrictNote);

    this.camErrorEl = document.createElement('p');
    this.camErrorEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    const camBtnRow = document.createElement('div');
    camBtnRow.className = 'flex flex-wrap gap-1.5';

    this.camStartBtn = this.makeBtn('📷 Start Camera', 'zyvra-neon-btn font-bold', async () => {
      const st = this.agent.liveVision.getState();
      if (st.active) {
        this.agent.liveVision.stopCamera();
        return;
      }
      if (!this.agent.securitySystem.getPolicies().camera) {
        this.camErrorEl.textContent = 'Camera permission is disabled in Guard tab.';
        this.camErrorEl.classList.remove('hidden');
        return;
      }
      await this.agent.liveVision.startCamera();
    });

    this.camSwitchBtn = this.makeBtn(
      '🔄 Front/Rear',
      'border border-purple-500/35 bg-[#12121d] text-slate-200',
      () => void this.agent.liveVision.switchCamera()
    );
    this.camPauseBtn = this.makeBtn(
      '⏸ Pause',
      'border border-purple-500/35 bg-[#12121d] text-slate-200',
      () => this.agent.liveVision.togglePause()
    );
    this.camFlashBtn = this.makeBtn(
      '⚡ Torch',
      'border border-purple-500/35 bg-[#12121d] text-slate-200',
      () => void this.agent.liveVision.toggleFlash()
    );

    camBtnRow.append(this.camStartBtn, this.camSwitchBtn, this.camPauseBtn, this.camFlashBtn);

    const zoomRow = document.createElement('div');
    zoomRow.className = 'flex items-center gap-2 text-xs text-slate-300';
    const zoomTitle = document.createElement('span');
    zoomTitle.textContent = 'Zoom';
    this.camZoomInput = document.createElement('input');
    this.camZoomInput.type = 'range';
    this.camZoomInput.min = '1';
    this.camZoomInput.max = '3';
    this.camZoomInput.step = '0.25';
    this.camZoomInput.value = '1';
    this.camZoomInput.setAttribute('aria-label', 'Camera Zoom');
    this.camZoomInput.className = 'flex-1 accent-rose-500';
    this.camZoomInput.addEventListener('input', () => {
      void this.agent.liveVision.setZoom(Number(this.camZoomInput.value));
    });
    this.camZoomLabel = document.createElement('span');
    this.camZoomLabel.className = 'font-mono text-[11px] w-9 text-right text-purple-200';
    this.camZoomLabel.textContent = '1.0x';
    zoomRow.append(zoomTitle, this.camZoomInput, this.camZoomLabel);

    const camQueryRow = document.createElement('div');
    camQueryRow.className = 'flex gap-1.5';
    this.camQuestionInput = document.createElement('input');
    this.camQuestionInput.type = 'text';
    this.camQuestionInput.placeholder = 'Ask about what camera sees...';
    this.camQuestionInput.setAttribute('aria-label', 'Visual question for camera frame');
    this.camQuestionInput.className =
      'min-w-0 flex-1 rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';
    this.camQuestionInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !this.camAnalyzeBtn.disabled) {
        e.preventDefault();
        this.camAnalyzeBtn.click();
      }
    });
    this.camAnalyzeBtn = this.makeBtn(
      'Analyze Frame',
      'zyvra-neon-btn font-bold',
      () =>
        void this.agent.liveVision.analyzeCurrentFrame(
          this.camQuestionInput.value.trim() || undefined,
          'camera_single'
        )
    );
    camQueryRow.append(this.camQuestionInput, this.camAnalyzeBtn);

    this.camContinuousBtn = this.makeBtn(
      '🛰️ Start Smart Continuous Vision',
      'w-full border border-purple-500/45 bg-purple-500/15 text-purple-100 font-semibold',
      () => {
        const st = this.agent.liveVision.getState();
        void this.agent.liveVision.setContinuousVision(!st.continuous, (res) => {
          if (this.agent.textToSpeech.enabled && res.descriptionHi) {
            void this.agent.textToSpeech.speak(res.descriptionHi);
          }
        });
      }
    );

    const camScopeBox = document.createElement('div');
    camScopeBox.className =
      'rounded-lg border border-purple-500/25 bg-[#07070c] p-2.5 text-[11px] space-y-1 text-slate-300';
    const scopeCan = document.createElement('p');
    scopeCan.innerHTML =
      '<span class="font-semibold text-purple-300">✅ पहचान सकता है:</span> कैमरे के सामने दिखने वाली वस्तुएं, टेक्स्ट/बिल (OCR), रंग, और लेआउट।';
    const scopeCannot = document.createElement('p');
    scopeCannot.innerHTML =
      '<span class="font-semibold text-rose-300">❌ सीमाएं:</span> फ्रेम से बाहर की चीजें, बंद बॉक्स के अंदर, सटीक वजन/कीमत या मेडिकल सलाह, और बहुत अंधेरी/धुंधली तस्वीर नहीं पहचान सकता। बोलें "कैमरा बंद करो" तुरंत रोकने के लिए।';
    camScopeBox.append(scopeCan, scopeCannot);

    this.camMemoryBox = document.createElement('div');
    this.camMemoryBox.className = 'flex flex-wrap gap-1';
    this.camResultsBox = document.createElement('div');
    this.camResultsBox.className = 'space-y-2';

    camCard.append(
      camTop,
      camApiNote,
      camStage,
      camScopeBox,
      this.camErrorEl,
      camBtnRow,
      zoomRow,
      camQueryRow,
      this.camContinuousBtn,
      this.camMemoryBox,
      this.camResultsBox
    );

    // SECTION B: Live Screen Sharing & Screen AI (List 09)
    const scrCard = document.createElement('section');
    scrCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const scrTop = document.createElement('div');
    scrTop.className = 'flex items-center justify-between gap-2';
    const scrTitle = document.createElement('h3');
    scrTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-purple-300';
    scrTitle.textContent = 'Live Screen Sharing & Screen AI';
    this.scrPrivacyBadge = document.createElement('span');
    this.scrPrivacyBadge.className =
      'rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/25 text-slate-300';
    this.scrPrivacyBadge.textContent = 'SCREEN OFF';
    scrTop.append(scrTitle, this.scrPrivacyBadge);

    const scrApiNote = document.createElement('p');
    scrApiNote.className =
      'text-[11px] text-cyan-200/85 bg-[#070a18] border border-cyan-500/25 rounded-lg px-2.5 py-1.5';
    scrApiNote.textContent =
      'Free Local: Screen Capture & Screenshot Upload · Demo Mode (Optional GEMINI_API_KEY): Screen UI & Phone Settings Guidance.';

    const scrStage = document.createElement('div');
    scrStage.className =
      'relative h-36 w-full overflow-hidden rounded-xl border border-purple-500/25 bg-[#050508] flex items-center justify-center';
    this.scrVideo = document.createElement('video');
    this.scrVideo.muted = true;
    this.scrVideo.playsInline = true;
    this.scrVideo.autoplay = true;
    this.scrVideo.className = 'h-full w-full object-contain';
    this.agent.screenShare.attachVideoElement(this.scrVideo);

    this.scrPreviewImg = document.createElement('img');
    this.scrPreviewImg.alt = 'Authorized uploaded screenshot preview';
    this.scrPreviewImg.className = 'hidden h-full w-full object-contain';

    const scrPrivacyNote = document.createElement('span');
    scrPrivacyNote.className =
      'absolute bottom-1.5 left-1.5 rounded bg-[#07070c]/90 border border-purple-500/25 px-2 py-0.5 text-[10px] text-slate-300';
    scrPrivacyNote.textContent = 'Never secretly records · User-initiated only';

    scrStage.append(this.scrVideo, this.scrPreviewImg, scrPrivacyNote);

    this.scrErrorEl = document.createElement('p');
    this.scrErrorEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    const scrBtnRow = document.createElement('div');
    scrBtnRow.className = 'flex flex-wrap gap-1.5';
    this.scrStartBtn = this.makeBtn(
      '🖥️ Share Screen',
      'border border-purple-500/50 bg-purple-600/30 text-purple-100 font-bold',
      async () => {
        const st = this.agent.screenShare.getState();
        if (st.active) {
          this.agent.screenShare.stopScreenShare();
          return;
        }
        if (!this.agent.securitySystem.getPolicies().screenCapture) {
          this.scrErrorEl.textContent = 'Screen capture permission is disabled in Guard tab.';
          this.scrErrorEl.classList.remove('hidden');
          return;
        }
        await this.agent.screenShare.startScreenShare();
      }
    );
    this.scrPauseBtn = this.makeBtn(
      '⏸ Pause Share',
      'border border-purple-500/35 bg-[#12121d] text-slate-200',
      () => this.agent.screenShare.togglePause()
    );

    const uploadScrLabel = document.createElement('label');
    uploadScrLabel.className =
      'min-h-[38px] inline-flex items-center cursor-pointer rounded-lg border border-purple-500/40 bg-[#12121d] hover:border-rose-500/60 px-2.5 py-1.5 text-xs font-semibold text-purple-100 transition';
    uploadScrLabel.textContent = '📷 Upload Screenshot';
    const scrFileInput = document.createElement('input');
    scrFileInput.type = 'file';
    scrFileInput.accept = 'image/*';
    scrFileInput.setAttribute('aria-label', 'Upload screenshot image for Screen AI');
    scrFileInput.className = 'sr-only';
    scrFileInput.addEventListener('change', () => {
      const f = scrFileInput.files?.[0];
      if (!f) return;
      if (!this.agent.securitySystem.getPolicies().screenCapture) {
        this.scrErrorEl.textContent = 'Screen capture permission is disabled in Guard tab.';
        this.scrErrorEl.classList.remove('hidden');
        scrFileInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this.agent.screenShare.loadUploadedScreenshot(reader.result, f.name);
        }
        scrFileInput.value = '';
      };
      reader.readAsDataURL(f);
    });
    uploadScrLabel.appendChild(scrFileInput);

    this.scrClearBtn = this.makeBtn(
      '🧹 Clear',
      'hidden border border-rose-500/40 bg-rose-950/35 text-rose-200',
      () => this.agent.screenShare.clearUploadedScreenshot()
    );

    scrBtnRow.append(this.scrStartBtn, this.scrPauseBtn, uploadScrLabel, this.scrClearBtn);

    const scrPresetRow = document.createElement('div');
    scrPresetRow.className = 'flex flex-wrap gap-1.5';
    const explainButtonsChip = this.makeBtn(
      '🔘 Explain Buttons & Menus',
      'border border-purple-500/30 bg-[#0b0b14] text-[11px] text-purple-200',
      () => {
        this.scrQuestionInput.value = 'Explain all visible buttons, icons, and menus on this screen in simple Hindi.';
        void this.agent.screenShare.analyzeScreen(this.scrQuestionInput.value);
      }
    );
    const guideSettingsChip = this.makeBtn(
      '⚙️ Guide Phone Settings',
      'border border-purple-500/30 bg-[#0b0b14] text-[11px] text-purple-200',
      () => {
        this.scrQuestionInput.value = 'Guide me step-by-step through the phone settings shown on this screen.';
        void this.agent.screenShare.analyzeScreen(this.scrQuestionInput.value);
      }
    );
    scrPresetRow.append(explainButtonsChip, guideSettingsChip);

    const scrQueryRow = document.createElement('div');
    scrQueryRow.className = 'flex gap-1.5';
    this.scrQuestionInput = document.createElement('input');
    this.scrQuestionInput.type = 'text';
    this.scrQuestionInput.placeholder = 'Ask about UI, buttons, or phone settings...';
    this.scrQuestionInput.setAttribute('aria-label', 'Screen AI question');
    this.scrQuestionInput.className =
      'min-w-0 flex-1 rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';
    this.scrQuestionInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !this.scrAnalyzeBtn.disabled) {
        e.preventDefault();
        this.scrAnalyzeBtn.click();
      }
    });
    this.scrAnalyzeBtn = this.makeBtn(
      'Analyze Screen',
      'zyvra-neon-btn font-bold',
      () => void this.agent.screenShare.analyzeScreen(this.scrQuestionInput.value.trim() || undefined)
    );
    scrQueryRow.append(this.scrQuestionInput, this.scrAnalyzeBtn);

    this.scrResultsBox = document.createElement('div');
    this.scrResultsBox.className = 'space-y-2';

    scrCard.append(
      scrTop,
      scrApiNote,
      scrStage,
      this.scrErrorEl,
      scrBtnRow,
      scrPresetRow,
      scrQueryRow,
      this.scrResultsBox
    );

    this.element.append(camCard, scrCard);
  }

  private makeBtn(label: string, classes: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = `min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs transition hover:brightness-110 disabled:opacity-40 ${classes}`;
    btn.addEventListener('click', onClick);
    return btn;
  }

  update(snap: ZyvraSnapshot): void {
    const v = snap.vision;
    this.camVideo.style.transform = `scale(${v.zoomLevel})`;
    this.camZoomInput.value = String(v.zoomLevel);
    this.camZoomLabel.textContent = `${v.zoomLevel.toFixed(1)}x`;

    const mins = String(Math.floor(v.elapsedSec / 60)).padStart(2, '0');
    const secs = String(v.elapsedSec % 60).padStart(2, '0');
    this.camTimerBadge.textContent = `${mins}:${secs}`;

    if (v.active) {
      this.camPrivacyBadge.textContent = v.paused ? '⏸ CAMERA PAUSED' : `● LIVE (${v.facingMode})`;
      this.camPrivacyBadge.className = v.paused
        ? 'rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/20 text-purple-200'
        : 'rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/25 text-rose-200 animate-pulse';
      this.camStartBtn.textContent = '⏹ Stop Camera';
      this.camStartBtn.className =
        'min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white transition';
    } else {
      this.camPrivacyBadge.textContent = 'CAMERA OFF';
      this.camPrivacyBadge.className =
        'rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/25 text-slate-300';
      this.camStartBtn.textContent = '📷 Start Camera';
      this.camStartBtn.className =
        'zyvra-neon-btn min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition';
    }

    this.camPauseBtn.disabled = !v.active;
    this.camPauseBtn.textContent = v.paused ? '▶ Resume' : '⏸ Pause';
    this.camFlashBtn.disabled = !v.active || !v.flashSupported;
    this.camFlashBtn.textContent = v.flashEnabled ? '⚡ Torch ON' : '⚡ Torch';
    this.camAnalyzeBtn.disabled = !v.active || v.paused || v.analyzing;
    this.camAnalyzeBtn.textContent = v.analyzing ? 'Analyzing...' : 'Analyze Frame';
    this.camContinuousBtn.textContent = v.continuous
      ? '⏹ Stop Continuous Vision'
      : '🛰️ Start Smart Continuous Vision';

    if (v.lastError) {
      this.camErrorEl.textContent = v.lastError;
      this.camErrorEl.classList.remove('hidden');
    } else {
      this.camErrorEl.classList.add('hidden');
    }

    const camKey = `${v.history.map((h) => h.id).join(',')}|${v.visualMemory.length}`;
    if (camKey !== this.lastCamHistoryKey) {
      this.lastCamHistoryKey = camKey;
      this.camMemoryBox.innerHTML = '';
      for (const mem of v.visualMemory.slice(0, 5)) {
        const chip = document.createElement('span');
        chip.className =
          'rounded-md border border-purple-500/30 bg-[#07070c] px-2 py-0.5 text-[10px] text-purple-200';
        chip.textContent = mem;
        this.camMemoryBox.appendChild(chip);
      }

      this.camResultsBox.innerHTML = '';
      for (const item of v.history.slice(0, 5)) {
        const card = document.createElement('div');
        card.className = 'rounded-lg border border-purple-500/20 bg-[#07070c] p-2.5 space-y-1 text-xs';
        const top = document.createElement('div');
        top.className = 'flex items-center justify-between text-[10px] font-mono text-rose-300';
        top.textContent = `${item.source === 'camera_continuous' ? 'CONTINUOUS' : 'FRAME'} · ${item.sceneChange}`;
        const hi = document.createElement('p');
        hi.className = 'text-slate-100';
        hi.textContent = item.descriptionHi || item.descriptionEn;
        const meta = document.createElement('p');
        meta.className = 'text-[11px] text-slate-400';
        meta.textContent = `Objects: ${item.detectedObjects.join(', ') || 'None'} · OCR: ${item.detectedText || 'None'}`;
        card.append(top, hi, meta);
        this.camResultsBox.appendChild(card);
      }
    }

    // Screen Share & Uploaded Screenshot state updates
    const s = snap.screen;
    const hasUploaded = Boolean(s.uploadedScreenshotUrl);
    if (s.active) {
      this.scrVideo.classList.remove('hidden');
      this.scrPreviewImg.classList.add('hidden');
      this.scrPrivacyBadge.textContent = s.paused ? '⏸ SCREEN PAUSED' : '● SHARING SCREEN';
      this.scrPrivacyBadge.className = s.paused
        ? 'rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/20 text-purple-200'
        : 'rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/25 text-rose-200 animate-pulse';
      this.scrStartBtn.textContent = '⏹ Stop Share';
      this.scrStartBtn.className =
        'min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold bg-rose-600 text-white transition';
    } else if (hasUploaded && s.uploadedScreenshotUrl) {
      this.scrVideo.classList.add('hidden');
      this.scrPreviewImg.src = s.uploadedScreenshotUrl;
      this.scrPreviewImg.classList.remove('hidden');
      this.scrPrivacyBadge.textContent = '📷 SCREENSHOT LOADED';
      this.scrPrivacyBadge.className =
        'rounded px-1.5 py-0.5 font-mono text-[10px] bg-purple-500/25 border border-purple-400/50 text-purple-100';
      this.scrStartBtn.textContent = '🖥️ Share Screen';
      this.scrStartBtn.className =
        'min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold border border-purple-500/50 bg-purple-600/30 text-purple-100 transition';
    } else {
      this.scrVideo.classList.remove('hidden');
      this.scrPreviewImg.classList.add('hidden');
      this.scrPreviewImg.src = '';
      this.scrPrivacyBadge.textContent = 'SCREEN OFF';
      this.scrPrivacyBadge.className =
        'rounded px-1.5 py-0.5 font-mono text-[10px] bg-[#12121d] border border-purple-500/25 text-slate-300';
      this.scrStartBtn.textContent = '🖥️ Share Screen';
      this.scrStartBtn.className =
        'min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-bold border border-purple-500/50 bg-purple-600/30 text-purple-100 transition';
    }

    this.scrPauseBtn.disabled = !s.active;
    this.scrPauseBtn.textContent = s.paused ? '▶ Resume' : '⏸ Pause Share';
    this.scrClearBtn.classList.toggle('hidden', !hasUploaded);
    const readyToAnalyze = (s.active && !s.paused) || hasUploaded;
    this.scrAnalyzeBtn.disabled = !readyToAnalyze || s.analyzing;
    this.scrAnalyzeBtn.textContent = s.analyzing ? 'Reading Screen...' : 'Analyze Screen';

    if (s.lastError) {
      this.scrErrorEl.textContent = s.lastError;
      this.scrErrorEl.classList.remove('hidden');
    } else {
      this.scrErrorEl.classList.add('hidden');
    }

    const scrKey = s.history.map((h) => h.id).join(',');
    if (scrKey !== this.lastScrHistoryKey) {
      this.lastScrHistoryKey = scrKey;
      this.scrResultsBox.innerHTML = '';
      for (const item of s.history.slice(0, 4)) {
        const card = document.createElement('div');
        card.className = 'rounded-lg border border-purple-500/20 bg-[#07070c] p-2.5 space-y-1 text-xs';
        const hi = document.createElement('p');
        hi.className = 'text-slate-100';
        hi.textContent = item.descriptionHi || item.descriptionEn;
        const tip = document.createElement('p');
        tip.className = 'text-[11px] text-purple-300';
        tip.textContent = `Next Step: ${item.nextActionTip || 'Inspect elements'}`;
        const ui = document.createElement('p');
        ui.className = 'text-[11px] text-slate-400';
        ui.textContent = `UI Elements: ${item.uiElements.join(', ') || 'None'} · Text: ${item.extractedText.slice(0, 120) || 'None'}`;
        card.append(hi, tip, ui);
        this.scrResultsBox.appendChild(card);
      }
    }
  }
}
