import { useVendorStockStore } from '../state/useVendorStockStore';
import {
  PRODUCE_CATALOG,
  CatalogProduceEntry,
  CatalogCategory,
} from '../data/produceCatalog';

/**
 * English + Hindi/Hinglish Produce & Daily Essentials Synonyms
 * Generated from the canonical Produce Catalog so stock matching and new-item
 * creation share one single source of truth.
 */
export const MULTILINGUAL_SYNONYMS: Record<string, string[]> = Object.fromEntries(
  PRODUCE_CATALOG.map((entry) => [entry.key, entry.synonyms])
);

// Flattened synonym index sorted longest-phrase-first so multi-word names
// ("shimla mirch", "patta gobhi", "sweet potato", "hara pyaz") always win over
// shorter substrings ("mirch", "gobhi", "potato", "pyaz").
const SORTED_CATALOG_SYNONYMS: Array<{ synonym: string; entry: CatalogProduceEntry }> =
  PRODUCE_CATALOG.flatMap((entry) =>
    entry.synonyms.map((synonym) => ({ synonym: synonym.toLowerCase(), entry }))
  ).sort((a, b) => b.synonym.length - a.synonym.length);

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

// Multi-word Hindi/English compound numbers (applied BEFORE single-word numbers)
const COMPOUND_NUMBER_PHRASES: Array<[RegExp, string]> = [
  [/(?:^|[\s,।])(?:five hundred|paanch sau|panch sau|पांच सौ|पाँच सौ)(?=[\s,।]|$)/gi, ' 500'],
  [/(?:^|[\s,।])(?:four hundred|char sau|चार सौ)(?=[\s,।]|$)/gi, ' 400'],
  [/(?:^|[\s,।])(?:three hundred|teen sau|तीन सौ)(?=[\s,।]|$)/gi, ' 300'],
  [/(?:^|[\s,।])(?:two fifty|dhai sau|dhaai sau|ढाई सौ)(?=[\s,।]|$)/gi, ' 250'],
  [/(?:^|[\s,।])(?:two hundred|do sau|दो सौ)(?=[\s,।]|$)/gi, ' 200'],
  [/(?:^|[\s,।])(?:one fifty|dedh sau|derh sau|डेढ़ सौ)(?=[\s,।]|$)/gi, ' 150'],
  [/(?:^|[\s,।])(?:one hundred|ek sau|एक सौ)(?=[\s,।]|$)/gi, ' 100'],
];

// Token-exact English + Hindi/Hinglish single number words.
// NOTE: "do" (Hindi for 2 AND "kar do / daal do") is handled contextually below
// so "add kar do" never turns into "add kar 2"!
const SPOKEN_NUMBER_WORDS: Record<string, string> = {
  // Devanagari Hindi
  'सौ': '100',
  'नब्बे': '90',
  'अस्सी': '80',
  'सत्तर': '70',
  'साठ': '60',
  'पचास': '50',
  'पैंतालीस': '45',
  'चालीस': '40',
  'पैंतीस': '35',
  'तीस': '30',
  'पच्चीस': '25',
  'बीस': '20',
  'उन्नीस': '19',
  'अठारह': '18',
  'सत्रह': '17',
  'सोलह': '16',
  'पंद्रह': '15',
  'चौदह': '14',
  'तेरह': '13',
  'बारह': '12',
  'ग्यारह': '11',
  'दस': '10',
  'नौ': '9',
  'आठ': '8',
  'सात': '7',
  'छः': '6',
  'छह': '6',
  'पाँच': '5',
  'पांच': '5',
  'चार': '4',
  'तीन': '3',
  'दो': '2',
  'एक': '1',
  // Hinglish
  sau: '100',
  nabbe: '90',
  assi: '80',
  sattar: '70',
  saath: '60',
  pachas: '50',
  pachaas: '50',
  paitalis: '45',
  paintalis: '45',
  chalis: '40',
  chaalis: '40',
  paitis: '35',
  paintis: '35',
  tees: '30',
  tis: '30',
  pachis: '25',
  pachchis: '25',
  bees: '20',
  bis: '20',
  unnis: '19',
  atharah: '18',
  satrah: '17',
  solah: '16',
  pandrah: '15',
  pandra: '15',
  chaudah: '14',
  terah: '13',
  barah: '12',
  gyarah: '11',
  das: '10',
  nau: '9',
  aath: '8',
  ath: '8',
  saat: '7',
  sat: '7',
  chhe: '6',
  chhah: '6',
  che: '6',
  paanch: '5',
  panch: '5',
  char: '4',
  chaar: '4',
  teen: '3',
  ek: '1',
  // English
  hundred: '100',
  ninety: '90',
  eighty: '80',
  seventy: '70',
  sixty: '60',
  fifty: '50',
  forty: '40',
  thirty: '30',
  twenty: '20',
  nineteen: '19',
  eighteen: '18',
  seventeen: '17',
  sixteen: '16',
  fifteen: '15',
  fourteen: '14',
  thirteen: '13',
  twelve: '12',
  eleven: '11',
  ten: '10',
  nine: '9',
  eight: '8',
  seven: '7',
  six: '6',
  five: '5',
  four: '4',
  three: '3',
  two: '2',
  one: '1',
};

const DEV_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', च: 'ch', छ: 'chh',
  ज: 'j', झ: 'jh', ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's', ह: 'h',
  ड़: 'd', ढ़: 'dh', क़: 'q', ख़: 'kh', ग़: 'g', ज़: 'z', फ़: 'f',
};

const DEV_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
};

