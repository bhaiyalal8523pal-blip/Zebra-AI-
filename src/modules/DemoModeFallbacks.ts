import type {
  AndroidProjectFile,
  AndroidScreenPreview,
  BrainResult,
  CodingAssistResult,
  IntentType,
  LanguageMode,
  SearchCitation,
  TaskPlan,
  WebsiteTemplateId,
} from '../types';

export type ApiRequirementTier = 'free_local' | 'standard_key_demo' | 'paid_tier_demo';

export interface FeatureApiRequirement {
  id: string;
  featureName: string;
  tier: ApiRequirementTier;
  tierLabel: string;
  apiNeeded: string;
  howItWorksNow: string;
}

export const FEATURE_API_KEY_CATALOG: FeatureApiRequirement[] = [
  {
    id: 'room_3d_avatar',
    featureName: '3D Gaming Room, Character & 7 Outfits',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (Local WebGL / Three.js)',
    howItWorksNow: 'Runs 100% locally in your browser with interactive desks, RGB lights & posture controls.',
  },
  {
    id: 'photo_canvas_editor',
    featureName: 'Photo Upload, BG Removal, Filters & PNG Export',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (Local HTML5 Canvas 2D)',
    howItWorksNow: 'Upload any image, key dark/light/green backgrounds, sharpen, crop & save PNG free.',
  },
  {
    id: 'video_webm_engine',
    featureName: 'Video Storyboard, Trim, Speed & WebM Export',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (Local Canvas + MediaRecorder)',
    howItWorksNow: 'Generates animated WebM storyboards, photo motion & clip trims directly in browser.',
  },
  {
    id: 'music_sequencer_wav',
    featureName: '16-Step Beat Sequencer, SFX, Mic Rec & WAV Export',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (Local Web Audio API)',
    howItWorksNow: 'Synthesizes beats, sound effects, lowpass trims & exports PCM16 .WAV locally.',
  },
  {
    id: 'coding_ide_sandbox',
    featureName: 'Coding Workstation IDE, Static Checks & ZIP Export',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (Browser Sandbox + JS Parser)',
    howItWorksNow: 'Multi-file editing, live HTML/CSS/JS preview, syntax linting & ZIP export run locally.',
  },
  {
    id: 'voice_browser_tts',
    featureName: 'Browser Dictation & Hindi/English Voice Output',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (Web Speech API Fallback)',
    howItWorksNow: 'Speaks responses aloud via local browser SpeechSynthesis when server TTS is in Demo Mode.',
  },
  {
    id: 'memory_guard',
    featureName: 'Memory System, History & Security Guard Gate',
    tier: 'free_local',
    tierLabel: 'FREE · NO API KEY',
    apiNeeded: 'None (LocalStorage Policy Engine)',
    howItWorksNow: 'Persists preferences locally and requires explicit approval for sensitive actions.',
  },
  {
    id: 'ai_brain_planner',
    featureName: 'AI Brain, Task Planner & Code Assist',
    tier: 'standard_key_demo',
    tierLabel: 'DEMO MODE · OPTIONAL KEY',
    apiNeeded: 'GEMINI_API_KEY (Free Tier / Standard)',
    howItWorksNow: 'Live Gemini when configured; automatic Demo Mode intent engine + code analyzer without key.',
  },
  {
    id: 'web_android_builders',
    featureName: 'AI Website Builder & Android Kotlin Generator',
    tier: 'standard_key_demo',
    tierLabel: 'DEMO MODE · OPTIONAL KEY',
    apiNeeded: 'GEMINI_API_KEY (Optional)',
    howItWorksNow: 'Generates responsive HTML5 websites & Kotlin Compose templates cleanly in Demo Mode.',
  },
  {
    id: 'vision_screen_search',
    featureName: 'Camera Vision Q&A, Screen AI & Web Search/URL Read',
    tier: 'standard_key_demo',
    tierLabel: 'DEMO MODE · OPTIONAL KEY',
    apiNeeded: 'GEMINI_API_KEY + Google Grounding',
    howItWorksNow: 'Camera preview & screenshot upload work free; AI Q&A & search provide structured Demo guidance.',
  },
  {
    id: 'gemini_live_stream',
    featureName: 'Gemini Live Audio Stream & Neural TTS',
    tier: 'standard_key_demo',
    tierLabel: 'DEMO MODE · OPTIONAL KEY',
    apiNeeded: 'GEMINI_API_KEY (Live WebSocket)',
    howItWorksNow: 'Uses Demo Live Voice + Browser Web Speech playback seamlessly without any key.',
  },
  {
    id: 'paid_cloud_generators',
    featureName: 'Photoreal Imagen/Nano Banana, Veo/Omni Video & Lyria Music',
    tier: 'paid_tier_demo',
    tierLabel: 'SANDBOX DEMO (NO PAID KEY)',
    apiNeeded: 'Paid Billing Google Cloud API Keys',
    howItWorksNow: 'Replaced by free SVG Art, Canvas WebM Video & Web Audio Studio so you never need to pay.',
  },
];

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : null;
}

