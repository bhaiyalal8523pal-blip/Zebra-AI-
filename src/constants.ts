import type {
  MemoryItem,
  RoomLightingPreset,
  VoiceSettings,
  WebsiteTemplateId,
  WorkstationId,
  ZyvraModuleInfo,
} from './types';

export const CREATOR_IDENTITY = {
  assistantName: 'JEBRA AI',
  creatorName: 'Bhaiya Lal Pal',
  creatorNameHi: 'भैया लाल पाल',
  creatorLocation: 'Bahar Ganj',
  creatorLocationHi: 'बहार गंज',
  tagline: "DON'T JUST TALK. UNDERSTAND, EXECUTE & DELIVER.",
  greetingHi:
    'नमस्ते भैया लाल पाल जी! मैं JEBRA AI हूँ — आपका Futuristic 3D AI Computer Operating Environment। किसी भी 3D कंप्यूटर मॉनिटर पर क्लिक करें या बोलें!',
  greetingEn:
    'Welcome Bhaiya Lal Pal! I am JEBRA AI, your 3D Interactive AI Computer Operating Environment from Bahar Ganj. Click any 3D workstation monitor or give a voice command.',
} as const;

export const WORKSTATION_METADATA: ReadonlyArray<{
  id: Exclude<WorkstationId, 'overview'>;
  label: string;
  labelHi: string;
  shortTag: string;
  accentHex: string;
}> = [
  { id: 'assistant', label: 'AI Assistant', labelHi: 'AI सहायक', shortTag: 'CORE AI', accentHex: '#22d3ee' },
  { id: 'photo', label: 'Photo Studio', labelHi: 'फोटो स्टूडियो', shortTag: 'PHOTO', accentHex: '#f43f5e' },
  { id: 'video', label: 'Video Studio', labelHi: 'वीडियो स्टूडियो', shortTag: 'VIDEO', accentHex: '#a855f7' },
  { id: 'android', label: 'Android Builder', labelHi: 'Android बिल्डर', shortTag: 'ANDROID', accentHex: '#10b981' },
  { id: 'website', label: 'Website Builder', labelHi: 'वेबसाइट बिल्डर', shortTag: 'WEB', accentHex: '#3b82f6' },
  { id: 'coding', label: 'Coding Desk', labelHi: 'कोडिंग डेस्क', shortTag: 'CODE IDE', accentHex: '#f59e0b' },
  { id: 'music', label: 'Music Studio', labelHi: 'म्यूज़िक स्टूडियो', shortTag: 'AUDIO', accentHex: '#ec4899' },
];

export const ROOM_LIGHTING_PRESETS: ReadonlyArray<RoomLightingPreset> = [
  { id: 'cyber_cyan', name: 'Cyber Cyan', primaryHex: '#06b6d4', secondaryHex: '#7c3aed', ambientHex: '#1e3a8a' },
  { id: 'crimson_pulse', name: 'Crimson Pulse', primaryHex: '#f43f5e', secondaryHex: '#8b5cf6', ambientHex: '#4c1d95' },
  { id: 'electric_violet', name: 'Electric Violet', primaryHex: '#a855f7', secondaryHex: '#3b82f6', ambientHex: '#312e81' },
  { id: 'emerald_matrix', name: 'Emerald Matrix', primaryHex: '#10b981', secondaryHex: '#06b6d4', ambientHex: '#064e3b' },
  { id: 'sunset_gold', name: 'Sunset Gold', primaryHex: '#f59e0b', secondaryHex: '#ef4444', ambientHex: '#7c2d12' },
];

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  gender: 'female',
  voiceName: 'Kore',
  speed: 1.0,
  pitch: 1.0,
  volume: 1.0,
  languageMode: 'bilingual',
  wakeWordEnabled: false,
};

export const VOICE_OPTIONS: Array<{
  voiceName: VoiceSettings['voiceName'];
  gender: 'female' | 'male';
  label: string;
}> = [
  { voiceName: 'Kore', gender: 'female', label: 'Kore (Female · Warm)' },
  { voiceName: 'Aoede', gender: 'female', label: 'Aoede (Female · Bright)' },
  { voiceName: 'Puck', gender: 'male', label: 'Puck (Male · Dynamic)' },
  { voiceName: 'Charon', gender: 'male', label: 'Charon (Male · Deep)' },
];

