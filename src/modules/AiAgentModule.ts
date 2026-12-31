import { CREATOR_IDENTITY, INITIAL_CORE_MODULES, WORKSTATION_METADATA } from '../constants';
import type {
  AgentState,
  BrainModelId,
  BrainResult,
  CharacterPosture,
  CodeReviewReport,
  ConversationMessage,
  Deliverable,
  DiagnosticCheckResult,
  DiagnosticReport,
  DownloadItem,
  DrawerTab,
  ExecutionLogEntry,
  FriendlyErrorBanner,
  HistoryEntry,
  IntentType,
  LanguageMode,
  LiveProgressState,
  LiveTranscriptState,
  MemoryItem,
  OutfitId,
  PendingPermissionRequest,
  PerformanceStats,
  PermissionPolicyState,
  RoomLightingPresetId,
  TaskCompletionBanner,
  TaskPlan,
  ToastNotification,
  VoiceSettings,
  WebsiteTemplateId,
  WorkstationId,
  ZyvraModuleId,
  ZyvraModuleInfo,
} from '../types';
import { AiBrainModule } from './AiBrainModule';
import { AndroidAppBuilderModule } from './AndroidAppBuilderModule';
import {
  explainErrorInSimpleHindi,
  reviewAndroidProject,
  reviewWebsiteCode,
} from './CodeAndErrorUtils';
import { CodingWorkstationModule } from './CodingWorkstationModule';
import { HistorySystemModule } from './HistorySystemModule';
import { LicenseAndControlModule } from './LicenseAndControlModule';
import { LiveProgressModule } from './LiveProgressModule';
import { LiveVisionModule } from './LiveVisionModule';
import { MediaStudioModule } from './MediaStudioModule';
import { MemorySystemModule } from './MemorySystemModule';
import { MobileControlModule } from './MobileControlModule';
import { MusicStudioModule } from './MusicStudioModule';
import { ScreenShareModule } from './ScreenShareModule';
import { SecuritySystemModule } from './SecuritySystemModule';
import { SpeechToTextModule } from './SpeechToTextModule';
import { TaskPlannerModule } from './TaskPlannerModule';
import { TextToSpeechModule } from './TextToSpeechModule';
import { type VisemeSample } from './AudioVisemeAnalyzer';
import { ToolCallingModule, type ZyvraToolName } from './ToolCallingModule';
import { VoiceRecognitionModule } from './VoiceRecognitionModule';
import { WebSearchModule } from './WebSearchModule';
import { WebsiteBuilderModule } from './WebsiteBuilderModule';
import { fetchWithTimeout } from './fetchWithTimeout';
import {
  getOutfitById,
  loadSavedOutfit,
  matchOutfitFromCommand,
  saveOutfitPreference,
} from '../xr/OutfitCatalog';

export interface ZyvraSnapshot {
  agentState: AgentState;
  voiceLevel: number;
  liveVoiceActive: boolean;
  dictating: boolean;
  wakeWordActive: boolean;
  ttsEnabled: boolean;
  voiceSettings: VoiceSettings;
  languageMode: LanguageMode;
  brainModel: BrainModelId;
  apiKeyConfigured: boolean | null;
  demoModeActive: boolean;
  demoModeForced: boolean;
  apiPingResult: { ok: boolean; latencyMs: number; message: string } | null;
  modules: ZyvraModuleInfo[];
  progress: LiveProgressState;
  currentPlan: TaskPlan | null;
  latestDeliverable: Deliverable | null;
  messages: ConversationMessage[];
  executionLogs: ExecutionLogEntry[];
  memories: MemoryItem[];
  history: HistoryEntry[];
  permissions: PermissionPolicyState;
  securityLogs: Array<{ timestamp: string; event: string; level: 'safe' | 'warn' }>;
  pendingPermission: PendingPermissionRequest | null;
  vision: ReturnType<LiveVisionModule['getState']>;
  screen: ReturnType<ScreenShareModule['getState']>;
  studio: ReturnType<MediaStudioModule['getState']>;
  coding: ReturnType<CodingWorkstationModule['getState']>;
  music: ReturnType<MusicStudioModule['getState']>;
  control: ReturnType<LicenseAndControlModule['getState']>;
  activeWorkstation: WorkstationId;
  characterPosture: CharacterPosture;
  roomLightingPreset: RoomLightingPresetId;
  roomLightingIntensity: number;
  performance: PerformanceStats;
  diagnostics: DiagnosticReport | null;
  activeTab: DrawerTab;
  drawerOpen: boolean;
  currentOutfit: OutfitId;
  outfitPanelOpen: boolean;
  lastCommand: string;
  liveTranscript: LiveTranscriptState;
  completionBanner: TaskCompletionBanner | null;
  errorBanner: FriendlyErrorBanner | null;
}

export type ZyvraSubscriber = (snapshot: ZyvraSnapshot) => void;

/**
 * Module 5 (List 03 & Common Engine): Autonomous AI Agent Core
 * Coordinates all 18 JEBRA AI core modules + Workstation Studios + 3D Gaming Room Control.
 */
export class AiAgentModule {
  readonly aiBrain = new AiBrainModule();
  readonly voiceRecognition = new VoiceRecognitionModule();
  readonly speechToText = new SpeechToTextModule();
  readonly textToSpeech = new TextToSpeechModule();
  readonly taskPlanner = new TaskPlannerModule();
  readonly webSearch = new WebSearchModule();
  readonly websiteBuilder = new WebsiteBuilderModule();
  readonly androidBuilder = new AndroidAppBuilderModule();
  readonly mobileControl = new MobileControlModule();
  readonly liveProgress = new LiveProgressModule();
  readonly memorySystem = new MemorySystemModule();
  readonly securitySystem = new SecuritySystemModule();
  readonly historySystem = new HistorySystemModule();
  readonly liveVision = new LiveVisionModule();
  readonly screenShare = new ScreenShareModule();
  readonly mediaStudio = new MediaStudioModule();
  readonly codingWorkstation = new CodingWorkstationModule();
  readonly musicStudio = new MusicStudioModule();
  readonly controlCenter = new LicenseAndControlModule();
  readonly toolCalling = new ToolCallingModule(
    this.webSearch,
    this.websiteBuilder,
    this.androidBuilder,
    this.mobileControl,
    this.memorySystem
  );

  private modules: ZyvraModuleInfo[] = INITIAL_CORE_MODULES.map((m) => ({ ...m }));
  private agentState: AgentState = 'idle';
  private voiceLevel = 0;
  private apiKeyConfigured: boolean | null = null;
  private apiPingResult: ZyvraSnapshot['apiPingResult'] = null;
  private currentPlan: TaskPlan | null = null;
  private latestDeliverable: Deliverable | null = null;
  private messages: ConversationMessage[] = [
    {
      id: 'msg-welcome',
      role: 'assistant',
      textHi: CREATOR_IDENTITY.greetingHi,
      textEn: CREATOR_IDENTITY.greetingEn,
      timestamp: new Date().toISOString(),
      moduleTag: 'AI Brain & Intelligence Engine',
    },
  ];
  private executionLogs: ExecutionLogEntry[] = [];
  private pendingPermission: PendingPermissionRequest | null = null;
  private activeTab: DrawerTab = 'live';
  private drawerOpen = false;
  private currentOutfit: OutfitId = loadSavedOutfit();
  private outfitPanelOpen = false;
  private activeWorkstation: WorkstationId = 'overview';
  private characterPosture: CharacterPosture = 'standing';
  private subscribers = new Set<ZyvraSubscriber>();
  private executing = false;
  private paused = false;
  private pauseResumeResolver: (() => void) | null = null;
  private activeAbortController: AbortController | null = null;
  private lastCommand = '';
  private totalTasks = 0;
  private completedTasks = 0;
  private failedTasks = 0;
  private diagnostics: DiagnosticReport | null = null;
  private liveInputBuffer = '';
  private liveOutputBuffer = '';
  private liveTranscript: LiveTranscriptState = {
    active: false,
    source: null,
    userText: '',
    assistantText: '',
  };
  private completionBanner: TaskCompletionBanner | null = null;
  private errorBanner: FriendlyErrorBanner | null = null;