export function classifyPromptIntent(prompt: string): IntentType {
  const trimmed = prompt.trim();
  const lower = trimmed.toLowerCase();

  if (extractFirstUrl(trimmed)) return 'url_read';
  if (/(camera|webcam|live vision|look around|what is in front|कैमरा\s*(देख|खोल|ऑन)|सामने क्या)/i.test(lower)) {
    return 'vision_analyze';
  }
  if (/(screen\s*ai|share screen|screenshot|स्क्रीन\s*(समझा|देख|शेयर|एनाल)|setting guide)/i.test(lower)) {
    return 'screen_analyze';
  }
  if (/(poster|svg|vector art|generate image|artwork|photo studio|तस्वीर बना|पोस्टर बना|चित्र बना)/i.test(lower)) {
    return 'media_studio';
  }
  if (/(android|kotlin|jetpack compose|\bapk\b|एंड्रॉयड|ऐप बना|मोबाइल ऐप)/i.test(lower)) {
    return 'build_android';
  }
  if (/(website|landing page|portfolio|login page|dashboard|html|वेबसाइट|पोर्टफोलियो|पेज बना)/i.test(lower)) {
    return 'build_website';
  }
  if (
    /(open\s+(?:whatsapp|youtube|chrome|settings|camera|dialer|maps)|whatsapp|call\b|send\s+(?:sms|message)|toggle\s+wi-?fi|alarm|कॉल कर|व्हाट्सएप|अलार्म)/i.test(
      lower
    )
  ) {
    return 'mobile_control';
  }
  if (/(remember\s+that|yaad\s*rakh|याद रखो|save\s+memory|मेमोरी में सेव)/i.test(lower)) {
    return 'memory_save';
  }
  if (/(search|latest\s+news|weather|price|news\b|google|खोजो|सर्च|ताज़ा खबर|मौसम)/i.test(lower)) {
    return 'web_search';
  }
  return 'chat';
}

function detectMobileTarget(prompt: string): { target: string; action: string } {
  const lower = prompt.toLowerCase();
  if (lower.includes('whatsapp')) return { target: 'WhatsApp', action: 'Open WhatsApp or prepare message' };
  if (lower.includes('youtube')) return { target: 'YouTube', action: 'Open YouTube video search' };
  if (lower.includes('setting')) return { target: 'Android Settings', action: 'Open device settings panel' };
  if (lower.includes('call') || lower.includes('कॉल')) return { target: 'Phone Dialer', action: 'Prepare voice call' };
  if (lower.includes('alarm') || lower.includes('अलार्म')) return { target: 'Clock / Alarm', action: 'Set alarm' };
  if (lower.includes('wi-fi') || lower.includes('wifi')) return { target: 'Wi-Fi Settings', action: 'Toggle Wi-Fi' };
  return { target: 'Mobile App', action: prompt.trim() };
}

function extractMemoryPair(prompt: string): { key: string; value: string } {
  const cleaned = prompt
    .replace(/^(?:please\s+)?(?:remember\s+that|yaad\s*rakho(?:\s+ki)?|याद रखो(?:\s+कि)?|save\s+memory[:\s]*)/i, '')
    .trim();
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx > 0 && colonIdx < 32) {
    return {
      key: cleaned.slice(0, colonIdx).trim(),
      value: cleaned.slice(colonIdx + 1).trim() || cleaned,
    };
  }
  const isMatch = cleaned.match(/^([a-z0-9\s]{2,28})\s+(?:is|hai|=)\s+(.+)$/i);
  if (isMatch) {
    return { key: isMatch[1].trim(), value: isMatch[2].trim() };
  }
  return { key: 'Saved Note', value: cleaned || prompt.trim() };
}

