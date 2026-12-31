import test from 'node:test';
import assert from 'node:assert/strict';
import { SecuritySystemModule } from './SecuritySystemModule';
import { MemorySystemModule, type StorageLike } from './MemorySystemModule';
import { HistorySystemModule } from './HistorySystemModule';
import { TaskPlannerModule } from './TaskPlannerModule';
import { MobileControlModule } from './MobileControlModule';
import { LiveProgressModule } from './LiveProgressModule';
import { WebsiteBuilderModule } from './WebsiteBuilderModule';
import { TextToSpeechModule } from './TextToSpeechModule';
import { SpeechToTextModule } from './SpeechToTextModule';
import { primaryToolForIntent, resolveToolForIntent } from './AiAgentModule';

class MemoryStorageStub implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('SecuritySystemModule flags mobile control commands and persists permission toggles', () => {
  const storage = new MemoryStorageStub();
  const security = new SecuritySystemModule(storage);
  const sensitive = security.assessCommand('WhatsApp खोलो और पापा को कॉल करो');
  assert.equal(sensitive.level, 'sensitive');
  assert.equal(sensitive.requiresApproval, true);
  assert.equal(sensitive.targetApp, 'WhatsApp');

  const safe = security.assessCommand('भैया लाल पाल जी के लिए एक वेबसाइट बनाओ', 'build_website');
  assert.equal(safe.level, 'safe');
  assert.equal(safe.requiresApproval, false);

  security.setPolicy('camera', false);
  const reloaded = new SecuritySystemModule(storage);
  assert.equal(reloaded.getPolicies().camera, false);
  assert.ok(security.getActivityLogs().length >= 1);
});

test('MemorySystemModule supports seed identity, search, edit, JSON backup export & restore', () => {
  const storage = new MemoryStorageStub();
  const mem1 = new MemorySystemModule(storage);
  const initial = mem1.getAll();
  assert.ok(initial.some((m) => m.value.includes('Bhaiya Lal Pal')));
  assert.ok(initial.some((m) => m.value.includes('Bahar Ganj')));

  const added = mem1.remember('Morning Routine', '7 AM AI News', 'preference');
  assert.equal(mem1.search('morning').length, 1);

  const edited = mem1.updateById(added.id, '8 AM Tech Brief');
  assert.equal(edited?.value, '8 AM Tech Brief');

  const backupJson = mem1.exportJson();
  const mem2 = new MemorySystemModule(new MemoryStorageStub());
  const importedCount = mem2.importJson(backupJson);
  assert.equal(importedCount, 1);
  assert.ok(mem2.getAll().some((m) => m.value === '8 AM Tech Brief'));

  assert.equal(mem1.forget('mem-creator'), false);
  assert.equal(mem1.forget(added.id), true);
});

test('HistorySystemModule records commands, filters by status/query, exports JSON, and persists', () => {
  const storage = new MemoryStorageStub();
  const history = new HistorySystemModule(storage);
  const entry = history.record({
    command: 'Build portfolio website',
    intentType: 'build_website',
    status: 'pending',
    replyHi: 'काम चल रहा है',
    replyEn: 'Working',
  });
  history.record({
    command: 'Open WhatsApp',
    intentType: 'mobile_control',
    status: 'denied',
    replyHi: 'रोका गया',
    replyEn: 'Denied',
  });

  history.updateStatus(entry.id, 'completed', {
    deliverableSummary: 'Website: Bhaiya Lal Pal Portfolio',
  });

  assert.equal(history.filter('completed').length, 1);
  assert.equal(history.filter('denied').length, 1);
  assert.equal(history.filter('all', 'portfolio').length, 1);
  assert.ok(history.exportJson().includes('Bhaiya Lal Pal Portfolio'));
});

test('TaskPlannerModule decomposes website, android, search, and mobile_control goals', () => {
  const planner = new TaskPlannerModule();
  const webPlan = planner.buildDeterministicPlan('Portfolio site', 'build_website');
  assert.equal(webPlan.steps.length, 3);
  assert.equal(webPlan.steps[1].toolName, 'build_website');

  const mobilePlan = planner.buildDeterministicPlan('Open WhatsApp', 'mobile_control');
  assert.equal(mobilePlan.steps[0].requiresApproval, true);
  assert.equal(mobilePlan.steps[1].moduleName, 'Mobile Control Module');
});

test('TaskPlannerModule rethrows aborted signal instead of silently falling back', async () => {
  const planner = new TaskPlannerModule();
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(
    () => planner.createPlan('Stop immediately', 'chat', ctrl.signal),
    (err: unknown) => Boolean(err)
  );
});

test('MobileControlModule enforces approvedByUser check and records automation logs', () => {
  const mobile = new MobileControlModule();
  assert.throws(() => {
    mobile.execute({
      appTarget: 'WhatsApp',
      actionDescription: 'Open WhatsApp',
      approvedByUser: false,
    });
  }, /permission is required/i);

  const ok = mobile.execute({
    appTarget: 'WhatsApp',
    actionDescription: 'Open WhatsApp',
    approvedByUser: true,
  });
  assert.equal(ok.approvedByUser, true);
  assert.equal(ok.launchUrl, 'https://wa.me/');
  assert.equal(mobile.getLogs().length, 1);
});

