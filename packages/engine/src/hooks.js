import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectHtmlFiles } from './files.js';
import { checkHtml } from './runner.js';

/** @typedef {ReturnType<typeof import('./i18n.js').createTranslator>} Translate */
/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} IO */

// Folders that hold possessed markup on purpose. Paths are relative to the root.
const JUDGE_IGNORED_PREFIXES = ['fixtures/', 'packages/engine/test/'];
const MAX_DEPTH = 4;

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
 * @returns {string[]}
 */
export function collectPayloadPaths(payload) {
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
      if (s.length > 0 && s.length < 4096 && !/[\r\n\0]/.test(s) && /\.html?$/i.test(s)) found.push(s);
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
 * Is this root-relative path one that `hook judge` leaves alone?
 * @param {string} rel
 * @returns {boolean}
 */
export function isJudgeIgnored(rel) {
  if (JUDGE_IGNORED_PREFIXES.some((p) => rel.startsWith(p))) return true;
  return rel.split('/').includes('node_modules');
}

/**
 * `hexorcist hook judge`: check saved pages named in the payload.
 * @param {{ root: string, stdin: string, t: Translate, io: IO }} o
 * @returns {number} exit code
 */
export function runJudge({ root, stdin, t, io }) {
  const payload = parsePayload(stdin);
  if (payload === undefined) return 0;
  const files = resolveInRoot(collectPayloadPaths(payload), root).filter((f) => !isJudgeIgnored(f.rel));
  /** @type {string[]} */
  const blocks = [];
  let possessed = 0;
  let filesWithFindings = 0;
  for (const f of files) {
    let html;
    try {
      html = readFileSync(f.abs, 'utf8');
    } catch {
      continue;
    }
    const found = checkHtml(html, { t }).filter((x) => x.verdict === 'possessed');
    if (found.length > 0) filesWithFindings++;
    for (const x of found) {
      possessed++;
      blocks.push(judgeBlock(f.rel, x, t));
    }
  }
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