export function demoBrainThink(params: {
  prompt: string;
  languageMode?: LanguageMode;
  memories?: Array<{ key: string; value: string }>;
}): BrainResult & { demoMode: true; modelUsed: string } {
  const prompt = params.prompt.trim();
  const lang = params.languageMode ?? 'bilingual';
  const intentType = classifyPromptIntent(prompt);
  const lower = prompt.toLowerCase();

  let replyHindi = '';
  let replyEnglish = '';
  let mobileAppTarget: string | undefined;
  let mobileActionDescription: string | undefined;
  let memoryKey: string | undefined;
  let memoryValue: string | undefined;

  if (intentType === 'build_website') {
    replyHindi = '[Demo Mode] बिल्कुल, JEBRA AI अभी आपके निर्देश के अनुसार आधुनिक, रिस्पॉन्सिव वेबसाइट तैयार कर रहा है।';
    replyEnglish = '[Demo Mode] Generating a responsive HTML5 website deliverable with live preview right now.';
  } else if (intentType === 'build_android') {
    replyHindi = '[Demo Mode] बिल्कुल, JEBRA AI अभी Jetpack Compose और Kotlin में Android ऐप प्रोजेक्ट बना रहा है।';
    replyEnglish = '[Demo Mode] Generating a Kotlin + Jetpack Compose Android Studio project with preview right now.';
  } else if (intentType === 'web_search') {
    replyHindi = `[Demo Mode] "${prompt}" के लिए स्थानीय डेमो सर्च सारांश तैयार किया जा रहा है (लाइव इंटरनेट सर्च के लिए GEMINI_API_KEY वैकल्पिक है)।`;
    replyEnglish = `[Demo Mode] Preparing structured Demo Mode research notes for "${prompt}" (live Google Search grounding activates when GEMINI_API_KEY is configured).`;
  } else if (intentType === 'url_read') {
    const url = extractFirstUrl(prompt) || 'https://example.com';
    replyHindi = `[Demo Mode] लिंक ${url} का डेमो विश्लेषण तैयार है (लाइव वेबसाइट फ़ेच के लिए स्टैंडर्ड API कुंजी उपयोगी होती है)।`;
    replyEnglish = `[Demo Mode] Prepared structured URL summary for ${url} in Demo Mode.`;
  } else if (intentType === 'media_studio') {
    replyHindi = '[Demo Mode] JEBRA Photo Studio में क्रिस्प SVG वेक्टर आर्टवर्क तैयार किया जा रहा है — बिना किसी पेड API कुंजी के।';
    replyEnglish = '[Demo Mode] Crafting crisp SVG vector artwork directly in Photo Studio with zero paid API keys.';
  } else if (intentType === 'mobile_control') {
    const target = detectMobileTarget(prompt);
    mobileAppTarget = target.target;
    mobileActionDescription = target.action;
    replyHindi = `[Demo Mode] ${target.target} कमांड चलाने से पहले आपकी सुरक्षा अनुमति (Guard Approval) ज़रूरी है।`;
    replyEnglish = `[Demo Mode] Awaiting your Security Guard approval before executing ${target.target} control.`;
  } else if (intentType === 'memory_save') {
    const mem = extractMemoryPair(prompt);
    memoryKey = mem.key;
    memoryValue = mem.value;
    replyHindi = `[Demo Mode] जी याद रख लिया: ${mem.key} → ${mem.value}`;
    replyEnglish = `[Demo Mode] Saved to local memory: ${mem.key} → ${mem.value}`;
  } else if (intentType === 'vision_analyze') {
    replyHindi = '[Demo Mode] लाइव कैमरा Vision टैब खोल रहा हूँ। कैमरा चालू करके Analyze Frame दबाएं।';
    replyEnglish = '[Demo Mode] Opening Vision tab for camera frame preview and local Demo visual analysis.';
  } else if (intentType === 'screen_analyze') {
    replyHindi = '[Demo Mode] Screen AI टैब खोल रहा हूँ। Share Screen या Upload Screenshot से स्क्रीन गाइड प्राप्त करें।';
    replyEnglish = '[Demo Mode] Opening Vision tab for authorized screen share or screenshot explanation.';
  } else {
    // Conversational response covering identity, capabilities, Hinglish/Hindi/English
    if (/(creator|owner|kisne banaya|who made|bhaiya lal|बहार गंज|bahar ganj)/i.test(lower)) {
      replyHindi =
        '[Demo Mode] मैं JEBRA AI हूँ — मुझे भैया लाल पाल (बहार गंज) ने बनाया है। अभी मैं फ्री लोकल + डेमो मोड में हूँ: आप 3D रूम, आउटफिट, फोटो/वीडियो/म्यूजिक स्टूडियो, कोडिंग IDE, वेबसाइट और एंड्रॉयड बिल्डर बिना किसी पेड API कुंजी के चला सकते हैं!';
      replyEnglish =
        '[Demo Mode] I am JEBRA AI, created by Bhaiya Lal Pal from Bahar Ganj. Currently running in Free Local + Demo Mode with zero paid API keys needed.';
    } else if (/(parichay|introduce|hello|namaste|hi\b|hey\b|kaun ho|who are you|नमस्ते|परिचय)/i.test(lower)) {
      const memCount = params.memories?.length ?? 0;
      replyHindi =
        lang === 'hinglish'
          ? `[Demo Mode] Namaste! Main JEBRA AI hoon (${memCount} memories loaded). Aap bina kisi paid API key ke 3D room, Photo/Video/Music Studios, Coding IDE, Website aur Android App Builder try kar sakte hain!`
          : `[Demo Mode] नमस्ते! मैं JEBRA AI हूँ — आपका 3D कंप्यूटर ऑपरेटिंग एनवायरनमेंट। अभी ${memCount} मेमोरी सक्रिय हैं और सभी स्टूडियो बिना पेड API कुंजी के काम कर रहे हैं।`;
      replyEnglish =
        '[Demo Mode] Hello! I am JEBRA AI. All local 3D workstations and Demo Mode AI builders are active without needing a paid API key.';
    } else {
      replyHindi =
        lang === 'hinglish'
          ? `[Demo Mode] Samajh gaya: "${prompt}". Aap Website, Android App, Photo Art, Coding IDE ya Memory commands try kar sakte hain — sab Demo Mode me bina paid key ke chalta hai.`
          : `[Demo Mode] आपका संदेश मिला: "${prompt}"। मैं JEBRA AI डेमो इंजन से जवाब दे रहा हूँ — वेबसाइट, एंड्रॉयड ऐप, फोटो आर्ट, म्यूज़िक या कोडिंग वर्कस्टेशन आज़माएं!`;
      replyEnglish = `[Demo Mode] Received "${prompt}". JEBRA AI Demo Mode is active — try building a website, Android app, SVG poster, or opening any 3D workstation.`;
    }
  }

  return {
    intentType,
    replyHindi: lang === 'english' ? replyEnglish : replyHindi,
    replyEnglish,
    actionQuery: prompt,
    mobileAppTarget,
    mobileActionDescription,
    memoryKey,
    memoryValue,
    demoMode: true,
    modelUsed: 'jebra-local-demo-engine',
    latencyMs: 12,
  };
}

