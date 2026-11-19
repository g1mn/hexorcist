import { readFileSync } from 'node:fs';
import { selectorOf } from '../a11y.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

/** @type {{ pageMinLetters: number, elementMinLetters: number, dominantShare: number, scripts: Record<string, string[]> }} */
const DATA = JSON.parse(readFileSync(new URL('../data/lang-scripts.json', import.meta.url), 'utf8'));

const WELL_FORMED = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
const SCRIPT_SUBTAGS = /** @type {Record<string, string>} */ ({ latn: 'Latin', cyrl: 'Cyrillic', arab: 'Arabic' });
const SKIP_TAGS = new Set(['script', 'style', 'template', 'noscript']);

/** Scripts named in the table, each with a Unicode script property test. */
const SCRIPTS = [...new Set(Object.values(DATA.scripts).flat())].map((name) => ({
  name,
  re: new RegExp(`^\\p{Script=${name}}$`, 'u'),
}));

/**
 * Scripts a well-formed `lang` is written in, or null when the tag is
 * malformed or its primary subtag is not in the table.
 * @param {string} lang
 * @returns {string[] | null}
 */
export function scriptsOfLang(lang) {
  if (!WELL_FORMED.test(lang)) return null;
  const parts = lang.toLowerCase().split('-');
  if (!Object.hasOwn(DATA.scripts, parts[0])) return null;
  const sub = parts.slice(1).find((p) => p.length === 4 && Object.hasOwn(SCRIPT_SUBTAGS, p));
  return sub ? [SCRIPT_SUBTAGS[sub]] : DATA.scripts[parts[0]];
}

/**
 * Letters per named script and the total number of letters, in the text of
 * a subtree. Subtrees with their own `lang` and non-text tags are skipped.
 * @param {Element} root
 * @returns {{ total: number, counts: Map<string, number> }}
 */
function countLetters(root) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  let total = 0;
  /** @param {Element} node */
  const walk = (node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        for (const ch of child.textContent ?? '') {
          if (!/\p{L}/u.test(ch)) continue;
          total++;
          const s = SCRIPTS.find((x) => x.re.test(ch));
          if (s) counts.set(s.name, (counts.get(s.name) ?? 0) + 1);
        }
      } else if (child.nodeType === 1) {
        const c = /** @type {Element} */ (child);
        if (SKIP_TAGS.has(c.localName) || c.hasAttribute('lang')) continue;
        walk(c);
      }
    }
  };
  walk(root);
  return { total, counts };
}

/**
 * @param {Element} root
 * @param {string} lang
 * @param {number} min
 * @param {string} wcag
 * @param {Element} target element named by the finding
 * @returns {RawFinding | null}
 */
function judge(root, lang, min, wcag, target) {
  const scripts = scriptsOfLang(lang);
  if (!scripts) return null;
  const { total, counts } = countLetters(root);
  if (total < min) return null;
  let top = '';
  let topCount = 0;
  for (const [name, n] of counts) {
    if (n > topCount || (n === topCount && name < top)) {
      top = name;
      topCount = n;
    }
  }
  if (top === '' || topCount / total < DATA.dominantShare) return null;
  if (scripts.includes(top)) return null;
  return {
    rule: 'lang-mismatch',
    wcag,
    verdict: 'possessed',
    selector: selectorOf(target),
    visibleText: '',
    checkerKey: 'checkerLangPresent',
    readerSays: '',
    readerKey: 'readerWrongVoice',
    messageKey: 'langMismatch',
    params: { lang, script: top, share: String(Math.floor((topCount / total) * 100)), letters: String(total) },
  };
}

export default {
  id: 'lang-mismatch',
  wcag: '3.1.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    const html = doc.documentElement;
    const body = doc.body;
    const pageLang = html.getAttribute('lang');
    if (pageLang !== null && body) {
      const f = judge(body, pageLang, DATA.pageMinLetters, '3.1.1', html);
      // `body` with its own lang has no page text of its own.
      if (f && !body.hasAttribute('lang')) findings.push(f);
    }
    for (const el of Array.from(doc.querySelectorAll('[lang]'))) {
      if (el === html) continue;
      const f = judge(el, el.getAttribute('lang') ?? '', DATA.elementMinLetters, '3.1.2', el);
      if (f) findings.push(f);
    }
    return findings;
  },
};
