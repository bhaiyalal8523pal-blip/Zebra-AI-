import type { AndroidProjectFile, AndroidScreenPreview, Deliverable } from '../types';
import { reviewAndroidProject } from './CodeAndErrorUtils';
import { demoBuildAndroid } from './DemoModeFallbacks';
import { fetchWithTimeout } from './fetchWithTimeout';

/**
 * Module 10: Android App Builder Module
 * Generates Android Kotlin + Jetpack Compose project source files with live mobile preview metadata.
 */
export class AndroidAppBuilderModule {
  async build(
    specification: string,
    signal?: AbortSignal,
    demoMode = false
  ): Promise<Extract<Deliverable, { kind: 'android' }>> {
    try {
      const response = await fetchWithTimeout('/api/jebra/build-android', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeoutMs: 35000,
        externalSignal: signal,
        body: JSON.stringify({ specification, demoMode }),
      });

      const data = (await response.json()) as {
        appName?: string;
        packageName?: string;
        summaryHi?: string;
        summaryEn?: string;
        screenPreview?: AndroidScreenPreview;
        files?: AndroidProjectFile[];
        error?: string;
      };

      if (response.ok && Array.isArray(data.files) && data.files.length > 0) {
        const appName = data.appName || 'JebraAndroidApp';
        const files = data.files;
        const review = reviewAndroidProject(files, appName);

        return {
          kind: 'android',
          appName,
          packageName: data.packageName || 'com.jebraai.app',
          summaryHi: data.summaryHi || 'Android Kotlin प्रोजेक्ट तैयार हो गया है।',
          summaryEn: data.summaryEn || 'Android Jetpack Compose project bundle generated.',
          screenPreview: data.screenPreview,
          files,
          review,
          createdAt: new Date().toISOString(),
        };
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }

    const demo = demoBuildAndroid(specification);
    return {
      kind: 'android',
      appName: demo.appName,
      packageName: demo.packageName,
      summaryHi: demo.summaryHi,
      summaryEn: demo.summaryEn,
      screenPreview: demo.screenPreview,
      files: demo.files,
      review: reviewAndroidProject(demo.files, demo.appName),
      createdAt: new Date().toISOString(),
    };
  }
}
