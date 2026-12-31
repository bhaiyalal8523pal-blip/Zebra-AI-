import * as THREE from 'three';
import { ROOM_LIGHTING_PRESETS, WORKSTATION_METADATA } from '../constants';
import type { ZyvraSnapshot } from '../modules/AiAgentModule';
import type { RoomLightingPresetId, WorkstationId } from '../types';

export interface WorkstationInteractPayload {
  workstationId: Exclude<WorkstationId, 'overview'>;
  part: 'monitor' | 'keyboard' | 'mouse' | 'chair' | 'tower';
}

export interface WorkstationRig {
  id: Exclude<WorkstationId, 'overview'>;
  label: string;
  shortTag: string;
  accentColor: THREE.Color;
  group: THREE.Group;
  monitorGroup: THREE.Group;
  monitorFrameMat: THREE.MeshStandardMaterial;
  screenCanvas: HTMLCanvasElement;
  screenCtx: CanvasRenderingContext2D | null;
  screenTexture: THREE.CanvasTexture;
  keyboardGroup: THREE.Group;
  mouseGroup: THREE.Group;
  chairGroup: THREE.Group;
  rgbStripMat: THREE.MeshStandardMaterial;
  seatWorldPos: THREE.Vector3;
  seatFacingYaw: number;
  cameraFocusPos: THREE.Vector3;
  cameraFocusLook: THREE.Vector3;
  hoverAmount: number;
  keyBounce: number;
  mouseBounce: number;
}

const STATION_LAYOUT: Array<{
  id: Exclude<WorkstationId, 'overview'>;
  angleDeg: number;
  radius: number;
}> = [
  { id: 'coding', angleDeg: -102, radius: 2.85 },
  { id: 'android', angleDeg: -68, radius: 2.88 },
  { id: 'photo', angleDeg: -34, radius: 2.95 },
  { id: 'assistant', angleDeg: 0, radius: 2.95 },
  { id: 'video', angleDeg: 34, radius: 2.95 },
  { id: 'website', angleDeg: 68, radius: 2.88 },
  { id: 'music', angleDeg: 102, radius: 2.85 },
];

function createFloorGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(139, 92, 246, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 32; i < 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createWallSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#050816';
    ctx.fillRect(0, 0, 1024, 256);

    const grad = ctx.createLinearGradient(80, 0, 944, 0);
    grad.addColorStop(0, '#22d3ee');
    grad.addColorStop(0.5, '#818cf8');
    grad.addColorStop(1, '#f43f5e');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 988, 220);

    ctx.font = 'bold 92px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = grad;
    ctx.fillText('JEBRA AI', 512, 108);

    ctx.font = '600 28px Inter, system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('NEURAL 3D WORKSTATION OPERATING ENVIRONMENT', 512, 184);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds and animates the Futuristic 3D Gaming Computer Room with 7 interactive workstations,
 * desks, chairs, monitors, keyboards, mice, RGB lighting presets, and ambient particles.
 */
export class JebraRoomBuilder extends THREE.Group {
  readonly workstations = new Map<Exclude<WorkstationId, 'overview'>, WorkstationRig>();
  readonly interactiveMeshes: THREE.Object3D[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  private floorRingMat!: THREE.MeshStandardMaterial;
  private ceilingRingMat!: THREE.MeshStandardMaterial;
  private wallLedMats: THREE.MeshStandardMaterial[] = [];
  private accentPointLeft!: THREE.PointLight;
  private accentPointRight!: THREE.PointLight;
  private ambientDust!: THREE.Points;

  private activePresetId: RoomLightingPresetId = 'cyber_cyan';
  private activeIntensity = 1.0;
  private screenUpdateCursor = 0;
  private screenDrawClock = 0;

  constructor() {
    super();
    this.name = 'JEBRA AI 3D Gaming Room';
    this.buildArchitecture();
    this.buildWorkstations();
    this.buildAmbientParticles();
    this.applyLightingPreset('cyber_cyan', 1.0);
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private regMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildArchitecture(): void {
    // 1. Cyber Reflective Floor
    const floorTex = createFloorGridTexture();
    this.textures.push(floorTex);
    const floorMat = this.regMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.34,
        metalness: 0.42,
      })
    );
    const floorGeo = this.regGeo(new THREE.CircleGeometry(7.2, 48));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.xb = { pointerEvents: 'none' };
    this.add(floor);

