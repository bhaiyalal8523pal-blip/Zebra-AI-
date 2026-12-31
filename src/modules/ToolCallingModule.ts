import type { Deliverable, WebsiteTemplateId } from '../types';
import { AndroidAppBuilderModule } from './AndroidAppBuilderModule';
import { MemorySystemModule } from './MemorySystemModule';
import { MobileControlModule } from './MobileControlModule';
import { WebSearchModule } from './WebSearchModule';
import { WebsiteBuilderModule } from './WebsiteBuilderModule';

export type ZyvraToolName =
  | 'web_search'
  | 'url_read'
  | 'build_website'
  | 'build_android'
  | 'mobile_control'
  | 'save_memory';

export interface ToolDispatchResult {
  deliverable?: Deliverable;
  noteHi: string;
  noteEn: string;
}

/**
 * Module 7 (List 13): Tool Calling Module
 * Validates parameters and dispatches JEBRA AI execution tools.
 */
export class ToolCallingModule {
  constructor(
    private webSearch: WebSearchModule,
    private websiteBuilder: WebsiteBuilderModule,
    private androidBuilder: AndroidAppBuilderModule,
    private mobileControl: MobileControlModule,
    private memorySystem: MemorySystemModule
  ) {}

  async invoke(
    toolName: ZyvraToolName,
    args: {
      query?: string;
      appTarget?: string;
      actionDescription?: string;
      approvedByUser?: boolean;
      memoryKey?: string;
      memoryValue?: string;
      templateType?: WebsiteTemplateId;
      embeddedImageDataUrl?: string;
      demoMode?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<ToolDispatchResult> {
    switch (toolName) {
      case 'web_search': {
        const q = args.query?.trim();
        if (!q) throw new Error('web_search requires a non-empty query.');
        const deliverable = await this.webSearch.search(q, args.signal, Boolean(args.demoMode));
        return {
          deliverable,
          noteHi: 'वेब खोज पूरी हुई और प्रमाणित स्रोत जुड़ गए।',
          noteEn: 'Web search completed with grounded citations.',
        };
      }
      case 'url_read': {
        const raw = args.query?.trim() || '';
        const urlMatch = raw.match(/https?:\/\/[^\s]+/i);
        const url = urlMatch ? urlMatch[0] : raw;
        const deliverable = await this.webSearch.readUrl(url, raw, args.signal, Boolean(args.demoMode));
        return {
          deliverable,
          noteHi: `वेबपेज (${deliverable.url}) का सारांश तैयार हो गया।`,
          noteEn: `Summarized webpage (${deliverable.url}).`,
        };
      }
      case 'build_website': {
        const spec = args.query?.trim();
        if (!spec) throw new Error('build_website requires a specification.');
        const deliverable = await this.websiteBuilder.build(spec, {
          templateType: args.templateType,
          embeddedImageDataUrl: args.embeddedImageDataUrl,
          demoMode: Boolean(args.demoMode),
          signal: args.signal,
        });
        return {
          deliverable,
          noteHi: `वेबसाइट "${deliverable.title}" तैयार हो गई।`,
          noteEn: `Website "${deliverable.title}" built and ready to preview.`,
        };
      }
      case 'build_android': {
        const spec = args.query?.trim();
        if (!spec) throw new Error('build_android requires a specification.');
        const deliverable = await this.androidBuilder.build(spec, args.signal, Boolean(args.demoMode));
        return {
          deliverable,
          noteHi: `Android ऐप "${deliverable.appName}" की Kotlin फाइलें तैयार हैं।`,
          noteEn: `Android app "${deliverable.appName}" Kotlin project generated.`,
        };
      }
      case 'mobile_control': {
        const deliverable = this.mobileControl.execute({
          appTarget: args.appTarget,
          actionDescription: args.actionDescription || args.query || 'Execute mobile control',
          approvedByUser: Boolean(args.approvedByUser),
        });
        return {
          deliverable,
          noteHi: `अनुमति के बाद ${deliverable.appTarget} कमांड सक्रिय कर दी गई।`,
          noteEn: `Executed approved mobile control action for ${deliverable.appTarget}.`,
        };
      }
      case 'save_memory': {
        const key = args.memoryKey?.trim() || 'User Note';
        const value = args.memoryValue?.trim() || args.query?.trim() || '';
        const item = this.memorySystem.remember(key, value, 'preference');
        return {
          noteHi: `याद रख लिया: ${item.key} → ${item.value}`,
          noteEn: `Saved to memory: ${item.key} → ${item.value}`,
        };
      }
      default:
        throw new Error(`Unknown tool: ${String(toolName)}`);
    }
  }
}
