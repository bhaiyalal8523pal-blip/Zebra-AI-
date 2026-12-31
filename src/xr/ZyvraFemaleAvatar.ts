import * as THREE from 'three';
import { ZERO_VISEME, type VisemeWeights } from 'xrblocks/addons/lipsync/BlendshapeReducer.js';
import type { AgentState, CharacterPosture, OutfitId, OutfitOption } from '../types';
import {
  BlinkStateMachine,
  computeBreathingState,
  computeExpressionTargets,
  computeLipAnimationFromVisemes,
} from './AvatarAnimationMath';
import {
  computeLocomotionPose,
  createInitialLocomotionState,
  stepCharacterLocomotion,
  type CharacterLocomotionState,
} from './AvatarLocomotionMath';
import { DEFAULT_OUTFIT_ID, getOutfitById } from './OutfitCatalog';
import { createAvatarTextures, type AvatarTextureBundle } from './avatarTextures';

const STUDIO_BACKDROP_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const STUDIO_BACKDROP_FRAGMENT = `
varying vec2 vUv;
uniform float uIntensity;
uniform float uTime;
void main() {
  vec2 centered = vUv - vec2(0.5, 0.50);
  float dist = length(centered * vec2(1.05, 1.15));
  float halo = smoothstep(0.54, 0.05, dist);
  float pulse = 0.94 + 0.06 * sin(uTime * 1.4);
  vec3 deepIndigo = vec3(0.09, 0.14, 0.34);
  vec3 softPlum = vec3(0.28, 0.14, 0.48);
  vec3 col = mix(deepIndigo, softPlum, smoothstep(0.25, 0.82, vUv.y));
  float alpha = halo * (0.18 * uIntensity * pulse);
  gl_FragColor = vec4(col, alpha);
}
`;

const FLOOR_SHADOW_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FLOOR_SHADOW_FRAGMENT = `
varying vec2 vUv;
uniform float uOpacity;
void main() {
  float d = length(vUv - vec2(0.5, 0.5)) * 2.0;
  float glow = smoothstep(1.0, 0.12, d);
  vec3 col = vec3(0.14, 0.18, 0.40);
  gl_FragColor = vec4(col, glow * 0.34 * uOpacity);
}
`;

/**
 * Anatomical sculpted adult female cranium & face surface with natural oval jawline,
 * high cheekbone contour, orbital sockets, delicate nasal bridge & alae, philtrum, and chin.
 */
function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.094, 44, 34);
  // Align SphereGeometry UV center (u=0.5) onto front +Z and seam onto back -Z
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Balanced realistic adult female cranial proportions
    v.x *= 0.94;
    v.y *= 1.07;
    v.z *= 0.98;

    const nx = v.x / 0.094;
    const ny = v.y / 0.101;
    const nz = v.z / 0.092;
    const frontFactor = Math.max(0, nz);

    // Smooth oval feminine jawline tapering into rounded chin
    if (ny < 0.06) {
      const jawT = Math.min(1, (-ny + 0.06) / 1.06);
      const widthScale = 1 - jawT * 0.35;
      v.x *= widthScale;
      if (nz > 0) {
        const chinSpot =
          Math.exp(-Math.pow(nx * 2.35, 2)) * Math.exp(-Math.pow((ny + 0.83) * 3.6, 2));
        v.z += chinSpot * 0.0115;
      }
    }

    // Subtle temple hollow + facial planes
    if (frontFactor > 0.22) {
      const templeDip =
        Math.exp(-Math.pow((Math.abs(nx) - 0.72) * 3.8, 2)) *
        Math.exp(-Math.pow((ny - 0.32) * 3.5, 2));
      v.x -= Math.sign(v.x) * templeDip * 0.0028;

      const cheekSpot =
        Math.exp(-Math.pow((Math.abs(nx) - 0.43) * 3.3, 2)) *
        Math.exp(-Math.pow((ny + 0.08) * 3.5, 2));
      v.z += cheekSpot * 0.0092;
      v.x += Math.sign(v.x) * cheekSpot * 0.0042;

      const eyeSocket =
        Math.exp(-Math.pow((Math.abs(nx) - 0.315) * 5.2, 2)) *
        Math.exp(-Math.pow((ny - 0.14) * 5.4, 2));
      v.z -= eyeSocket * 0.0125;

      const browRidge =
        Math.exp(-Math.pow((Math.abs(nx) - 0.30) * 4.4, 2)) *
        Math.exp(-Math.pow((ny - 0.31) * 7.4, 2));
      v.z += browRidge * 0.0042;

      // Delicate nasal bridge, sculpted tip, and soft nasal wings
      const noseLine = Math.exp(-Math.pow(nx * 9.8, 2));
      const noseBridge = noseLine * Math.max(0, 1 - Math.abs((ny - 0.035) * 3.3));
      const noseTip = noseLine * Math.exp(-Math.pow((ny + 0.15) * 8.8, 2));
      const noseAlae =
        Math.exp(-Math.pow((Math.abs(nx) - 0.082) * 16.0, 2)) *
        Math.exp(-Math.pow((ny + 0.17) * 11.0, 2));
      v.z += noseBridge * 0.0112 + noseTip * 0.0142 + noseAlae * 0.0046;

      // Subtle philtrum & upper-lip facial plane
      const philtrumDip =
        Math.exp(-Math.pow(nx * 14.0, 2)) * Math.exp(-Math.pow((ny + 0.28) * 11.0, 2));
      v.z -= philtrumDip * 0.0022;

      const mouthArea =
        Math.exp(-Math.pow(nx * 3.6, 2)) * Math.exp(-Math.pow((ny + 0.44) * 6.0, 2));
      v.z += mouthArea * 0.0058;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Global torso cross-section profile parameterized by height y in [-0.45, 0.03]
 * (neck base -> clavicles -> bust -> natural waist -> upper hip)
 * so inner skin, tops, jackets, kurtis, and flared dresses layer cleanly without clipping.
 */
function evaluateTorsoProfile(
  y: number,
  unitX: number,
  unitZ: number,
  bustLift: number,
  flareAtBottom = 0
) {
  const minY = -0.45;
  const maxY = 0.03;
  const t = THREE.MathUtils.clamp((y - minY) / (maxY - minY), 0, 1);

  let rx = 0.122;
  let rz = 0.078;
  if (t < 0.22) {
    // Upper hip flaring naturally up to lower waist
    const k = t / 0.22;
    const sk = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(0.146, 0.128, sk);
    rz = THREE.MathUtils.lerp(0.094, 0.082, sk);
  } else if (t < 0.42) {
    // Lower hip to narrowest natural waist
    const k = (t - 0.22) / 0.20;
    const sk = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(0.128, 0.109, sk);
    rz = THREE.MathUtils.lerp(0.082, 0.071, sk);
  } else if (t < 0.72) {
    // Waist to ribcage / bust contour
    const k = (t - 0.42) / 0.30;
    const sk = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(0.109, 0.150, sk);
    rz = THREE.MathUtils.lerp(0.071, 0.093, sk);
  } else if (t < 0.89) {
    // Ribcage to natural feminine shoulder line
    const k = (t - 0.72) / 0.17;
    const sk = k * k * (3 - 2 * k);
    rx = THREE.MathUtils.lerp(0.150, 0.171, sk);
    rz = THREE.MathUtils.lerp(0.093, 0.071, sk);
  } else {
    // Shoulder trapezius curve blending cleanly into neck base
    const k = (t - 0.89) / 0.11;
    const sk = k * k;
    rx = THREE.MathUtils.lerp(0.171, 0.056, sk);
    rz = THREE.MathUtils.lerp(0.071, 0.048, sk);
  }

  // Optional flared skirt / kurti drape below the waist
  let flare = 0;
  if (flareAtBottom > 0 && t < 0.44) {
    const fk = (0.44 - t) / 0.44;
    flare = fk * fk * flareAtBottom;
  }

  let frontBust = 0;
  if (unitZ > 0 && t > 0.38 && t < 0.84) {
    const verticalBell = Math.exp(-Math.pow((t - 0.62) / 0.13, 2));
    const dualCurve = 0.54 + 0.46 * Math.exp(-Math.pow((Math.abs(unitX) - 0.44) / 0.34, 2));
    frontBust = unitZ * verticalBell * dualCurve * 0.025 * bustLift;
  }

  // Subtle collarbone contour on upper chest skin
  let clavicle = 0;
  if (unitZ > 0.3 && t > 0.83 && t < 0.93) {
    const colCurve =
      Math.exp(-Math.pow((t - 0.885) * 32, 2)) *
      Math.exp(-Math.pow((Math.abs(unitX) - 0.36) * 3.4, 2));
    clavicle = colCurve * 0.0028;
  }

  let backCurve = 0;
  if (unitZ < 0) {
    backCurve = Math.sin(t * Math.PI) * 0.008;
  }

  return { rx: rx + flare, rz: rz + flare * 0.92, frontBust: frontBust + clavicle, backCurve };
}

interface TorsoBuildOptions {
  radialOffset?: number;
  minY?: number;
  maxY?: number;
  bustLift?: number;
  thetaStart?: number;
  thetaLength?: number;
  neckline?: 'none' | 'v' | 'scoop' | 'sweetheart' | 'modest_v' | 'modest_round';
  flareAtBottom?: number;
  pleatAmplitude?: number;
}

function buildSculptedTorsoGeometry({
  radialOffset = 0,
  minY = -0.45,
  maxY = 0.03,
  bustLift = 1,
  thetaStart = 0,
  thetaLength = Math.PI * 2,
  neckline = 'none',
  flareAtBottom = 0,
  pleatAmplitude = 0,
}: TorsoBuildOptions = {}): THREE.BufferGeometry {
  const radialSegs = 40;
  const heightSegs = 28;
  const geo = new THREE.CylinderGeometry(
    1,
    1,
    maxY - minY,
    radialSegs,
    heightSegs,
    true,
    thetaStart,
    thetaLength
  );
  geo.translate(0, (minY + maxY) * 0.5, 0);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    const angle = Math.atan2(v.x, v.z);
    const unitX = Math.sin(angle);
    const unitZ = Math.cos(angle);

    if (neckline !== 'none' && v.y > maxY - 0.105 && unitZ > 0) {
      const topMix = THREE.MathUtils.clamp((v.y - (maxY - 0.105)) / 0.105, 0, 1);
      if (neckline === 'v') {
        const centerFront = Math.exp(-Math.pow(angle * 2.2, 2));
        v.y -= centerFront * topMix * 0.090;
      } else if (neckline === 'modest_v') {
        const throatFront = Math.exp(-Math.pow(angle * 3.8, 2));
        v.y -= throatFront * topMix * 0.072;
      } else if (neckline === 'modest_round') {
        const roundFront = Math.exp(-Math.pow(angle * 3.2, 2));
        v.y -= roundFront * topMix * 0.056;
      } else if (neckline === 'scoop') {
        const wideFront = Math.exp(-Math.pow(angle * 1.35, 2));
        v.y -= wideFront * topMix * 0.068;
      } else if (neckline === 'sweetheart') {
        const heartLobes =
          Math.exp(-Math.pow((Math.abs(angle) - 0.24) * 3.2, 2)) * 0.072 +
          Math.exp(-Math.pow(angle * 3.5, 2)) * 0.048;
        v.y -= heartLobes * topMix;
      }
    }

    const { rx, rz, frontBust, backCurve } = evaluateTorsoProfile(
      v.y,
      unitX,
      unitZ,
      bustLift,
      flareAtBottom
    );
    const rScale = Math.hypot(v.x, v.z);
    const pleatRipple =
      pleatAmplitude > 0 && v.y < -0.24
        ? Math.sin(angle * 16) * pleatAmplitude * THREE.MathUtils.clamp((-0.24 - v.y) / 0.21, 0, 1)
        : 0;
    const finalX = unitX * (rx + radialOffset + pleatRipple) * rScale;
    const finalZ =
      unitZ * (rz + radialOffset + pleatRipple) * rScale + (frontBust + backCurve) * rScale;

    pos.setXYZ(i, finalX, v.y, finalZ);
  }

  geo.computeVertexNormals();
  return geo;
}

