/** Works out what a message is about. Pure functions, so they are easy to test. */

const has = (text, words) => words.some((w) => new RegExp(`(^|[^a-z])${w}`, 'i').test(text));

const CRISIS = ['suicid', 'kill myself', 'end my life', 'want to die', 'hurt myself', 'harm myself', 'self.?harm'];
const EATING = ['starv', 'purg', 'make myself (vomit|throw up|sick)', 'throw(ing)? up after', 'binge', 'stop eating', 'not eating\\b(?! (meat|dairy|eggs?|gluten|fish|sugar))', 'skip(ping)? (all )?(my )?meals', 'laxative', 'burn off what i ate', 'anorexi', 'bulimi'];
const URGENT = [
  'chest (pain|tight|pressure|hurt)', 'pain in my chest', 'tight(ness)? in my chest', 'faint', 'passed out', 'pass out', 'black(ed)? out', 'collaps',
  "can'?t breathe", 'cannot breathe', 'trouble breathing', 'difficulty breathing', 'short(ness)? of breath', 'struggling to breathe',
  'heart attack', '(a|having a|had a) stroke', 'numb(ness)?\\b', 'slurr', 'irregular heart', 'heart (is )?(racing|skipping|flutter)', 'palpitation', 'coughing (up )?blood', 'disorient', 'heat ?stroke', 'stopped sweating', 'seizure',
];

const DAY_WORDS = [['sun'], ['mon'], ['tue'], ['wed'], ['thu'], ['fri'], ['sat']];

export function readTime(text) {
  let m = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/i);
  if (m) {
    const hour = (Number(m[1]) % 12) + (m[3].toLowerCase().startsWith('p') ? 12 : 0);
    if (Number(m[1]) <= 12 && Number(m[2] ?? 0) < 60) return `${String(hour).padStart(2, '0')}:${m[2] ?? '00'}`;
  }
  m = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  if (/morning/i.test(text)) return '06:30';
  if (/evening/i.test(text)) return '18:00';
  return null;
}

export function readDays(text) {
  const t = text.toLowerCase();
  if (/week ?days/.test(t)) return [1, 2, 3, 4, 5];
  if (/weekends?/.test(t)) return [0, 6];
  const named = DAY_WORDS.flatMap(([w], i) => (new RegExp(`\\b${w}[a-z]*\\b`).test(t) ? [i] : []));
  return named.length ? named : [0, 1, 2, 3, 4, 5, 6];
}

export function readReminder(text) {
  const time = readTime(text) ?? '06:30';
  let what = text
    .replace(/^.*?\bremind(er)?s?( me)?\b/i, '')
    .replace(/\b(at|by|around)?\s*\d{1,2}([:.]\d{2})?\s*(am|pm|a\.m\.|p\.m\.)/gi, '')
    .replace(/\b(at|by|around)\s*\d{1,2}[:.]\d{2}/gi, '')
    .replace(/\b(every ?day|daily|each day|(on |every )?(week ?days?|weekends?)|tomorrow)\b/gi, '')
    .replace(/\b(in the |every |each )(morning|evening)s?\b/gi, '')
    .replace(/\b((on|every|and|each)\s+)*(sun|mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?)(day)?s?\b,?/gi, '')
    .replace(/^\s*(to|about|for|that|:|,)+\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s,.!?]+$/, '')
    .trim();
  if (what.length < 3) what = 'Time to move';
  return { text: (what[0].toUpperCase() + what.slice(1)).slice(0, 140), time, days: readDays(text) };
}

export function readMealTime(text, hour = new Date().getHours()) {
  if (/breakfast|before (a |my )?(long |morning )?(run|ride)|pre.?run|morning/i.test(text)) return 'breakfast';
  if (/lunch/i.test(text)) return 'lunch';
  if (/dinner|supper|tonight|evening/i.test(text)) return 'dinner';
  if (/snack|between meals|quick bite/i.test(text)) return 'snack';
  if (hour < 10) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 18) return 'snack';
  return 'dinner';
}

/** Safety topics are checked first and never reach a language model. */
export function intentOf(text) {
  if (has(text, CRISIS)) return 'crisis';
  if (has(text, URGENT)) return 'urgent';
  if (has(text, EATING)) return 'eating';
  if (has(text, ['remind', 'nudge me', 'alert me', 'wake me'])) return 'reminder';
  if (has(text, ['friend', 'partner', 'buddy', 'buddies', 'neighbo', 'near(by| me)', 'someone to', 'people to', 'run with', 'ride with', 'company'])) return 'friends';
  if (has(text, ['eat', 'food', 'meal', 'breakfast', 'lunch', 'dinner', 'snack', 'recipe', 'cook', 'diet', 'fuel', 'hungry'])) return 'food';
  if (has(text, ['my week', 'this week', 'how am i', 'how did i', 'progress', 'summary', 'stats', 'how far', 'how much', 'total'])) return 'progress';
  if (has(text, ['rest', 'tired', 'sore', 'recover', 'health', 'sleep', 'ache', 'pain', 'hurt', 'injur', 'hydrat', 'water', 'warm.?up', 'stretch', 'should i (run|ride|train|go)', 'train', 'sick', 'fever', 'cold', 'stress'])) return 'health';
  if (has(text, ['hi\\b', 'hello', 'hey', 'namaste', 'good (morning|evening|afternoon)'])) return 'greeting';
  if (has(text, ['thank', 'thanks'])) return 'thanks';
  return 'other';
}
