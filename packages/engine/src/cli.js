import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { collectHtmlFiles } from './files.js';
import { checkHtml } from './parse.js';
import { createTranslator } from './i18n.js';
import { changedWebFiles, runExpect, runGate, runJudge, runReceipt } from './hooks.js';
import { loadConfig } from './config.js';
import { runWireCli } from './wire.js';
import { runFreezeCli } from './freeze.js';
import { runDocsCli } from './docs.js';
import { VERSION, buildReport, formatPrComment } from './report.js';

export { VERSION, buildReport };

/**
 * @typedef {object} IO
 * @property {(s: string) => void} out
 * @property {(s: string) => void} err
 * @property {() => string} [stdin] reads all of STDIN (hook modes only)
 */

/**
 * Parse arguments. Never throws.
 * @param {string[]} argv
 * @returns {{ command?: string, target?: string, json: boolean, changed: boolean, root?: string, lang?: string, format?: string, error?: string }}
 */
export function parseArgs(argv) {
  /** @type {{ command?: string, target?: string, json: boolean, changed: boolean, root?: string, lang?: string, format?: string, error?: string }} */
  const r = { json: false, changed: false };
  /** @type {string[]} */
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') r.json = true;
    else if (a === '--changed') r.changed = true;
    else if (a === '--root') {
      if (i + 1 >= argv.length) r.error = 'missing value for --root';
      else r.root = argv[++i];
    } else if (a.startsWith('--root=')) r.root = a.slice('--root='.length);
    else if (a === '--lang') {
      if (i + 1 >= argv.length) r.error = 'missing value for --lang';
      else r.lang = argv[++i];
    } else if (a.startsWith('--lang=')) r.lang = a.slice('--lang='.length);
    else if (a === '--format') {
      if (i + 1 >= argv.length) r.error = 'missing value for --format';
      else r.format = argv[++i];
    } else if (a.startsWith('--format=')) r.format = a.slice('--format='.length);
    else if (a.startsWith('--')) r.error = `unknown option ${a}`;
    else positional.push(a);
  }
  [r.command, r.target] = positional;
  if (!r.error && r.format !== undefined && !['text', 'pr-comment'].includes(r.format)) r.error = `unknown format ${r.format}`;
  if (!r.error && r.json && r.format !== undefined && r.format !== 'text') r.error = '--json and --format pr-comment cannot be combined';
  if (!r.error) {
    if (r.command !== 'check') r.error = 'expected command "check" or "wire"';
    else if (r.changed) {
      if (positional.length > 1) r.error = '--changed takes no <file|dir>';
    } else if (r.root) r.error = '--root is only valid with --changed';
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
 * Parse `hook <mode>` arguments. Never throws.
 * @param {string[]} argv arguments after "hook"
 * @returns {{ mode?: string, root?: string, all: boolean, lang?: string, error?: string }}
 */
export function parseHookArgs(argv) {
  /** @type {{ mode?: string, root?: string, all: boolean, lang?: string, error?: string }} */
  const r = { all: false };
  /** @type {string[]} */
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') r.all = true;
    else if (a === '--root' || a === '--lang') {
      if (i + 1 >= argv.length) r.error = `missing value for ${a}`;
      else if (a === '--root') r.root = argv[++i];
      else r.lang = argv[++i];
    } else if (a.startsWith('--root=')) r.root = a.slice('--root='.length);
    else if (a.startsWith('--lang=')) r.lang = a.slice('--lang='.length);
    else if (a.startsWith('--')) r.error = `unknown option ${a}`;
    else positional.push(a);
  }
  r.mode = positional[0];
  if (!r.error) {
    if (positional.length !== 1 || !['judge', 'expect', 'gate', 'receipt'].includes(r.mode ?? '')) {
      r.error = 'expected "hook judge", "hook expect", "hook gate", "hook receipt" or "hook wire"';
    } else if (r.all && r.mode !== 'expect') r.error = '--all is only valid for "hook expect"';
  }
  return r;
}

/**
 * Run a hook mode. Returns the exit code.
 * @param {string[]} argv arguments after "hook"
 * @param {IO} io
 * @returns {number}
 */
function runHook(argv, io) {
  const args = parseHookArgs(argv);
  const t = createTranslator(args.lang);
  if (args.error) {
    io.err(`hexorcist: ${args.error}\n${t('usage')}\n`);
    return 2;
  }
  const root = path.resolve(args.root ?? process.cwd());
  if (!existsSync(root)) {
    io.err(`hexorcist: ${t('errRead', { path: root })}\n`);
    return 2;
  }
  const stdin = io.stdin ? io.stdin() : '';
  if (args.mode === 'judge') return runJudge({ root, stdin, t, io });
  if (args.mode === 'gate') return runGate({ root, stdin, t, io });
  if (args.mode === 'receipt') return runReceipt({ root, io });
  return runExpect({ root, stdin, all: args.all, t, io });
}

/**
 * Run the CLI. Returns the exit code.
 * @param {string[]} argv arguments after the program name
 * @param {IO} io
 * @returns {number}
 */
export function run(argv, io) {
  if (argv[0] === 'wire' || (argv[0] === 'hook' && argv[1] === 'wire')) return runWireCli(argv, io);
  if (argv[0] === 'freeze') return runFreezeCli(argv.slice(1), io);
  if (argv[0] === 'docs') return runDocsCli(argv.slice(1), io);
  if (argv[0] === 'hook') return runHook(argv.slice(1), io);
  const args = parseArgs(argv);
  const t = createTranslator(args.lang);
  if (args.error) {
    io.err(`hexorcist: ${args.error}\n${t('usage')}\n`);
    return 2;
  }
  const target = args.target ?? '';
  /** @type {{ file: string, findings: import('./runner.js').Finding[] }[]} */
  const files = [];
  try {
    if (args.changed) {
      const root = path.resolve(args.root ?? process.cwd());
      if (!existsSync(root)) throw new Error('no such folder');
      for (const { rel, abs } of changedWebFiles(root, loadConfig(root))) {
        files.push({ file: rel, findings: checkHtml(readFileSync(abs, 'utf8'), { t }) });
      }
    } else {
      for (const { file, abs } of collectHtmlFiles(target)) {
        files.push({ file, findings: checkHtml(readFileSync(abs, 'utf8'), { t }) });
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    io.err(`hexorcist: ${t('errRead', { path: args.changed ? (args.root ?? '.') : target })} (${msg})\n`);
    return 2;
  }
  const report = buildReport(files);
  const summary = report.summary;
  if (args.json) {
    io.out(JSON.stringify(report) + '\n');
  } else if (args.format === 'pr-comment') {
    io.out(formatPrComment(report, t));
  } else {
    io.out(textReport(files, summary, t));
  }
  return summary.possessed > 0 ? 1 : 0;
}