export const WEBSITE_TEMPLATES: Array<{
  id: WebsiteTemplateId;
  label: string;
  promptHint: string;
}> = [
  { id: 'portfolio', label: 'Portfolio', promptHint: 'Modern personal AI portfolio website for Bhaiya Lal Pal from Bahar Ganj' },
  { id: 'business', label: 'Business', promptHint: 'Modern agency & service business landing page with pricing and testimonials' },
  { id: 'login_signup', label: 'Login / Signup', promptHint: 'Clean authentication portal with interactive Login and Signup toggle tabs' },
  { id: 'dashboard', label: 'Dashboard', promptHint: 'Interactive analytics dashboard with cards, search filter, and stats charts' },
  { id: 'contact', label: 'Contact Page', promptHint: 'Responsive contact page with validated inquiry form and location card' },
];

export const INITIAL_CORE_MODULES: ZyvraModuleInfo[] = [
  {
    id: 'ai_brain',
    index: 1,
    name: 'AI Brain & Intelligence Engine',
    roleHi: 'हिंदी, अंग्रेज़ी और हिंग्लिश समझकर तार्किक निर्णय और उत्तर तैयार करना।',
    roleEn: 'NLU, Hindi/English/Hinglish reasoning, intent detection & model switching.',
    status: 'ready',
  },
  {
    id: 'voice_recognition',
    index: 2,
    name: 'Voice Recognition & Wake Word',
    roleHi: 'माइक से आवाज सुनना, वेक-वर्ड पहचानना और रियल-टाइम संवाद चलाना।',
    roleEn: 'Mic capture, wake word detection ("Hey JEBRA"), & Gemini Live streaming.',
    status: 'ready',
  },
  {
    id: 'speech_to_text',
    index: 3,
    name: 'Speech-to-Text Engine',
    roleHi: 'बोली गई हिंदी/अंग्रेज़ी/हिंग्लिश आवाज को तुरंत टेक्स्ट में बदलना।',
    roleEn: 'Real-time Web Speech & Gemini 3.5 Transcribe audio-to-text conversion.',
    status: 'ready',
  },
  {
    id: 'text_to_speech',
    index: 4,
    name: 'Text-to-Speech Voice Studio',
    roleHi: 'महिला/पुरुष आवाज, गति और पिच नियंत्रण के साथ प्राकृतिक हिंदी/अंग्रेज़ी आवाज।',
    roleEn: 'Natural Hindi/English/Hinglish voice synthesis with Male/Female, speed & volume.',
    status: 'ready',
  },
  {
    id: 'ai_agent',
    index: 5,
    name: 'Autonomous AI Agent Core',
    roleHi: 'स्वयं काम शुरू, पॉज़, रीज़्यूम, रीट्राई और सुरक्षित स्टॉप नियंत्रण।',
    roleEn: 'Autonomous execution engine with Pause, Resume, Stop & Retry controls.',
    status: 'ready',
  },
  {
    id: 'task_planner',
    index: 6,
    name: 'Task Planner & Breakdown',
    roleHi: 'बड़े निर्देशों को सत्यापित चरणों में बाँटना और निगरानी करना।',
    roleEn: 'Multi-step goal decomposition, tool routing, & step monitoring.',
    status: 'ready',
  },
  {
    id: 'tool_calling',
    index: 7,
    name: 'Tool Integration & API Center',
    roleHi: 'जरूरत के अनुसार वेब, बिल्डर, विज़न और मीडिया टूल्स को जोड़ना।',
    roleEn: 'Validated tool registry, API health tests, & multi-tool dispatch.',
    status: 'ready',
  },
  {
    id: 'web_search',
    index: 8,
    name: 'Web Search & URL Reader',
    roleHi: 'लाइव इंटरनेट खोज, प्रमाणित लिंक और वेबपेज सारांश।',
    roleEn: 'Google Search grounding, live citations, & URL content summarization.',
    status: 'ready',
  },
  {
    id: 'website_builder',
    index: 9,
    name: 'Website Building System',
    roleHi: 'टेम्पलेट्स, इमेज अपलोड, लाइव कोड एडिटर और रेस्पॉन्सिव प्रीव्यू।',
    roleEn: 'Templates, image embed, desktop/mobile preview, live code edit & export.',
    status: 'ready',
  },
  {
    id: 'android_builder',
    index: 10,
    name: 'Android App Builder',
    roleHi: 'Kotlin + Jetpack Compose स्क्रीन, प्रीव्यू, थीम और ZIP प्रोजेक्ट एक्सपोर्ट।',
    roleEn: 'Jetpack Compose UI, Android phone preview, Gradle config & ZIP export.',
    status: 'ready',
  },
  {
    id: 'mobile_control',
    index: 11,
    name: 'Mobile Control & Automation',
    roleHi: 'अनुमति मिलने पर मोबाइल ऐप खोलना, ऑटोमेशन लॉग और स्टॉप नियंत्रण।',
    roleEn: 'Permission-gated app launch, deep-link automation, & workflow logs.',
    status: 'ready',
  },
  {
    id: 'live_vision',
    index: 12,
    name: 'Live Camera & Continuous Vision',
    roleHi: 'फ्रंट/रियर कैमरा, ज़ूम, OCR, ऑब्जेक्ट व दिशा बदलाव की लाइव पहचान।',
    roleEn: 'Strict frame-only camera vision, continuous tracking, OCR & visual Q&A.',
    status: 'ready',
  },
  {
    id: 'screen_ai',
    index: 13,
    name: 'Live Screen Sharing & Screen AI',
    roleHi: 'अनुमति के साथ स्क्रीन शेयर, टेक्स्ट/बटन पहचान और नेविगेशन मदद।',
    roleEn: 'Display capture preview, UI element detection, OCR & screen guidance.',
    status: 'ready',
  },
  {
    id: 'media_studio',
    index: 14,
    name: 'Photo, Video & Music Studio',
    roleHi: 'इमेज एडिट, बैकग्राउंड हटाना/बदलना, WebM वीडियो व बीट स्टूडियो।',
    roleEn: 'Canvas alpha bg-removal, enhancement, WebM video storyboard & Web Audio DAW.',
    status: 'ready',
  },
  {
    id: 'live_progress',
    index: 15,
    name: 'Live Progress & Diagnostics',
    roleHi: 'रियल-टाइम प्रोग्रेस बार, लॉग्स और मॉड्यूल-दर-मॉड्यूल सेल्फ टेस्ट।',
    roleEn: 'Live progress telemetry, execution logs & full diagnostic reporting.',
    status: 'ready',
  },
  {
    id: 'memory_system',
    index: 16,
    name: 'Memory & Personalization',
    roleHi: 'निर्माता पहचान, पसंद, खोज, बैकअप और रिस्टोर नियंत्रण।',
    roleEn: 'Long-term creator/user memory with search, edit, JSON backup & restore.',
    status: 'ready',
  },
  {
    id: 'security_system',
    index: 17,
    name: 'Security, Privacy & Permissions',
    roleHi: 'कैमरा/माइक/स्क्रीन इंडिकेटर, अनुमति टॉगल और आपातकालीन स्टॉप।',
    roleEn: 'Permission guard, hardware indicators, activity logs & Emergency Stop.',
    status: 'ready',
  },
  {
    id: 'history_system',
    index: 18,
    name: 'History & Records Manager',
    roleHi: 'पूरे, अधूरे, रोके गए और असफल कार्यों का फ़िल्टर व एक्सपोर्ट रिकॉर्ड।',
    roleEn: 'Filterable persistent task records with re-run and JSON export.',
    status: 'ready',
  },
];

