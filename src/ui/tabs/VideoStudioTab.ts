import type { AiAgentModule, ZyvraSnapshot } from '../../modules/AiAgentModule';
import type { VideoMotionEffect } from '../../modules/MediaStudioModule';

export class VideoStudioTab {
  readonly element: HTMLDivElement;

  private promptInput!: HTMLInputElement;
  private effectSelect!: HTMLSelectElement;
  private durationInput!: HTMLInputElement;
  private durationLabel!: HTMLSpanElement;
  private generateClipBtn!: HTMLButtonElement;
  private imageToVideoBtn!: HTMLButtonElement;

  private trimStartInput!: HTMLInputElement;
  private trimEndInput!: HTMLInputElement;
  private speedSelect!: HTMLSelectElement;
  private editCaptionInput!: HTMLInputElement;
  private trimExportBtn!: HTMLButtonElement;

  private videoEl!: HTMLVideoElement;
  private downloadBtn!: HTMLAnchorElement;
  private statusEl!: HTMLParagraphElement;

  private busy = false;
  private lastVideoUrl = '';

  constructor(private agent: AiAgentModule) {
    this.element = document.createElement('div');
    this.element.className = 'space-y-3';
    this.buildDom();
  }

  private buildDom(): void {
    // 1. Text-to-Animation & Image-to-Video Card
    const genCard = document.createElement('section');
    genCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const title = document.createElement('h3');
    title.className = 'font-display text-xs font-semibold uppercase tracking-wide text-purple-300';
    title.textContent = 'JEBRA AI · Video Studio (WebM)';

    const honestNote = document.createElement('p');
    honestNote.className =
      'text-[11px] text-amber-200/90 bg-[#060a17] border border-amber-500/30 rounded-lg px-2.5 py-1.5';
    honestNote.textContent =
      'Capability Notice: Paid cloud video synthesis (Omni Flash / Veo) requires paid API keys (declined). Video Studio produces real animated Canvas + MediaRecorder WebM storyboards, image motion FX, and trim/caption edits locally.';

    this.promptInput = document.createElement('input');
    this.promptInput.type = 'text';
    this.promptInput.placeholder = 'Storyboard / Video headline (e.g., JEBRA AI Cyber Gaming Showcase)';
    this.promptInput.setAttribute('aria-label', 'Video Studio storyboard prompt');
    this.promptInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#050914] px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none';

    const optRow = document.createElement('div');
    optRow.className = 'flex flex-wrap items-center gap-2 text-xs';

    this.effectSelect = document.createElement('select');
    this.effectSelect.setAttribute('aria-label', 'Video motion FX preset');
    this.effectSelect.className =
      'min-h-[38px] min-w-0 flex-1 sm:flex-none rounded-lg border border-purple-500/35 bg-[#050914] px-2 py-1.5 text-xs text-slate-100';
    this.effectSelect.innerHTML = `
      <option value="orbit_particles">Orbit Particles FX</option>
      <option value="zoom_in">Slow Zoom In</option>
      <option value="pan_sweep">Panoramic Pan Sweep</option>
      <option value="pulse_glow">Cyber Pulse Glow</option>
    `;

    const durWrap = document.createElement('div');
    durWrap.className = 'flex items-center gap-1.5 flex-1 min-w-[120px]';
    const durTitle = document.createElement('span');
    durTitle.className = 'text-slate-300 shrink-0';
    durTitle.textContent = 'Dur:';
    this.durationInput = document.createElement('input');
    this.durationInput.type = 'range';
    this.durationInput.min = '2';
    this.durationInput.max = '5';
    this.durationInput.step = '1';
    this.durationInput.value = '3';
    this.durationInput.setAttribute('aria-label', 'Clip duration in seconds');
    this.durationInput.className = 'flex-1 accent-purple-500';
    this.durationLabel = document.createElement('span');
    this.durationLabel.className = 'font-mono text-purple-200 w-7';
    this.durationLabel.textContent = '3s';
    this.durationInput.addEventListener('input', () => {
      this.durationLabel.textContent = `${this.durationInput.value}s`;
    });
    durWrap.append(durTitle, this.durationInput, this.durationLabel);
    optRow.append(this.effectSelect, durWrap);

    const btnRow = document.createElement('div');
    btnRow.className = 'grid grid-cols-1 sm:grid-cols-2 gap-1.5';

    this.generateClipBtn = this.makeBtn('🎬 Generate Motion WebM', 'jebra-neon-btn font-bold', async () => {
      if (this.busy) return;
      this.setBusy(true, 'Rendering Storyboard WebM...');
      try {
        const prompt = this.promptInput.value.trim() || 'JEBRA AI 3D Workstation Intro';
        const url = await this.agent.mediaStudio.generateStoryboardVideo(
          prompt,
          this.effectSelect.value as VideoMotionEffect,
          Number(this.durationInput.value)
        );
        if (url) {
          const st = this.agent.mediaStudio.getState();
          this.agent.registerDownload(st.lastVideoTitle, 'video', 'video/webm', url);
        }
      } finally {
        this.setBusy(false);
      }
    });

    this.imageToVideoBtn = this.makeBtn(
      '🖼️ Animate Active Photo',
      'border border-cyan-500/50 bg-cyan-500/15 text-cyan-100 font-semibold',
      async () => {
        if (this.busy) return;
        this.setBusy(true, 'Animating Photo...');
        try {
          const url = await this.agent.mediaStudio.exportSlideshowVideo(
            Number(this.durationInput.value),
            this.effectSelect.value as VideoMotionEffect
          );
          if (url) {
            const st = this.agent.mediaStudio.getState();
            this.agent.registerDownload(st.lastVideoTitle, 'video', 'video/webm', url);
          }
        } finally {
          this.setBusy(false);
        }
      }
    );
    btnRow.append(this.generateClipBtn, this.imageToVideoBtn);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'hidden text-xs text-rose-300 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5';

    genCard.append(title, honestNote, this.promptInput, optRow, btnRow, this.statusEl);

    // 2. Uploaded / Generated Video Editor & Player Card
    const editCard = document.createElement('section');
    editCard.className = 'jebra-card rounded-xl border p-3 space-y-2.5';

    const editHead = document.createElement('div');
    editHead.className = 'flex items-center justify-between gap-2';
    const editTitle = document.createElement('h4');
    editTitle.className = 'font-display text-xs font-semibold uppercase tracking-wide text-cyan-300';
    editTitle.textContent = 'Trim, Speed & Caption Editor';

    const uploadLabel = document.createElement('label');
    uploadLabel.className =
      'min-h-[34px] inline-flex items-center cursor-pointer rounded-lg border border-purple-500/40 bg-[#0d162d] px-2.5 py-1 text-xs font-semibold text-purple-100 hover:border-cyan-400 transition';
    uploadLabel.textContent = '📹 Upload Clip';
    const uploadInput = document.createElement('input');
    uploadInput.type = 'file';
    uploadInput.accept = 'video/*';
    uploadInput.setAttribute('aria-label', 'Upload video clip to edit');
    uploadInput.className = 'sr-only';
    uploadInput.addEventListener('change', () => {
      const f = uploadInput.files?.[0];
      if (!f) return;
      const objUrl = URL.createObjectURL(f);
      this.agent.mediaStudio.setUploadedVideo(objUrl, f.name);
      uploadInput.value = '';
    });
    uploadLabel.appendChild(uploadInput);
    editHead.append(editTitle, uploadLabel);

    this.videoEl = document.createElement('video');
    this.videoEl.controls = true;
    this.videoEl.playsInline = true;
    this.videoEl.className = 'hidden w-full max-h-48 rounded-xl border border-cyan-500/30 bg-[#03060f]';

    const trimRow = document.createElement('div');
    trimRow.className = 'grid grid-cols-3 gap-2 text-xs';

    const sWrap = document.createElement('label');
    sWrap.className = 'space-y-1 text-slate-300';
    sWrap.textContent = 'Start (s)';
    this.trimStartInput = document.createElement('input');
    this.trimStartInput.type = 'number';
    this.trimStartInput.min = '0';
    this.trimStartInput.step = '0.2';
    this.trimStartInput.value = '0';
    this.trimStartInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#050914] px-2 py-1.5 text-xs text-slate-100';
    sWrap.appendChild(this.trimStartInput);

    const eWrap = document.createElement('label');
    eWrap.className = 'space-y-1 text-slate-300';
    eWrap.textContent = 'End (s)';
    this.trimEndInput = document.createElement('input');
    this.trimEndInput.type = 'number';
    this.trimEndInput.min = '0.5';
    this.trimEndInput.step = '0.2';
    this.trimEndInput.value = '3';
    this.trimEndInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#050914] px-2 py-1.5 text-xs text-slate-100';
    eWrap.appendChild(this.trimEndInput);

    const spWrap = document.createElement('label');
    spWrap.className = 'space-y-1 text-slate-300';
    spWrap.textContent = 'Speed';
    this.speedSelect = document.createElement('select');
    this.speedSelect.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#050914] px-2 py-1.5 text-xs text-slate-100';
    this.speedSelect.innerHTML = `
      <option value="0.5">0.5x Slow</option>
      <option value="1" selected>1.0x Normal</option>
      <option value="1.5">1.5x Fast</option>
      <option value="2">2.0x Turbo</option>
    `;
    spWrap.appendChild(this.speedSelect);
    trimRow.append(sWrap, eWrap, spWrap);

    this.editCaptionInput = document.createElement('input');
    this.editCaptionInput.type = 'text';
    this.editCaptionInput.placeholder = 'Video overlay caption (e.g., JEBRA AI Studio Cut)';
    this.editCaptionInput.setAttribute('aria-label', 'Video overlay caption');
    this.editCaptionInput.className =
      'w-full rounded-lg border border-purple-500/35 bg-[#050914] px-2.5 py-2 text-xs text-slate-100';

    const footerBtns = document.createElement('div');
    footerBtns.className = 'flex flex-wrap gap-2';

    this.trimExportBtn = this.makeBtn(
      '✂️ Export Edited WebM',
      'border border-rose-500/50 bg-rose-500/20 text-rose-100 font-bold flex-1',
      async () => {
        if (this.busy) return;
        this.setBusy(true, 'Re-encoding Edited WebM...');
        try {
          const url = await this.agent.mediaStudio.trimAndExportUploadedVideo({
            startSec: Number(this.trimStartInput.value) || 0,
            endSec: Number(this.trimEndInput.value) || 3,
            speed: Number(this.speedSelect.value) || 1,
            caption: this.editCaptionInput.value.trim(),
          });
          if (url) {
            const st = this.agent.mediaStudio.getState();
            this.agent.registerDownload(st.lastVideoTitle, 'video', 'video/webm', url);
          }
        } finally {
          this.setBusy(false);
        }
      }
    );

    this.downloadBtn = document.createElement('a');
    this.downloadBtn.className =
      'hidden min-h-[38px] inline-flex items-center justify-center rounded-lg border border-emerald-500/55 bg-emerald-600/20 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-600/35 transition';
    this.downloadBtn.textContent = '⬇ Download WebM';
    this.downloadBtn.addEventListener('click', () => {
      const st = this.agent.mediaStudio.getState();
      if (st.lastVideoUrl) {
        this.agent.registerDownload(st.lastVideoTitle, 'video', 'video/webm', st.lastVideoUrl);
      }
    });

    footerBtns.append(this.trimExportBtn, this.downloadBtn);
    editCard.append(editHead, this.videoEl, trimRow, this.editCaptionInput, footerBtns);

    this.element.append(genCard, editCard);
  }

  private setBusy(busy: boolean, msg?: string): void {
    this.busy = busy;
    this.generateClipBtn.disabled = busy;
    this.imageToVideoBtn.disabled = busy;
    this.trimExportBtn.disabled = busy;
    if (msg) this.generateClipBtn.textContent = msg;
    else this.generateClipBtn.textContent = '🎬 Generate Motion WebM';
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
    if (st.lastError) {
      this.statusEl.textContent = st.lastError;
      this.statusEl.classList.remove('hidden');
    } else {
      this.statusEl.classList.add('hidden');
    }

    if (st.lastVideoUrl && this.lastVideoUrl !== st.lastVideoUrl) {
      this.lastVideoUrl = st.lastVideoUrl;
      this.videoEl.src = st.lastVideoUrl;
      this.videoEl.classList.remove('hidden');
      this.downloadBtn.href = st.lastVideoUrl;
      this.downloadBtn.download = st.lastVideoTitle;
      this.downloadBtn.classList.remove('hidden');
    }

    this.trimExportBtn.disabled = this.busy || (!st.lastVideoUrl && !st.uploadedVideoUrl);
  }
}
