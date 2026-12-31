export interface XRSessionAttempt {
  mode: XRSessionMode;
  sessionOptions: XRSessionInit;
}

export interface XRLike {
  isSessionSupported?: (mode: XRSessionMode) => Promise<boolean>;
  requestSession: (mode: XRSessionMode, options?: XRSessionInit) => Promise<XRSession>;
}

export type ResilientXRResult =
  | {
      status: 'session';
      mode: XRSessionMode;
      sessionOptions: XRSessionInit;
      session: XRSession;
    }
  | {
      status: 'unsupported';
      lastError: unknown;
    }
  | {
      status: 'error';
      error: unknown;
    };

interface WebXRSessionManagerInternal {
  disposed: boolean;
  xrModeSupported?: boolean;
  currentSession?: XRSession;
  waitingForXRSession: boolean;
  mode: XRSessionMode;
  sessionOptions?: XRSessionInit;
  sessionInit: XRSessionInit;
  fallbackToVR: boolean;
  onSessionStartedInternal: (session: XRSession) => Promise<void>;
  dispatchEvent: (event: { type: 'sessionerror'; error: unknown }) => void;
  startSession: () => void;
}

const PATCHED_FLAG = Symbol('jebraResilientXRStartSession');

function normalizeFeatureList(features?: Iterable<string>): string[] {
  if (!features) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of features) {
    const trimmed = String(item).trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function attemptKey(attempt: XRSessionAttempt): string {
  const req = normalizeFeatureList(attempt.sessionOptions.requiredFeatures).join(',');
  const opt = normalizeFeatureList(attempt.sessionOptions.optionalFeatures).join(',');
  return `${attempt.mode}|req:${req}|opt:${opt}`;
}

export function isUnsupportedXRSessionError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { name?: unknown; message?: unknown };
  const name = typeof errObj.name === 'string' ? errObj.name : '';
  const message = typeof errObj.message === 'string' ? errObj.message : '';
  if (name === 'NotSupportedError' || name === 'SecurityError') return true;
  return /not supported|session configuration is not supported|xr-spatial-tracking|immersive-ar/i.test(
    message
  );
}

/**
 * Builds an ordered, deduplicated list of WebXR session attempts starting with
 * the exact requested mode/options, stepping down optional reference-space features,
 * and falling back to immersive-vr when permitted.
 */
export function buildXRSessionAttempts(
  primaryMode: XRSessionMode,
  sessionInit: XRSessionInit = {},
  fallbackToVR = true
): XRSessionAttempt[] {
  const requiredFeatures = normalizeFeatureList(sessionInit.requiredFeatures);
  const optionalFeatures = normalizeFeatureList(sessionInit.optionalFeatures);
  const baseExtras: XRSessionInit = { ...sessionInit };
  delete baseExtras.requiredFeatures;
  delete baseExtras.optionalFeatures;

  const candidates: XRSessionAttempt[] = [];
  const seen = new Set<string>();
  const pushAttempt = (mode: XRSessionMode, optFeatures: string[]) => {
    const attempt: XRSessionAttempt = {
      mode,
      sessionOptions: {
        ...baseExtras,
        requiredFeatures,
        optionalFeatures: optFeatures,
      },
    };
    const key = attemptKey(attempt);
    if (!seen.has(key)) {
      seen.add(key);
      candidates.push(attempt);
    }
  };

  pushAttempt(primaryMode, optionalFeatures);
  if (optionalFeatures.includes('local-floor')) {
    pushAttempt(primaryMode, ['local-floor']);
  }
  pushAttempt(primaryMode, []);

  const canTryVrFallback =
    fallbackToVR &&
    primaryMode === 'immersive-ar' &&
    !requiredFeatures.includes('camera-access') &&
    !requiredFeatures.includes('depth-sensing');

  if (canTryVrFallback) {
    if (optionalFeatures.includes('local-floor')) {
      pushAttempt('immersive-vr', ['local-floor']);
    }
    pushAttempt('immersive-vr', []);
  }

  return candidates;
}