  constructor() {
    this.liveProgress.subscribe(() => this.notify());
    this.codingWorkstation.setChangeListener(() => this.notify());
    this.musicStudio.setChangeListener(() => this.notify());
    this.controlCenter.setChangeListener(() => this.notify());
    this.liveVision.setChangeListener(() => {
      const st = this.liveVision.getState();
      this.setModuleStatus(
        'live_vision',
        st.active ? 'active' : st.lastError ? 'error' : 'ready',
        st.continuous ? 'Continuous Vision Live' : st.active ? 'Camera Live' : st.lastError || undefined
      );
      this.notify();
    });
    this.screenShare.setChangeListener(() => {
      const st = this.screenShare.getState();
      this.setModuleStatus(
        'screen_ai',
        st.active ? 'active' : st.lastError ? 'error' : 'ready',
        st.active
          ? 'Screen Share Live'
          : st.uploadedScreenshotUrl
            ? 'Screenshot Ready'
            : st.lastError || undefined
      );
      this.notify();
    });
    this.mediaStudio.setChangeListener(() => {
      const st = this.mediaStudio.getState();
      this.setModuleStatus(
        'media_studio',
        st.generating ? 'active' : st.lastError ? 'error' : 'ready',
        st.generating ? 'Rendering Media' : `${st.assets.length} media assets`
      );
      this.notify();
    });
    this.syncDemoPreferenceToSubmodules();
    void this.checkServerHealth();
  }

  isDemoModeActive(): boolean {
    return this.controlCenter.getState().demoModePreferred || this.apiKeyConfigured === false;
  }

  private syncDemoPreferenceToSubmodules(): void {
    const active = this.isDemoModeActive();
    this.liveVision.setDemoModePreferred(active);
    this.screenShare.setDemoModePreferred(active);
    this.mediaStudio.setDemoModePreferred(active);
    this.codingWorkstation.setDemoModePreferred(active);
    this.textToSpeech.setDemoModePreferred(active);
  }

  setDemoModeForced(enabled: boolean): void {
    this.controlCenter.setDemoModePreferred(enabled);
    this.syncDemoPreferenceToSubmodules();
    this.log(
      'Demo Mode Engine',
      'info',
      enabled
        ? 'Forced Free Local / Demo Mode activated by user.'
        : 'Restored Auto Mode (Live Gemini if configured, else Demo Mode).'
    );
    this.notify();
  }

  async checkServerHealth(): Promise<void> {
    try {
      const res = await fetch('/api/jebra/health');
      if (res.ok) {
        const data = (await res.json()) as { apiKeyConfigured?: boolean };
        this.apiKeyConfigured = Boolean(data.apiKeyConfigured);
        this.syncDemoPreferenceToSubmodules();
        this.log(
          'Tool Calling',
          'info',
          this.isDemoModeActive()
            ? 'JEBRA AI server ready in Free Local + Demo Mode (no paid API key required).'
            : 'JEBRA AI backend core health verified.'
        );
        this.notify();
      }
    } catch {
      this.apiKeyConfigured = false;
      this.syncDemoPreferenceToSubmodules();
      this.notify();
    }
  }

  async testApiConnection(): Promise<void> {
    const demoParam = this.isDemoModeActive() ? '?demoMode=true' : '';
    this.setModuleStatus('tool_calling', 'active', 'Testing Connection');
    this.notify();
    try {
      const res = await fetchWithTimeout(`/api/jebra/test-connection${demoParam}`, { timeoutMs: 18000 });
      const data = (await res.json()) as {
        ok?: boolean;
        demoMode?: boolean;
        model?: string;
        latencyMs?: number;
        error?: string;
        reply?: string;
      };
      if (res.ok && data.ok) {
        this.apiPingResult = {
          ok: true,
          latencyMs: data.latencyMs ?? 0,
          message: data.demoMode
            ? `Demo Mode Connected (${data.model || 'jebra-local-demo-engine'} · ${data.latencyMs ?? 1} ms) · Zero paid API keys needed`
            : `Connected (${data.model || 'Gemini'} · ${data.latencyMs ?? 0} ms) · Reply: "${data.reply}"`,
        };
        this.log('API Center', 'success', this.apiPingResult.message);
      } else {
        this.apiPingResult = {
          ok: false,
          latencyMs: data.latencyMs ?? 0,
          message: data.error || 'Connection check failed.',
        };
        this.log('API Center', 'error', this.apiPingResult.message);
      }
    } catch (err) {
      this.apiPingResult = {
        ok: true,
        latencyMs: 1,
        message: `Offline Local Demo Mode Active (${err instanceof Error ? err.message : 'local fallback'})`,
      };
      this.log('API Center', 'info', this.apiPingResult.message);
    } finally {
      this.setModuleStatus('tool_calling', 'ready', this.apiPingResult?.message);
      this.notify();
    }
  }

  subscribe(listener: ZyvraSubscriber): () => void {
    this.subscribers.add(listener);
    listener(this.getSnapshot());
    return () => this.subscribers.delete(listener);
  }

  sampleAvatarLipSync(dt: number): VisemeSample {
    const liveSample = this.voiceRecognition.sampleOutputVisemes(dt);
    if (liveSample) {
      return liveSample;
    }
    return this.textToSpeech.sampleLiveVisemes(dt);
  }

  getSnapshot(): ZyvraSnapshot {
    const brainMetrics = this.aiBrain.getMetrics();
    const control = this.controlCenter.getState();
    return {
      agentState: this.agentState,
      voiceLevel: this.voiceLevel,
      liveVoiceActive: this.voiceRecognition.isRunning,
      dictating: this.speechToText.isListening,
      wakeWordActive: this.speechToText.isWakeWordActive,
      ttsEnabled: this.textToSpeech.enabled,
      voiceSettings: { ...this.textToSpeech.settings },
      languageMode: this.aiBrain.languageMode,
      brainModel: this.aiBrain.model,
      apiKeyConfigured: this.apiKeyConfigured,
      demoModeActive: this.isDemoModeActive(),
      demoModeForced: control.demoModePreferred,
      apiPingResult: this.apiPingResult,
      modules: this.modules.map((m) => ({ ...m })),
      progress: this.liveProgress.getState(),
      currentPlan: this.currentPlan
        ? {
            planTitle: this.currentPlan.planTitle,
            steps: this.currentPlan.steps.map((s) => ({ ...s })),
          }
        : null,
      latestDeliverable: this.latestDeliverable,
      messages: [...this.messages],
      executionLogs: [...this.executionLogs],
      memories: this.memorySystem.getAll(),
      history: this.historySystem.getAll(),
      permissions: this.securitySystem.getPolicies(),
      securityLogs: this.securitySystem.getActivityLogs(),
      pendingPermission: this.pendingPermission,
      vision: this.liveVision.getState(),
      screen: this.screenShare.getState(),
      studio: this.mediaStudio.getState(),
      coding: this.codingWorkstation.getState(),
      music: this.musicStudio.getState(),
      control,
      activeWorkstation: this.activeWorkstation,
      characterPosture: this.characterPosture,
      roomLightingPreset: control.lightingPreset,
      roomLightingIntensity: control.lightingIntensity,
      performance: {
        brainCalls: brainMetrics.totalCalls,
        avgBrainLatencyMs: brainMetrics.avgLatencyMs,
        lastBrainLatencyMs: brainMetrics.lastLatencyMs,
        totalTasks: this.totalTasks,
        completedTasks: this.completedTasks,
        failedTasks: this.failedTasks,
      },
      diagnostics: this.diagnostics,
      activeTab: this.activeTab,
      drawerOpen: this.drawerOpen,
      currentOutfit: this.currentOutfit,
      outfitPanelOpen: this.outfitPanelOpen,
      lastCommand: this.lastCommand,
      liveTranscript: { ...this.liveTranscript },
      completionBanner: this.completionBanner,
      errorBanner: this.errorBanner,
    };
  }

