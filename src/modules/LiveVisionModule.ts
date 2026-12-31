import type { VisionAnalysisResult } from '../types';
import { demoVisionAnalyze } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 12 (Lists 07 & 08): Live Camera & Smart Continuous Camera Vision Module
 * Manages visible, permission-based Front/Rear camera preview, Zoom, Torch/Flash,
 * single-frame Visual Q&A/OCR/Object Detection, and Smart Continuous Vision tracking
 * scene/direction changes strictly within the visible camera frame.
 */
export class LiveVisionModule {
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private facingMode: 'environment' | 'user' = 'environment';
  private active = false;
  private paused = false;
  private continuous = false;
  private continuousTimer: number | null = null;
  private timerTick: number | null = null;
  private startedAtMs = 0;
  private elapsedSec = 0;
  private zoomLevel = 1.0;
  private flashEnabled = false;
  private flashSupported = false;
  private analyzing = false;
  private lastError = '';
  private sessionHistory: VisionAnalysisResult[] = [];
  private visualMemory: string[] = [];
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
      continuous: this.continuous,
      analyzing: this.analyzing,
      facingMode: this.facingMode,
      elapsedSec: this.elapsedSec,
      zoomLevel: this.zoomLevel,
      flashEnabled: this.flashEnabled,
      flashSupported: this.flashSupported,
      lastError: this.lastError,
      stream: this.stream,
      history: [...this.sessionHistory],
      visualMemory: [...this.visualMemory],
    };
  }

  attachVideoElement(video: HTMLVideoElement | null): void {
    this.videoEl = video;
    if (video && this.stream) {
      video.srcObject = this.stream;
      void video.play().catch(() => {
        // Autoplay fallback handled by muted playsInline
      });
    }
  }

  async startCamera(facing?: 'environment' | 'user'): Promise<boolean> {
    if (facing) this.facingMode = facing;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.lastError = 'Camera API is not supported in this browser.';
      this.onUpdate?.();
      return false;
    }

    this.stopCamera(false);
    this.lastError = '';

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: this.facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      this.active = true;
      this.paused = false;
      this.startedAtMs = Date.now();
      this.elapsedSec = 0;

      const track = this.stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      this.flashSupported = Boolean(caps?.torch);
      this.flashEnabled = false;

      if (this.videoEl) {
        this.videoEl.srcObject = this.stream;
        await this.videoEl.play().catch(() => undefined);
      }

      if (this.timerTick) window.clearInterval(this.timerTick);
      this.timerTick = window.setInterval(() => {
        if (this.active && !this.paused) {
          this.elapsedSec = Math.floor((Date.now() - this.startedAtMs) / 1000);
          this.onUpdate?.();
        }
      }, 1000);

      this.onUpdate?.();
      return true;
    } catch (err) {
      this.lastError =
        err instanceof Error ? `Camera access denied or unavailable: ${err.message}` : 'Camera error.';
      this.active = false;
      this.onUpdate?.();
      return false;
    }
  }

  async switchCamera(): Promise<boolean> {
    this.facingMode = this.facingMode === 'environment' ? 'user' : 'environment';
    if (!this.active) {
      this.onUpdate?.();
      return true;
    }
    return this.startCamera(this.facingMode);
  }

  togglePause(): void {
    if (!this.active) return;
    this.paused = !this.paused;
    const track = this.stream?.getVideoTracks()[0];
    if (track) track.enabled = !this.paused;
    this.onUpdate?.();
  }

  async setZoom(zoom: number): Promise<void> {
    this.zoomLevel = Math.max(1, Math.min(3, zoom));
    const track = this.stream?.getVideoTracks()[0];
    try {
      await track?.applyConstraints?.({ advanced: [{ zoom: this.zoomLevel } as MediaTrackConstraintSet] });
    } catch {
      // Digital CSS scale preview fallback handled in UI
    }
    this.onUpdate?.();
  }

  async toggleFlash(): Promise<void> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track || !this.flashSupported) return;
    this.flashEnabled = !this.flashEnabled;
    try {
      await track.applyConstraints?.({ advanced: [{ torch: this.flashEnabled } as MediaTrackConstraintSet] });
    } catch {
      this.flashEnabled = false;
    }
    this.onUpdate?.();
  }

  captureFrameDataUrl(): string | null {
    if (!this.videoEl || !this.active || this.paused) return null;
    const vw = this.videoEl.videoWidth || 640;
    const vh = this.videoEl.videoHeight || 360;
    if (vw === 0 || vh === 0) return null;

    const canvas = document.createElement('canvas');
    const targetW = Math.min(vw, 768);
    const targetH = Math.round((vh / vw) * targetW);
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(this.videoEl, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  async analyzeCurrentFrame(
    question = 'Describe what is visible in front of the camera, including objects, text, and colors.',
    mode: 'camera_single' | 'camera_continuous' = 'camera_single',
    demoMode?: boolean
  ): Promise<VisionAnalysisResult | null> {
    if (this.analyzing) return null;
    const frameUrl = this.captureFrameDataUrl();
    if (!frameUrl) {
      this.lastError = 'Start the live camera first so a real frame can be analyzed.';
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
        detectedObjects?: string[];
        detectedText?: string;
        dominantColors?: string[];
        sceneChange?: string;
      } | null = null;

      try {
        const previousSummary = this.sessionHistory[0]?.descriptionEn ?? '';
        const response = await fetchWithTimeout('/api/jebra/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          timeoutMs: 25000,
          body: JSON.stringify({
            imageBase64: frameUrl,
            question,
            previousSummary,
            demoMode: useDemo,
          }),
        });
        if (response.ok) {
          data = (await response.json()) as typeof data;
        }
      } catch {
        // Fallback to Demo Mode analyzer
      }

      const resolved = data || demoVisionAnalyze(question);
      const result: VisionAnalysisResult = {
        id: `vis-${Date.now()}`,
        timestamp: new Date().toISOString(),
        source: mode,
        question,
        descriptionHi: resolved.descriptionHi || '',
        descriptionEn: resolved.descriptionEn || '',
        detectedObjects: Array.isArray(resolved.detectedObjects) ? resolved.detectedObjects : [],
        detectedText: resolved.detectedText || '',
        dominantColors: Array.isArray(resolved.dominantColors) ? resolved.dominantColors : [],
        sceneChange: resolved.sceneChange || 'Single frame analyzed',
        framePreviewUrl: frameUrl,
      };

      this.sessionHistory.unshift(result);
      if (this.sessionHistory.length > 20) {
        this.sessionHistory = this.sessionHistory.slice(0, 20);
      }
      if (result.detectedObjects.length > 0) {
        const memLine = `${new Date().toLocaleTimeString()}: ${result.detectedObjects.join(', ')}`;
        this.visualMemory.unshift(memLine);
        if (this.visualMemory.length > 15) this.visualMemory = this.visualMemory.slice(0, 15);
      }
      return result;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      return null;
    } finally {
      this.analyzing = false;
      this.onUpdate?.();
    }
  }

  async setContinuousVision(
    enabled: boolean,
    onResult?: (res: VisionAnalysisResult) => void
  ): Promise<void> {
    if (!enabled) {
      this.continuous = false;
      if (this.continuousTimer) {
        window.clearInterval(this.continuousTimer);
        this.continuousTimer = null;
      }
      this.onUpdate?.();
      return;
    }

    if (!this.active) {
      const ok = await this.startCamera();
      if (!ok) return;
    }

    this.continuous = true;
    this.onUpdate?.();

    const tick = async () => {
      if (!this.continuous || !this.active || this.paused) return;
      const res = await this.analyzeCurrentFrame(
        'Continuous scene check: what objects, people, text, or direction/movement changes are visible in this frame?',
        'camera_continuous'
      );
      if (res && onResult) onResult(res);
    };

    void tick();
    if (this.continuousTimer) window.clearInterval(this.continuousTimer);
    this.continuousTimer = window.setInterval(() => void tick(), 4500);
  }

  stopCamera(notify = true): void {
    this.continuous = false;
    if (this.continuousTimer) {
      window.clearInterval(this.continuousTimer);
      this.continuousTimer = null;
    }
    if (this.timerTick) {
      window.clearInterval(this.timerTick);
      this.timerTick = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.active = false;
    this.paused = false;
    this.flashEnabled = false;
    if (notify) this.onUpdate?.();
  }
}
