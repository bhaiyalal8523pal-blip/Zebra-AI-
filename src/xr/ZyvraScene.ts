import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import { CREATOR_IDENTITY } from '../constants';
import type { AiAgentModule, ZyvraSnapshot } from '../modules/AiAgentModule';
import type { AgentState, CharacterPosture, OutfitId, WorkstationId } from '../types';
import { JebraRoomBuilder, type WorkstationInteractPayload } from './JebraRoomBuilder';
import { getOutfitById } from './OutfitCatalog';
import { ZyvraFemaleAvatar } from './ZyvraFemaleAvatar';

/**
 * Main XR Blocks Scene Script for JEBRA AI.
 * Hosts the Futuristic 3D Gaming Computer Room with 7 interactive workstations,
 * full-body walking/sitting/typing female AI assistant (ZyvraFemaleAvatar),
 * dynamic RGB room lighting, damped camera focus/orbit, and XR Spatial UICards.
 */
export class ZyvraScene extends xb.Script {
  private room!: JebraRoomBuilder;
  private avatar!: ZyvraFemaleAvatar;

  private mainCard!: xb.UICard;
  private statusCard!: xb.UICard;
  private securityCard!: xb.UICard;

  private stateBadgeText!: xb.UIText;
  private mainResponseText!: xb.UIText;
  private progressBar!: xb.UIProgress;
  private progressLabel!: xb.UIText;
  private voiceButton!: xb.UIButton;

  private modulesSummaryText!: xb.UIText;
  private memorySummaryText!: xb.UIText;
  private historySummaryText!: xb.UIText;
  private outfitSummaryText!: xb.UIText;

  private securityActionText!: xb.UIText;
  private unsubscribe?: () => void;

  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private currentAgentState: AgentState = 'idle';
  private currentVoiceLevel = 0;
  private lastAppliedOutfit: OutfitId | null = null;
  private lastSnapshot: ZyvraSnapshot | null = null;
  private activeWorkstation: WorkstationId = 'overview';
  private lastPosture: CharacterPosture = 'standing';
  private drawerOpen = false;
  private outfitPanelOpen = false;
  private elapsed = 0;

  // Damped Camera Focus + Overview Orbit Controls (pre-allocated)
  private desiredCamPos = new THREE.Vector3(0, 1.54, 2.38);
  private desiredLookAt = new THREE.Vector3(0, 1.06, -0.78);
  private currentLookAt = new THREE.Vector3(0, 1.06, -0.78);
  private camInitialized = false;
  private orbitYaw = 0;
  private orbitPitch = 0.08;
  private orbitDistance = 2.75;

  private pointerDownPos = { x: 0, y: 0 };
  private isDraggingOrbit = false;
  private didDrag = false;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private boundCanvas: HTMLElement | null = null;

  private onResize = () => this.applyResponsiveLayout();
  private onPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
  private onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
  private onPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
  private onWheel = (e: WheelEvent) => this.handleWheel(e);

  constructor(private agent: AiAgentModule) {
    super();
  }

  init(): void {
    xb.ui.theme = 'grayGlass';
    document.body.dataset.zyvraAvatar = 'female-3d';
    document.body.dataset.jebraEnvironment = 'gaming-room-3d';

    this.setupStudioEnvironment();

    // Global soft studio & room illumination (zero shadow overhead on Software GL)
    this.add(new THREE.HemisphereLight(0xf1f5ff, 0x1e1b4b, 1.15));

    const keyLight = new THREE.DirectionalLight(0xfff5ea, 1.65);
    keyLight.position.set(1.4, 3.1, 2.6);
    this.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc4b5fd, 0.9);
    rimLight.position.set(-1.6, 2.6, -2.2);
    this.add(rimLight);

    // 1. Futuristic 3D Gaming Computer Room with 7 Workstations
    this.room = new JebraRoomBuilder();
    this.add(this.room);

    // 2. Full-Body Female AI Assistant grounded on the room floor (y = 0)
    this.avatar = new ZyvraFemaleAvatar();
    this.avatar.teleportTo(0, -0.35, 0, 'standing');
    this.add(this.avatar);