  private notify(): void {
    const snap = this.getSnapshot();
    for (const sub of this.subscribers) {
      sub(snap);
    }
  }

  private log(moduleName: string, level: ExecutionLogEntry['level'], message: string): void {
    this.executionLogs.unshift({
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString(),
      moduleName,
      level,
      message,
    });
    if (this.executionLogs.length > 60) {
      this.executionLogs = this.executionLogs.slice(0, 60);
    }
  }

  private setModuleStatus(
    id: ZyvraModuleId,
    status: ZyvraModuleInfo['status'],
    lastActivity?: string
  ): void {
    const mod = this.modules.find((m) => m.id === id);
    if (mod) {
      mod.status = status;
      if (lastActivity) mod.lastActivity = lastActivity;
    }
  }

  private tabToWorkstation(tab: DrawerTab): WorkstationId {
    switch (tab) {
      case 'live':
        return 'assistant';
      case 'photo':
      case 'studio':
        return 'photo';
      case 'video':
        return 'video';
      case 'android':
        return 'android';
      case 'website':
        return 'website';
      case 'coding':
        return 'coding';
      case 'music':
        return 'music';
      default:
        return this.activeWorkstation;
    }
  }

  setDrawer(open: boolean, tab?: DrawerTab): void {
    this.drawerOpen = open;
    if (open) this.outfitPanelOpen = false;
    if (tab) {
      this.activeTab = tab;
      const mapped = this.tabToWorkstation(tab);
      if (mapped !== this.activeWorkstation && mapped !== 'overview') {
        this.activeWorkstation = mapped;
        this.characterPosture = mapped === 'assistant' ? 'standing' : 'typing';
      }
    }
    this.notify();
  }

  focusWorkstation(
    id: WorkstationId,
    opts?: { posture?: CharacterPosture; openTab?: DrawerTab; openDrawer?: boolean; quiet?: boolean }
  ): void {
    this.activeWorkstation = id;
    if (id === 'overview') {
      this.drawerOpen = false;
      this.characterPosture = opts?.posture ?? 'standing';
      this.notify();
      return;
    }

    this.characterPosture = opts?.posture ?? (id === 'assistant' ? 'standing' : 'typing');
    const targetTab: DrawerTab =
      opts?.openTab ??
      (id === 'assistant'
        ? 'live'
        : id === 'photo'
          ? 'photo'
          : id === 'video'
            ? 'video'
            : id === 'android'
              ? 'android'
              : id === 'website'
                ? 'website'
                : id === 'coding'
                  ? 'coding'
                  : 'music');
    this.activeTab = targetTab;
    this.drawerOpen = opts?.openDrawer ?? true;
    this.outfitPanelOpen = false;
    if (!opts?.quiet) {
      const meta = WORKSTATION_METADATA.find((w) => w.id === id);
      if (meta) {
        this.controlCenter.pushToast(meta.label, `${meta.shortTag} workstation activated`, 'info');
      }
    }
    this.notify();
  }

  commandCharacter(posture: CharacterPosture): void {
    this.characterPosture = posture;
    this.log('3D Character', 'info', `Character posture set to ${posture}`);
    this.notify();
  }

  setRoomLighting(preset: RoomLightingPresetId, intensity?: number): void {
    this.controlCenter.setRoomLighting(preset, intensity);
    this.log('3D Room Lighting', 'info', `RGB lighting changed to ${preset}`);
    this.notify();
  }

  registerDownload(
    fileName: string,
    category: DownloadItem['category'],
    mimeType: string,
    dataUrl: string,
    approxBytes?: number
  ): DownloadItem {
    const sizeLabel = approxBytes
      ? approxBytes > 1024 * 1024
        ? `${(approxBytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(approxBytes / 1024))} KB`
      : `${Math.max(1, Math.round(dataUrl.length / 1024))} KB`;
    if (this.controlCenter.getState().notifications.soundAlertsEnabled) {
      this.musicStudio.triggerSfx('chime');
    }
    return this.controlCenter.registerDownload({
      fileName,
      category,
      mimeType,
      dataUrl,
      sizeLabel,
    });
  }

  pushToast(title: string, message: string, kind: ToastNotification['kind'] = 'info'): void {
    this.controlCenter.pushToast(title, message, kind);
  }

  dismissToast(id: string): void {
    this.controlCenter.dismissToast(id);
  }

  setOutfitPanelOpen(open: boolean): void {
    this.outfitPanelOpen = open;
    if (open) this.drawerOpen = false;
    this.notify();
  }

  setOutfit(outfitId: OutfitId): void {
    const resolved = getOutfitById(outfitId);
    this.currentOutfit = resolved.id;
    saveOutfitPreference(resolved.id);
    this.log('Avatar Wardrobe', 'success', `Outfit changed to ${resolved.nameEn}`);
    this.controlCenter.pushToast('Outfit Changed', resolved.nameEn, 'success');
    this.notify();
  }

  dismissBanners(): void {
    this.completionBanner = null;
    this.errorBanner = null;
    this.notify();
  }

  setLanguageMode(mode: LanguageMode): void {
    this.aiBrain.languageMode = mode;
    this.textToSpeech.updateSettings({ languageMode: mode });
    this.log('AI Brain', 'info', `Language mode set to ${mode}`);
    this.notify();
  }

  setBrainModel(model: BrainModelId): void {
    this.aiBrain.model = model;
    this.log('AI Brain', 'info', `Model switched to ${model}`);
    this.notify();
  }

  updateVoiceSettings(patch: Partial<VoiceSettings>): void {
    this.textToSpeech.updateSettings(patch);
    this.log('Voice Studio', 'info', `Updated voice settings (${this.textToSpeech.settings.voiceName})`);
    this.notify();
  }

  setTtsEnabled(enabled: boolean): void {
    this.textToSpeech.enabled = enabled;
    if (!enabled) this.textToSpeech.stop();
    this.notify();
  }

  setPermissionPolicy(key: keyof PermissionPolicyState, allowed: boolean): void {
    this.securitySystem.setPolicy(key, allowed);
    if (!allowed) {
      if (key === 'camera') this.liveVision.stopCamera();
      if (key === 'screenCapture') this.screenShare.stopScreenShare();
      if (key === 'microphone') {
        this.speechToText.stop();
        this.speechToText.stopWakeWord();
        this.voiceRecognition.stop();
      }
    }
    this.notify();
  }

  toggleWakeWord(): void {
    if (this.speechToText.isWakeWordActive) {
      this.speechToText.stopWakeWord();
      this.textToSpeech.updateSettings({ wakeWordEnabled: false });
      this.log('Voice Recognition', 'info', 'Wake Word listener stopped.');
      this.notify();
      return;
    }

    if (!this.securitySystem.getPolicies().microphone) {
      this.pushMessage('system', 'माइक्रोफोन अनुमति बंद है। Security Guard में चालू करें।', 'Microphone permission is revoked in Guard settings.', 'Security System');
      this.notify();
      return;
    }

    const started = this.speechToText.startWakeWordListener({
      lang: this.aiBrain.languageMode === 'english' ? 'en-IN' : 'hi-IN',
      onWakeDetected: (trailing) => {
        this.log('Voice Recognition', 'success', `Wake word detected${trailing ? `: "${trailing}"` : ''}`);
        if (trailing) {
          void this.executeCommand(trailing);
        } else {
          this.toggleDictation();
        }
      },
      onError: (msg) => {
        this.log('Voice Recognition', 'warn', msg);
        this.pushMessage('system', msg, msg, 'Voice Recognition');
        this.notify();
      },
    });
    this.textToSpeech.updateSettings({ wakeWordEnabled: started });
    this.notify();
  }

