import type { MusicStepTrack } from '../types';

export interface AudioEditSettings {
  bpm: number;
  trimStartPct: number;
  trimEndPct: number;
  gain: number;
  fadeInSec: number;
  fadeOutSec: number;
  lowpassHz: number;
}

const DEFAULT_TRACKS: MusicStepTrack[] = [
  {
    id: 'kick',
    label: 'Kick',
    steps: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
  },
  {
    id: 'snare',
    label: 'Snare',
    steps: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
  },
  {
    id: 'hihat',
    label: 'Hi-Hat',
    steps: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, true],
  },
  {
    id: 'bass',
    label: 'Bass',
    steps: [true, false, false, true, false, false, true, false, true, false, false, true, false, true, false, false],
  },
  {
    id: 'synth',
    label: 'Synth',
    steps: [true, false, true, false, false, true, false, false, true, false, true, false, false, false, true, false],
  },
];

/**
 * Pure PCM 16-bit mono/stereo WAV encoder so exported sequencer beats, SFX, and trimmed audio
 * download as genuine playable .wav files even headless/offline.
 */
export function encodeWavPcm16(samples: Float32Array, sampleRate = 24000): Uint8Array {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  return new Uint8Array(buffer);
}

/**
 * Synthesizes one full 16-step bar from tracks purely into Float32Array PCM samples.
 */
export function synthesizePatternSamples(
  tracks: MusicStepTrack[],
  bpm: number,
  sampleRate = 24000,
  settings?: Partial<AudioEditSettings>
): Float32Array {
  const safeBpm = Math.max(60, Math.min(180, bpm));
  const stepDur = 60 / safeBpm / 4; // 16th note
  const totalSec = stepDur * 16;
  const rawSamples = new Float32Array(Math.floor(totalSec * sampleRate));

  const bassFreqs = [65.41, 65.41, 77.78, 87.31, 98.0, 87.31, 77.78, 65.41];
  const synthFreqs = [261.63, 311.13, 392.0, 523.25, 466.16, 392.0, 311.13, 392.0];

  for (let step = 0; step < 16; step++) {
    const startIdx = Math.floor(step * stepDur * sampleRate);
    const active = new Set(tracks.filter((t) => t.steps[step]).map((t) => t.id));
    if (active.size === 0) continue;

    const noteSamples = Math.floor(stepDur * 1.45 * sampleRate);
    for (let i = 0; i < noteSamples; i++) {
      const idx = startIdx + i;
      if (idx >= rawSamples.length) break;
      const t = i / sampleRate;
      let mix = 0;

      if (active.has('kick') && t < 0.18) {
        const freq = 140 * Math.exp(-t * 24) + 46;
        mix += Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 14) * 0.55;
      }
      if (active.has('snare') && t < 0.14) {
        const noise = Math.sin(i * 12.9898) * 43758.5453;
        const white = (noise - Math.floor(noise)) * 2 - 1;
        mix += (white * 0.6 + Math.sin(2 * Math.PI * 190 * t) * 0.4) * Math.exp(-t * 22) * 0.35;
      }
      if (active.has('hihat') && t < 0.055) {
        const noise = Math.sin(i * 78.233) * 19341.12;
        const white = (noise - Math.floor(noise)) * 2 - 1;
        mix += white * Math.exp(-t * 55) * 0.18;
      }
      if (active.has('bass')) {
        const f = bassFreqs[step % bassFreqs.length];
        mix += Math.tanh(Math.sin(2 * Math.PI * f * t) * 1.8) * Math.exp(-t * 6) * 0.34;
      }
      if (active.has('synth')) {
        const f = synthFreqs[step % synthFreqs.length];
        mix +=
          (Math.sin(2 * Math.PI * f * t) * 0.65 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.25) *
          Math.exp(-t * 7) *
          0.26;
      }

      rawSamples[idx] = Math.max(-0.98, Math.min(0.98, rawSamples[idx] + mix));
    }
  }

  return applyAudioProcessing(rawSamples, sampleRate, settings);
}

