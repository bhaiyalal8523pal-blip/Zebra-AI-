import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildXRSessionAttempts,
  installResilientWebXRSessionFallback,
  isUnsupportedXRSessionError,
  requestResilientXRSession,
  type XRLike,
} from './xrSessionFallback';

test('isUnsupportedXRSessionError detects NotSupportedError and configuration errors', () => {
  assert.equal(
    isUnsupportedXRSessionError(
      new DOMException('The specified session configuration is not supported.', 'NotSupportedError')
    ),
    true
  );
  assert.equal(
    isUnsupportedXRSessionError(new DOMException('Blocked by permissions policy', 'SecurityError')),
    true
  );
  assert.equal(isUnsupportedXRSessionError(new Error('Hardware busy')), false);
});

test('buildXRSessionAttempts steps down optionalFeatures and adds immersive-vr fallback', () => {
  const attempts = buildXRSessionAttempts(
    'immersive-ar',
    {
      requiredFeatures: [],
      optionalFeatures: ['local-floor', 'bounded-floor', 'unbounded'],
    },
    true
  );

  assert.deepEqual(
    attempts.map((a) => ({
      mode: a.mode,
      optional: a.sessionOptions.optionalFeatures,
    })),
    [
      { mode: 'immersive-ar', optional: ['local-floor', 'bounded-floor', 'unbounded'] },
      { mode: 'immersive-ar', optional: ['local-floor'] },
      { mode: 'immersive-ar', optional: [] },
      { mode: 'immersive-vr', optional: ['local-floor'] },
      { mode: 'immersive-vr', optional: [] },
    ]
  );
});

test('buildXRSessionAttempts skips immersive-vr when camera-access or depth-sensing is required', () => {
  const attempts = buildXRSessionAttempts(
    'immersive-ar',
    {
      requiredFeatures: ['depth-sensing'],
      optionalFeatures: ['local-floor'],
    },
    true
  );
  assert.equal(attempts.some((a) => a.mode === 'immersive-vr'), false);
});

test('requestResilientXRSession falls back to immersive-vr when immersive-ar fails with NotSupportedError', async () => {
  const calls: string[] = [];
  const fakeSession = { end: async () => {} } as unknown as XRSession;
  const xr: XRLike = {
    isSessionSupported: async (mode) => mode === 'immersive-vr',
    requestSession: async (mode, opts) => {
      calls.push(`${mode}:${(opts?.optionalFeatures ?? []).join(',')}`);
      if (mode === 'immersive-ar') {
        throw new DOMException(
          'The specified session configuration is not supported.',
          'NotSupportedError'
        );
      }
      return fakeSession;
    },
  };

  const result = await requestResilientXRSession(
    xr,
    'immersive-ar',
    { requiredFeatures: [], optionalFeatures: ['local-floor', 'bounded-floor', 'unbounded'] },
    true
  );

  assert.equal(result.status, 'session');
  if (result.status === 'session') {
    assert.equal(result.mode, 'immersive-vr');
    assert.equal(result.session, fakeSession);
  }
  assert.ok(calls.some((c) => c.startsWith('immersive-vr:')));
});

test('requestResilientXRSession returns unsupported cleanly when all XR modes reject', async () => {
  const xr: XRLike = {
    isSessionSupported: async () => false,
    requestSession: async () => {
      throw new DOMException(
        'The specified session configuration is not supported.',
        'NotSupportedError'
      );
    },
  };

  const result = await requestResilientXRSession(
    xr,
    'immersive-ar',
    { requiredFeatures: [], optionalFeatures: ['local-floor', 'bounded-floor', 'unbounded'] },
    true
  );

  assert.equal(result.status, 'unsupported');
});

test('installResilientWebXRSessionFallback launches simulator cleanly when immersive-ar fails', async () => {
  let simulatorStarted = false;
  let fallbackNotified = '';
  let sessionErrors = 0;

  class FakeSessionManager {
    disposed = false;
    xrModeSupported = true;
    currentSession = undefined;
    waitingForXRSession = false;
    mode: XRSessionMode = 'immersive-ar';
    sessionInit: XRSessionInit = {
      requiredFeatures: [],
      optionalFeatures: ['local-floor', 'bounded-floor', 'unbounded'],
    };
    sessionOptions: XRSessionInit = {
      requiredFeatures: [],
      optionalFeatures: ['local-floor', 'bounded-floor', 'unbounded'],
    };
    fallbackToVR = true;
    onSessionStartedInternal = async () => {};
    dispatchEvent(event: { type: string }) {
      if (event.type === 'sessionerror') sessionErrors += 1;
    }
    startSession() {
      throw new Error('Should be replaced by resilient fallback');
    }
  }

  installResilientWebXRSessionFallback({
    managerPrototype: FakeSessionManager.prototype as unknown as Record<PropertyKey, unknown>,
    getNavigatorXR: () => ({
      isSessionSupported: async (m) => m === 'immersive-ar',
      requestSession: async () => {
        throw new DOMException(
          'The specified session configuration is not supported.',
          'NotSupportedError'
        );
      },
    }),
    startSimulator: async () => {
      simulatorStarted = true;
    },
    onSimulatorFallback: (reason) => {
      fallbackNotified = reason;
    },
  });

  const manager = new FakeSessionManager();
  manager.startSession();
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(simulatorStarted, true);
  assert.equal(sessionErrors, 0);
  assert.equal(manager.waitingForXRSession, false);
  assert.match(fallbackNotified, /not supported/i);
});
