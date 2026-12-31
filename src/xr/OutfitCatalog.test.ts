import test from 'node:test';
import assert from 'node:assert/strict';
import type { StorageLike } from '../modules/MemorySystemModule';
import {
  DEFAULT_OUTFIT_ID,
  OUTFIT_CATALOG,
  getOutfitById,
  getOutfitThumbnailDataUrl,
  isValidOutfitId,
  loadSavedOutfit,
  matchOutfitFromCommand,
  renderOutfitThumbnailSvg,
  saveOutfitPreference,
} from './OutfitCatalog';
import type { OutfitId } from '../types';

class MemoryStorageStub implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('OutfitCatalog provides all 7 required outfits with distinct IDs, Hindi/English names, and SVG thumbnails', () => {
  const expectedIds: OutfitId[] = [
    'casual_jeans_top',
    'traditional_suit',
    'kurti_jeans',
    'shirt_trousers',
    'salwar_suit',
    'jacket_jeans',
    'party_dress',
  ];

  assert.equal(OUTFIT_CATALOG.length, 7);
  const actualIds = OUTFIT_CATALOG.map((o) => o.id);
  for (const id of expectedIds) {
    assert.ok(actualIds.includes(id), `Missing outfit ${id}`);
    assert.equal(isValidOutfitId(id), true);
    const item = getOutfitById(id);
    assert.ok(item.nameEn.length > 0);
    assert.ok(item.nameHi.length > 0);

    const svg = renderOutfitThumbnailSvg(id);
    assert.ok(svg.startsWith('<svg') && svg.includes('</svg>'));
    assert.ok(getOutfitThumbnailDataUrl(id).startsWith('data:image/svg+xml'));
  }

  // Every thumbnail SVG should be distinct across the 7 outfits
  const uniqueSvgs = new Set(expectedIds.map((id) => renderOutfitThumbnailSvg(id)));
  assert.equal(uniqueSvgs.size, 7);
});

test('Outfit preference persists to StorageLike and falls back safely on invalid values', () => {
  const storage = new MemoryStorageStub();
  assert.equal(loadSavedOutfit(storage), DEFAULT_OUTFIT_ID);

  saveOutfitPreference('salwar_suit', storage);
  assert.equal(loadSavedOutfit(storage), 'salwar_suit');

  saveOutfitPreference('party_dress', storage);
  assert.equal(loadSavedOutfit(storage), 'party_dress');

  storage.setItem('zyvra_x_avatar_outfit_v1', 'nonexistent_outfit');
  assert.equal(loadSavedOutfit(storage), DEFAULT_OUTFIT_ID);
  assert.equal(isValidOutfitId('nonexistent_outfit'), false);
});

test('matchOutfitFromCommand recognizes Hindi/English outfit requests without catching unrelated prompts', () => {
  assert.equal(matchOutfitFromCommand('Salwar suit pehno'), 'salwar_suit');
  assert.equal(matchOutfitFromCommand('Wear party dress please'), 'party_dress');
  assert.equal(matchOutfitFromCommand('Change outfit to kurti and jeans'), 'kurti_jeans');
  assert.equal(matchOutfitFromCommand('Switch to shirt and trousers'), 'shirt_trousers');
  assert.equal(matchOutfitFromCommand('Wear traditional suit'), 'traditional_suit');
  assert.equal(matchOutfitFromCommand('Jacket and jeans pehno'), 'jacket_jeans');
  assert.equal(matchOutfitFromCommand('Wear casual jeans and top'), 'casual_jeans_top');

  // Unrelated command containing outfit-like words without clothing verbs should stay null
  assert.equal(matchOutfitFromCommand('Build a shopping website for dresses'), null);
});
