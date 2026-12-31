import type { MediaStudioAsset } from '../types';
import { demoGenerateSvgArt } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

export type BgBackdropPreset =
  | 'transparent'
  | 'solid'
  | 'cyber_grid'
  | 'sunset_glow'
  | 'studio_neon';

export type BgRemoveMode = 'none' | 'dark' | 'light' | 'greenscreen';

export type VideoMotionEffect = 'zoom_in' | 'pan_sweep' | 'pulse_glow' | 'orbit_particles';

export interface ImageEditParams {
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  sharpen: number;
  vignette: number;
  bgReplaceHex: string;
  bgBackdropPreset: BgBackdropPreset;
  removeDarkBg: boolean;
  bgRemoveMode: BgRemoveMode;
  captionText: string;
}

/**
 * Module 14: JEBRA AI Photo Studio & Video Studio Module
 * - Photo Studio: AI SVG Vector art (gemini-4-hydrogen), photo upload, real alpha-transparent
 *   background removal (dark/light/chroma), backdrop replacement, sharpen/vignette/crop/upscale, PNG export.
 * - Video Studio: Text-to-animation storyboard WebM generator, image-to-video motion effects,
 *   and real HTML5 video trimmer/filter/caption WebM re-encoder.
 */
export class MediaStudioModule {
  private assets: MediaStudioAsset[] = [];
  private activeImageUrl: string | null = null;
  private activeTitle = 'JEBRA AI Studio Canvas';
  private editParams: ImageEditParams = {
    brightness: 100,
    contrast: 100,
    saturate: 105,
    sepia: 0,
    sharpen: 0,
    vignette: 12,
    bgReplaceHex: '#0b1024',
    bgBackdropPreset: 'solid',
    removeDarkBg: false,
    bgRemoveMode: 'none',
    captionText: 'JEBRA AI · Bhaiya Lal Pal',
  };
  private lastVideoUrl: string | null = null;
  private lastVideoTitle = 'jebra-studio.webm';
  private uploadedVideoUrl: string | null = null;
  private generating = false;
  private lastError = '';
  private demoModePreferred = false;
  private onUpdate?: () => void;

  setDemoModePreferred(enabled: boolean): void {
    this.demoModePreferred = Boolean(enabled);
  }

  setChangeListener(listener: () => void): void {
    this.onUpdate = listener;
  }

  getState() {
    return {
      assets: [...this.assets],
      activeImageUrl: this.activeImageUrl,
      activeTitle: this.activeTitle,
      editParams: { ...this.editParams },
      lastVideoUrl: this.lastVideoUrl,
      lastVideoTitle: this.lastVideoTitle,
      uploadedVideoUrl: this.uploadedVideoUrl,
      generating: this.generating,
      lastError: this.lastError,
    };
  }

  updateEditParams(patch: Partial<ImageEditParams>): void {
    const next: ImageEditParams = { ...this.editParams, ...patch };
    if (patch.removeDarkBg !== undefined && patch.bgRemoveMode === undefined) {
      next.bgRemoveMode = patch.removeDarkBg ? 'dark' : 'none';
    } else if (patch.bgRemoveMode !== undefined) {
      next.removeDarkBg = patch.bgRemoveMode !== 'none';
    }
    this.editParams = next;
    this.onUpdate?.();
  }

  setActiveImage(dataUrl: string, title = 'Uploaded Image'): void {
    this.activeImageUrl = dataUrl;
    this.activeTitle = title;
    this.lastError = '';
    this.recordAsset('image', title, dataUrl, 'image/png');
    this.onUpdate?.();
  }

  setUploadedVideo(url: string, title = 'Uploaded Video'): void {
    this.uploadedVideoUrl = url;
    this.lastVideoUrl = url;
    this.lastVideoTitle = title;
    this.lastError = '';
    this.recordAsset('video', title, url, 'video/webm');
    this.onUpdate?.();
  }

