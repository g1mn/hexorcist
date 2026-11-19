import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectHtmlFiles } from './files.js';
import { checkHtml } from './runner.js';
import { rules } from './rules/index.js';
import { changedFiles, headCommit } from './git.js';
import { hasConfiguredExtension, isIgnored, loadConfig } from './config.js';

/** @typedef {ReturnType<typeof import('./i18n.js').createTranslator>} Translate */
/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} IO */
/** @typedef {import('./config.js').Config} Config */

const MAX_DEPTH = 4;
export const STATE_DIR = '.hexorcist';
export const STATE_PATH = `${STATE_DIR}/last-check.json`;
export const TOOL_VERSION = '0.1.0';

/** @type {Record<string, string>} */
const FIX_KEY = {
  'label-in-name': 'fixLabelInName',
  'alt-filename-duplicate': 'fixAltFilenameDuplicate',
  'generic-name': 'fixGenericName',
  'name-prohibited': 'fixNameProhibited',
  'interactive-not-focusable': 'fixInteractiveNotFocusable',
};

/**
 * Parse a hook payload. Empty or invalid JSON gives undefined.
 * @param {string} text
 * @returns {unknown}
 */
export function parsePayload(text) {
  if (text.trim() === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Every string in the payload, up to depth 4, that looks like a path ending
 * in `.html` or `.htm`.
 * @param {unknown} payload
 * @param {Config} [config] when given, its extensions replace `.html`/`.htm`
 * @returns {string[]}
 */
export function collectPayloadPaths(payload, config) {
  /** @type {string[]} */
  const found = [];
  /**
   * @param {unknown} v
   * @param {number} depth
   */
  const walk = (v, depth) => {
    if (depth > MAX_DEPTH) return;
    if (typeof v === 'string') {
      const s = v.trim();
      if (s.length > 0 && s.length < 4096 && !/[\r\n\0]/.test(s)) {
        if (config ? hasConfiguredExtension(s, config) : /\.html?$/i.test(s)) found.push(s);
      }
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
    } else if (v !== null && typeof v === 'object') {
      for (const x of Object.values(v)) walk(x, depth + 1);
    }
  };
  walk(payload, 0);
  return found;
}

/**
 * Resolve candidate paths inside the root. Drops missing files and files
 * outside the root. Returns sorted, unique, root-relative POSIX paths.
 * @param {string[]} candidates
 * @param {string} root
 * @returns {{ rel: string, abs: string }[]}
 */
export function resolveInRoot(candidates, root) {
  const realRoot = realpathSync(root);
  /** @type {Map<string, string>} */
  const out = new Map();
  for (const c of candidates) {
    let p = c;
    if (/^file:\/\//i.test(p)) {
      try {
        p = fileURLToPath(p);
      } catch {
        continue;
      }
    }
    const abs = path.resolve(realRoot, p);
    let real;
    try {
      real = realpathSync(abs);
      if (!statSync(real).isFile()) continue;
    } catch {
      continue;
    }
    const rel = path.relative(realRoot, real);
    if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) continue;
    out.set(rel.split(path.sep).join('/'), real);
  }
  return [...out.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([rel, abs]) => ({ rel, abs }));
}

/**
 * @typedef {object} StateFinding
 * @property {string} rule
 * @property {string} file
 * @property {string} selector
 * @property {string} checkerSees
 * @property {string} readerSays
 * @property {string} verdict
 */

/**
 * @typedef {object} State
 * @property {string} checkedAt
 * @property {string[]} files
 * @property {{ files: number, findings: number, possessed: number }} summary
 * @property {StateFinding[]} findings
 */

/**
 * Root-relative web files that are not ignored, from candidate paths.
 * @param {string[]} candidates
 * @param {string} root
 * @param {Config} config
 */
function judgeable(candidates, root, config) {
  return resolveInRoot(candidates, root).filter(
    (f) => hasConfiguredExtension(f.rel, config) && !isIgnored(f.rel, config),
  );
}

/**
 * Files git reports as changed, filtered by the configuration.
 * @param {string} root
 * @param {Config} config
 */
export function changedWebFiles(root, config) {
  return judgeable(changedFiles(root), root, config);
}

/**
 * Read the state file. Missing or unreadable gives null.
 * @param {string} root
 * @returns {State | null}
 */
export function readState(root) {
  try {
    const doc = JSON.parse(readFileSync(path.join(root, STATE_PATH), 'utf8'));
    if (doc && typeof doc === 'object' && Array.isArray(doc.findings) && Array.isArray(doc.files)) return doc;
  } catch {
    // fall through
  }
  return null;
}

/**
 * `hexorcist hook judge`: check saved pages named in the payload, or the
 * changed files when the payload names none. Writes the state file.
 * @param {{ root: string, stdin: string, t: Translate, io: IO }} o
 * @returns {number} exit code
 */
export function runJudge({ root, stdin, t, io }) {
  const config = loadConfig(root);
  const named = judgeable(collectPayloadPaths(parsePayload(stdin), config), root, config);
  const files = named.length > 0 ? named : changedWebFiles(root, config);
  /** @type {string[]} */
  const blocks = [];
  /** @type {StateFinding[]} */
  const checked = [];
  let possessed = 0;
  let filesWithFindings = 0;
  for (const f of files) {
    let html;
    try {
      html = readFileSync(f.abs, 'utf8');
    } catch {
      continue;
    }
    const all = checkHtml(html, { t });
    const found = all.filter((x) => x.verdict === 'possessed');
    if (found.length > 0) filesWithFindings++;
    for (const x of all) {
      checked.push({
        rule: x.rule,
        file: f.rel,
        selector: x.selector,
        checkerSees: x.checkerSees,
        readerSays: x.readerSays,
        verdict: x.verdict,
      });
    }
    for (const x of found) {
      possessed++;
      blocks.push(judgeBlock(f.rel, x, t));
    }
  }
  writeState(root, files.map((f) => f.rel), checked);
  if (possessed === 0) return 0;
  io.err(
    blocks.join('\n') +
      '\n' +
      t('hookSummary', { possessed, files: filesWithFindings }) +
      '\n' +
      t('approximateNote') +
      '\n',
  );
  return 1;
}

/**
 * Merge the checked files into `.hexorcist/last-check.json`. Findings of other
 * files stay while those files still exist.
 * @param {string} root
 * @param {string[]} checkedFiles
 * @param {StateFinding[]} checkedFindings
 */
function writeState(root, checkedFiles, checkedFindings) {
  const old = readState(root);
  const redone = new Set(checkedFiles);
  const keptFindings = (old?.findings ?? []).filter((f) => !redone.has(f.file) && existsSync(path.join(root, f.file)));
  const keptFiles = (old?.files ?? []).filter((f) => !redone.has(f) && existsSync(path.join(root, f)));
  const findings = [...keptFindings, ...checkedFindings].sort((a, b) =>
    a.file === b.file ? 0 : a.file < b.file ? -1 : 1,
  );
  const fileList = [...new Set([...keptFiles, ...checkedFiles])].sort();
  /** @type {State} */
  const state = {
    checkedAt: new Date().toISOString(),
    files: fileList,
    summary: {
      files: fileList.length,
      findings: findings.length,
      possessed: findings.filter((f) => f.verdict === 'possessed').length,
    },
    findings,
  };
  mkdirSync(path.join(root, STATE_DIR), { recursive: true });
  writeFileSync(path.join(root, STATE_PATH), JSON.stringify(state, null, 2) + '\n');
}

/**
 * Does a shell command string run `git commit`?
 * @param {string} command
 * @returns {boolean}
 */
export function runsGitCommit(command) {
  return /(?:^|[;&|(`])\s*git(?:\s+(?:-[Cc]\s+\S+|--?[\w-]+(?:=\S+)?))*\s+commit(?=\s|$|[;&|)`])/.test(command);
}

/**
 * Every string of a value up to depth 4.
 * @param {unknown} v
 * @param {number} [depth]
 * @returns {string[]}
 */
function strings(v, depth = 0) {
  if (depth > MAX_DEPTH) return [];
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap((x) => strings(x, depth + 1));
  if (v !== null && typeof v === 'object') return Object.values(v).flatMap((x) => strings(x, depth + 1));
  return [];
}

/**
 * `hexorcist hook gate`: block `git commit` while the last judgement found
 * possessed findings. Writes nothing.
 * @param {{ root: string, stdin: string, t: Translate, io: IO }} o
 * @returns {number} exit code
 */
export function runGate({ root, stdin, t, io }) {
  const payload = parsePayload(stdin);
  if (payload === null || typeof payload !== 'object') return 0;
  const toolInput = /** @type {Record<string, unknown>} */ (payload).tool_input;
  if (!strings(toolInput).some(runsGitCommit)) return 0;
  const state = readState(root);
  if (!state) return 0;
  const config = loadConfig(root);
  const possessed = state.findings.filter((f) => f.verdict === 'possessed' && !isIgnored(f.file, config));
  if (possessed.length === 0) return 0;
  const files = new Set(possessed.map((f) => f.file));
  const lines = [t('gateBlocked', { possessed: possessed.length, files: files.size })];
  for (const f of possessed) {
    lines.push(`  ${f.file}  ${f.selector}  [${f.rule}]`);
    lines.push(`    ${t('hookHeadingChecker')}: ${f.checkerSees}`);
    lines.push(`    ${t('hookHeadingReader')}: ${f.readerSays}`);
  }
  lines.push(t('gateWayOut'));
  lines.push(t('approximateNote'));
  io.err(lines.join('\n') + '\n');
  return 2;
}

/**
 * `hexorcist hook receipt`: write a receipt for this run. Always exit 0.
 * @param {{ root: string, io: IO }} o
 * @returns {number} exit code
 */
export function runReceipt({ root, io }) {
  const rulesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'rules');
  const ruleList = rules.map((r) => {
    let sha256 = null;
    try {
      sha256 = createHash('sha256').update(readFileSync(path.join(rulesDir, `${r.id}.js`))).digest('hex');
    } catch {
      sha256 = null;
    }
    return { id: r.id, sha256 };
  });
  const state = readState(root);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const rel = `${STATE_DIR}/receipts/${stamp}.json`;
  const doc = {
    approximate: true,
    head: headCommit(root),
    lastCheck: state ? { checkedAt: state.checkedAt, ...state.summary } : null,
    rules: ruleList,
    tool: 'hexorcist',
    version: TOOL_VERSION,
  };
  try {
    mkdirSync(path.join(root, STATE_DIR, 'receipts'), { recursive: true });
    writeFileSync(path.join(root, rel), JSON.stringify(doc, null, 2) + '\n');
  } catch (e) {
    io.err(`hexorcist: receipt not written (${e instanceof Error ? e.message : String(e)})\n`);
    return 0;
  }
  io.out(`receipt ${rel} possessed=${state?.summary?.possessed ?? 0} rules=${ruleList.length}\n`);
  return 0;
}

/**
 * One finding with the two views side by side and the fix hint.
 * @param {string} rel
 * @param {import('./runner.js').Finding} x
 * @param {Translate} t
 * @returns {string}
 */
function judgeBlock(rel, x, t) {
  const left = t('hookHeadingChecker');
  const right = t('hookHeadingReader');
  const width = Math.max(left.length, x.checkerSees.length) + 2;
  const lines = [
    `hexorcist: ${rel}  ${x.selector}  [${x.rule}, WCAG ${x.wcag}]`,
    `  ${x.message}`,
  ];
  if (x.visibleText) lines.push(`  ${t('visibleText')}: "${x.visibleText}"`);
  lines.push(`  ${left.padEnd(width)}| ${right}`);
  lines.push(`  ${x.checkerSees.padEnd(width)}| ${x.readerSays}`);
  const fix = FIX_KEY[x.rule];
  if (fix) lines.push(`  ${t('hookFix')}: ${t(fix)}`);
  return lines.join('\n') + '\n';
}

/**
 * @typedef {object} Expectation
 * @property {'possessed' | 'real' | 'other'} kind
 * @property {string[]} rules
 * @property {number} possessed
 * @property {true} [mismatch]
 */

/**
 * Expectation entry for one fixture file.
 * @param {string} rel root-relative path
 * @param {string} abs
 * @returns {Expectation}
 */
export function expectationFor(rel, abs) {
  const base = path.posix.basename(rel).toLowerCase();
  /** @type {Expectation['kind']} */
  const kind = base === 'possessed.html' ? 'possessed' : base === 'real.html' ? 'real' : 'other';
  const found = checkHtml(readFileSync(abs, 'utf8')).filter((f) => f.verdict === 'possessed');
  const rules = [...new Set(found.map((f) => f.rule))].sort();
  /** @type {Expectation} */
  const e = { kind, rules, possessed: found.length };
  if ((kind === 'possessed' && found.length === 0) || (kind === 'real' && found.length > 0)) e.mismatch = true;
  return e;
}

/**
 * Fresh expectations for every `*.html` under `<root>/fixtures`.
 * @param {string} root
 * @returns {Record<string, Expectation>}
 */
export function computeExpectations(root) {
  const dir = path.join(root, 'fixtures');
  /** @type {Record<string, Expectation>} */
  const out = {};
  if (!existsSync(dir)) return out;
  for (const { file, abs } of collectHtmlFiles(dir)) {
    const rel = `fixtures/${file}`;
    out[rel] = expectationFor(rel, abs);
  }
  return out;
}

/**
 * JSON with sorted keys at every level, two-space indent, trailing newline.
 * @param {unknown} value
 * @returns {string}
 */
export function stableStringify(value) {
  /** @param {unknown} v @returns {unknown} */
  const sort = (v) => {
    if (Array.isArray(v)) return v.map(sort);
    if (v !== null && typeof v === 'object') {
      /** @type {Record<string, unknown>} */
      const o = {};
      for (const k of Object.keys(v).sort()) o[k] = sort(/** @type {Record<string, unknown>} */ (v)[k]);
      return o;
    }
    return v;
  };
  return JSON.stringify(sort(value), null, 2) + '\n';
}

export const EXPECTED_PATH = 'fixtures/expected.json';

/**
 * `hexorcist hook expect`: keep `fixtures/expected.json` in step.
 * @param {{ root: string, stdin: string, all: boolean, t: Translate, io: IO }} o
 * @returns {number} exit code
 */
export function runExpect({ root, stdin, all, t, io }) {
  const target = path.join(root, EXPECTED_PATH);
  const named = all
    ? []
    : resolveInRoot(collectPayloadPaths(parsePayload(stdin)), root).filter(
        (f) => f.rel.startsWith('fixtures/') && /\.html$/i.test(f.rel),
      );
  /** @type {Record<string, Expectation>} */
  let entries;
  if (named.length === 0) {
    entries = computeExpectations(root);
  } else {
    entries = {};
    let loaded = false;
    try {
      const old = JSON.parse(readFileSync(target, 'utf8'));
      if (old && typeof old === 'object' && !Array.isArray(old)) {
        entries = old;
        loaded = true;
      }
    } catch {
      loaded = false;
    }
    // No usable file yet: start from a full scan.
    if (!loaded) entries = computeExpectations(root);
    for (const rel of Object.keys(entries)) {
      if (!existsSync(path.join(root, rel))) delete entries[rel];
    }
    for (const f of named) entries[f.rel] = expectationFor(f.rel, f.abs);
  }
  const text = stableStringify(entries);
  let current = null;
  try {
    current = readFileSync(target, 'utf8');
  } catch {
    current = null;
  }
  if (current !== text) writeFileSync(target, text);
  const mismatches = Object.entries(entries).filter(([, e]) => e.mismatch === true);
  const line = `expected ${EXPECTED_PATH} files=${Object.keys(entries).length} mismatches=${mismatches.length}\n`;
  if (mismatches.length > 0) {
    io.err(
      mismatches
        .map(([rel, e]) => t('expectMismatch', { path: rel, kind: e.kind, possessed: e.possessed }))
        .join('\n') +
        '\n' +
        line,
    );
    return 1;
  }
  io.out(line);
  return 0;
}
