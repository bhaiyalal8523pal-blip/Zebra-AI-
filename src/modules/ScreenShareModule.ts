import type { ScreenAnalysisResult } from '../types';
import { demoScreenAnalyze } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 13 (List 09): Live Screen Sharing & Screen AI Module
 * Captures user-permitted display stream, renders visible privacy status,
 * recognizes screen text/UI elements/buttons, and answers navigation questions.
 */
export class ScreenShareModule {
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private active = false;
  private paused = false;
  private analyzing = false;
  private uploadedScreenshotUrl: string | null = null;
  private uploadedLabel = '';
  private lastError = '';
  private history: ScreenAnalysisResult[] = [];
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
      active: this.active,
      paused: this.paused,
      analyzing: this.analyzing,
      uploadedScreenshotUrl: this.uploadedScreenshotUrl,
      uploadedLabel: this.uploadedLabel,
      lastError: this.lastError,
      stream: this.stream,
      history: [...this.history],
    };
  }

  attachVideoElement(video: HTMLVideoElement | null): void {
    this.videoEl = video;
    if (video && this.stream) {
      video.srcObject = this.stream;
      void video.play().catch(() => undefined);
    }
  }

  loadUploadedScreenshot(dataUrl: string, label = 'Uploaded Screenshot'): void {
    this.stopScreenShare(false);
    this.uploadedScreenshotUrl = dataUrl;
    this.uploadedLabel = label;
    this.lastError = '';
    this.onUpdate?.();
  }

  clearUploadedScreenshot(): void {
    this.uploadedScreenshotUrl = null;
    this.uploadedLabel = '';
    this.lastError = '';
    this.onUpdate?.();
  }

  async startScreenShare(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
      this.lastError =
        'लाइव स्क्रीन शेयर (getDisplayMedia) इस ब्राउज़र में उपलब्ध नहीं है। नीचे "Upload Screenshot" से स्क्रीन फोटो चुनें।';
      this.onUpdate?.();
      return false;
    }

    this.stopScreenShare(false);
    this.uploadedScreenshotUrl = null;
    this.uploadedLabel = '';
    this.lastError = '';

    try {
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      this.active = true;
      this.paused = false;

      const track = this.stream.getVideoTracks()[0];
      track?.addEventListener('ended', () => {
        this.stopScreenShare(true);
      });

      if (this.videoEl) {
        this.videoEl.srcObject = this.stream;
        await this.videoEl.play().catch(() => undefined);
      }
      this.onUpdate?.();
      return true;
    } catch (err) {
      this.lastError =
        err instanceof Error ? `Screen share cancelled or blocked: ${err.message}` : 'Screen share failed.';
      this.active = false;
      this.onUpdate?.();
      return false;
    }
  }

  togglePause(): void {
    if (!this.active) return;
    this.paused = !this.paused;
    const track = this.stream?.getVideoTracks()[0];
    if (track) track.enabled = !this.paused;
    this.onUpdate?.();
  }

  captureScreenFrame(): string | null {
    if (this.videoEl && this.active && !this.paused) {
      const vw = this.videoEl.videoWidth || 1280;
      const vh = this.videoEl.videoHeight || 720;
      if (vw > 0 && vh > 0) {
        const canvas = document.createElement('canvas');
        const targetW = Math.min(vw, 1024);
        const targetH = Math.round((vh / vw) * targetW);
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(this.videoEl, 0, 0, targetW, targetH);
        return canvas.toDataURL('image/jpeg', 0.85);
      }
    }
    if (this.uploadedScreenshotUrl) {
      return this.uploadedScreenshotUrl;
    }
    return null;
  }

  async analyzeScreen(
    question = 'Read visible text, identify buttons/menus, and guide phone settings or next steps step-by-step.',
    demoMode?: boolean
  ): Promise<ScreenAnalysisResult | null> {
    if (this.analyzing) return null;
    const frame = this.captureScreenFrame();
    if (!frame) {
      this.lastError =
        'पहले Share Screen शुरू करें या नीचे से एक Screenshot अपलोड करें।';
      this.onUpdate?.();
      return null;
    }

    this.analyzing = true;
    this.lastError = '';
    this.onUpdate?.();

    const useDemo = demoMode ?? this.demoModePreferred;
    try {
      let data: {
        descriptionHi?: string;
        descriptionEn?: string;
        uiElements?: string[];
        extractedText?: string;
        nextActionTip?: string;
      } | null = null;

      try {
        const response = await fetchWithTimeout('/api/jebra/screen-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeoutMs: 25000,
          body: JSON.stringify({ imageBase64: frame, question, demoMode: useDemo }),
        });
        if (response.ok) {
          data = (await response.json()) as typeof data;
        }
      } catch {
        // Fallback to Demo Mode analyzer
      }

      const resolved = data || demoScreenAnalyze(question);
      const result: ScreenAnalysisResult = {
        id: `scr-${Date.now()}`,
        timestamp: new Date().toISOString(),
        question,
        descriptionHi: resolved.descriptionHi || '',
        descriptionEn: resolved.descriptionEn || '',
        uiElements: Array.isArray(resolved.uiElements) ? resolved.uiElements : [],
        extractedText: resolved.extractedText || '',
        nextActionTip: resolved.nextActionTip || '',
      };

      this.history.unshift(result);
      if (this.history.length > 15) this.history = this.history.slice(0, 15);
      return result;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      return null;
    } finally {
      this.analyzing = false;
      this.onUpdate?.();
    }
  }

  stopScreenShare(notify = true): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.active = false;
    this.paused = false;
    if (notify) this.onUpdate?.();
  }
}