test('WebsiteBuilderModule validates HTML deliverables', () => {
  const builder = new WebsiteBuilderModule();
  assert.equal(builder.validateHtml('<!doctype html><html><body><h1>Hello World Site</h1></body></html>').valid, true);
  assert.equal(builder.validateHtml('short').valid, false);
});

test('LiveProgressModule clamps percentages and notifies subscribers', () => {
  const progress = new LiveProgressModule();
  let latestPercent = -1;
  const unsub = progress.subscribe((s) => {
    latestPercent = s.percent;
  });
  progress.update({ active: true, percent: 145, statusEn: 'Executing' });
  assert.equal(latestPercent, 100);
  progress.update({ percent: -20 });
  assert.equal(latestPercent, 0);
  unsub();
});

test('TextToSpeechModule safely returns when disabled or stopped without hanging', async () => {
  const tts = new TextToSpeechModule();
  tts.enabled = false;
  await tts.speak('Hello Bhaiya Lal Pal');
  assert.equal(tts.isSpeaking, false);

  tts.enabled = true;
  tts.stop();
  assert.equal(tts.isSpeaking, false);
});

test('SpeechToTextModule reports friendly error cleanly when speech capture is unavailable', () => {
  const stt = new SpeechToTextModule();
  let errorCaptured = '';
  const started = stt.startDictation({
    onInterim: () => {},
    onFinal: () => {},
    onError: (msg) => {
      errorCaptured = msg;
    },
    onEnd: () => {},
  });
  assert.equal(started, false);
  assert.ok(errorCaptured.length > 0);
  assert.equal(stt.isListening, false);
});

test('resolveToolForIntent and primaryToolForIntent handle varied planner tool names and URL reader', () => {
  assert.equal(resolveToolForIntent('build_website', 'Website Builder'), 'build_website');
  assert.equal(resolveToolForIntent('build_website', 'generate_html', 'Website Builder Module'), 'build_website');
  assert.equal(resolveToolForIntent('build_android', 'Android App Builder'), 'build_android');
  assert.equal(resolveToolForIntent('web_search', 'Google Search'), 'web_search');
  assert.equal(resolveToolForIntent('url_read', 'read_url'), 'url_read');
  assert.equal(resolveToolForIntent('mobile_control', 'Open App', 'Mobile Control Module'), 'mobile_control');
  assert.equal(resolveToolForIntent('build_website', 'analyze_intent', 'Website Builder'), null);
  assert.equal(primaryToolForIntent('url_read'), 'url_read');
  assert.equal(primaryToolForIntent('build_website'), 'build_website');
  assert.equal(primaryToolForIntent('build_android'), 'build_android');
  assert.equal(primaryToolForIntent('web_search'), 'web_search');
  assert.equal(primaryToolForIntent('chat'), null);
});

test('fetchWithTimeout aborts cleanly on timeout and on already-aborted external signal', async () => {
  const { fetchWithTimeout } = await import('./fetchWithTimeout');
  const abortedCtrl = new AbortController();
  abortedCtrl.abort();
  await assert.rejects(
    () => fetchWithTimeout('http://127.0.0.1:9/never', { externalSignal: abortedCtrl.signal }),
    /cancelled/i
  );

  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })) as typeof fetch;
  try {
    await assert.rejects(
      () => fetchWithTimeout('http://127.0.0.1:9/slow', { timeoutMs: 25 }),
      /timed out/i
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SecuritySystemModule guards file deletion, purchases, email/messaging, and system settings', () => {
  const sec = new SecuritySystemModule(new MemoryStorageStub());
  const del = sec.assessCommand('Delete file notes.txt from phone');
  assert.equal(del.requiresApproval, true);
  assert.equal(del.targetApp, 'File Deletion');

  const buy = sec.assessCommand('Purchase subscription and pay with UPI');
  assert.equal(buy.requiresApproval, true);
  assert.equal(buy.targetApp, 'Purchase / Payment');

  const email = sec.assessCommand('Send email to team@example.com');
  assert.equal(email.requiresApproval, true);
  assert.equal(email.targetApp, 'Messages / Email');

  const settings = sec.assessCommand('Change setting for WiFi and Bluetooth');
  assert.equal(settings.requiresApproval, true);
  assert.equal(settings.targetApp, 'System Settings');
});

