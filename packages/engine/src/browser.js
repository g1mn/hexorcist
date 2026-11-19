import { checkDocument } from './runner.js';
import { speakLines } from './speech.js';
import { createTranslator } from './i18n.js';
import { diffSpeech } from './diff.js';

// Browser entry. Parses HTML with the browser's `DOMParser` (no script runs,
// no resource loads) and runs the same rules and the same approximate speech
// as the CLI. It never imports jsdom. In tests a jsdom window's `DOMParser`
// can be passed in.

export { diffSpeech };

/** Largest input accepted, in characters. */
export const MAX_HTML = 2 * 1024 * 1024;

/**
 * `label-in-name` → `fixLabelInName`.
 * @param {string} id
 * @returns {string}
 */
export function fixKey(id) {
  return 'fix' + id.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
}

/**
 * @typedef {new () => { parseFromString(s: string, type: DOMParserSupportedType): Document }} ParserCtor
 */

/**
 * Parse an HTML string into a document.
 * @param {string} html
 * @param {ParserCtor} [Parser] defaults to the global `DOMParser`
 * @returns {Document}
 */
export function parseInBrowser(html, Parser) {
  const P = Parser ?? /** @type {ParserCtor | undefined} */ (/** @type {any} */ (globalThis).DOMParser);
  if (!P) throw new Error('DOMParser is not available');
  return new P().parseFromString(html, 'text/html');
}

/**
 * Judge one HTML string: possessed findings (localized, with the fix hint)
 * and the approximate spoken lines.
 * @param {string} html
 * @param {{ lang?: string, Parser?: ParserCtor, file?: string }} [options]
 * @returns {{ findings: (import('./runner.js').Finding[] & { fix?: string }[]), lines: string[] }}
 */
export function judgeHtml(html, options = {}) {
  const t = createTranslator(options.lang);
  const doc = parseInBrowser(html, options.Parser);
  const { findings } = checkDocument(doc, { file: options.file, t });
  return {
    findings: findings.map((f) => ({ ...f, fix: t(fixKey(f.rule)) })),
    lines: speakLines(doc),
  };
}

/**
 * Judge the HTML before and after a change.
 * @param {string} before
 * @param {string} after
 * @param {{ lang?: string, Parser?: ParserCtor }} [options]
 */
export function judgePair(before, after, options = {}) {
  const b = judgeHtml(before, options);
  const a = judgeHtml(after, options);
  const diff = diffSpeech(b.lines, a.lines);
  const possessed = a.findings.filter((f) => f.verdict === 'possessed').length;
  return {
    approximate: /** @type {true} */ (true),
    before: b,
    after: a,
    diff,
    summary: {
      findings: a.findings.length,
      possessed,
      added: diff.filter((d) => d.type === 'added').length,
      removed: diff.filter((d) => d.type === 'removed').length,
    },
  };
}
