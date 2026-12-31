import { computeAudioFeatures } from 'xrblocks/addons/lipsync/computeAudioFeatures.js';
import { FormantVisemeMapper } from 'xrblocks/addons/lipsync/FormantVisemeMapper.js';
import { ZERO_VISEME, type VisemeWeights } from 'xrblocks/addons/lipsync/BlendshapeReducer.js';

export interface VisemeSample {
  visemes: VisemeWeights;
  rms: number;
  boundaryPulse: number;
}

/**
 * Computes real-time formant visemes (aa, ee, oo, oh, jawOpen, consonant)
 * from a Web Audio AnalyserNode, plus clean syllable boundary decay when using
 * browser SpeechSynthesis fallback (never animates when silent).
 */
export class AudioVisemeAnalyzer {
  private readonly mapper = new FormantVisemeMapper({
    vowelTau: 0.065,
    consonantTau: 0.045,
  });
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private timeData: Uint8Array<ArrayBuffer> | null = null;
  private boundaryPulse = 0;

  triggerBoundary(intensity = 0.72): void {
    this.boundaryPulse = Math.max(this.boundaryPulse, Math.min(1, intensity));
  }

  sampleAnalyser(
    analyser: AnalyserNode | null,
    sampleRate: number,
    dt: number,
    isActivelySpeaking: boolean
  ): VisemeSample {
    const safeDt = Math.max(0.001, Math.min(0.1, dt));
    this.boundaryPulse = Math.max(0, this.boundaryPulse - safeDt * 4.5);

    if (!isActivelySpeaking) {
      this.mapper.reset();
      this.boundaryPulse = 0;
      return {
        visemes: ZERO_VISEME,
        rms: 0,
        boundaryPulse: 0,
      };
    }

    if (!analyser) {
      return {
        visemes: ZERO_VISEME,
        rms: this.boundaryPulse * 0.6,
        boundaryPulse: this.boundaryPulse,
      };
    }

    if (!this.freqData || this.freqData.length !== analyser.frequencyBinCount) {
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }
    if (!this.timeData || this.timeData.length !== analyser.fftSize) {
      this.timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    }

    analyser.getByteFrequencyData(this.freqData);
    analyser.getByteTimeDomainData(this.timeData);

    const features = computeAudioFeatures(
      { freqData: this.freqData, timeData: this.timeData },
      sampleRate || 24000
    );
    const visemes = this.mapper.update(features, safeDt);

    return {
      visemes,
      rms: Math.min(1, features.rms * 3.8),
      boundaryPulse: this.boundaryPulse,
    };
  }

  reset(): void {
    this.mapper.reset();
    this.boundaryPulse = 0;
  }
}