  async generateAiArt(
    prompt: string,
    style = 'modern futuristic poster',
    demoMode?: boolean
  ): Promise<MediaStudioAsset | null> {
    if (!prompt.trim() || this.generating) return null;
    this.generating = true;
    this.lastError = '';
    this.onUpdate?.();

    const useDemo = demoMode ?? this.demoModePreferred;
    try {
      let title = '';
      let svgCode = '';
      try {
        const response = await fetchWithTimeout('/api/jebra/media-art', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeoutMs: 25000,
          body: JSON.stringify({ prompt, style, demoMode: useDemo }),
        });
        const data = (await response.json()) as { title?: string; svgCode?: string; error?: string };
        if (response.ok && data.svgCode) {
          title = data.title || 'JEBRA AI Vector Art';
          svgCode = data.svgCode;
        }
      } catch {
        // Fallback to local SVG vector art
      }

      if (!svgCode) {
        const demo = demoGenerateSvgArt(prompt, style);
        title = demo.title;
        svgCode = demo.svgCode;
      }

      const svgBlob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(svgBlob);
      });

      this.activeImageUrl = dataUrl;
      this.activeTitle = title;
      const asset = this.recordAsset('svg', this.activeTitle, dataUrl, 'image/svg+xml');
      return asset;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      return null;
    } finally {
      this.generating = false;
      this.onUpdate?.();
    }
  }

  private paintBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const preset = this.editParams.bgBackdropPreset;
    if (preset === 'transparent') {
      ctx.clearRect(0, 0, w, h);
      return;
    }
    if (preset === 'cyber_grid') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#041226');
      grad.addColorStop(1, '#190b2e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      return;
    }
    if (preset === 'sunset_glow') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#4c0519');
      grad.addColorStop(0.5, '#7c2d12');
      grad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (preset === 'studio_neon') {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.4, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
      grad.addColorStop(0, '#164e63');
      grad.addColorStop(1, '#030712');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    ctx.fillStyle = this.editParams.bgReplaceHex || '#0b1024';
    ctx.fillRect(0, 0, w, h);
  }

  async renderEditedCanvas(scaleMultiplier = 1, cropSquare = false): Promise<string | null> {
    if (!this.activeImageUrl) return null;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not decode image.'));
      img.src = this.activeImageUrl!;
    });

    const srcW = img.naturalWidth || 800;
    const srcH = img.naturalHeight || 500;
    const side = cropSquare ? Math.min(srcW, srcH) : srcW;
    const targetW = Math.round(side * scaleMultiplier);
    const targetH = Math.round((cropSquare ? side : srcH) * scaleMultiplier);

    // Draw foreground first on isolated scratch canvas so alpha keying doesn't eat backdrop
    const fgCanvas = document.createElement('canvas');
    fgCanvas.width = targetW;
    fgCanvas.height = targetH;
    const fgCtx = fgCanvas.getContext('2d');
    if (!fgCtx) return null;

    fgCtx.filter = `brightness(${this.editParams.brightness}%) contrast(${this.editParams.contrast}%) saturate(${this.editParams.saturate}%) sepia(${this.editParams.sepia}%)`;
    const sx = cropSquare ? (srcW - side) / 2 : 0;
    const sy = cropSquare ? (srcH - side) / 2 : 0;
    const sw = cropSquare ? side : srcW;
    const sh = cropSquare ? side : srcH;
    fgCtx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    fgCtx.filter = 'none';

    const rmMode = this.editParams.bgRemoveMode;
    if (rmMode !== 'none') {
      const imgData = fgCtx.getImageData(0, 0, targetW, targetH);
      const px = imgData.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        if (rmMode === 'dark') {
          const lum = r * 0.299 + g * 0.587 + b * 0.114;
          if (lum < 34) px[i + 3] = 0;
          else if (lum < 52) px[i + 3] = Math.round(((lum - 34) / 18) * px[i + 3]);
        } else if (rmMode === 'light') {
          const lum = r * 0.299 + g * 0.587 + b * 0.114;
          if (lum > 228) px[i + 3] = 0;
          else if (lum > 208) px[i + 3] = Math.round(((228 - lum) / 20) * px[i + 3]);
        } else if (rmMode === 'greenscreen') {
          if (g > 110 && g > r * 1.35 && g > b * 1.35) {
            px[i + 3] = 0;
          }
        }
      }
      fgCtx.putImageData(imgData, 0, 0);
    }

    if (this.editParams.sharpen > 0) {
      const factor = Math.min(1, this.editParams.sharpen / 100) * 0.55;
      const srcData = fgCtx.getImageData(0, 0, targetW, targetH);
      const outData = fgCtx.createImageData(targetW, targetH);
      const s = srcData.data;
      const d = outData.data;
      for (let y = 1; y < targetH - 1; y++) {
        for (let x = 1; x < targetW - 1; x++) {
          const idx = (y * targetW + x) * 4;
          for (let c = 0; c < 3; c++) {
            const center = s[idx + c];
            const neighbors =
              (s[idx - 4 + c] + s[idx + 4 + c] + s[idx - targetW * 4 + c] + s[idx + targetW * 4 + c]) * 0.25;
            d[idx + c] = Math.max(0, Math.min(255, center + (center - neighbors) * factor * 2));
          }
          d[idx + 3] = s[idx + 3];
        }
      }
      fgCtx.putImageData(outData, 0, 0);
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    this.paintBackdrop(ctx, targetW, targetH);
    ctx.drawImage(fgCanvas, 0, 0);

    if (this.editParams.vignette > 0 && this.editParams.bgBackdropPreset !== 'transparent') {
      const vig = ctx.createRadialGradient(
        targetW * 0.5,
        targetH * 0.5,
        Math.min(targetW, targetH) * 0.32,
        targetW * 0.5,
        targetH * 0.5,
        Math.max(targetW, targetH) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(2, 6, 23, ${(this.editParams.vignette / 100) * 0.7})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    if (this.editParams.captionText.trim()) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.74)';
      ctx.fillRect(0, targetH - 46, targetW, 46);
      ctx.fillStyle = '#38bdf8';
      ctx.font = `bold ${Math.max(15, Math.round(targetW * 0.026))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.editParams.captionText.trim(), targetW / 2, targetH - 23);
    }

    const outUrl = canvas.toDataURL('image/png');
    this.activeImageUrl = outUrl;
    this.recordAsset('image', `${this.activeTitle} (Enhanced)`, outUrl, 'image/png');
    this.onUpdate?.();
    return outUrl;
  }

  async generateStoryboardVideo(
    prompt: string,
    effect: VideoMotionEffect = 'orbit_particles',
    durationSec = 3
  ): Promise<string | null> {
    if (typeof MediaRecorder === 'undefined') {
      this.lastError = 'MediaRecorder is not supported in this browser.';
      this.onUpdate?.();
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let optionalImg: HTMLImageElement | null = null;
    if (this.activeImageUrl) {
      optionalImg = new Image();
      optionalImg.crossOrigin = 'anonymous';
      await new Promise<void>((resolve) => {
        optionalImg!.onload = () => resolve();
        optionalImg!.onerror = () => {
          optionalImg = null;
          resolve();
        };
        optionalImg!.src = this.activeImageUrl!;
      });
    }

    const stream = canvas.captureStream(24);
    const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const supportedMime =
      typeof MediaRecorder.isTypeSupported === 'function'
        ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || ''
        : '';
    let recorder: MediaRecorder;
    try {
      recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Unable to start video encoder.';
      this.onUpdate?.();
      return null;
    }
    const outputMime = recorder.mimeType || supportedMime || 'video/webm';
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<string>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: outputMime });
        const url = URL.createObjectURL(blob);
        const safeTitle = `${(prompt || 'jebra-motion').slice(0, 26).replace(/[^a-z0-9]+/gi, '_')}.webm`;
        this.lastVideoUrl = url;
        this.lastVideoTitle = safeTitle;
        this.recordAsset('video', safeTitle, url, outputMime);
        resolve(url);
      };
      recorder.onerror = () => resolve('');
    });

    const headline = (prompt || 'JEBRA AI CINEMATIC STUDIO').trim();
    const totalFrames = Math.max(24, Math.min(120, Math.round(durationSec * 24)));
    recorder.start();

    for (let f = 0; f < totalFrames; f++) {
      const t = f / totalFrames;
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#040a1d');
      grad.addColorStop(0.5 + Math.sin(t * Math.PI * 2) * 0.15, '#1e1b4b');
      grad.addColorStop(1, '#082f49');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (optionalImg) {
        ctx.save();
        const zoom =
          effect === 'zoom_in'
            ? 1 + t * 0.18
            : effect === 'pulse_glow'
              ? 1 + Math.sin(t * Math.PI * 4) * 0.05
              : 1.06;
        const panX = effect === 'pan_sweep' ? (t - 0.5) * 44 : 0;
        ctx.translate(canvas.width / 2 + panX, canvas.height / 2);
        ctx.scale(zoom, zoom);
        ctx.globalAlpha = 0.86;
        ctx.drawImage(optionalImg, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
        ctx.restore();
      }

      // Animated futuristic cyber rings & particles
      for (let i = 0; i < 14; i++) {
        const angle = t * Math.PI * 2 + i * 0.45;
        const rx = canvas.width * 0.5 + Math.cos(angle) * (130 + (i % 3) * 45);
        const ry = canvas.height * 0.46 + Math.sin(angle * 1.3) * (68 + (i % 2) * 32);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.55)' : 'rgba(244, 63, 94, 0.55)';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(4, 8, 22, 0.65)';
      ctx.fillRect(40, canvas.height - 108, canvas.width - 80, 74);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(40, canvas.height - 108, canvas.width - 80, 74);

      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`JEBRA AI VIDEO ENGINE · ${effect.toUpperCase()}`, canvas.width / 2, canvas.height - 84);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(headline.slice(0, 44), canvas.width / 2, canvas.height - 56);

      await new Promise((r) => setTimeout(r, 1000 / 24));
    }

    recorder.stop();
    const url = await done;
    this.onUpdate?.();
    return url;
  }

  async exportSlideshowVideo(durationSec = 3, motionEffect: VideoMotionEffect = 'zoom_in'): Promise<string | null> {
    if (!this.activeImageUrl) {
      return this.generateStoryboardVideo(this.editParams.captionText || 'JEBRA AI Video', motionEffect, durationSec);
    }
    return this.generateStoryboardVideo(this.editParams.captionText || this.activeTitle, motionEffect, durationSec);
  }

  async trimAndExportUploadedVideo(options: {
    startSec: number;
    endSec: number;
    speed: number;
    caption: string;
  }): Promise<string | null> {
    const srcUrl = this.uploadedVideoUrl || this.lastVideoUrl;
    if (!srcUrl || typeof MediaRecorder === 'undefined') {
      this.lastError = 'Load or generate a video first.';
      this.onUpdate?.();
      return null;
    }

    const video = document.createElement('video');
    video.src = srcUrl;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not decode video for editing.'));
    });

    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 3;
    const startT = Math.max(0, Math.min(dur - 0.3, options.startSec));
    const endT = Math.max(startT + 0.3, Math.min(dur, options.endSec || dur));
    const rate = Math.max(0.5, Math.min(2.0, options.speed || 1));

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const stream = canvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<string>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        this.lastVideoUrl = url;
        this.lastVideoTitle = `jebra-edited-${Date.now()}.webm`;
        this.recordAsset('video', this.lastVideoTitle, url, mimeType);
        resolve(url);
      };
    });

    video.currentTime = startT;
    video.playbackRate = rate;
    recorder.start();
    void video.play().catch(() => {});

    const totalMs = Math.min(8000, Math.max(600, ((endT - startT) / rate) * 1000));
    const steps = Math.max(12, Math.round((totalMs / 1000) * 24));
    for (let i = 0; i < steps; i++) {
      ctx.fillStyle = '#040712';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.filter = `brightness(${this.editParams.brightness}%) contrast(${this.editParams.contrast}%) saturate(${this.editParams.saturate}%) sepia(${this.editParams.sepia}%)`;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.filter = 'none';
      if (options.caption.trim()) {
        ctx.fillStyle = 'rgba(4, 7, 18, 0.76)';
        ctx.fillRect(0, canvas.height - 46, canvas.width, 46);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(options.caption.trim(), canvas.width / 2, canvas.height - 17);
      }
      await new Promise((r) => setTimeout(r, 1000 / 24));
    }

    video.pause();
    recorder.stop();
    const out = await done;
    this.onUpdate?.();
    return out;
  }

  private recordAsset(
    kind: MediaStudioAsset['kind'],
    title: string,
    dataUrl: string,
    mimeType: string
  ): MediaStudioAsset {
    const asset: MediaStudioAsset = {
      id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      title,
      dataUrl,
      mimeType,
      createdAt: new Date().toISOString(),
    };
    this.assets.unshift(asset);
    if (this.assets.length > 24) this.assets = this.assets.slice(0, 24);
    return asset;
  }
}
