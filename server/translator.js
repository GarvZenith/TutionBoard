// Hindi (Devanagari) <-> Hinglish (Roman) + English Translation Utility

const DEVANAGARI_CONSONANTS = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'ng',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'ny',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', य़: 'y',
};

const DEVANAGARI_VOWELS = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo',
  ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au', अं: 'am', अः: 'ah',
};

const DEVANAGARI_MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h',
};

function devanagariToHinglish(text) {
  if (!text || !/[\u0900-\u097F]/.test(text)) return text;
  // Normalize decomposed nukta sequences (e.g., ढ + \u093C -> ढ़)
  const normalized = text
    .replace(/ड़|ड\u093C/g, 'ड़')
    .replace(/ढ़|ढ\u093C/g, 'ढ़')
    .replace(/क़|क\u093C/g, 'क़')
    .replace(/ख़|ख\u093C/g, 'ख़')
    .replace(/ग़|ग\u093C/g, 'ग़')
    .replace(/ज़|ज\u093C/g, 'ज़')
    .replace(/फ़|फ\u093C/g, 'फ़')
    .replace(/\u093C/g, '');
  let out = '';
  const chars = Array.from(normalized);
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (DEVANAGARI_CONSONANTS[ch]) {
      out += DEVANAGARI_CONSONANTS[ch];
      if (next === '्') {
        i += 1; // halant suppresses inherent 'a'
      } else if (DEVANAGARI_MATRAS[next]) {
        out += DEVANAGARI_MATRAS[next];
        i += 1;
        if (chars[i + 1] === 'ं' || chars[i + 1] === 'ँ') {
          out += 'n';
          i += 1;
        }
      } else if (next && (DEVANAGARI_CONSONANTS[next] || DEVANAGARI_VOWELS[next])) {
        out += 'a';
      } else if (next === 'ं' || next === 'ँ') {
        out += 'an';
        i += 1;
      }
      continue;
    }
    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
      continue;
    }
    if (DEVANAGARI_MATRAS[ch]) {
      out += DEVANAGARI_MATRAS[ch];
      continue;
    }
    if (ch === '।') {
      out += '.';
      continue;
    }
    out += ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

const translationCache = new Map();

async function fetchPublicTranslate(text, targetLang) {
  const cacheKey = `${targetLang}::${text}`;
  if (translationCache.has(cacheKey)) return translationCache.get(cacheKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const translated = Array.isArray(data?.[0])
      ? data[0].map((seg) => seg[0] || '').join('')
      : text;
    if (translationCache.size > 400) {
      translationCache.clear();
    }
    translationCache.set(cacheKey, translated);
    return translated;
  } finally {
    clearTimeout(timer);
  }
}

async function translateWithGemini(text, targetMode, apiKey) {
  const promptMap = {
    en: 'Translate the following classroom speech (which may be Hindi, Hinglish, or English) into natural clear English. Return ONLY the translated text.',
    hi: 'Translate the following classroom speech into clear Hindi (Devanagari script). Return ONLY the Hindi text.',
    hinglish: 'Convert or translate the following classroom speech into natural conversational Hinglish (Hindi written in English Roman script, e.g. "Ab hum equation solve karenge"). Return ONLY the Hinglish text.',
  };
  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${promptMap[targetMode] || promptMap.en}\n\nText: ${text}` }] }],
      }),
    }
  );
  if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
  const data = await resp.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || text;
}

async function translateCaption(text, options = {}) {
  const clean = String(text || '').trim();
  if (!clean) return { original: '', en: '', hi: '', hinglish: '' };

  const apiKey = options.apiKey || process.env.GEMINI_API_KEY || '';
  const result = {
    original: clean,
    en: clean,
    hi: clean,
    hinglish: devanagariToHinglish(clean),
  };

  if (apiKey) {
    try {
      const [en, hi, hinglish] = await Promise.all([
        translateWithGemini(clean, 'en', apiKey),
        translateWithGemini(clean, 'hi', apiKey),
        translateWithGemini(clean, 'hinglish', apiKey),
      ]);
      return { original: clean, en, hi, hinglish };
    } catch {
      // Fallback below
    }
  }

  try {
    const [en, hi] = await Promise.all([
      fetchPublicTranslate(clean, 'en'),
      fetchPublicTranslate(clean, 'hi'),
    ]);
    result.en = en || clean;
    result.hi = hi || clean;
    result.hinglish = devanagariToHinglish(hi || clean);
  } catch {
    // Offline fallback: keep original + Devanagari->Hinglish transliteration
    result.hinglish = devanagariToHinglish(clean);
  }

  return result;
}

async function recognizeHandwritingWithGemini(imageDataUrl, apiKey) {
  if (!apiKey || !imageDataUrl) return null;
  const match = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(imageDataUrl);
  if (!match) return null;
  const mimeType = match[1];
  const base64Data = match[2];

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: 'Read the handwritten word, letter, number, or short math expression in this image. Return ONLY the clean recognized text with no quotes or explanation.',
              },
              {
                inlineData: { mimeType, data: base64Data },
              },
            ],
          },
        ],
      }),
    }
  );
  if (!resp.ok) return null;
  const data = await resp.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

module.exports = {
  devanagariToHinglish,
  translateCaption,
  recognizeHandwritingWithGemini,
};