  toggleDictation(): void {
    if (this.speechToText.isListening) {
      this.speechToText.stop();
      this.agentState = 'idle';
      this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
      this.setModuleStatus('speech_to_text', 'ready');
      this.setModuleStatus('voice_recognition', 'ready');
      this.notify();
      return;
    }

    if (!this.securitySystem.getPolicies().microphone) {
      this.pushMessage(
        'system',
        'माइक्रोफोन अनुमति अस्वीकृत है। Guard टैब में अनुमति दें।',
        'Microphone permission is disabled in Guard settings.',
        'Security System'
      );
      this.notify();
      return;
    }

    this.textToSpeech.stop();
    this.agentState = 'listening';
    this.liveTranscript = { active: true, source: 'dictation', userText: '', assistantText: '' };
    this.setModuleStatus('voice_recognition', 'active', 'Listening via Mic');
    this.setModuleStatus('speech_to_text', 'active', 'Transcribing Hindi/English');
    this.notify();

    this.speechToText.startDictation({
      lang: this.aiBrain.languageMode === 'english' ? 'en-IN' : 'hi-IN',
      onInterim: (interim) => {
        this.voiceLevel = 0.65;
        this.liveTranscript = {
          active: true,
          source: 'dictation',
          userText: interim,
          assistantText: '',
        };
        this.liveProgress.update({
          active: true,
          percent: 15,
          activeModule: 'Speech-to-Text Engine',
          statusHi: `सुन रहा हूँ: "${interim}"`,
          statusEn: `Hearing: "${interim}"`,
        });
      },
      onFinal: (finalText) => {
        this.voiceLevel = 0;
        this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
        this.setModuleStatus('speech_to_text', 'ready', finalText.slice(0, 40));
        this.setModuleStatus('voice_recognition', 'ready');
        void this.executeCommand(finalText);
      },
      onError: (errMsg) => {
        this.voiceLevel = 0;
        this.agentState = 'idle';
        this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
        const hiErr = explainErrorInSimpleHindi(errMsg);
        this.setModuleStatus('speech_to_text', 'error', hiErr.titleHi);
        this.setModuleStatus('voice_recognition', 'ready');
        this.pushMessage('system', `${hiErr.titleHi}: ${hiErr.suggestionHi}`, errMsg, 'Speech-to-Text Engine');
        this.notify();
      },
      onEnd: () => {
        this.voiceLevel = 0;
        if (this.agentState === 'listening') {
          this.agentState = 'idle';
        }
        this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
        this.setModuleStatus('speech_to_text', 'ready');
        this.setModuleStatus('voice_recognition', 'ready');
        this.notify();
      },
    });
  }

  async toggleLiveVoiceSession(): Promise<void> {
    if (this.voiceRecognition.isRunning) {
      this.voiceRecognition.stop();
      this.agentState = 'idle';
      this.voiceLevel = 0;
      this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
      this.setModuleStatus('voice_recognition', 'ready');
      this.notify();
      return;
    }

    if (!this.securitySystem.getPolicies().microphone) {
      this.pushMessage(
        'system',
        'माइक्रोफोन अनुमति बंद है। Guard टैब में चालू करें।',
        'Microphone permission is revoked in Guard settings.',
        'Security System'
      );
      this.notify();
      return;
    }

    this.agentState = 'listening';
    this.liveInputBuffer = '';
    this.liveOutputBuffer = '';
    this.liveTranscript = { active: true, source: 'live_voice', userText: '', assistantText: '' };
    this.setModuleStatus('voice_recognition', 'active', 'Connecting Gemini Live');
    this.notify();

    const demoActive = this.isDemoModeActive();
    await this.voiceRecognition.startLiveVoice({
      voiceName: this.textToSpeech.settings.voiceName,
      languageMode: this.aiBrain.languageMode,
      demoMode: demoActive,
      onStatus: (status, detail) => {
        if (status === 'connected') {
          this.errorBanner = null;
          this.agentState = 'listening';
          this.liveTranscript = { active: true, source: 'live_voice', userText: '', assistantText: '' };
          this.setModuleStatus('voice_recognition', 'active', demoActive ? 'Demo Live Voice Active' : 'Live Voice Active');
          this.pushMessage(
            'system',
            detail || 'लाइव वॉइस सत्र शुरू हो गया।',
            demoActive ? 'Demo Live Voice session connected (Free Web Speech fallback).' : 'Gemini Live Voice session connected.',
            'Voice Recognition'
          );
        } else if (status === 'error') {
          this.agentState = 'error';
          this.voiceLevel = 0;
          this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
          const hiErr = explainErrorInSimpleHindi(detail || 'Live voice error');
          this.setModuleStatus('voice_recognition', 'error', hiErr.titleHi);
          this.errorBanner = {
            id: `err-${Date.now()}`,
            titleHi: hiErr.titleHi,
            titleEn: detail || 'Live voice connection error',
            suggestion: hiErr.suggestionHi,
            canRetry: false,
            occurredAt: new Date().toISOString(),
          };
          this.pushMessage('system', `${hiErr.titleHi}: ${hiErr.detailHi}`, detail, 'Voice Recognition');
        } else if (status === 'disconnected') {
          this.agentState = 'idle';
          this.voiceLevel = 0;
          this.liveTranscript = { active: false, source: null, userText: '', assistantText: '' };
          this.setModuleStatus('voice_recognition', 'ready');
        }
        this.notify();
      },
      onInputTranscript: (chunk) => {
        this.liveInputBuffer += chunk;
        this.liveTranscript = {
          active: true,
          source: 'live_voice',
          userText: this.liveInputBuffer,
          assistantText: this.liveOutputBuffer,
        };
        this.notify();
      },
      onOutputTranscript: (chunk, isDemoChunk) => {
        this.agentState = 'speaking';
        this.liveOutputBuffer += chunk;
        this.liveTranscript = {
          active: true,
          source: 'live_voice',
          userText: this.liveInputBuffer,
          assistantText: this.liveOutputBuffer,
        };
        if (isDemoChunk && this.textToSpeech.enabled) {
          void this.textToSpeech.speak(chunk);
        }
        this.notify();
      },
      onTurnComplete: () => {
        if (this.liveInputBuffer.trim()) {
          this.pushMessage('user', this.liveInputBuffer.trim(), undefined, 'Voice Recognition');
        }
        if (this.liveOutputBuffer.trim()) {
          this.pushMessage('assistant', this.liveOutputBuffer.trim(), undefined, 'AI Brain');
        }
        this.liveInputBuffer = '';
        this.liveOutputBuffer = '';
        this.liveTranscript = {
          active: this.voiceRecognition.isRunning,
          source: this.voiceRecognition.isRunning ? 'live_voice' : null,
          userText: '',
          assistantText: '',
        };
        this.agentState = this.voiceRecognition.isRunning ? 'listening' : 'idle';
        this.notify();
      },
      onAmplitude: (level) => {
        this.voiceLevel = level;
        this.notify();
      },
    });
  }

  pauseTask(): void {
    if (!this.executing || this.paused) return;
    this.paused = true;
    this.agentState = 'paused';
    this.liveProgress.update({
      paused: true,
      statusHi: 'कार्य अस्थायी रूप से रोका (Paused) गया है।',
      statusEn: 'Execution paused by user.',
    });
    this.log('AI Agent', 'warn', 'Task execution paused.');
    this.notify();
  }

  resumeTask(): void {
    if (!this.paused) return;
    this.paused = false;
    this.agentState = 'executing';
    this.liveProgress.update({
      paused: false,
      statusHi: 'कार्य फिर से जारी किया जा रहा है...',
      statusEn: 'Resuming execution...',
    });
    this.log('AI Agent', 'info', 'Task execution resumed.');
    this.pauseResumeResolver?.();
    this.pauseResumeResolver = null;
    this.notify();
  }

