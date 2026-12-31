const WAKE_WORD_PATTERN = /\b(?:hey\s+)?(?:jebra|jebr[ae]|zeebra|zyvra)\b|जेब्रा|जेबरा/i;

/**
 * Module 3: Speech To Text Module
 * Converts spoken Hindi/English/Hinglish voice into text commands and provides
 * opt-in visible Wake Word detection ("Hey JEBRA" / "JEBRA").
 */
export class SpeechToTextModule {
  private recognition: SpeechRecognition | null = null;
  private wakeRecognition: SpeechRecognition | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private listening = false;
  private wakeListening = false;

  get isListening(): boolean {
    return this.listening;
  }

  get isWakeWordActive(): boolean {
    return this.wakeListening;
  }

  isWebSpeechSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)
    );
  }

  isMediaRecorderSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined'
    );
  }

  private createRecognitionInstance(): SpeechRecognition | null {
    if (!this.isWebSpeechSupported()) return null;
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: typeof SpeechRecognition;
          webkitSpeechRecognition?: typeof SpeechRecognition;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: typeof SpeechRecognition })
        .webkitSpeechRecognition;
    return SpeechRec ? new SpeechRec() : null;
  }

  startDictation(callbacks: {
    lang?: string;
    onInterim: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }): boolean {
    const recognition = this.createRecognitionInstance();
    if (!recognition) {
      if (this.isMediaRecorderSupported()) {
        void this.startRecorderFallback(callbacks);
        return true;
      }
      callbacks.onError(
        'इस ब्राउज़र में माइक/स्पीच कैप्चर उपलब्ध नहीं है — नीचे टाइप करें या सपोर्टेड Android/Chrome ब्राउज़र खोलें।'
      );
      return false;
    }

    this.stop();
    recognition.lang = callbacks.lang ?? 'hi-IN';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      if (interim) callbacks.onInterim(interim.trim());
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      this.listening = false;
      this.recognition = null;
      const friendly =
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? 'माइक्रोफोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग में Microphone Allow करें।'
          : event.error === 'no-speech'
            ? 'कोई आवाज सुनाई नहीं दी। कृपया फिर से बोलें।'
            : `Voice capture error: ${event.error}`;
      callbacks.onError(friendly);
    };

    recognition.onend = () => {
      this.listening = false;
      this.recognition = null;
      if (finalTranscript.trim()) {
        callbacks.onFinal(finalTranscript.trim());
      }
      callbacks.onEnd();
    };

    this.recognition = recognition;
    this.listening = true;
    try {
      recognition.start();
      return true;
    } catch (err) {
      this.listening = false;
      this.recognition = null;
      callbacks.onError(
        err instanceof Error
          ? `माइक्रोफोन शुरू नहीं हो सका: ${err.message}`
          : 'माइक्रोफोन शुरू नहीं हो सका।'
      );
      return false;
    }
  }

  private async startRecorderFallback(callbacks: {
    onInterim: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }): Promise<void> {
    this.stop();
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType
        ? new MediaRecorder(this.mediaStream, { mimeType })
        : new MediaRecorder(this.mediaStream);
      const chunks: BlobPart[] = [];
      this.mediaRecorder = recorder;
      this.listening = true;
      callbacks.onInterim('बोलिए — रिकॉर्डिंग चालू है (दोबारा दबाकर भेजें)...');

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        this.listening = false;
        this.cleanupFallbackMedia();
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 256) {
            callbacks.onError('कोई आवाज रिकॉर्ड नहीं हुई — कृपया थोड़ा स्पष्ट बोलें।');
            callbacks.onEnd();
            return;
          }
          callbacks.onInterim('आवाज को टेक्स्ट में बदला जा रहा है...');
          const transcript = await this.transcribeAudioBlob(blob);
          if (transcript.trim()) {
            callbacks.onFinal(transcript.trim());
          } else {
            callbacks.onError('आवाज स्पष्ट नहीं थी — कृपया दोबारा बोलें।');
          }
        } catch (err) {
          callbacks.onError(
            err instanceof Error ? err.message : 'आवाज ट्रांसक्रिप्शन में समस्या आई।'
          );
        } finally {
          callbacks.onEnd();
        }
      };

      recorder.start();
      this.fallbackTimer = setTimeout(() => {
        if (this.mediaRecorder?.state === 'recording') {
          this.mediaRecorder.stop();
        }
      }, 9000);
    } catch (err) {
      this.listening = false;
      this.cleanupFallbackMedia();
      callbacks.onError(
        err instanceof Error
          ? `माइक्रोफोन एक्सेस नहीं मिला: ${err.message}`
          : 'माइक्रोफोन एक्सेस उपलब्ध नहीं है।'
      );
      callbacks.onEnd();
    }
  }

  private cleanupFallbackMedia(): void {
    if (this.fallbackTimer !== null) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    this.mediaRecorder = null;
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
  }

  startWakeWordListener(callbacks: {
    lang?: string;
    onWakeDetected: (trailingCommand?: string) => void;
    onError?: (message: string) => void;
  }): boolean {
    const recognition = this.createRecognitionInstance();
    if (!recognition) {
      callbacks.onError?.(
        'Wake word ("Hey JEBRA") इस ब्राउज़र के Web Speech API पर निर्भर है — Mic बटन से बोलें या टाइप करें।'
      );
      return false;
    }

    this.stopWakeWord();
    recognition.lang = callbacks.lang ?? 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0].transcript.trim();
        if (WAKE_WORD_PATTERN.test(transcript) && result.isFinal) {
          const cleaned = transcript.replace(WAKE_WORD_PATTERN, '').replace(/^[,.\s]+/, '').trim();
          callbacks.onWakeDetected(cleaned || undefined);
        }
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.wakeListening = false;
        callbacks.onError?.(`Wake word mic permission denied (${event.error}).`);
      }
    };

    recognition.onend = () => {
      if (this.wakeListening) {
        try {
          recognition.start();
        } catch {
          this.wakeListening = false;
        }
      }
    };

    this.wakeRecognition = recognition;
    this.wakeListening = true;
    try {
      recognition.start();
      return true;
    } catch {
      this.wakeListening = false;
      this.wakeRecognition = null;
      return false;
    }
  }

  stopWakeWord(): void {
    this.wakeListening = false;
    try {
      this.wakeRecognition?.stop();
    } catch {
      // Ignore
    }
    this.wakeRecognition = null;
  }

  async transcribeAudioBlob(blob: Blob): Promise<string> {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const audioBase64 = btoa(binary);

    const response = await fetch('/api/jebra/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64,
        mimeType: blob.type || 'audio/webm',
      }),
    });

    const data = (await response.json()) as { transcript?: string; error?: string };
    if (!response.ok) {
      throw new Error(data.error || 'Audio transcription failed');
    }
    return data.transcript || '';
  }

  stop(): void {
    this.listening = false;
    try {
      this.recognition?.stop();
    } catch {
      // Ignore already stopped recognition
    }
    this.recognition = null;
    if (this.mediaRecorder?.state === 'recording') {
      try {
        this.mediaRecorder.stop();
      } catch {
        this.cleanupFallbackMedia();
      }
    } else {
      this.cleanupFallbackMedia();
    }
  }
}