function buildTaperedLimbGeometry(
  rTop: number,
  rMid: number,
  rBottom: number,
  length: number,
  radialSegs = 18,
  heightSegs = 10,
  openEnded = false
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, length, radialSegs, heightSegs, openEnded);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = THREE.MathUtils.clamp((v.y + length * 0.5) / length, 0, 1);
    const radius =
      t < 0.5
        ? THREE.MathUtils.lerp(rBottom, rMid, t * 2)
        : THREE.MathUtils.lerp(rMid, rTop, (t - 0.5) * 2);
    const scale = Math.hypot(v.x, v.z);
    if (scale > 0.0001) {
      v.x = (v.x / scale) * radius * scale;
      v.z = (v.z / scale) * radius * scale;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

function buildDrapedScarfGeometry(points: THREE.Vector3[], halfWidth: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const segs = 44;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tan = new THREE.Vector3();
  const outward = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const pLeft = new THREE.Vector3();
  const pRight = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    curve.getTangent(t, tan).normalize();
    outward.set(pt.x * 0.55, pt.y > -0.02 ? 0.65 : 0.0, pt.z).normalize();
    if (outward.lengthSq() < 0.001) outward.set(0, 0, 1);

    sideVec.crossVectors(tan, outward);
    if (sideVec.lengthSq() < 0.0001) sideVec.set(1, 0, 0);
    sideVec.normalize();

    pLeft.copy(pt).addScaledVector(sideVec, halfWidth);
    pRight.copy(pt).addScaledVector(sideVec, -halfWidth);

    positions.push(pLeft.x, pLeft.y, pLeft.z, pRight.x, pRight.y, pRight.z);
    uvs.push(0, t * 3, 1, t * 3);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface ArmSleeveRig {
  capMesh: THREE.Mesh;
  shoulderDomeMesh: THREE.Mesh;
  upperThreeQuarterMesh: THREE.Mesh;
  forearmThreeQuarterMesh: THREE.Mesh;
  forearmFullMesh: THREE.Mesh;
  cuffMesh: THREE.Mesh;
}

interface LegOutfitRig {
  garmentMeshes: THREE.Mesh[];
  shoeMesh: THREE.Mesh;
}

/**
 * JEBRA AI Realistic Full-Body Adult Female 3D AI Assistant.
 * Features natural facial & full-body human anatomy from head to feet,
 * realistic layered hair, lifelike blinking eyes, real-time audio lip-sync,
 * walking, sitting on chairs, turning, typing gestures, and 7 switchable 3D outfits.
 */
export class ZyvraFemaleAvatar extends THREE.Group {
  private textures: AvatarTextureBundle;
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  // Skeletal / Rig Pivots
  private rootRigGroup: THREE.Group;
  private pelvisGroup: THREE.Group;
  private leftHipPivot!: THREE.Group;
  private rightHipPivot!: THREE.Group;
  private leftKneePivot!: THREE.Group;
  private rightKneePivot!: THREE.Group;
  private leftAnklePivot!: THREE.Group;
  private rightAnklePivot!: THREE.Group;

  private torsoPivot: THREE.Group;
  private chestBreathGroup: THREE.Group;
  private headPivot: THREE.Group;
  private eyeLeftPivot: THREE.Group;
  private eyeRightPivot: THREE.Group;
  private eyelidUpperL: THREE.Group;
  private eyelidUpperR: THREE.Group;
  private eyelidLowerL: THREE.Mesh;
  private eyelidLowerR: THREE.Mesh;
  private browLeft: THREE.Mesh;
  private browRight: THREE.Mesh;
  private mouthRigGroup: THREE.Group;
  private upperLipMesh: THREE.Mesh;
  private lowerLipMesh: THREE.Mesh;
  private teethUpperMesh: THREE.Mesh;
  private innerMouthMesh: THREE.Mesh;
  private jawChinGroup: THREE.Group;
  private hairFlowBack: THREE.Group;
  private hairLockLeft: THREE.Mesh;
  private hairLockRight: THREE.Mesh;

  private shoulderLeftPivot: THREE.Group;
  private shoulderRightPivot: THREE.Group;
  private elbowLeftPivot: THREE.Group;
  private elbowRightPivot: THREE.Group;
  private wristLeftPivot: THREE.Group;
  private wristRightPivot: THREE.Group;

  // 7 Modular Outfits
  private currentOutfitId: OutfitId = DEFAULT_OUTFIT_ID;
  private outfitGroups = new Map<OutfitId, THREE.Group>();
  private sleeveMaterials = new Map<OutfitId, THREE.MeshPhysicalMaterial>();
  private cuffMaterials = new Map<OutfitId, THREE.MeshStandardMaterial>();
  private armSleeves: ArmSleeveRig[] = [];
  private legOutfits: LegOutfitRig[] = [];
  private legMaterialMap = new Map<OutfitId, { legMat: THREE.Material; shoeMat: THREE.Material; skirtExtVisible: boolean }>();
  private partySkirtExtension?: THREE.Mesh;

  // Subtle Studio Environment
  private studioBackdropMat: THREE.ShaderMaterial;
  private floorShadowMat: THREE.ShaderMaterial;

  // Locomotion & Animation state
  private locomotion: CharacterLocomotionState = createInitialLocomotionState(0, 0, 0);
  private blinkMachine = new BlinkStateMachine();
  private agentState: AgentState = 'idle';
  private voiceLevel = 0;
  private speechBoundaryPulse = 0;
  private currentVisemes: VisemeWeights = { ...ZERO_VISEME };
  private elapsed = 0;

  private smoothedJaw = 0;
  private smoothedWidth = 0.55;
  private smoothedPucker = 0;
  private smoothedSmile = 0.42;
  private smoothedHeadPitch = 0;
  private smoothedHeadYaw = 0;
  private smoothedHeadRoll = 0;
  private smoothedBrowLift = 0.12;
  private smoothedBrowFurrow = 0;
  private smoothedEyeX = 0;
  private smoothedEyeY = 0;
  private smoothedGesture = 0.12;
  private smoothedAmbient = 0.56;

  constructor() {
    super();
    this.name = 'JEBRA AI 3D Assistant';
    this.textures = createAvatarTextures();

    // 1. Lifelike PBR Materials (velvety natural skin without plastic glare)
    const faceSkinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.skinMap,
      bumpMap: this.textures.skinBumpMap,
      bumpScale: 0.00055,
      roughnessMap: this.textures.skinRoughnessMap,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xf7b29c),
      sheenRoughness: 0.85,
    });

    const bodySkinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.bodySkinMap,
      bumpMap: this.textures.skinBumpMap,
      bumpScale: 0.00045,
      roughness: 0.80,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.18,
      sheenColor: new THREE.Color(0xf7b29c),
      sheenRoughness: 0.86,
    });

    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.irisMap,
      roughness: 0.05,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    });

    const eyelidMat = new THREE.MeshStandardMaterial({
      color: 0xe3b193,
      roughness: 0.78,
      metalness: 0.0,
    });

    const lashMat = new THREE.MeshStandardMaterial({
      color: 0x16100f,
      roughness: 0.48,
      metalness: 0.02,
    });

    const browMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.browMap,
      roughness: 0.65,
      metalness: 0.0,
    });

    const lipMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.lipMap,
      roughness: 0.36,
      metalness: 0.0,
      clearcoat: 0.22,
      clearcoatRoughness: 0.36,
    });

    const teethMat = new THREE.MeshStandardMaterial({
      color: 0xf6f3ec,
      roughness: 0.22,
      metalness: 0.0,
    });

    const innerMouthMat = new THREE.MeshStandardMaterial({
      color: 0x3a121a,
      roughness: 0.88,
      metalness: 0.0,
    });

    const hairMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.hairMap,
      bumpMap: this.textures.hairBumpMap,
      bumpScale: 0.0014,
      roughness: 0.38,
      metalness: 0.02,
      sheen: 0.45,
      sheenColor: new THREE.Color(0x6b4f42),
      sheenRoughness: 0.45,
      side: THREE.DoubleSide,
    });

    // Outfit Fabrics & Accents
    const denimMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.denimMap,
      bumpMap: this.textures.denimBumpMap,
      bumpScale: 0.0024,
      roughness: 0.82,
      metalness: 0.02,
      sheen: 0.14,
      sheenColor: new THREE.Color(0x93c5fd),
      sheenRoughness: 0.75,
      side: THREE.DoubleSide,
    });

    const casualTopMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.casualTopMap,
      bumpMap: this.textures.fabricMicroBump,
      bumpScale: 0.0012,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.22,
      sheenColor: new THREE.Color(0xfca5a5),
      sheenRoughness: 0.72,
      side: THREE.DoubleSide,
    });

    const traditionalSuitMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.suitFabricMap,
      bumpMap: this.textures.suitBumpMap,
      bumpScale: 0.0020,
      roughness: 0.66,
      metalness: 0.04,
      sheen: 0.36,
      sheenColor: new THREE.Color(0xd4a373),
      sheenRoughness: 0.55,
      side: THREE.DoubleSide,
    });

    const kurtiMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.kurtiMap,
      bumpMap: this.textures.fabricMicroBump,
      bumpScale: 0.0014,
      roughness: 0.62,
      metalness: 0.02,
      sheen: 0.34,
      sheenColor: new THREE.Color(0x5eead4),
      sheenRoughness: 0.58,
      side: THREE.DoubleSide,
    });

    const shirtPoplinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.shirtPoplinMap,
      bumpMap: this.textures.fabricMicroBump,
      bumpScale: 0.0010,
      roughness: 0.68,
      metalness: 0.0,
      sheen: 0.20,
      sheenColor: new THREE.Color(0xffffff),
      sheenRoughness: 0.65,
      side: THREE.DoubleSide,
    });

    const trouserMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.trouserMap,
      bumpMap: this.textures.suitBumpMap,
      bumpScale: 0.0018,
      roughness: 0.72,
      metalness: 0.03,
      sheen: 0.18,
      sheenColor: new THREE.Color(0x94a3b8),
      sheenRoughness: 0.68,
      side: THREE.DoubleSide,
    });

    const salwarKameezMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.salwarKameezMap,
      bumpMap: this.textures.fabricMicroBump,
      bumpScale: 0.0014,
      roughness: 0.52,
      metalness: 0.05,
      sheen: 0.52,
      sheenColor: new THREE.Color(0xf9a8d4),
      sheenRoughness: 0.44,
      side: THREE.DoubleSide,
    });

    const dupattaMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.dupattaMap,
      roughness: 0.44,
      metalness: 0.06,
      sheen: 0.65,
      sheenColor: new THREE.Color(0xfde68a),
      sheenRoughness: 0.38,
      side: THREE.DoubleSide,
    });

    const jacketMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.jacketMap,
      bumpMap: this.textures.suitBumpMap,
      bumpScale: 0.0022,
      roughness: 0.56,
      metalness: 0.10,
      sheen: 0.32,
      sheenColor: new THREE.Color(0xa78bfa),
      sheenRoughness: 0.52,
      side: THREE.DoubleSide,
    });

    const partyDressMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: this.textures.partyDressMap,
      roughness: 0.34,
      metalness: 0.12,
      sheen: 0.72,
      sheenColor: new THREE.Color(0x93c5fd),
      sheenRoughness: 0.32,
      side: THREE.DoubleSide,
    });

    const goldAccentMat = new THREE.MeshStandardMaterial({
      color: 0xe6be68,
      roughness: 0.28,
      metalness: 0.78,
    });

    const leatherBeltMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a24,
      roughness: 0.55,
      metalness: 0.08,
    });

    const silverMetalMat = new THREE.MeshStandardMaterial({
      color: 0xd4d9e2,
      roughness: 0.24,
      metalness: 0.85,
    });

    this.sleeveMaterials.set('casual_jeans_top', casualTopMat);
    this.sleeveMaterials.set('traditional_suit', traditionalSuitMat);
    this.sleeveMaterials.set('kurti_jeans', kurtiMat);
    this.sleeveMaterials.set('shirt_trousers', shirtPoplinMat);
    this.sleeveMaterials.set('salwar_suit', salwarKameezMat);
    this.sleeveMaterials.set('jacket_jeans', jacketMat);
    this.sleeveMaterials.set('party_dress', partyDressMat);

    this.cuffMaterials.set('casual_jeans_top', casualTopMat);
    this.cuffMaterials.set('traditional_suit', goldAccentMat);
    this.cuffMaterials.set('kurti_jeans', goldAccentMat);
    this.cuffMaterials.set('shirt_trousers', shirtPoplinMat);
    this.cuffMaterials.set('salwar_suit', goldAccentMat);
    this.cuffMaterials.set('jacket_jeans', silverMetalMat);
    this.cuffMaterials.set('party_dress', partyDressMat);

    this.materials.push(
      faceSkinMat,
      bodySkinMat,
      eyeMat,
      eyelidMat,
      lashMat,
      browMat,
      lipMat,
      teethMat,
      innerMouthMat,
      hairMat,
      denimMat,
      casualTopMat,
      traditionalSuitMat,
      kurtiMat,
      shirtPoplinMat,
      trouserMat,
      salwarKameezMat,
      dupattaMat,
      jacketMat,
      partyDressMat,
      goldAccentMat,
      leatherBeltMat,
      silverMetalMat
    );

    // 2. Subtle Floor Shadow & Root Locomotion Rig
    const auraGeo = new THREE.PlaneGeometry(0.95, 1.12);
    this.studioBackdropMat = new THREE.ShaderMaterial({
      uniforms: {
        uIntensity: { value: 0.56 },
        uTime: { value: 0 },
      },
      vertexShader: STUDIO_BACKDROP_VERTEX,
      fragmentShader: STUDIO_BACKDROP_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const studioBackdrop = new THREE.Mesh(auraGeo, this.studioBackdropMat);
    studioBackdrop.visible = false;
    this.add(studioBackdrop);

    const floorShadowGeo = new THREE.PlaneGeometry(0.62, 0.62);
    this.floorShadowMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.35 },
      },
      vertexShader: FLOOR_SHADOW_VERTEX,
      fragmentShader: FLOOR_SHADOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const floorShadow = new THREE.Mesh(floorShadowGeo, this.floorShadowMat);
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = 0.006;
    floorShadow.xb = { pointerEvents: 'none' };
    this.add(floorShadow);

    this.geometries.push(auraGeo, floorShadowGeo);
    this.materials.push(this.studioBackdropMat, this.floorShadowMat);

    // 3. Full-Body Rig Hierarchy: Floor Root -> Pelvis (y=0.86) -> Torso (y=+0.44) & Legs
    this.rootRigGroup = new THREE.Group();
    this.add(this.rootRigGroup);

    this.pelvisGroup = new THREE.Group();
    this.pelvisGroup.position.set(0, 0.86, 0);
    this.rootRigGroup.add(this.pelvisGroup);

    // Sculpted pelvis bridge connecting waist smoothly to hip joints
    const pelvisCapGeo = new THREE.SphereGeometry(0.118, 22, 16);
    const pelvisCapMesh = new THREE.Mesh(pelvisCapGeo, denimMat);
    pelvisCapMesh.scale.set(1.22, 0.72, 0.78);
    pelvisCapMesh.position.set(0, -0.018, 0);
    this.pelvisGroup.add(pelvisCapMesh);
    this.geometries.push(pelvisCapGeo);

    // Upper-body Torso Pivot seated at pelvis + 0.44 (so collarbones sit at ~1.30m standing)
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.set(0, 0.44, 0);
    this.pelvisGroup.add(this.torsoPivot);

    this.chestBreathGroup = new THREE.Group();
    this.torsoPivot.add(this.chestBreathGroup);

    // Continuous anatomical skin torso (collarbones, shoulders, bust, waist, upper hips)
    const baseBodySkinGeo = buildSculptedTorsoGeometry({
      radialOffset: 0,
      minY: -0.445,
      maxY: 0.028,
      bustLift: 0.94,
    });
    const baseBodySkinMesh = new THREE.Mesh(baseBodySkinGeo, bodySkinMat);
    this.chestBreathGroup.add(baseBodySkinMesh);

    // Seamless natural neck overlapping inside collarbones
    const neckGeo = buildTaperedLimbGeometry(0.041, 0.039, 0.055, 0.096, 22, 10, true);
    const neckMesh = new THREE.Mesh(neckGeo, bodySkinMat);
    neckMesh.position.set(0, 0.042, -0.002);
    this.torsoPivot.add(neckMesh);

    this.geometries.push(baseBodySkinGeo, neckGeo);

    // Articulated Lower Body (Hips -> Thighs -> Knees -> Shins -> Ankles -> Footwear)
    const sneakerWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.05 });
    const shoeDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.15 });
    const shoeGoldMat = new THREE.MeshStandardMaterial({ color: 0xc89d4c, roughness: 0.3, metalness: 0.55 });
    this.materials.push(sneakerWhiteMat, shoeDarkMat, shoeGoldMat);

    this.legMaterialMap.set('casual_jeans_top', { legMat: denimMat, shoeMat: sneakerWhiteMat, skirtExtVisible: false });
    this.legMaterialMap.set('traditional_suit', { legMat: traditionalSuitMat, shoeMat: shoeDarkMat, skirtExtVisible: false });
    this.legMaterialMap.set('kurti_jeans', { legMat: denimMat, shoeMat: shoeGoldMat, skirtExtVisible: false });
    this.legMaterialMap.set('shirt_trousers', { legMat: trouserMat, shoeMat: shoeDarkMat, skirtExtVisible: false });
    this.legMaterialMap.set('salwar_suit', { legMat: salwarKameezMat, shoeMat: shoeGoldMat, skirtExtVisible: false });
    this.legMaterialMap.set('jacket_jeans', { legMat: denimMat, shoeMat: shoeDarkMat, skirtExtVisible: false });
    this.legMaterialMap.set('party_dress', { legMat: bodySkinMat, shoeMat: shoeGoldMat, skirtExtVisible: true });

    const hipCapGeo = new THREE.SphereGeometry(0.072, 16, 14);
    const thighGeo = buildTaperedLimbGeometry(0.073, 0.062, 0.052, 0.41, 18, 8);
    const kneeGeo = new THREE.SphereGeometry(0.052, 14, 12);
    const shinGeo = buildTaperedLimbGeometry(0.051, 0.044, 0.036, 0.40, 18, 8);
    const shoeUpperGeo = new THREE.BoxGeometry(0.078, 0.048, 0.175);
    const shoeSoleGeo = new THREE.BoxGeometry(0.082, 0.016, 0.184);
    this.geometries.push(hipCapGeo, thighGeo, kneeGeo, shinGeo, shoeUpperGeo, shoeSoleGeo);

    const buildLeg = (side: -1 | 1) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.082, -0.015, 0);
      this.pelvisGroup.add(hipPivot);

      const hipMesh = new THREE.Mesh(hipCapGeo, denimMat);
      const thighMesh = new THREE.Mesh(thighGeo, denimMat);
      thighMesh.position.set(0, -0.205, 0);
      hipPivot.add(hipMesh, thighMesh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.41, 0);
      hipPivot.add(kneePivot);

      const kneeMesh = new THREE.Mesh(kneeGeo, denimMat);
      const shinMesh = new THREE.Mesh(shinGeo, denimMat);
      shinMesh.position.set(0, -0.20, 0);
      kneePivot.add(kneeMesh, shinMesh);

      const anklePivot = new THREE.Group();
      anklePivot.position.set(0, -0.40, 0);
      kneePivot.add(anklePivot);

      const shoeMesh = new THREE.Mesh(shoeUpperGeo, sneakerWhiteMat);
      shoeMesh.position.set(0, -0.022, 0.046);
      const soleMesh = new THREE.Mesh(shoeSoleGeo, shoeDarkMat);
      soleMesh.position.set(0, -0.046, 0.046);
      anklePivot.add(shoeMesh, soleMesh);

      this.legOutfits.push({
        garmentMeshes: [pelvisCapMesh, hipMesh, thighMesh, kneeMesh, shinMesh],
        shoeMesh,
      });

      return { hipPivot, kneePivot, anklePivot };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);
    this.leftHipPivot = leftLeg.hipPivot;
    this.leftKneePivot = leftLeg.kneePivot;
    this.leftAnklePivot = leftLeg.anklePivot;
    this.rightHipPivot = rightLeg.hipPivot;
    this.rightKneePivot = rightLeg.kneePivot;
    this.rightAnklePivot = rightLeg.anklePivot;

    // Optional party dress flowing upper-thigh skirt cover attached to pelvis
    const skirtFlareGeo = new THREE.CylinderGeometry(0.145, 0.225, 0.24, 28, 1, true);
    const partySkirt = new THREE.Mesh(skirtFlareGeo, partyDressMat);
    partySkirt.position.set(0, -0.10, 0);
    partySkirt.visible = false;
    this.pelvisGroup.add(partySkirt);
    this.partySkirtExtension = partySkirt;
    this.geometries.push(skirtFlareGeo);

    // 4. Build All 7 Distinct 3D Outfit Torso Groups
    this.buildAllSevenOutfits({
      denimMat,
      casualTopMat,
      traditionalSuitMat,
      kurtiMat,
      shirtPoplinMat,
      trouserMat,
      salwarKameezMat,
      dupattaMat,
      jacketMat,
      partyDressMat,
      goldAccentMat,
      leatherBeltMat,
      silverMetalMat,
    });

    // 5. Articulated Shoulders, Arms, Synchronized Sleeves & 5-Finger Human Hands
    const shoulderCapGeo = new THREE.SphereGeometry(0.043, 16, 14);
    const upperArmSkinGeo = buildTaperedLimbGeometry(0.039, 0.034, 0.030, 0.20, 16, 8);
    const elbowCapGeo = new THREE.SphereGeometry(0.030, 14, 12);
    const forearmSkinGeo = buildTaperedLimbGeometry(0.029, 0.024, 0.0195, 0.185, 16, 8);

    // Sleeve overlays (+4.2mm radial clearance over skin so zero Z-fighting)
    const sleeveCapGeo = new THREE.SphereGeometry(0.0472, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const shoulderDomeGeo = new THREE.SphereGeometry(0.0472, 16, 12);
    const upperCapSleeveGeo = buildTaperedLimbGeometry(0.0432, 0.041, 0.0385, 0.078, 16, 6, true);
    const upperFullSleeveGeo = buildTaperedLimbGeometry(0.0432, 0.038, 0.034, 0.20, 16, 8, true);
    const forearmThreeQtrGeo = buildTaperedLimbGeometry(0.0332, 0.030, 0.0275, 0.102, 16, 6, true);
    const forearmFullSleeveGeo = buildTaperedLimbGeometry(0.0332, 0.0285, 0.0242, 0.178, 16, 8, true);
    const cuffGeo = new THREE.TorusGeometry(0.0242, 0.0026, 6, 18);

    // Natural sculpted palm + 5 distinct proportional fingers
    const palmGeo = new THREE.BoxGeometry(0.033, 0.049, 0.0145);
    const fingerSpecs = [
      { xOffset: -1.5, length: 0.037, radiusTop: 0.0053, yShift: -0.064 }, // index
      { xOffset: -0.5, length: 0.041, radiusTop: 0.0055, yShift: -0.066 }, // middle
      { xOffset: 0.5, length: 0.037, radiusTop: 0.0051, yShift: -0.064 }, // ring
      { xOffset: 1.5, length: 0.029, radiusTop: 0.0044, yShift: -0.060 }, // pinky
    ];
    const fingerGeos = fingerSpecs.map((spec) =>
      buildTaperedLimbGeometry(spec.radiusTop, spec.radiusTop * 0.85, spec.radiusTop * 0.65, spec.length, 8, 4)
    );
    const thumbGeo = buildTaperedLimbGeometry(0.0062, 0.0052, 0.0040, 0.028, 8, 4);

    this.geometries.push(
      shoulderCapGeo,
      upperArmSkinGeo,
      elbowCapGeo,
      forearmSkinGeo,
      sleeveCapGeo,
      shoulderDomeGeo,
      upperCapSleeveGeo,
      upperFullSleeveGeo,
      forearmThreeQtrGeo,
      forearmFullSleeveGeo,
      cuffGeo,
      palmGeo,
      ...fingerGeos,
      thumbGeo
    );

    const buildArm = (side: -1 | 1) => {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(side * 0.169, -0.024, -0.008);
      this.torsoPivot.add(shoulderPivot);

      // Bare human arm always present
      const capSkin = new THREE.Mesh(shoulderCapGeo, bodySkinMat);
      capSkin.scale.set(0.94, 1.0, 0.90);
      shoulderPivot.add(capSkin);

      const upperArmSkin = new THREE.Mesh(upperArmSkinGeo, bodySkinMat);
      upperArmSkin.position.set(0, -0.10, 0);
      shoulderPivot.add(upperArmSkin);

      // Sleeve overlays on shoulder + upper arm
      const capSleeve = new THREE.Mesh(sleeveCapGeo, casualTopMat);
      capSleeve.scale.set(0.97, 1.02, 0.94);
      capSleeve.rotation.z = -side * 0.25;
      const shortSleeve = new THREE.Mesh(upperCapSleeveGeo, casualTopMat);
      shortSleeve.position.set(0, -0.038, 0);
      capSleeve.add(shortSleeve);
      shoulderPivot.add(capSleeve);

      const shoulderDomeMesh = new THREE.Mesh(shoulderDomeGeo, casualTopMat);
      shoulderDomeMesh.scale.set(0.97, 1.02, 0.94);
      shoulderPivot.add(shoulderDomeMesh);

      const upperThreeQuarterMesh = new THREE.Mesh(upperFullSleeveGeo, casualTopMat);
      upperThreeQuarterMesh.position.set(0, -0.10, 0);
      shoulderPivot.add(upperThreeQuarterMesh);

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(0, -0.20, 0);
      shoulderPivot.add(elbowPivot);

      const elbowSkin = new THREE.Mesh(elbowCapGeo, bodySkinMat);
      elbowPivot.add(elbowSkin);

      const forearmSkin = new THREE.Mesh(forearmSkinGeo, bodySkinMat);
      forearmSkin.position.set(0, -0.092, 0);
      elbowPivot.add(forearmSkin);

      const forearmThreeQuarterMesh = new THREE.Mesh(forearmThreeQtrGeo, casualTopMat);
      forearmThreeQuarterMesh.position.set(0, -0.050, 0);
      elbowPivot.add(forearmThreeQuarterMesh);

      const forearmFullMesh = new THREE.Mesh(forearmFullSleeveGeo, casualTopMat);
      forearmFullMesh.position.set(0, -0.088, 0);
      elbowPivot.add(forearmFullMesh);

      const cuffMesh = new THREE.Mesh(cuffGeo, goldAccentMat);
      cuffMesh.rotation.x = Math.PI / 2;
      cuffMesh.position.set(0, -0.175, 0);
      elbowPivot.add(cuffMesh);

      this.armSleeves.push({
        capMesh: capSleeve,
        shoulderDomeMesh,
        upperThreeQuarterMesh,
        forearmThreeQuarterMesh,
        forearmFullMesh,
        cuffMesh,
      });

      const wristPivot = new THREE.Group();
      wristPivot.position.set(0, -0.186, 0);
      elbowPivot.add(wristPivot);

      const palm = new THREE.Mesh(palmGeo, bodySkinMat);
      palm.position.set(0, -0.024, 0);
      wristPivot.add(palm);

      fingerSpecs.forEach((spec, idx) => {
        const finger = new THREE.Mesh(fingerGeos[idx], bodySkinMat);
        finger.position.set(spec.xOffset * 0.0080 * side, spec.yShift, 0.002);
        finger.rotation.x = 0.14 + idx * 0.03;
        wristPivot.add(finger);
      });

      const thumb = new THREE.Mesh(thumbGeo, bodySkinMat);
      thumb.position.set(-side * 0.0185, -0.028, 0.008);
      thumb.rotation.z = side * 0.44;
      thumb.rotation.x = 0.24;
      wristPivot.add(thumb);

      // Graceful resting posture
      shoulderPivot.rotation.z = side * 0.15;
      shoulderPivot.rotation.x = 0.08;
      elbowPivot.rotation.x = -0.80;
      elbowPivot.rotation.z = -side * 0.34;
      wristPivot.rotation.y = side * 0.26;

      return { shoulderPivot, elbowPivot, wristPivot };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.shoulderLeftPivot = leftArm.shoulderPivot;
    this.elbowLeftPivot = leftArm.elbowPivot;
    this.wristLeftPivot = leftArm.wristPivot;
    this.shoulderRightPivot = rightArm.shoulderPivot;
    this.elbowRightPivot = rightArm.elbowPivot;
    this.wristRightPivot = rightArm.wristPivot;

    // 6. Head, Face, Eyes + Eyelash Fans, Natural Brows, Lips & Detailed Layered Hair
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.082, 0.002);
    this.torsoPivot.add(this.headPivot);

    const headCenter = new THREE.Group();
    headCenter.position.set(0, 0.084, 0.004);
    this.headPivot.add(headCenter);

    const craniumGeo = buildSculptedHeadGeometry();
    const craniumMesh = new THREE.Mesh(craniumGeo, faceSkinMat);
    headCenter.add(craniumMesh);

    // Multi-part Ears (outer helix + inner lobe)
    const earGeo = new THREE.SphereGeometry(0.019, 12, 10);
    const earLobeGeo = new THREE.SphereGeometry(0.008, 10, 8);
    const buildEar = (side: -1 | 1) => {
      const earGroup = new THREE.Group();
      earGroup.position.set(side * 0.083, -0.009, -0.007);
      earGroup.rotation.y = side * 0.24;
      const helix = new THREE.Mesh(earGeo, bodySkinMat);
      helix.scale.set(0.30, 0.94, 0.56);
      const lobe = new THREE.Mesh(earLobeGeo, bodySkinMat);
      lobe.position.set(0, -0.016, 0.001);
      lobe.scale.set(0.42, 0.65, 0.55);
      earGroup.add(helix, lobe);
      return earGroup;
    };
    headCenter.add(buildEar(-1), buildEar(1));

    // Lifelike Almond Eyes, Upper Crease & Sculpted Eyelash Fans
    const eyeGeo = new THREE.SphereGeometry(0.0140, 22, 18);
    eyeGeo.rotateY(-Math.PI / 2);

    const upperLidGeo = new THREE.SphereGeometry(0.0150, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
    const lowerLidGeo = new THREE.SphereGeometry(0.0148, 18, 10, 0, Math.PI * 2, Math.PI * 0.66, Math.PI * 0.34);

    const lashBaseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.0138, 0.0012, 0.0045),
      new THREE.Vector3(-0.0055, 0.0068, 0.0140),
      new THREE.Vector3(0.0055, 0.0068, 0.0140),
      new THREE.Vector3(0.0138, 0.0012, 0.0045),
    ]);
    const lashBaseGeo = new THREE.TubeGeometry(lashBaseCurve, 14, 0.0009, 6, false);
    const singleLashGeo = new THREE.ConeGeometry(0.00055, 0.0052, 5);

    this.geometries.push(
      craniumGeo,
      earGeo,
      earLobeGeo,
      eyeGeo,
      upperLidGeo,
      lowerLidGeo,
      lashBaseGeo,
      singleLashGeo
    );

    const buildEyeUnit = (side: -1 | 1) => {
      const socketGroup = new THREE.Group();
      socketGroup.position.set(side * 0.0325, 0.011, 0.076);
      headCenter.add(socketGroup);

      const eyeBallPivot = new THREE.Group();
      const eyeMesh = new THREE.Mesh(eyeGeo, eyeMat);
      eyeBallPivot.add(eyeMesh);
      socketGroup.add(eyeBallPivot);

      const upperLid = new THREE.Group();
      upperLid.rotation.x = -0.54;
      const upperLidSkin = new THREE.Mesh(upperLidGeo, eyelidMat);
      upperLid.add(upperLidSkin);

      // Base lash line + 9 fanned individual lashes angled subtly outward
      const lashRim = new THREE.Mesh(lashBaseGeo, lashMat);
      lashRim.rotation.x = 0.48;
      lashRim.position.y = 0.0010;
      upperLid.add(lashRim);

      for (let l = 0; l < 9; l++) {
        const u = l / 8; // 0..1 across eye width
        const pt = lashBaseCurve.getPoint(u);
        const lashHair = new THREE.Mesh(singleLashGeo, lashMat);
        lashHair.position.copy(pt);
        lashHair.position.z += 0.0016;
        lashHair.position.y += 0.0014;
        lashHair.rotation.x = 0.85;
        lashHair.rotation.z = -(u - 0.5) * 0.55 - side * 0.08;
        lashRim.add(lashHair);
      }
      socketGroup.add(upperLid);

      const lowerLid = new THREE.Mesh(lowerLidGeo, eyelidMat);
      lowerLid.rotation.x = 0.20;
      socketGroup.add(lowerLid);

      return { eyeBallPivot, upperLid, lowerLid };
    };

    const leftEye = buildEyeUnit(-1);
    const rightEye = buildEyeUnit(1);
    this.eyeLeftPivot = leftEye.eyeBallPivot;
    this.eyeRightPivot = rightEye.eyeBallPivot;
    this.eyelidUpperL = leftEye.upperLid;
    this.eyelidUpperR = rightEye.upperLid;
    this.eyelidLowerL = leftEye.lowerLid;
    this.eyelidLowerR = rightEye.lowerLid;

    // Natural Textured Feathered Eyebrows
    const browCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.013, 0.0315, 0.086),
      new THREE.Vector3(-0.031, 0.0370, 0.082),
      new THREE.Vector3(-0.047, 0.0325, 0.072),
    ]);
    const browCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.013, 0.0315, 0.086),
      new THREE.Vector3(0.031, 0.0370, 0.082),
      new THREE.Vector3(0.047, 0.0325, 0.072),
    ]);
    const browGeoL = new THREE.TubeGeometry(browCurveL, 14, 0.0017, 6, false);
    const browGeoR = new THREE.TubeGeometry(browCurveR, 14, 0.0017, 6, false);
    this.browLeft = new THREE.Mesh(browGeoL, browMat);
    this.browRight = new THREE.Mesh(browGeoR, browMat);
    headCenter.add(this.browLeft, this.browRight);

    // Sculpted Mouth, Cupid's Bow Lips, Teeth & Inner Cavity
    this.mouthRigGroup = new THREE.Group();
    this.mouthRigGroup.position.set(0, -0.040, 0.084);
    headCenter.add(this.mouthRigGroup);

    const cavityGeo = new THREE.SphereGeometry(0.0155, 14, 10);
    this.innerMouthMesh = new THREE.Mesh(cavityGeo, innerMouthMat);
    this.innerMouthMesh.scale.set(1.08, 0.54, 0.36);
    this.innerMouthMesh.position.set(0, -0.001, -0.006);
    this.mouthRigGroup.add(this.innerMouthMesh);

    const teethCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.016, 0.0012, -0.002),
      new THREE.Vector3(-0.007, 0.0012, 0.0024),
      new THREE.Vector3(0.007, 0.0012, 0.0024),
      new THREE.Vector3(0.016, 0.0012, -0.002),
    ]);
    const teethGeo = new THREE.TubeGeometry(teethCurve, 12, 0.0024, 6, false);
    this.teethUpperMesh = new THREE.Mesh(teethGeo, teethMat);
    this.teethUpperMesh.position.set(0, 0.0005, -0.0015);
    this.mouthRigGroup.add(this.teethUpperMesh);

    const upperLipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.0255, 0.0040, -0.0052),
      new THREE.Vector3(-0.012, 0.0024, 0.0038),
      new THREE.Vector3(-0.0038, 0.0034, 0.0054),
      new THREE.Vector3(0.0, 0.0022, 0.0057),
      new THREE.Vector3(0.0038, 0.0034, 0.0054),
      new THREE.Vector3(0.012, 0.0024, 0.0038),
      new THREE.Vector3(0.0255, 0.0040, -0.0052),
    ]);
    const upperLipGeo = new THREE.TubeGeometry(upperLipCurve, 22, 0.0028, 8, false);
    this.upperLipMesh = new THREE.Mesh(upperLipGeo, lipMat);
    this.mouthRigGroup.add(this.upperLipMesh);

    this.jawChinGroup = new THREE.Group();
    this.mouthRigGroup.add(this.jawChinGroup);

    const lowerLipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.024, 0.0028, -0.0052),
      new THREE.Vector3(-0.0115, -0.0028, 0.0036),
      new THREE.Vector3(0.0, -0.0038, 0.0052),
      new THREE.Vector3(0.0115, -0.0028, 0.0036),
      new THREE.Vector3(0.024, 0.0028, -0.0052),
    ]);
    const lowerLipGeo = new THREE.TubeGeometry(lowerLipCurve, 20, 0.0034, 8, false);
    this.lowerLipMesh = new THREE.Mesh(lowerLipGeo, lipMat);
    this.jawChinGroup.add(this.lowerLipMesh);

    this.geometries.push(browGeoL, browGeoR, cavityGeo, teethGeo, upperLipGeo, lowerLipGeo);

    // 7. Realistic Layered Dark-Espresso Hairstyle with Fine Face-Framing Strands
    const hairGroup = new THREE.Group();
    headCenter.add(hairGroup);

    const scalpGeo = new THREE.SphereGeometry(0.100, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.50);
    const scalpMesh = new THREE.Mesh(scalpGeo, hairMat);
    scalpMesh.scale.set(1.03, 1.05, 1.05);
    scalpMesh.position.set(0, 0.020, -0.017);
    scalpMesh.rotation.x = -0.25;
    hairGroup.add(scalpMesh);

    const buildHairRibbon = (points: THREE.Vector3[], radius: number, flatZ = 0.52) => {
      const curve = new THREE.CatmullRomCurve3(points);
      const geo = new THREE.TubeGeometry(curve, 18, radius, 8, false);
      this.geometries.push(geo);
      const mesh = new THREE.Mesh(geo, hairMat);
      mesh.scale.set(1.04, 1.0, flatZ);
      return mesh;
    };

    // Soft side-parted temple hair waves + fine wispy cheek strands
    const bangL = buildHairRibbon(
      [
        new THREE.Vector3(0.010, 0.108, 0.004),
        new THREE.Vector3(-0.056, 0.086, 0.040),
        new THREE.Vector3(-0.088, 0.036, 0.044),
        new THREE.Vector3(-0.095, -0.028, 0.035),
        new THREE.Vector3(-0.091, -0.105, 0.024),
      ],
      0.019
    );
    const bangR = buildHairRibbon(
      [
        new THREE.Vector3(0.010, 0.108, 0.004),
        new THREE.Vector3(0.062, 0.084, 0.040),
        new THREE.Vector3(0.090, 0.035, 0.044),
        new THREE.Vector3(0.096, -0.028, 0.035),
        new THREE.Vector3(0.091, -0.105, 0.024),
      ],
      0.019
    );
    // Fine temple baby-hair strands for organic hairline realism
    const wispL = buildHairRibbon(
      [
        new THREE.Vector3(-0.044, 0.082, 0.051),
        new THREE.Vector3(-0.072, 0.040, 0.057),
        new THREE.Vector3(-0.080, -0.014, 0.051),
      ],
      0.0055,
      0.65
    );
    const wispR = buildHairRibbon(
      [
        new THREE.Vector3(0.048, 0.080, 0.051),
        new THREE.Vector3(0.075, 0.038, 0.057),
        new THREE.Vector3(0.082, -0.014, 0.051),
      ],
      0.0055,
      0.65
    );
    hairGroup.add(bangL, bangR, wispL, wispR);

    this.hairFlowBack = new THREE.Group();
    hairGroup.add(this.hairFlowBack);

    const backNapeCurtain = buildHairRibbon(
      [
        new THREE.Vector3(0, 0.088, -0.032),
        new THREE.Vector3(0, 0.015, -0.095),
        new THREE.Vector3(0, -0.090, -0.106),
        new THREE.Vector3(0, -0.195, -0.084),
      ],
      0.044,
      0.38
    );
    this.hairFlowBack.add(backNapeCurtain);

    const backStrandOffsets = [-0.084, -0.060, -0.036, -0.012, 0.012, 0.036, 0.060, 0.084];
    for (let i = 0; i < backStrandOffsets.length; i++) {
      const ox = backStrandOffsets[i];
      const depthZ = -0.068 - (1 - Math.abs(ox) / 0.095) * 0.032;
      const spreadBottom = Math.abs(ox) < 0.04 ? 1.05 : 1.32;
      const strand = buildHairRibbon(
        [
          new THREE.Vector3(ox * 0.65, 0.088, -0.024),
          new THREE.Vector3(ox * 1.06, 0.020, depthZ),
          new THREE.Vector3(ox * 1.15, -0.082, depthZ - 0.008),
          new THREE.Vector3(ox * spreadBottom, -0.195, depthZ + 0.014),
        ],
        0.028
      );
      this.hairFlowBack.add(strand);
    }

    // Layered side locks resting naturally forward on collarbones
    this.hairLockLeft = buildHairRibbon(
      [
        new THREE.Vector3(-0.081, 0.028, 0.024),
        new THREE.Vector3(-0.096, -0.060, 0.022),
        new THREE.Vector3(-0.100, -0.140, 0.036),
        new THREE.Vector3(-0.088, -0.200, 0.052),
      ],
      0.016
    );
    this.hairLockRight = buildHairRibbon(
      [
        new THREE.Vector3(0.081, 0.028, 0.024),
        new THREE.Vector3(0.096, -0.060, 0.022),
        new THREE.Vector3(0.100, -0.140, 0.036),
        new THREE.Vector3(0.088, -0.200, 0.052),
      ],
      0.016
    );
    this.hairFlowBack.add(this.hairLockLeft, this.hairLockRight);

    this.geometries.push(scalpGeo);

    // Disable XR reticle raycast capture across avatar anatomy so no pointer dot sits on chest/face
    this.traverse((node) => {
      const xbNode = node as THREE.Object3D & { xb?: { pointerEvents?: string } };
      xbNode.xb = { ...(xbNode.xb ?? {}), pointerEvents: 'none' };
    });

    // Apply default outfit immediately
    this.setOutfit(DEFAULT_OUTFIT_ID);
  }

  private buildAllSevenOutfits(mats: {
    denimMat: THREE.Material;
    casualTopMat: THREE.Material;
    traditionalSuitMat: THREE.Material;
    kurtiMat: THREE.Material;
    shirtPoplinMat: THREE.Material;
    trouserMat: THREE.Material;
    salwarKameezMat: THREE.Material;
    dupattaMat: THREE.Material;
    jacketMat: THREE.Material;
    partyDressMat: THREE.Material;
    goldAccentMat: THREE.Material;
    leatherBeltMat: THREE.Material;
    silverMetalMat: THREE.Material;
  }): void {
    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };

    const addBelt = (
      parent: THREE.Group,
      y: number,
      beltMat: THREE.Material,
      buckleMat: THREE.Material
    ) => {
      const beltGeo = regGeo(new THREE.TorusGeometry(0.115, 0.0085, 8, 34));
      const belt = new THREE.Mesh(beltGeo, beltMat);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1.03, 0.69, 1);
      belt.position.set(0, y, 0);
      parent.add(belt);

      const buckleGeo = regGeo(new THREE.BoxGeometry(0.024, 0.020, 0.008));
      const buckle = new THREE.Mesh(buckleGeo, buckleMat);
      buckle.position.set(0, y, 0.082);
      parent.add(buckle);
    };

    // 1. Casual Jeans and Top
    const casualGroup = new THREE.Group();
    casualGroup.name = 'outfit_casual_jeans_top';
    const casualTopGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0048,
        minY: -0.258,
        maxY: 0.008,
        bustLift: 1.0,
        neckline: 'modest_round',
      })
    );
    const casualJeansGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0064,
        minY: -0.450,
        maxY: -0.238,
        bustLift: 0.85,
      })
    );
    casualGroup.add(
      new THREE.Mesh(casualTopGeo, mats.casualTopMat),
      new THREE.Mesh(casualJeansGeo, mats.denimMat)
    );
    addBelt(casualGroup, -0.242, mats.leatherBeltMat, mats.goldAccentMat);
    this.registerOutfitGroup('casual_jeans_top', casualGroup);

    // 2. Traditional Suit (Structured maroon blazer + ivory blouse + matching formal bottoms)
    const tradGroup = new THREE.Group();
    tradGroup.name = 'outfit_traditional_suit';
    const tradBlouseGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0048,
        minY: -0.340,
        maxY: 0.012,
        bustLift: 1.0,
        neckline: 'modest_v',
      })
    );
    const tradJacketGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0098,
        minY: -0.370,
        maxY: 0.014,
        bustLift: 1.0,
        thetaStart: 0.34,
        thetaLength: Math.PI * 2 - 0.68,
      })
    );
    const tradBottomGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0062,
        minY: -0.450,
        maxY: -0.265,
        bustLift: 0.85,
      })
    );
    tradGroup.add(
      new THREE.Mesh(tradBlouseGeo, mats.shirtPoplinMat),
      new THREE.Mesh(tradJacketGeo, mats.traditionalSuitMat),
      new THREE.Mesh(tradBottomGeo, mats.traditionalSuitMat)
    );
    // Tailored lapels + antique gold buttons
    for (const side of [-1, 1] as const) {
      const lapelCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.048, 0.006, 0.064),
        new THREE.Vector3(side * 0.046, -0.065, 0.104),
        new THREE.Vector3(side * 0.024, -0.158, 0.114),
      ]);
      const lapelGeo = regGeo(new THREE.TubeGeometry(lapelCurve, 16, 0.013, 8, false));
      const lapel = new THREE.Mesh(lapelGeo, mats.traditionalSuitMat);
      lapel.scale.set(1, 1, 0.45);
      tradGroup.add(lapel);
    }
    const suitBtnGeo = regGeo(new THREE.SphereGeometry(0.0052, 10, 8));
    for (const yBtn of [-0.215, -0.262]) {
      const btn = new THREE.Mesh(suitBtnGeo, mats.goldAccentMat);
      btn.scale.set(1, 1, 0.55);
      btn.position.set(0.032, yBtn, 0.088);
      tradGroup.add(btn);
    }
    this.registerOutfitGroup('traditional_suit', tradGroup);

    // 3. Kurti and Jeans (Emerald-teal flared kurti with gold neck trim + indigo denim jeans)
    const kurtiGroup = new THREE.Group();
    kurtiGroup.name = 'outfit_kurti_jeans';
    const kurtiGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0072,
        minY: -0.392,
        maxY: 0.014,
        bustLift: 1.0,
        neckline: 'modest_v',
        flareAtBottom: 0.022,
      })
    );
    const kurtiJeansGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0046,
        minY: -0.450,
        maxY: -0.340,
        bustLift: 0.8,
      })
    );
    const placketCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.056, 0.095),
      new THREE.Vector3(0, -0.115, 0.112),
      new THREE.Vector3(0, -0.175, 0.110),
    ]);
    const placketGeo = regGeo(new THREE.TubeGeometry(placketCurve, 10, 0.0065, 6, false));
    const placket = new THREE.Mesh(placketGeo, mats.goldAccentMat);
    placket.scale.set(1, 1, 0.45);

    kurtiGroup.add(
      new THREE.Mesh(kurtiJeansGeo, mats.denimMat),
      new THREE.Mesh(kurtiGeo, mats.kurtiMat),
      placket
    );
    this.registerOutfitGroup('kurti_jeans', kurtiGroup);

    // 4. Shirt and Trousers (Crisp ivory button-down + wrap collar + tailored dark trousers + belt)
    const shirtGroup = new THREE.Group();
    shirtGroup.name = 'outfit_shirt_trousers';
    const shirtGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0052,
        minY: -0.258,
        maxY: 0.016,
        bustLift: 1.0,
        neckline: 'modest_v',
      })
    );
    const trouserGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0068,
        minY: -0.450,
        maxY: -0.236,
        bustLift: 0.85,
      })
    );
    const shirtCollarBandGeo = regGeo(new THREE.TorusGeometry(0.056, 0.0095, 8, 28));
    const shirtCollarBand = new THREE.Mesh(shirtCollarBandGeo, mats.shirtPoplinMat);
    shirtCollarBand.rotation.x = Math.PI / 2 + 0.14;
    shirtCollarBand.scale.set(1.04, 0.88, 1.0);
    shirtCollarBand.position.set(0, 0.012, -0.002);

    shirtGroup.add(
      new THREE.Mesh(shirtGeo, mats.shirtPoplinMat),
      new THREE.Mesh(trouserGeo, mats.trouserMat),
      shirtCollarBand
    );
    // Pointed Shirt Collar Wings
    for (const side of [-1, 1] as const) {
      const collarCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.044, 0.012, 0.024),
        new THREE.Vector3(side * 0.036, -0.004, 0.066),
        new THREE.Vector3(side * 0.014, -0.024, 0.082),
      ]);
      const collarGeo = regGeo(new THREE.TubeGeometry(collarCurve, 12, 0.0095, 6, false));
      const collar = new THREE.Mesh(collarGeo, mats.shirtPoplinMat);
      collar.scale.set(1, 1, 0.45);
      shirtGroup.add(collar);
    }
    const shirtBtnGeo = regGeo(new THREE.SphereGeometry(0.0036, 8, 8));
    for (const yBtn of [-0.070, -0.125, -0.180, -0.228]) {
      const btn = new THREE.Mesh(shirtBtnGeo, mats.silverMetalMat);
      btn.scale.set(1, 1, 0.5);
      const zBtn = yBtn > -0.17 ? 0.114 : 0.095;
      btn.position.set(0, yBtn, zBtn);
      shirtGroup.add(btn);
    }
    addBelt(shirtGroup, -0.240, mats.leatherBeltMat, mats.silverMetalMat);
    this.registerOutfitGroup('shirt_trousers', shirtGroup);

    // 5. Salwar Suit (Magenta-rose embroidered kameez + pleated salwar waist + sculpted draped silk dupatta)
    const salwarGroup = new THREE.Group();
    salwarGroup.name = 'outfit_salwar_suit';
    const kameezGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0070,
        minY: -0.392,
        maxY: 0.014,
        bustLift: 1.0,
        neckline: 'modest_round',
        flareAtBottom: 0.016,
      })
    );
    const salwarBottomGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0052,
        minY: -0.450,
        maxY: -0.338,
        bustLift: 0.85,
        pleatAmplitude: 0.0038,
      })
    );
    // Ornate Zari Neckline Collar Trim hugging modest neckline
    const zariNeckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.044, 0.002, 0.056),
      new THREE.Vector3(-0.022, -0.036, 0.084),
      new THREE.Vector3(0, -0.048, 0.090),
      new THREE.Vector3(0.022, -0.036, 0.084),
      new THREE.Vector3(0.044, 0.002, 0.056),
    ]);
    const zariNeckGeo = regGeo(new THREE.TubeGeometry(zariNeckCurve, 18, 0.0046, 6, false));

    // Sculpted 3D Draped Silk Dupatta flowing prominently over left shoulder across bust to right waist/hip
    const dupattaGeo = regGeo(
      buildDrapedScarfGeometry(
        [
          new THREE.Vector3(-0.116, -0.155, -0.088), // back left shoulder fall
          new THREE.Vector3(-0.114, 0.022, -0.004), // top of left shoulder
          new THREE.Vector3(-0.088, -0.026, 0.098), // upper front left chest
          new THREE.Vector3(-0.018, -0.138, 0.132), // diagonal across bust
          new THREE.Vector3(0.062, -0.248, 0.106), // right waist cross
          new THREE.Vector3(0.132, -0.352, 0.064), // right hip side drape
          new THREE.Vector3(0.120, -0.438, -0.028), // back right hem fall
        ],
        0.036
      )
    );
    const dupattaMesh = new THREE.Mesh(dupattaGeo, mats.dupattaMat);

    salwarGroup.add(
      new THREE.Mesh(salwarBottomGeo, mats.salwarKameezMat),
      new THREE.Mesh(kameezGeo, mats.salwarKameezMat),
      new THREE.Mesh(zariNeckGeo, mats.goldAccentMat),
      dupattaMesh
    );
    this.registerOutfitGroup('salwar_suit', salwarGroup);

    // 6. Jacket and Jeans (Structured plum-charcoal zip jacket over crisp tee + denim jeans)
    const jacketGroup = new THREE.Group();
    jacketGroup.name = 'outfit_jacket_jeans';
    const jacketInnerTeeGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0048,
        minY: -0.265,
        maxY: 0.012,
        bustLift: 1.0,
        neckline: 'modest_round',
      })
    );
    const motoJacketGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0102,
        minY: -0.278,
        maxY: 0.014,
        bustLift: 1.0,
        thetaStart: 0.30,
        thetaLength: Math.PI * 2 - 0.60,
      })
    );
    const jacketJeansGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0064,
        minY: -0.450,
        maxY: -0.238,
        bustLift: 0.85,
      })
    );
    jacketGroup.add(
      new THREE.Mesh(jacketJeansGeo, mats.denimMat),
      new THREE.Mesh(jacketInnerTeeGeo, mats.shirtPoplinMat),
      new THREE.Mesh(motoJacketGeo, mats.jacketMat)
    );
    for (const side of [-1, 1] as const) {
      const zipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.042, 0.004, 0.068),
        new THREE.Vector3(side * 0.036, -0.105, 0.114),
        new THREE.Vector3(side * 0.032, -0.272, 0.088),
      ]);
      const zipGeo = regGeo(new THREE.TubeGeometry(zipCurve, 16, 0.0032, 6, false));
      jacketGroup.add(new THREE.Mesh(zipGeo, mats.silverMetalMat));
    }
    addBelt(jacketGroup, -0.242, mats.trouserMat, mats.silverMetalMat);
    this.registerOutfitGroup('jacket_jeans', jacketGroup);

    // 7. Elegant Party Dress (Midnight sapphire satin sweetheart bodice + flared pleated A-line skirt + gold sash)
    const partyGroup = new THREE.Group();
    partyGroup.name = 'outfit_party_dress';
    const dressBodiceGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0052,
        minY: -0.245,
        maxY: -0.032,
        bustLift: 1.04,
        neckline: 'sweetheart',
      })
    );
    const dressSkirtGeo = regGeo(
      buildSculptedTorsoGeometry({
        radialOffset: 0.0064,
        minY: -0.450,
        maxY: -0.235,
        bustLift: 0.9,
        flareAtBottom: 0.056,
        pleatAmplitude: 0.0046,
      })
    );
    const goldSashGeo = regGeo(new THREE.TorusGeometry(0.116, 0.011, 8, 36));
    const goldSash = new THREE.Mesh(goldSashGeo, mats.goldAccentMat);
    goldSash.rotation.x = Math.PI / 2;
    goldSash.scale.set(1.02, 0.69, 1);
    goldSash.position.set(0, -0.238, 0);

    const claspGeo = regGeo(new THREE.OctahedronGeometry(0.012, 1));
    const clasp = new THREE.Mesh(claspGeo, mats.goldAccentMat);
    clasp.scale.set(1.1, 0.9, 0.45);
    clasp.position.set(0, -0.238, 0.083);

    // Delicate shoulder straps holding sweetheart bodice gracefully above skin surface
    for (const side of [-1, 1] as const) {
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.068, -0.062, 0.094),
        new THREE.Vector3(side * 0.084, 0.010, 0.006),
        new THREE.Vector3(side * 0.068, -0.060, -0.072),
      ]);
      const strapGeo = regGeo(new THREE.TubeGeometry(strapCurve, 12, 0.0045, 6, false));
      partyGroup.add(new THREE.Mesh(strapGeo, mats.partyDressMat));
    }

    partyGroup.add(
      new THREE.Mesh(dressBodiceGeo, mats.partyDressMat),
      new THREE.Mesh(dressSkirtGeo, mats.partyDressMat),
      goldSash,
      clasp
    );
    this.registerOutfitGroup('party_dress', partyGroup);
  }

  private registerOutfitGroup(id: OutfitId, group: THREE.Group): void {
    group.visible = false;
    this.outfitGroups.set(id, group);
    this.chestBreathGroup.add(group);
  }

  getOutfitId(): OutfitId {
    return this.currentOutfitId;
  }

  setOutfit(outfitId: OutfitId): void {
    const resolved: OutfitOption = getOutfitById(outfitId);
    this.currentOutfitId = resolved.id;

    for (const [id, group] of this.outfitGroups.entries()) {
      group.visible = id === resolved.id;
    }

    const sleeveMat = this.sleeveMaterials.get(resolved.id);
    const cuffMat = this.cuffMaterials.get(resolved.id);

    for (const rig of this.armSleeves) {
      if (sleeveMat) {
        rig.capMesh.material = sleeveMat;
        rig.capMesh.traverse((child) => {
          if (child instanceof THREE.Mesh) child.material = sleeveMat;
        });
        rig.shoulderDomeMesh.material = sleeveMat;
        rig.upperThreeQuarterMesh.material = sleeveMat;
        rig.forearmThreeQuarterMesh.material = sleeveMat;
        rig.forearmFullMesh.material = sleeveMat;
      }
      if (cuffMat) {
        rig.cuffMesh.material = cuffMat;
      }

      const style = resolved.sleeveStyle;
      rig.capMesh.visible = style === 'cap';
      rig.shoulderDomeMesh.visible = style === 'three_quarter' || style === 'full';
      rig.upperThreeQuarterMesh.visible = style === 'three_quarter' || style === 'full';
      rig.forearmThreeQuarterMesh.visible = style === 'three_quarter';
      rig.forearmFullMesh.visible = style === 'full';
      rig.cuffMesh.visible = style === 'full';
    }

    const legSpec = this.legMaterialMap.get(resolved.id);
    if (legSpec) {
      for (const leg of this.legOutfits) {
        for (const gm of leg.garmentMeshes) {
          gm.material = legSpec.legMat;
        }
        leg.shoeMesh.material = legSpec.shoeMat;
      }
      if (this.partySkirtExtension) {
        this.partySkirtExtension.visible = legSpec.skirtExtVisible;
      }
    }
  }

  setNavigationTarget(
    x: number,
    z: number,
    yaw: number,
    posture: Exclude<CharacterPosture, 'walking'>
  ): void {
    this.locomotion.targetX = x;
    this.locomotion.targetZ = z;
    this.locomotion.targetYaw = yaw;
    this.locomotion.desiredPosture = posture;
  }

  teleportTo(
    x: number,
    z: number,
    yaw: number,
    posture: Exclude<CharacterPosture, 'walking'>
  ): void {
    this.locomotion.x = x;
    this.locomotion.z = z;
    this.locomotion.yaw = yaw;
    this.locomotion.targetX = x;
    this.locomotion.targetZ = z;
    this.locomotion.targetYaw = yaw;
    this.locomotion.desiredPosture = posture;
    this.locomotion.isMoving = false;
    this.locomotion.seatedRatio = posture === 'sitting' || posture === 'typing' ? 1 : 0;
    this.locomotion.typingRatio = posture === 'typing' ? 1 : 0;
  }

  setStandingMode(posture: CharacterPosture): void {
    if (posture === 'walking') {
      this.locomotion.desiredPosture = 'standing';
    } else {
      this.locomotion.desiredPosture = posture;
    }
  }

  getLocomotionState(): Readonly<CharacterLocomotionState> {
    return this.locomotion;
  }

  setAgentState(state: AgentState, voiceLevel = 0): void {
    this.agentState = state;
    this.voiceLevel = Math.max(0, Math.min(1, voiceLevel));
  }

  setSpeechVisemes(visemes: VisemeWeights, boundaryPulse = 0): void {
    this.currentVisemes = visemes;
    this.speechBoundaryPulse = Math.max(0, Math.min(1, boundaryPulse));
  }

  updateFrame(rawDt: number): void {
    const dt = Math.max(0.001, Math.min(rawDt, 0.05));
    this.elapsed += dt;

    // 0. Full-Body Locomotion, Walking, Turning, Sitting & Typing Pose
    stepCharacterLocomotion(this.locomotion, dt);
    const locPose = computeLocomotionPose(this.locomotion, this.elapsed);
    this.position.set(this.locomotion.x, 0, this.locomotion.z);
    this.rootRigGroup.rotation.y = this.locomotion.yaw + locPose.strideSwayYaw;
    this.pelvisGroup.position.y = 0.86 + locPose.rootYOffset;
    this.pelvisGroup.rotation.x = locPose.pelvisPitch;

    this.leftHipPivot.rotation.x = locPose.leftHipPitch;
    this.rightHipPivot.rotation.x = locPose.rightHipPitch;
    this.leftKneePivot.rotation.x = locPose.leftKneePitch;
    this.rightKneePivot.rotation.x = locPose.rightKneePitch;
    this.leftAnklePivot.rotation.x = locPose.leftAnklePitch;
    this.rightAnklePivot.rotation.x = locPose.rightAnklePitch;

    // 1. Compute animation targets from pure state & audio math
    const breathing = computeBreathingState(this.elapsed, this.agentState);
    const expr = computeExpressionTargets(this.agentState, this.elapsed, this.voiceLevel);
    const lipTarget = computeLipAnimationFromVisemes(
      this.currentVisemes,
      this.agentState,
      this.elapsed,
      this.speechBoundaryPulse
    );
    const blink = this.blinkMachine.update(
      dt,
      this.agentState === 'speaking' || this.agentState === 'listening'
    );

    // 2. Smooth frame-rate independent damping
    const fastLerp = 1 - Math.exp(-22 * dt);
    const medLerp = 1 - Math.exp(-8.5 * dt);
    const slowLerp = 1 - Math.exp(-4.5 * dt);

    this.smoothedJaw = THREE.MathUtils.lerp(this.smoothedJaw, lipTarget.jawDrop, fastLerp);
    this.smoothedWidth = THREE.MathUtils.lerp(this.smoothedWidth, lipTarget.mouthWidth, fastLerp);
    this.smoothedPucker = THREE.MathUtils.lerp(this.smoothedPucker, lipTarget.lipPucker, fastLerp);
    this.smoothedSmile = THREE.MathUtils.lerp(this.smoothedSmile, expr.smile, medLerp);

    this.smoothedHeadPitch = THREE.MathUtils.lerp(this.smoothedHeadPitch, expr.headPitch, slowLerp);
    this.smoothedHeadYaw = THREE.MathUtils.lerp(this.smoothedHeadYaw, expr.headYaw, slowLerp);
    this.smoothedHeadRoll = THREE.MathUtils.lerp(this.smoothedHeadRoll, expr.headRoll, slowLerp);
    this.smoothedBrowLift = THREE.MathUtils.lerp(this.smoothedBrowLift, expr.browLift, medLerp);
    this.smoothedBrowFurrow = THREE.MathUtils.lerp(this.smoothedBrowFurrow, expr.browFurrow, medLerp);
    this.smoothedEyeX = THREE.MathUtils.lerp(this.smoothedEyeX, expr.eyeLookX, medLerp);
    this.smoothedEyeY = THREE.MathUtils.lerp(this.smoothedEyeY, expr.eyeLookY, medLerp);
    this.smoothedGesture = THREE.MathUtils.lerp(this.smoothedGesture, expr.gestureEnergy, slowLerp);
    this.smoothedAmbient = THREE.MathUtils.lerp(this.smoothedAmbient, expr.holoIntensity, medLerp);

    // 3. Apply Breathing & Upper Body Sway + Posture Pitch
    this.torsoPivot.rotation.x = breathing.torsoPitch + locPose.torsoPitch;
    this.torsoPivot.rotation.y = breathing.torsoSway;
    this.chestBreathGroup.scale.set(
      1 + breathing.chestExpand * 0.45,
      1,
      1 + breathing.chestExpand * 1.12
    );

    // 4. Apply Head Movement & Soft Hair Follow
    this.headPivot.rotation.set(
      this.smoothedHeadPitch + breathing.torsoPitch * 0.4,
      this.smoothedHeadYaw,
      this.smoothedHeadRoll
    );
    this.hairFlowBack.rotation.z = -this.smoothedHeadRoll * 0.42;
    this.hairLockLeft.rotation.z =
      Math.sin(this.elapsed * 1.3) * 0.014 - this.smoothedHeadRoll * 0.34;
    this.hairLockRight.rotation.z =
      -Math.sin(this.elapsed * 1.3) * 0.014 - this.smoothedHeadRoll * 0.34;

    // 5. Apply Expressive Eyes & Natural Blinking + Smile Squint
    this.eyeLeftPivot.rotation.set(-this.smoothedEyeY, this.smoothedEyeX, 0);
    this.eyeRightPivot.rotation.set(-this.smoothedEyeY, this.smoothedEyeX, 0);

    const blinkAngle = THREE.MathUtils.lerp(-0.54, 0.24, blink);
    this.eyelidUpperL.rotation.x = blinkAngle;
    this.eyelidUpperR.rotation.x = blinkAngle;
    const smileSquint = this.smoothedSmile * 0.12;
    this.eyelidLowerL.rotation.x = 0.20 - smileSquint - blink * 0.12;
    this.eyelidLowerR.rotation.x = 0.20 - smileSquint - blink * 0.12;

    // Eyebrows
    const browY = this.smoothedBrowLift * 0.0055 - this.smoothedBrowFurrow * 0.003;
    this.browLeft.position.y = browY;
    this.browRight.position.y = browY;
    this.browLeft.rotation.z = -this.smoothedBrowFurrow * 0.12 + this.smoothedBrowLift * 0.06;
    this.browRight.rotation.z = this.smoothedBrowFurrow * 0.12 - this.smoothedBrowLift * 0.06;

    // 6. Apply Real-Time Lip Sync & Smile
    const jawDropMm = this.smoothedJaw * 0.015;
    const widthScale = 0.92 + this.smoothedWidth * 0.22 - this.smoothedPucker * 0.22;
    this.upperLipMesh.scale.set(
      widthScale,
      1 + this.smoothedSmile * 0.14,
      1 + this.smoothedPucker * 0.35
    );
    this.upperLipMesh.position.y = this.smoothedJaw * 0.002 + this.smoothedSmile * 0.0012;

    this.jawChinGroup.position.y = -jawDropMm;
    this.jawChinGroup.position.z = -jawDropMm * 0.22;
    this.lowerLipMesh.scale.set(
      widthScale * 0.98,
      1 + this.smoothedJaw * 0.22,
      1 + this.smoothedPucker * 0.4
    );

    const mouthVis = THREE.MathUtils.clamp(this.smoothedJaw * 4.5 + this.smoothedSmile * 0.45, 0, 1);
    this.innerMouthMesh.visible = mouthVis > 0.06;
    this.innerMouthMesh.scale.set(0.95 * widthScale, 0.35 + this.smoothedJaw * 0.85, 0.42);
    this.innerMouthMesh.position.y = -jawDropMm * 0.42;
    this.teethUpperMesh.visible = this.smoothedJaw > 0.07 || this.smoothedSmile > 0.36;

    // 7. Apply Natural Shoulder, Arm & Hand Gestures blended smoothly with Walking / Typing
    const waveA = Math.sin(this.elapsed * 2.1);
    const waveB = Math.cos(this.elapsed * 1.6);
    const g = this.smoothedGesture;

    let shLX = 0.08 - g * (0.14 + waveA * 0.08);
    let shLZ = -0.15 - breathing.shoulderRise * 2.5 - g * 0.05;
    let elLX = -0.80 - g * (0.28 + waveB * 0.16);
    let elLZ = 0.34 + g * 0.08;
    let wrLX = g * waveA * 0.14;
    let wrLY = -0.26 - g * 0.24;

    let shRX = 0.08 - g * (0.16 - waveA * 0.08);
    let shRY = 0;
    let shRZ = 0.15 + breathing.shoulderRise * 2.5 + g * 0.05;
    let elRX = -0.80 - g * (0.32 - waveB * 0.18);
    let elRY = 0;
    let elRZ = -0.34 - g * 0.08;
    let wrRX = -g * waveA * 0.14;
    let wrRY = 0.26 + g * 0.24;

    if (this.agentState === 'thinking' || this.agentState === 'planning') {
      shLX = 0.08;
      shLZ = -0.15 - breathing.shoulderRise * 2;
      elLX = -0.80;
      elLZ = 0.34;
      wrLX = 0;
      wrLY = -0.26;
      shRX = -0.22;
      shRY = -0.12;
      shRZ = 0.16 + breathing.shoulderRise * 2;
      elRX = -1.35;
      elRY = 0.18;
      elRZ = -0.32;
      wrRX = 0.18;
      wrRY = 0.15;
    }

    const motionWeight = this.locomotion.isMoving
      ? 1.0
      : this.locomotion.typingRatio;
    if (motionWeight > 0.02) {
      shLX = THREE.MathUtils.lerp(shLX, locPose.leftShoulderPitch, motionWeight);
      shRX = THREE.MathUtils.lerp(shRX, locPose.rightShoulderPitch, motionWeight);
      elLX = THREE.MathUtils.lerp(elLX, locPose.leftElbowPitch, motionWeight);
      elRX = THREE.MathUtils.lerp(elRX, locPose.rightElbowPitch, motionWeight);
      shLZ = THREE.MathUtils.lerp(shLZ, -0.09, motionWeight);
      shRZ = THREE.MathUtils.lerp(shRZ, 0.09, motionWeight);
      elLZ = THREE.MathUtils.lerp(elLZ, 0.08, motionWeight);
      elRZ = THREE.MathUtils.lerp(elRZ, -0.08, motionWeight);
    }

    this.shoulderLeftPivot.rotation.set(shLX, 0, shLZ);
    this.elbowLeftPivot.rotation.set(elLX, 0, elLZ);
    this.wristLeftPivot.rotation.set(wrLX, wrLY, g * 0.12 * (1 - motionWeight));

    this.shoulderRightPivot.rotation.set(shRX, shRY, shRZ);
    this.elbowRightPivot.rotation.set(elRX, elRY, elRZ);
    this.wristRightPivot.rotation.set(wrRX, wrRY, -g * 0.12 * (1 - motionWeight));

    // 8. Soft Studio Ambient Continuity
    this.studioBackdropMat.uniforms.uTime.value = this.elapsed;
    this.studioBackdropMat.uniforms.uIntensity.value = this.smoothedAmbient;
    this.floorShadowMat.uniforms.uOpacity.value = 0.24 + this.smoothedAmbient * 0.20;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.textures.dispose();
  }
}
