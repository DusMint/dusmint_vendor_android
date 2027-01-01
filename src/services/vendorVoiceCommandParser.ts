import { useVendorStockStore } from '../state/useVendorStockStore';

/**
 * Universal Pan-India Produce & Daily Essentials Synonyms
 * Covers English, Hinglish, Hindi (Devanagari), Marathi, Gujarati & Bhojpuri terms.
 */
export const MULTILINGUAL_SYNONYMS: Record<string, string[]> = {
  tomato: ['tamatar', 'desi tomato', 'tameta', 'tamate', 'tomato', 'tamator', 'tmatar', 'टमाटर', 'टोमॅटो', 'ટમેટા'],
  potato: ['aalu', 'aloo', 'batata', 'potato', 'alu', 'aaloo', 'jyoti', 'आलू', 'बटाटा', 'બટાટા'],
  onion: ['pyaaz', 'pyaz', 'kanda', 'dungli', 'onion', 'piaz', 'kando', 'प्याज', 'प्याज़', 'कांदा', 'ડુંગળી'],
  okra: ['okra', 'bhindi', 'bhendi', 'lady finger', 'ladyfinger', 'भिंडी', 'भेंडी'],
  cauliflower: ['cauliflower', 'gobhi', 'gobi', 'phool gobhi', 'गोभी', 'फूलगोभी', 'फूल गोभी'],
  cabbage: ['cabbage', 'patta gobhi', 'band gobhi', 'पत्तागोभी', 'पत्ता गोभी', 'बंद गोभी'],
  brinjal: ['brinjal', 'eggplant', 'baingan', 'began', 'बैंगन'],
  peas: ['peas', 'matar', 'mattar', 'green peas', 'मटर'],
  carrot: ['carrot', 'gajar', 'gaajar', 'गाजर'],
  capsicum: ['capsicum', 'bell pepper', 'shimla mirch', 'शिमला मिर्च'],
  cucumber: ['cucumber', 'kheera', 'khira', 'kakdi', 'खीरा', 'ककड़ी'],
  pumpkin: ['pumpkin', 'kaddu', 'kadoo', 'कद्दू'],
  radish: ['radish', 'mooli', 'muli', 'मूली'],
  spinach: ['spinach', 'palak', 'saag', 'पालक'],
  ginger: ['ginger', 'adrak', 'adarak', 'अदरक'],
  garlic: ['garlic', 'lahsun', 'lehsun', 'lasan', 'लहसुन'],
  coriander: ['coriander', 'dhaniya', 'dhania', 'kothimbir', 'kothmir', 'धनिया'],
  chilli: ['chilli', 'chili', 'mirchi', 'hari mirch', 'mirch', 'मिर्च', 'मिर्ची', 'हरी मिर्च'],
  lemon: ['lemon', 'nimbu', 'neembu', 'limbu', 'नींबू'],
  apple: ['apple', 'seb', 'shev', 'sev', 'royal apple', 'shimla apple', 'सेब'],
  banana: ['banana', 'kela', 'kelewale', 'robusta', 'केला', 'केळी'],
  mango: ['mango', 'aam', 'alphonso', 'आम'],
  orange: ['orange', 'santra', 'mosambi', 'nagpur santra', 'संतरा', 'मौसंबी', 'મોસંબી'],
  grapes: ['grapes', 'grape', 'angoor', 'angur', 'अंगूर'],
  pomegranate: ['pomegranate', 'anaar', 'anar', 'अनार'],
  watermelon: ['watermelon', 'tarbooz', 'tarbuj', 'तरबूज'],
  papaya: ['papaya', 'papita', 'papeeta', 'पपीता'],
  coconut: ['coconut', 'nariyal', 'narial', 'नारियल'],
  milk: ['milk', 'doodh', 'dudh', 'pouch', 'taaza', 'cream milk', 'दूध', 'દૂધ'],
  paneer: ['paneer', 'panir', 'cottage cheese', 'malai paneer', 'पनीर', 'પનીર'],
  curd: ['curd', 'dahi', 'yogurt', 'दही'],
  butter: ['butter', 'makkhan', 'makhan', 'maska', 'मक्खन'],
  ghee: ['ghee', 'desi ghee', 'घी'],
  cheese: ['cheese', 'cheez', 'चीज', 'चीज़'],
  egg: ['egg', 'eggs', 'anda', 'ande', 'white eggs', 'अंडा', 'अंडे'],
  chicken: ['chicken', 'murgi', 'murga', 'curry cut', 'boneless', 'चिकन'],
  mutton: ['mutton', 'gosht', 'bakra', 'मटन'],
  fish: ['fish', 'machli', 'machhli', 'rohu', 'मछली'],
  atta: ['atta', 'aata', 'flour', 'wheat flour', 'आटा'],
  rice: ['rice', 'chawal', 'chaaval', 'basmati', 'चावल'],
  dal: ['dal', 'daal', 'lentil', 'toor', 'moong', 'दाल'],
  oil: ['oil', 'tel', 'cooking oil', 'mustard oil', 'तेल'],
  sugar: ['sugar', 'cheeni', 'chini', 'shakkar', 'चीनी', 'शक्कर'],
  salt: ['salt', 'namak', 'tata salt', 'नमक'],
  bread: ['bread', 'pav', 'paav', 'double roti', 'ब्रेड', 'पाव'],
  tea: ['tea', 'chai', 'chai patti', 'चाय'],
  besan: ['besan', 'gram flour', 'बेसन'],
  poha: ['poha', 'chivda', 'पोहा'],
};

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

