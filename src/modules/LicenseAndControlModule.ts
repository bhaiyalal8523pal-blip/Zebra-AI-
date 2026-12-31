import { CREATOR_IDENTITY } from '../constants';
import type {
  ControlCenterProfile,
  DownloadItem,
  LicenseState,
  NotificationSettings,
  RoomLightingPresetId,
  ToastNotification,
} from '../types';
import type { StorageLike } from './MemorySystemModule';

const PROFILE_KEY = 'jebra_ai_profile_v1';
const LICENSE_KEY = 'jebra_ai_license_v1';
const NOTIF_KEY = 'jebra_ai_notif_v1';
const LIGHTING_KEY = 'jebra_ai_lighting_v1';
const DEMO_MODE_KEY = 'jebra_ai_demo_mode_v1';

const DAY_MS = 24 * 60 * 60 * 1000;

export function computeTrialDaysRemaining(
  trialStartedAt: string,
  trialDaysTotal = 7,
  nowMs = Date.now()
): number {
  const startMs = Date.parse(trialStartedAt);
  if (Number.isNaN(startMs)) return trialDaysTotal;
  const elapsedDays = Math.floor(Math.max(0, nowMs - startMs) / DAY_MS);
  return Math.max(0, trialDaysTotal - elapsedDays);
}

export function validateSandboxLicenseKey(rawKey: string): {
  valid: boolean;
  maskedKey: string;
  message: string;
} {
  const clean = rawKey.trim().toUpperCase();
  const valid =
    clean === 'JEBRA-PRO-2026-VIP' ||
    /^JEBRA-PRO-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(clean);
  if (!valid) {
    return {
      valid: false,
      maskedKey: '',
      message: 'Invalid license format. Try JEBRA-PRO-2026-VIP or JEBRA-PRO-XXXX-XXXX.',
    };
  }
  return {
    valid: true,
    maskedKey: `${clean.slice(0, 9)}-****-${clean.slice(-4)}`,
    message: 'Pro Workstation unlocked (sandbox license key; live billing gateway not connected).',
  };
}

/**
 * Control Center, Profile, RGB Room Lighting, Notification Preferences,
 * Download Manager, and 7-Day Trial / License System for JEBRA AI.
 */
export class LicenseAndControlModule {
  private storage?: StorageLike;
  private profile: ControlCenterProfile = {
    userName: CREATOR_IDENTITY.creatorName,
    location: CREATOR_IDENTITY.creatorLocation,
    roleTitle: 'Creator & Architect',
  };
  private notifications: NotificationSettings = {
    toastEnabled: true,
    soundAlertsEnabled: true,
    taskCompleteAlerts: true,
  };
  private license: LicenseState = {
    tier: 'trial',
    trialStartedAt: new Date().toISOString(),
    trialDaysTotal: 7,
    licenseKeyMasked: '',
    statusMessage: '7-Day Standard Trial Active (Standard AI features unlocked).',
  };
  private lightingPreset: RoomLightingPresetId = 'cyber_cyan';
  private lightingIntensity = 1.0;
  private demoModePreferred = false;
  private downloads: DownloadItem[] = [];
  private toasts: ToastNotification[] = [];
  private onUpdate?: () => void;

  constructor(storage?: StorageLike) {
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    this.load();
  }

  setChangeListener(listener: () => void): void {
    this.onUpdate = listener;
  }

  private load(): void {
    if (!this.storage) return;
    try {
      const p = this.storage.getItem(PROFILE_KEY);
      if (p) this.profile = { ...this.profile, ...JSON.parse(p) };
      const n = this.storage.getItem(NOTIF_KEY);
      if (n) this.notifications = { ...this.notifications, ...JSON.parse(n) };
      const l = this.storage.getItem(LICENSE_KEY);
      if (l) this.license = { ...this.license, ...JSON.parse(l) };
      const light = this.storage.getItem(LIGHTING_KEY);
      if (light) {
        const parsed = JSON.parse(light) as { preset?: RoomLightingPresetId; intensity?: number };
        if (parsed.preset) this.lightingPreset = parsed.preset;
        if (typeof parsed.intensity === 'number') this.lightingIntensity = parsed.intensity;
      }
      const dm = this.storage.getItem(DEMO_MODE_KEY);
      if (dm) {
        this.demoModePreferred = JSON.parse(dm) === true;
      }
    } catch {
      // Ignore corrupt storage
    }

    if (this.license.tier === 'trial') {
      const rem = computeTrialDaysRemaining(this.license.trialStartedAt, this.license.trialDaysTotal);
      if (rem === 0) {
        this.license.tier = 'expired';
        this.license.statusMessage = '7-Day Trial Expired — enter a sandbox license key to reactivate Pro tools.';
      }
    }
  }