export function applyAudioProcessing(
  input: Float32Array,
  sampleRate: number,
  settings?: Partial<AudioEditSettings>
): Float32Array {
  const startPct = Math.max(0, Math.min(90, settings?.trimStartPct ?? 0)) / 100;
  const endPct = Math.max(startPct + 0.05, Math.min(1, (settings?.trimEndPct ?? 100) / 100));
  const startSample = Math.floor(input.length * startPct);
  const endSample = Math.max(startSample + 1, Math.floor(input.length * endPct));
  const out = new Float32Array(endSample - startSample);

  const gain = Math.max(0.1, Math.min(2.0, settings?.gain ?? 1.0));
  const fadeInSamples = Math.floor((settings?.fadeInSec ?? 0.02) * sampleRate);
  const fadeOutSamples = Math.floor((settings?.fadeOutSec ?? 0.05) * sampleRate);

  // Simple 1-pole lowpass filter
  const cutoff = Math.max(400, Math.min(sampleRate * 0.45, settings?.lowpassHz ?? 9000));
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / sampleRate;
  const alpha = dt / (rc + dt);
  let prev = 0;

  for (let i = 0; i < out.length; i++) {
    let val = input[startSample + i] * gain;
    prev = prev + alpha * (val - prev);
    val = prev;

    if (fadeInSamples > 0 && i < fadeInSamples) {
      val *= i / fadeInSamples;
    }
    const rem = out.length - 1 - i;
    if (fadeOutSamples > 0 && rem < fadeOutSamples) {
      val *= Math.max(0, rem / fadeOutSamples);
    }
    out[i] = Math.max(-0.98, Math.min(0.98, val));
  }
  return out;
}

/**
 * JEBRA AI Music & Audio Studio Module
 * Interactive 16-step beat/synth sequencer, SFX pads, audio trim/filter WAV editor,
 * microphone voice recorder, and .wav export.
 */
export class MusicStudioModule {
  private tracks: MusicStepTrack[] = DEFAULT_TRACKS.map((t) => ({
    ...t,
    steps: [...t.steps],
  }));
  private settings: AudioEditSettings = {
    bpm: 118,
    trimStartPct: 0,
    trimEndPct: 100,
    gain: 1.0,
    fadeInSec: 0.02,
    fadeOutSec: 0.08,
    lowpassHz: 9500,
  };
  private playing = false;
  private currentStep = -1;
  private recordingMic = false;
  private lastExportUrl: string | null = null;
  private lastExportTitle = 'jebra-beat.wav';
  private loadedBuffer: Float32Array | null = null;
  private loadedSampleRate = 24000;
  private lastError = '';

  private audioCtx: AudioContext | null = null;
  private stepTimer: ReturnType<typeof setInterval> | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private micStream: MediaStream | null = null;
  private onUpdate?: () => void;

  setChangeListener(listener: () => void): void {
    this.onUpdate = listener;
  }

  getState() {
    return {
      tracks: this.tracks.map((t) => ({ ...t, steps: [...t.steps] })),
      settings: { ...this.settings },
      playing: this.playing,
      currentStep: this.currentStep,
      recordingMic: this.recordingMic,
      lastExportUrl: this.lastExportUrl,
      lastExportTitle: this.lastExportTitle,
      hasLoadedAudio: Boolean(this.loadedBuffer),
      lastError: this.lastError,
    };
  }

  toggleStep(trackId: MusicStepTrack['id'], stepIndex: number): void {
    const tr = this.tracks.find((t) => t.id === trackId);
    if (!tr || stepIndex < 0 || stepIndex >= tr.steps.length) return;
    tr.steps[stepIndex] = !tr.steps[stepIndex];
    this.onUpdate?.();
  }