export function demoTaskPlan(goal: string, intentType: IntentType): TaskPlan {
  const shortGoal = goal.trim().slice(0, 40) || 'Requested task';
  switch (intentType) {
    case 'build_website':
      return {
        planTitle: `[Demo Mode] Website Plan: ${shortGoal}`,
        steps: [
          {
            id: 'demo-1',
            titleHi: 'वेबसाइट लेआउट और कॉम्पोनेंट्स की योजना बनाना',
            titleEn: 'Design responsive layout & neon sections',
            moduleName: 'AI Brain Module',
            toolName: 'analyze_intent',
            requiresApproval: false,
            status: 'pending',
          },
          {
            id: 'demo-2',
            titleHi: 'HTML5 + CSS + JavaScript कोड जनरेट करना',
            titleEn: 'Assemble verified interactive HTML5 deliverable',
            moduleName: 'Website Builder Module',
            toolName: 'build_website',
            requiresApproval: false,
            status: 'pending',
          },
          {
            id: 'demo-3',
            titleHi: 'कोड जांच और हिंदी वॉइस सारांश देना',
            titleEn: 'Verify markup and deliver live preview',
            moduleName: 'Text To Speech Module',
            toolName: 'speak_summary',
            requiresApproval: false,
            status: 'pending',
          },
        ],
      };
    case 'build_android':
      return {
        planTitle: `[Demo Mode] Android Compose Plan: ${shortGoal}`,
        steps: [
          {
            id: 'demo-1',
            titleHi: 'Jetpack Compose स्क्रीन और थीम तैयार करना',
            titleEn: 'Structure Kotlin Compose UI & Material 3 theme',
            moduleName: 'AI Brain Module',
            toolName: 'analyze_intent',
            requiresApproval: false,
            status: 'pending',
          },
          {
            id: 'demo-2',
            titleHi: 'AndroidManifest, Gradle और Kotlin फाइलें बनाना',
            titleEn: 'Generate Kotlin, Manifest & Gradle files',
            moduleName: 'Android App Builder Module',
            toolName: 'build_android',
            requiresApproval: false,
            status: 'pending',
          },
          {
            id: 'demo-3',
            titleHi: 'स्टैटिक कोड चेक और ZIP एक्सपोर्ट तैयार करना',
            titleEn: 'Validate Kotlin syntax & deliver ZIP bundle',
            moduleName: 'History System Module',
            toolName: 'record_history',
            requiresApproval: false,
            status: 'pending',
          },
        ],
      };
    case 'web_search':
      return {
        planTitle: `[Demo Mode] Search Plan: ${shortGoal}`,
        steps: [
          {
            id: 'demo-1',
            titleHi: 'सर्च प्रश्न तैयार करना',
            titleEn: 'Prepare Demo Mode search query',
            moduleName: 'AI Brain Module',
            toolName: 'analyze_intent',
            requiresApproval: false,
            status: 'pending',
          },
          {
            id: 'demo-2',
            titleHi: 'डेमो नॉलेज और संदर्भ संकलित करना',
            titleEn: 'Compile Demo Mode summary & reference links',
            moduleName: 'Web Search Module',
            toolName: 'web_search',
            requiresApproval: false,
            status: 'pending',
          },
        ],
      };
    default:
      return {
        planTitle: `[Demo Mode] Autonomous Plan`,
        steps: [
          {
            id: 'demo-1',
            titleHi: `निर्देश समझना: ${shortGoal}`,
            titleEn: 'Analyze instruction in Demo Mode',
            moduleName: 'AI Brain Module',
            toolName: 'analyze_intent',
            requiresApproval: false,
            status: 'pending',
          },
          {
            id: 'demo-2',
            titleHi: 'सुरक्षित परिणाम तैयार कर उत्तर देना',
            titleEn: 'Execute safe response & voice output',
            moduleName: 'Text To Speech Module',
            toolName: 'speak_summary',
            requiresApproval: false,
            status: 'pending',
          },
        ],
      };
  }
}

