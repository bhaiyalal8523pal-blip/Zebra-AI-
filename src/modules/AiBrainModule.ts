import type { BrainModelId, BrainResult, ConversationMessage, LanguageMode, MemoryItem } from '../types';
import { demoBrainThink } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 1: AI Brain Module
 * Understands Hindi, English, and Hinglish commands, tracks performance metrics,
 * supports model switching, and determines structured intent & replies.
 */
export class AiBrainModule {
  model: BrainModelId = 'gemini-4-hydrogen';
  languageMode: LanguageMode = 'bilingual';

  private totalCalls = 0;
  private totalLatencyMs = 0;
  private lastLatencyMs = 0;
  private errorCount = 0;

  getMetrics() {
    return {
      model: this.model,
      totalCalls: this.totalCalls,
      avgLatencyMs: this.totalCalls > 0 ? Math.round(this.totalLatencyMs / this.totalCalls) : 0,
      lastLatencyMs: this.lastLatencyMs,
      errorCount: this.errorCount,
    };
  }

  async think(params: {
    prompt: string;
    memories: MemoryItem[];
    history: ConversationMessage[];
    languageMode?: LanguageMode;
    model?: BrainModelId;
    demoMode?: boolean;
    signal?: AbortSignal;
  }): Promise<BrainResult> {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const lang = params.languageMode ?? this.languageMode;
    try {
      const response = await fetchWithTimeout('/api/jebra/brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 25000,
        externalSignal: params.signal,
        body: JSON.stringify({
          prompt: params.prompt,
          memories: params.memories.map((m) => ({ key: m.key, value: m.value })),
          history: params.history.slice(-6).map((h) => ({
            role: h.role,
            text: `${h.textHi} ${h.textEn ?? ''}`.trim(),
          })),
          languageMode: lang,
          model: params.model ?? this.model,
          demoMode: Boolean(params.demoMode),
        }),
      });

      const data = (await response.json()) as BrainResult & { error?: string };
      if (!response.ok) {
        if (params.signal?.aborted) throw new Error(data.error || 'Cancelled');
        const fallback = demoBrainThink({ prompt: params.prompt, languageMode: lang, memories: params.memories });
        this.totalCalls++;
        this.lastLatencyMs = fallback.latencyMs ?? 12;
        this.totalLatencyMs += this.lastLatencyMs;
        return fallback;
      }

      const elapsed = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0
      );
      this.totalCalls++;
      this.lastLatencyMs = data.latencyMs ?? elapsed;
      this.totalLatencyMs += this.lastLatencyMs;
      return data;
    } catch (err) {
      if (params.signal?.aborted) {
        this.errorCount++;
        throw err;
      }
      const fallback = demoBrainThink({ prompt: params.prompt, languageMode: lang, memories: params.memories });
      this.totalCalls++;
      this.lastLatencyMs = fallback.latencyMs ?? 12;
      this.totalLatencyMs += this.lastLatencyMs;
      return fallback;
    }
  }
}
