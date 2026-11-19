import en from '../locales/en.json' with { type: 'json' };
import ko from '../locales/ko.json' with { type: 'json' };
import ja from '../locales/ja.json' with { type: 'json' };
import zhHans from '../locales/zh-Hans.json' with { type: 'json' };
import zhHant from '../locales/zh-Hant.json' with { type: 'json' };
import es from '../locales/es.json' with { type: 'json' };
import fr from '../locales/fr.json' with { type: 'json' };
import de from '../locales/de.json' with { type: 'json' };
import pt from '../locales/pt.json' with { type: 'json' };
import vi from '../locales/vi.json' with { type: 'json' };

// Locale files are imported as JSON modules (no `node:fs`), so the same code
// runs in Node and in a browser.

export const LANGUAGES = ['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de', 'pt', 'vi'];

/** @type {Record<string, Record<string, string>>} */
const TABLES = { en, ko, ja, 'zh-Hans': zhHans, 'zh-Hant': zhHant, es, fr, de, pt, vi };

/** @type {Record<string, string>} */
const ALIASES = {
  zh: 'zh-Hans',
  'zh-cn': 'zh-Hans',
  'zh-sg': 'zh-Hans',
  'zh-tw': 'zh-Hant',
  'zh-hk': 'zh-Hant',
  'zh-mo': 'zh-Hant',
};

/**
 * Map a requested code to a supported language. Unknown codes give "en".
 * @param {string | undefined} code
 * @returns {string}
 */
export function resolveLang(code) {
  if (!code) return 'en';
  const lower = code.toLowerCase().replace('_', '-');
  const exact = LANGUAGES.find((l) => l.toLowerCase() === lower);
  if (exact) return exact;
  if (ALIASES[lower]) return ALIASES[lower];
  const prefix = lower.split('-')[0];
  return LANGUAGES.find((l) => l.toLowerCase() === prefix) ?? 'en';
}

/**
 * Is the code a supported language, an alias of one, or a regional variant
 * of one (for example "pt-BR")?
 * @param {string} code
 * @returns {boolean}
 */
export function isKnownLang(code) {
  const lower = code.toLowerCase().replace('_', '-');
  if (LANGUAGES.some((l) => l.toLowerCase() === lower) || ALIASES[lower]) return true;
  const prefix = lower.split('-')[0];
  return LANGUAGES.some((l) => l.toLowerCase() === prefix) || prefix === 'zh';
}

/**
 * @param {string} lang supported language code
 * @returns {Record<string, string>}
 */
function readLocale(lang) {
  return TABLES[lang];
}

/**
 * Build a translate function. Missing keys fall back to English.
 * @param {string | undefined} code
 * @returns {(key: string, params?: Record<string, string | number>) => string}
 */
export function createTranslator(code) {
  const lang = resolveLang(code);
  const en = readLocale('en');
  const table = lang === 'en' ? en : { ...en, ...readLocale(lang) };
  return (key, params = {}) => format(table[key] ?? key, params);
}

/**
 * Replace {name} placeholders.
 * @param {string} template
 * @param {Record<string, string | number>} params
 * @returns {string}
 */
export function format(template, params) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}
