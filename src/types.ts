export type ZyvraModuleId =
  | 'ai_brain'
  | 'voice_recognition'
  | 'speech_to_text'
  | 'text_to_speech'
  | 'ai_agent'
  | 'task_planner'
  | 'tool_calling'
  | 'web_search'
  | 'website_builder'
  | 'android_builder'
  | 'mobile_control'
  | 'live_progress'
  | 'memory_system'
  | 'security_system'
  | 'history_system'
  | 'live_vision'
  | 'screen_ai'
  | 'media_studio';

export type ModuleRuntimeStatus = 'ready' | 'active' | 'waiting' | 'error';

export interface ZyvraModuleInfo {
  id: ZyvraModuleId;
  index: number;
  name: string;
  roleHi: string;
  roleEn: string;
  status: ModuleRuntimeStatus;
  lastActivity?: string;
}

export type AgentState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'planning'
  | 'executing'
  | 'paused'
  | 'speaking'
  | 'awaiting_permission'
  | 'error';

export type LanguageMode = 'bilingual' | 'hindi' | 'english' | 'hinglish';

export type BrainModelId = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface VoiceSettings {
  gender: 'female' | 'male';
  voiceName: 'Kore' | 'Aoede' | 'Puck' | 'Charon';
  speed: number;
  pitch: number;
  volume: number;
  languageMode: LanguageMode;
  wakeWordEnabled: boolean;
}

export type IntentType =
  | 'chat'
  | 'web_search'
  | 'url_read'
  | 'build_website'
  | 'build_android'
  | 'mobile_control'
  | 'memory_save'
  | 'vision_analyze'
  | 'screen_analyze'
  | 'media_studio';

export interface BrainResult {
  intentType: IntentType;
  replyHindi: string;
  replyEnglish: string;
  actionQuery: string;
  clarificationQuestion?: string;
  mobileAppTarget?: string;
  mobileActionDescription?: string;
  memoryKey?: string;
  memoryValue?: string;
  latencyMs?: number;
}

export interface TaskStep {
  id: string;
  titleHi: string;
  titleEn: string;
  moduleName: string;
  toolName: string;
  requiresApproval: boolean;
  status: 'pending' | 'running' | 'completed' | 'denied' | 'failed' | 'cancelled';
}

export interface TaskPlan {
  planTitle: string;
  steps: TaskStep[];
}

export interface LiveProgressState {
  active: boolean;
  paused?: boolean;
  percent: number;
  currentStepIndex: number;
  totalSteps: number;
  activeModule: string;
  statusHi: string;
  statusEn: string;
}

export interface SearchCitation {
  title: string;
  uri: string;
}

export interface AndroidProjectFile {
  path: string;
  language: string;
  content: string;
}

export interface AndroidScreenPreview {
  title: string;
  subtitle: string;
  primaryColor: string;
  cards: string[];
  actionLabel: string;
}

export interface CodeReviewCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface CodeReviewReport {
  passed: boolean;
  checkedAt: string;
  summaryHi: string;
  summaryEn: string;
  checks: CodeReviewCheck[];
  errors: string[];
  warnings: string[];
  requiredApisOrServices: string[];
}

export interface LiveTranscriptState {
  active: boolean;
  source: 'dictation' | 'live_voice' | null;
  userText: string;
  assistantText: string;
}

export type WebsiteTemplateId = 'custom' | 'portfolio' | 'business' | 'login_signup' | 'dashboard' | 'contact';

export type Deliverable =
  | {
      kind: 'website';
      title: string;
      templateType?: WebsiteTemplateId;
      summaryHi: string;
      summaryEn: string;
      htmlCode: string;
      review?: CodeReviewReport;
      createdAt: string;
    }
  | {
      kind: 'android';
      appName: string;
      packageName: string;
      summaryHi: string;
      summaryEn: string;
      files: AndroidProjectFile[];
      screenPreview?: AndroidScreenPreview;
      review?: CodeReviewReport;
      createdAt: string;
    }
  | {
      kind: 'search';
      query: string;
      summary: string;
      citations: SearchCitation[];
      createdAt: string;
    }
  | {
      kind: 'url_read';
      url: string;
      summary: string;
      createdAt: string;
    }
  | {
      kind: 'mobile_control';
      appTarget: string;
      actionDescription: string;
      launchUrl?: string;
      executedAt: string;
      approvedByUser: boolean;
    };

export interface MemoryItem {
  id: string;
  key: string;
  value: string;
  category: 'identity' | 'preference' | 'fact';
  pinned?: boolean;
  updatedAt: string;
}

export type HistoryStatus = 'completed' | 'pending' | 'denied' | 'failed' | 'cancelled';

export interface HistoryEntry {
  id: string;
  command: string;
  intentType: IntentType;
  status: HistoryStatus;
  replyHi: string;
  replyEn: string;
  timestamp: string;
  deliverableSummary?: string;
}