const DEV_MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h',
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function transliterateDevanagariWord(word: string): string {
  const chars = Array.from(word.trim());
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (DEV_VOWELS[ch]) {
      out += DEV_VOWELS[ch];
    } else if (DEV_CONSONANTS[ch]) {
      const next = chars[i + 1];
      if (next === '्') {
        out += DEV_CONSONANTS[ch];
        i++;
      } else if (next && DEV_MATRAS[next]) {
        out += DEV_CONSONANTS[ch] + DEV_MATRAS[next];
        i++;
      } else {
        out += DEV_CONSONANTS[ch] + (i === chars.length - 1 ? '' : 'a');
      }
    } else if (DEV_MATRAS[ch]) {
      out += DEV_MATRAS[ch];
    } else {
      out += ch;
    }
  }
  return out.replace(/a+/g, 'a');
}

/**
 * Word-boundary safe phrase check so short tokens like "aam" never match "daam",
 * "alu" never matches "chalu", and "sev" never matches "seven".
 */
function containsPhrase(text: string, phrase: string): boolean {
  const p = phrase.trim().toLowerCase();
  if (!p) return false;
  if (/^[a-z0-9\s.&'-]+$/i.test(p)) {
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(p)}(?:[^a-z0-9]|$)`, 'i');
    return re.test(text);
  }
  const re = new RegExp(`(?:^|[\\s,।?!₹\\-/])${escapeRegExp(p)}(?:[\\s,।?!₹\\-/]|$)`, 'i');
  return re.test(text);
}

function hasAnyPhrase(text: string, phrases: string[]): boolean {
  return phrases.some((p) => containsPhrase(text, p));
}

function normalizeTranscript(raw: string): string {
  let text = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);

  // 1. Multi-word compound numbers ("do sau" -> "200", "dhai sau" -> "250")
  for (const [pattern, replacement] of COMPOUND_NUMBER_PHRASES) {
    text = text.replace(pattern, replacement);
  }

  // 2. Context-aware Hinglish "do" -> "2" ONLY when immediately followed by a quantity/price unit
  //    and NOT preceded by a Hindi verb ("kar do", "daal do", "band kar do").
  text = text.replace(
    /(^|[\s,।])do(?=\s+(?:kg|kilo|kilos|g|gm|gms|gram|grams|doz|dozen|darjan|pc|pcs|piece|pieces|packet|packets|pkt|pkts|l|litre|litres|liter|ml|rupay\w*|rupee\w*|rs|₹)\b)/gi,
    '$12'
  );

  // 3. Token-exact single number words
  text = text
    .split(/(\s+)/)
    .map((tok) => {
      const cleanTok = tok.replace(/^[.,?!।₹]+|[.,?!।₹]+$/g, '');
      const mapped = SPOKEN_NUMBER_WORDS[cleanTok];
      return mapped ? tok.replace(cleanTok, mapped) : tok;
    })
    .join('');

  return text.replace(/\s+/g, ' ').trim();
}

export function isUnitBasedItem(unitStr: string = ''): boolean {
  const u = unitStr.toLowerCase().trim();
  return (
    u.includes('dozen') ||
    u.includes('doz') ||
    u.includes('pc') ||
    u.includes('piece') ||
    u.includes('ml') ||
    /\b\d*\s*l\b/.test(u) ||
    u.endsWith(' l')
  );
}

export function formatStockQuantityLabel(kg: number, grams: number, unitStr: string = '1 kg'): string {
  if (isUnitBasedItem(unitStr)) {
    const u = unitStr.toLowerCase();
    const label = u.includes('dozen') || u.includes('doz')
      ? 'doz'
      : u.includes('pc') || u.includes('piece')
      ? 'pcs'
      : 'packs';
    return `${kg} ${label}`;
  }
  if (kg <= 0 && grams <= 0) return '0 kg';
  if (kg > 0 && grams > 0) return `${kg} kg ${grams} g`;
  if (kg > 0) return `${kg} kg`;
  return `${grams} g`;
}

export interface NewItemVoiceDraft {
  nameEn: string;
  nameHi: string;
  category: CatalogCategory;
  unit: string;
  suggestedPriceRupees: number;
  photoUrl?: string;
  stockKg: number;
  stockGrams: number;
  isCustomName?: boolean;
}

export interface ParsedVendorCommand {
  rawTranscript: string;
  action:
    | 'ADD_STOCK'
    | 'SUBTRACT_STOCK'
    | 'SET_OUT_OF_STOCK'
    | 'SET_IN_STOCK'
    | 'UPDATE_PRICE'
    | 'CREATE_NEW_ITEM'
    | 'ITEM_NOT_IN_STOCK'
    | 'STORE_TOGGLE'
    | 'EARNINGS_CHECK'
    | 'ORDER_ACCEPT'
    | 'ORDER_PACKED'
    | 'UNKNOWN';
  targetProduce?: string;
  matchedStockId?: string;
  matchedItemNameEn?: string;
  matchedItemUnit?: string;
  deltaKg: number;
  deltaGrams: number;
  newPriceRupees?: number;
  newItemDraft?: NewItemVoiceDraft;
  targetStoreOpen?: boolean;
  orderCodeRequested?: string;
  isHighImpact: boolean;
  confirmationPromptHi?: string;
  confirmationPromptEn?: string;
  userFeedbackHi: string;
  userFeedbackEn: string;
}

const PRICE_TRIGGER_PHRASES = [
  'rate',
  'bhav',
  'bhaav',
  'price',
  'daam',
  'dam',
  'rupay',
  'rupaye',
  'rupee',
  'rupees',
  'rs',
  '₹',
  'रेट',
  'भाव',
  'दाम',
  'कीमत',
  'रुपये',
  'रुपए',
  'रुपया',
];

const ADD_ACTION_PHRASES = [
  'add',
  'add kar',
  'add karo',
  'add kardo',
  'add kar do',
  'daal',
  'daal do',
  'daaldo',
  'dal do',
  'daldo',
  'badha',
  'badha do',
  'rakh',
  'rakh do',
  'laga',
  'laga do',
  'jod',
  'jod do',
  'jodo',
  'chadha',
  'chadha do',
  'bhar do',
  'refill',
  'restock',
  'stock add',
  'ऐड',
  'डाल',
  'डाल दो',
  'बढ़ा',
  'रख',
  'रख दो',
  'लगा',
  'लगा दो',
  'जोड़',
  'जोड़ दो',
  'चढ़ा',
];

const SUBTRACT_ACTION_PHRASES = [
  'kam kar',
  'kam karo',
  'kam kardo',
  'kam kar do',
  'kam kr',
  'ghata',
  'ghata do',
  'minus',
  'deduct',
  'reduce',
  'remove',
  'nikal',
  'nikal do',
  'nikalo',
  'hata',
  'hata do',
  'bik gaya',
  'bech diya',
  'sold',
  'कम कर',
  'कम करो',
  'घटा',
  'माइनस',
  'निकाल',
  'हटा',
  'बिक गया',
  'बेच दिया',
];

const OUT_OF_STOCK_PHRASES = [
  'khatam',
  'khatm',
  'out of stock',
  'nahi hai',
  'nahin hai',
  'stock nahi',
  'stock khatam',
  'khalas',
  'over',
  'finished',
  'खत्म',
  'खतम',
  'समाप्त',
  'स्टॉक खत्म',
  'नहीं है',
  'आउट ऑफ स्टॉक',
];

const IN_STOCK_PHRASES = [
  'in stock',
  'wapas aa gaya',
  'aa gaya',
  'stock me hai',
  'stock mein',
  'available',
  'स्टॉक में',
  'वापस आ गया',
  'आ गया',
  'इन स्टॉक',
];

function stripPriceSegments(text: string): string {
  return text
    .replace(/₹\s*\d+(?:\.\d+)?/g, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:rupay\w*|rupee\w*|rs\.?|₹|रुपये|रुपए|रुपया)\b/gi, ' ')
    .replace(/(?:\brate\b|\bbhav\b|\bbhaav\b|\bprice\b|\bdaam\b|रेट|भाव|दाम|कीमत)\D{0,16}\d+(?:\.\d+)?/gi, ' ');
}

function stripQuantitySegments(text: string): string {
  return text.replace(
    /\d+(?:\.\d+)?\s*(?:kg|kilo|kilos|g|gm|gms|gram|grams|pc|pcs|piece|pieces|packet|packets|pkt|pkts|doz|dozen|darjan|l|litre|litres|liter|ml|किलो|ग्राम|पैकेट|पीस|दर्जन|लीटर)/gi,
    ' '
  );
}

/**
 * Parse colloquial English & Hindi/Hinglish quantities
 * (e.g. "paav kilo", "aadha kilo", "half kg", "dedh kilo", "2 dozen", "20 kilo", "500 gram").
 */
export function parseColloquialQuantity(
  text: string,
  itemUnit: string = ''
): { kg: number; grams: number; hasExplicitQuantity: boolean; spokenUnitHint?: string } {
  const t = normalizeTranscript(text);
  const unitIsDozen = itemUnit.toLowerCase().includes('dozen') || itemUnit.toLowerCase().includes('doz');

  // 1. Explicit numeric dozen ("2 dozen", "3 darjan", "2 दर्जन")
  const numDozenMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:doz|dozen|darjan|दर्जन)/i);
  if (numDozenMatch) {
    const numDoz = parseFloat(numDozenMatch[1]);
    return {
      kg: Math.max(1, Math.round(unitIsDozen ? numDoz : numDoz * 12)),
      grams: 0,
      hasExplicitQuantity: true,
      spokenUnitHint: '1 dozen',
    };
  }

  // 2. Vernacular English & Hindi Fractions
  if (hasAnyPhrase(t, ['paav', 'pauwa', 'pao', 'quarter kg', 'quarter kilo', 'पाव किलो', 'पाव'])) {
    return { kg: 0, grams: 250, hasExplicitQuantity: true };
  }
  if (hasAnyPhrase(t, ['aadha darjan', 'adha darjan', 'aadha dozen', 'adha dozen', 'half dozen', 'आधा दर्जन'])) {
    return { kg: unitIsDozen ? 1 : 6, grams: 0, hasExplicitQuantity: true, spokenUnitHint: '1 pc' };
  }
  if (hasAnyPhrase(t, ['aadha kilo', 'adha kilo', 'aadha kg', 'adha kg', 'half kg', 'half kilo', 'आधा किलो'])) {
    return { kg: 0, grams: 500, hasExplicitQuantity: true };
  }
  if (hasAnyPhrase(t, ['pawn kilo', 'paun kilo', 'पौन किलो'])) {
    return { kg: 0, grams: 750, hasExplicitQuantity: true };
  }
  if (hasAnyPhrase(t, ['sawa kilo', 'sava kilo', 'सवा किलो'])) {
    return { kg: 1, grams: 250, hasExplicitQuantity: true };
  }
  if (hasAnyPhrase(t, ['derh kilo', 'dedh kilo', 'der kilo', 'डेढ़ किलो'])) {
    return { kg: 1, grams: 500, hasExplicitQuantity: true };
  }
  if (hasAnyPhrase(t, ['dhaai kilo', 'dhaye kilo', 'dhai kilo', 'ढाई किलो'])) {
    return { kg: 2, grams: 500, hasExplicitQuantity: true };
  }
  if (hasAnyPhrase(t, ['1 darjan', 'ek darjan', 'darjan', 'dozen', 'दर्जन'])) {
    return { kg: unitIsDozen ? 1 : 12, grams: 0, hasExplicitQuantity: true, spokenUnitHint: '1 dozen' };
  }

  // 3. Standard number + unit pattern (English + Hindi)
  const numUnitRegex =
    /(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|g|gm|gms|gram|grams|pc|pcs|piece|pieces|packet|packets|pkt|pkts|l|litre|litres|liter|ml|किलो|ग्राम|पैकेट|पीस|लीटर)/i;
  const match = t.match(numUnitRegex);
  if (match) {
    const val = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    if (unit === 'ग्राम' || (unit.startsWith('g') && !unit.startsWith('k'))) {
      const kg = Math.floor(val / 1000);
      const grams = Math.round(val % 1000);
      return { kg, grams, hasExplicitQuantity: true };
    }

    const spokenUnitHint =
      unit === 'pc' || unit === 'pcs' || unit === 'piece' || unit === 'pieces' || unit === 'पीस'
        ? '1 pc'
        : unit === 'l' || unit === 'litre' || unit === 'litres' || unit === 'liter' || unit === 'लीटर'
        ? '1 L'
        : unit === 'ml'
        ? '500 ml'
        : undefined;

    const kg = Math.floor(val);
    const grams = Math.round((val - kg) * 1000);
    return { kg, grams, hasExplicitQuantity: true, spokenUnitHint };
  }

  // 4. Lone number fallback ONLY after stripping price expressions (so "rate 40" never becomes 40 kg!)
  const withoutPrices = stripPriceSegments(t);
  const loneNum = withoutPrices.match(/\b(\d+(?:\.\d+)?)\b/);
  if (loneNum) {
    const val = parseFloat(loneNum[1]);
    const kg = Math.floor(val);
    const grams = Math.round((val - kg) * 1000);
    if (kg > 0 || grams > 0) {
      return { kg, grams, hasExplicitQuantity: true };
    }
  }

  // Default step when vendor did not specify a quantity
  return { kg: 10, grams: 0, hasExplicitQuantity: false };
}

/**
 * Extracts explicit target price (in ₹) without grabbing leading weight/quantity numbers.
 */
function extractTargetPriceRupees(text: string): number | null {
  const hasPriceWord =
    text.includes('₹') || hasAnyPhrase(text, PRICE_TRIGGER_PHRASES);
  if (!hasPriceWord) return null;

  const patterns: RegExp[] = [
    /₹\s*(\d+)/,
    /(\d+)\s*(?:rupay\w*|rupee\w*|rs\.?|₹|रुपये|रुपए|रुपया)/i,
    /(?:\brate\b|\bbhav\b|\bbhaav\b|\bprice\b|\bdaam\b|रेट|भाव|दाम|कीमत)\D{0,18}(\d+)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }

  const cleaned = stripQuantitySegments(text);
  const allNums = cleaned.match(/\d+/g);
  if (allNums && allNums.length > 0) {
    const lastVal = parseInt(allNums[allNums.length - 1], 10);
    if (Number.isFinite(lastVal) && lastVal > 0) return lastVal;
  }
  return null;
}

/**
 * Extracts a bare follow-up price reply when the voice modal is already asking
 * the vendor for a new item's price (e.g. "30", "30 rupaye", "tees rupaye kilo").
 */
export function extractFollowUpPriceRupees(rawTranscript: string): number | null {
  const t = normalizeTranscript(rawTranscript);
  // If the vendor spoke a different produce item or store/order command, treat it as a fresh command instead.
  if (matchCatalogProduce(t) || matchProduceItem(t)) return null;
  if (
    hasAnyPhrase(t, [
      'dukan', 'dukaan', 'store', 'shop', 'order', 'kamai', 'earning',
      'दुकान', 'ऑर्डर', 'कमाई',
    ])
  ) {
    return null;
  }

  const explicitPrice = extractTargetPriceRupees(t);
  if (explicitPrice) return explicitPrice;

  // Bare number reply like "30" or "35 per kg"
  const cleanNum = t.match(/\b(\d{1,4})\b/);
  if (cleanNum?.[1]) {
    const val = parseInt(cleanNum[1], 10);
    if (Number.isFinite(val) && val > 0 && val <= 5000) return val;
  }
  return null;
}

function buildSearchSpace(normalizedText: string): string {
  const devTokens = normalizedText
    .split(/[\s,।?!₹\-/]+/)
    .filter((w) => /[\u0900-\u097F]/.test(w))
    .map(transliterateDevanagariWord);
  return `${normalizedText} ${devTokens.join(' ')}`.trim();
}

/**
 * Match spoken English/Hindi/Hinglish text to the canonical Produce Catalog
 * (works even when the vendor currently has 0 items in stock).
 */
export function matchCatalogProduce(text: string): CatalogProduceEntry | null {
  const t = normalizeTranscript(text);
  const searchSpace = buildSearchSpace(t);

  for (const { synonym, entry } of SORTED_CATALOG_SYNONYMS) {
    if (containsPhrase(searchSpace, synonym)) {
      return entry;
    }
  }
  return null;
}

/**
 * Match spoken text (English, Hinglish, or Devanagari Hindi) to an active item in the vendor's shop.
 */
export function matchProduceItem(text: string) {
  const t = normalizeTranscript(text);
  const currentStock = useVendorStockStore.getState().items;
  if (!currentStock || currentStock.length === 0) {
    return null;
  }

  const searchSpace = buildSearchSpace(t);

  // 1. Canonical longest-phrase-first catalog match mapped to vendor's inventory
  for (const { synonym, entry } of SORTED_CATALOG_SYNONYMS) {
    if (containsPhrase(searchSpace, synonym)) {
      const found = currentStock.find((item) => {
        const en = item.nameEn.toLowerCase();
        const hi = (item.nameHi || '').toLowerCase();
        return (
          containsPhrase(en, entry.nameEn.toLowerCase()) ||
          entry.synonyms.some(
            (s) => containsPhrase(en, s) || (hi && containsPhrase(hi, s))
          )
        );
      });
      if (found) {
        return { item: found, canonicalKey: entry.key, catalogEntry: entry };
      }
      // Catalog matched a specific known vegetable (e.g. "Potato") that isn't in shop yet —
      // don't accidentally fuzzy-match an unrelated stock item!
      return null;
    }
  }

  // 2. Direct nameEn / nameHi match for any custom SKU already in the shop
  const stopWords = new Set([
    'add', 'karo', 'kardo', 'kar', 'kr', 'do', 'de', 'daal', 'dal', 'badha',
    'rakh', 'laga', 'jod', 'kam', 'ghata', 'minus', 'deduct', 'nikal', 'nikalo',
    'hata', 'rate', 'bhav', 'bhaav', 'price', 'daam', 'rupay', 'rupaye', 'rupee',
    'rupees', 'rs', 'kg', 'kilo', 'kilos', 'gram', 'grams', 'gm', 'packet',
    'dozen', 'darjan', 'piece', 'out', 'stock', 'khatam', 'in', 'hai', 'ka',
    'ki', 'ke', 'ko', 'me', 'mein', 'the', 'fresh', 'desi', 'please', 'bhai',
    'करो', 'कर', 'दो', 'ऐड', 'डाल', 'रख', 'लगा', 'जोड़', 'किलो', 'ग्राम',
    'रुपये', 'भाव', 'रेट', 'दाम', 'कम', 'खत्म', 'का', 'की', 'के', 'में',
  ]);
  const spokenTokens = searchSpace
    .split(/[\s,।?!₹\-/]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !stopWords.has(w));

  for (const item of currentStock) {
    const en = item.nameEn.toLowerCase();
    const hi = (item.nameHi || '').toLowerCase();
    if (containsPhrase(searchSpace, en) || (hi && containsPhrase(searchSpace, hi))) {
      return { item, canonicalKey: item.nameEn };
    }
    const itemWords = en.split(/[\s/,&-]+/).filter((w) => w.length >= 3);
    if (
      itemWords.some((iw) =>
        spokenTokens.some((st) => st === iw || (st.length >= 4 && iw.includes(st)))
      )
    ) {
      return { item, canonicalKey: item.nameEn };
    }
  }

  return null;
}

/**
 * Fallback noun extractor for custom regional sabzis/items not yet in PRODUCE_CATALOG
 * (e.g. "10 kilo singhada add kar do" -> "Singhada").
 */
function extractCustomProduceName(rawTranscript: string): string | null {
  let cleaned = normalizeTranscript(rawTranscript);
  cleaned = stripPriceSegments(cleaned);
  cleaned = stripQuantitySegments(cleaned);

  const fillerWords = new Set([
    'add', 'karo', 'kardo', 'kar', 'kr', 'do', 'de', 'diya', 'daal', 'dal',
    'daaldo', 'daldo', 'badha', 'rakh', 'laga', 'jod', 'jodo', 'chadha', 'bhar',
    'refill', 'restock', 'new', 'naya', 'nayi', 'item', 'product', 'sabzi', 'sabji',
    'rate', 'bhav', 'bhaav', 'price', 'daam', 'rupay', 'rupaye', 'rupee', 'rupees',
    'rs', 'per', 'prati', 'kg', 'kilo', 'kilos', 'gram', 'grams', 'gm', 'gms',
    'pc', 'pcs', 'piece', 'pieces', 'packet', 'packets', 'pkt', 'dozen', 'doz',
    'darjan', 'litre', 'liter', 'ml', 'paav', 'pao', 'aadha', 'adha', 'half',
    'dedh', 'derh', 'dhai', 'dhaai', 'sawa', 'sava', 'paun', 'stock', 'in', 'me',
    'mein', 'shop', 'dukan', 'dukaan', 'store', 'ka', 'ki', 'ke', 'ko', 'se', 'par',
    'hai', 'ho', 'gaya', 'gayi', 'please', 'pls', 'bhai', 'ji', 'mera', 'meri',
    'mere', 'aaj', 'abhi', 'set', 'update', 'change', 'make', 'to', 'at', 'of',
    'the', 'a', 'an', 'and', 'aur', 'or',
    'ऐड', 'करो', 'कर', 'दो', 'डाल', 'रख', 'लगा', 'जोड़', 'बढ़ा', 'नया', 'नई',
    'दुकान', 'स्टॉक', 'में', 'का', 'की', 'के', 'को', 'से', 'पर', 'है', 'हो', 'गया',
    'किलो', 'ग्राम', 'दर्जन', 'पीस', 'पैकेट', 'लीटर', 'रुपये', 'रुपए', 'रुपया',
    'रेट', 'भाव', 'दाम', 'कीमत', 'आधा', 'पाव', 'डेढ़', 'ढाई', 'सवा',
  ]);

  const remaining = cleaned
    .split(/[\s,।?!₹\-/]+/)
    .map((w) => w.replace(/[^a-z\u0900-\u097F]/gi, ''))
    .filter((w) => w.length >= 3 && !fillerWords.has(w));

  if (remaining.length === 0 || remaining.length > 3) return null;

  return remaining
    .map((w) => (/[a-z]/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/**
 * Main English + Hindi/Hinglish Vendor Voice Command Parser
 */
export function parseVendorVoiceCommand(transcript: string): ParsedVendorCommand {
  const raw = (transcript || '').trim();
  const t = normalizeTranscript(raw);

  // Pre-check whether a produce item is mentioned so bare "band karo" never closes shop by mistake
  const matchedInShop = matchProduceItem(t);
  const matchedInCatalog = matchedInShop?.catalogEntry ?? matchCatalogProduce(t);
  const mentionsProduce = Boolean(matchedInShop || matchedInCatalog);

  // 1. STORE CLOSE / OPEN
  const explicitStoreClose = hasAnyPhrase(t, [
    'dukan band',
    'dukaan band',
    'store close',
    'store band',
    'shop close',
    'shop band',
    'close store',
    'close shop',
    'offline karo',
    'offline kar do',
    'दुकान बंद',
    'स्टोर बंद',
    'शॉप बंद',
    'ऑफलाइन कर',
  ]);
  const bareStoreClose =
    !mentionsProduce && hasAnyPhrase(t, ['band karo', 'band kar do', 'band kardo', 'बंद कर', 'बंद करो']);

  if (explicitStoreClose || bareStoreClose) {
    return {
      rawTranscript: raw,
      action: 'STORE_TOGGLE',
      targetStoreOpen: false,
      deltaKg: 0,
      deltaGrams: 0,
      isHighImpact: true,
      confirmationPromptHi: 'दुकान बंद करें? नए ऑनलाइन ऑर्डर आना बंद हो जाएंगे।',
      confirmationPromptEn: 'Close shop? Incoming online orders will stop.',
      userFeedbackHi: 'दुकान बंद कर दी गई है (नए ऑर्डर आना बंद हो गए हैं)।',
      userFeedbackEn: 'Store has been marked Closed (Incoming orders stopped).',
    };
  }

  const explicitStoreOpen = hasAnyPhrase(t, [
    'dukan khol',
    'dukaan khol',
    'dukan chalu',
    'dukaan chalu',
    'store open',
    'store chalu',
    'shop open',
    'shop chalu',
    'open store',
    'open shop',
    'online karo',
    'online kar do',
    'दुकान खोल',
    'दुकान चालू',
    'स्टोर खोल',
    'ऑनलाइन कर',
  ]);
  const bareStoreOpen =
    !mentionsProduce && hasAnyPhrase(t, ['khol do', 'chalu karo', 'chalu kar do', 'खोल दो', 'चालू करो']);

  if (explicitStoreOpen || bareStoreOpen) {
    return {
      rawTranscript: raw,
      action: 'STORE_TOGGLE',
      targetStoreOpen: true,
      deltaKg: 0,
      deltaGrams: 0,
      isHighImpact: false,
      userFeedbackHi: 'दुकान ऑनलाइन खोल दी गई है (नए ऑर्डर चालू हैं)।',
      userFeedbackEn: 'Store is now Online and accepting incoming orders!',
    };
  }

  // 2. EARNINGS / PAYOUT INQUIRY
  if (
    hasAnyPhrase(t, [
      'kamai',
      'kamaai',
      'earning',
      'earnings',
      'kitna kamaya',
      'aaj ka paisa',
      'aaj ki kamai',
      'payout',
      'hisab',
      'hisaab',
      'कमाई',
      'कमाया',
      'हिसाब',
      'कितना पैसा',
      'आज का पैसा',
    ])
  ) {
    return {
      rawTranscript: raw,
      action: 'EARNINGS_CHECK',
      deltaKg: 0,
      deltaGrams: 0,
      isHighImpact: false,
      userFeedbackHi: 'आज की कमाई की जानकारी लोड हो रही है...',
      userFeedbackEn: "Checking today's live earnings...",
    };
  }

  // 3. ORDER PACKED & ACCEPT
  const orderNumMatch = t.match(/\b(\d{4})\b/);
  const orderCodeRequested = orderNumMatch ? `#DM-${orderNumMatch[1]}` : undefined;

  if (
    hasAnyPhrase(t, [
      'pack ho gaya',
      'order pack',
      'packing complete',
      'ready ho gaya',
      'order ready',
      'mark ready',
      'पैक हो गया',
      'ऑर्डर पैक',
      'पैकिंग पूरी',
      'तैयार हो गया',
      'रेडी हो गया',
    ])
  ) {
    return {
      rawTranscript: raw,
      action: 'ORDER_PACKED',
      deltaKg: 0,
      deltaGrams: 0,
      orderCodeRequested,
      isHighImpact: true,
      confirmationPromptHi: orderCodeRequested
        ? `ऑर्डर ${orderCodeRequested} को पैक व तैयार चिह्नित करें?`
        : 'ऑर्डर को पैक व तैयार चिह्नित करें?',
      confirmationPromptEn: orderCodeRequested
        ? `Mark order ${orderCodeRequested} packed & ready for pickup?`
        : 'Mark order packed & ready for rider pickup?',
      userFeedbackHi: 'ऑर्डर पैक चिह्नित कर दिया गया है। राइडर खोज शुरू हो गई है।',
      userFeedbackEn: 'Order marked as Packed & Ready for rider pickup.',
    };
  }

  if (
    hasAnyPhrase(t, [
      'order accept',
      'accept order',
      'naya order le lo',
      'order lo',
      'order le lo',
      'order lelo',
      'ऑर्डर स्वीकार',
      'ऑर्डर एक्सेप्ट',
      'ऑर्डर लो',
      'ऑर्डर ले लो',
      'नया ऑर्डर',
    ])
  ) {
    return {
      rawTranscript: raw,
      action: 'ORDER_ACCEPT',
      deltaKg: 0,
      deltaGrams: 0,
      orderCodeRequested,
      isHighImpact: true,
      confirmationPromptHi: orderCodeRequested
        ? `ऑर्डर ${orderCodeRequested} स्वीकार करें?`
        : 'पेंडिंग ऑर्डर स्वीकार करें?',
      confirmationPromptEn: orderCodeRequested
        ? `Accept order ${orderCodeRequested}?`
        : 'Accept pending order?',
      userFeedbackHi: 'ऑर्डर स्वीकार कर लिया गया है।',
      userFeedbackEn: 'Order accepted!',
    };
  }

  // Classify stock/price intent flags
  const isOutOfStockIntent = hasAnyPhrase(t, OUT_OF_STOCK_PHRASES);
  const isInStockIntent = hasAnyPhrase(t, IN_STOCK_PHRASES);
  const isSubtractIntent =
    hasAnyPhrase(t, SUBTRACT_ACTION_PHRASES) || /\bkam\s*$/.test(t) || /-\s*\d/.test(t);
  const isAddIntent = hasAnyPhrase(t, ADD_ACTION_PHRASES);
  const extractedPrice = extractTargetPriceRupees(t);

  // =====================================================================
  // BRANCH A: ITEM ALREADY EXISTS IN VENDOR'S INVENTORY
  // =====================================================================
  if (matchedInShop) {
    const { item } = matchedInShop;

    // A1. Out of stock
    if (isOutOfStockIntent) {
      return {
        rawTranscript: raw,
        action: 'SET_OUT_OF_STOCK',
        targetProduce: item.nameEn,
        matchedStockId: item.id,
        matchedItemNameEn: item.nameEn,
        matchedItemUnit: item.unit,
        deltaKg: 0,
        deltaGrams: 0,
        isHighImpact: true,
        confirmationPromptHi: `${item.nameEn} को Out of Stock करें? ग्राहक इसे ऑर्डर नहीं कर पाएंगे।`,
        confirmationPromptEn: `Mark ${item.nameEn} as Out of Stock? Customers will not be able to order it.`,
        userFeedbackHi: `${item.nameEn} को Out of Stock (स्टॉक समाप्त) कर दिया गया है।`,
        userFeedbackEn: `${item.nameEn} marked Out of Stock.`,
      };
    }

    // A2. Back in stock
    if (isInStockIntent) {
      const targetKg = item.stockKg && item.stockKg > 0 ? item.stockKg : 10;
      const targetGrams = item.stockKg && item.stockKg > 0 ? item.stockGrams ?? 0 : 0;
      const qtyLabel = formatStockQuantityLabel(targetKg, targetGrams, item.unit);

      return {
        rawTranscript: raw,
        action: 'SET_IN_STOCK',
        targetProduce: item.nameEn,
        matchedStockId: item.id,
        matchedItemNameEn: item.nameEn,
        matchedItemUnit: item.unit,
        deltaKg: targetKg,
        deltaGrams: targetGrams,
        isHighImpact: false,
        userFeedbackHi: `${item.nameEn} दोबारा In Stock (${qtyLabel}) कर दिया गया है।`,
        userFeedbackEn: `${item.nameEn} is back In Stock (${qtyLabel}).`,
      };
    }

    // A3. Subtract stock
    if (isSubtractIntent) {
      const { kg, grams } = parseColloquialQuantity(t, item.unit);
      const curTotalGrams = (item.stockKg ?? 0) * 1000 + (item.stockGrams ?? 0);
      const nextTotalGrams = Math.max(0, curTotalGrams - (kg * 1000 + grams));
      const finalKg = Math.floor(nextTotalGrams / 1000);
      const finalGrams = nextTotalGrams % 1000;
      const qtyLabel = formatStockQuantityLabel(finalKg, finalGrams, item.unit);

      return {
        rawTranscript: raw,
        action: 'SUBTRACT_STOCK',
        targetProduce: item.nameEn,
        matchedStockId: item.id,
        matchedItemNameEn: item.nameEn,
        matchedItemUnit: item.unit,
        deltaKg: -kg,
        deltaGrams: -grams,
        isHighImpact: false,
        userFeedbackHi: `${item.nameEn} अब ${qtyLabel} बचा है।`,
        userFeedbackEn: `${item.nameEn} reduced to ${qtyLabel}.`,
      };
    }

    // A4. Compound Add Stock + Price (e.g. "20 kilo aalu 30 rupaye add kar do")
    const parsedQty = parseColloquialQuantity(t, item.unit);
    if (extractedPrice && isAddIntent && parsedQty.hasExplicitQuantity) {
      const curTotalGrams = (item.stockKg ?? 0) * 1000 + (item.stockGrams ?? 0);
      const nextTotalGrams = curTotalGrams + parsedQty.kg * 1000 + parsedQty.grams;
      const finalKg = Math.floor(nextTotalGrams / 1000);
      const finalGrams = nextTotalGrams % 1000;
      const qtyLabel = formatStockQuantityLabel(finalKg, finalGrams, item.unit);

      return {
        rawTranscript: raw,
        action: 'ADD_STOCK',
        targetProduce: item.nameEn,
        matchedStockId: item.id,
        matchedItemNameEn: item.nameEn,
        matchedItemUnit: item.unit,
        deltaKg: parsedQty.kg,
        deltaGrams: parsedQty.grams,
        newPriceRupees: extractedPrice,
        isHighImpact: false,
        userFeedbackHi: `${item.nameEn} अब ${qtyLabel} और रेट ₹${extractedPrice} सेट हो गया है।`,
        userFeedbackEn: `${item.nameEn} updated to ${qtyLabel} at ₹${extractedPrice}.`,
      };
    }

    // A5. Update price only (e.g. "pyaaz ka rate 40")
    if (extractedPrice) {
      return {
        rawTranscript: raw,
        action: 'UPDATE_PRICE',
        targetProduce: item.nameEn,
        matchedStockId: item.id,
        matchedItemNameEn: item.nameEn,
        matchedItemUnit: item.unit,
        deltaKg: 0,
        deltaGrams: 0,
        newPriceRupees: extractedPrice,
        isHighImpact: false,
        userFeedbackHi: `${item.nameEn} का नया रेट ₹${extractedPrice} सेट कर दिया गया है।`,
        userFeedbackEn: `${item.nameEn} price updated to ₹${extractedPrice}.`,
      };
    }

    // A6. Add / Refill stock
    const curTotalGrams = (item.stockKg ?? 0) * 1000 + (item.stockGrams ?? 0);
    const nextTotalGrams = curTotalGrams + parsedQty.kg * 1000 + parsedQty.grams;
    const finalKg = Math.floor(nextTotalGrams / 1000);
    const finalGrams = nextTotalGrams % 1000;
    const qtyLabel = formatStockQuantityLabel(finalKg, finalGrams, item.unit);

    return {
      rawTranscript: raw,
      action: 'ADD_STOCK',
      targetProduce: item.nameEn,
      matchedStockId: item.id,
      matchedItemNameEn: item.nameEn,
      matchedItemUnit: item.unit,
      deltaKg: parsedQty.kg,
      deltaGrams: parsedQty.grams,
      isHighImpact: false,
      userFeedbackHi: `${item.nameEn} अब ${qtyLabel} हो गया है।`,
      userFeedbackEn: `${item.nameEn} stock is now ${qtyLabel}.`,
    };
  }

  // =====================================================================
  // BRANCH B: ITEM IS NOT YET IN VENDOR'S SHOP (CATALOG OR CUSTOM ITEM)
  // =====================================================================
  const customProduceName = !matchedInCatalog && isAddIntent ? extractCustomProduceName(raw) : null;

  if (matchedInCatalog || customProduceName) {
    const resolvedNameEn = matchedInCatalog ? matchedInCatalog.nameEn : customProduceName!;
    const resolvedNameHi = matchedInCatalog ? matchedInCatalog.nameHi : customProduceName!;
    const resolvedCategory: CatalogCategory = matchedInCatalog ? matchedInCatalog.category : 'Vegetables';
    const baseUnit = matchedInCatalog ? matchedInCatalog.defaultUnit : '1 kg';

    // Cannot deduct or mark out-of-stock an item that doesn't exist in the shop yet
    if (isOutOfStockIntent || isSubtractIntent) {
      return {
        rawTranscript: raw,
        action: 'ITEM_NOT_IN_STOCK',
        targetProduce: resolvedNameEn,
        deltaKg: 0,
        deltaGrams: 0,
        isHighImpact: false,
        userFeedbackHi: `${resolvedNameHi} (${resolvedNameEn}) अभी आपकी दुकान में नहीं है। जोड़ने के लिए बोलें: "10 किलो ${resolvedNameHi} ऐड करो"।`,
        userFeedbackEn: `${resolvedNameEn} is not in your shop yet. Say "Add 10 kg ${resolvedNameEn}" to add it first.`,
      };
    }

    // Create new item flow (handles "20 kilo Aalu add kar do", "20 kilo aalu 30 rupaye add kar do",
    // "tamatar ka rate 40", "10 kilo singhada add karo", etc.)
    const parsedQty = parseColloquialQuantity(t, baseUnit);
    const resolvedUnit = parsedQty.spokenUnitHint && !matchedInCatalog ? parsedQty.spokenUnitHint : baseUnit;
    const stockKg = parsedQty.hasExplicitQuantity ? parsedQty.kg : isUnitBasedItem(resolvedUnit) ? 10 : 10;
    const stockGrams = parsedQty.hasExplicitQuantity ? parsedQty.grams : 0;
    const qtyLabel = formatStockQuantityLabel(stockKg, stockGrams, resolvedUnit);

    return {
      rawTranscript: raw,
      action: 'CREATE_NEW_ITEM',
      targetProduce: resolvedNameEn,
      deltaKg: stockKg,
      deltaGrams: stockGrams,
      newPriceRupees: extractedPrice ?? undefined,
      newItemDraft: {
        nameEn: resolvedNameEn,
        nameHi: resolvedNameHi,
        category: resolvedCategory,
        unit: resolvedUnit,
        suggestedPriceRupees: matchedInCatalog?.defaultPriceRupees ?? 30,
        photoUrl: matchedInCatalog?.photoUrl,
        stockKg,
        stockGrams,
        isCustomName: !matchedInCatalog,
      },
      isHighImpact: false,
      userFeedbackHi: extractedPrice
        ? `${resolvedNameHi} (${qtyLabel}, ₹${extractedPrice}/${resolvedUnit}) दुकान में जोड़ने के लिए तैयार है।`
        : `${resolvedNameHi} अभी आपकी दुकान में नहीं है। ${qtyLabel} जोड़ने के लिए नीचे रेट चुनें।`,
      userFeedbackEn: extractedPrice
        ? `Ready to add ${resolvedNameEn} (${qtyLabel} at ₹${extractedPrice}/${resolvedUnit}).`
        : `${resolvedNameEn} is not in your shop yet. Pick a price below to add ${qtyLabel}.`,
    };
  }

  // 8. UNKNOWN / UNCLEAR
  return {
    rawTranscript: raw,
    action: 'UNKNOWN',
    deltaKg: 0,
    deltaGrams: 0,
    isHighImpact: false,
    userFeedbackHi: `आवाज़ समझ नहीं आई ("${raw}")। बोलें जैसे: "20 किलो आलू ऐड करो", "प्याज का रेट 40", या "दुकान बंद करो"।`,
    userFeedbackEn: `Command not recognized ("${raw}"). Try saying: "20 kilo aloo add karo", "pyaaz ka rate 40", or "dukan band karo".`,
  };
}