  private persist(key: string, value: unknown): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  }

  getState() {
    const trialDaysLeft = computeTrialDaysRemaining(
      this.license.trialStartedAt,
      this.license.trialDaysTotal
    );
    return {
      profile: { ...this.profile },
      notifications: { ...this.notifications },
      license: { ...this.license },
      trialDaysLeft,
      lightingPreset: this.lightingPreset,
      lightingIntensity: this.lightingIntensity,
      demoModePreferred: this.demoModePreferred,
      downloads: [...this.downloads],
      toasts: [...this.toasts],
    };
  }

  setDemoModePreferred(enabled: boolean): void {
    this.demoModePreferred = Boolean(enabled);
    this.persist(DEMO_MODE_KEY, this.demoModePreferred);
    this.pushToast(
      this.demoModePreferred ? 'Demo Mode Enabled' : 'Auto Mode Restored',
      this.demoModePreferred
        ? 'Running all AI endpoints in Free Local / Demo Mode.'
        : 'Uses GEMINI_API_KEY when present, or Demo Mode when absent.',
      'info'
    );
    this.onUpdate?.();
  }

  updateProfile(patch: Partial<ControlCenterProfile>): void {
    this.profile = {
      userName: patch.userName?.trim() || this.profile.userName,
      location: patch.location?.trim() || this.profile.location,
      roleTitle: patch.roleTitle?.trim() || this.profile.roleTitle,
    };
    this.persist(PROFILE_KEY, this.profile);
    this.pushToast('Profile Updated', `${this.profile.userName} · ${this.profile.location}`, 'success');
    this.onUpdate?.();
  }

  updateNotifications(patch: Partial<NotificationSettings>): void {
    this.notifications = { ...this.notifications, ...patch };
    this.persist(NOTIF_KEY, this.notifications);
    this.onUpdate?.();
  }

  setRoomLighting(preset: RoomLightingPresetId, intensity?: number): void {
    this.lightingPreset = preset;
    if (typeof intensity === 'number') {
      this.lightingIntensity = Math.max(0.25, Math.min(1.5, intensity));
    }
    this.persist(LIGHTING_KEY, {
      preset: this.lightingPreset,
      intensity: this.lightingIntensity,
    });
    this.onUpdate?.();
  }

  registerDownload(item: Omit<DownloadItem, 'id' | 'createdAt'>): DownloadItem {
    const entry: DownloadItem = {
      ...item,
      id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    this.downloads.unshift(entry);
    if (this.downloads.length > 30) {
      this.downloads = this.downloads.slice(0, 30);
    }
    this.pushToast('Saved to Downloads', entry.fileName, 'success');
    this.onUpdate?.();
    return { ...entry };
  }

  pushToast(title: string, message: string, kind: ToastNotification['kind'] = 'info'): void {
    if (!this.notifications.toastEnabled) return;
    const toast: ToastNotification = {
      id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title,
      message,
      kind,
      createdAt: Date.now(),
    };
    this.toasts.unshift(toast);
    if (this.toasts.length > 4) this.toasts = this.toasts.slice(0, 4);
    this.onUpdate?.();
  }

  dismissToast(id: string): void {
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.onUpdate?.();
  }

  async verifyLicenseKey(rawKey: string): Promise<{ valid: boolean; message: string }> {
    const local = validateSandboxLicenseKey(rawKey);
    if (typeof fetch === 'function') {
      try {
        const res = await fetch('/api/jebra/license/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ licenseKey: rawKey }),
        });
        const data = (await res.json()) as {
          valid?: boolean;
          maskedKey?: string;
          message?: string;
        };
        if (res.ok && data.valid) {
          this.license = {
            ...this.license,
            tier: 'pro',
            licenseKeyMasked: data.maskedKey || local.maskedKey,
            verifiedAt: new Date().toISOString(),
            statusMessage: data.message || local.message,
          };
          this.persist(LICENSE_KEY, this.license);
          this.pushToast('License Activated', 'JEBRA AI Pro Workstation unlocked', 'success');
          this.onUpdate?.();
          return { valid: true, message: this.license.statusMessage };
        }
        return { valid: false, message: data.message || local.message };
      } catch {
        // Fallback to offline validator if backend isn't running (e.g. unit tests)
      }
    }

    if (local.valid) {
      this.license = {
        ...this.license,
        tier: 'pro',
        licenseKeyMasked: local.maskedKey,
        verifiedAt: new Date().toISOString(),
        statusMessage: local.message,
      };
      this.persist(LICENSE_KEY, this.license);
      this.onUpdate?.();
    }
    return { valid: local.valid, message: local.message };
  }

  resetTrial(): void {
    this.license = {
      tier: 'trial',
      trialStartedAt: new Date().toISOString(),
      trialDaysTotal: 7,
      licenseKeyMasked: '',
      statusMessage: 'Fresh 7-Day Trial Started.',
    };
    this.persist(LICENSE_KEY, this.license);
    this.pushToast('Trial Reset', '7-day evaluation period restarted', 'info');
    this.onUpdate?.();
  }
}
