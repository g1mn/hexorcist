import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTranslator } from './i18n.js';
import { listRuleIds } from './wire.js';

// `hexorcist freeze --write|--check`. Like `wire`, this module never imports a
// rule file: it reads them as text, so it works while a rule file is broken.

/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} IO */

export const ENGINE_SRC = 'packages/engine/src';
export const FROZEN_FILE = 'rules/FROZEN.txt';
export const FROZEN_DEPS_FILE = 'rules/FROZEN-DEPS.txt';

/** Entry modules besides the rules: the rule runner, which exports `checkDocument`. */
export const ENTRY_MODULES = ['runner.js'];

const REGISTRY = 'rules/index.js';

export const FROZEN_HEADER =
  'Rules listed here were frozen before the benchmark was built; changing one invalidates the ' +
  'benchmark numbers until the benchmark is run again and the change is stated in the README.';

/**
 * sha256 of a file, hex.
 * @param {string} abs
 * @returns {string}
 */
export function sha256File(abs) {
  return createHash('sha256').update(readFileSync(abs)).digest('hex');
}

/**
 * Rule ids imported by the generated registry, sorted.
 * @param {string} src absolute path of packages/engine/src
 * @returns {string[]}
 */
export function registryIds(src) {
  const file = path.join(src, REGISTRY);
  if (!existsSync(file)) return [];
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/^import\s+\w+\s+from\s+'\.\/([a-z0-9-]+)\.js';/gm)].map((m) => m[1]).sort();
}

/**
 * Relative specifiers a module loads: static `import`/`export ... from`,
 * side-effect imports, and `new URL('<relative>', import.meta.url)` reads.
 * Bare specifiers (npm packages, node built-ins) are left out.
 * @param {string} text
 * @returns {string[]}
 */
export function relativeSpecifiers(text) {
  // Drop comments so that JSDoc `import('./x.js')` types and examples do not count.
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  /** @type {string[]} */
  const out = [];
  const patterns = [
    /^\s*(?:import|export)\s[^'";]*?\sfrom\s+['"]([^'"]+)['"]/gm,
    /^\s*import\s+['"]([^'"]+)['"]/gm,
    /new\s+URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g,
  ];
  for (const re of patterns) for (const m of code.matchAll(re)) out.push(m[1]);
  return out.filter((s) => s.startsWith('./') || s.startsWith('../'));
}

/**
 * Files (relative to src, posix) that the runner, `checkDocument` and every
 * rule load, directly or indirectly, except the rule files themselves, the
 * generated registry and anything outside src (locale files).
 * @param {string} src absolute path of packages/engine/src
 * @param {string[]} ruleIds
 * @returns {string[]}
 */
export function dependencyFiles(src, ruleIds) {
  const ruleFiles = new Set(ruleIds.map((id) => `rules/${id}.js`));
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {string[]} */
  const queue = [...ENTRY_MODULES, ...ruleFiles];
  while (queue.length > 0) {
    const rel = /** @type {string} */ (queue.shift());
    if (seen.has(rel)) continue;
    seen.add(rel);
    const abs = path.join(src, rel);
    if (!rel.endsWith('.js') || !existsSync(abs)) continue;
    for (const spec of relativeSpecifiers(readFileSync(abs, 'utf8'))) {
      const next = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
      if (next.startsWith('../')) continue;
      queue.push(next);
    }
  }
  return [...seen].filter((rel) => rel !== REGISTRY && !ruleFiles.has(rel)).sort();
}

/**
 * Parse a freeze list: non-comment, non-blank lines `<name> <sha256>`.
 * @param {string} text
 * @returns {Map<string, string>}
 */
export function parseList(text) {
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const line of text.split('\n')) {
    const s = line.trim();
    if (s === '' || s.startsWith('#')) continue;
    const [name, hash] = s.split(/\s+/);
    map.set(name, hash ?? '');
  }
  return map;
}

/**
 * The current state of the rules and their dependencies.
 * @param {string} src
 */
function currentState(src) {
  const ids = [...new Set([...listRuleIds(path.join(src, 'rules')), ...registryIds(src)])].sort();
  const rules = ids.map((id) => {
    const abs = path.join(src, 'rules', `${id}.js`);
    return { name: id, rel: `rules/${id}.js`, hash: existsSync(abs) ? sha256File(abs) : null };
  });
  const deps = dependencyFiles(src, ids).map((rel) => {
    const abs = path.join(src, rel);
    return { name: rel, rel, hash: existsSync(abs) ? sha256File(abs) : null };
  });
  return { rules, deps };
}

/**
 * Write FROZEN.txt and FROZEN-DEPS.txt.
 * @param {string} src absolute path of packages/engine/src
 * @param {Date} [now]
 * @returns {{ rules: number, deps: number }}
 */
export function writeFreeze(src, now = new Date()) {
  const ids = registryIds(src);
  const date = now.toISOString().slice(0, 10);
  const header = [`# Frozen on ${date} (UTC) by \`hexorcist freeze --write\`.`, `# ${FROZEN_HEADER}`];
  const ruleLines = ids.map((id) => `${id} ${sha256File(path.join(src, 'rules', `${id}.js`))}`);
  const deps = dependencyFiles(src, ids).filter((rel) => existsSync(path.join(src, rel)));
  const depLines = deps.map((rel) => `${rel} ${sha256File(path.join(src, rel))}`);
  writeFileSync(
    path.join(src, FROZEN_FILE),
    [...header, '# Format: <rule-id> <sha256 of packages/engine/src/rules/<rule-id>.js>', ...ruleLines].join('\n') + '\n',
  );
  writeFileSync(
    path.join(src, FROZEN_DEPS_FILE),
    [...header, '# Format: <path relative to packages/engine/src> <sha256>', ...depLines].join('\n') + '\n',
  );
  return { rules: ruleLines.length, deps: depLines.length };
}