export interface SecurityAssessment {
  level: 'safe' | 'sensitive';
  requiresApproval: boolean;
  reasonHi: string;
  reasonEn: string;
  actionLabel: string;
  targetApp?: string;
}

export interface PendingPermissionRequest {
  id: string;
  command: string;
  assessment: SecurityAssessment;
  resolve: (approved: boolean) => void;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  textHi: string;
  textEn?: string;
  timestamp: string;
  moduleTag?: string;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: string;
  moduleName: string;
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export interface VisionAnalysisResult {
  id: string;
  timestamp: string;
  source: 'camera_single' | 'camera_continuous';
  question: string;
  descriptionHi: string;
  descriptionEn: string;
  detectedObjects: string[];
  detectedText: string;
  dominantColors: string[];
  sceneChange: string;
  framePreviewUrl?: string;
}

export interface ScreenAnalysisResult {
  id: string;
  timestamp: string;
  question: string;
  descriptionHi: string;
  descriptionEn: string;
  uiElements: string[];
  extractedText: string;
  nextActionTip: string;
}

export interface MediaStudioAsset {
  id: string;
  kind: 'image' | 'svg' | 'video' | 'audio';
  title: string;
  dataUrl: string;
  mimeType: string;
  createdAt: string;
}

export interface PermissionPolicyState {
  microphone: boolean;
  camera: boolean;
  screenCapture: boolean;
  mobileControl: boolean;
  clipboard: boolean;
}

export interface PerformanceStats {
  brainCalls: number;
  avgBrainLatencyMs: number;
  lastBrainLatencyMs: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
}

export interface DiagnosticCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface DiagnosticReport {
  ranAt: string;
  passedCount: number;
  totalCount: number;
  checks: DiagnosticCheckResult[];
}

export interface TaskCompletionBanner {
  id: string;
  titleHi: string;
  titleEn: string;
  detail: string;
  deliverableTab?: DrawerTab;
  completedAt: string;
}

export interface FriendlyErrorBanner {
  id: string;
  titleHi: string;
  titleEn: string;
  suggestion: string;
  canRetry: boolean;
  occurredAt: string;
}

// Legacy tabs preserved + JEBRA AI workstation views mapped seamlessly
export type DrawerTab =
  | 'live'
  | 'photo'
  | 'video'
  | 'android'
  | 'website'
  | 'coding'
  | 'music'
  | 'vision'
  | 'studio'
  | 'deliverable'
  | 'modules'
  | 'data'
  | 'guard'
  | 'control';

export type WorkstationId =
  | 'overview'
  | 'assistant'
  | 'photo'
  | 'video'
  | 'android'
  | 'website'
  | 'coding'
  | 'music';

export type CharacterPosture = 'standing' | 'walking' | 'sitting' | 'typing';

export type RoomLightingPresetId =
  | 'cyber_cyan'
  | 'crimson_pulse'
  | 'electric_violet'
  | 'emerald_matrix'
  | 'sunset_gold';

export interface RoomLightingPreset {
  id: RoomLightingPresetId;
  name: string;
  primaryHex: string;
  secondaryHex: string;
  ambientHex: string;
}

export interface CodingFile {
  id: string;
  name: string;
  language: 'html' | 'css' | 'javascript' | 'kotlin' | 'json' | 'markdown';
  content: string;
  updatedAt: string;
}

export interface CodingIssue {
  fileName: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface CodingAssistResult {
  explanationHi: string;
  explanationEn: string;
  fixedCode?: string;
  summary: string;
  issues: string[];
}

export interface MusicStepTrack {
  id: 'kick' | 'snare' | 'hihat' | 'bass' | 'synth';
  label: string;
  steps: boolean[];
}

export interface DownloadItem {
  id: string;
  fileName: string;
  category: 'image' | 'video' | 'audio' | 'website' | 'android' | 'code' | 'backup';
  mimeType: string;
  dataUrl: string;
  sizeLabel: string;
  createdAt: string;
}

export interface LicenseState {
  tier: 'trial' | 'pro' | 'expired';
  trialStartedAt: string;
  trialDaysTotal: number;
  licenseKeyMasked: string;
  verifiedAt?: string;
  statusMessage: string;
}

export interface ControlCenterProfile {
  userName: string;
  location: string;
  roleTitle: string;
}

export interface NotificationSettings {
  toastEnabled: boolean;
  soundAlertsEnabled: boolean;
  taskCompleteAlerts: boolean;
}

export interface ToastNotification {
  id: string;
  title: string;
  message: string;
  kind: 'info' | 'success' | 'warn';
  createdAt: number;
}

export type OutfitId =
  | 'casual_jeans_top'
  | 'traditional_suit'
  | 'kurti_jeans'
  | 'shirt_trousers'
  | 'salwar_suit'
  | 'jacket_jeans'
  | 'party_dress';

export interface OutfitOption {
  id: OutfitId;
  nameEn: string;
  nameHi: string;
  taglineEn: string;
  taglineHi: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  sleeveStyle: 'cap' | 'three_quarter' | 'full' | 'sleeveless';
  keywords: string[];
}