    // Inner hero platform ring under JEBRA's standing spot
    const centerPadGeo = this.regGeo(new THREE.CylinderGeometry(0.95, 1.02, 0.018, 40));
    const centerPadMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b1224,
        roughness: 0.25,
        metalness: 0.65,
      })
    );
    const centerPad = new THREE.Mesh(centerPadGeo, centerPadMat);
    centerPad.position.set(0, 0.009, -0.35);
    centerPad.xb = { pointerEvents: 'none' };
    this.add(centerPad);

    this.floorRingMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    const heroRingGeo = this.regGeo(new THREE.TorusGeometry(0.98, 0.014, 8, 56));
    const heroRing = new THREE.Mesh(heroRingGeo, this.floorRingMat);
    heroRing.rotation.x = Math.PI / 2;
    heroRing.position.set(0, 0.018, -0.35);
    heroRing.xb = { pointerEvents: 'none' };
    this.add(heroRing);

    // Outer room neon ring
    const outerRingGeo = this.regGeo(new THREE.TorusGeometry(4.45, 0.022, 8, 72));
    const outerRing = new THREE.Mesh(outerRingGeo, this.floorRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.set(0, 0.012, -0.35);
    outerRing.xb = { pointerEvents: 'none' };
    this.add(outerRing);

    // 2. Full 360° Curved Acoustic Cyber Wall (prevents external simulator walls from showing at extreme angles)
    const wallGeo = this.regGeo(
      new THREE.CylinderGeometry(5.8, 5.8, 4.2, 48, 1, true, 0, Math.PI * 2)
    );
    const wallMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x070c1c,
        roughness: 0.78,
        metalness: 0.18,
        side: THREE.BackSide,
      })
    );
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, 2.1, -0.35);
    wall.xb = { pointerEvents: 'none' };
    this.add(wall);

    // Dark Futuristic Ceiling Canopy (eliminates external skybox/room leaks)
    const canopyGeo = this.regGeo(new THREE.CircleGeometry(6.8, 48));
    const canopyMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x040713,
        roughness: 0.85,
        metalness: 0.2,
        side: THREE.DoubleSide,
      })
    );
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.rotation.x = Math.PI / 2;
    canopy.position.set(0, 3.82, -0.35);
    canopy.xb = { pointerEvents: 'none' };
    this.add(canopy);

    // Glowing Wall Neon Sign ("JEBRA AI")
    const signTex = createWallSignTexture();
    this.textures.push(signTex);
    const signMat = this.regMat(new THREE.MeshBasicMaterial({ map: signTex }));
    const signGeo = this.regGeo(new THREE.PlaneGeometry(2.65, 0.66));
    const signMesh = new THREE.Mesh(signGeo, signMat);
    signMesh.position.set(0, 2.78, -5.62);
    signMesh.xb = { pointerEvents: 'none' };
    this.add(signMesh);

    // Vertical RGB wall pillars
    const pillarGeo = this.regGeo(new THREE.BoxGeometry(0.055, 3.6, 0.065));
    const ledAngles = [-95, -55, -20, 20, 55, 95];
    ledAngles.forEach((deg, idx) => {
      const rad = THREE.MathUtils.degToRad(deg);
      const px = Math.sin(rad) * 5.6;
      const pz = -0.35 - Math.cos(rad) * 5.6;
      const ledMat = this.regMat(
        new THREE.MeshStandardMaterial({
          color: idx % 2 === 0 ? 0x06b6d4 : 0x7c3aed,
          emissive: idx % 2 === 0 ? 0x06b6d4 : 0x7c3aed,
          emissiveIntensity: 1.4,
        })
      );
      this.wallLedMats.push(ledMat);
      const pillar = new THREE.Mesh(pillarGeo, ledMat);
      pillar.position.set(px, 1.85, pz);
      pillar.lookAt(0, 1.85, -0.35);
      pillar.xb = { pointerEvents: 'none' };
      this.add(pillar);
    });

    // 3. Ceiling Halo Beam & Radial Ribs
    this.ceilingRingMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x7c3aed,
        emissive: 0x7c3aed,
        emissiveIntensity: 1.4,
      })
    );
    const ceilGeo = this.regGeo(new THREE.TorusGeometry(3.35, 0.032, 10, 64));
    const ceilRing = new THREE.Mesh(ceilGeo, this.ceilingRingMat);
    ceilRing.rotation.x = Math.PI / 2;
    ceilRing.position.set(0, 3.62, -0.55);
    ceilRing.xb = { pointerEvents: 'none' };
    this.add(ceilRing);

    const beamGeo = this.regGeo(new THREE.BoxGeometry(0.06, 0.05, 5.4));
    for (const angle of [-0.65, 0, 0.65]) {
      const beam = new THREE.Mesh(beamGeo, wallMat);
      beam.position.set(0, 3.74, -0.45);
      beam.rotation.y = angle;
      beam.xb = { pointerEvents: 'none' };
      this.add(beam);
    }

    // 4. Dynamic RGB Accent Point Lights (non-shadow for WebGL compatibility)
    this.accentPointLeft = new THREE.PointLight(0x06b6d4, 2.2, 8.5);
    this.accentPointLeft.position.set(-2.6, 2.2, -0.4);
    this.add(this.accentPointLeft);

    this.accentPointRight = new THREE.PointLight(0x7c3aed, 2.2, 8.5);
    this.accentPointRight.position.set(2.6, 2.2, -0.4);
    this.add(this.accentPointRight);
  }

  private buildWorkstations(): void {
    // Shared materials & geometries across workstations for low draw-call footprint
    const deskTopMat = this.regMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.55 })
    );
    const metalDarkMat = this.regMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.72 })
    );
    const chairLeatherMat = this.regMat(
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.12 })
    );
    const mousePadMat = this.regMat(
      new THREE.MeshStandardMaterial({ color: 0x090d1a, roughness: 0.85, metalness: 0.05 })
    );

    const deskTopGeo = this.regGeo(new THREE.BoxGeometry(1.18, 0.045, 0.62));
    const deskLegGeo = this.regGeo(new THREE.BoxGeometry(0.05, 0.72, 0.48));
    const deskEdgeStripGeo = this.regGeo(new THREE.BoxGeometry(1.19, 0.016, 0.63));
    const standNeckGeo = this.regGeo(new THREE.BoxGeometry(0.06, 0.24, 0.05));
    const standFootGeo = this.regGeo(new THREE.BoxGeometry(0.24, 0.02, 0.16));
    const monitorBackGeo = this.regGeo(new THREE.BoxGeometry(0.86, 0.50, 0.032));
    const screenPlaneGeo = this.regGeo(new THREE.PlaneGeometry(0.81, 0.45));
    const kbBaseGeo = this.regGeo(new THREE.BoxGeometry(0.38, 0.022, 0.14));
    const kbKeyBlockGeo = this.regGeo(new THREE.BoxGeometry(0.35, 0.012, 0.11));
    const mousePadGeo = this.regGeo(new THREE.BoxGeometry(0.24, 0.005, 0.20));
    const mouseBodyGeo = this.regGeo(new THREE.BoxGeometry(0.062, 0.028, 0.105));
    const pcTowerGeo = this.regGeo(new THREE.BoxGeometry(0.20, 0.42, 0.36));
    const pcFanRingGeo = this.regGeo(new THREE.TorusGeometry(0.055, 0.007, 8, 22));
    const seatGeo = this.regGeo(new THREE.BoxGeometry(0.46, 0.07, 0.44));
    const backRestGeo = this.regGeo(new THREE.BoxGeometry(0.42, 0.56, 0.07));
    const stemGeo = this.regGeo(new THREE.CylinderGeometry(0.028, 0.032, 0.40, 12));
    const baseHubGeo = this.regGeo(new THREE.CylinderGeometry(0.24, 0.26, 0.035, 5));
    const armRestGeo = this.regGeo(new THREE.BoxGeometry(0.055, 0.035, 0.24));

    const metaMap = new Map(WORKSTATION_METADATA.map((m) => [m.id, m]));

    for (const layout of STATION_LAYOUT) {
      const meta = metaMap.get(layout.id);
      if (!meta) continue;

      const rad = THREE.MathUtils.degToRad(layout.angleDeg);
      const px = Math.sin(rad) * layout.radius;
      const pz = -0.35 - Math.cos(rad) * layout.radius;

      const stationGroup = new THREE.Group();
      stationGroup.name = `Workstation_${layout.id}`;
      stationGroup.position.set(px, 0, pz);
      // Orient station +Z local axis directly toward room center (0, 0, -0.35)
      const deskYaw = Math.atan2(0 - px, -0.35 - pz);
      stationGroup.rotation.y = deskYaw;
      this.add(stationGroup);

      const accentColor = new THREE.Color(meta.accentHex);
      const rgbStripMat = this.regMat(
        new THREE.MeshStandardMaterial({
          color: accentColor,
          emissive: accentColor,
          emissiveIntensity: 1.35,
          roughness: 0.25,
        })
      );

      // Desk structure
      const top = new THREE.Mesh(deskTopGeo, deskTopMat);
      top.position.set(0, 0.74, 0);
      top.xb = { pointerEvents: 'none' };
      const strip = new THREE.Mesh(deskEdgeStripGeo, rgbStripMat);
      strip.position.set(0, 0.728, 0);
      strip.xb = { pointerEvents: 'none' };
      const legL = new THREE.Mesh(deskLegGeo, metalDarkMat);
      legL.position.set(-0.52, 0.36, 0);
      legL.xb = { pointerEvents: 'none' };
      const legR = new THREE.Mesh(deskLegGeo, metalDarkMat);
      legR.position.set(0.52, 0.36, 0);
      legR.xb = { pointerEvents: 'none' };
      stationGroup.add(top, strip, legL, legR);

      // Monitor + Dynamic Screen CanvasTexture
      const monitorGroup = new THREE.Group();
      monitorGroup.position.set(0, 0.76, -0.14);
      stationGroup.add(monitorGroup);

      const foot = new THREE.Mesh(standFootGeo, metalDarkMat);
      foot.position.set(0, 0.01, 0);
      foot.xb = { pointerEvents: 'none' };
      const neck = new THREE.Mesh(standNeckGeo, metalDarkMat);
      neck.position.set(0, 0.13, -0.04);
      neck.xb = { pointerEvents: 'none' };
      monitorGroup.add(foot, neck);

      const monitorFrameMat = this.regMat(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: accentColor,
          emissiveIntensity: 0.25,
          roughness: 0.3,
          metalness: 0.7,
        })
      );
      const bezel = new THREE.Mesh(monitorBackGeo, monitorFrameMat);
      bezel.position.set(0, 0.36, 0);
      bezel.userData.jebraInteract = {
        workstationId: layout.id,
        part: 'monitor',
      } satisfies WorkstationInteractPayload;
      this.interactiveMeshes.push(bezel);
      monitorGroup.add(bezel);

      const screenCanvas = document.createElement('canvas');
      screenCanvas.width = 512;
      screenCanvas.height = 300;
      const screenCtx = screenCanvas.getContext('2d');
      const screenTexture = new THREE.CanvasTexture(screenCanvas);
      screenTexture.colorSpace = THREE.SRGBColorSpace;
      this.textures.push(screenTexture);

      const screenMat = this.regMat(new THREE.MeshBasicMaterial({ map: screenTexture }));
      const screenMesh = new THREE.Mesh(screenPlaneGeo, screenMat);
      screenMesh.position.set(0, 0.36, 0.018);
      screenMesh.userData.jebraInteract = {
        workstationId: layout.id,
        part: 'monitor',
      } satisfies WorkstationInteractPayload;
      this.interactiveMeshes.push(screenMesh);
      monitorGroup.add(screenMesh);

      // Interactive RGB Mechanical Keyboard
      const keyboardGroup = new THREE.Group();
      keyboardGroup.position.set(-0.08, 0.773, 0.15);
      const kbBase = new THREE.Mesh(kbBaseGeo, metalDarkMat);
      const kbKeys = new THREE.Mesh(kbKeyBlockGeo, rgbStripMat);
      kbKeys.position.set(0, 0.012, 0);
      kbBase.userData.jebraInteract = { workstationId: layout.id, part: 'keyboard' };
      kbKeys.userData.jebraInteract = { workstationId: layout.id, part: 'keyboard' };
      keyboardGroup.add(kbBase, kbKeys);
      this.interactiveMeshes.push(kbBase, kbKeys);
      stationGroup.add(keyboardGroup);

      // Interactive Mouse + Pad
      const pad = new THREE.Mesh(mousePadGeo, mousePadMat);
      pad.position.set(0.26, 0.765, 0.15);
      pad.xb = { pointerEvents: 'none' };
      stationGroup.add(pad);

      const mouseGroup = new THREE.Group();
      mouseGroup.position.set(0.26, 0.782, 0.15);
      const mouseMesh = new THREE.Mesh(mouseBodyGeo, rgbStripMat);
      mouseMesh.userData.jebraInteract = { workstationId: layout.id, part: 'mouse' };
      mouseGroup.add(mouseMesh);
      this.interactiveMeshes.push(mouseMesh);
      stationGroup.add(mouseGroup);

      // Gaming PC Tower with RGB Fans on right desk edge
      const pcTower = new THREE.Mesh(pcTowerGeo, metalDarkMat);
      pcTower.position.set(0.47, 0.97, -0.08);
      pcTower.userData.jebraInteract = { workstationId: layout.id, part: 'tower' };
      this.interactiveMeshes.push(pcTower);
      stationGroup.add(pcTower);

      for (const fy of [0.87, 1.02]) {
        const fan = new THREE.Mesh(pcFanRingGeo, rgbStripMat);
        fan.position.set(0.47, fy, 0.105);
        fan.xb = { pointerEvents: 'none' };
        stationGroup.add(fan);
      }

      // Ergonomic Gaming Chair tucked smoothly in front of desk (+Z local)
      const chairGroup = new THREE.Group();
      chairGroup.position.set(0, 0, 0.56);
      stationGroup.add(chairGroup);

      const baseHub = new THREE.Mesh(baseHubGeo, metalDarkMat);
      baseHub.position.set(0, 0.03, 0);
      const stem = new THREE.Mesh(stemGeo, metalDarkMat);
      stem.position.set(0, 0.22, 0);
      const seat = new THREE.Mesh(seatGeo, chairLeatherMat);
      seat.position.set(0, 0.44, 0);
      seat.userData.jebraInteract = { workstationId: layout.id, part: 'chair' };
      const backRest = new THREE.Mesh(backRestGeo, chairLeatherMat);
      backRest.position.set(0, 0.75, 0.20);
      backRest.rotation.x = 0.08;
      backRest.userData.jebraInteract = { workstationId: layout.id, part: 'chair' };
      const trimBand = new THREE.Mesh(
        this.regGeo(new THREE.BoxGeometry(0.43, 0.05, 0.08)),
        rgbStripMat
      );
      trimBand.position.set(0, 0.92, 0.205);
      trimBand.xb = { pointerEvents: 'none' };
      const armL = new THREE.Mesh(armRestGeo, metalDarkMat);
      armL.position.set(-0.24, 0.58, 0.02);
      const armR = new THREE.Mesh(armRestGeo, metalDarkMat);
      armR.position.set(0.24, 0.58, 0.02);

      chairGroup.add(baseHub, stem, seat, backRest, trimBand, armL, armR);
      this.interactiveMeshes.push(seat, backRest);

      // World-space targets for character seating & damped workstation camera zoom
      stationGroup.updateMatrixWorld(true);
      const seatWorldPos = new THREE.Vector3(0, 0, 0.54);
      stationGroup.localToWorld(seatWorldPos);
      seatWorldPos.y = 0;

      // Facing the monitor means facing opposite local +Z -> deskYaw + PI
      const seatFacingYaw = deskYaw + Math.PI;

      const cameraFocusPos = new THREE.Vector3(0.18, 1.38, 1.34);
      stationGroup.localToWorld(cameraFocusPos);

      const cameraFocusLook = new THREE.Vector3(0, 1.12, -0.14);
      stationGroup.localToWorld(cameraFocusLook);

      const rig: WorkstationRig = {
        id: layout.id,
        label: meta.label,
        shortTag: meta.shortTag,
        accentColor,
        group: stationGroup,
        monitorGroup,
        monitorFrameMat,
        screenCanvas,
        screenCtx,
        screenTexture,
        keyboardGroup,
        mouseGroup,
        chairGroup,
        rgbStripMat,
        seatWorldPos,
        seatFacingYaw,
        cameraFocusPos,
        cameraFocusLook,
        hoverAmount: 0,
        keyBounce: 0,
        mouseBounce: 0,
      };
      this.workstations.set(layout.id, rig);
      this.drawMonitorScreen(rig, 0, null);
    }
  }

  private buildAmbientParticles(): void {
    const count = 88;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 * 3;
      const r = 1.1 + ((i * 37) % 36) * 0.1;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = 0.25 + ((i * 19) % 28) * 0.1;
      positions[i * 3 + 2] = -0.35 + Math.sin(angle) * r;
    }
    const geo = this.regGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = this.regMat(
      new THREE.PointsMaterial({
        color: 0x67e8f9,
        size: 0.032,
        transparent: true,
        opacity: 0.55,
      })
    );
    this.ambientDust = new THREE.Points(geo, mat);
    this.ambientDust.xb = { pointerEvents: 'none' };
    this.add(this.ambientDust);
  }

  applyLightingPreset(presetId: RoomLightingPresetId, intensity = 1.0): void {
    this.activePresetId = presetId;
    this.activeIntensity = intensity;
    const preset =
      ROOM_LIGHTING_PRESETS.find((p) => p.id === presetId) ?? ROOM_LIGHTING_PRESETS[0];

    const c1 = new THREE.Color(preset.primaryHex);
    const c2 = new THREE.Color(preset.secondaryHex);

    this.floorRingMat.color.copy(c1);
    this.floorRingMat.emissive.copy(c1);
    this.floorRingMat.emissiveIntensity = 1.3 * intensity;

    this.ceilingRingMat.color.copy(c2);
    this.ceilingRingMat.emissive.copy(c2);
    this.ceilingRingMat.emissiveIntensity = 1.2 * intensity;

    this.accentPointLeft.color.copy(c1);
    this.accentPointLeft.intensity = 2.0 * intensity;
    this.accentPointRight.color.copy(c2);
    this.accentPointRight.intensity = 2.0 * intensity;

    this.wallLedMats.forEach((mat, i) => {
      const col = i % 2 === 0 ? c1 : c2;
      mat.color.copy(col);
      mat.emissive.copy(col);
      mat.emissiveIntensity = 1.25 * intensity;
    });

    if (this.ambientDust?.material instanceof THREE.PointsMaterial) {
      this.ambientDust.material.color.copy(c1);
    }
  }

  pulseInteraction(id: Exclude<WorkstationId, 'overview'>, part: WorkstationInteractPayload['part']): void {
    const rig = this.workstations.get(id);
    if (!rig) return;
    if (part === 'keyboard') rig.keyBounce = 1;
    else if (part === 'mouse') rig.mouseBounce = 1;
    else rig.hoverAmount = 1;
  }

  update(dt: number, elapsed: number, snap: ZyvraSnapshot | null): void {
    // 1. Subtle ambient dust float
    if (this.ambientDust) {
      this.ambientDust.rotation.y = elapsed * 0.04;
      this.ambientDust.position.y = Math.sin(elapsed * 0.8) * 0.04;
    }

    // 2. Active lighting pulse check
    if (
      snap &&
      (snap.roomLightingPreset !== this.activePresetId ||
        Math.abs(snap.roomLightingIntensity - this.activeIntensity) > 0.01)
    ) {
      this.applyLightingPreset(snap.roomLightingPreset, snap.roomLightingIntensity);
    }

    // 3. Per-workstation hover glow & keyboard/mouse click animations
    const activeWs = snap?.activeWorkstation ?? 'overview';
    for (const rig of this.workstations.values()) {
      const isActive = rig.id === activeWs;
      const targetGlow = isActive ? 0.85 : 0.24 + rig.hoverAmount * 0.45;
      rig.monitorFrameMat.emissiveIntensity +=
        (targetGlow - rig.monitorFrameMat.emissiveIntensity) * Math.min(1, dt * 8);
      rig.hoverAmount = Math.max(0, rig.hoverAmount - dt * 2.2);

      if (rig.keyBounce > 0) {
        rig.keyBounce = Math.max(0, rig.keyBounce - dt * 4.5);
      }
      const typingOffset =
        isActive && snap?.characterPosture === 'typing'
          ? Math.abs(Math.sin(elapsed * 14)) * -0.005
          : 0;
      rig.keyboardGroup.position.y = 0.773 - rig.keyBounce * 0.009 + typingOffset;

      if (rig.mouseBounce > 0) {
        rig.mouseBounce = Math.max(0, rig.mouseBounce - dt * 4.5);
      }
      rig.mouseGroup.position.y = 0.782 - rig.mouseBounce * 0.007;
      rig.mouseGroup.position.x = 0.26 + Math.sin(elapsed * 2.5) * (isActive ? 0.012 : 0);
    }

    // 4. Staggered live monitor canvas redraw (~every 120ms for 1 desk at a time)
    this.screenDrawClock += dt;
    if (this.screenDrawClock >= 0.12) {
      this.screenDrawClock = 0;
      const ids = Array.from(this.workstations.keys());
      const nextId = ids[this.screenUpdateCursor % ids.length];
      this.screenUpdateCursor++;
      const rig = this.workstations.get(nextId);
      if (rig) {
        this.drawMonitorScreen(rig, elapsed, snap);
      }
    }
  }

  private drawMonitorScreen(
    rig: WorkstationRig,
    elapsed: number,
    snap: ZyvraSnapshot | null
  ): void {
    const ctx = rig.screenCtx;
    if (!ctx) return;

    const w = rig.screenCanvas.width;
    const h = rig.screenCanvas.height;
    const accent = `#${rig.accentColor.getHexString()}`;
    const isSelected = snap?.activeWorkstation === rig.id;

    // Dark screen base
    ctx.fillStyle = '#040816';
    ctx.fillRect(0, 0, w, h);

    // Header bar
    ctx.fillStyle = isSelected ? accent : '#0f172a';
    ctx.fillRect(0, 0, w, 44);
    ctx.fillStyle = isSelected ? '#040816' : accent;
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`JEBRA AI · ${rig.label.toUpperCase()}`, 18, 29);

    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(isSelected ? 'ACTIVE' : 'ONLINE', w - 18, 28);

    // Workstation-specific live animated preview
    ctx.textAlign = 'left';
    if (rig.id === 'music') {
      const bars = 16;
      const bw = (w - 64) / bars;
      for (let i = 0; i < bars; i++) {
        const amp = snap?.music.playing
          ? 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 8 + i * 0.7))
          : 0.2 + 0.35 * Math.abs(Math.sin(elapsed * 2 + i * 0.5));
        const bh = amp * 165;
        ctx.fillStyle = i % 2 === 0 ? accent : '#818cf8';
        ctx.fillRect(32 + i * bw + 3, h - 38 - bh, bw - 6, bh);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '16px monospace';
      ctx.fillText(`BPM: ${snap?.music.settings.bpm ?? 118} · 16-STEP DAW`, 24, 78);
    } else if (rig.id === 'coding') {
      const lines = [
        '01  import * as xb from "xrblocks";',
        '02  const engine = "JEBRA AI OS";',
        `03  files: ${snap?.coding.files.length ?? 3} · issues: ${snap?.coding.issues.length ?? 0}`,
        '04  function verifyCode() { return true; }',
        `05  pulse = ${(Math.sin(elapsed * 3) * 0.5 + 0.5).toFixed(2)}`,
      ];
      ctx.font = '15px monospace';
      lines.forEach((line, idx) => {
        ctx.fillStyle = idx === 2 ? '#34d399' : '#93c5fd';
        ctx.fillText(line, 24, 86 + idx * 32);
      });
    } else if (rig.id === 'photo') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 66, 200, 175);
      const grad = ctx.createLinearGradient(28, 66, 228, 241);
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(1, '#3b82f6');
      ctx.fillStyle = grad;
      ctx.fillRect(36, 74, 184, 159);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('BG REMOVE & EDIT', 250, 105);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '15px sans-serif';
      ctx.fillText(`Assets: ${snap?.studio.assets.length ?? 0}`, 250, 145);
      ctx.fillText('Filters · Crop · Upscale', 250, 178);
    } else if (rig.id === 'video') {
      ctx.fillStyle = '#131b35';
      ctx.fillRect(28, 66, w - 56, 130);
      ctx.fillStyle = accent;
      const playX = 48 + ((elapsed * 65) % (w - 110));
      ctx.fillRect(28, 212, w - 56, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(playX, 206, 8, 30);
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('STORYBOARD WEBM ENGINE', 46, 132);
    } else if (rig.id === 'android') {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 3;
      ctx.strokeRect(42, 64, 130, 210);
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(50, 74, 114, 190);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('Compose UI', 64, 112);
      ctx.fillText('Kotlin .zip', 200, 118);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '15px sans-serif';
      ctx.fillText('APK build requires SDK', 200, 154);
    } else if (rig.id === 'website') {
      ctx.fillStyle = '#111c3a';
      ctx.fillRect(28, 66, w - 56, 40);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(28, 116, 210, 140);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(252, 116, w - 280, 140);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('LIVE HTML / CSS / JS', 44, 92);
    } else {
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(`STATE: ${(snap?.agentState ?? 'idle').toUpperCase()}`, 28, 92);
      ctx.fillStyle = accent;
      ctx.font = '16px sans-serif';
      ctx.fillText(`18 Modules · Voice + Hindi/English`, 28, 132);
      const waveY = 205;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 28; x <= w - 28; x += 8) {
        const y = waveY + Math.sin(x * 0.05 + elapsed * 6) * (14 + (snap?.voiceLevel ?? 0.2) * 32);
        if (x === 28) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    rig.screenTexture.needsUpdate = true;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