/**
 * @typedef {{ kind: 'changed' | 'missing' | 'unlisted', path: string }} Difference
 */

/**
 * Compare the rules and their dependencies with the freeze lists.
 * @param {string} src absolute path of packages/engine/src
 * @returns {{ ok: boolean, rules: number, deps: number, differences: Difference[], noList: string[] }}
 */
export function checkFreeze(src) {
  /** @type {string[]} */
  const noList = [];
  /** @type {Map<string, string>[]} */
  const lists = [FROZEN_FILE, FROZEN_DEPS_FILE].map((f) => {
    const abs = path.join(src, f);
    if (!existsSync(abs)) {
      noList.push(`${ENGINE_SRC}/${f}`);
      return new Map();
    }
    return parseList(readFileSync(abs, 'utf8'));
  });
  const [ruleList, depList] = lists;
  const state = currentState(src);
  /** @type {Difference[]} */
  const differences = [];
  /**
   * @param {Map<string, string>} list
   * @param {{ name: string, rel: string, hash: string | null }[]} items
   * @param {(name: string) => string} relOf
   */
  const compare = (list, items, relOf) => {
    const names = new Set(items.map((i) => i.name));
    for (const item of items) {
      if (!list.has(item.name)) {
        if (item.hash !== null) differences.push({ kind: 'unlisted', path: `${ENGINE_SRC}/${item.rel}` });
        else differences.push({ kind: 'missing', path: `${ENGINE_SRC}/${item.rel}` });
      } else if (item.hash === null) differences.push({ kind: 'missing', path: `${ENGINE_SRC}/${item.rel}` });
      else if (list.get(item.name) !== item.hash) differences.push({ kind: 'changed', path: `${ENGINE_SRC}/${item.rel}` });
    }
    for (const name of list.keys()) {
      if (names.has(name)) continue;
      const abs = path.join(src, relOf(name));
      if (!existsSync(abs) || !statSync(abs).isFile()) differences.push({ kind: 'missing', path: `${ENGINE_SRC}/${relOf(name)}` });
      else if (sha256File(abs) !== list.get(name)) differences.push({ kind: 'changed', path: `${ENGINE_SRC}/${relOf(name)}` });
    }
  };
  compare(ruleList, state.rules, (id) => `rules/${id}.js`);
  compare(depList, state.deps, (rel) => rel);
  differences.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    ok: noList.length === 0 && differences.length === 0,
    rules: ruleList.size,
    deps: depList.size,
    differences,
    noList,
  };
}

/**
 * `freeze` result of the engine that is running (used by the receipt).
 * @returns {boolean}
 */
export function engineIsFrozen() {
  try {
    return checkFreeze(path.dirname(fileURLToPath(import.meta.url))).ok;
  } catch {
    return false;
  }
}

/**
 * Entry for `freeze --write|--check [--root <dir>] [--lang <code>]`.
 * @param {string[]} argv arguments after "freeze"
 * @param {IO} io
 * @returns {number}
 */
export function runFreezeCli(argv, io) {
  /** @type {string | undefined} */
  let mode;
  /** @type {string | undefined} */
  let root;
  /** @type {string | undefined} */
  let lang;
  /** @type {string | undefined} */
  let error;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--write' || a === '--check') {
      if (mode && mode !== a) error = 'use either --write or --check';
      mode = a;
    } else if (a === '--root' || a === '--lang') {
      if (i + 1 >= argv.length) error = `missing value for ${a}`;
      else if (a === '--root') root = argv[++i];
      else lang = argv[++i];
    } else if (a.startsWith('--root=')) root = a.slice('--root='.length);
    else if (a.startsWith('--lang=')) lang = a.slice('--lang='.length);
    else error = `unexpected argument ${a}`;
  }
  if (!error && !mode) error = 'expected --write or --check';
  const t = createTranslator(lang);
  if (error) {
    io.err(`hexorcist: ${error}\n${t('usage')}\n`);
    return 2;
  }
  const src = path.join(path.resolve(root ?? process.cwd()), ENGINE_SRC);
  if (!existsSync(path.join(src, 'rules'))) {
    io.err(`hexorcist: ${t('errRead', { path: src })}\n`);
    return 2;
  }
  if (mode === '--write') {
    const n = writeFreeze(src);
    io.out(`${t('freezeWritten', { rules: n.rules, deps: n.deps, file: `${ENGINE_SRC}/${FROZEN_FILE}`, depsFile: `${ENGINE_SRC}/${FROZEN_DEPS_FILE}` })}\n`);
    return 0;
  }
  const r = checkFreeze(src);
  if (r.ok) {
    io.out(`${t('freezeOk', { rules: r.rules, deps: r.deps })}\n`);
    return 0;
  }
  /** @type {string[]} */
  const lines = r.noList.map((p) => t('freezeNoList', { path: p }));
  const keys = { changed: 'freezeChanged', missing: 'freezeMissing', unlisted: 'freezeUnlisted' };
  for (const d of r.differences) lines.push(t(keys[d.kind], { path: d.path }));
  lines.push(t('freezeFailed', { count: r.differences.length + r.noList.length }));
  io.err(lines.join('\n') + '\n');
  return 1;
}
