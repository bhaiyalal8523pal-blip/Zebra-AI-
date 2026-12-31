import type { IntentType, PermissionPolicyState, SecurityAssessment } from '../types';
import type { StorageLike } from './MemorySystemModule';

const PERM_STORAGE_KEY = 'zyvra_x_permissions_v1';

const SENSITIVE_KEYWORDS = [
  'whatsapp',
  'call',
  'कॉल',
  'फोन',
  'sms',
  'message',
  'send message',
  'send sms',
  'send email',
  'email',
  'ईमेल',
  'मैसेज',
  'delete',
  'delete file',
  'remove file',
  'फाइल डिलीट',
  'हटाओ',
  'डिलीट',
  'settings',
  'change setting',
  'सेटिंग',
  'clear data',
  'reset',
  'wifi',
  'bluetooth',
  'camera app',
  'open app',
  'ऐप खोलो',
  'खोलो',
  'alarm',
  'अलार्म',
  'payment',
  'upi',
  'bank',
  'pay',
  'purchase',
  'buy',
  'order',
  'checkout',
  'खरीद',
  'पेमेंट',
];

const DEFAULT_POLICIES: PermissionPolicyState = {
  microphone: true,
  camera: true,
  screenCapture: true,
  mobileControl: true,
  clipboard: false,
};

/**
 * Module 14 (List 14): Security, Privacy & Permissions Module
 * Protects user data & mobile device by classifying sensitive actions, managing
 * granular hardware/automation permissions, logging security events, and requiring explicit consent.
 */
export class SecuritySystemModule {
  private policies: PermissionPolicyState = { ...DEFAULT_POLICIES };
  private activityLogs: Array<{ timestamp: string; event: string; level: 'safe' | 'warn' }> = [];
  private storage?: StorageLike;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    this.loadPolicies();
  }

  private loadPolicies(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(PERM_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PermissionPolicyState>;
        this.policies = { ...DEFAULT_POLICIES, ...parsed };
      }
    } catch {
      this.policies = { ...DEFAULT_POLICIES };
    }
  }

  private savePolicies(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(PERM_STORAGE_KEY, JSON.stringify(this.policies));
    } catch {
      // Ignore
    }
  }

  getPolicies(): PermissionPolicyState {
    return { ...this.policies };
  }

  setPolicy(key: keyof PermissionPolicyState, allowed: boolean): PermissionPolicyState {
    this.policies[key] = allowed;
    this.savePolicies();
    this.logEvent(`Permission '${key}' set to ${allowed ? 'ALLOWED' : 'REVOKED'}`, allowed ? 'safe' : 'warn');
    return this.getPolicies();
  }

  getActivityLogs() {
    return [...this.activityLogs];
  }

  logEvent(event: string, level: 'safe' | 'warn' = 'safe'): void {
    this.activityLogs.unshift({
      timestamp: new Date().toISOString(),
      event,
      level,
    });
    if (this.activityLogs.length > 50) {
      this.activityLogs = this.activityLogs.slice(0, 50);
    }
  }

  assessCommand(command: string, intentType?: IntentType): SecurityAssessment {
    const normalized = command.toLowerCase();
    const matchedKeyword = SENSITIVE_KEYWORDS.find((kw) => normalized.includes(kw));

    if (intentType === 'mobile_control' || matchedKeyword) {
      const targetApp = this.detectTargetApp(normalized);
      return {
        level: 'sensitive',
        requiresApproval: true,
        targetApp,
        actionLabel: targetApp ? `Control ${targetApp}` : 'Mobile / Sensitive Action',
        reasonHi: `${
          targetApp ? `${targetApp} / मोबाइल नियंत्रण` : 'संवेदनशील कार्य'
        } चलाने से पहले आपकी सुरक्षा अनुमति आवश्यक है।`,
        reasonEn: `Explicit user permission is required before executing ${
          targetApp ? `mobile control (${targetApp})` : 'this sensitive action'
        }.`,
      };
    }

    return {
      level: 'safe',
      requiresApproval: false,
      actionLabel: 'Standard AI Execution',
      reasonHi: 'यह कार्य सुरक्षित है और बिना अतिरिक्त जोखिम के चलाया जा सकता है।',
      reasonEn: 'This operation is safe to execute automatically.',
    };
  }

  detectTargetApp(normalizedCommand: string): string | undefined {
    if (normalizedCommand.includes('whatsapp')) return 'WhatsApp';
    if (
      normalizedCommand.includes('call') ||
      normalizedCommand.includes('कॉल') ||
      normalizedCommand.includes('फोन')
    ) {
      return 'Phone Dialer';
    }
    if (normalizedCommand.includes('youtube')) return 'YouTube';
    if (normalizedCommand.includes('maps') || normalizedCommand.includes('मैप')) return 'Google Maps';
    if (normalizedCommand.includes('camera') || normalizedCommand.includes('कैमरा')) return 'Camera';
    if (normalizedCommand.includes('alarm') || normalizedCommand.includes('अलार्म')) return 'Clock / Alarm';
    if (
      normalizedCommand.includes('delete') ||
      normalizedCommand.includes('remove file') ||
      normalizedCommand.includes('डिलीट') ||
      normalizedCommand.includes('हटाओ')
    ) {
      return 'File Deletion';
    }
    if (
      normalizedCommand.includes('purchase') ||
      normalizedCommand.includes('buy') ||
      normalizedCommand.includes('order') ||
      normalizedCommand.includes('checkout') ||
      normalizedCommand.includes('payment') ||
      normalizedCommand.includes('upi') ||
      normalizedCommand.includes('bank') ||
      normalizedCommand.includes('pay') ||
      normalizedCommand.includes('खरीद') ||
      normalizedCommand.includes('पेमेंट')
    ) {
      return 'Purchase / Payment';
    }
    if (
      normalizedCommand.includes('settings') ||
      normalizedCommand.includes('सेटिंग') ||
      normalizedCommand.includes('wifi') ||
      normalizedCommand.includes('bluetooth') ||
      normalizedCommand.includes('clear data') ||
      normalizedCommand.includes('reset')
    ) {
      return 'System Settings';
    }
    if (
      normalizedCommand.includes('sms') ||
      normalizedCommand.includes('message') ||
      normalizedCommand.includes('email') ||
      normalizedCommand.includes('ईमेल') ||
      normalizedCommand.includes('मैसेज')
    ) {
      return 'Messages / Email';
    }
    return undefined;
  }
}
