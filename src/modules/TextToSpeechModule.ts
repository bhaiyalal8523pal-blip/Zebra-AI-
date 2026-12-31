import { DEFAULT_VOICE_SETTINGS } from '../constants';
import type { VoiceSettings } from '../types';
import { AudioVisemeAnalyzer, type VisemeSample } from './AudioVisemeAnalyzer';

/**
 * Module 4: Text To Speech Module
 * Speaks responses in natural Hindi, English, or Hinglish voice via Gemini TTS
 * with Male/Female voice selection, speed, pitch, volume, real-time AudioContext
 * formant analysis for 3D avatar lip sync, and interruption stop.
 */
export class TextToSpeechModule {
  private currentAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private bufferSource: AudioBufferSourceNode | null = null;
  private readonly visemeAnalyzer = new AudioVisemeAnalyzer();

  private speaking = false;
  private usingWebSpeech = false;
  private demoModePreferred = false;
  enabled = true;
  settings: VoiceSettings = { ...DEFAULT_VOICE_SETTINGS };

  private activeResolve: (() => void) | null = null;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;

  setDemoModePreferred(enabled: boolean): void {
    this.demoModePreferred = Boolean(enabled);
  }

  get isSpeaking(): boolean {
    return this.speaking;
  }

  sampleLiveVisemes(dt: number): VisemeSample {
    const activelySpeaking = this.speaking && (!this.usingWebSpeech || typeof window === 'undefined' || !window.speechSynthesis?.paused);
    return this.visemeAnalyzer.sampleAnalyser(
      this.analyserNode,
      this.audioCtx?.sampleRate ?? 24000,
      dt,
      activelySpeaking
    );
  }

  updateSettings(patch: Partial<VoiceSettings>): void {
    this.settings = { ...this.settings, ...patch };
    const vol = Math.max(0, Math.min(1, this.settings.volume));
    const rate = Math.max(0.7, Math.min(1.4, this.settings.speed));
    if (this.currentAudio) {
      this.currentAudio.volume = vol;
      this.currentAudio.playbackRate = rate;
    }
    if (this.gainNode) {
      this.gainNode.gain.value = vol;
    }
    if (this.bufferSource) {
      this.bufferSource.playbackRate.value = rate;
    }
  }

  async speak(
    text: string,
    options?: { onStart?: () => void; onEnd?: () => void }
  ): Promise<void> {
    if (!this.enabled || !text.trim()) return;
    this.stop();

    this.speaking = true;
    this.usingWebSpeech = false;
    this.visemeAnalyzer.reset();
    options?.onStart?.();

    if (!this.demoModePreferred) {
      try {
        const response = await fetch('/api/jebra/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: text.slice(0, 900),
            voiceName: this.settings.voiceName,
            languageMode: this.settings.languageMode,
            speed: this.settings.speed,
          }),
        });