    // 3. Left & Right Spatial Consoles (positioned cleanly on outer room flanks in overview)
    this.stateBadgeText = new xb.UIText({
      text: 'IDLE · 18 MODULES ONLINE',
      style: {
        fontSize: 15,
        fontWeight: 'bold',
        color: '#67e8f9',
        textAlign: 'center',
      },
    });

    this.mainResponseText = new xb.UIText({
      text: CREATOR_IDENTITY.greetingEn,
      style: {
        width: '100%',
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#070b1a',
        fontSize: 14,
        lineHeight: 1.35,
        color: '#f8fafc',
        whiteSpace: 'pre-line',
        overflow: 'hidden',
      },
    });

    this.progressLabel = new xb.UIText({
      text: 'Ready — awaiting command (0%)',
      style: {
        fontSize: 13,
        color: '#c4b5fd',
      },
    });

    this.progressBar = new xb.UIProgress({
      ariaLabel: 'Autonomous task live progress',
      min: 0,
      max: 100,
      value: 0,
      style: {
        width: '100%',
        height: 10,
        borderRadius: 5,
      },
    });

    this.voiceButton = new xb.UIButton({
      label: 'Speak',
      icon: 'mic',
      style: { flexGrow: 1, backgroundColor: '#0891b2', color: '#ffffff' },
      onClick: () => {
        this.agent.toggleDictation();
      },
    });

    const modulesButton = new xb.UIButton({
      label: 'Control',
      icon: 'tune',
      style: { flexGrow: 1, backgroundColor: '#6d28d9', color: '#ffffff' },
      onClick: () => {
        this.agent.setDrawer(true, 'control');
      },
    });