test('CodeAndErrorUtils explains technical errors in simple Hindi and catches JS/Kotlin errors', async () => {
  const { explainErrorInSimpleHindi, reviewWebsiteCode, reviewAndroidProject } = await import(
    './CodeAndErrorUtils'
  );

  const err429 = explainErrorInSimpleHindi('HTTP 429 quota exceeded');
  assert.ok(err429.titleHi.includes('सीमा'));

  const errCam = explainErrorInSimpleHindi('Camera access denied by user');
  assert.ok(errCam.titleHi.includes('कैमरा'));

  const validWeb = reviewWebsiteCode(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width"></head><body><h1>ZYVRA</h1><script>const x = 1 + 2;</script></body></html>'
  );
  assert.equal(validWeb.passed, true);

  const brokenWeb = reviewWebsiteCode(
    '<!doctype html><html><body><h1>Broken</h1><script>const broken = ;</script></body></html>'
  );
  assert.equal(brokenWeb.passed, false);
  assert.ok(brokenWeb.errors.some((e) => e.toLowerCase().includes('syntax error')));

  const paidWeb = reviewWebsiteCode(
    '<!doctype html><html><body><script src="https://maps.googleapis.com/maps/api/js"></script></body></html>'
  );
  assert.ok(paidWeb.requiredApisOrServices.some((s) => s.includes('Google Maps')));

  const validAndroid = reviewAndroidProject(
    [
      { path: 'app/src/main/java/com/zyvrax/MainActivity.kt', language: 'kotlin', content: '@Composable fun App() { Text("Hi") }' },
      { path: 'app/src/main/AndroidManifest.xml', language: 'xml', content: '<manifest/>' },
      { path: 'app/build.gradle.kts', language: 'kotlin', content: 'plugins {}' },
    ],
    'ZyvraTest'
  );
  assert.equal(validAndroid.passed, true);

  const brokenAndroid = reviewAndroidProject(
    [
      { path: 'app/src/main/java/com/zyvrax/MainActivity.kt', language: 'kotlin', content: '@Composable fun App() { Text("Hi")' },
      { path: 'app/src/main/AndroidManifest.xml', language: 'xml', content: '<manifest/>' },
    ],
    'ZyvraBroken'
  );
  assert.equal(brokenAndroid.passed, false);
});

test('ScreenShareModule supports user-authorized screenshot upload without background recording', async () => {
  const { ScreenShareModule } = await import('./ScreenShareModule');
  const scr = new ScreenShareModule();
  assert.equal(scr.captureScreenFrame(), null);

  scr.loadUploadedScreenshot('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'settings.png');
  assert.equal(scr.getState().active, false);
  assert.ok(scr.captureScreenFrame()?.startsWith('data:image/png'));

  scr.clearUploadedScreenshot();
  assert.equal(scr.captureScreenFrame(), null);
});

test('AvatarAnimationMath computes asymmetric blinks, breathing, expressions, and speech viseme targets', async () => {
  const {
    BlinkStateMachine,
    computeBreathingState,
    computeLipAnimationFromVisemes,
    computeExpressionTargets,
  } = await import('../xr/AvatarAnimationMath');
  const { ZERO_VISEME } = await import('xrblocks/addons/lipsync/BlendshapeReducer.js');

  const blinker = new BlinkStateMachine();
  assert.equal(blinker.update(0.1, false), 0);

  let maxBlink = 0;
  for (let i = 0; i < 240; i++) {
    maxBlink = Math.max(maxBlink, blinker.update(0.02, true));
  }
  assert.ok(maxBlink > 0.7, 'Expected blink cycle to trigger full lid closure within ~4.8s');

  const breathIdle = computeBreathingState(1.2, 'idle');
  const breathSpeak = computeBreathingState(1.2, 'speaking');
  assert.ok(breathIdle.chestExpand >= 0);
  assert.ok(Math.abs(breathSpeak.torsoSway) <= 0.02);

  const silentLip = computeLipAnimationFromVisemes(ZERO_VISEME, 'idle', 2.0, 0);
  assert.equal(silentLip.jawDrop, 0);
  assert.ok(silentLip.smileAmount > 0.35);

  const openLip = computeLipAnimationFromVisemes(
    { aa: 0.9, ee: 0.1, oo: 0.0, oh: 0.2, jawOpen: 0.85, consonant: 0.0 },
    'speaking',
    1.5,
    0
  );
  assert.ok(openLip.jawDrop > 0.7);
  assert.ok(openLip.mouthOpen > 0.6);

  const puckerLip = computeLipAnimationFromVisemes(
    { aa: 0.0, ee: 0.0, oo: 0.9, oh: 0.5, jawOpen: 0.3, consonant: 0.0 },
    'speaking',
    1.5,
    0
  );
  assert.ok(puckerLip.lipPucker > 0.7);

  const listenExpr = computeExpressionTargets('listening', 1.0, 0.4);
  const thinkExpr = computeExpressionTargets('thinking', 1.0, 0);
  assert.ok(listenExpr.headRoll > 0.05);
  assert.ok(thinkExpr.browFurrow > 0.3);
});

test('AudioVisemeAnalyzer emits ZERO_VISEME on silence and decays boundary pulses cleanly', async () => {
  const { AudioVisemeAnalyzer } = await import('./AudioVisemeAnalyzer');
  const analyzer = new AudioVisemeAnalyzer();

  analyzer.triggerBoundary(0.8);
  const active = analyzer.sampleAnalyser(null, 24000, 0.016, true);
  assert.ok(active.boundaryPulse > 0.5);
  assert.ok(active.rms > 0.25);

  const silent = analyzer.sampleAnalyser(null, 24000, 0.016, false);
  assert.equal(silent.rms, 0);
  assert.equal(silent.boundaryPulse, 0);
  assert.equal(silent.visemes.jawOpen, 0);
});

