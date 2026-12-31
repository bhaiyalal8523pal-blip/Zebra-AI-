import test from 'node:test';
import assert from 'node:assert/strict';
import type { StorageLike } from './MemorySystemModule';
import { buildZipArchive, buildZipDataUrl, computeCrc32 } from '../utils/zipBuilder';
import { CodingWorkstationModule } from './CodingWorkstationModule';
import {
  MusicStudioModule,
  applyAudioProcessing,
  encodeWavPcm16,
  synthesizePatternSamples,
} from './MusicStudioModule';
import {
  LicenseAndControlModule,
  computeTrialDaysRemaining,
  validateSandboxLicenseKey,
} from './LicenseAndControlModule';
import {
  computeLocomotionPose,
  createInitialLocomotionState,
  lerpAngle,
  stepCharacterLocomotion,
} from '../xr/AvatarLocomotionMath';

class MemoryStorageStub implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('zipBuilder creates valid PKZIP archives with CRC32 headers', () => {
  const crc = computeCrc32(new TextEncoder().encode('123456789'));
  assert.equal(crc, 0xcbf43926);

  const bytes = buildZipArchive([
    { path: 'app/src/MainActivity.kt', content: 'fun main() = println("JEBRA AI")' },
    { path: 'README.txt', content: 'Android Jetpack Compose Export' },
  ]);
  // ZIP local header signature: 'P', 'K', 0x03, 0x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);

  const dataUrl = buildZipDataUrl([{ path: 'hello.txt', content: 'JEBRA' }]);
  assert.ok(dataUrl.startsWith('data:application/zip;base64,'));
});

test('CodingWorkstationModule supports multi-file CRUD, real error detection, and combined preview', () => {
  const ws = new CodingWorkstationModule();
  assert.ok(ws.getState().files.length >= 3);
  assert.equal(ws.getState().issues.length, 0);

  const badJs = ws.createFile('broken.js', 'const nope = ;');
  assert.ok(ws.getState().issues.some((i) => i.fileName === 'broken.js' && i.severity === 'error'));

  ws.updateFileContent(badJs.id, 'const ok = 42;');
  assert.equal(
    ws.getState().issues.some((i) => i.fileName === 'broken.js'),
    false
  );

  const badJson = ws.createFile('config.json', '{ bad json');
  assert.ok(ws.getState().issues.some((i) => i.fileName === 'config.json'));

  const previewHtml = ws.buildPreviewHtml();
  assert.ok(previewHtml.includes('<style>') && previewHtml.includes('<script>'));

  assert.equal(ws.deleteFile(badJson.id), true);
  assert.equal(ws.deleteFile(badJs.id), true);
});

test('MusicStudioModule encodes valid RIFF PCM16 WAV buffers and applies trim/gain filters', () => {
  const studio = new MusicStudioModule();
  const state = studio.getState();
  assert.equal(state.tracks.length, 5);

  const samples = synthesizePatternSamples(state.tracks, 120, 24000);
  assert.ok(samples.length > 20000);

  const trimmed = applyAudioProcessing(samples, 24000, {
    trimStartPct: 25,
    trimEndPct: 75,
    gain: 1.2,
    lowpassHz: 4000,
  });
  assert.ok(trimmed.length < samples.length);

  const wav = encodeWavPcm16(trimmed, 24000);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
  assert.equal(wav.byteLength, 44 + trimmed.length * 2);

  const exported = studio.exportWav(false);
  assert.ok(exported.fileName.endsWith('.wav'));
  assert.ok(exported.byteLength > 44);
  studio.dispose();
});

test('LicenseAndControlModule computes trial countdown, validates sandbox license keys, and persists profile', async () => {
  const now = Date.parse('2026-12-14T00:00:00.000Z');
  assert.equal(computeTrialDaysRemaining('2026-12-14T00:00:00.000Z', 7, now), 7);
  assert.equal(computeTrialDaysRemaining('2026-12-10T00:00:00.000Z', 7, now), 3);
  assert.equal(computeTrialDaysRemaining('2026-12-01T00:00:00.000Z', 7, now), 0);

  assert.equal(validateSandboxLicenseKey('invalid-key').valid, false);
  const validRes = validateSandboxLicenseKey('JEBRA-PRO-2026-VIP');
  assert.equal(validRes.valid, true);
  assert.ok(validRes.maskedKey.includes('****'));

  const storage = new MemoryStorageStub();
  const ctrl = new LicenseAndControlModule(storage);
  ctrl.updateProfile({ userName: 'Bhaiya Lal Pal', location: 'Bahar Ganj', roleTitle: 'Lead Builder' });
  ctrl.setRoomLighting('crimson_pulse', 1.25);
  ctrl.registerDownload({
    fileName: 'jebra-poster.png',
    category: 'image',
    mimeType: 'image/png',
    dataUrl: 'data:image/png;base64,AA==',
    sizeLabel: '12 KB',
  });

  const reloaded = new LicenseAndControlModule(storage);
  assert.equal(reloaded.getState().profile.location, 'Bahar Ganj');
  assert.equal(reloaded.getState().lightingPreset, 'crimson_pulse');
  assert.equal(ctrl.getState().downloads.length, 1);
});

test('AvatarLocomotionMath smoothly turns, walks toward targets, and bends legs naturally when seated/typing', () => {
  const turned = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
  assert.ok(Math.abs(Math.abs(turned) - Math.PI) < 0.15, 'lerpAngle should take shortest wrap around PI');

  const charState = createInitialLocomotionState(0, 0, 0);
  charState.targetX = 1.6;
  charState.targetZ = -1.2;
  charState.desiredPosture = 'typing';

  for (let i = 0; i < 20; i++) {
    stepCharacterLocomotion(charState, 0.03);
  }
  assert.equal(charState.isMoving, true);
  const walkPose = computeLocomotionPose(charState, 1.0);
  assert.ok(Math.abs(walkPose.leftHipPitch) > 0.01 || Math.abs(walkPose.rightHipPitch) > 0.01);

  for (let i = 0; i < 120; i++) {
    stepCharacterLocomotion(charState, 0.03);
  }
  assert.equal(charState.isMoving, false);
  assert.ok(Math.abs(charState.x - 1.6) < 0.01 && Math.abs(charState.z - -1.2) < 0.01);
  assert.ok(charState.seatedRatio > 0.85);
  assert.ok(charState.typingRatio > 0.85);

  const typePose = computeLocomotionPose(charState, 2.0);
  assert.ok(typePose.leftHipPitch < -1.0 && typePose.leftKneePitch > 1.0);
  assert.ok(typePose.leftShoulderPitch < -0.5 && typePose.rootYOffset < -0.2);
});
