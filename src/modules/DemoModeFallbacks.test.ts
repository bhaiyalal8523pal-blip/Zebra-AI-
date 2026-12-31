import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURE_API_KEY_CATALOG,
  classifyPromptIntent,
  demoBrainThink,
  demoBuildAndroid,
  demoBuildWebsite,
  demoCodeAssist,
  demoGenerateSvgArt,
  demoLiveVoiceReply,
  demoTaskPlan,
  demoWebSearch,
} from './DemoModeFallbacks';
import { reviewAndroidProject, reviewWebsiteCode } from './CodeAndErrorUtils';

test('FEATURE_API_KEY_CATALOG covers free, demo-key, and paid-tier transparency cleanly', () => {
  const tiers = new Set(FEATURE_API_KEY_CATALOG.map((item) => item.tier));
  assert.equal(tiers.has('free_local'), true);
  assert.equal(tiers.has('standard_key_demo'), true);
  assert.equal(tiers.has('paid_tier_demo'), true);
  assert.ok(FEATURE_API_KEY_CATALOG.length >= 10);
});

test('classifyPromptIntent and demoBrainThink recognize multilingual intents', () => {
  assert.equal(classifyPromptIntent('Make a responsive cafe website'), 'build_website');
  assert.equal(classifyPromptIntent('Build Kotlin Android app with Compose'), 'build_android');
  assert.equal(classifyPromptIntent('Create a cyber poster SVG'), 'media_studio');
  assert.equal(classifyPromptIntent('Read https://example.com/docs'), 'url_read');
  assert.equal(classifyPromptIntent('Open WhatsApp'), 'mobile_control');
  assert.equal(classifyPromptIntent('Yaad rakho mera favorite color cyan hai'), 'memory_save');

  const greet = demoBrainThink({ prompt: 'Namaste JEBRA AI, tumhe kisne banaya?', languageMode: 'hindi' });
  assert.equal(greet.demoMode, true);
  assert.match(greet.replyHindi, /भैया लाल पाल|JEBRA AI/);
});

test('demoBuildWebsite passes static HTML & JS verification and embeds uploaded image', () => {
  const site = demoBuildWebsite('Cafe portfolio landing page', 'portfolio', 'data:image/png;base64,AAAA');
  assert.equal(site.demoMode, true);
  assert.ok(site.htmlCode.includes('data:image/png;base64,AAAA'));
  const review = reviewWebsiteCode(site.htmlCode);
  assert.equal(review.passed, true, `Website review errors: ${review.errors.join(', ')}`);
});

test('demoBuildAndroid passes Kotlin & Jetpack Compose static verification', () => {
  const app = demoBuildAndroid('Smart Notes Tracker');
  assert.equal(app.demoMode, true);
  assert.ok(app.files.length >= 4);
  const review = reviewAndroidProject(app.files, app.appName);
  assert.equal(review.passed, true, `Android review errors: ${review.errors.join(', ')}`);
});

test('demoGenerateSvgArt, demoWebSearch, demoCodeAssist, demoTaskPlan, and demoLiveVoiceReply return clean outputs', () => {
  const svg = demoGenerateSvgArt('Neon JEBRA', 'cyber');
  assert.ok(svg.svgCode.startsWith('<svg'));
  assert.ok(svg.svgCode.includes('JEBRA AI'));

  const search = demoWebSearch('WebXR 3D gaming');
  assert.equal(search.citations.length, 2);

  const plan = demoTaskPlan('Build cafe site', 'build_website');
  assert.equal(plan.steps.length, 3);

  const codeRes = demoCodeAssist({
    fileName: 'bad.js',
    language: 'javascript',
    code: 'const x = ;',
    task: 'Check syntax',
  });
  assert.equal(codeRes.issues.length > 0, true);

  const voice = demoLiveVoiceReply('Namaste', 'hinglish');
  assert.match(voice, /Demo/i);
});