export function demoWebSearch(query: string): {
  summary: string;
  citations: SearchCitation[];
  demoMode: true;
} {
  const q = query.trim();
  return {
    summary:
      `[Demo Mode · No Live Search Key Active]\n` +
      `Query: "${q}"\n\n` +
      `• यह ऑफ़लाइन Demo Mode परिणाम है — रीयल-टाइम Google Search ग्राउंडिंग के लिए सर्वर पर GEMINI_API_KEY आवश्यक होती है (कोई पेड कुंजी अनिवार्य नहीं है)।\n` +
      `• JEBRA AI में आप अभी भी नीचे दिए गए सत्यापित पोर्टल्स खोल सकते हैं या किसी स्पेसिफ़िक URL को Read URL से समराइज कर सकते हैं।`,
    citations: [
      {
        title: `Search "${q}" on Wikipedia (Open Reference)`,
        uri: `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(q)}`,
      },
      {
        title: `MDN Web Docs Reference`,
        uri: `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}`,
      },
    ],
    demoMode: true,
  };
}

export function demoReadUrl(url: string, question?: string): {
  url: string;
  summary: string;
  demoMode: true;
} {
  const cleanUrl = url.trim();
  return {
    url: cleanUrl,
    summary:
      `[Demo Mode · Local URL Inspector]\n` +
      `URL: ${cleanUrl}\n` +
      (question ? `Question: ${question}\n\n` : '\n') +
      `लाइव वेबपेज सामग्री पढ़ने (URL Context Fetch) के लिए सर्वर पर GEMINI_API_KEY सेट होनी चाहिए। डेमो मोड में आप इस लिंक को सीधे ब्राउज़र में खोलकर जांच सकते हैं या पृष्ठ का टेक्स्ट चैट में पेस्ट करके विश्लेषण करा सकते हैं।`,
    demoMode: true,
  };
}

