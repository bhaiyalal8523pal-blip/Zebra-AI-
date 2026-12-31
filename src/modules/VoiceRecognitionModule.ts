import { AudioVisemeAnalyzer, type VisemeSample } from './AudioVisemeAnalyzer';

export interface LiveVoiceCallbacks {
  onStatus: (status: 'connecting' | 'connected' | 'disconnected' | 'error', detail?: string) => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string, isDemoMode?: boolean) => void;
  onTurnComplete: () => void;
  onAmplitude: (level: number) => void;
}

/**
 * Module 2: Voice Recognition Module
 * Captures user voice from microphone, monitors amplitude, and streams 16kHz PCM
 * audio to Gemini Live (/ws/live) with 24kHz gapless audio playback and output viseme analysis.
 * Supports Demo Mode over /ws/live even when GEMINI_API_KEY or mic hardware is unavailable.
 */
export class VoiceRecognitionModule {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private nextPlaybackTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private running = false;
  private demoSession = false;
  private readonly visemeAnalyzer = new AudioVisemeAnalyzer();

  private handshakeTimer: ReturnType<typeof setTimeout> | null = null;

  get isRunning(): boolean {
    return this.running;
  }

  get isDemoSession(): boolean {
    return this.demoSession;
  }

  sendTextTurn(text: string): boolean {
    const clean = text.trim();
    if (!clean || !this.running || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify({ text: clean }));
    return true;
  }

  async startLiveVoice(
    callbacks: LiveVoiceCallbacks & { voiceName?: string; languageMode?: string; demoMode?: boolean }
  ): Promise<void> {
    if (this.running) return;
    const preferDemo = Boolean(callbacks.demoMode);

    if (!preferDemo && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)) {
      callbacks.onStatus('error', 'इस डिवाइस/ब्राउज़र में Microphone API उपलब्ध नहीं है।');
      return;
    }

    callbacks.onStatus(
      'connecting',
      preferDemo ? 'Demo Live Voice कनेक्ट हो रहा है...' : 'माइक और लाइव वॉइस कनेक्ट हो रहा है...'
    );

