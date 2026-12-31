import type { StorageLike } from '../modules/MemorySystemModule';
import type { OutfitId, OutfitOption } from '../types';

export const OUTFIT_STORAGE_KEY = 'zyvra_x_avatar_outfit_v1';
export const DEFAULT_OUTFIT_ID: OutfitId = 'casual_jeans_top';

export const OUTFIT_CATALOG: ReadonlyArray<OutfitOption> = [
  {
    id: 'casual_jeans_top',
    nameEn: 'Casual Jeans and Top',
    nameHi: 'कैज़ुअल जींस और टॉप',
    taglineEn: 'Soft rose-peach ribbed top with tailored indigo denim jeans',
    taglineHi: 'आरामदायक रिब्ड टॉप और इंडिगो डेनिम जींस',
    primaryHex: '#d97a7e',
    secondaryHex: '#274472',
    accentHex: '#c6935a',
    sleeveStyle: 'cap',
    keywords: ['casual', 'jeans and top', 'top and jeans', 'top', 't-shirt', 'कैज़ुअल', 'टॉप'],
  },
  {
    id: 'traditional_suit',
    nameEn: 'Traditional Suit',
    nameHi: 'ट्रेडिशनल सूट',
    taglineEn: 'Structured heritage maroon jacket suit with ivory blouse',
    taglineHi: 'पारंपरिक मैरून ब्लेज़र सूट और आइवरी ब्लाउज़',
    primaryHex: '#5c1d2e',
    secondaryHex: '#33121d',
    accentHex: '#d4af37',
    sleeveStyle: 'full',
    keywords: ['traditional suit', 'traditional', 'formal suit', 'ट्रेडिशनल', 'सूट'],
  },
  {
    id: 'kurti_jeans',
    nameEn: 'Kurti and Jeans',
    nameHi: 'कुर्ती और जींस',
    taglineEn: 'Embroidered emerald-teal flared kurti over denim jeans',
    taglineHi: 'कढ़ाईदार टील कुर्ती और डेनिम जींस',
    primaryHex: '#136f63',
    secondaryHex: '#274472',
    accentHex: '#e6b85c',
    sleeveStyle: 'three_quarter',
    keywords: ['kurti', 'kurti and jeans', 'कुर्ती'],
  },
  {
    id: 'shirt_trousers',
    nameEn: 'Shirt and Trousers',
    nameHi: 'शर्ट और ट्राउज़र',
    taglineEn: 'Crisp ivory button-down collared shirt with charcoal trousers',
    taglineHi: 'स्मार्ट कॉलर शर्ट और टेलर्ड ट्राउज़र',
    primaryHex: '#e8eef5',
    secondaryHex: '#222836',
    accentHex: '#8b5e3c',
    sleeveStyle: 'full',
    keywords: ['shirt', 'trousers', 'shirt and trousers', 'office', 'शर्ट', 'ट्राउज़र'],
  },
  {
    id: 'salwar_suit',
    nameEn: 'Salwar Suit',
    nameHi: 'सलवार सूट',
    taglineEn: 'Festive royal magenta-rose kameez with draped silk dupatta',
    taglineHi: 'ज़री बॉर्डर वाला सलवार सूट और सिल्क दुपट्टा',
    primaryHex: '#9c2257',
    secondaryHex: '#7c1843',
    accentHex: '#e9c46a',
    sleeveStyle: 'three_quarter',
    keywords: ['salwar', 'salwar suit', 'kameez', 'dupatta', 'सलवार', 'दुपट्टा'],
  },
  {
    id: 'jacket_jeans',
    nameEn: 'Jacket and Jeans',
    nameHi: 'जैकेट और जींस',
    taglineEn: 'Tailored plum-charcoal moto jacket over cream tee & jeans',
    taglineHi: 'स्टाइलिश ज़िप जैकेट, टी-शर्ट और जींस',
    primaryHex: '#32293e',
    secondaryHex: '#2b4776',
    accentHex: '#c8cdd6',
    sleeveStyle: 'full',
    keywords: ['jacket', 'jacket and jeans', 'blazer', 'जैकेट'],
  },
  {
    id: 'party_dress',
    nameEn: 'Elegant Party Dress',
    nameHi: 'पार्टी ड्रेस',
    taglineEn: 'Midnight sapphire satin evening dress with sculpted waist sash',
    taglineHi: 'सैफायर सैटिन पार्टी ड्रेस और गोल्ड बेल्ट',
    primaryHex: '#1c2b5e',
    secondaryHex: '#131d42',
    accentHex: '#e0bd70',
    sleeveStyle: 'sleeveless',
    keywords: ['party', 'dress', 'party dress', 'gown', 'evening', 'पार्टी', 'ड्रेस'],
  },
];

