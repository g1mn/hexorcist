import { readFileSync } from 'node:fs';
import { collectHtmlFiles } from './files.js';
import { checkHtml } from './runner.js';
import { createTranslator } from './i18n.js';

export const VERSION = '0.1.0';

/**
 * @typedef {object} IO
 * @property {(s: string) => void} out
 * @property {(s: string) => void} err
 */

/**
 * Parse arguments. Never throws.
 * @param {string[]} argv
 * @returns {{ command?: string, target?: string, json: boolean, lang?: string, error?: string }}
 */
export function parseArgs(argv) {
  /** @type {{ command?: string, target?: string, json: boolean, lang?: string, error?: string }} */
  const r = { json: false };
  /** @type {string[]} */
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') r.json = true;
    else if (a === '--lang') {
      if (i + 1 >= argv.length) r.error = 'missing value for --lang';
      else r.lang = argv[++i];
    } else if (a.startsWith('--lang=')) r.lang = a.slice('--lang='.length);
    else if (a.startsWith('--')) r.error = `unknown option ${a}`;
    else positional.push(a);
  }
  [r.command, r.target] = positional;
  if (!r.error) {
    if (r.command !== 'check') r.error = 'expected command "check"';
    else if (!r.target || positional.length > 2) r.error = 'expected exactly one <file|dir>';
  }
  return r;
}

/**
 * Plain text report with the two views side by side.
 * @param {{ file: string, findings: import('./runner.js').Finding[] }[]} files
 * @param {{ files: number, findings: number, possessed: number }} summary
 * @param {ReturnType<typeof createTranslator>} t
 * @returns {string}
 */
function textReport(files, summary, t) {
  /** @type {string[]} */
  const lines = [];
  const left = t('headingChecker');
  const right = t('headingReader');
  for (const f of files) {
    for (const x of f.findings) {
      const width = Math.max(left.length, ...x.checkerSees.split('\n').map((s) => s.length)) + 2;
      lines.push(`${f.file}  ${x.selector}  [${x.rule}, WCAG ${x.wcag}]`);
      lines.push(`  ${x.message}`);
      if (x.visibleText) lines.push(`  ${t('visibleText')}: "${x.visibleText}"`);
      lines.push(`  ${left.padEnd(width)}| ${right}`);
      lines.push(`  ${x.checkerSees.padEnd(width)}| ${x.readerSays}`);
      lines.push('');
    }
  }
  if (summary.possessed === 0) lines.push(t('nothingPossessed'));
  lines.push(t('summary', summary));
  lines.push(t('approximateNote'));
  return lines.join('\n') + '\n';
}

/**
 * Run the CLI. Returns the exit code.
 * @param {string[]} argv arguments after the program name
 * @param {IO} io
 * @returns {number}
 */
export function run(argv, io) {
  const args = parseArgs(argv);
  const t = createTranslator(args.lang);
  if (args.error) {
    io.err(`hexorcist: ${args.error}\n${t('usage')}\n`);
    return 2;
  }
  const target = /** @type {string} */ (args.target);
  /** @type {{ file: string, findings: import('./runner.js').Finding[] }[]} */
  const files = [];
  try {
    for (const { file, abs } of collectHtmlFiles(target)) {
      files.push({ file, findings: checkHtml(readFileSync(abs, 'utf8'), { t }) });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    io.err(`hexorcist: ${t('errRead', { path: target })} (${msg})\n`);
    return 2;
  }
  const findings = files.reduce((n, f) => n + f.findings.length, 0);
  const possessed = files.reduce(
    (n, f) => n + f.findings.filter((x) => x.verdict === 'possessed').length,
    0,
  );
  const summary = { files: files.length, findings, possessed };
  if (args.json) {
    io.out(JSON.stringify({ tool: 'hexorcist', version: VERSION, approximate: true, files, summary }) + '\n');
  } else {
    io.out(textReport(files, summary, t));
  }
  return possessed > 0 ? 1 : 0;
}
