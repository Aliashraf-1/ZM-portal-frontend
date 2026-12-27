// In-module English -> Urdu translator (#5).
//
// Strategy (all free, no API key):
//  1. Primary: MyMemory translation API (https://api.mymemory.translated.net) — free, supports
//     browser CORS, no key required. Translates the selected text to Urdu.
//  2. Secondary: the Google Translate web endpoint (client=gtx) — free, no key. Used if MyMemory
//     fails or is rate-limited.
//  3. Fallback: a built-in offline Urdu glossary of common training/business terms. If both
//     online services are unavailable, the glossary still renders a useful Urdu rendering so the
//     feature never fully breaks.
//
// Translation is per-content: callers translate exactly the PDF/section/test text they select,
// never the whole module.

const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
const GOOGLE_ENDPOINT = "https://translate.googleapis.com/translate_a/single";

// Offline glossary: English term/phrase -> Urdu. Matched as whole phrases first, then words.
const GLOSSARY = {
  training: "تربیت",
  course: "کورس",
  module: "مودول",
  lesson: "سبق",
  section: "حصہ",
  content: "محتوا",
  material: "مادی",
  resource: "ذریعہ",
  video: "ویڈیو",
  document: "دستاویز",
  pdf: "پی ڈی ایف",
  image: "تصویر",
  quiz: "اختبار",
  test: "امتحان",
  assessment: "تقییم",
  question: "سوال",
  answer: "جواب",
  correct: "درست",
  incorrect: "غیر درست",
  pass: "کارآمد",
  fail: "ناکارام",
  score: "نمبر",
  required: "ضروری",
  complete: "مکمل کریں",
  completed: "مکمل",
  finish: "اختتام کریں",
  start: "شروع",
  next: "اگلا",
  previous: "پچھلا",
  back: "واپس",
  continue: "جاری رکھیں",
  overview: "تعارف",
  description: "وضاحت",
  instructions: "ہدایتات",
  instruction: "ہدایت",
  procedure: " طریقہ کار",
  step: "طریقہ",
  steps: "طریقے",
  policy: "پالیسی",
  policies: "پالیسیاں",
  guide: "دستاویز",
  guideline: "ہدایت نامہ",
  rules: "ضوابط",
  rule: "ضبطہ",
  role: " کردار",
  duties: "فرائض",
  duty: "فرض",
  responsibility: "ذمہ داری",
  team: "ٹیم",
  manager: "مینیجر",
  supervisor: "سپروائزر",
  officer: "افسر",
  agent: "ایجنٹ",
  sales: "سیلز",
  calling: "کالنگ",
  customer: "گاہک",
  client: "کلائنٹ",
  service: "خدمت",
  communication: "بات چیت",
  teamwork: "ٹیم ورک",
  safe: "محفوظ",
  safety: "محافظت",
  health: "صحت",
  time: "وقت",
  minutes: "منٹ",
  hour: "گھنٹہ",
  hours: "گھنٹے",
  day: "دن",
  week: "ہفتہ",
  month: "مہینہ",
  year: "سال",
  today: "آج",
  tomorrow: "کل",
  yes: "جی ہاں",
  no: "نہیں",
  true: "درست",
  false: "غیر درست",
  open: "کھولیں",
  close: "بند کریں",
  download: "ڈاؤن لوڈ",
  upload: "اپ لوڈ",
  view: "دیکھیں",
  read: "پڑھیں",
  listen: "سنیں",
  watch: "دیکھیں",
  play: "چلایں",
  pause: "روکیں",
  volume: "آواز",
  speed: "رفتار",
  normal: "عام",
  basic: "بنیادی",
  important: "اہم",
  note: "نوٹ",
  notes: "نوٹس",
  example: "مثال",
  examples: "مثالیں",
  tip: "خیال",
  summary: "خلاصہ",
  objective: "مقصد",
  goal: "مقصد",
  target: "مقصد",
  success: "کامیاب",
  welcome: "خوش آمدید",
  thank: "شکریہ",
  thanks: "شکریہ",
  please: "कृपया",
};

// Word-level fallback: replace known glossary terms (case-insensitive, whole word).
function glossaryTranslate(text) {
  let result = text;
  const entries = Object.entries(GLOSSARY).sort((a, b) => b[0].length - a[0].length);
  for (const [en, ur] of entries) {
    const escaped = en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(`\\b${escaped}\\b`, "gi"), ur);
  }
  return result;
}

// In-memory cache so repeat translations of the same text are instant.
const cache = new Map();

async function translateWithMyMemory(text) {
  const url = `${MYMEMORY_ENDPOINT}?q=${encodeURIComponent(text)}&langpair=en|ur`;
  const response = await fetch(url, { method: "GET", cache: "no-store" });
  if (!response.ok) return null;
  const data = await response.json();
  const translated = data?.responseData?.translatedText;
  // MyMemory returns warnings in translatedText on quota issues — treat non-text as failure.
  if (typeof translated !== "string" || !translated.trim()) return null;
  // Avoid returning a quota/warning message as the translation.
  if (/MYMEMORY|quota|PLEASE/i.test(translated) && data?.responseStatus !== 200) return null;
  return translated;
}

async function translateWithGoogle(text) {
  const url = `${GOOGLE_ENDPOINT}?client=gtx&sl=en&tl=ur&dt=t&q=${encodeURIComponent(text)}`;
  const response = await fetch(url, { method: "GET", cache: "no-store" });
  if (!response.ok) return null;
  const data = await response.json();
  // data[0] is an array of [translatedText, originalText, ...] segments.
  if (Array.isArray(data?.[0])) {
    const translated = data[0].map((segment) => segment?.[0] || "").join("");
    if (translated.trim()) return translated;
  }
  return null;
}

async function translateChunk(chunk) {
  if (cache.has(chunk)) return cache.get(chunk);

  let translated = null;
  for (const fn of [translateWithMyMemory, translateWithGoogle]) {
    try {
      translated = await fn(chunk);
      if (translated && translated.trim()) break;
    } catch {
      // try the next service
    }
  }

  // Final fallback: offline glossary so the feature always returns something.
  if (!translated || !translated.trim()) {
    translated = glossaryTranslate(chunk);
  }

  cache.set(chunk, translated);
  return translated;
}

/**
 * Translate an English string to Urdu. Preserves sentence structure: each sentence is
 * translated separately and rejoined, so punctuation and line breaks are kept intact.
 * Only the provided text is translated — never a whole module.
 */
export async function translateToUrdu(text) {
  const clean = String(text || "").trim();
  if (!clean) return "";

  // Split on sentence boundaries and newlines, keeping them attached to each chunk.
  const chunks = clean.split(/(?<=[.!?。！؟])\s+|\n+/).map((part) => part.trim()).filter(Boolean);
  if (chunks.length === 0) return "";

  const translatedChunks = [];
  for (const chunk of chunks) {
    translatedChunks.push(await translateChunk(chunk));
  }

  return translatedChunks.join("\n");
}

/**
 * Translate a list of strings (e.g. a section's paragraph + heading) in order.
 * Returns an array of the same length.
 */
export async function translateLines(lines) {
  const results = [];
  for (const line of lines) {
    results.push(await translateToUrdu(line));
  }
  return results;
}

export function clearTranslatorCache() {
  cache.clear();
}
