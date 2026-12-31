import * as xb from 'xrblocks';
import { AiAgentModule } from './modules/AiAgentModule';
import { ZyvraHudOverlay } from './ui/ZyvraHudOverlay';
import { installResilientWebXRSessionFallback } from './xr/xrSessionFallback';
import { ZyvraScene } from './xr/ZyvraScene';

let agent: AiAgentModule | null = null;
let hudOverlay: ZyvraHudOverlay | null = null;

async function startZyvraX(): Promise<void> {
  agent = new AiAgentModule();
  hudOverlay = new ZyvraHudOverlay(agent);

  installResilientWebXRSessionFallback({
    managerPrototype: xb.WebXRSessionManager?.prototype as unknown as Record<
      PropertyKey,
      unknown
    >,
    startSimulator: () => xb.core.startSimulator(),
    onSimulatorFallback: () => {
      agent?.pushToast(
        '3D Simulator Active',
        'WebXR AR session is unavailable in this browser; launched 3D Gaming Room Simulator.',
        'info'
      );
    },
  });

  const options = new xb.Options();
  options.setAppTitle('JEBRA AI');
  options.setAppDescription(
    'Futuristic interactive 3D AI computer operating environment and autonomous Hindi/English AI assistant.'
  );
  options.permissions.microphone = true;
  options.xrButton.showEnterSimulatorButton = true;
  options.reticles.enabled = true;
  options.simulator.instructions.enabled = false;
  options.simulator.instructions.overlayEnabled = false;
  options.simulator.simulatorSettingsPanel.enabled = false;
  options.simulator.handPosePanel.enabled = false;

  // Keep options.ai.promptForApiKey false: all Gemini calls run safely via server.ts /api/jebra/*
  options.ai.promptForApiKey = false;

  const sceneScript = new ZyvraScene(agent);
  xb.add(sceneScript);
  await xb.init(options);
}

document.addEventListener('DOMContentLoaded', () => {
  void startZyvraX();
});

window.addEventListener('beforeunload', () => {
  hudOverlay?.dispose();
  agent?.dispose();
});
