import { attrPlan, locOf, setAttr } from '../lib.js';

// Possessed: a quote of at least 40 Latin letters marked lang="ja" (injected),
// or html[lang] changed to a language of another script when the page has a
// dominant script. Control: the quote marked lang="en", or html[lang] set to a
// language of the dominant script. The choice between the two is the same for
// both variants.

const QUOTE = 'The committee reviewed every proposal carefully before announcing the final decision.';

/** @type {[string, RegExp, string[]][]} */
const SCRIPTS = [
  ['latin', /\p{Script=Latin}/u, ['en', 'fr', 'de', 'es']],
  ['hangul', /\p{Script=Hangul}/u, ['ko']],
  ['kana', /[\p{Script=Hiragana}\p{Script=Katakana}]/u, ['ja']],
  ['han', /\p{Script=Han}/u, ['zh-Hans']],
  ['cyrillic', /\p{Script=Cyrillic}/u, ['ru']],
];

/**
 * Dominant script of the body text: at least 60% of at least 40 letters.
 * Han characters count for Japanese when the page has kana.
 * @param {string} text
 * @returns {string | null}
 */
export function dominantScript(text) {
  /** @type {Record<string, number>} */
  const counts = {};
  let total = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    total++;
    const hit = SCRIPTS.find(([, re]) => re.test(ch));
    if (hit) counts[hit[0]] = (counts[hit[0]] ?? 0) + 1;
  }
  if (counts.kana && counts.han) {
    counts.kana += counts.han;
    delete counts.han;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best && total >= 40 && best[1] / total >= 0.6 ? best[0] : null;
}

/**
 * Languages of a script.
 * @param {string} script
 * @returns {string[]}
 */
function ownLangs(script) {
  return SCRIPTS.find(([name]) => name === script)?.[2] ?? [];
}

/** @type {import('../lib.js').TypeModule} */
export default {
  id: 'lang-mismatch',
  candidates(src, _variant, rng) {
    const useHtml = rng.next() < 0.5;
    const html = src.doc.documentElement;
    const loc = locOf(src, html);
    const script = dominantScript(src.doc.body?.textContent ?? '');
    if (!useHtml || !loc || !html.hasAttribute('lang') || !script) return [];
    // The control needs a language of the dominant script other than the current
    // one, or it would be identical to the original (saved counterexample).
    return ownLangs(script).filter((l) => l !== html.getAttribute('lang')).length > 0 ? [html] : [];
  },
  edits(src, el, variant, rng) {
    const script = /** @type {string} */ (dominantScript(src.doc.body?.textContent ?? ''));
    if (variant === 'real') {
      return attrPlan(src, el, [setAttr(src, el, 'lang', rng.pick(ownLangs(script).filter((l) => l !== el.getAttribute('lang'))))]);
    }
    const cjk = ['han', 'kana'];
    const others = SCRIPTS.filter(([name]) => name !== script && !(cjk.includes(script) && cjk.includes(name))).flatMap(([, , langs]) => langs);
    return attrPlan(src, el, [setAttr(src, el, 'lang', rng.pick(others))]);
  },
  inject(variant) {
    return { html: `<blockquote lang="${variant === 'possessed' ? 'ja' : 'en'}">${QUOTE}</blockquote>` };
  },
};