const SPOKEN_NUMBER_WORDS: Array<[string, string]> = [
  ['सौ', '100'],
  ['नब्बे', '90'],
  ['अस्सी', '80'],
  ['सत्तर', '70'],
  ['साठ', '60'],
  ['पचास', '50'],
  ['चालीस', '40'],
  ['तीस', '30'],
  ['पच्चीस', '25'],
  ['बीस', '20'],
  ['पंद्रह', '15'],
  ['बारह', '12'],
  ['ग्यारह', '11'],
  ['दस', '10'],
  ['नौ', '9'],
  ['आठ', '8'],
  ['सात', '7'],
  ['छः', '6'],
  ['छह', '6'],
  ['पाँच', '5'],
  ['पांच', '5'],
  ['चार', '4'],
  ['तीन', '3'],
  ['दो', '2'],
  ['एक', '1'],
  ['pachas', '50'],
  ['chalis', '40'],
  ['tees', '30'],
  ['pachis', '25'],
  ['bees', '20'],
  ['pandrah', '15'],
  ['barah', '12'],
  ['das', '10'],
  ['paanch', '5'],
  ['char', '4'],
  ['teen', '3'],
  ['one', '1'],
  ['two', '2'],
  ['three', '3'],
  ['four', '4'],
  ['five', '5'],
  ['six', '6'],
  ['eight', '8'],
  ['ten', '10'],
  ['twelve', '12'],
  ['twenty', '20'],
  ['thirty', '30'],
  ['forty', '40'],
  ['fifty', '50'],
  ['hundred', '100'],
];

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

function normalizeTranscript(raw: string): string {
  let text = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);

  // Convert token-exact Hindi/English number words safely without breaking "do" inside "doodh"/"doz"
  const tokens = text.split(/(\s+)/);
  const wordMap = new Map(SPOKEN_NUMBER_WORDS);
  text = tokens
    .map((tok) => wordMap.get(tok) || tok)
    .join('');

  return text;
}

function hasAnyKeyword(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => text.includes(kw));
}

