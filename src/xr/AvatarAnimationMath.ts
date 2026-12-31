import type { VisemeWeights } from 'xrblocks/addons/lipsync/BlendshapeReducer.js';
import type { AgentState } from '../types';

export interface LipRigTargets {
  jawDrop: number;
  mouthOpen: number;
  mouthWidth: number;
  lipPucker: number;
  smileAmount: number;
}

export interface ExpressionRigTargets {
  smile: number;
  browLift: number;
  browFurrow: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  eyeLookX: number;
  eyeLookY: number;
  gestureEnergy: number;
  holoIntensity: number;
}

export interface BreathingState {
  chestExpand: number;
  shoulderRise: number;
  torsoPitch: number;
  torsoSway: number;
}

export class BlinkStateMachine {
  private elapsedInCycle = 0;
  private nextInterval = 3.6;
  private doubleBlinkQueued = false;
  private blinkDuration = 0.21;

  update(dt: number, isSpeakingOrListening: boolean): number {
    this.elapsedInCycle += dt;

    if (this.elapsedInCycle >= this.nextInterval) {
      const timeIntoBlink = this.elapsedInCycle - this.nextInterval;
      if (timeIntoBlink >= this.blinkDuration) {
        this.elapsedInCycle = 0;
        if (this.doubleBlinkQueued) {
          this.doubleBlinkQueued = false;
          this.nextInterval = 0.14;
        } else {
          const base = isSpeakingOrListening ? 2.8 : 3.8;
          this.nextInterval = base + ((Math.sin(dt * 12345.67 + this.nextInterval * 97.3) + 1) * 0.5) * 2.1;
          this.doubleBlinkQueued = Math.sin(this.nextInterval * 31.7) > 0.62;
        }
        return 0;
      }

      // Asymmetric realistic blink: rapid close (0..0.38), smooth open (0.38..1.0)
      const u = timeIntoBlink / this.blinkDuration;
      if (u < 0.38) {
        const t = u / 0.38;
        return t * t;
      }
      const t = 1 - (u - 0.38) / 0.62;
      return t * t * (3 - 2 * t);
    }

    return 0;
  }
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function computeBreathingState(elapsed: number, agentState: AgentState): BreathingState {
  const rate =
    agentState === 'speaking' || agentState === 'executing'
      ? 0.34
      : agentState === 'listening'
        ? 0.27
        : 0.24;
  const phase = elapsed * Math.PI * 2 * rate;
  const inhale = (Math.sin(phase) + 1) * 0.5;
  const smoothInhale = inhale * inhale * (3 - 2 * inhale);

  return {
    chestExpand: smoothInhale * 0.018,
    shoulderRise: smoothInhale * 0.0045,
    torsoPitch: (smoothInhale - 0.5) * 0.016,
    torsoSway: Math.sin(elapsed * 0.72) * 0.012,
  };
}

export function computeLipAnimationFromVisemes(
  visemes: VisemeWeights,
  agentState: AgentState,
  elapsed: number,
  speechBoundaryPulse = 0
): LipRigTargets {
  const baseSmile =
    agentState === 'idle'
      ? 0.42
      : agentState === 'listening'
        ? 0.34
        : agentState === 'speaking'
          ? 0.28
          : agentState === 'error'
            ? 0.05
            : 0.22;

  const jawSignal = clamp01(
    Math.max(
      visemes.jawOpen * 0.92 + visemes.aa * 0.45 + visemes.oh * 0.22,
      speechBoundaryPulse * 0.72
    )
  );

  // Subtle conversational syllable modulation only if real speech pulse is present without FFT
  const activeOpen =
    agentState === 'speaking' && jawSignal < 0.03 && speechBoundaryPulse > 0.02
      ? clamp01(speechBoundaryPulse * (0.65 + 0.35 * Math.sin(elapsed * 19.0)))
      : jawSignal;

  const mouthWidth = clamp01(
    0.5 + visemes.ee * 0.38 - visemes.oo * 0.34 - visemes.oh * 0.16 + baseSmile * 0.18
  );
  const lipPucker = clamp01(visemes.oo * 0.85 + visemes.oh * 0.52);

  return {
    jawDrop: activeOpen,
    mouthOpen: clamp01(activeOpen * (1 - visemes.consonant * 0.45)),
    mouthWidth,
    lipPucker,
    smileAmount: clamp01(baseSmile * (1 - activeOpen * 0.45)),
  };
}

export function computeExpressionTargets(
  agentState: AgentState,
  elapsed: number,
  voiceLevel: number
): ExpressionRigTargets {
  const idleLookX = Math.sin(elapsed * 0.55) * 0.035;
  const idleLookY = Math.sin(elapsed * 0.37) * 0.02;

  switch (agentState) {
    case 'listening':
      return {
        smile: 0.38,
        browLift: 0.32,
        browFurrow: 0,
        headPitch: -0.02 + Math.sin(elapsed * 1.4) * 0.015,
        headYaw: Math.sin(elapsed * 0.7) * 0.035,
        headRoll: 0.075, // attentive head tilt
        eyeLookX: 0,
        eyeLookY: 0.01,
        gestureEnergy: 0.2,
        holoIntensity: 0.72 + voiceLevel * 0.25,
      };
    case 'thinking':
    case 'planning':
      return {
        smile: 0.16,
        browLift: 0.14,
        browFurrow: 0.38,
        headPitch: -0.065,
        headYaw: -0.09 + Math.sin(elapsed * 0.9) * 0.03,
        headRoll: -0.045,
        eyeLookX: 0.09,
        eyeLookY: 0.08,
        gestureEnergy: 0.35,
        holoIntensity: 0.85,
      };
    case 'speaking':
      return {
        smile: 0.34,
        browLift: 0.22 + voiceLevel * 0.28,
        browFurrow: 0,
        headPitch: Math.sin(elapsed * 3.1) * (0.025 + voiceLevel * 0.035),
        headYaw: Math.sin(elapsed * 1.45) * (0.05 + voiceLevel * 0.045),
        headRoll: Math.sin(elapsed * 1.1) * 0.035,
        eyeLookX: Math.sin(elapsed * 0.9) * 0.025,
        eyeLookY: 0.015,
        gestureEnergy: 0.55 + voiceLevel * 0.45,
        holoIntensity: 0.85 + voiceLevel * 0.35,
      };
    case 'executing':
      return {
        smile: 0.26,
        browLift: 0.2,
        browFurrow: 0.15,
        headPitch: 0.01,
        headYaw: Math.sin(elapsed * 1.8) * 0.05,
        headRoll: 0.02,
        eyeLookX: Math.sin(elapsed * 2.2) * 0.04,
        eyeLookY: -0.02,
        gestureEnergy: 0.65,
        holoIntensity: 0.92,
      };
    case 'awaiting_permission':
    case 'error':
      return {
        smile: 0.08,
        browLift: 0.25,
        browFurrow: 0.45,
        headPitch: 0.02,
        headYaw: 0,
        headRoll: 0.04,
        eyeLookX: 0,
        eyeLookY: 0,
        gestureEnergy: 0.15,
        holoIntensity: 0.65,
      };
    case 'paused':
      return {
        smile: 0.2,
        browLift: 0,
        browFurrow: 0.1,
        headPitch: 0.04,
        headYaw: 0,
        headRoll: 0,
        eyeLookX: 0,
        eyeLookY: -0.03,
        gestureEnergy: 0,
        holoIntensity: 0.35,
      };
    case 'idle':
    default:
      return {
        smile: 0.44,
        browLift: 0.12 + Math.sin(elapsed * 0.6) * 0.05,
        browFurrow: 0,
        headPitch: Math.sin(elapsed * 0.85) * 0.02,
        headYaw: Math.sin(elapsed * 0.45) * 0.055,
        headRoll: Math.sin(elapsed * 0.38) * 0.028,
        eyeLookX: idleLookX,
        eyeLookY: idleLookY,
        gestureEnergy: 0.12,
        holoIntensity: 0.56,
      };
  }
}