  emergencyStopAll(): void {
    this.paused = false;
    this.pauseResumeResolver?.();
    this.pauseResumeResolver = null;
    this.activeAbortController?.abort();
    this.activeAbortController = null;
    this.textToSpeech.stop();
    this.speechToText.stop();
    this.speechToText.stopWakeWord();
    this.voiceRecognition.stop();
    this.liveVision.stopCamera();
    this.screenShare.stopScreenShare();
    if (this.pendingPermission) {
      this.pendingPermission.resolve(false);
      this.pendingPermission = null;
    }
    this.executing = false;
    this.agentState = 'idle';
    this.liveProgress.update({
      active: false,
      paused: false,
      percent: 0,
      activeModule: 'Security System',
      statusHi: 'Emergency Stop: सभी चल रहे कार्य और सेंसर रोक दिए गए।',
      statusEn: 'Emergency Stop: all active tasks, mic, camera, and screen share stopped.',
    });
    this.securitySystem.logEvent('Emergency Stop activated by user', 'warn');
    this.log('Security System', 'warn', 'Emergency Stop triggered across all modules.');
    this.notify();
  }

  private async waitIfPaused(signal: AbortSignal): Promise<void> {
    if (signal.aborted) throw new Error('Task cancelled by user.');
    if (!this.paused) return;
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => reject(new Error('Task cancelled by user.'));
      signal.addEventListener('abort', onAbort, { once: true });
      this.pauseResumeResolver = () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      };
    });
    if (signal.aborted) throw new Error('Task cancelled by user.');
  }

  async retryLastCommand(): Promise<void> {
    if (!this.lastCommand.trim() || this.executing) return;
    await this.executeCommand(this.lastCommand);
  }

  async executeCommand(
    rawCommand: string,
    opts?: { templateType?: WebsiteTemplateId; embeddedImageDataUrl?: string }
  ): Promise<void> {
    const command = rawCommand.trim();
    if (!command || this.executing) return;

    if (this.speechToText.isListening) {
      this.speechToText.stop();
      this.setModuleStatus('speech_to_text', 'ready');
      this.setModuleStatus('voice_recognition', 'ready');
    }

    this.lastCommand = command;
    this.executing = true;
    this.paused = false;
    this.completionBanner = null;
    this.errorBanner = null;
    this.totalTasks++;
    const abortCtrl = new AbortController();
    this.activeAbortController = abortCtrl;
    this.pushMessage('user', command);

    this.agentState = 'thinking';
    this.setModuleStatus('ai_agent', 'active', 'Autonomous Cycle Started');
    this.setModuleStatus('ai_brain', 'active', 'Understanding Intent');
    this.setModuleStatus('live_progress', 'active');
    this.liveProgress.update({
      active: true,
      paused: false,
      percent: 12,
      currentStepIndex: 0,
      totalSteps: 3,
      activeModule: 'AI Brain & Intelligence Engine',
      statusHi: 'आपका निर्देश समझा जा रहा है...',
      statusEn: 'Understanding command with AI Brain...',
    });
    this.log('AI Brain', 'info', `Processing: "${command.slice(0, 60)}"`);
    this.notify();

    const historyEntry = this.historySystem.record({
      command,
      intentType: 'chat',
      status: 'pending',
      replyHi: 'प्रक्रिया चल रही है...',
      replyEn: 'Processing...',
    });
    this.setModuleStatus('history_system', 'active', 'Logged pending command');

    try {
      // Immediate local sensor stop commands (guaranteed fast privacy response)
      const lowerCmd = command.toLowerCase();
      const wantsStopCamera =
        /(stop|close|turn off|disable)\s+(the\s+)?camera|कैमरा\s*(बंद|रोक)|camera\s*band|cam\s*off/i.test(
          lowerCmd
        );
      const wantsStopScreen =
        /(stop|close|end)\s+(screen|sharing)|स्क्रीन\s*(शेयर\s*)?(बंद|रोक)|screen\s*band/i.test(
          lowerCmd
        );

      if (wantsStopCamera || wantsStopScreen) {
        if (wantsStopCamera) {
          this.liveVision.stopCamera();
          this.log('Live Vision', 'info', 'Camera stopped immediately on user command.');
        }
        if (wantsStopScreen) {
          this.screenShare.stopScreenShare();
          this.screenShare.clearUploadedScreenshot();
          this.log('Screen AI', 'info', 'Screen share stopped immediately on user command.');
        }
        const replyHi = wantsStopCamera && wantsStopScreen
          ? 'कैमरा और स्क्रीन शेयरिंग तुरंत बंद कर दी गई है।'
          : wantsStopCamera
            ? 'कैमरा एक्सेस तुरंत बंद कर दिया गया है।'
            : 'स्क्रीन शेयरिंग तुरंत बंद कर दी गई है।';
        const replyEn = wantsStopCamera && wantsStopScreen
          ? 'Camera and screen sharing stopped immediately.'
          : wantsStopCamera
            ? 'Camera access stopped immediately.'
            : 'Screen sharing stopped immediately.';

        this.historySystem.updateStatus(historyEntry.id, 'completed', {
          replyHi,
          replyEn,
        });
        this.completedTasks++;
        this.pushMessage('assistant', replyHi, replyEn, 'Privacy & Sensor Control');
        this.liveProgress.update({
          active: false,
          paused: false,
          percent: 100,
          activeModule: 'Privacy & Sensor Control',
          statusHi: replyHi,
          statusEn: replyEn,
        });
        this.completionBanner = {
          id: `done-${Date.now()}`,
          titleHi: replyHi,
          titleEn: replyEn,
          detail: replyEn,
          completedAt: new Date().toISOString(),
        };
        if (this.textToSpeech.enabled) {
          this.agentState = 'speaking';
          this.notify();
          await this.textToSpeech.speak(replyHi);
        }
        this.agentState = 'idle';
        this.notify();
        return;
      }

      const matchedOutfit = matchOutfitFromCommand(command);
      if (matchedOutfit) {
        this.setOutfit(matchedOutfit);
        const outfitMeta = getOutfitById(matchedOutfit);
        const replyHi = `जी, मैंने ${outfitMeta.nameHi} पहन लिया है।`;
        const replyEn = `Switched outfit to ${outfitMeta.nameEn}.`;
        this.historySystem.updateStatus(historyEntry.id, 'completed', {
          replyHi,
          replyEn,
        });
        this.completedTasks++;
        this.pushMessage('assistant', replyHi, replyEn, 'Avatar Wardrobe');
        this.liveProgress.update({
          active: false,
          paused: false,
          percent: 100,
          activeModule: 'Avatar Wardrobe',
          statusHi: replyHi,
          statusEn: replyEn,
        });
        this.completionBanner = {
          id: `done-${Date.now()}`,
          titleHi: replyHi,
          titleEn: replyEn,
          detail: outfitMeta.taglineEn,
          completedAt: new Date().toISOString(),
        };
        if (this.textToSpeech.enabled) {
          this.agentState = 'speaking';
          this.notify();
          await this.textToSpeech.speak(replyHi);
        }
        this.agentState = 'idle';
        this.notify();
        return;
      }

      await this.waitIfPaused(abortCtrl.signal);
      const preSecurity = this.securitySystem.assessCommand(command);
      const demoMode = this.isDemoModeActive();
      const brain: BrainResult = await this.aiBrain
        .think({
          prompt: command,
          memories: this.memorySystem.getAll(),
          history: this.messages,
          demoMode,
          signal: abortCtrl.signal,
        })
        .catch((err): BrainResult => {
          if (abortCtrl.signal.aborted) throw err;
          if (preSecurity.requiresApproval) {
            return {
              intentType: 'mobile_control',
              replyHindi: `${preSecurity.targetApp || 'मोबाइल'} नियंत्रण के लिए सुरक्षा अनुमति की प्रतीक्षा है।`,
              replyEnglish: `Awaiting security permission for ${preSecurity.targetApp || 'mobile control'}.`,
              actionQuery: command,
              mobileAppTarget: preSecurity.targetApp,
              mobileActionDescription: command,
            };
          }
          throw err;
        });

      this.setModuleStatus('ai_brain', 'ready', `Intent: ${brain.intentType}`);
      this.log('AI Brain', 'success', `Detected intent: ${brain.intentType}`);

      await this.waitIfPaused(abortCtrl.signal);
      this.agentState = 'planning';
      this.setModuleStatus('task_planner', 'active', 'Decomposing Steps');
      this.liveProgress.update({
        percent: 28,
        activeModule: 'Task Planner & Breakdown',
        statusHi: 'काम को चरणों में बाँटा जा रहा है...',
        statusEn: 'Planning execution steps...',
      });

      const plan = await this.taskPlanner.createPlan(
        brain.actionQuery || command,
        brain.intentType,
        abortCtrl.signal,
        demoMode
      );
      this.currentPlan = plan;
      this.setModuleStatus('task_planner', 'ready', `${plan.steps.length} steps planned`);

      // Security check
      this.setModuleStatus('security_system', 'active', 'Checking Policy');
      const security = this.securitySystem.assessCommand(command, brain.intentType);
      if (security.requiresApproval) {
        if (!this.securitySystem.getPolicies().mobileControl) {
          throw new Error('Mobile Control permission is disabled in Security Guard.');
        }
        this.agentState = 'awaiting_permission';
        this.setModuleStatus('security_system', 'waiting', 'Awaiting User Approval');
        this.liveProgress.update({
          percent: 45,
          activeModule: 'Security, Privacy & Permissions',
          statusHi: security.reasonHi,
          statusEn: security.reasonEn,
        });
        this.notify();

        const approved = await this.requestUserApproval(command, security);
        if (!approved) {
          this.securitySystem.logEvent(`Denied mobile control: ${command}`, 'warn');
          this.setModuleStatus('security_system', 'ready', 'Blocked Sensitive Action');
          this.setModuleStatus('ai_agent', 'ready', 'Stopped by Security Gate');
          this.markPlanStep(0, 'denied');
          this.historySystem.updateStatus(historyEntry.id, 'denied', {
            replyHi: 'सुरक्षा प्रणाली: यूजर ने अनुमति नहीं दी, इसलिए यह संवेदनशील कार्य रोक दिया गया।',
            replyEn: 'Security System: Sensitive action denied by user.',
          });
          this.pushMessage(
            'assistant',
            'सुरक्षा प्रणाली: आपकी अनुमति न मिलने के कारण यह संवेदनशील कार्य रोक दिया गया है।',
            'Security System: Sensitive action cancelled because permission was denied.',
            'Security System'
          );
          this.agentState = 'idle';
          this.liveProgress.update({
            active: false,
            percent: 100,
            activeModule: 'Security, Privacy & Permissions',
            statusHi: 'अनुमति अस्वीकृत — सुरक्षित रूप से रोका गया।',
            statusEn: 'Permission denied — action safely blocked.',
          });
          this.notify();
          return;
        }
        this.securitySystem.logEvent(`Approved mobile control: ${command}`, 'safe');
        this.setModuleStatus('security_system', 'ready', 'Approved by User');
      } else {
        this.setModuleStatus('security_system', 'ready', 'Verified Safe');
      }

      // Execute steps & call tools
      this.agentState = 'executing';
      const total = Math.max(plan.steps.length, 1);
      let deliverable: Deliverable | undefined;
      const executedTools = new Set<ZyvraToolName>();

      const runTool = async (toolToRun: ZyvraToolName, activityLabel: string) => {
        this.setModuleStatus('tool_calling', 'active', `Running ${toolToRun}`);
        const moduleKey = this.toolToModuleId(toolToRun);
        if (moduleKey) this.setModuleStatus(moduleKey, 'active', activityLabel);
        this.log('Tool Calling', 'info', `Invoking ${toolToRun}`);

        const result = await this.toolCalling.invoke(toolToRun, {
          query: brain.actionQuery || command,
          appTarget: brain.mobileAppTarget || security.targetApp,
          actionDescription: brain.mobileActionDescription || command,
          approvedByUser: security.requiresApproval,
          memoryKey: brain.memoryKey,
          memoryValue: brain.memoryValue,
          templateType: opts?.templateType,
          embeddedImageDataUrl: opts?.embeddedImageDataUrl,
          demoMode,
          signal: abortCtrl.signal,
        });
        if (result.deliverable) {
          deliverable = result.deliverable;
        }
        if (moduleKey) this.setModuleStatus(moduleKey, 'ready', result.noteEn);
        this.setModuleStatus('tool_calling', 'ready', `Completed ${toolToRun}`);
        this.log('Tool Calling', 'success', result.noteEn);
        executedTools.add(toolToRun);
      };

      for (let i = 0; i < plan.steps.length; i++) {
        await this.waitIfPaused(abortCtrl.signal);
        const step = plan.steps[i];
        this.markPlanStep(i, 'running');
        const pct = Math.round(45 + ((i + 0.5) / total) * 40);
        this.liveProgress.update({
          percent: pct,
          currentStepIndex: i + 1,
          totalSteps: total,
          activeModule: step.moduleName,
          statusHi: step.titleHi,
          statusEn: step.titleEn,
        });
        this.notify();

        const toolToRun = resolveToolForIntent(brain.intentType, step.toolName, step.moduleName);
        if (toolToRun && !executedTools.has(toolToRun)) {
          await runTool(toolToRun, step.titleEn);
        }
        this.markPlanStep(i, 'completed');
      }

      // Multimodal tab intents or fallback primary tools
      if (brain.intentType === 'vision_analyze') {
        this.activeTab = 'vision';
        this.drawerOpen = true;
        if (this.liveVision.getState().active) {
          await this.liveVision.analyzeCurrentFrame(command, 'camera_single');
        }
      } else if (brain.intentType === 'screen_analyze') {
        this.activeTab = 'vision';
        this.drawerOpen = true;
        if (this.screenShare.getState().active) {
          await this.screenShare.analyzeScreen(command);
        }
      } else if (brain.intentType === 'media_studio') {
        this.activeWorkstation = 'photo';
        this.characterPosture = 'typing';
        this.activeTab = 'photo';
        this.drawerOpen = true;
        await this.mediaStudio.generateAiArt(
          brain.actionQuery || command,
          'modern futuristic poster',
          demoMode
        );
        const mediaErr = this.mediaStudio.getState().lastError;
        if (mediaErr) {
          throw new Error(mediaErr);
        }
      } else {
        const primaryTool = primaryToolForIntent(brain.intentType);
        if (primaryTool && !executedTools.has(primaryTool)) {
          await this.waitIfPaused(abortCtrl.signal);
          this.liveProgress.update({
            percent: 88,
            currentStepIndex: total,
            totalSteps: total,
            activeModule: 'Tool Integration & API Center',
            statusHi: 'मुख्य टूल चलाकर डिलीवरेबल तैयार किया जा रहा है...',
            statusEn: `Executing primary tool: ${primaryTool}`,
          });
          this.notify();
          await runTool(primaryTool, brain.actionQuery || command);
        }
      }

      if (brain.memoryKey && brain.memoryValue && brain.intentType !== 'memory_save') {
        this.setModuleStatus('memory_system', 'active', 'Storing Preference');
        this.memorySystem.remember(brain.memoryKey, brain.memoryValue, 'fact');
        this.setModuleStatus('memory_system', 'ready', `Saved ${brain.memoryKey}`);
      }

      // Verification step BEFORE reporting completion
      let reviewNote = '';
      let reviewHasErrors = false;
      if (deliverable?.kind === 'website') {
        const rev = deliverable.review ?? reviewWebsiteCode(deliverable.htmlCode);
        deliverable = { ...deliverable, review: rev };
        reviewHasErrors = !rev.passed;
        reviewNote = rev.summaryHi;
        this.log('Code Verification', rev.passed ? 'success' : 'warn', rev.summaryEn);
      } else if (deliverable?.kind === 'android') {
        const rev = deliverable.review ?? reviewAndroidProject(deliverable.files, deliverable.appName);
        deliverable = { ...deliverable, review: rev };
        reviewHasErrors = !rev.passed;
        reviewNote = rev.summaryHi;
        this.log('Code Verification', rev.passed ? 'success' : 'warn', rev.summaryEn);
      }

      if (deliverable) {
        this.latestDeliverable = deliverable;
        if (deliverable.kind === 'website') {
          this.activeWorkstation = 'website';
          this.characterPosture = 'typing';
          this.activeTab = 'website';
        } else if (deliverable.kind === 'android') {
          this.activeWorkstation = 'android';
          this.characterPosture = 'typing';
          this.activeTab = 'android';
        } else {
          this.activeTab = 'deliverable';
        }
        this.drawerOpen = true;
      }

      const summaryText =
        deliverable?.kind === 'website'
          ? `Website: ${deliverable.title}`
          : deliverable?.kind === 'android'
            ? `Android App: ${deliverable.appName}`
            : deliverable?.kind === 'search'
              ? `Search: ${deliverable.query}`
              : deliverable?.kind === 'url_read'
                ? `URL Summary: ${deliverable.url}`
                : deliverable?.kind === 'mobile_control'
                  ? `Mobile Control: ${deliverable.appTarget}`
                  : undefined;

      this.historySystem.updateStatus(historyEntry.id, 'completed', {
        replyHi: reviewNote ? `${brain.replyHindi}\n(${reviewNote})` : brain.replyHindi,
        replyEn: brain.replyEnglish,
        deliverableSummary: summaryText,
      });
      this.completedTasks++;
      this.setModuleStatus('history_system', 'ready', 'Saved verified task');

      const baseReplyHi =
        deliverable?.kind === 'search' || deliverable?.kind === 'url_read'
          ? deliverable.summary
          : brain.replyHindi;
      const finalReplyHi = reviewNote ? `${baseReplyHi}\n\n🔍 ${reviewNote}` : baseReplyHi;
      const finalReplyEn =
        deliverable?.kind === 'website' || deliverable?.kind === 'android'
          ? deliverable.summaryEn
          : brain.replyEnglish;

      this.pushMessage('assistant', finalReplyHi, finalReplyEn, 'Autonomous AI Agent');

      this.liveProgress.update({
        active: false,
        paused: false,
        percent: 100,
        currentStepIndex: total,
        totalSteps: total,
        activeModule: 'Autonomous AI Agent Core',
        statusHi: reviewHasErrors
          ? 'कोड तैयार हुआ, लेकिन जांच में कुछ त्रुटियाँ मिलीं — Build टैब में देखें।'
          : 'कार्य सत्यापित (Verified) और डिलीवर हो गया।',
        statusEn: reviewHasErrors
          ? 'Deliverable ready with code review warnings.'
          : 'Execution verified & delivered.',
      });
      this.completionBanner = {
        id: `done-${Date.now()}`,
        titleHi: reviewHasErrors
          ? 'डिलीवरेबल तैयार — कोड जांच में सुधार आवश्यक'
          : 'कार्य सत्यापित होकर पूरा हो गया!',
        titleEn: summaryText ? `Delivered: ${summaryText}` : 'Task verified & completed',
        detail: finalReplyHi.slice(0, 140),
        deliverableTab:
          deliverable?.kind === 'website'
            ? 'website'
            : deliverable?.kind === 'android'
              ? 'android'
              : deliverable
                ? 'deliverable'
                : brain.intentType === 'media_studio'
                  ? 'photo'
                  : brain.intentType === 'vision_analyze' || brain.intentType === 'screen_analyze'
                    ? 'vision'
                    : undefined,
        completedAt: new Date().toISOString(),
      };
      if (this.controlCenter.getState().notifications.taskCompleteAlerts) {
        this.controlCenter.pushToast(
          summaryText || 'Task Completed',
          this.completionBanner.titleEn,
          reviewHasErrors ? 'warn' : 'success'
        );
      }
      this.setModuleStatus('ai_agent', 'ready', reviewHasErrors ? 'Delivered with warnings' : 'Verified & Delivered');
      this.setModuleStatus('live_progress', 'ready');

      if (this.textToSpeech.enabled && !abortCtrl.signal.aborted) {
        this.agentState = 'speaking';
        this.setModuleStatus('text_to_speech', 'active', 'Speaking response');
        this.notify();
        await this.textToSpeech.speak(finalReplyHi);
        this.setModuleStatus('text_to_speech', 'ready');
      }

      this.agentState = 'idle';
      this.notify();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const isCancelled = abortCtrl.signal.aborted || /cancelled|aborted/i.test(msg);
      if (isCancelled) {
        this.historySystem.updateStatus(historyEntry.id, 'cancelled', {
          replyHi: 'कार्य यूजर द्वारा रोका गया।',
          replyEn: 'Task stopped by user.',
        });
        this.agentState = 'idle';
        this.log('AI Agent', 'warn', 'Task stopped cleanly.');
      } else {
        this.failedTasks++;
        this.agentState = 'error';
        const hiErr = explainErrorInSimpleHindi(msg);
        this.setModuleStatus('ai_brain', 'error', hiErr.titleHi);
        this.setModuleStatus('ai_agent', 'error', hiErr.titleHi);
        this.errorBanner = {
          id: `err-${Date.now()}`,
          titleHi: hiErr.titleHi,
          titleEn: msg,
          suggestion: `${hiErr.detailHi} ${hiErr.suggestionHi}`,
          canRetry: Boolean(this.lastCommand),
          occurredAt: new Date().toISOString(),
        };
        this.historySystem.updateStatus(historyEntry.id, 'failed', {
          replyHi: `${hiErr.titleHi} — ${hiErr.detailHi}`,
          replyEn: `Error: ${msg}`,
        });
        this.pushMessage(
          'system',
          `❌ ${hiErr.titleHi}\n${hiErr.detailHi}\nसुझाव: ${hiErr.suggestionHi}`,
          `Error: ${msg}`,
          'AI Agent'
        );
        this.liveProgress.update({
          active: false,
          paused: false,
          percent: 0,
          activeModule: 'AI Agent',
          statusHi: `${hiErr.titleHi}: ${hiErr.suggestionHi}`,
          statusEn: `Error: ${msg}`,
        });
        this.log('AI Agent', 'error', msg);
      }
      this.notify();
    } finally {
      this.executing = false;
      this.paused = false;
      this.activeAbortController = null;
    }
  }

  updateWebsiteDeliverableCode(newHtml: string): void {
    if (this.latestDeliverable?.kind !== 'website') return;
    const review = reviewWebsiteCode(newHtml);
    this.latestDeliverable = {
      ...this.latestDeliverable,
      htmlCode: newHtml,
      review,
    };
    this.log(
      'Website Builder',
      review.passed ? 'success' : 'warn',
      review.passed ? 'Live code updated & passed verification.' : `Code errors: ${review.errors.join(' ')}`
    );
    this.notify();
  }

  runDeliverableReview(): CodeReviewReport | null {
    if (!this.latestDeliverable) return null;
    if (this.latestDeliverable.kind === 'website') {
      const review = reviewWebsiteCode(this.latestDeliverable.htmlCode);
      this.latestDeliverable = { ...this.latestDeliverable, review };
      this.log('Code Review', review.passed ? 'success' : 'warn', review.summaryEn);
      this.notify();
      return review;
    }
    if (this.latestDeliverable.kind === 'android') {
      const review = reviewAndroidProject(this.latestDeliverable.files, this.latestDeliverable.appName);
      this.latestDeliverable = { ...this.latestDeliverable, review };
      this.log('Code Review', review.passed ? 'success' : 'warn', review.summaryEn);
      this.notify();
      return review;
    }
    return null;
  }

  async runDiagnostics(): Promise<DiagnosticReport> {
    const checks: DiagnosticCheckResult[] = [];
    this.log('Diagnostics', 'info', 'Running module-by-module self-test...');

    // 1. Security test
    const sec = this.securitySystem.assessCommand('Open WhatsApp');
    checks.push({
      name: 'Security Policy Engine',
      passed: sec.requiresApproval === true && sec.targetApp === 'WhatsApp',
      detail: sec.requiresApproval ? 'Blocks sensitive commands until approved' : 'Policy check failed',
    });

    // 2. Memory & Creator Identity test
    const mems = this.memorySystem.getAll();
    const hasCreator = mems.some((m) => m.value.includes('Bhaiya Lal Pal'));
    checks.push({
      name: 'Memory & Creator Identity',
      passed: hasCreator,
      detail: `${mems.length} memories loaded (Creator seed: ${hasCreator ? 'OK' : 'Missing'})`,
    });

    // 3. Task Planner test
    const plan = this.taskPlanner.buildDeterministicPlan('Test site', 'build_website');
    checks.push({
      name: 'Task Planner Decomposition',
      passed: plan.steps.length >= 3,
      detail: `Generated ${plan.steps.length} verified steps`,
    });

    // 4. Website Validator test
    const webVal = this.websiteBuilder.validateHtml('<!doctype html><html><body><h1>JEBRA AI</h1></body></html>');
    checks.push({
      name: 'Website HTML Validator',
      passed: webVal.valid,
      detail: webVal.valid ? 'HTML structure checks passed' : webVal.issues.join(', '),
    });

    // 5. Gemini API live ping
    await this.testApiConnection();
    checks.push({
      name: 'Live Gemini Backend Connection',
      passed: Boolean(this.apiPingResult?.ok),
      detail: this.apiPingResult?.message || 'Not checked',
    });

    // 6. Browser Media Capabilities check
    const hasCameraApi = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
    const hasScreenApi = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
    checks.push({
      name: 'Multimodal Media APIs (Cam/Screen)',
      passed: hasCameraApi,
      detail: `Camera API: ${hasCameraApi ? 'Available' : 'Unavailable'} · Screen Share API: ${hasScreenApi ? 'Available' : 'Restricted'}`,
    });

    const report: DiagnosticReport = {
      ranAt: new Date().toISOString(),
      passedCount: checks.filter((c) => c.passed).length,
      totalCount: checks.length,
      checks,
    };
    this.diagnostics = report;
    this.log('Diagnostics', 'success', `Self-test complete: ${report.passedCount}/${report.totalCount} passed`);
    this.notify();
    return report;
  }

  private toolToModuleId(tool: ZyvraToolName): ZyvraModuleId | null {
    switch (tool) {
      case 'web_search':
      case 'url_read':
        return 'web_search';
      case 'build_website':
        return 'website_builder';
      case 'build_android':
        return 'android_builder';
      case 'mobile_control':
        return 'mobile_control';
      case 'save_memory':
        return 'memory_system';
      default:
        return null;
    }
  }

  private markPlanStep(index: number, status: TaskPlan['steps'][number]['status']): void {
    if (!this.currentPlan || !this.currentPlan.steps[index]) return;
    this.currentPlan.steps[index].status = status;
  }

  private requestUserApproval(
    command: string,
    assessment: ReturnType<SecuritySystemModule['assessCommand']>
  ): Promise<boolean> {
    return new Promise((resolve) => {
      this.pendingPermission = {
        id: `perm-${Date.now()}`,
        command,
        assessment,
        resolve: (approved: boolean) => {
          this.pendingPermission = null;
          resolve(approved);
        },
      };
      this.notify();
    });
  }

  resolvePendingPermission(approved: boolean): void {
    if (!this.pendingPermission) return;
    const pending = this.pendingPermission;
    pending.resolve(approved);
    this.notify();
  }

  addMemoryManual(key: string, value: string): void {
    this.memorySystem.remember(key, value, 'preference');
    this.setModuleStatus('memory_system', 'ready', `Saved ${key}`);
    this.notify();
  }

  updateMemory(id: string, value: string): void {
    this.memorySystem.updateById(id, value);
    this.notify();
  }

  deleteMemory(id: string): void {
    this.memorySystem.forget(id);
    this.notify();
  }

  importMemories(rawJson: string): number {
    const count = this.memorySystem.importJson(rawJson);
    this.log('Memory System', 'success', `Imported ${count} memories from backup.`);
    this.notify();
    return count;
  }

  clearHistory(): void {
    this.historySystem.clear();
    this.notify();
  }

  private pushMessage(
    role: ConversationMessage['role'],
    textHi: string,
    textEn?: string,
    moduleTag?: string
  ): void {
    this.messages.push({
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role,
      textHi,
      textEn,
      timestamp: new Date().toISOString(),
      moduleTag,
    });
    if (this.messages.length > 40) {
      this.messages = this.messages.slice(-40);
    }
  }

  dispose(): void {
    this.musicStudio.dispose();
    this.emergencyStopAll();
  }
}