export function demoBuildWebsite(
  specification: string,
  templateType: WebsiteTemplateId = 'custom',
  embeddedImageDataUrl?: string
): {
  title: string;
  summaryHi: string;
  summaryEn: string;
  htmlCode: string;
  demoMode: true;
} {
  const specClean = specification.trim() || 'Modern Futuristic Responsive Website';
  const lower = specClean.toLowerCase();
  const isPortfolio = templateType === 'portfolio' || lower.includes('portfolio');
  const isCafe = lower.includes('cafe') || lower.includes('coffee') || lower.includes('restaurant');
  const isLogin = templateType === 'login_signup' || lower.includes('login') || lower.includes('auth');
  const isDashboard = templateType === 'dashboard' || lower.includes('dashboard');

  const title = isCafe
    ? 'Cyber Brew Café — Crafted by Bhaiya Lal Pal'
    : isPortfolio
      ? 'Bhaiya Lal Pal — AI & XR Creator Portfolio'
      : isLogin
        ? 'JEBRA Access Portal — Sign In & Sign Up'
        : isDashboard
          ? 'JEBRA Analytics & Control Dashboard'
          : `JEBRA Studio Site · ${specClean.slice(0, 32)}`;

  const heroAccent = isCafe ? '#f59e0b' : isLogin ? '#a855f7' : '#22d3ee';
  const heroHeadline = isCafe
    ? 'Artisan Espresso & Futuristic Lounge'
    : isPortfolio
      ? 'Building Tomorrow’s 3D Spatial & AI Apps'
      : isLogin
        ? 'Secure Multi-Factor Portal'
        : isDashboard
          ? 'Live System Metrics & KPIs'
          : specClean.slice(0, 56);

  const heroImageHtml = embeddedImageDataUrl
    ? `<img src="${embeddedImageDataUrl}" alt="Uploaded showcase artwork" style="width:100%;max-height:240px;object-fit:cover;border-radius:14px;border:1px solid rgba(255,255,255,0.2);margin-top:16px;" />`
    : '';

  const htmlCode = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root { --accent: ${heroAccent}; --bg: #050816; --card: #0b1128; --text: #f8fafc; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: radial-gradient(circle at top, #131b3a, var(--bg)); color: var(--text); line-height: 1.5; }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 24px; border-bottom: 1px solid rgba(255,255,255,0.12); background: rgba(5,8,22,0.88); }
    .brand { font-weight: 800; letter-spacing: 0.08em; color: var(--accent); }
    nav { display: flex; flex-wrap: wrap; gap: 12px; font-size: 14px; }
    nav a { color: #cbd5e1; text-decoration: none; }
    nav a:hover { color: var(--accent); }
    main { max-width: 960px; margin: 0 auto; padding: 28px 20px 56px; }
    .hero { background: var(--card); border: 1px solid rgba(34,211,238,0.3); border-radius: 18px; padding: 26px; }
    .pill { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #040814; background: var(--accent); }
    h1 { margin: 12px 0 8px; font-size: clamp(1.5rem, 3.5vw, 2.3rem); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 22px; }
    .card { background: var(--card); border: 1px solid rgba(168,85,247,0.3); border-radius: 14px; padding: 18px; }
    form { margin-top: 22px; display: flex; flex-wrap: wrap; gap: 10px; }
    input, button { padding: 11px 14px; border-radius: 10px; font-size: 14px; }
    input { flex: 1; min-width: 200px; border: 1px solid rgba(255,255,255,0.2); background: #040712; color: #fff; }
    button { border: none; background: var(--accent); color: #040814; font-weight: 700; cursor: pointer; }
    footer { text-align: center; font-size: 12px; color: #94a3b8; padding: 18px; border-top: 1px solid rgba(255,255,255,0.1); }
  </style>
</head>
<body>
  <header>
    <span class="brand">${escapeHtml(title)}</span>
    <nav>
      <a href="#features">Features</a>
      <a href="#action">Interactive</a>
    </nav>
  </header>
  <main>
    <section class="hero">
      <span class="pill">JEBRA AI · DEMO MODE BUILDER</span>
      <h1>${escapeHtml(heroHeadline)}</h1>
      <p>Generated cleanly for specification: <strong>${escapeHtml(specClean)}</strong>. Mobile responsive and ready to edit or export.</p>
      ${heroImageHtml}
    </section>
    <section id="features" class="grid">
      <article class="card"><h3>Responsive Design</h3><p>Adapts seamlessly to Android mobile phones, tablets, and desktop monitors.</p></article>
      <article class="card"><h3>Hindi &amp; English Ready</h3><p>हिंदी और अंग्रेज़ी दोनों के लिए साफ़ टाइपोग्राफी और लेआउट सपोर्ट।</p></article>
      <article class="card"><h3>Zero Paid Key</h3><p>Built locally by Bhaiya Lal Pal's JEBRA AI Demo Engine with instant live preview.</p></article>
    </section>
    <section id="action" class="card" style="margin-top:22px;">
      <h3>Interactive Quick Inquiry</h3>
      <form id="demoForm">
        <input id="msgInput" type="text" placeholder="Enter a quick message or order..." aria-label="Quick message" />
        <button type="submit">Send Now</button>
      </form>
      <p id="formFeedback" style="margin-top:10px;color:#67e8f9;"></p>
    </section>
  </main>
  <footer>Crafted with JEBRA AI (Demo Mode) · Creator: Bhaiya Lal Pal, Bahar Ganj</footer>
  <script>
    const form = document.getElementById('demoForm');
    const input = document.getElementById('msgInput');
    const out = document.getElementById('formFeedback');
    if (form && input && out) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const val = input.value.trim();
        out.textContent = val ? 'Received: "' + val + '" — Thank you!' : 'Please type a short message first.';
      });
    }
  </script>
</body>
</html>`;

  return {
    title,
    summaryHi: `[Demo Mode] "${title}" रिस्पॉन्सिव HTML5 वेबसाइट तैयार हो गई है (बिना किसी पेड API कुंजी के)।`,
    summaryEn: `[Demo Mode] Responsive HTML5 website "${title}" generated cleanly with zero paid API keys.`,
    htmlCode,
    demoMode: true,
  };
}

export function demoBuildAndroid(specification: string): {
  appName: string;
  packageName: string;
  summaryHi: string;
  summaryEn: string;
  screenPreview: AndroidScreenPreview;
  files: AndroidProjectFile[];
  demoMode: true;
} {
  const cleanSpec = specification.trim() || 'JebraSmartCompanion';
  const sanitized = cleanSpec
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  const appName = sanitized ? `${sanitized}App` : 'JebraCompanionApp';
  const pkgSlug = appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jebracompanion';
  const packageName = `com.jebraai.${pkgSlug}`;
  const titleText = cleanSpec.slice(0, 36);

  const files: AndroidProjectFile[] = [
    {
      path: 'app/src/main/java/com/jebraai/app/MainActivity.kt',
      language: 'kotlin',
      content: `package ${packageName}

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import ${packageName}.ui.theme.JebraTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            JebraTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    JebraMainScreen()
                }
            }
        }
    }
}

