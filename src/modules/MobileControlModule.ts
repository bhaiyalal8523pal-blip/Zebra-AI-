import type { Deliverable } from '../types';

const APP_SCHEMES: Record<string, string> = {
  WhatsApp: 'https://wa.me/',
  'Phone Dialer': 'tel:',
  YouTube: 'https://www.youtube.com/',
  'Google Maps': 'https://maps.google.com/',
  Messages: 'sms:',
  'System Settings': 'app-settings:',
};

export interface MobileAutomationLog {
  id: string;
  timestamp: string;
  appTarget: string;
  action: string;
  status: 'executed' | 'stopped';
}

/**
 * Module 11 (List 06): Mobile Control & Automation Module
 * Executes mobile app launch or device automation actions ONLY after explicit
 * Security System permission has been granted, and records automation logs.
 */
export class MobileControlModule {
  private logs: MobileAutomationLog[] = [];

  getLogs(): MobileAutomationLog[] {
    return [...this.logs];
  }

  execute(params: {
    appTarget?: string;
    actionDescription: string;
    approvedByUser: boolean;
  }): Extract<Deliverable, { kind: 'mobile_control' }> {
    if (!params.approvedByUser) {
      throw new Error('Mobile Control execution denied: user permission is required.');
    }

    const appTarget = params.appTarget || 'Android System Intent';
    const launchUrl = APP_SCHEMES[appTarget];

    this.logs.unshift({
      id: `mob-${Date.now()}`,
      timestamp: new Date().toISOString(),
      appTarget,
      action: params.actionDescription,
      status: 'executed',
    });
    if (this.logs.length > 30) this.logs = this.logs.slice(0, 30);

    return {
      kind: 'mobile_control',
      appTarget,
      actionDescription: params.actionDescription,
      launchUrl,
      executedAt: new Date().toISOString(),
      approvedByUser: true,
    };
  }
}
