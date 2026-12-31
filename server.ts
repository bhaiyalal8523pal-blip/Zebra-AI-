import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { GoogleGenAI, Modality, Type, type LiveServerMessage } from '@google/genai';
import {
  demoBrainThink,
  demoBuildAndroid,
  demoBuildWebsite,
  demoCodeAssist,
  demoGenerateSvgArt,
  demoLiveVoiceReply,
  demoReadUrl,
  demoScreenAnalyze,
  demoTaskPlan,
  demoVisionAnalyze,
  demoWebSearch,
} from './src/modules/DemoModeFallbacks.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const SERVER_START_MS = Date.now();

const JEBRA_PERSONA = `You are JEBRA AI, a futuristic interactive 3D AI computer operating environment and autonomous multimodal AI assistant.
Identity:
- Creator: Bhaiya Lal Pal (भैया लाल पाल), from Bahar Ganj (बहार गंज).
- Product Name: JEBRA AI (always refer to yourself as JEBRA AI — never use any other product name).
- Main Slogan: DON'T JUST TALK. UNDERSTAND, EXECUTE & DELIVER.
- Language Fluency: Master Hindi (natural Devanagari), English, and natural conversational Hinglish (e.g., "Bilkul Bhaiya Lal ji, JEBRA AI aapka task abhi execute kar raha hai — dekhiye live progress!"). Always match the user's tone and language preference, keeping spoken replies crisp, natural, respectful, and action-oriented.
- Never claim to have performed sensitive mobile actions without explicit user permission.
- For camera/vision queries: analyze ONLY what is visible inside the provided camera frame. Never invent or claim to see anything outside the camera's field of view.`;

function getApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? '';
}