export async function requestResilientXRSession(
  xr: XRLike | undefined,
  primaryMode: XRSessionMode,
  sessionInit: XRSessionInit = {},
  fallbackToVR = true
): Promise<ResilientXRResult> {
  if (!xr || typeof xr.requestSession !== 'function') {
    return {
      status: 'unsupported',
      lastError: new Error('WebXR API is unavailable in this browser.'),
    };
  }

  const attempts = buildXRSessionAttempts(primaryMode, sessionInit, fallbackToVR);
  const modeSupportCache = new Map<XRSessionMode, boolean>();
  let lastError: unknown = new Error('No supported WebXR session configuration found.');

  for (const attempt of attempts) {
    if (attempt.mode !== primaryMode && typeof xr.isSessionSupported === 'function') {
      let supported = modeSupportCache.get(attempt.mode);
      if (supported === undefined) {
        try {
          supported = Boolean(await xr.isSessionSupported(attempt.mode));
        } catch {
          supported = false;
        }
        modeSupportCache.set(attempt.mode, supported);
      }
      if (!supported) continue;
    }

    try {
      const session = await xr.requestSession(attempt.mode, attempt.sessionOptions);
      return {
        status: 'session',
        mode: attempt.mode,
        sessionOptions: attempt.sessionOptions,
        session,
      };
    } catch (error) {
      lastError = error;
      if (!isUnsupportedXRSessionError(error)) {
        return { status: 'error', error };
      }
    }
  }

  return { status: 'unsupported', lastError };
}

export interface InstallResilientXROptions {
  managerPrototype?: Record<PropertyKey, unknown>;
  getNavigatorXR?: () => XRLike | undefined;
  startSimulator?: () => Promise<unknown>;
  onSimulatorFallback?: (reason: string) => void;
}

/**
 * Enhances XR Blocks' WebXRSessionManager.startSession so that when a browser
 * reports immersive-ar as supported during init yet rejects requestSession()
 * with NotSupportedError (common on desktop browsers, iframes, and phones
 * without ARCore), it gracefully steps through AR/VR fallbacks and opens the
 * interactive 3D Simulator with zero console errors.
 */
export function installResilientWebXRSessionFallback(
  config: InstallResilientXROptions = {}
): void {
  const proto = config.managerPrototype;
  if (!proto || proto[PATCHED_FLAG]) return;

  const getNavigatorXR =
    config.getNavigatorXR ??
    (() => (typeof navigator !== 'undefined' ? (navigator.xr as XRLike | undefined) : undefined));
  const startSimulator = config.startSimulator ?? (() => Promise.resolve());

  proto[PATCHED_FLAG] = true;
  proto.startSession = function patchedStartSession(this: WebXRSessionManagerInternal): void {
    if (this.disposed) throw new Error('WebXRSessionManager has been disposed');
    if (this.xrModeSupported === undefined) throw new Error('Initialize not yet complete');
    if (!this.xrModeSupported) throw new Error('WebXR not supported');
    if (this.currentSession) throw new Error('Session already started');
    if (this.waitingForXRSession) throw new Error('Waiting for session to start');

    this.waitingForXRSession = true;
    const baseInit = this.sessionOptions ?? this.sessionInit ?? {};

    void (async () => {
      try {
        const result = await requestResilientXRSession(
          getNavigatorXR(),
          this.mode,
          baseInit,
          this.fallbackToVR
        );
        if (this.disposed) {
          if (result.status === 'session') {
            await result.session.end().catch(() => {});
          }
          return;
        }

        if (result.status === 'session') {
          this.mode = result.mode;
          this.sessionOptions = result.sessionOptions;
          await this.onSessionStartedInternal(result.session);
          return;
        }

        if (result.status === 'unsupported') {
          this.waitingForXRSession = false;
          const reason =
            result.lastError instanceof Error
              ? result.lastError.message
              : 'Immersive WebXR session configuration is not supported in this browser.';
          console.info(
            'WebXR immersive session unavailable in this environment; launching 3D Room Simulator:',
            reason
          );
          try {
            await startSimulator();
            config.onSimulatorFallback?.(reason);
          } catch (simErr) {
            if (!this.disposed) {
              this.dispatchEvent({ type: 'sessionerror', error: simErr });
            }
          }
          return;
        }

        if (!this.disposed) {
          this.dispatchEvent({ type: 'sessionerror', error: result.error });
        }
      } catch (unexpectedErr) {
        if (!this.disposed) {
          this.dispatchEvent({ type: 'sessionerror', error: unexpectedErr });
        }
      } finally {
        this.waitingForXRSession = false;
      }
    })();
  };
}