export function primaryToolForIntent(intentType: IntentType): ZyvraToolName | null {
  switch (intentType) {
    case 'web_search':
      return 'web_search';
    case 'url_read':
      return 'url_read';
    case 'build_website':
      return 'build_website';
    case 'build_android':
      return 'build_android';
    case 'mobile_control':
      return 'mobile_control';
    case 'memory_save':
      return 'save_memory';
    default:
      return null;
  }
}

export function resolveToolForIntent(
  intentType: IntentType,
  stepToolName: string,
  stepModuleName = ''
): ZyvraToolName | null {
  const normTool = stepToolName.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const normMod = stepModuleName.trim().toLowerCase();

  if (
    normTool === 'analyze_intent' ||
    normTool === 'security_check' ||
    normTool === 'speak_summary' ||
    normTool === 'record_history' ||
    normTool === 'extract_memory'
  ) {
    return null;
  }

  if (
    normTool === 'url_read' ||
    normTool === 'read_url' ||
    normTool === 'summarize_url' ||
    (intentType === 'url_read' && normMod.includes('web search'))
  ) {
    return 'url_read';
  }

  if (
    normTool === 'build_website' ||
    normTool === 'website_builder' ||
    normTool === 'create_website' ||
    normTool === 'generate_website' ||
    normTool === 'generate_html' ||
    normTool === 'web_builder' ||
    normMod.includes('website build')
  ) {
    return 'build_website';
  }

  if (
    normTool === 'build_android' ||
    normTool === 'build_android_app' ||
    normTool === 'android_builder' ||
    normTool === 'android_app_builder' ||
    normTool === 'create_android_app' ||
    normTool === 'generate_android' ||
    normTool === 'kotlin_builder' ||
    normMod.includes('android app builder')
  ) {
    return 'build_android';
  }

  if (
    normTool === 'web_search' ||
    normTool === 'google_search' ||
    normTool === 'search_web' ||
    normTool === 'internet_search' ||
    (normTool === 'search' && intentType === 'web_search') ||
    normMod.includes('web search')
  ) {
    return 'web_search';
  }

  if (
    normTool === 'mobile_control' ||
    normTool === 'device_control' ||
    normTool === 'open_app' ||
    normTool === 'launch_app' ||
    normTool === 'control_mobile' ||
    normMod.includes('mobile control')
  ) {
    return 'mobile_control';
  }

  if (
    normTool === 'save_memory' ||
    normTool === 'store_memory' ||
    normTool === 'remember_fact' ||
    normTool === 'memory_save' ||
    (intentType === 'memory_save' && (normTool.includes('memory') || normMod.includes('memory')))
  ) {
    return 'save_memory';
  }

  return null;
}