export const SEED_MEMORIES: MemoryItem[] = [
  {
    id: 'mem-creator',
    key: 'Creator (निर्माता)',
    value: 'Bhaiya Lal Pal (भैया लाल पाल)',
    category: 'identity',
    pinned: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'mem-location',
    key: 'Hometown (स्थान)',
    value: 'Bahar Ganj (बहार गंज)',
    category: 'identity',
    pinned: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
  {
    id: 'mem-language',
    key: 'Language Support (भाषा)',
    value: 'Hindi + English + Hinglish (JEBRA AI 3D OS)',
    category: 'preference',
    pinned: true,
    updatedAt: '2026-12-12T00:00:00.000Z',
  },
];

export const QUICK_COMMAND_PRESETS = [
  {
    label: '🌐 Website',
    command: 'भैया लाल पाल जी (बहार गंज) के लिए एक आधुनिक AI Portfolio Website बनाओ।',
  },
  {
    label: '📱 Android App',
    command: 'एक Hindi Voice Task Manager Android App (Jetpack Compose) तैयार करो।',
  },
  {
    label: '🎨 Photo Art',
    command: 'JEBRA AI के लिए एक Futuristic Cyber Neon Poster डिज़ाइन करो।',
  },
  {
    label: '🔍 Web Search',
    command: 'आज की ताज़ा AI और टेक्नोलॉजी खबरें खोजकर बताओ।',
  },
  {
    label: '👁️ Live Vision',
    command: 'लाइव कैमरा विज़न खोलो और सामने क्या दिख रहा है बताओ।',
  },
  {
    label: '🔒 Mobile Guard',
    command: 'WhatsApp खोलो और पापा को कॉल करने के लिए तैयार करो।',
  },
] as const;