@Composable
fun JebraMainScreen() {
    var statusText by remember { mutableStateOf("Ready for Android Mobile · Demo Mode") }
    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(text = "${titleText.replace('"', ' ')}", style = MaterialTheme.typography.headlineSmall)
        Text(text = statusText, style = MaterialTheme.typography.bodyMedium)
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("100% Offline Compose UI")
                Text("No paid external API keys required.")
            }
        }
        Button(onClick = { statusText = "Action Triggered Successfully!" }) {
            Text("Run Action")
        }
    }
}
`,
    },
    {
      path: 'app/src/main/java/com/jebraai/app/ui/theme/Theme.kt',
      language: 'kotlin',
      content: `package ${packageName}.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val JebraDarkPalette = darkColorScheme(
    primary = Color(0xFF22D3EE),
    secondary = Color(0xFFA855F7),
    background = Color(0xFF050816)
)

@Composable
fun JebraTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = JebraDarkPalette,
        content = content
    )
}
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      language: 'xml',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:label="${appName}"
        android:supportsRtl="true">
        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      path: 'app/build.gradle.kts',
      language: 'kotlin',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${packageName}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${packageName}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }

    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation(platform("androidx.compose:compose-bom:2024.10.01"))
    implementation("androidx.compose.material3:material3")
}
`,
    },
  ];

  return {
    appName,
    packageName,
    summaryHi: `[Demo Mode] "${appName}" Kotlin + Jetpack Compose प्रोजेक्ट तैयार है — बिना किसी पेड API कुंजी के!`,
    summaryEn: `[Demo Mode] Android Jetpack Compose project "${appName}" ready to preview or download as ZIP.`,
    screenPreview: {
      title: titleText,
      subtitle: 'JEBRA AI Demo Compose App · Android Studio Ready',
      primaryColor: '#22d3ee',
      cards: [
        'Material 3 Dark Cyber Theme',
        'Kotlin Stateful Screen + Button Action',
        'Offline Local UI (No Paid API Needed)',
      ],
      actionLabel: 'Run Action',
    },
    files,
    demoMode: true,
  };
}

export function demoGenerateSvgArt(prompt: string, style = 'modern futuristic poster'): {
  title: string;
  svgCode: string;
  demoMode: true;
} {
  const cleanPrompt = prompt.trim() || 'JEBRA AI Futuristic Studio Emblem';
  const safePrompt = escapeHtml(cleanPrompt.slice(0, 44));
  const safeStyle = escapeHtml(style.slice(0, 32));
  const lower = style.toLowerCase();

  const c1 = lower.includes('crimson') || lower.includes('rose') ? '#f43f5e' : '#06b6d4';
  const c2 = lower.includes('minimal') ? '#38bdf8' : '#a855f7';

  const svgCode = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#050816" />
      <stop offset="50%" stop-color="#111936" />
      <stop offset="100%" stop-color="#1f0e3d" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${c1}" />
      <stop offset="100%" stop-color="${c2}" />
    </linearGradient>
  </defs>
  <rect width="800" height="500" rx="24" fill="url(#bgGrad)" />
  <circle cx="400" cy="220" r="142" fill="none" stroke="url(#accentGrad)" stroke-width="4" opacity="0.7" />
  <circle cx="400" cy="220" r="102" fill="rgba(12,20,46,0.85)" stroke="${c1}" stroke-width="2" />
  <polygon points="400,136 462,250 338,250" fill="none" stroke="url(#accentGrad)" stroke-width="5" />
  <circle cx="400" cy="212" r="24" fill="url(#accentGrad)" />
  <rect x="90" y="378" width="620" height="78" rx="16" fill="rgba(4,8,22,0.86)" stroke="url(#accentGrad)" stroke-width="2" />
  <text x="400" y="408" text-anchor="middle" fill="${c1}" font-family="monospace" font-size="14" font-weight="bold">JEBRA AI VECTOR STUDIO · DEMO MODE (${safeStyle})</text>
  <text x="400" y="438" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="bold">${safePrompt}</text>
</svg>`;

  return {
    title: `Demo Vector · ${cleanPrompt.slice(0, 28)}`,
    svgCode,
    demoMode: true,
  };
}

