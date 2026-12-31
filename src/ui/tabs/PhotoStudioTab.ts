import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import type { BgBackdropPreset, BgRemoveMode } from '../../modules/MediaStudioModule';

export class PhotoStudioTab {
  readonly element: HTMLDivElement;

  private promptInput!: HTMLInputElement;
  private styleSelect!: HTMLSelectElement;
  private generateBtn!: HTMLButtonElement;
  private uploadInput!: HTMLInputElement;
  private previewImg!: HTMLImageElement;
  private emptyHint!: HTMLParagraphElement;
  private statusEl!: HTMLParagraphElement;

  private bgRemoveSelect!: HTMLSelectElement;
  private backdropSelect!: HTMLSelectElement;
  private bgColorInput!: HTMLInputElement;
  private brightInput!: HTMLInputElement;
  private contrastInput!: HTMLInputElement;
  private satInput!: HTMLInputElement;
  private sharpenInput!: HTMLInputElement;
  private vignetteInput!: HTMLInputElement;
  private captionInput!: HTMLInputElement;

  private removeBgBtn!: HTMLButtonElement;
  private applyBtn!: HTMLButtonElement;
  private cropBtn!: HTMLButtonElement;
  private upscaleBtn!: HTMLButtonElement;
  private downloadPngBtn!: HTMLButtonElement;
  private assetsBox!: HTMLDivElement;

  private lastImgSrc = '';
  private lastAssetsKey = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. AI Vector Art & Photo Upload Card
    const topCard = document.createElement('section');
    topCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-rose-300';
    title.textContent = 'JEBRA AI · Photo Studio';

    const honestNote = document.createElement('p');
    honestNote.className =
      'text-[11px] text-amber-200/90 bg-[#060a17] border border-amber-500/30 rounded-lg px-2.5 py-1.5';
    honestNote.textContent =
      'Capability Notice: Paid-tier photorealistic cloud generators (Nano Banana / Imagen) require paid API keys (declined). This studio runs Gemini Vector SVG Art + real HTML5 Canvas alpha background removal, backdrop swap, filters & PNG export.';

