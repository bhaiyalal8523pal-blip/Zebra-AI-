import type { IntentType, TaskPlan } from '../types';
import { demoTaskPlan } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 6: Task Planner Module
 * Breaks complex user instructions into clear, ordered execution steps.
 */
export class TaskPlannerModule {
  async createPlan(
    goal: string,
    intentType: IntentType,
    signal?: AbortSignal,
    demoMode = false
  ): Promise<TaskPlan> {
    if (demoMode) {
      return demoTaskPlan(goal, intentType);
    }
    try {
      const response = await fetchWithTimeout('/api/jebra/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 14000,
        externalSignal: signal,
        body: JSON.stringify({ goal, intentType, demoMode }),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          planTitle?: string;
          steps?: Array<{
            id: string;
            titleHi: string;
            titleEn: string;
            moduleName: string;
            toolName: string;
            requiresApproval: boolean;
          }>;
        };
        if (Array.isArray(data.steps) && data.steps.length > 0) {
          return {
            planTitle: data.planTitle || 'Autonomous Execution Plan',
            steps: data.steps.map((s) => ({
              ...s,
              status: 'pending',
            })),
          };
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fall through to structured local step decomposition if API is unreachable
    }

    return this.buildDeterministicPlan(goal, intentType);
  }

  buildDeterministicPlan(goal: string, intentType: IntentType): TaskPlan {
    switch (intentType) {
      case 'build_website':
        return {
          planTitle: 'Website Builder Execution Plan',
          steps: [
            {
              id: 'step-1',
              titleHi: 'निर्देश और ज़रूरतों को समझना',
              titleEn: 'Analyze website requirements & audience',
              moduleName: 'AI Brain Module',
              toolName: 'analyze_intent',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-2',
              titleHi: 'आधुनिक HTML/CSS/JS वेबसाइट कोड तैयार करना',
              titleEn: 'Generate responsive website deliverable',
              moduleName: 'Website Builder Module',
              toolName: 'build_website',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-3',
              titleHi: 'लाइव प्रीव्यू और हिंदी आवाज में जानकारी देना',
              titleEn: 'Deliver live preview & spoken confirmation',
              moduleName: 'Text To Speech Module',
              toolName: 'speak_summary',
              requiresApproval: false,
              status: 'pending',
            },
          ],
        };
      case 'build_android':
        return {
          planTitle: 'Android App Builder Plan',
          steps: [
            {
              id: 'step-1',
              titleHi: 'ऐप संरचना और Jetpack Compose स्क्रीन डिजाइन करना',
              titleEn: 'Design Android Kotlin & Compose architecture',
              moduleName: 'AI Brain Module',
              toolName: 'analyze_intent',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-2',
              titleHi: 'Kotlin और Gradle प्रोजेक्ट फाइलें तैयार करना',
              titleEn: 'Build Android project files',
              moduleName: 'Android App Builder Module',
              toolName: 'build_android_app',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-3',
              titleHi: 'कोड बंडल और रिकॉर्ड सुरक्षित करना',
              titleEn: 'Deliver Android code & log history',
              moduleName: 'History System Module',
              toolName: 'record_history',
              requiresApproval: false,
              status: 'pending',
            },
          ],
        };
      case 'web_search':
        return {
          planTitle: 'Grounded Web Search Plan',
          steps: [
            {
              id: 'step-1',
              titleHi: 'खोज प्रश्न तैयार करना',
              titleEn: 'Formulate grounded search query',
              moduleName: 'AI Brain Module',
              toolName: 'analyze_intent',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-2',
              titleHi: 'इंटरनेट से लाइव जानकारी और स्रोत खोजना',
              titleEn: 'Search live web with Google Grounding',
              moduleName: 'Web Search Module',
              toolName: 'web_search',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-3',
              titleHi: 'सारांश और स्रोत प्रस्तुत करना',
              titleEn: 'Deliver cited summary & voice response',
              moduleName: 'Text To Speech Module',
              toolName: 'speak_summary',
              requiresApproval: false,
              status: 'pending',
            },
          ],
        };
      case 'mobile_control':
        return {
          planTitle: 'Protected Mobile Control Plan',
          steps: [
            {
              id: 'step-1',
              titleHi: 'मोबाइल कमांड की सुरक्षा जांच करना',
              titleEn: 'Security policy & risk inspection',
              moduleName: 'Security System Module',
              toolName: 'security_check',
              requiresApproval: true,
              status: 'pending',
            },
            {
              id: 'step-2',
              titleHi: 'अनुमति मिलने पर मोबाइल ऐप / एक्शन चलाना',
              titleEn: 'Execute approved mobile control action',
              moduleName: 'Mobile Control Module',
              toolName: 'mobile_control',
              requiresApproval: true,
              status: 'pending',
            },
            {
              id: 'step-3',
              titleHi: 'इतिहास में सुरक्षित रिकॉर्ड जोड़ना',
              titleEn: 'Log action result to History',
              moduleName: 'History System Module',
              toolName: 'record_history',
              requiresApproval: false,
              status: 'pending',
            },
          ],
        };
      case 'memory_save':
        return {
          planTitle: 'Memory Persistence Plan',
          steps: [
            {
              id: 'step-1',
              titleHi: 'जरूरी जानकारी निकालना',
              titleEn: 'Extract memory key & value',
              moduleName: 'AI Brain Module',
              toolName: 'extract_memory',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-2',
              titleHi: 'मेमोरी सिस्टम में सुरक्षित सहेजना',
              titleEn: 'Persist fact in Memory System',
              moduleName: 'Memory System Module',
              toolName: 'save_memory',
              requiresApproval: false,
              status: 'pending',
            },
          ],
        };
      default:
        return {
          planTitle: 'Assistant Response Plan',
          steps: [
            {
              id: 'step-1',
              titleHi: `निर्देश समझना: ${goal.slice(0, 42)}`,
              titleEn: 'Analyze instruction with AI Brain',
              moduleName: 'AI Brain Module',
              toolName: 'analyze_intent',
              requiresApproval: false,
              status: 'pending',
            },
            {
              id: 'step-2',
              titleHi: 'हिंदी + अंग्रेज़ी में उत्तर तैयार कर सुनाना',
              titleEn: 'Deliver bilingual response & voice playback',
              moduleName: 'Text To Speech Module',
              toolName: 'speak_summary',
              requiresApproval: false,
              status: 'pending',
            },
          ],
        };
    }
  }
}
