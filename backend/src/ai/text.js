// Words that carry no topic. English, Banglish and Bangla, because students mix all three.
const STOP = new Set(`a an the and or but if then than that this these those there here it its is are was were be been being am
do does did done have has had can could should would will shall may might must i me my we our you your he she they them their
what which who whom whose when where why how of in on at to from by for with without about into over under between as so such not no
explain tell give show describe define mean means meaning difference differences different vs versus example examples help please
work works working use used uses using need want know understand get got make best way good better one two also just any some more most
question answer topic course simple simply simplest easy easily actually really
ki keno kano kivabe kibhabe kemne mane kore kora korbo korte hoy hobe hoi er ar r ta ti te ke ba na je jodi tahole eta ota kon konta koto
kokhon kothay koyta koita lage lagbe hole chara bhalo ache nai hoyeche korle bujhiye bolo bolen den dao diye moddhe majhe parthokko tofat amake ami apni jonno theke
কি কী কেন কীভাবে কিভাবে মানে করে করা হয় হবে এর আর টা এটা কোন জন্য থেকে মধ্যে পার্থক্য আমাকে বুঝিয়ে দাও দিন`.split(/\s+/));

export function stem(word) {
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return word;
  let w = word
    .replace(/ies$/, "y")
    .replace(/(ss|sh|ch|x|z)es$/, "$1")
    .replace(/([^siu])s$/, "$1");
  if (w.length > 6) w = w.replace(/(ation|ion|ive)$/, "");
  if (w.length > 5) w = w.replace(/ing$/, "");
  if (w.length > 4) w = w.replace(/ed$/, "");
  w = w.replace(/([bdfgmnprt])\1$/, "$1");
  return w.length > 4 ? w.replace(/e$/, "") : w;
}

export const tokenize = (text) =>
  (String(text).normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+(?:\+\+|#)?/gu) || [])
    .filter((w) => !STOP.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);

export const sentences = (text) =>
  String(text).replace(/```[\s\S]*?```/g, " ").split(/(?<=[.!?।])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 20);

// Splits on paragraphs, packing them up to about `max` characters
export function split(text, max = 900) {
  const out = [];
  let current = "";
  for (const part of String(text).split(/\n{2,}/)) {
    if (current && current.length + part.length > max) {
      out.push(current);
      current = "";
    }
    current += (current ? "\n\n" : "") + part;
    while (current.length > max * 1.5) {
      const cut = current.lastIndexOf(" ", max);
      out.push(current.slice(0, cut > 0 ? cut : max));
      current = current.slice(cut > 0 ? cut + 1 : max);
    }
  }
  if (current.trim()) out.push(current);
  return out;
}

// Small models drift between scripts, so we work out the language and tell them exactly what to use
const BANGLISH = /\b(ki|keno|kano|kivabe|kibhabe|kemne|kokhon|kothay|koyta|koita|parthokko|tofat|mane|kore|korbo|korte|korle|hoy|hobe|lage|jonno|theke|diye|bolo|bolen|bujhiye|bujhao)\b/i;
// "ar" and "er" are too short to trust alone ("er diagram"), so they count only without English grammar words
const MAYBE_BANGLISH = /\b([Aa]r|er|[Tt]ar|[Ee]ta|[Oo]ta|[Tt]ahole|[Nn]a)\b/;
const ENGLISH = /\b(what|why|how|when|where|which|who|is|are|was|does|do|did|can|the|a|an|of|and|in|to|explain|define|describe|compare)\b/i;
const LANGUAGES = {
  bangla: "Bangla, in Bangla script. Keep technical terms in English.",
  banglish: "Banglish: Bangla sentences spelled with English letters, for example \"Quick sort er worst case holo O(n^2), jokhon pivot bar bar shobcheye chhoto hoy\". Never use Bangla script.",
  english: "English.",
};
const detect = (text) =>
  /[\u0980-\u09ff]/.test(text) ? "bangla"
    : BANGLISH.test(text) ? "banglish"
      : ENGLISH.test(text) ? "english"
        : MAYBE_BANGLISH.test(text) ? "banglish" : null;

// A follow-up like "merge sort?" shows no language of its own, so it keeps the one before it
export const replyLanguage = (text, previous = "") => LANGUAGES[detect(text) ?? detect(previous) ?? "english"];
