import type { Deliverable, WebsiteTemplateId } from '../types';
import { reviewWebsiteCode } from './CodeAndErrorUtils';
import { demoBuildWebsite } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 9: Website Builder Module
 * Generates responsive HTML/CSS/JS websites from natural instructions,
 * supporting template presets, embedded uploaded images, live code editing, and validation.
 */
export class WebsiteBuilderModule {
  async build(
    specification: string,
    options?: {
      templateType?: WebsiteTemplateId;
      embeddedImageDataUrl?: string;
      demoMode?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<Extract<Deliverable, { kind: 'website' }>> {
    const templateType = options?.templateType ?? 'custom';
    try {
      const response = await fetchWithTimeout('/api/jebra/build-website', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 35000,
        externalSignal: options?.signal,
        body: JSON.stringify({
          specification,
          templateType,
          embeddedImageDataUrl: options?.embeddedImageDataUrl,
          demoMode: Boolean(options?.demoMode),
        }),
      });

      const data = (await response.json()) as {
        title?: string;
        summaryHi?: string;
        summaryEn?: string;
        htmlCode?: string;
        error?: string;
      };

      if (response.ok && data.htmlCode) {
        const htmlCode = data.htmlCode;
        const review = reviewWebsiteCode(htmlCode);
        return {
          kind: 'website',
          title: data.title || 'JEBRA AI Generated Website',
          templateType,
          summaryHi: data.summaryHi || 'वेबसाइट सफलतापूर्वक तैयार कर दी गई है।',
          summaryEn: data.summaryEn || 'Website generated and ready for live preview.',
          htmlCode,
          review,
          createdAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      if (options?.signal?.aborted) throw err;
    }

    const demo = demoBuildWebsite(specification, templateType, options?.embeddedImageDataUrl);
    return {
      kind: 'website',
      title: demo.title,
      templateType,
      summaryHi: demo.summaryHi,
      summaryEn: demo.summaryEn,
      htmlCode: demo.htmlCode,
      review: reviewWebsiteCode(demo.htmlCode),
      createdAt: new Date().toISOString(),
    };
  }

  validateHtml(htmlCode: string): { valid: boolean; issues: string[] } {
    const report = reviewWebsiteCode(htmlCode);
    return { valid: report.passed, issues: [...report.errors, ...report.warnings] };
  }
}