function isUnitBasedItem(unitStr: string = ''): boolean {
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

export interface ParsedVendorCommand {
  rawTranscript: string;
  action:
    | 'ADD_STOCK'
    | 'SUBTRACT_STOCK'
    | 'SET_OUT_OF_STOCK'
    | 'SET_IN_STOCK'
    | 'UPDATE_PRICE'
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
  targetStoreOpen?: boolean;
  orderCodeRequested?: string;
  isHighImpact: boolean;
  confirmationPromptHi?: string;
  confirmationPromptEn?: string;
  userFeedbackHi: string;
  userFeedbackEn: string;
}

/**
 * Parse colloquial regional quantities (e.g. paav kilo, aadha kilo, dhaai kilo, 2 dozen, 20 किलो)
 */
export function parseColloquialQuantity(text: string, itemUnit: string = ''): { kg: number; grams: number } {
  const t = normalizeTranscript(text);
  const unitIsDozen = itemUnit.toLowerCase().includes('dozen') || itemUnit.toLowerCase().includes('doz');

  // 1. Explicit numeric dozen ("2 dozen", "3 darjan", "2 दर्जन") takes precedence over bare "dozen"
  const numDozenMatch = t.match(/(\d+(?:\.\d+)?)\s*(?:doz|dozen|darjan|दर्जन)/i);
  if (numDozenMatch) {
    const numDoz = parseFloat(numDozenMatch[1]);
    return { kg: Math.round(unitIsDozen ? numDoz : numDoz * 12), grams: 0 };
  }

  // 2. Vernacular Fractions (Hinglish & Devanagari)
  if (hasAnyKeyword(t, ['paav', 'pauwa', 'pao', 'paanv', 'पाव किलो', 'पाव'])) {
    return { kg: 0, grams: 250 };
  }
  if (hasAnyKeyword(t, ['aadha darjan', 'adha dozen', 'आधा दर्जन'])) {
    return { kg: 6, grams: 0 };
  }
  if (hasAnyKeyword(t, ['aadha kilo', 'adha kilo', 'aadha kg', 'adha kg', 'आधा किलो'])) {
    return { kg: 0, grams: 500 };
  }
  if (hasAnyKeyword(t, ['pawn kilo', 'paun kilo', 'पौन किलो'])) {
    return { kg: 0, grams: 750 };
  }
  if (hasAnyKeyword(t, ['sawa kilo', 'sava kilo', 'सवा किलो'])) {
    return { kg: 1, grams: 250 };
  }
  if (hasAnyKeyword(t, ['derh kilo', 'dedh kilo', 'der kilo', 'डेढ़ किलो'])) {
    return { kg: 1, grams: 500 };
  }
  if (hasAnyKeyword(t, ['dhaai kilo', 'dhaye kilo', 'dhai kilo', 'ढाई किलो'])) {
    return { kg: 2, grams: 500 };
  }
  if (hasAnyKeyword(t, ['ek darjan', 'darjan', 'dozen', 'दर्जन'])) {
    return { kg: unitIsDozen ? 1 : 12, grams: 0 };
  }

  // 3. Standard Regex pattern (English + Devanagari units)
  const numUnitRegex =
    /(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|g|gm|gms|gram|grams|pc|pcs|piece|pieces|packet|packets|pkt|pkts|l|litre|ml|किलो|ग्राम|पैकेट|पीस|लीटर)/i;
  const match = t.match(numUnitRegex);
  if (match) {
    const val = parseFloat(match[1]);
    const unit = match[2].toLowerCase();

    if (unit === 'ग्राम' || (unit.startsWith('g') && !unit.startsWith('k'))) {
      const kg = Math.floor(val / 1000);
      const grams = Math.round(val % 1000);
      return { kg, grams };
    }
    const kg = Math.floor(val);
    const grams = Math.round((val - kg) * 1000);
    return { kg, grams };
  }

  // 4. Lone Number fallback (e.g. "tamatar 20 add karo")
  const loneNum = t.match(/\d+/);
  if (loneNum) {
    return { kg: parseInt(loneNum[0], 10), grams: 0 };
  }

  // Default step
  return { kg: 5, grams: 0 };
}

/**
 * Extracts explicit target price without accidentally grabbing leading quantity ("1 kg tomato rate 40" -> 40)
 */
function extractTargetPriceRupees(text: string): number | null {
  const patterns: RegExp[] = [
    /₹\s*(\d+)/,
    /(\d+)\s*(?:rupay|rupee|rupees|rs|₹|रुपये|रुपए|रुपया)/,
    /(?:\brate\b|\bbhav\b|\bprice\b|\bdaam\b|रेट|भाव|दाम|कीमत)\D{0,16}(\d+)/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const parsed = parseInt(m[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }

  // Last standalone number NOT immediately followed by weight/qty units
  const cleaned = text.replace(
    /\d+(?:\.\d+)?\s*(?:kg|kilo|kilos|g|gm|gms|gram|grams|pc|pcs|piece|packet|pkt|doz|dozen|l|litre|ml|किलो|ग्राम|पैकेट|पीस|दर्जन)/gi,
    ''
  );
  const allNums = cleaned.match(/\d+/g);
  if (allNums && allNums.length > 0) {
    const lastVal = parseInt(allNums[allNums.length - 1], 10);
    if (Number.isFinite(lastVal) && lastVal > 0) return lastVal;
  }
  return null;
}

/**
 * Match spoken text (English, Hinglish, or Devanagari) to active stock produce item in the store
 */
export function matchProduceItem(text: string) {
  const t = normalizeTranscript(text);
  const currentStock = useVendorStockStore.getState().items;
  if (!currentStock || currentStock.length === 0) {
    return null;
  }

  // Also build phonetic transliterated version of Devanagari words so unseen shop items match nameEn
  const devTokens = t
    .split(/[\s,।?!₹-]+/)
    .filter((w) => /[\u0900-\u097F]/.test(w))
    .map(transliterateDevanagariWord);
  const combinedSearchSpace = `${t} ${devTokens.join(' ')}`;

  // 1. Canonical multilingual synonyms match across nameEn and nameHi
  for (const [canonical, synonyms] of Object.entries(MULTILINGUAL_SYNONYMS)) {
    const isMatched = synonyms.some((syn) => combinedSearchSpace.includes(syn));
    if (isMatched) {
      const found = currentStock.find((item) => {
        const en = item.nameEn.toLowerCase();
        const hi = (item.nameHi || '').toLowerCase();
        return (
          en.includes(canonical) ||
          synonyms.some((s) => en.includes(s) || (hi && hi.includes(s)))
        );
      });
      if (found) {
        return { item: found, canonicalKey: canonical };
      }
    }
  }

  // 2. Direct nameEn / nameHi substring or significant word match for any custom SKU/medicine/grocery item
  const stopWords = new Set([
    'add', 'karo', 'kardo', 'kar', 'daal', 'badha', 'kam', 'minus', 'deduct', 'nikalo',
    'rate', 'bhav', 'price', 'daam', 'rupay', 'rs', 'kg', 'kilo', 'gram', 'packet',
    'out', 'stock', 'khatam', 'in', 'hai', 'the', 'fresh', 'desi', 'करो', 'ऐड',
    'किलो', 'ग्राम', 'रुपये', 'भाव', 'रेट', 'कम', 'खत्म',
  ]);
  const spokenTokens = combinedSearchSpace
    .split(/[\s,।?!₹-]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !stopWords.has(w));

  for (const item of currentStock) {
    const en = item.nameEn.toLowerCase();
    const hi = (item.nameHi || '').toLowerCase();
    if (combinedSearchSpace.includes(en) || (hi && combinedSearchSpace.includes(hi))) {
      return { item, canonicalKey: item.nameEn };
    }
    const itemWords = en.split(/[\s/,&-]+/).filter((w) => w.length >= 3);
    if (
      itemWords.some((iw) => spokenTokens.some((st) => st.includes(iw) || iw.includes(st)))
    ) {
      return { item, canonicalKey: item.nameEn };
    }
  }

  return null;
}

/**
 * Main Multilingual Voice Command Parser (English, Hinglish & Devanagari Hindi)
 */
export function parseVendorVoiceCommand(transcript: string): ParsedVendorCommand {
  const raw = (transcript || '').trim();
  const t = normalizeTranscript(raw);

  // 1. STORE CLOSE / OPEN
  if (
    hasAnyKeyword(t, [
      'dukan band',
      'dukaan band',
      'store close',
      'store band',
      'shop close',
      'shop band',
      'dukan badha',
      'band karo',
      'close store',
      'close shop',
      'दुकान बंद',
      'स्टोर बंद',
      'शॉप बंद',
      'बंद कर',
    ])
  ) {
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

  if (
    hasAnyKeyword(t, [
      'dukan khol',
      'dukaan khol',
      'dukan chalu',
      'dukaan chalu',
      'store open',
      'store chalu',
      'shop open',
      'khol do',
      'open store',
      'open shop',
      'online karo',
      'chalu karo',
      'दुकान खोल',
      'दुकान चालू',
      'खोल दो',
      'ऑनलाइन कर',
    ])
  ) {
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
    hasAnyKeyword(t, [
      'kamai',
      'kamaai',
      'earning',
      'earnings',
      'kitna kamaya',
      'aaj ka paisa',
      'payout',
      'hisab',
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
  const orderNumMatch = t.match(/(\d{4})/);
  const orderCodeRequested = orderNumMatch ? `#DM-${orderNumMatch[1]}` : undefined;

  if (
    hasAnyKeyword(t, [
      'pack ho gaya',
      'order pack',
      'packing complete',
      'ready ho gaya',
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
    hasAnyKeyword(t, [
      'order accept',
      'accept order',
      'naya order le lo',
      'order lo',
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

  // Resolve target item for stock/price actions
  const matched = matchProduceItem(t);

  // 4. OUT OF STOCK / IN STOCK TOGGLE
  if (
    hasAnyKeyword(t, [
      'khatam',
      'out of stock',
      'nahi hai',
      'stock nahi',
      'sampala',
      'khalas',
      'खत्म',
      'खतम',
      'समाप्त',
      'स्टॉक खत्म',
      'नहीं है',
      'आउट ऑफ स्टॉक',
    ])
  ) {
    if (matched) {
      return {
        rawTranscript: raw,
        action: 'SET_OUT_OF_STOCK',
        targetProduce: matched.item.nameEn,
        matchedStockId: matched.item.id,
        matchedItemNameEn: matched.item.nameEn,
        matchedItemUnit: matched.item.unit,
        deltaKg: 0,
        deltaGrams: 0,
        isHighImpact: true,
        confirmationPromptHi: `${matched.item.nameEn} को Out of Stock करें? ग्राहक इसे ऑर्डर नहीं कर पाएंगे।`,
        confirmationPromptEn: `Mark ${matched.item.nameEn} as Out of Stock? Customers will not be able to order it.`,
        userFeedbackHi: `${matched.item.nameEn} को Out of Stock (स्टॉक समाप्त) कर दिया गया है।`,
        userFeedbackEn: `${matched.item.nameEn} marked Out of Stock.`,
      };
    }
  }

  if (
    hasAnyKeyword(t, [
      'in stock',
      'wapas aa gaya',
      'stock me hai',
      'stock mein',
      'स्टॉक में',
      'वापस आ गया',
      'इन स्टॉक',
    ])
  ) {
    if (matched) {
      const targetKg =
        matched.item.stockKg && matched.item.stockKg > 0 ? matched.item.stockKg : 10;
      const targetGrams =
        matched.item.stockKg && matched.item.stockKg > 0 ? matched.item.stockGrams ?? 0 : 0;
      const qtyLabel = formatStockQuantityLabel(targetKg, targetGrams, matched.item.unit);

      return {
        rawTranscript: raw,
        action: 'SET_IN_STOCK',
        targetProduce: matched.item.nameEn,
        matchedStockId: matched.item.id,
        matchedItemNameEn: matched.item.nameEn,
        matchedItemUnit: matched.item.unit,
        deltaKg: targetKg,
        deltaGrams: targetGrams,
        isHighImpact: false,
        userFeedbackHi: `${matched.item.nameEn} दोबारा In Stock (${qtyLabel}) कर दिया गया है।`,
        userFeedbackEn: `${matched.item.nameEn} is back In Stock (${qtyLabel}).`,
      };
    }
  }

  // 5. UPDATE PRICE (Rate / Bhav)
  if (
    hasAnyKeyword(t, [
      'rate',
      'bhav',
      'price',
      'daam',
      'rupay',
      'rupee',
      'rupees',
      '₹',
      'रेट',
      'भाव',
      'दाम',
      'कीमत',
      'रुपये',
      'रुपए',
      'रुपया',
    ])
  ) {
    const newPrice = extractTargetPriceRupees(t);
    if (newPrice && matched) {
      return {
        rawTranscript: raw,
        action: 'UPDATE_PRICE',
        targetProduce: matched.item.nameEn,
        matchedStockId: matched.item.id,
        matchedItemNameEn: matched.item.nameEn,
        matchedItemUnit: matched.item.unit,
        deltaKg: 0,
        deltaGrams: 0,
        newPriceRupees: newPrice,
        isHighImpact: false,
        userFeedbackHi: `${matched.item.nameEn} का नया रेट ₹${newPrice} सेट कर दिया गया है।`,
        userFeedbackEn: `${matched.item.nameEn} price updated to ₹${newPrice}.`,
      };
    }
  }

  // 6. SUBTRACT / DEDUCT STOCK (Sold or reduced stock)
  if (
    matched &&
    (hasAnyKeyword(t, [
      'kam kar',
      'kam karo',
      'kam kr',
      'ghata',
      'minus',
      'deduct',
      'reduce',
      'nikal',
      'hata',
      'bik gaya',
      'bech diya',
      'कम कर',
      'घटा',
      'माइनस',
      'निकाल',
      'हटा',
      'बिक गया',
    ]) ||
      /\bkam\s*$/.test(t) ||
      /-\s*\d/.test(t))
  ) {
    const { kg, grams } = parseColloquialQuantity(t, matched.item.unit);
    const curTotalGrams = (matched.item.stockKg ?? 0) * 1000 + (matched.item.stockGrams ?? 0);
    const nextTotalGrams = Math.max(0, curTotalGrams - (kg * 1000 + grams));
    const finalKg = Math.floor(nextTotalGrams / 1000);
    const finalGrams = nextTotalGrams % 1000;
    const qtyLabel = formatStockQuantityLabel(finalKg, finalGrams, matched.item.unit);

    return {
      rawTranscript: raw,
      action: 'SUBTRACT_STOCK',
      targetProduce: matched.item.nameEn,
      matchedStockId: matched.item.id,
      matchedItemNameEn: matched.item.nameEn,
      matchedItemUnit: matched.item.unit,
      deltaKg: -kg,
      deltaGrams: -grams,
      isHighImpact: false,
      userFeedbackHi: `${matched.item.nameEn} अब ${qtyLabel} बचा है।`,
      userFeedbackEn: `${matched.item.nameEn} reduced to ${qtyLabel}.`,
    };
  }

  // 7. ADD / REFILL STOCK
  if (
    matched &&
    (hasAnyKeyword(t, [
      'add',
      'daal',
      'dal do',
      'badha',
      'rakh',
      'nakho',
      'taka',
      'jodo',
      'ऐड',
      'डाल दो',
      'बढ़ा',
      'रख दो',
      'जोड़',
    ]) ||
      matched)
  ) {
    const { kg, grams } = parseColloquialQuantity(t, matched.item.unit);
    const curTotalGrams = (matched.item.stockKg ?? 0) * 1000 + (matched.item.stockGrams ?? 0);
    const nextTotalGrams = curTotalGrams + kg * 1000 + grams;
    const finalKg = Math.floor(nextTotalGrams / 1000);
    const finalGrams = nextTotalGrams % 1000;
    const qtyLabel = formatStockQuantityLabel(finalKg, finalGrams, matched.item.unit);

    return {
      rawTranscript: raw,
      action: 'ADD_STOCK',
      targetProduce: matched.item.nameEn,
      matchedStockId: matched.item.id,
      matchedItemNameEn: matched.item.nameEn,
      matchedItemUnit: matched.item.unit,
      deltaKg: kg,
      deltaGrams: grams,
      isHighImpact: false,
      userFeedbackHi: `${matched.item.nameEn} अब ${qtyLabel} हो गया है।`,
      userFeedbackEn: `${matched.item.nameEn} stock is now ${qtyLabel}.`,
    };
  }

  // 8. UNKNOWN / UNCLEAR
  return {
    rawTranscript: raw,
    action: 'UNKNOWN',
    deltaKg: 0,
    deltaGrams: 0,
    isHighImpact: false,
    userFeedbackHi: `आवाज समझ नहीं आई ("${raw}")। बोलें जैसे: "20 किलो आलू ऐड करो" या "दुकान बंद करो"।`,
    userFeedbackEn: `Command not recognized ("${raw}"). Try saying: "20 kilo aloo add karo", "pyaaz ka rate 40", or "dukan band karo".`,
  };
}