    this.promptInput = document.createElement('input');
    this.promptInput.type = 'text';
    this.promptInput.placeholder = 'Image / Poster prompt (e.g., Cyber Neon Futuristic Gaming Badge)';
    this.promptInput.setAttribute('aria-label', 'Photo Studio prompt');
    this.promptInput.className =
      'w-full rounded-lg border border-cyan-500/35 bg-[#050914] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-500 focus:outline-none';
    this.promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.generateBtn.click();
      }
    });

    const genRow = document.createElement('div');
    genRow.className = 'flex flex-wrap gap-1.5';

    this.styleSelect = document.createElement('select');
    this.styleSelect.setAttribute('aria-label', 'Artwork Style');
    this.styleSelect.className =
      'min-h-[38px] rounded-lg border border-cyan-500/35 bg-[#050914] px-2 py-1.5 text-xs text-slate-100';
    for (const s of ['futuristic cyber poster', 'minimalist clean badge', 'neon crimson purple emblem', 'neon holographic sticker']) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      this.styleSelect.appendChild(opt);
    }

    this.generateBtn = this.makeBtn('✨ Generate SVG Art', 'jebra-neon-btn font-bold', () => {
      const p = this.promptInput.value.trim() || 'JEBRA AI Futuristic Cyber Neon Artwork';
      void this.agent.mediaStudio.generateAiArt(p, this.styleSelect.value);
    });

    const uploadLabel = document.createElement('label');
    uploadLabel.className =
      'min-h-[38px] inline-flex items-center cursor-pointer rounded-lg border border-cyan-500/40 bg-[#0d162d] hover:border-rose-400 px-2.5 py-1.5 text-xs font-semibold text-cyan-100 transition';
    uploadLabel.textContent = '📁 Upload Photo';
    this.uploadInput = document.createElement('input');
    this.uploadInput.type = 'file';
    this.uploadInput.accept = 'image/*';
    this.uploadInput.setAttribute('aria-label', 'Upload photo to Photo Studio');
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

    genRow.append(this.styleSelect, this.generateBtn, uploadLabel);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    topCard.append(title, honestNote, this.promptInput, genRow, this.statusEl);

    // 2. Canvas Preview, BG Removal & Photo Enhancement Controls
    const editorCard = document.createElement('section');
    editorCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const stage = document.createElement('div');
    stage.className =
      'min-h-[160px] w-full rounded-xl border border-cyan-500/25 bg-[repeating-conic-gradient(#0b1224_0%_25%,#060a17_0%_50%)] bg-[length:20px_20px] flex items-center justify-center overflow-hidden p-2';
    this.previewImg = document.createElement('img');
    this.previewImg.alt = 'Photo Studio Canvas Preview';
    this.previewImg.className = 'hidden max-h-48 w-auto rounded-lg object-contain';
    this.emptyHint = document.createElement('p');
    this.emptyHint.className = 'text-xs text-slate-300 text-center px-3 bg-[#060a17]/90 rounded-lg py-2';
    this.emptyHint.textContent = 'Generate Vector Art or upload a photo to edit, key background, upscale & export.';
    stage.append(this.previewImg, this.emptyHint);

    // Background removal + backdrop swap row
    const bgControls = document.createElement('div');
    bgControls.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs';

    const rmWrap = document.createElement('div');
    rmWrap.className = 'space-y-1';
    const rmLbl = document.createElement('span');
    rmLbl.className = 'text-[11px] text-cyan-200 font-semibold';
    rmLbl.textContent = 'Alpha Background Removal';
    this.bgRemoveSelect = document.createElement('select');
    this.bgRemoveSelect.setAttribute('aria-label', 'Background removal chroma mode');
    this.bgRemoveSelect.className =
      'w-full min-h-[36px] rounded-lg border border-cyan-500/35 bg-[#050914] px-2 text-xs text-slate-100';
    this.bgRemoveSelect.innerHTML = `
      <option value="none">Keep Original BG</option>
      <option value="dark">Remove Dark / Black BG</option>
      <option value="light">Remove White / Light BG</option>
      <option value="greenscreen">Remove Green Screen</option>
    `;
    this.bgRemoveSelect.addEventListener('change', () => {
      this.agent.mediaStudio.updateEditParams({ bgRemoveMode: this.bgRemoveSelect.value as BgRemoveMode });
    });
    rmWrap.append(rmLbl, this.bgRemoveSelect);

    const dropWrap = document.createElement('div');
    dropWrap.className = 'space-y-1';
    const dropLbl = document.createElement('span');
    dropLbl.className = 'text-[11px] text-purple-200 font-semibold';
    dropLbl.textContent = 'Backdrop Replacement';
    const dropRow = document.createElement('div');
    dropRow.className = 'flex items-center gap-1.5';
    this.backdropSelect = document.createElement('select');
    this.backdropSelect.setAttribute('aria-label', 'Backdrop replacement style');
    this.backdropSelect.className =
      'flex-1 min-h-[36px] rounded-lg border border-cyan-500/35 bg-[#050914] px-2 text-xs text-slate-100';
    this.backdropSelect.innerHTML = `
      <option value="solid">Solid Color</option>
      <option value="transparent">Transparent PNG</option>
      <option value="cyber_grid">Cyber Neon Grid</option>
      <option value="sunset_glow">Sunset Glow</option>
      <option value="studio_neon">Studio Spotlight</option>
    `;
    this.backdropSelect.addEventListener('change', () => {
      this.agent.mediaStudio.updateEditParams({
        bgBackdropPreset: this.backdropSelect.value as BgBackdropPreset,
      });
    });

    this.bgColorInput = document.createElement('input');
    this.bgColorInput.type = 'color';
    this.bgColorInput.value = '#0b1024';
    this.bgColorInput.setAttribute('aria-label', 'Solid backdrop color');
    this.bgColorInput.className = 'h-9 w-10 cursor-pointer rounded border border-cyan-500/40 bg-transparent shrink-0';
    this.bgColorInput.addEventListener('input', () => {
      this.agent.mediaStudio.updateEditParams({ bgReplaceHex: this.bgColorInput.value });
    });
    dropRow.append(this.backdropSelect, this.bgColorInput);
    dropWrap.append(dropLbl, dropRow);
    bgControls.append(rmWrap, dropWrap);

    // Enhancement sliders
    this.brightInput = this.addRange(editorCard, 'Brightness', '50', '160', '100', (v) =>
      this.agent.mediaStudio.updateEditParams({ brightness: Number(v) })
    );
    this.contrastInput = this.addRange(editorCard, 'Contrast', '50', '160', '100', (v) =>
      this.agent.mediaStudio.updateEditParams({ contrast: Number(v) })
    );
    this.satInput = this.addRange(editorCard, 'Saturation', '0', '200', '105', (v) =>
      this.agent.mediaStudio.updateEditParams({ saturate: Number(v) })
    );
    this.sharpenInput = this.addRange(editorCard, 'Sharpen', '0', '100', '0', (v) =>
      this.agent.mediaStudio.updateEditParams({ sharpen: Number(v) })
    );
    this.vignetteInput = this.addRange(editorCard, 'Vignette', '0', '100', '12', (v) =>
      this.agent.mediaStudio.updateEditParams({ vignette: Number(v) })
    );

    this.captionInput = document.createElement('input');
    this.captionInput.type = 'text';
    this.captionInput.value = 'JEBRA AI · Bhaiya Lal Pal';
    this.captionInput.placeholder = 'Optional watermark or overlay caption';
    this.captionInput.setAttribute('aria-label', 'Photo watermark caption');
    this.captionInput.className =
      'w-full rounded-lg border border-cyan-500/35 bg-[#050914] px-2.5 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none';
    this.captionInput.addEventListener('input', () =>
      this.agent.mediaStudio.updateEditParams({ captionText: this.captionInput.value })
    );

    const actionRow = document.createElement('div');
    actionRow.className = 'flex flex-wrap gap-1.5';

    this.removeBgBtn = this.makeBtn(
      '✂️ Remove BG (PNG)',
      'border border-cyan-500/50 bg-cyan-500/15 text-cyan-100 font-semibold',
      async () => {
        const currentMode = this.bgRemoveSelect.value === 'none' ? 'dark' : (this.bgRemoveSelect.value as BgRemoveMode);
        this.agent.mediaStudio.updateEditParams({
          bgRemoveMode: currentMode,
          bgBackdropPreset: 'transparent',
          captionText: '',
        });
        await this.agent.mediaStudio.renderEditedCanvas(1, false);
      }
    );
    this.applyBtn = this.makeBtn('✨ Enhance & Render', 'jebra-neon-btn font-bold', () =>
      void this.agent.mediaStudio.renderEditedCanvas(1, false)
    );
    this.cropBtn = this.makeBtn('⬜ Crop 1:1', 'border border-purple-500/35 bg-[#0d162d] text-slate-200', () =>
      void this.agent.mediaStudio.renderEditedCanvas(1, true)
    );
    this.upscaleBtn = this.makeBtn('⬆️ 2x Upscale', 'border border-purple-500/35 bg-[#0d162d] text-slate-200', () =>
      void this.agent.mediaStudio.renderEditedCanvas(2, false)
    );
    this.downloadPngBtn = this.makeBtn(
      '⬇ Download PNG',
      'border border-emerald-500/50 bg-emerald-600/20 text-emerald-100 font-bold',
      async () => {
        const rendered = await this.agent.mediaStudio.renderEditedCanvas(1, false);
        const url = rendered || this.agent.mediaStudio.getState().activeImageUrl;
        if (!url) return;
        const fname = `jebra-photo-${Date.now()}.png`;
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        a.click();
        this.agent.registerDownload(fname, 'image', 'image/png', url);
      }
    );

    actionRow.append(this.removeBgBtn, this.applyBtn, this.cropBtn, this.upscaleBtn, this.downloadPngBtn);
    editorCard.append(stage, bgControls, this.captionInput, actionRow);

    this.assetsBox = document.createElement('div');
    this.assetsBox.className = 'space-y-1.5';

    this.element.append(topCard, editorCard, this.assetsBox);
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
    input.className = 'flex-1 accent-cyan-400';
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
    this.generateBtn.textContent = st.generating ? 'Generating SVG...' : '✨ Generate SVG Art';

    this.bgRemoveSelect.value = st.editParams.bgRemoveMode;
    this.backdropSelect.value = st.editParams.bgBackdropPreset;
    this.bgColorInput.value = st.editParams.bgReplaceHex;
    this.brightInput.value = String(st.editParams.brightness);
    this.contrastInput.value = String(st.editParams.contrast);
    this.satInput.value = String(st.editParams.saturate);
    this.sharpenInput.value = String(st.editParams.sharpen);
    this.vignetteInput.value = String(st.editParams.vignette);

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
      this.previewImg.style.filter = `brightness(${st.editParams.brightness}%) contrast(${st.editParams.contrast}%) saturate(${st.editParams.saturate}%)`;
      this.previewImg.style.backgroundColor =
        st.editParams.bgBackdropPreset === 'transparent' ? 'transparent' : st.editParams.bgReplaceHex;
    } else {
      this.previewImg.classList.add('hidden');
      this.emptyHint.classList.remove('hidden');
    }

    const hasImg = Boolean(st.activeImageUrl);
    this.removeBgBtn.disabled = !hasImg;
    this.applyBtn.disabled = !hasImg;
    this.cropBtn.disabled = !hasImg;
    this.upscaleBtn.disabled = !hasImg;
    this.downloadPngBtn.disabled = !hasImg;

    const imgAssets = st.assets.filter((a) => a.kind === 'image' || a.kind === 'svg');
    const key = imgAssets.map((a) => a.id).join(',');
    if (key !== this.lastAssetsKey) {
      this.lastAssetsKey = key;
      this.assetsBox.innerHTML = '';
      if (imgAssets.length > 0) {
        const hdr = document.createElement('p');
        hdr.className = 'font-display text-[11px] uppercase text-cyan-300';
        hdr.textContent = `Photo Studio Exports (${imgAssets.length})`;
        this.assetsBox.appendChild(hdr);
      }
      for (const asset of imgAssets.slice(0, 5)) {
        const row = document.createElement('div');
        row.className =
          'jebra-card rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs';
        const name = document.createElement('span');
        name.className = 'truncate text-slate-200';
        name.textContent = `[${asset.kind.toUpperCase()}] ${asset.title}`;
        const dl = document.createElement('a');
        dl.href = asset.dataUrl;
        dl.download = asset.kind === 'svg' ? `${asset.id}.svg` : `${asset.id}.png`;
        dl.className = 'shrink-0 text-cyan-300 hover:text-rose-300 hover:underline font-semibold';
        dl.textContent = 'Download';
        dl.addEventListener('click', () => {
          this.agent.registerDownload(dl.download, 'image', asset.mimeType, asset.dataUrl);
        });
        row.append(name, dl);
        this.assetsBox.appendChild(row);
      }
    }
  }
}
