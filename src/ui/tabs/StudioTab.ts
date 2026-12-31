import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';

export class StudioTab {
  readonly element: HTMLDivElement;

  private promptInput!: HTMLInputElement;
  private styleSelect!: HTMLSelectElement;
  private generateBtn!: HTMLButtonElement;
  private uploadInput!: HTMLInputElement;
  private previewImg!: HTMLImageElement;
  private emptyHint!: HTMLParagraphElement;
  private statusEl!: HTMLParagraphElement;

  private brightInput!: HTMLInputElement;
  private contrastInput!: HTMLInputElement;
  private satInput!: HTMLInputElement;
  private sepiaInput!: HTMLInputElement;
  private bgColorInput!: HTMLInputElement;
  private removeBgCheckbox!: HTMLInputElement;
  private captionInput!: HTMLInputElement;

  private applyBtn!: HTMLButtonElement;
  private cropBtn!: HTMLButtonElement;
  private upscaleBtn!: HTMLButtonElement;
  private voiceoverBtn!: HTMLButtonElement;
  private exportVideoBtn!: HTMLButtonElement;
  private videoPreviewEl!: HTMLVideoElement;
  private assetsBox!: HTMLDivElement;

  private lastAssetsKey = '';
  private lastImgSrc = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. AI Vector Poster / Art Generator
    const genCard = document.createElement('div');
    genCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    title.textContent = 'Image, Video & Media Studio';

    const note = document.createElement('p');
    note.className = 'text-[11px] text-slate-400';
    note.textContent =
      'AI SVG Vector Art, Canvas enhancement/crop/bg-replace, TTS Voiceover & WebM video export.';