export function demoVisionAnalyze(question = 'Describe frame'): {
  descriptionHi: string;
  descriptionEn: string;
  detectedObjects: string[];
  detectedText: string;
  dominantColors: string[];
  sceneChange: string;
  demoMode: true;
} {
  return {
    descriptionHi:
      `[Demo Mode · Visual Q&A] कैमरा फ्रेम प्राप्त हुआ ("${question.slice(0, 50)}")। वास्तविक ऑब्जेक्ट पहचान व OCR के लिए GEMINI_API_KEY आवश्यक होती है; डेमो मोड में आपका कैमरा लाइव प्रीव्यू, ज़ूम, टॉर्च और गोपनीयता नियंत्रण पूरी तरह चालू हैं।`,
    descriptionEn:
      `[Demo Mode] Camera frame captured for "${question.slice(0, 50)}". Live preview, zoom, torch, and instant stop controls run locally; configure GEMINI_API_KEY for live neural object & OCR recognition.`,
    detectedObjects: ['Live Camera Frame Captured (Demo Mode)'],
    detectedText: 'Demo Mode — OCR requires GEMINI_API_KEY',
    dominantColors: ['Cyan', 'Dark Slate'],
    sceneChange: 'Frame captured in Demo Mode',
    demoMode: true,
  };
}

export function demoScreenAnalyze(question = 'Explain screen'): {
  descriptionHi: string;
  descriptionEn: string;
  uiElements: string[];
  extractedText: string;
  nextActionTip: string;
  demoMode: true;
} {
  return {
    descriptionHi:
      `[Demo Mode · Screen AI] स्क्रीन कैप्चर / अपलोड प्राप्त हुआ ("${question.slice(0, 50)}")। डेमो मोड में आप स्क्रीन शॉट अपलोड कर सकते हैं; स्क्रीन पर मौजूद बटन व टेक्स्ट की रीयल-टाइम AI व्याख्या के लिए GEMINI_API_KEY वैकल्पिक रूप से जोड़ी जा सकती है।`,
    descriptionEn:
      `[Demo Mode] Screen frame captured for "${question.slice(0, 50)}". Authorized screenshot upload & preview work locally; optional GEMINI_API_KEY enables live UI button OCR.`,
    uiElements: ['Authorized Screenshot Loaded', 'Stop / Privacy Controls Active'],
    extractedText: 'Demo Mode — Screen OCR requires optional GEMINI_API_KEY',
    nextActionTip: 'Tap settings icons shown clearly on screen or ask a specific question in the box below.',
    demoMode: true,
  };
}

export function demoCodeAssist(params: {
  fileName: string;
  language: string;
  code: string;
  task: string;
}): CodingAssistResult & { demoMode: true } {
  const { fileName, language, code, task } = params;
  const issues: string[] = [];
  let fixedCode = '';

  if (language === 'javascript') {
    try {
      const clean = code
        .replace(/^\s*import\s+[^;]+;?/gm, '')
        .replace(/^\s*export\s+/gm, '');
      new Function(clean);
    } catch (err) {
      issues.push(err instanceof Error ? err.message : String(err));
    }
  } else if (language === 'json') {
    try {
      const parsed = JSON.parse(code || '{}');
      fixedCode = JSON.stringify(parsed, null, 2);
    } catch (err) {
      issues.push(err instanceof Error ? err.message : String(err));
    }
  } else {
    const trimmedLines = code.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');
    if (trimmedLines !== code) fixedCode = trimmedLines;
  }

  const issueNote =
    issues.length > 0
      ? `${issues.length} syntax issue(s) found: ${issues.join('; ')}`
      : '0 syntax errors detected by local static analyzer.';

  return {
    summary: `[Demo Mode] Static check on ${fileName}: ${issueNote}`,
    explanationHi: `[Demo Mode · Free Static Analyzer] "${fileName}" (${language}) की जांच की गई: ${issueNote} (अनुरोध: "${task.slice(0, 48)}")।`,
    explanationEn: `[Demo Mode] Analyzed "${fileName}" (${language}): ${issueNote} Task note: "${task.slice(0, 48)}".`,
    fixedCode,
    issues,
    demoMode: true,
  };
}

export function demoLiveVoiceReply(userText: string, languageMode = 'bilingual'): string {
  const clean = userText.trim();
  if (!clean) {
    return languageMode === 'english'
      ? '[Demo Live] JEBRA AI Live Voice Demo Mode is listening. Ask anything or type below!'
      : '[Demo Live] नमस्ते! JEBRA AI लाइव वॉइस डेमो मोड तैयार है — बिना किसी पेड कुंजी के!';
  }
  const brain = demoBrainThink({ prompt: clean, languageMode: languageMode as LanguageMode });
  return languageMode === 'english' ? brain.replyEnglish : brain.replyHindi;
}