const OUTFIT_MAP = new Map<OutfitId, OutfitOption>(OUTFIT_CATALOG.map((o) => [o.id, o]));

export function isValidOutfitId(value: unknown): value is OutfitId {
  return typeof value === 'string' && OUTFIT_MAP.has(value as OutfitId);
}

export function getOutfitById(id: OutfitId): OutfitOption {
  return OUTFIT_MAP.get(id) ?? OUTFIT_CATALOG[0];
}

export function loadSavedOutfit(storage?: StorageLike): OutfitId {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return DEFAULT_OUTFIT_ID;
  try {
    const raw = store.getItem(OUTFIT_STORAGE_KEY);
    if (isValidOutfitId(raw)) return raw;
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_OUTFIT_ID;
}

export function saveOutfitPreference(id: OutfitId, storage?: StorageLike): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store || !isValidOutfitId(id)) return;
  try {
    store.setItem(OUTFIT_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Matches an optional outfit-switching voice/text command without intercepting unrelated requests.
 */
export function matchOutfitFromCommand(command: string): OutfitId | null {
  const text = command.trim().toLowerCase();
  const hasClothingVerb =
    /(wear|change|switch|outfit|dress|clothes|costume|kapde|pehno|पहनाओ|पहनो|ड्रेस|आउटफिट|कपड़े|बदलो)/i.test(
      text
    );
  if (!hasClothingVerb) return null;

  // Ordered from most specific phrases to broader matches
  if (/(salwar|सलवार|dupatta|दुपट्टा)/i.test(text)) return 'salwar_suit';
  if (/(kurti|कुर्ती)/i.test(text)) return 'kurti_jeans';
  if (/(party|gown|evening|पार्टी)/i.test(text)) return 'party_dress';
  if (/(traditional|पारंपरिक|ट्रेडिशनल)/i.test(text)) return 'traditional_suit';
  if (/(shirt|trouser|शर्ट|ट्राउज़र|ऑफिस)/i.test(text)) return 'shirt_trousers';
  if (/(jacket|जैकेट)/i.test(text)) return 'jacket_jeans';
  if (/(casual|jeans|top|कैज़ुअल|जींस|टॉप)/i.test(text)) return 'casual_jeans_top';
  return null;
}

/**
 * Generates crisp, self-contained SVG garment thumbnails for each of the 7 outfits.
 */
export function renderOutfitThumbnailSvg(id: OutfitId): string {
  const o = getOutfitById(id);
  const p = o.primaryHex;
  const s = o.secondaryHex;
  const a = o.accentHex;

  let garmentMarkup = '';
  switch (id) {
    case 'casual_jeans_top':
      garmentMarkup = `
        <path d="M24 22 L34 16 Q40 21 46 16 L56 22 L63 32 L54 35 L51 29 L51 51 L29 51 L29 29 L26 35 L17 32 Z" fill="${p}" stroke="#ffffff33" stroke-width="1.2"/>
        <rect x="29" y="51" width="22" height="4" fill="${a}"/>
        <path d="M29 55 L51 55 L53 76 L43 76 L40 62 L37 76 L27 76 Z" fill="${s}" stroke="#ffffff28" stroke-width="1"/>
        <line x1="40" y1="55" x2="40" y2="62" stroke="${a}" stroke-width="1"/>
      `;
      break;
    case 'traditional_suit':
      garmentMarkup = `
        <path d="M29 18 L40 29 L51 18 L51 53 L29 53 Z" fill="#f5f0ea"/>
        <path d="M22 20 L31 16 L40 34 L49 16 L58 20 L65 44 L57 46 L52 31 L52 57 L28 57 L28 31 L23 46 L15 44 Z" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <path d="M31 16 L38 33 L33 35 Z M49 16 L42 33 L47 35 Z" fill="#461322"/>
        <circle cx="40" cy="40" r="1.6" fill="${a}"/>
        <circle cx="40" cy="48" r="1.6" fill="${a}"/>
        <path d="M28 57 L52 57 L54 76 L26 76 Z" fill="${s}" stroke="${a}" stroke-width="0.9"/>
      `;
      break;
    case 'kurti_jeans':
      garmentMarkup = `
        <path d="M23 20 L34 15 Q40 22 46 15 L57 20 L63 40 L56 42 L51 29 L54 62 L26 62 L29 29 L24 42 L17 40 Z" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <path d="M37 17 L40 28 L43 17" fill="none" stroke="${a}" stroke-width="1.8"/>
        <rect x="27" y="57" width="26" height="3.5" fill="${a}" opacity="0.9"/>
        <path d="M28 62 L52 62 L53 76 L43 76 L40 67 L37 76 L27 76 Z" fill="${s}" stroke="#ffffff22" stroke-width="1"/>
      `;
      break;
    case 'shirt_trousers':
      garmentMarkup = `
        <path d="M22 20 L33 15 L40 20 L47 15 L58 20 L65 44 L57 46 L51 30 L51 50 L29 50 L29 30 L23 46 L15 44 Z" fill="${p}" stroke="#cbd5e1" stroke-width="1.1"/>
        <polygon points="33,15 40,21 35,23" fill="#ffffff" stroke="#94a3b8" stroke-width="0.7"/>
        <polygon points="47,15 40,21 45,23" fill="#ffffff" stroke="#94a3b8" stroke-width="0.7"/>
        <line x1="40" y1="21" x2="40" y2="50" stroke="#94a3b8" stroke-width="1"/>
        <rect x="29" y="50" width="22" height="3.5" fill="${a}"/>
        <path d="M29 53.5 L51 53.5 L53 76 L43 76 L40 61 L37 76 L27 76 Z" fill="${s}"/>
      `;
      break;
    case 'salwar_suit':
      garmentMarkup = `
        <path d="M24 20 L34 15 Q40 21 46 15 L56 20 L62 39 L55 41 L51 29 L53 60 L27 60 L29 29 L25 41 L18 39 Z" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <rect x="27.5" y="55.5" width="25" height="3" fill="${a}"/>
        <path d="M28 60 L52 60 L54 75 L43 75 L40 66 L37 75 L26 75 Z" fill="${s}"/>
        <path d="M27 17 C33 34, 46 46, 56 64 L50 67 C39 50, 27 36, 21 20 Z" fill="#d9467b" stroke="${a}" stroke-width="1"/>
      `;
      break;
    case 'jacket_jeans':
      garmentMarkup = `
        <path d="M31 18 L49 18 L49 52 L31 52 Z" fill="#f4efe9"/>
        <path d="M21 20 L32 16 L40 31 L48 16 L59 20 L66 45 L58 47 L52 30 L52 53 L28 53 L28 30 L22 47 L14 45 Z" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <line x1="40" y1="31" x2="40" y2="53" stroke="${a}" stroke-width="1.6"/>
        <path d="M28 53 L52 53 L53 76 L43 76 L40 62 L37 76 L27 76 Z" fill="${s}" stroke="#ffffff26" stroke-width="1"/>
      `;
      break;
    case 'party_dress':
      garmentMarkup = `
        <path d="M29 19 Q34 25 40 22 Q46 25 51 19 L54 34 L50 47 L61 75 L19 75 L30 47 L26 34 Z" fill="${p}" stroke="${a}" stroke-width="1.2"/>
        <rect x="29.5" y="45.5" width="21" height="3.5" rx="1.5" fill="${a}"/>
        <path d="M32 49 L26 74 M40 49 L40 75 M48 49 L54 74" stroke="#ffffff24" stroke-width="1"/>
      `;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 86" width="80" height="86" aria-hidden="true">
    <defs>
      <radialGradient id="bg-${id}" cx="50%" cy="40%" r="65%">
        <stop offset="0%" stop-color="#1d2142"/>
        <stop offset="100%" stop-color="#0b0d1c"/>
      </radialGradient>
    </defs>
    <rect x="2" y="2" width="76" height="82" rx="14" fill="url(#bg-${id})" stroke="#6366f144" stroke-width="1.5"/>
    ${garmentMarkup}
  </svg>`;
}

export function getOutfitThumbnailDataUrl(id: OutfitId): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(renderOutfitThumbnailSvg(id))}`;
}