    this.mainCard = new xb.UICard({
      size: { width: 0.42, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 10,
        padding: 14,
        backgroundColor: '#060a17',
      },
      children: [
        new xb.UIText({
          text: 'JEBRA AI · NEURAL OS',
          style: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', color: '#67e8f9' },
        }),
        this.stateBadgeText,
        this.mainResponseText,
        this.progressLabel,
        this.progressBar,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: [this.voiceButton, modulesButton],
        }),
        new xb.UIExitButton(),
      ],
    });
    this.mainCard.name = 'JEBRA AI Main Spatial Console';
    this.mainCard.position.set(-1.66, 1.44, -0.18);
    this.mainCard.rotation.y = 0.56;
    this.add(this.mainCard);

    this.modulesSummaryText = new xb.UIText({
      text: 'Station: Overview',
      style: { fontSize: 14, color: '#ddd6fe', whiteSpace: 'pre-line' },
    });
    this.memorySummaryText = new xb.UIText({
      text: `Creator: ${CREATOR_IDENTITY.creatorName}`,
      style: { fontSize: 13, color: '#e2e8f0', whiteSpace: 'pre-line' },
    });
    this.historySummaryText = new xb.UIText({
      text: 'History: 0 recorded tasks',
      style: { fontSize: 13, color: '#cbd5e1', whiteSpace: 'pre-line' },
    });
    this.outfitSummaryText = new xb.UIText({
      text: 'Outfit: Casual Jeans and Top',
      style: { fontSize: 13, color: '#fbcfe8', whiteSpace: 'pre-line' },
    });

    this.statusCard = new xb.UICard({
      size: { width: 0.42, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 9,
        padding: 14,
        backgroundColor: '#060a17',
      },
      children: [
        new xb.UIText({
          text: 'WORKSTATION TELEMETRY',
          style: { fontSize: 16, fontWeight: 'bold', color: '#67e8f9' },
        }),
        this.modulesSummaryText,
        this.memorySummaryText,
        this.historySummaryText,
        this.outfitSummaryText,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: [
            new xb.UIButton({
              label: 'Outfits',
              icon: 'checkroom',
              style: { flexGrow: 1, backgroundColor: '#be185d', color: '#ffffff' },
              onClick: () => this.agent.setOutfitPanelOpen(true),
            }),
            new xb.UIButton({
              label: 'Code IDE',
              icon: 'code',
              style: { flexGrow: 1, backgroundColor: '#5b21b6', color: '#ffffff' },
              onClick: () => this.agent.focusWorkstation('coding'),
            }),
          ],
        }),
      ],
    });
    this.statusCard.name = 'JEBRA AI Workstation Telemetry';
    this.statusCard.position.set(1.66, 1.44, -0.18);
    this.statusCard.rotation.y = -0.56;
    this.add(this.statusCard);

    this.securityActionText = new xb.UIText({
      text: 'Awaiting confirmation for sensitive action.',
      style: { fontSize: 14, color: '#e0e7ff', whiteSpace: 'pre-line' },
    });

    this.securityCard = new xb.UICard({
      size: { width: 0.46, height: 'auto' },
      manipulation: true,
      edge: true,
      visible: false,
      style: {
        flexDirection: 'column',
        gap: 10,
        padding: 14,
        backgroundColor: '#1e1b4b',
      },
      children: [
        new xb.UIText({
          text: 'SECURITY PERMISSION',
          style: { fontSize: 17, fontWeight: 'bold', color: '#c4b5fd' },
        }),
        this.securityActionText,
        new xb.UIPanel({
          style: { width: '100%', flexDirection: 'row', gap: 8 },
          children: [
            new xb.UIButton({
              label: 'Approve',
              icon: 'check_circle',
              style: { flexGrow: 1, backgroundColor: '#059669', color: '#ffffff' },
              onClick: () => this.agent.resolvePendingPermission(true),
            }),
            new xb.UIButton({
              label: 'Deny',
              icon: 'cancel',
              style: { flexGrow: 1, backgroundColor: '#dc2626', color: '#ffffff' },
              onClick: () => this.agent.resolvePendingPermission(false),
            }),
          ],
        }),
      ],
    });
    this.securityCard.name = 'JEBRA AI Spatial Security Card';
    this.securityCard.position.set(0, 1.55, -0.8);
    this.add(this.securityCard);

    this.bindCanvasEvents();
    this.applyResponsiveLayout();
    window.addEventListener('resize', this.onResize);
    this.unsubscribe = this.agent.subscribe((snap) => this.syncFromSnapshot(snap));
  }

  private bindCanvasEvents(): void {
    const canvas = xb.core?.renderer?.domElement;
    if (!canvas) return;
    this.boundCanvas = canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.isDraggingOrbit = true;
    this.didDrag = false;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDraggingOrbit || this.activeWorkstation !== 'overview' || this.drawerOpen) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 5) {
      this.didDrag = true;
      this.orbitYaw = THREE.MathUtils.clamp(this.orbitYaw - dx * 0.0045, -1.25, 1.25);
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.003, -0.05, 0.55);
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.updateCameraTargets();
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.isDraggingOrbit) return;
    this.isDraggingOrbit = false;
    if (!this.didDrag) {
      this.pickInteractiveObject(e.clientX, e.clientY);
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.activeWorkstation !== 'overview') return;
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance + e.deltaY * 0.0018, 1.55, 4.15);
    this.updateCameraTargets();
  }

  private pickInteractiveObject(clientX: number, clientY: number): void {
    const cam = xb.core?.camera;
    const canvas = this.boundCanvas;
    if (!cam || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, cam);

    const hits = this.raycaster.intersectObjects(this.room.interactiveMeshes, false);
    if (hits.length > 0) {
      const payload = hits[0].object.userData.jebraInteract as WorkstationInteractPayload | undefined;
      if (payload) {
        this.room.pulseInteraction(payload.workstationId, payload.part);
        this.agent.focusWorkstation(payload.workstationId, {
          posture: payload.part === 'chair' ? 'sitting' : 'typing',
        });
        return;
      }
    }

    const avatarHits = this.raycaster.intersectObject(this.avatar, true);
    if (avatarHits.length > 0) {
      this.agent.toggleDictation();
    }
  }

  private setupStudioEnvironment(): void {
    try {
      const renderer = xb.core?.renderer;
      const scene = xb.core?.scene;
      if (!(renderer instanceof THREE.WebGLRenderer) || !scene) return;

      const gl = renderer.getContext();
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : '';
      const isSoftwareGl = /SwiftShader|llvmpipe/i.test(rendererStr);

      if (!isSoftwareGl) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = this.envRenderTarget.texture;
        scene.environmentIntensity = 0.34;
        roomEnv.dispose();
        pmrem.dispose();
      }
    } catch {
      // Fallback cleanly to room lights
    }
  }

  private updateCameraTargets(): void {
    const isPortraitPhone = typeof window !== 'undefined' && window.innerWidth < 640;

    if (this.activeWorkstation === 'overview') {
      const dist = isPortraitPhone ? this.orbitDistance + 0.55 : this.orbitDistance;
      const cx = Math.sin(this.orbitYaw) * dist;
      const cz = -0.35 + Math.cos(this.orbitYaw) * dist;
      const cy = 1.38 + Math.sin(this.orbitPitch) * 1.1;

      this.desiredCamPos.set(cx, cy, cz);
      this.desiredLookAt.set(0, this.outfitPanelOpen ? 0.92 : 1.04, -0.78);
    } else {
      const rig = this.room.workstations.get(this.activeWorkstation);
      if (rig) {
        this.desiredCamPos.copy(rig.cameraFocusPos);
        this.desiredLookAt.copy(rig.cameraFocusLook);
      }
    }
  }

  private applyResponsiveLayout(): void {
    const isPortraitPhone = typeof window !== 'undefined' && window.innerWidth < 640;
    const showSideCards =
      !isPortraitPhone &&
      this.activeWorkstation === 'overview' &&
      !this.drawerOpen &&
      !this.outfitPanelOpen;

    this.mainCard.visible = showSideCards;
    this.statusCard.visible = showSideCards;
    this.updateCameraTargets();
  }

  private syncFromSnapshot(snap: ZyvraSnapshot): void {
    this.lastSnapshot = snap;
    this.currentAgentState = snap.agentState;
    this.currentVoiceLevel = snap.voiceLevel;
    this.avatar.setAgentState(snap.agentState, snap.voiceLevel);

    const wsChanged = this.activeWorkstation !== snap.activeWorkstation;
    const postureChanged = this.lastPosture !== snap.characterPosture;

    if (wsChanged || postureChanged) {
      this.activeWorkstation = snap.activeWorkstation;
      this.lastPosture = snap.characterPosture;

      if (snap.activeWorkstation === 'overview') {
        const p: Exclude<CharacterPosture, 'walking'> =
          snap.characterPosture === 'sitting' || snap.characterPosture === 'typing'
            ? snap.characterPosture
            : 'standing';
        this.avatar.setNavigationTarget(0, -0.35, 0, p);
      } else {
        const rig = this.room.workstations.get(snap.activeWorkstation);
        if (rig) {
          const p: Exclude<CharacterPosture, 'walking'> =
            snap.characterPosture === 'standing' ? 'standing' : snap.characterPosture === 'sitting' ? 'sitting' : 'typing';
          this.avatar.setNavigationTarget(
            rig.seatWorldPos.x,
            rig.seatWorldPos.z,
            rig.seatFacingYaw,
            p
          );
        }
      }
    }

    if (
      this.outfitPanelOpen !== snap.outfitPanelOpen ||
      this.drawerOpen !== snap.drawerOpen ||
      wsChanged
    ) {
      this.outfitPanelOpen = snap.outfitPanelOpen;
      this.drawerOpen = snap.drawerOpen;
      this.applyResponsiveLayout();
    }

    if (this.lastAppliedOutfit !== snap.currentOutfit) {
      this.lastAppliedOutfit = snap.currentOutfit;
      this.avatar.setOutfit(snap.currentOutfit);
      document.body.dataset.zyvraOutfit = snap.currentOutfit;
    }

    const activeCount = snap.modules.filter((m) => m.status === 'active').length;
    this.stateBadgeText.text = `${snap.agentState.toUpperCase()} · ${
      activeCount > 0 ? `${activeCount} ACTIVE` : `${snap.modules.length} MODULES READY`
    }`;

    const latestAssistant = [...snap.messages]
      .reverse()
      .find((m) => m.role === 'assistant' || m.role === 'system');
    if (latestAssistant) {
      const display = latestAssistant.textEn || latestAssistant.textHi;
      this.mainResponseText.text =
        display.length > 160 ? `${display.slice(0, 157)}...` : display;
    }

    this.progressBar.value = snap.progress.percent;
    this.progressLabel.text = `${snap.progress.activeModule}: ${snap.progress.percent}%`;
    this.voiceButton.label = snap.dictating ? 'Stop Mic' : 'Speak';

    this.modulesSummaryText.text = `Desk: ${snap.activeWorkstation.toUpperCase()} · Posture: ${snap.characterPosture}`;
    this.memorySummaryText.text = `User: ${snap.control.profile.userName} (${snap.control.profile.location})`;
    this.historySummaryText.text = `History: ${snap.history.length} tasks · Tier: ${snap.control.license.tier.toUpperCase()}`;
    const outfitMeta = getOutfitById(snap.currentOutfit);
    this.outfitSummaryText.text = `Outfit: ${outfitMeta.nameEn}`;

    if (snap.pendingPermission) {
      this.securityCard.visible = true;
      this.securityActionText.text = `${snap.pendingPermission.assessment.actionLabel}\n${snap.pendingPermission.assessment.reasonEn}`;
    } else {
      this.securityCard.visible = false;
    }
  }

  update(): void {
    const dt = Math.max(0.001, Math.min(xb.getDeltaTime(), 0.05));
    this.elapsed += dt;

    // 1. Update avatar lip-sync, expressions, walking & sitting kinematics
    const lip = this.agent.sampleAvatarLipSync(dt);
    const dynamicLevel = Math.max(this.currentVoiceLevel, lip.rms);
    this.avatar.setAgentState(this.currentAgentState, dynamicLevel);
    this.avatar.setSpeechVisemes(lip.visemes, lip.boundaryPulse);
    this.avatar.updateFrame(dt);

    // 2. Update 3D room ambient particles, RGB glow & animated monitor screens
    this.room.update(dt, this.elapsed, this.lastSnapshot);

    // 3. Smooth damped camera focus & zoom (skipped when headset XR tracking controls camera)
    const cam = xb.core?.camera;
    const isPresenting = Boolean(xb.core?.renderer?.xr?.isPresenting);
    if (cam && !isPresenting) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      if (!this.camInitialized) {
        this.camInitialized = true;
        cam.position.copy(this.desiredCamPos);
        this.currentLookAt.copy(this.desiredLookAt);
      } else {
        cam.position.lerp(this.desiredCamPos, alpha);
        this.currentLookAt.lerp(this.desiredLookAt, alpha);
      }
      cam.lookAt(this.currentLookAt);
    }
  }

  onSelectEnd(event: xb.SelectEvent): void {
    const hitPayload = event.target?.userData?.jebraInteract as
      | WorkstationInteractPayload
      | undefined;
    if (hitPayload) {
      this.room.pulseInteraction(hitPayload.workstationId, hitPayload.part);
      this.agent.focusWorkstation(hitPayload.workstationId, {
        posture: hitPayload.part === 'chair' ? 'sitting' : 'typing',
      });
      event.stopPropagation();
      return;
    }
    if (xb.objectIsDescendantOf(event.target, this.avatar)) {
      this.agent.toggleDictation();
      event.stopPropagation();
    }
  }

  dispose(): void {
    delete document.body.dataset.zyvraAvatar;
    delete document.body.dataset.zyvraOutfit;
    delete document.body.dataset.jebraEnvironment;
    window.removeEventListener('resize', this.onResize);
    if (this.boundCanvas) {
      this.boundCanvas.removeEventListener('pointerdown', this.onPointerDown);
      this.boundCanvas.removeEventListener('wheel', this.onWheel);
    }
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.unsubscribe?.();
    if (this.envRenderTarget) {
      if (xb.core?.scene && xb.core.scene.environment === this.envRenderTarget.texture) {
        xb.core.scene.environment = null;
      }
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.room?.dispose();
    this.avatar?.dispose();
  }
}