    try {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (micErr) {
          if (!preferDemo) throw micErr;
          this.micStream = null;
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        voice: callbacks.voiceName || 'Kore',
        lang: callbacks.languageMode || 'bilingual',
        demoMode: preferDemo ? 'true' : 'false',
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${qs.toString()}`);
      this.ws = ws;

      if (this.micStream) {
        this.inputCtx = new AudioContext({ sampleRate: 16000 });
        await (this.inputCtx.state === 'suspended' ? this.inputCtx.resume() : Promise.resolve());
      }
      if (!preferDemo) {
        this.outputCtx = new AudioContext({ sampleRate: 24000 });
        this.outputAnalyser = this.outputCtx.createAnalyser();
        this.outputAnalyser.fftSize = 1024;
        this.outputAnalyser.smoothingTimeConstant = 0.65;
        this.outputAnalyser.connect(this.outputCtx.destination);
        await (this.outputCtx.state === 'suspended' ? this.outputCtx.resume() : Promise.resolve());
        this.nextPlaybackTime = this.outputCtx.currentTime;
      }

      this.handshakeTimer = setTimeout(() => {
        if (!this.running) {
          callbacks.onStatus(
            'error',
            'Live Voice कनेक्शन समय समाप्त (Timeout) — कृपया दोबारा कोशिश करें।'
          );
          this.stop();
        }
      }, 12000);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            ready?: boolean;
            demoMode?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            error?: string;
          };

          if (msg.ready) {
            if (this.handshakeTimer !== null) {
              clearTimeout(this.handshakeTimer);
              this.handshakeTimer = null;
            }
            this.running = true;
            this.demoSession = Boolean(msg.demoMode);
            if (this.micStream) {
              this.beginMicStreaming(callbacks);
            }
            callbacks.onStatus(
              'connected',
              msg.demoMode
                ? 'Demo Live Voice सक्रिय है (मुफ़्त स्थानीय संभाषण मोड — नीचे टाइप करके या माइक से बात करें)।'
                : 'सुन रहा हूँ — हिंदी, Hinglish या English में बोलें'
            );
          }
          if (msg.inputTranscript) callbacks.onInputTranscript(msg.inputTranscript);
          if (msg.outputTranscript) callbacks.onOutputTranscript(msg.outputTranscript, Boolean(msg.demoMode));
          if (msg.audio) this.enqueuePcm24k(msg.audio, callbacks);
          if (msg.interrupted) this.stopPlayback();
          if (msg.turnComplete) callbacks.onTurnComplete();
          if (msg.error) {
            callbacks.onStatus('error', msg.error);
            this.stop();
          }
        } catch {
          // Ignore invalid socket JSON
        }
      };

      ws.onerror = () => {
        callbacks.onStatus('error', 'Live Voice WebSocket कनेक्शन विफल हुआ।');
        this.stop();
      };

      ws.onclose = () => {
        const wasRunning = this.running;
        this.cleanup();
        if (wasRunning) {
          callbacks.onStatus('disconnected', 'लाइव वॉइस सत्र समाप्त हुआ।');
        }
      };
    } catch (error) {
      this.cleanup();
      callbacks.onStatus(
        'error',
        error instanceof Error ? `माइक्रोफोन शुरू नहीं हो सका: ${error.message}` : 'Could not start microphone.'
      );
    }
  }

  private beginMicStreaming(callbacks: LiveVoiceCallbacks): void {
    if (!this.inputCtx || !this.micStream) return;
    this.sourceNode = this.inputCtx.createMediaStreamSource(this.micStream);
    this.processor = this.inputCtx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (event) => {
      if (!this.running || this.ws?.readyState !== WebSocket.OPEN) return;
      const samples = event.inputBuffer.getChannelData(0);

      let sumSq = 0;
      const int16 = new Int16Array(samples.length);
      for (let i = 0; i < samples.length; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        sumSq += s * s;
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      const rms = Math.min(1, Math.sqrt(sumSq / samples.length) * 4);
      callbacks.onAmplitude(rms);

      const bytes = new Uint8Array(int16.buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      this.ws.send(JSON.stringify({ audio: btoa(binary) }));
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.inputCtx.destination);
  }

  private enqueuePcm24k(base64Pcm: string, callbacks: LiveVoiceCallbacks): void {
    if (!this.outputCtx) return;
    const raw = atob(base64Pcm);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    let peak = 0;
    for (let i = 0; i < int16.length; i++) {
      const val = int16[i] / 32768;
      float32[i] = val;
      if (Math.abs(val) > peak) peak = Math.abs(val);
    }
    callbacks.onAmplitude(Math.min(1, peak * 1.4));

    const audioBuffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);
    const source = this.outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    if (this.outputAnalyser) {
      source.connect(this.outputAnalyser);
    } else {
      source.connect(this.outputCtx.destination);
    }

    const now = this.outputCtx.currentTime;
    if (this.nextPlaybackTime < now) {
      this.nextPlaybackTime = now;
    }
    source.start(this.nextPlaybackTime);
    this.nextPlaybackTime += audioBuffer.duration;
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };
  }

  sampleOutputVisemes(dt: number): VisemeSample | null {
    if (!this.running || this.activeSources.size === 0 || !this.outputAnalyser) {
      return null;
    }
    return this.visemeAnalyzer.sampleAnalyser(
      this.outputAnalyser,
      this.outputCtx?.sampleRate ?? 24000,
      dt,
      true
    );
  }

  private stopPlayback(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore stopped source
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextPlaybackTime = this.outputCtx.currentTime;
    }
  }

  stop(): void {
    try {
      this.ws?.close();
    } catch {
      // Ignore close error
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.handshakeTimer !== null) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
    this.running = false;
    this.demoSession = false;
    this.stopPlayback();
    this.processor?.disconnect();
    this.sourceNode?.disconnect();
    this.processor = null;
    this.sourceNode = null;
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }
    this.visemeAnalyzer.reset();
    try {
      this.outputAnalyser?.disconnect();
    } catch {
      // Ignore disconnect error
    }
    this.outputAnalyser = null;
    void this.inputCtx?.close();
    void this.outputCtx?.close();
    this.inputCtx = null;
    this.outputCtx = null;
    this.ws = null;
  }
}
