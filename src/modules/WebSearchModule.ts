import type { Deliverable, SearchCitation } from '../types';
import { demoReadUrl, demoWebSearch } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 8: Web Search & URL Reader Module
 * Queries live web information via Google Search grounding and summarizes URLs via urlContext.
 */
export class WebSearchModule {
  async search(
    query: string,
    signal?: AbortSignal,
    demoMode = false
  ): Promise<Extract<Deliverable, { kind: 'search' }>> {
    try {
      const response = await fetchWithTimeout('/api/jebra/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 25000,
        externalSignal: signal,
        body: JSON.stringify({ query, demoMode }),
      });

      const data = (await response.json()) as {
        summary?: string;
        citations?: SearchCitation[];
        error?: string;
      };
      if (response.ok) {
        return {
          kind: 'search',
          query,
          summary: data.summary || 'No search summary returned.',
          citations: Array.isArray(data.citations) ? data.citations : [],
          createdAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }

    const demo = demoWebSearch(query);
    return {
      kind: 'search',
      query,
      summary: demo.summary,
      citations: demo.citations,
      createdAt: new Date().toISOString(),
    };
  }

  async readUrl(
    url: string,
    question?: string,
    signal?: AbortSignal,
    demoMode = false
  ): Promise<Extract<Deliverable, { kind: 'url_read' }>> {
    try {
      const response = await fetchWithTimeout('/api/jebra/read-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 25000,
        externalSignal: signal,
        body: JSON.stringify({ url, question, demoMode }),
      });

      const data = (await response.json()) as {
        url?: string;
        summary?: string;
        error?: string;
      };
      if (response.ok) {
        return {
          kind: 'url_read',
          url: data.url || url,
          summary: data.summary || 'No summary returned.',
          createdAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }

    const demo = demoReadUrl(url, question);
    return {
      kind: 'url_read',
      url: demo.url,
      summary: demo.summary,
      createdAt: new Date().toISOString(),
    };
  }
}
