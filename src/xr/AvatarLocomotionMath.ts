import type { CharacterPosture } from '../types';

export interface CharacterLocomotionState {
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  desiredPosture: Exclude<CharacterPosture, 'walking'>;
  isMoving: boolean;
  seatedRatio: number; // 0 = standing, 1 = seated
  typingRatio: number; // 0 = idle/arms down, 1 = typing hands raised
  walkPhase: number;
}

export interface LocomotionPoseTargets {
  rootYOffset: number;
  pelvisPitch: number;
  torsoPitch: number;
  leftHipPitch: number;
  rightHipPitch: number;
  leftKneePitch: number;
  rightKneePitch: number;
  leftAnklePitch: number;
  rightAnklePitch: number;
  leftShoulderPitch: number;
  rightShoulderPitch: number;
  leftElbowPitch: number;
  rightElbowPitch: number;
  strideSwayYaw: number;
}

export function createInitialLocomotionState(
  x = 0,
  z = 0,
  yaw = 0
): CharacterLocomotionState {
  return {
    x,
    z,
    yaw,
    targetX: x,
    targetZ: z,
    targetYaw: yaw,
    desiredPosture: 'standing',
    isMoving: false,
    seatedRatio: 0,
    typingRatio: 0,
    walkPhase: 0,
  };
}

/**
 * Shortest-arc angular interpolation around [-PI, PI].
 */
export function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, Math.max(0, alpha));
}

/**
 * Advances character planar locomotion, smooth yaw turning, stand->walk->sit transitions,
 * and typing readiness without any Three.js runtime allocations.
 */
export function stepCharacterLocomotion(
  state: CharacterLocomotionState,
  dt: number,
  walkSpeed = 1.65
): CharacterLocomotionState {
  const safeDt = Math.min(0.08, Math.max(0.001, dt));
  const dx = state.targetX - state.x;
  const dz = state.targetZ - state.z;
  const dist = Math.hypot(dx, dz);

  const wantsMove = dist > 0.045;
  // Stand up before walking away from a chair
  if (wantsMove && state.seatedRatio > 0.12) {
    state.seatedRatio = Math.max(0, state.seatedRatio - safeDt * 3.4);
    state.typingRatio = Math.max(0, state.typingRatio - safeDt * 5.0);
    state.isMoving = false;
    return state;
  }

  if (wantsMove) {
    state.isMoving = true;
    state.seatedRatio = Math.max(0, state.seatedRatio - safeDt * 4.5);
    state.typingRatio = Math.max(0, state.typingRatio - safeDt * 4.5);

    const stepDist = Math.min(dist, walkSpeed * safeDt);
    state.x += (dx / dist) * stepDist;
    state.z += (dz / dist) * stepDist;

    const travelYaw = Math.atan2(dx, dz);
    state.yaw = lerpAngle(state.yaw, travelYaw, Math.min(1, safeDt * 9.5));
    state.walkPhase += safeDt * 8.2;
  } else {
    state.x = state.targetX;
    state.z = state.targetZ;
    state.isMoving = false;
    state.yaw = lerpAngle(state.yaw, state.targetYaw, Math.min(1, safeDt * 7.5));

    const wantSeat = state.desiredPosture === 'sitting' || state.desiredPosture === 'typing' ? 1 : 0;
    const wantType = state.desiredPosture === 'typing' ? 1 : 0;

    state.seatedRatio += (wantSeat - state.seatedRatio) * Math.min(1, safeDt * 5.2);
    state.typingRatio += (wantType - state.typingRatio) * Math.min(1, safeDt * 5.8);
  }

  return state;
}

/**
 * Maps current locomotion state + elapsed time into exact lower/upper body joint angles.
 * Note: Three.js right-handed X-rotation convention:
 * - Negative hip X lifts thigh FORWARD (for walking stride & sitting)
 * - Positive knee X bends shin BACKWARD/DOWNWARD cleanly.
 */
export function computeLocomotionPose(
  state: CharacterLocomotionState,
  elapsed: number
): LocomotionPoseTargets {
  const s = state.seatedRatio;
  const typ = state.typingRatio;

  if (state.isMoving) {
    const ph = state.walkPhase;
    const swing = Math.sin(ph);
    const kneeSwingL = Math.max(0, Math.sin(ph + 0.7)) * 0.62;
    const kneeSwingR = Math.max(0, Math.sin(ph + Math.PI + 0.7)) * 0.62;
    const bob = Math.abs(Math.sin(ph)) * 0.026;

    return {
      rootYOffset: bob,
      pelvisPitch: 0,
      torsoPitch: 0.04,
      leftHipPitch: -swing * 0.42,
      rightHipPitch: swing * 0.42,
      leftKneePitch: kneeSwingL + 0.06,
      rightKneePitch: kneeSwingR + 0.06,
      leftAnklePitch: -kneeSwingL * 0.35 + swing * 0.14,
      rightAnklePitch: -kneeSwingR * 0.35 - swing * 0.14,
      leftShoulderPitch: swing * 0.28,
      rightShoulderPitch: -swing * 0.28,
      leftElbowPitch: -0.22 - Math.max(0, -swing) * 0.22,
      rightElbowPitch: -0.22 - Math.max(0, swing) * 0.22,
      strideSwayYaw: swing * 0.045,
    };
  }

  // Seated height drop keeps feet naturally resting near floor (chair seat ~0.46m vs hip ~0.88m)
  const rootYOffset = -0.35 * s;
  const typeTapL = Math.sin(elapsed * 11.5) * 0.07 * typ;
  const typeTapR = Math.sin(elapsed * 11.5 + 2.1) * 0.07 * typ;

  return {
    rootYOffset,
    pelvisPitch: 0.04 * s,
    torsoPitch: 0.06 * typ + 0.02 * s,
    leftHipPitch: -1.42 * s,
    rightHipPitch: -1.42 * s,
    leftKneePitch: 1.48 * s,
    rightKneePitch: 1.48 * s,
    leftAnklePitch: -0.06 * s,
    rightAnklePitch: -0.06 * s,
    leftShoulderPitch: -0.78 * typ + typeTapL,
    rightShoulderPitch: -0.78 * typ + typeTapR,
    leftElbowPitch: -0.82 * typ + typeTapL * 1.4,
    rightElbowPitch: -0.82 * typ + typeTapR * 1.4,
    strideSwayYaw: 0,
  };
}