  updateSettings(patch: Partial<AudioEditSettings>): void {
    const prevBpm = this.settings.bpm;
    this.settings = { ...this.settings, ...patch };
    if (this.playing && patch.bpm && patch.bpm !== prevBpm) {
      this.stopSequencer();
      this.startSequencer();
    } else {
      this.onUpdate?.();
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  triggerSfx(effect: 'laser' | 'chime' | 'bass_drop' | 'cyber_ui'): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (effect === 'laser') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (effect === 'chime') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.46);
    } else if (effect === 'bass_drop') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.42);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.start(now);
      osc.stop(now + 0.45);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(660, now + 0.05);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  startSequencer(): void {
    if (this.playing) return;
    this.ensureAudioContext();
    this.playing = true;
    const stepMs = Math.round((60 / Math.max(60, this.settings.bpm) / 4) * 1000);
    this.stepTimer = setInterval(() => {
      this.currentStep = (this.currentStep + 1) % 16;
      this.playStepAudio(this.currentStep);
      this.onUpdate?.();
    }, stepMs);
    this.onUpdate?.();
  }

  stopSequencer(): void {
    this.playing = false;
    this.currentStep = -1;
    if (this.stepTimer !== null) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    this.onUpdate?.();
  }

  private playStepAudio(step: number): void {
    const ctx = this.audioCtx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.05, this.settings.gain * 0.22));

    for (const tr of this.tracks) {
      if (!tr.steps[step]) continue;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (tr.id === 'kick') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.11);
        gain.gain.setValueAtTime(vol * 1.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (tr.id === 'snare') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.08);
        gain.gain.setValueAtTime(vol * 0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (tr.id === 'hihat') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(1200 + (step % 2) * 300, now);
        gain.gain.setValueAtTime(vol * 0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (tr.id === 'bass') {
        osc.type = 'sawtooth';
        const bassScale = [65.41, 77.78, 87.31, 98.0];
        osc.frequency.setValueAtTime(bassScale[step % bassScale.length], now);
        gain.gain.setValueAtTime(vol * 0.65, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
      } else {
        osc.type = 'sine';
        const leadScale = [261.63, 311.13, 392.0, 523.25];
        osc.frequency.setValueAtTime(leadScale[step % leadScale.length], now);
        gain.gain.setValueAtTime(vol * 0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
      }
    }
  }

  async loadAudioFile(file: File): Promise<boolean> {
    this.lastError = '';
    const ctx = this.ensureAudioContext();
    if (!ctx) {
      this.lastError = 'Web Audio API is unavailable in this environment.';
      this.onUpdate?.();
      return false;
    }
    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      this.loadedBuffer = new Float32Array(decoded.getChannelData(0));
      this.loadedSampleRate = decoded.sampleRate || 24000;
      this.lastExportTitle = file.name.replace(/\.[^.]+$/, '') + '-edited.wav';
      this.onUpdate?.();
      return true;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Failed to decode audio file.';
      this.onUpdate?.();
      return false;
    }
  }

  async toggleMicRecording(): Promise<void> {
    if (this.recordingMic) {
      this.mediaRecorder?.stop();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.lastError = 'Microphone recording is not supported in this browser context.';
      this.onUpdate?.();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.micStream = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        this.recordingMic = false;
        this.micStream?.getTracks().forEach((t) => t.stop());
        this.micStream = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        this.lastExportUrl = URL.createObjectURL(blob);
        this.lastExportTitle = `jebra-voice-take-${Date.now()}.webm`;
        this.onUpdate?.();
      };
      this.mediaRecorder = recorder;
      this.recordingMic = true;
      this.lastError = '';
      recorder.start();
      this.onUpdate?.();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Microphone access denied.';
      this.recordingMic = false;
      this.onUpdate?.();
    }
  }

  exportWav(useLoadedAudio = false): { url: string; fileName: string; byteLength: number } {
    const samples =
      useLoadedAudio && this.loadedBuffer
        ? applyAudioProcessing(this.loadedBuffer, this.loadedSampleRate, this.settings)
        : synthesizePatternSamples(this.tracks, this.settings.bpm, 24000, this.settings);
    const rate = useLoadedAudio && this.loadedBuffer ? this.loadedSampleRate : 24000;
    const wavBytes = encodeWavPcm16(samples, rate);
    const fileName = useLoadedAudio && this.loadedBuffer ? this.lastExportTitle : `jebra-beat-${this.settings.bpm}bpm.wav`;

    let url = '';
    if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      url = URL.createObjectURL(new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }));
    } else {
      let binary = '';
      for (let i = 0; i < wavBytes.length; i++) binary += String.fromCharCode(wavBytes[i]);
      url = `data:audio/wav;base64,${btoa(binary)}`;
    }
    this.lastExportUrl = url;
    this.lastExportTitle = fileName;
    this.onUpdate?.();
    return { url, fileName, byteLength: wavBytes.length };
  }

  dispose(): void {
    this.stopSequencer();
    if (this.recordingMic) {
      try {
        this.mediaRecorder?.stop();
      } catch {
        // ignore
      }
    }
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
  }
}