    this.promptInput = document.createElement('input');
    this.promptInput.type = 'text';
    this.promptInput.placeholder = 'Poster / Artwork prompt (e.g., Bahar Ganj Neon AI Poster)';
    this.promptInput.setAttribute('aria-label', 'Media studio artwork prompt');
    this.promptInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500/70 focus:outline-none';
    this.promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.generateBtn.click();
      }
    });

    const row = document.createElement('div');
    row.className = 'flex flex-wrap gap-1.5';

    this.styleSelect = document.createElement('select');
    this.styleSelect.setAttribute('aria-label', 'Artwork Style');
    this.styleSelect.className =
      'min-h-[38px] rounded-lg border border-purple-500/35 bg-[#07070c] px-2 py-1.5 text-xs text-slate-100';
    for (const s of ['futuristic cyber poster', 'minimalist clean badge', 'neon crimson purple emblem', 'festive banner']) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      this.styleSelect.appendChild(opt);
    }

    this.generateBtn = document.createElement('button');
    this.generateBtn.type = 'button';
    this.generateBtn.className =
      'zyvra-neon-btn min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-40';
    this.generateBtn.textContent = '✨ Generate AI Art';
    this.generateBtn.addEventListener('click', () => {
      const p = this.promptInput.value.trim() || 'JEBRA AI Futuristic Autonomous AI Neon Crown';
      void this.agent.mediaStudio.generateAiArt(p, this.styleSelect.value);
    });

    const uploadLabel = document.createElement('label');
    uploadLabel.className =
      'min-h-[38px] inline-flex items-center cursor-pointer rounded-lg border border-purple-500/35 bg-[#12121d] hover:border-rose-500/60 px-2.5 py-1.5 text-xs text-slate-200 transition';
    uploadLabel.textContent = '📁 Upload Image';
    this.uploadInput = document.createElement('input');
    this.uploadInput.type = 'file';
    this.uploadInput.accept = 'image/*';
    this.uploadInput.className = 'sr-only';
    this.uploadInput.addEventListener('change', () => {
      const file = this.uploadInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this.agent.mediaStudio.setActiveImage(reader.result, file.name);
        }
        this.uploadInput.value = '';
      };
      reader.readAsDataURL(file);
    });
    uploadLabel.appendChild(this.uploadInput);

    row.append(this.styleSelect, this.generateBtn, uploadLabel);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    genCard.append(title, note, this.promptInput, row, this.statusEl);

    // 2. Canvas Editor & Live Preview
    const editorCard = document.createElement('div');
    editorCard.className = 'zyvra-card rounded-xl border p-3 space-y-2.5';

    const stage = document.createElement('div');
    stage.className =
      'min-h-[150px] w-full rounded-xl border border-purple-500/25 bg-[#050508] flex items-center justify-center overflow-hidden p-2';
    this.previewImg = document.createElement('img');
    this.previewImg.alt = 'Media Studio active artwork preview';
    this.previewImg.className = 'hidden max-h-48 w-auto rounded-lg object-contain';
    this.emptyHint = document.createElement('p');
    this.emptyHint.className = 'text-xs text-slate-400 text-center px-3';
    this.emptyHint.textContent = 'Generate AI Art or upload an image to edit & export.';
    stage.append(this.previewImg, this.emptyHint);

    this.brightInput = this.addRange(editorCard, 'Brightness', '50', '150', '100', (v) =>
      this.agent.mediaStudio.updateEditParams({ brightness: Number(v) })
    );
    this.contrastInput = this.addRange(editorCard, 'Contrast', '50', '150', '100', (v) =>
      this.agent.mediaStudio.updateEditParams({ contrast: Number(v) })
    );
    this.satInput = this.addRange(editorCard, 'Saturation', '0', '200', '105', (v) =>
      this.agent.mediaStudio.updateEditParams({ saturate: Number(v) })
    );
    this.sepiaInput = this.addRange(editorCard, 'Sepia', '0', '100', '0', (v) =>
      this.agent.mediaStudio.updateEditParams({ sepia: Number(v) })
    );

    const bgRow = document.createElement('div');
    bgRow.className = 'flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300';
    const bgLeft = document.createElement('label');
    bgLeft.className = 'flex items-center gap-1.5';
    bgLeft.textContent = 'Backdrop:';
    this.bgColorInput = document.createElement('input');
    this.bgColorInput.type = 'color';
    this.bgColorInput.value = '#090910';
    this.bgColorInput.setAttribute('aria-label', 'Backdrop replacement color');
    this.bgColorInput.className = 'h-7 w-9 cursor-pointer rounded border border-purple-500/40 bg-transparent';
    this.bgColorInput.addEventListener('input', () =>
      this.agent.mediaStudio.updateEditParams({ bgReplaceHex: this.bgColorInput.value })
    );
    bgLeft.appendChild(this.bgColorInput);

    const rmBgLabel = document.createElement('label');
    rmBgLabel.className = 'flex items-center gap-1.5 cursor-pointer';
    this.removeBgCheckbox = document.createElement('input');
    this.removeBgCheckbox.type = 'checkbox';
    this.removeBgCheckbox.className = 'h-4 w-4 accent-rose-500';
    this.removeBgCheckbox.addEventListener('change', () =>
      this.agent.mediaStudio.updateEditParams({ removeDarkBg: this.removeBgCheckbox.checked })
    );
    rmBgLabel.append(this.removeBgCheckbox, document.createTextNode('Replace Dark Bg'));
    bgRow.append(bgLeft, rmBgLabel);

    this.captionInput = document.createElement('input');
    this.captionInput.type = 'text';
    this.captionInput.value = 'JEBRA AI · Bhaiya Lal Pal';
    this.captionInput.placeholder = 'Caption / Voiceover Script';
    this.captionInput.setAttribute('aria-label', 'Media caption and voiceover text');
    this.captionInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#07070c] px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500/70 focus:outline-none';
    this.captionInput.addEventListener('input', () =>
      this.agent.mediaStudio.updateEditParams({ captionText: this.captionInput.value })
    );

    const actionRow = document.createElement('div');
    actionRow.className = 'flex flex-wrap gap-1.5';
    this.applyBtn = this.makeBtn('Apply Filters', 'zyvra-neon-btn font-bold', () =>
      void this.agent.mediaStudio.renderEditedCanvas(1, false)
    );
    this.cropBtn = this.makeBtn('Crop 1:1', 'border border-purple-500/35 bg-[#12121d] text-slate-200', () =>
      void this.agent.mediaStudio.renderEditedCanvas(1, true)
    );
    this.upscaleBtn = this.makeBtn('2x Upscale', 'border border-purple-500/35 bg-[#12121d] text-slate-200', () =>
      void this.agent.mediaStudio.renderEditedCanvas(2, false)
    );
    this.voiceoverBtn = this.makeBtn(
      '🔊 Speak Caption',
      'border border-purple-500/45 bg-purple-500/20 text-purple-100',
      () => void this.agent.textToSpeech.speak(this.captionInput.value.trim() || 'JEBRA AI Media Studio')
    );
    this.exportVideoBtn = this.makeBtn(
      '🎬 Export WebM Video',
      'border border-rose-500/45 bg-rose-500/20 text-rose-100 font-semibold',
      async () => {
        this.exportVideoBtn.disabled = true;
        this.exportVideoBtn.textContent = 'Recording 3s WebM...';
        await this.agent.mediaStudio.exportSlideshowVideo(3);
        this.exportVideoBtn.disabled = false;
        this.exportVideoBtn.textContent = '🎬 Export WebM Video';
      }
    );

    actionRow.append(this.applyBtn, this.cropBtn, this.upscaleBtn, this.voiceoverBtn, this.exportVideoBtn);

    this.videoPreviewEl = document.createElement('video');
    this.videoPreviewEl.controls = true;
    this.videoPreviewEl.className = 'hidden w-full rounded-lg border border-purple-500/25 max-h-40';

    editorCard.append(stage, bgRow, this.captionInput, actionRow, this.videoPreviewEl);

    // 3. Assets History
    this.assetsBox = document.createElement('div');
    this.assetsBox.className = 'space-y-1.5';

    this.element.append(genCard, editorCard, this.assetsBox);
  }

  private addRange(
    parent: HTMLElement,
    labelText: string,
    min: string,
    max: string,
    val: string,
    onChange: (value: string) => void
  ): HTMLInputElement {
    const row = document.createElement('div');
    row.className = 'flex items-center gap-2 text-xs';
    const lbl = document.createElement('span');
    lbl.className = 'w-20 text-slate-300 shrink-0';
    lbl.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = min;
    input.max = max;
    input.value = val;
    input.setAttribute('aria-label', labelText);
    input.className = 'flex-1 accent-rose-500';
    input.addEventListener('input', () => onChange(input.value));
    row.append(lbl, input);
    parent.appendChild(row);
    return input;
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
    const st = snap.studio;
    this.generateBtn.disabled = st.generating;
    this.generateBtn.textContent = st.generating ? 'Generating Art...' : '✨ Generate AI Art';

    if (st.lastError) {
      this.statusEl.textContent = st.lastError;
      this.statusEl.classList.remove('hidden');
    } else {
      this.statusEl.classList.add('hidden');
    }

    if (st.activeImageUrl) {
      if (this.lastImgSrc !== st.activeImageUrl) {
        this.previewImg.src = st.activeImageUrl;
        this.lastImgSrc = st.activeImageUrl;
      }
      this.previewImg.classList.remove('hidden');
      this.emptyHint.classList.add('hidden');
      this.previewImg.style.filter = `brightness(${st.editParams.brightness}%) contrast(${st.editParams.contrast}%) saturate(${st.editParams.saturate}%) sepia(${st.editParams.sepia}%)`;
      this.previewImg.style.backgroundColor = st.editParams.bgReplaceHex;
    } else {
      this.previewImg.classList.add('hidden');
      this.emptyHint.classList.remove('hidden');
    }

    const hasImg = Boolean(st.activeImageUrl);
    this.applyBtn.disabled = !hasImg;
    this.cropBtn.disabled = !hasImg;
    this.upscaleBtn.disabled = !hasImg;
    this.exportVideoBtn.disabled = !hasImg || this.exportVideoBtn.textContent?.includes('Recording');

    if (st.lastVideoUrl && this.videoPreviewEl.src !== st.lastVideoUrl) {
      this.videoPreviewEl.src = st.lastVideoUrl;
      this.videoPreviewEl.classList.remove('hidden');
    }

    const key = st.assets.map((a) => a.id).join(',');
    if (key !== this.lastAssetsKey) {
      this.lastAssetsKey = key;
      this.assetsBox.innerHTML = '';
      if (st.assets.length > 0) {
        const hdr = document.createElement('p');
        hdr.className = 'font-display text-[11px] uppercase text-purple-300';
        hdr.textContent = `Studio Assets (${st.assets.length})`;
        this.assetsBox.appendChild(hdr);
      }
      for (const asset of st.assets.slice(0, 6)) {
        const row = document.createElement('div');
        row.className =
          'zyvra-card rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs';
        const name = document.createElement('span');
        name.className = 'truncate text-slate-200';
        name.textContent = `[${asset.kind.toUpperCase()}] ${asset.title}`;
        const dl = document.createElement('a');
        dl.href = asset.dataUrl;
        dl.download = asset.kind === 'svg' ? `${asset.id}.svg` : asset.kind === 'video' ? `${asset.id}.webm` : `${asset.id}.png`;
        dl.className = 'shrink-0 text-rose-300 hover:text-rose-200 hover:underline font-semibold';
        dl.textContent = 'Download';
        row.append(name, dl);
        this.assetsBox.appendChild(row);
      }
    }
  }
}
