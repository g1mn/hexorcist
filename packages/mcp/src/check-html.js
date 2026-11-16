import { checkHtml as runEngine } from 'hexorcist/src/runner.js';
import { buildReport } from 'hexorcist/src/cli.js';
import { createTranslator, isKnownLang } from 'hexorcist/src/i18n.js';

/** Largest accepted input, in UTF-8 bytes (2 MB). */
export const MAX_HTML_BYTES = 2 * 1024 * 1024;

/** File name used for the HTML string in the report. */
export const INPUT_NAME = 'input.html';

/**
 * @typedef {ReturnType<typeof buildReport>} Report
 * @typedef {{ isError: false, report: Report } | { isError: true, message: string }} CheckResult
 */

/**
 * Check an HTML string. Pure: no network, no file writes. Returns the same
 * report as `hexorcist check --json`, or an error message for bad input.
 * @param {unknown} html
 * @param {unknown} [lang]
 * @returns {CheckResult}
 */
export function checkHtml(html, lang) {
  if (typeof html !== 'string' || html.trim() === '') {
    return { isError: true, message: 'html is required and must be a non-empty string' };
  }
  if (Buffer.byteLength(html, 'utf8') > MAX_HTML_BYTES) {
    return { isError: true, message: `html is larger than ${MAX_HTML_BYTES} bytes` };
  }
  if (lang !== undefined && (typeof lang !== 'string' || !isKnownLang(lang))) {
    return { isError: true, message: `unknown lang: ${String(lang)}` };
  }
  const t = createTranslator(/** @type {string | undefined} */ (lang));
  const findings = runEngine(html, { t });
  return { isError: false, report: buildReport([{ file: INPUT_NAME, findings }]) };
}