const ai = new GoogleGenAI({
  apiKey: getApiKey() || 'MISSING_KEY',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: getApiKey() || 'MISSING_KEY',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: getApiKey() || 'MISSING_KEY',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function shouldUseDemoMode(req: express.Request): boolean {
  const body = (req.body ?? {}) as { demoMode?: boolean };
  return !getApiKey() || body.demoMode === true || req.query?.demoMode === 'true';
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed')
  );
}

function isFallbackTrigger(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('TIMEOUT') ||
    msg.includes('404') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed')
  );
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`TIMEOUT: ${label} exceeded ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientError(err)) {
        const delayMs = 600 * (attempt + 1);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function withModelFallback<T>(
  preferredModel: string,
  invoke: (model: string) => Promise<T>,
  primaryTimeoutMs = 10000
): Promise<{ result: T; modelUsed: string }> {
  if (preferredModel === FALLBACK_MODEL) {
    const result = await withRetry(
      () => withTimeout(invoke(FALLBACK_MODEL), 24000, FALLBACK_MODEL),
      1
    );
    return { result, modelUsed: FALLBACK_MODEL };
  }

  try {
    const result = await withTimeout(invoke(preferredModel), primaryTimeoutMs, preferredModel);
    return { result, modelUsed: preferredModel };
  } catch (err) {
    if (!isFallbackTrigger(err)) {
      throw err;
    }
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`[JEBRA AI] ${preferredModel} fallback -> ${FALLBACK_MODEL}: ${reason.slice(0, 140)}`);
    const result = await withRetry(
      () => withTimeout(invoke(FALLBACK_MODEL), 24000, FALLBACK_MODEL),
      1
    );
    return { result, modelUsed: FALLBACK_MODEL };
  }
}

function extractReadableMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  const jsonStart = trimmed.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(trimmed.slice(jsonStart)) as {
        error?: { message?: string; code?: number };
        message?: string;
      };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // Ignore parse failure
    }
  }
  return trimmed;
}

function formatError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const clean = extractReadableMessage(raw);
  if (raw.includes('TIMEOUT')) {
    return {
      status: 504,
      message: 'Gemini सर्वर से जवाब मिलने में समय लग रहा है (Timeout) — कृपया Retry करें।',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API अनुमति अस्वीकृत (Permission Denied) — कृपया GEMINI_API_KEY जांचें।',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API की सीमा अभी पूरी हो गई है (Rate limit) — कुछ सेकंड बाद फिर प्रयास करें।',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: `Gemini सेवा अभी व्यस्त है — कृपया कुछ पल में Retry करें (${clean})।`,
    };
  }
  return { status: 500, message: clean };
}

function stripBase64Prefix(input: string): { mimeType: string; data: string } {
  const match = input.match(/^data:([^;]+);base64,(.*)$/s);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: input };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get(['/api/jebra/health', '/api/zyvra/health'], (_req, res) => {
    const keyPresent = Boolean(getApiKey());
    res.json({
      ok: true,
      service: 'JEBRA AI Core Server',
      apiKeyConfigured: keyPresent,
      demoModeAvailable: true,
      mode: keyPresent ? 'live' : 'demo',
      paidMediaModelsEnabled: false,
      uptimeSec: Math.round((Date.now() - SERVER_START_MS) / 1000),
      models: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.5-transcribe', 'gemini-3.8-flash-lite-tts', 'gemini-4-live'],
      timestamp: new Date().toISOString(),
    });
  });

  app.get(['/api/jebra/test-connection', '/api/zyvra/test-connection'], async (req, res) => {
    const t0 = Date.now();
    if (shouldUseDemoMode(req)) {
      res.json({
        ok: true,
        demoMode: true,
        model: 'jebra-local-demo-engine',
        latencyMs: Math.max(1, Date.now() - t0),
        reply: 'DEMO MODE READY (No paid API key required)',
      });
      return;
    }
    try {
      const { result: response, modelUsed } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: 'Reply with OK in two words max.',
          }),
        6000
      );
      res.json({
        ok: true,
        demoMode: false,
        model: modelUsed,
        latencyMs: Date.now() - t0,
        reply: (response.text ?? 'OK').trim(),
      });
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ ok: false, error: message, latencyMs: Date.now() - t0 });
    }
  });

  // 1. AI Brain Module (gemini-4-hydrogen / gemini-3.5-flash-lite)
  app.post(['/api/jebra/brain', '/api/zyvra/brain'], async (req, res) => {
    const t0 = Date.now();
    try {
      const {
        prompt,
        memories = [],
        history = [],
        languageMode = 'bilingual',
        model = 'gemini-4-hydrogen',
      } = req.body as {
        prompt?: string;
        memories?: Array<{ key: string; value: string }>;
        history?: Array<{ role: string; text: string }>;
        languageMode?: string;
        model?: string;
      };
      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        const lang =
          languageMode === 'hindi' || languageMode === 'english' || languageMode === 'hinglish'
            ? languageMode
            : 'bilingual';
        res.json({
          ...demoBrainThink({ prompt, languageMode: lang, memories }),
          latencyMs: Math.max(1, Date.now() - t0),
        });
        return;
      }

      const selectedModel = model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';

      const memoryContext =
        memories.length > 0
          ? `Stored User Memories:\n${memories.map((m) => `- ${m.key}: ${m.value}`).join('\n')}`
          : 'No additional custom memories yet.';

      const recentHistory =
        history.length > 0
          ? `Recent Conversation:\n${history.slice(-6).map((h) => `${h.role}: ${h.text}`).join('\n')}`
          : '';

      const langInstruction =
        languageMode === 'hindi'
          ? 'Respond in clear, natural Devanagari Hindi in replyHindi, with concise English translation in replyEnglish.'
          : languageMode === 'english'
            ? 'Respond primarily in crisp, clear English in both replyEnglish and replyHindi.'
            : languageMode === 'hinglish'
              ? 'Respond in natural everyday Hinglish (friendly Roman Hindi + English tech words, e.g., "Haan bilkul, main aapke liye website ready kar raha hoon.") in replyHindi, and clear English in replyEnglish.'
              : 'Respond in natural Devanagari Hindi (or Hinglish if the user wrote in Hinglish) in replyHindi and clear English in replyEnglish.';

      const { result: response, modelUsed } = await withModelFallback(
        selectedModel,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `${memoryContext}\n${recentHistory}\nPreferred language mode: ${languageMode}\nUser Command: ${prompt}`,
            config: {
              systemInstruction: `${JEBRA_PERSONA}
${langInstruction}
Analyze the user's command (Hindi, English, or Hinglish) and decide the best autonomous action:
- intentType: one of 'chat', 'web_search', 'url_read', 'build_website', 'build_android', 'mobile_control', 'memory_save', 'vision_analyze', 'screen_analyze', 'media_studio'
- If the prompt includes an explicit http:// or https:// URL to read/summarize -> intentType = 'url_read'
- If the user asks to open camera, live vision, look around, see what is in front/left/right -> intentType = 'vision_analyze'
- If the user asks to share/analyze their screen -> intentType = 'screen_analyze'
- If the user asks to create/edit an image, poster, SVG graphic, or video/voiceover -> intentType = 'media_studio'
- If the user asks to create/make/build a website, landing page, login page, dashboard, portfolio -> intentType = 'build_website'
- If the user asks to create/make/build an Android app, Kotlin app, APK UI -> intentType = 'build_android'
- If the user asks to search online, latest news, weather, facts -> intentType = 'web_search'
- If the user asks to open a mobile app, call someone, send SMS/WhatsApp, toggle Wi-Fi/alarm/settings -> intentType = 'mobile_control'
- If the user explicitly asks to remember something ("याद रखो", "remember that", "yaad rakho") -> intentType = 'memory_save'
- Otherwise -> intentType = 'chat'
Only fill memoryKey/memoryValue if the user shared a personal preference or asked to remember a fact. Never invent memoryKey/memoryValue for build or search commands.`,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  intentType: { type: Type.STRING },
                  replyHindi: { type: Type.STRING },
                  replyEnglish: { type: Type.STRING },
                  actionQuery: { type: Type.STRING },
                  clarificationQuestion: { type: Type.STRING },
                  mobileAppTarget: { type: Type.STRING },
                  mobileActionDescription: { type: Type.STRING },
                  memoryKey: { type: Type.STRING },
                  memoryValue: { type: Type.STRING },
                },
                required: ['intentType', 'replyHindi', 'replyEnglish', 'actionQuery'],
              },
            },
          }),
        10000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ ...parsed, modelUsed, latencyMs: Date.now() - t0 });
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Task Planner Module (gemini-4-hydrogen)
  app.post(['/api/jebra/plan', '/api/zyvra/plan'], async (req, res) => {
    try {
      const { goal, intentType = 'chat' } = req.body as { goal?: string; intentType?: string };
      if (!goal || typeof goal !== 'string') {
        res.status(400).json({ error: 'Goal is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoTaskPlan(goal, intentType as Parameters<typeof demoTaskPlan>[1]));
        return;
      }

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `Goal: ${goal}\nPrimary Intent: ${intentType}`,
            config: {
              systemInstruction: `${JEBRA_PERSONA}
Break the user's goal into 3 to 5 crisp, actionable steps for JEBRA AI's autonomous agent.
Assign each step one of these modules: 'AI Brain Module', 'Task Planner Module', 'Security System Module', 'Web Search Module', 'Website Builder Module', 'Android App Builder Module', 'Mobile Control Module', 'Live Vision Module', 'Screen AI Module', 'Media Studio Module', 'Memory System Module', 'Text To Speech Module'.
IMPORTANT: toolName MUST strictly be one of these exact strings: 'analyze_intent', 'web_search', 'url_read', 'build_website', 'build_android', 'mobile_control', 'security_check', 'save_memory', 'vision_analyze', 'screen_analyze', 'speak_summary', 'record_history'.`,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  planTitle: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        titleHi: { type: Type.STRING },
                        titleEn: { type: Type.STRING },
                        moduleName: { type: Type.STRING },
                        toolName: { type: Type.STRING },
                        requiresApproval: { type: Type.BOOLEAN },
                      },
                      required: ['id', 'titleHi', 'titleEn', 'moduleName', 'toolName', 'requiresApproval'],
                    },
                  },
                },
                required: ['planTitle', 'steps'],
              },
            },
          }),
        8000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Web Search Module (gemini-4-hydrogen / fallback + googleSearch grounding)
  app.post(['/api/jebra/search', '/api/zyvra/search'], async (req, res) => {
    try {
      const { query } = req.body as { query?: string };
      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'Search query is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoWebSearch(query));
        return;
      }

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `Search the web and give a helpful, concise bilingual (Hindi + English) answer for: ${query}`,
            config: {
              systemInstruction: JEBRA_PERSONA,
              tools: [{ googleSearch: {} }],
            },
          }),
        12000
      );

      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const citations = rawChunks
        .map((chunk) => chunk.web)
        .filter((w): w is { uri?: string; title?: string } => Boolean(w?.uri))
        .map((w) => ({
          uri: w.uri ?? '',
          title: w.title ?? w.uri ?? 'Source',
        }));

      res.json({
        summary: response.text ?? 'कोई परिणाम नहीं मिला।',
        citations,
      });
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3b. URL Reader & Summarizer (gemini-4-hydrogen / fallback + urlContext)
  app.post(['/api/jebra/read-url', '/api/zyvra/read-url'], async (req, res) => {
    try {
      const { url, question } = req.body as { url?: string; question?: string };
      if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
        res.status(400).json({ error: 'A valid http:// or https:// URL is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoReadUrl(url, question));
        return;
      }

      const prompt = question?.trim()
        ? `Read ${url.trim()} and answer this question in Hindi and English: ${question.trim()}`
        : `Read and summarize the main points, key facts, and purpose of ${url.trim()} concisely in both Hindi and English.`;

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: prompt,
            config: {
              systemInstruction: JEBRA_PERSONA,
              tools: [{ urlContext: {} }],
            },
          }),
        12000
      );

      res.json({
        url: url.trim(),
        summary: response.text ?? 'Unable to summarize URL content.',
      });
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. Website Builder Module (gemini-4-hydrogen)
  app.post(['/api/jebra/build-website', '/api/zyvra/build-website'], async (req, res) => {
    try {
      const { specification, templateType = 'custom', embeddedImageDataUrl } = req.body as {
        specification?: string;
        templateType?: string;
        embeddedImageDataUrl?: string;
      };
      if (!specification || typeof specification !== 'string') {
        res.status(400).json({ error: 'Website specification is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(
          demoBuildWebsite(
            specification,
            templateType as Parameters<typeof demoBuildWebsite>[1],
            embeddedImageDataUrl
          )
        );
        return;
      }

      const imageNote = embeddedImageDataUrl
        ? `Use the placeholder token {{USER_UPLOADED_IMAGE}} as the src attribute on the hero or profile <img> element so the user's uploaded image is embedded.`
        : '';

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `Build a complete, visually polished, responsive single-file HTML5 website (with embedded CSS and vanilla JS) for template "${templateType}" and specification: ${specification}.
Include creator attribution if relevant (Bhaiya Lal Pal from Bahar Ganj). Ensure clean typography, mobile responsiveness, interactive buttons/forms/navigation menu, and bilingual Hindi/English support where appropriate. ${imageNote}`,
            config: {
              systemInstruction: 'You are JEBRA AI Website Builder Module. Return valid JSON matching the schema.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  summaryHi: { type: Type.STRING },
                  summaryEn: { type: Type.STRING },
                  htmlCode: { type: Type.STRING },
                },
                required: ['title', 'summaryHi', 'summaryEn', 'htmlCode'],
              },
            },
          }),
        18000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        title?: string;
        summaryHi?: string;
        summaryEn?: string;
        htmlCode?: string;
      };
      if (embeddedImageDataUrl && parsed.htmlCode) {
        parsed.htmlCode = parsed.htmlCode.replaceAll('{{USER_UPLOADED_IMAGE}}', embeddedImageDataUrl);
      }
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5. Android App Builder Module (gemini-4-hydrogen / fallback)
  app.post(['/api/jebra/build-android', '/api/zyvra/build-android'], async (req, res) => {
    try {
      const { specification } = req.body as { specification?: string };
      if (!specification || typeof specification !== 'string') {
        res.status(400).json({ error: 'Android app specification is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoBuildAndroid(specification));
        return;
      }

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `Generate a complete Android Kotlin + Jetpack Compose project structure for: ${specification}.
Include MainActivity.kt (Material 3 Jetpack Compose UI + State + Splash/Navigation), app/src/main/java/ui/theme/Theme.kt, AndroidManifest.xml, and app/build.gradle.kts.
Also return screenPreview metadata so the web preview phone frame shows the exact screen title, subtitle, primaryColor hex, 3 UI feature cards, and primary button label.`,
            config: {
              systemInstruction: 'You are JEBRA AI Android App Builder Module. Return valid JSON matching the schema.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  appName: { type: Type.STRING },
                  packageName: { type: Type.STRING },
                  summaryHi: { type: Type.STRING },
                  summaryEn: { type: Type.STRING },
                  screenPreview: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      primaryColor: { type: Type.STRING },
                      cards: { type: Type.ARRAY, items: { type: Type.STRING } },
                      actionLabel: { type: Type.STRING },
                    },
                    required: ['title', 'subtitle', 'primaryColor', 'cards', 'actionLabel'],
                  },
                  files: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        path: { type: Type.STRING },
                        language: { type: Type.STRING },
                        content: { type: Type.STRING },
                      },
                      required: ['path', 'language', 'content'],
                    },
                  },
                },
                required: ['appName', 'packageName', 'summaryHi', 'summaryEn', 'screenPreview', 'files'],
              },
            },
          }),
        18000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5b. Live Camera & Smart Continuous Vision (gemini-4-hydrogen / fallback multimodal)
  app.post(['/api/jebra/vision', '/api/zyvra/vision'], async (req, res) => {
    try {
      const {
        imageBase64,
        question = 'Describe what is visible in this camera frame.',
        previousSummary = '',
      } = req.body as {
        imageBase64?: string;
        question?: string;
        previousSummary?: string;
      };
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Camera frame imageBase64 is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoVisionAnalyze(question));
        return;
      }

      const { mimeType, data } = stripBase64Prefix(imageBase64);
      const continuityPrompt = previousSummary
        ? `Previous frame summary for scene/direction change comparison:\n${previousSummary}\nNote whether the camera appears to have moved left, right, or forward/changed scene, strictly comparing only what is visible in the new frame.`
        : 'This is the initial camera frame.';

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: {
              parts: [
                { inlineData: { mimeType, data } },
                {
                  text: `User Visual Question: ${question}\n${continuityPrompt}\nIMPORTANT RULE: Describe ONLY objects, text (OCR), people/animals/vehicles if visible, colors, and shapes that are actually visible inside this camera frame. Explicitly say if something requested is not visible in the frame. Never claim to see outside the camera's field of view.`,
                },
              ],
            },
            config: {
              systemInstruction: JEBRA_PERSONA,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  descriptionHi: { type: Type.STRING },
                  descriptionEn: { type: Type.STRING },
                  detectedObjects: { type: Type.ARRAY, items: { type: Type.STRING } },
                  detectedText: { type: Type.STRING },
                  dominantColors: { type: Type.ARRAY, items: { type: Type.STRING } },
                  sceneChange: { type: Type.STRING },
                },
                required: [
                  'descriptionHi',
                  'descriptionEn',
                  'detectedObjects',
                  'detectedText',
                  'dominantColors',
                  'sceneChange',
                ],
              },
            },
          }),
        14000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5c. Live Screen Sharing & Screen AI (gemini-4-hydrogen / fallback multimodal)
  app.post(['/api/jebra/screen-ai', '/api/zyvra/screen-ai'], async (req, res) => {
    try {
      const {
        imageBase64,
        question = 'Explain this screen, recognize key buttons/menus, and guide what to click next.',
      } = req.body as {
        imageBase64?: string;
        question?: string;
      };
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Screen capture imageBase64 is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoScreenAnalyze(question));
        return;
      }

      const { mimeType, data } = stripBase64Prefix(imageBase64);

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: {
              parts: [
                { inlineData: { mimeType, data } },
                {
                  text: `Analyze this shared screen or uploaded screenshot. Answer the user's question: "${question}". Explain visible UI buttons, menus, switches, icons, and phone settings clearly in simple Hindi (descriptionHi) and English (descriptionEn). In nextActionTip, give clear step-by-step navigation instructions (which button or setting menu to tap next). Extract readable text (OCR) and list clickable UI elements. Strictly describe ONLY what is visible in this screenshot—never guess hidden or off-screen menus.`,
                },
              ],
            },
            config: {
              systemInstruction: JEBRA_PERSONA,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  descriptionHi: { type: Type.STRING },
                  descriptionEn: { type: Type.STRING },
                  uiElements: { type: Type.ARRAY, items: { type: Type.STRING } },
                  extractedText: { type: Type.STRING },
                  nextActionTip: { type: Type.STRING },
                },
                required: ['descriptionHi', 'descriptionEn', 'uiElements', 'extractedText', 'nextActionTip'],
              },
            },
          }),
        14000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5d. Media Studio Vector Art / Poster Generator (gemini-4-hydrogen / fallback SVG generation)
  app.post(['/api/jebra/media-art', '/api/zyvra/media-art'], async (req, res) => {
    try {
      const { prompt, style = 'modern futuristic poster' } = req.body as {
        prompt?: string;
        style?: string;
      };
      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Art prompt is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoGenerateSvgArt(prompt, style));
        return;
      }

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `Create a rich, layered, crisp standalone SVG illustration (viewBox="0 0 800 500", xmlns="http://www.w3.org/2000/svg") for: "${prompt}" in style "${style}". Use gradients, geometric shapes, clean typography, and balanced composition. No external URLs or scripts inside the SVG.`,
            config: {
              systemInstruction: 'You are JEBRA AI Photo & Vector Art Studio Designer. Return valid JSON matching the schema.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  svgCode: { type: Type.STRING },
                },
                required: ['title', 'svgCode'],
              },
            },
          }),
        14000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5e. JEBRA AI Coding Workstation Assistant (gemini-4-hydrogen)
  app.post('/api/jebra/code-assist', async (req, res) => {
    try {
      const { fileName = 'app.js', language = 'javascript', code = '', task = 'fix' } = req.body as {
        fileName?: string;
        language?: string;
        code?: string;
        task?: string;
      };
      if (!code.trim() && !task.trim()) {
        res.status(400).json({ error: 'Code or task prompt is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json(demoCodeAssist({ fileName, language, code, task }));
        return;
      }

      const { result: response } = await withModelFallback(
        PRIMARY_MODEL,
        (targetModel) =>
          ai.models.generateContent({
            model: targetModel,
            contents: `File: ${fileName} (${language})\nUser Request: ${task}\nCode:\n${code}`,
            config: {
              systemInstruction: `${JEBRA_PERSONA}
You are the JEBRA AI Coding Workstation Assistant. Analyze the provided code, find real syntax or logic issues, produce clean working replacement code in fixedCode when appropriate (or keep empty string if pure explanation was asked), and provide clear Hindi (explanationHi) and English (explanationEn) feedback.`,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summary: { type: Type.STRING },
                  explanationHi: { type: Type.STRING },
                  explanationEn: { type: Type.STRING },
                  fixedCode: { type: Type.STRING },
                  issues: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['summary', 'explanationHi', 'explanationEn', 'issues'],
              },
            },
          }),
        16000
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5f. JEBRA AI License Key Verification Endpoint (Local/Sandbox Verifier)
  app.post('/api/jebra/license/verify', (req, res) => {
    const { licenseKey = '' } = req.body as { licenseKey?: string };
    const clean = licenseKey.trim().toUpperCase();
    const isValid =
      clean === 'JEBRA-PRO-2026-VIP' ||
      /^JEBRA-PRO-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clean);

    if (!isValid) {
      res.status(400).json({
        valid: false,
        tier: 'trial',
        message: 'Invalid key format. Use JEBRA-PRO-XXXX-XXXX or JEBRA-PRO-2026-VIP for sandbox activation.',
      });
      return;
    }

    res.json({
      valid: true,
      tier: 'pro',
      maskedKey: `${clean.slice(0, 9)}-****-${clean.slice(-4)}`,
      message: 'JEBRA AI Pro Workstation unlocked (sandbox license mode; live payment billing is not connected).',
    });
  });

  // 6. Speech To Text Module (gemini-3.5-transcribe)
  app.post(['/api/jebra/transcribe', '/api/zyvra/transcribe'], async (req, res) => {
    try {
      const { audioBase64, mimeType = 'audio/webm' } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'audioBase64 is required.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json({
          transcript: '',
          demoMode: true,
          note: 'Server transcription needs GEMINI_API_KEY; browser Web Speech or typed commands work free in Demo Mode.',
        });
        return;
      }

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe this Hindi, English, or Hinglish voice command accurately.',
              },
            ],
          },
        })
      );

      res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  // 7. Text To Speech Module (gemini-3.8-flash-lite-tts on v1beta)
  app.post(['/api/jebra/tts', '/api/zyvra/tts'], async (req, res) => {
    try {
      const {
        text,
        voiceName = 'Kore',
        languageMode = 'bilingual',
        speed = 1.0,
        style,
      } = req.body as {
        text?: string;
        voiceName?: string;
        languageMode?: string;
        speed?: number;
        style?: string;
      };
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Text is required for TTS.' });
        return;
      }

      if (shouldUseDemoMode(req)) {
        res.json({
          audioBase64: '',
          demoMode: true,
          note: 'Using free browser Web Speech synthesis in Demo Mode.',
        });
        return;
      }

      const validVoices = new Set(['Kore', 'Aoede', 'Puck', 'Charon']);
      const chosenVoice = validVoices.has(voiceName) ? voiceName : 'Kore';
      const paceHint = speed > 1.15 ? 'brisk, energetic pace' : speed < 0.88 ? 'slow, calm pace' : 'natural steady pace';
      const speechStyle =
        style || `Warm, clear ${languageMode} AI assistant speaking at a ${paceHint}`;

      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: text.slice(0, 1200),
                  speechMetadata: {
                    style: speechStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: chosenVoice },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio data.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const { status, message } = formatError(err);
      res.status(status).json({ error: message });
    }
  });

  app.get(['/api/jebra/download-android-zip', '/api/zyvra/download-android-zip'], (_req, res) => {
    const zipPath = path.join(__dirname, 'JEBRA_AI_ANDROID_PROJECT.zip');
    const fallbackZipPath = path.join(__dirname, 'ZYVRA_X_ANDROID_PROJECT.zip');
    const chosen = fs.existsSync(zipPath) ? zipPath : fallbackZipPath;
    if (!fs.existsSync(chosen)) {
      res.status(404).json({ error: 'Android project ZIP not found on server.' });
      return;
    }
    res.download(chosen, 'JEBRA_AI_ANDROID_PROJECT.zip');
  });

  // Vite dev middleware or production static files
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (parsed.pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const reqVoice = parsed.searchParams.get('voice') || 'Kore';
    const reqLang = parsed.searchParams.get('lang') || 'bilingual';
    const useDemo = !getApiKey() || parsed.searchParams.get('demoMode') === 'true';

    if (useDemo) {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            ready: true,
            demoMode: true,
            outputTranscript: demoLiveVoiceReply('', reqLang),
            turnComplete: true,
          })
        );
      }
      clientWs.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
          if (msg.text && clientWs.readyState === clientWs.OPEN) {
            clientWs.send(JSON.stringify({ inputTranscript: msg.text }));
            clientWs.send(
              JSON.stringify({
                outputTranscript: demoLiveVoiceReply(msg.text, reqLang),
                demoMode: true,
                turnComplete: true,
              })
            );
          }
        } catch {
          // Ignore malformed demo frames
        }
      });
      return;
    }

    const validVoices = new Set(['Kore', 'Aoede', 'Puck', 'Charon']);
    const chosenVoice = validVoices.has(reqVoice) ? reqVoice : 'Kore';
    const langHint =
      reqLang === 'hindi'
        ? 'Speak primarily in natural Hindi.'
        : reqLang === 'hinglish'
          ? 'Speak naturally in friendly conversational Hinglish.'
          : reqLang === 'english'
            ? 'Speak clearly in concise English.'
            : 'Speak fluently in Hindi, Hinglish, or English matching whichever the user speaks.';

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: chosenVoice },
            },
          },
          systemInstruction: `${JEBRA_PERSONA}\n${langHint}`,
        },
        callbacks: {
          onopen: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ ready: true }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== clientWs.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: content.inputTranscription.text }));
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: content.outputTranscription.text }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ error: String(err) }));
            }
          },
          onclose: () => {
            if (clientWs.readyState === clientWs.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify({ error: msg }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio && session) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && session) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed frames
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`JEBRA AI server listening on http://0.0.0.0:${PORT}`);
  });
}

void createApp();
