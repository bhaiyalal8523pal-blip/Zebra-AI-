import type { LiveProgressState } from '../types';

export type ProgressListener = (state: LiveProgressState) => void;

/**
 * Module 12: Live Progress Module
 * Tracks and broadcasts real-time execution progress in Hindi and English.
 */
export class LiveProgressModule {
  private state: LiveProgressState = {
    active: false,
    percent: 0,
    currentStepIndex: 0,
    totalSteps: 0,
    activeModule: 'AI Agent Module',
    statusHi: 'तैयार है — निर्देश की प्रतीक्षा में।',
    statusEn: 'Ready — awaiting voice or text command.',
  };
  private listeners = new Set<ProgressListener>();

  getState(): LiveProgressState {
    return { ...this.state };
  }

  subscribe(listener: ProgressListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  update(patch: Partial<LiveProgressState>): void {
    this.state = {
      ...this.state,
      ...patch,
      percent: Math.max(0, Math.min(100, Math.round(patch.percent ?? this.state.percent))),
    };
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  reset(): void {
    this.update({
      active: false,
      percent: 0,
      currentStepIndex: 0,
      totalSteps: 0,
      activeModule: 'AI Agent Module',
      statusHi: 'तैयार है — निर्देश की प्रतीक्षा में।',
      statusEn: 'Ready — awaiting voice or text command.',
    });
  }
}