        if (response.ok) {
          const data = (await response.json()) as { audioBase64?: string };
          if (data.audioBase64 && this.speaking) {
            await this.playWavBase64(data.audioBase64, text.length);
            this.speaking = false;
            this.visemeAnalyzer.reset();
            options?.onEnd?.();
            return;
          }
        }
      } catch {
        // Fall back to Web Speech Synthesis below if server TTS is unreachable
      }
    }

    if (this.speaking) {
      await this.speakWithWebSpeech(text);
    }
    this.speaking = false;
    this.usingWebSpeech = false;
    this.visemeAnalyzer.reset();
    options?.onEnd?.();
  }

  private clearActiveTimer(): void {
    if (this.activeTimer !== null) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    this.activeResolve = null;
  }

  private async playWavWithWebAudio(base64Audio: string, textLength: number): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }

      const raw = atob(base64Audio);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
      }

      const decoded = await this.audioCtx.decodeAudioData(bytes.buffer.slice(0));
      if (!this.speaking) return true;

      return await new Promise<boolean>((resolve) => {
        if (!this.audioCtx) {
          resolve(false);
          return;
        }
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          this.clearActiveTimer();
          try {
            this.bufferSource?.disconnect();
            this.analyserNode?.disconnect();
            this.gainNode?.disconnect();
          } catch {
            // ignore disconnect error
          }
          this.bufferSource = null;
          this.analyserNode = null;
          this.gainNode = null;
          resolve(true);
        };
        this.activeResolve = finish;

        const rate = Math.max(0.7, Math.min(1.4, this.settings.speed));
        const expectedMs = Math.ceil((decoded.duration / rate) * 1000) + 1800;
        const maxMs = Math.min(45000, Math.max(4000, expectedMs, textLength * 130));
        this.activeTimer = setTimeout(finish, maxMs);

        const source = this.audioCtx.createBufferSource();
        source.buffer = decoded;
        source.playbackRate.value = rate;

        const analyser = this.audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.68;

        const gain = this.audioCtx.createGain();
        gain.gain.value = Math.max(0, Math.min(1, this.settings.volume));

        source.connect(analyser);
        analyser.connect(gain);
        gain.connect(this.audioCtx.destination);

        this.bufferSource = source;
        this.analyserNode = analyser;
        this.gainNode = gain;

        source.onended = finish;
        source.start(0);
      });
    } catch {
      return false;
    }
  }

  private async playWavBase64(base64Audio: string, textLength: number): Promise<void> {
    const playedViaWebAudio = await this.playWavWithWebAudio(base64Audio, textLength);
    if (playedViaWebAudio || !this.speaking) return;

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.clearActiveTimer();
        this.currentAudio = null;
        resolve();
      };
      this.activeResolve = finish;

      const maxMs = Math.min(35000, Math.max(6000, textLength * 130));
      this.activeTimer = setTimeout(finish, maxMs);

      try {
        const audio = new Audio(`data:audio/wav;base64,${base64Audio}`);
        audio.volume = Math.max(0, Math.min(1, this.settings.volume));
        audio.playbackRate = Math.max(0.7, Math.min(1.4, this.settings.speed));
        this.currentAudio = audio;
        audio.onloadedmetadata = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            const expectedMs = Math.ceil((audio.duration / audio.playbackRate) * 1000) + 2500;
            if (this.activeTimer !== null) {
              clearTimeout(this.activeTimer);
              this.activeTimer = setTimeout(finish, Math.min(45000, expectedMs));
            }
          }
        };
        audio.onended = finish;
        audio.onerror = finish;
        void audio.play().catch(finish);
      } catch {
        finish();
      }
    });
  }

  private speakWithWebSpeech(text: string): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }

      this.usingWebSpeech = true;
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.usingWebSpeech = false;
        this.clearActiveTimer();
        resolve();
      };
      this.activeResolve = finish;

      const maxMs = Math.min(25000, Math.max(4000, text.length * 120));
      this.activeTimer = setTimeout(finish, maxMs);

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text.slice(0, 500));
        utterance.lang =
          this.settings.languageMode === 'english'
            ? 'en-IN'
            : /[\u0900-\u097F]/.test(text)
              ? 'hi-IN'
              : 'en-IN';
        utterance.rate = Math.max(0.7, Math.min(1.5, this.settings.speed));
        utterance.pitch = Math.max(0.6, Math.min(1.5, this.settings.pitch));
        utterance.volume = Math.max(0, Math.min(1, this.settings.volume));
        utterance.onboundary = () => {
          if (this.speaking) {
            this.visemeAnalyzer.triggerBoundary(0.78);
          }
        };
        utterance.onstart = () => {
          if (this.speaking) {
            this.visemeAnalyzer.triggerBoundary(0.65);
          }
        };
        utterance.onend = finish;
        utterance.onerror = finish;
        window.speechSynthesis.speak(utterance);
      } catch {
        finish();
      }
    });
  }

  stop(): void {
    this.speaking = false;
    this.usingWebSpeech = false;
    this.visemeAnalyzer.reset();
    if (this.bufferSource) {
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // Ignore already stopped source
      }
      this.bufferSource = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    this.activeResolve?.();
    this.clearActiveTimer();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }
}
