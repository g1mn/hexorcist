import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkHtml as runEngine, parseHtml } from 'hexorcist/src/parse.js';
import { speakLines } from 'hexorcist/src/speech.js';
import { rules } from 'hexorcist/src/rules/index.js';
import { buildReport } from 'hexorcist/src/cli.js';
import { createTranslator, isKnownLang } from 'hexorcist/src/i18n.js';
import { hasConfiguredExtension, loadConfig } from 'hexorcist/src/config.js';
import { fixKeyOf } from 'hexorcist/src/wire.js';
import { checkHtml, MAX_HTML_BYTES } from './check-html.js';

/** Repository root: three folders above this file (packages/mcp/src). */
export const DEFAULT_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/**
 * @typedef {{ isError: false, text: string, structured: Record<string, unknown> }} ToolOk
 * @typedef {{ isError: true, message: string }} ToolErr
 * @typedef {ToolOk | ToolErr} ToolResult
 */

/**
 * @param {string} message
 * @returns {ToolErr}
 */
const fail = (message) => ({ isError: true, message });

/**
 * Validate an optional language code.
 * @param {unknown} lang
 * @returns {string | null} error message, or null when valid
 */
function langError(lang) {
  if (lang === undefined) return null;
  if (typeof lang !== 'string' || !isKnownLang(lang)) return `unknown lang: ${String(lang)}`;
  return null;
}

/**
 * Validate an HTML string.
 * @param {unknown} html
 * @returns {string | null}
 */
function htmlError(html) {
  if (typeof html !== 'string' || html.trim() === '') return 'html is required and must be a non-empty string';
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) return `html is larger than ${MAX_HTML_BYTES} bytes`;
  return null;
}

/**
 * Is `child` the same as or inside `parent` (both absolute, real paths)?
 * @param {string} parent
 * @param {string} child
 */
function isInside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * Check one file of the repository. Read-only: writes no state.
 * @param {string} root repository root
 * @param {unknown} rel path relative to the root
 * @param {unknown} [lang]
 * @returns {ToolResult}
 */
export function checkPath(root, rel, lang) {
  if (typeof rel !== 'string' || rel.trim() === '') return fail('path must be a non-empty string');
  const le = langError(lang);
  if (le) return fail(le);
  if (path.isAbsolute(rel)) return fail('path must be relative to the repository root');
  const realRoot = realpathSync(root);
  const abs = path.resolve(realRoot, rel);
  if (!isInside(realRoot, abs)) return fail('path is outside the repository root');
  if (!existsSync(abs)) return fail(`no such file: ${rel}`);
  const real = realpathSync(abs);
  if (!isInside(realRoot, real)) return fail('path is outside the repository root');
  if (!statSync(real).isFile()) return fail(`not a file: ${rel}`);
  const config = loadConfig(realRoot);
  if (!hasConfiguredExtension(real, config)) {
    return fail(`path must end in one of: ${config.extensions.join(', ')}`);
  }
  if (statSync(real).size > MAX_HTML_BYTES) return fail(`file is larger than ${MAX_HTML_BYTES} bytes`);
  const t = createTranslator(/** @type {string | undefined} */ (lang));
  const file = path.relative(realRoot, real).split(path.sep).join('/');
  const findings = runEngine(readFileSync(real, 'utf8'), { t });
  const report = buildReport([{ file, findings }]);
  return { isError: false, text: JSON.stringify(report), structured: report };
}

/**
 * The `check` tool: exactly one of `html` and `path`.
 * @param {string} root
 * @param {{ html?: unknown, path?: unknown, lang?: unknown }} args
 * @returns {ToolResult}
 */
export function checkInput(root, args) {
  const hasHtml = args.html !== undefined;
  const hasPath = args.path !== undefined;
  if (hasHtml === hasPath) return fail('give exactly one of html or path');
  if (hasPath) return checkPath(root, args.path, args.lang);
  const r = checkHtml(args.html, args.lang);
  if (r.isError) return fail(r.message);
  return { isError: false, text: JSON.stringify(r.report), structured: r.report };
}

/**
 * Path of the bugfix spec of a rule, relative to the repository root.
 * @param {string} root
 * @param {string} id
 * @returns {string}
 */
export function specPathOf(root, id) {
  const own = `.kiro/specs/possessed-${id}/bugfix.md`;
  if (existsSync(path.join(root, own))) return own;
  return '.kiro/specs/possessed-field-patterns/bugfix.md';
}

/**
 * `label-in-name` → `LabelInName`.
 * @param {string} id
 */
const pascalOf = (id) => fixKeyOf(id).slice('fix'.length);

/**
 * The `explain` tool.
 * @param {string} root
 * @param {unknown} id
 * @param {unknown} [lang]
 * @returns {ToolResult}
 */
export function explainRule(root, id, lang) {
  const le = langError(lang);
  if (le) return fail(le);
  const rule = rules.find((r) => r.id === id);
  if (!rule) return fail(`unknown rule: ${String(id)}; known rules: ${rules.map((r) => r.id).join(', ')}`);
  const t = createTranslator(/** @type {string | undefined} */ (lang));
  const p = pascalOf(rule.id);
  const structured = {
    rule: rule.id,
    wcag: rule.wcag,
    basis: `WCAG ${rule.wcag}`,
    checkerSees: t(`explainChecker${p}`),
    readerSays: t(`explainReader${p}`),
    approximate: true,
    fix: t(fixKeyOf(rule.id)),
    spec: specPathOf(root, rule.id),
  };
  const text = [
    rule.id,
    `${t('explainBasis')}: ${structured.basis}`,
    `${t('headingChecker')}: ${structured.checkerSees}`,
    `${t('headingReader')}: ${structured.readerSays}`,
    `${t('explainFix')}: ${structured.fix}`,
    `${t('explainSpec')}: ${structured.spec}`,
    t('approximateNote'),
  ].join('\n');
  return { isError: false, text, structured };
}

/**
 * The `speak` tool.
 * @param {unknown} html
 * @param {unknown} [selector]
 * @param {unknown} [lang]
 * @returns {ToolResult}
 */
export function speakHtml(html, selector, lang) {
  const he = htmlError(html);
  if (he) return fail(he);
  const le = langError(lang);
  if (le) return fail(le);
  const doc = parseHtml(/** @type {string} */ (html));
  /** @type {Document | Element} */
  let target = doc;
  if (selector !== undefined) {
    if (typeof selector !== 'string' || selector.trim() === '') return fail('selector must be a non-empty string');
    /** @type {Element | null} */
    let el;
    try {
      el = doc.querySelector(selector);
    } catch {
      return fail(`invalid selector: ${selector}`);
    }
    if (!el) return fail(`no element matches: ${selector}`);
    target = el;
  }
  const t = createTranslator(/** @type {string | undefined} */ (lang));
  const lines = speakLines(target);
  const note = t('approximateNote');
  return { isError: false, text: [...lines, note].join('\n'), structured: { lines, approximate: true, note } };
}
