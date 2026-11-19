import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkHtml } from '../../packages/engine/src/parse.js';
import { createTranslator } from '../../packages/engine/src/i18n.js';
import { runGen } from '../gen/index.js';
import { countRules, QUICK_END, QUICK_START, renderTable, replaceSection, scoreTool, TABLE_END, TABLE_START } from './score.js';

// `node bench/run --manifest <file> [--engine] [--external <file.json> ...] --results <dir>`
// `node bench/run --quick [--root <dir>] [--lang <code>]`

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.resolve(HERE, '..');
const REPO = path.resolve(BENCH, '..');

/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} IO */
/** @typedef {import('../gen/generate.js').Item} Item */

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  /** @type {{ engine: boolean, quick: boolean, external: string[], manifest?: string, results?: string, root?: string, lang?: string, table?: string, error?: string }} */
  const o = { engine: false, quick: false, external: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--engine') o.engine = true;
    else if (a === '--quick') o.quick = true;
    else if (a === '--external') {
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) o.external.push(argv[++i]);
    } else if (a === '--manifest' || a === '--results' || a === '--root' || a === '--lang' || a === '--table') {
      if (i + 1 >= argv.length) o.error = `missing value for ${a}`;
      else o[/** @type {'manifest' | 'results' | 'root' | 'lang' | 'table'} */ (a.slice(2))] = argv[++i];
    } else o.error = `unexpected argument ${a}`;
  }
  return o;
}

/**
 * Engine lookup: runs the frozen engine (jsdom path) on a file under `out`.
 * @param {string} out
 * @returns {(file: string) => import('./score.js').Lookup | null}
 */
function engineLookup(out) {
  /** @type {Map<string, import('./score.js').Lookup | null>} */
  const cache = new Map();
  return (file) => {
    if (cache.has(file)) return cache.get(file) ?? null;
    const abs = path.join(out, file);
    /** @type {import('./score.js').Lookup | null} */
    let r;
    if (!existsSync(abs)) r = null;
    else {
      try {
        r = { counts: countRules(checkHtml(readFileSync(abs, 'utf8'), { lang: 'en' })) };
      } catch (e) {
        r = { error: e instanceof Error ? e.message : String(e) };
      }
    }
    cache.set(file, r);
    return r;
  };
}

/**
 * Lookup over the result file of an external tool.
 * @param {{ results?: Record<string, { findings?: { rule: string }[], error?: string | null }> }} doc
 * @returns {(file: string) => import('./score.js').Lookup | null}
 */
function externalLookup(doc) {
  return (file) => {
    const e = doc.results?.[file];
    if (!e) return null;
    if (e.error) return { error: String(e.error) };
    return { counts: countRules(Array.isArray(e.findings) ? e.findings : []) };
  };
}

/**
 * Score the engine on a manifest and return per-set stats and records.
 * @param {Item[]} items
 * @param {string} out
 */
function scoreEngine(items, out) {
  return scoreTool('hexorcist', items, engineLookup(out), { matched: true });
}

/**
 * @param {string} file
 * @returns {string}
 */
const readIf = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : INITIAL_TABLE);

const INITIAL_TABLE = `# Benchmark table\n\n## Results\n\n${TABLE_START}\nnot run yet\n${TABLE_END}\n\n## Quick check\n\n${QUICK_START}\nnot run yet\n${QUICK_END}\n`;

/**
 * Full run.
 * @param {ReturnType<typeof parseArgs>} o
 * @param {IO} io
 * @returns {number}
 */
function runFull(o, io) {
  if (!o.manifest || !o.results || (!o.engine && o.external.length === 0)) {
    io.err('bench run: expected --manifest <file>, --results <dir> and --engine and/or --external <file.json>\n');
    return 2;
  }
  const manifestPath = path.resolve(o.manifest);
  if (!existsSync(manifestPath)) {
    io.err(`bench run: cannot read ${manifestPath}\n`);
    return 2;
  }
  const manifestText = readFileSync(manifestPath, 'utf8');
  /** @type {{ seed: number, items: Item[] }} */
  const manifest = JSON.parse(manifestText);
  const out = path.dirname(manifestPath);
  const resultsDir = path.resolve(o.results);

  /** @type {Record<string, Record<string, import('./score.js').SetStats>>} */
  const tools = {};
  /** @type {import('./score.js').ItemRecord[]} */
  const records = [];
  if (o.engine) {
    const r = scoreEngine(manifest.items, out);
    tools.hexorcist = r.sets;
    records.push(...r.records);
  }
  for (const file of o.external) {
    const doc = JSON.parse(readFileSync(path.resolve(file), 'utf8'));
    if (typeof doc.tool !== 'string' || doc.tool === '') {
      io.err(`bench run: ${file} has no "tool"\n`);
      return 2;
    }
    const r = scoreTool(doc.tool, manifest.items, externalLookup(doc));
    tools[doc.tool] = r.sets;
    records.push(...r.records);
  }

  /** @type {Record<string, number>} */
  const itemCounts = {};
  for (const it of manifest.items) itemCounts[it.set] = (itemCounts[it.set] ?? 0) + 1;

  mkdirSync(resultsDir, { recursive: true });
  const bench = {
    manifest: {
      path: o.manifest,
      sha256: createHash('sha256').update(manifestText).digest('hex'),
      items: manifest.items.length,
      sets: itemCounts,
    },
    seed: manifest.seed,
    tools,
  };
  writeFileSync(path.join(resultsDir, 'bench.json'), JSON.stringify(bench, null, 2) + '\n');
  writeFileSync(path.join(resultsDir, 'items.jsonl'), records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : ''));

  const typesFile = path.join(BENCH, 'holdout', 'types.json');
  const labelBasis = existsSync(typesFile) ? JSON.parse(readFileSync(typesFile, 'utf8')).labelBasis : undefined;
  const tablePath = path.resolve(o.table ?? path.join(o.root ?? REPO, 'bench', 'TABLE.md'));
  const table = renderTable({ tools, itemCounts, seed: manifest.seed, labelBasis });
  let text = readIf(tablePath);
  text = replaceSection(text, TABLE_START, TABLE_END, table, '## Results');
  mkdirSync(path.dirname(tablePath), { recursive: true });
  writeFileSync(tablePath, text);
  for (const [tool, sets] of Object.entries(tools)) {
    for (const [set, s] of Object.entries(sets)) {
      io.out(`${tool} ${set}: TP ${s.tp} FP ${s.fp} FN ${s.fn} TN ${s.tn} errors ${s.errors}\n`);
    }
  }
  return 0;
}

/**
 * Quick check on the test components. Always returns 0.
 * @param {ReturnType<typeof parseArgs>} o
 * @param {IO} io
 * @returns {Promise<number>}
 */
async function runQuick(o, io) {
  const t = createTranslator(o.lang);
  const root = path.resolve(o.root ?? REPO);
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-bench-'));
  try {
    const gen = await runGen(
      ['--src', path.join(BENCH, 'test-src'), '--out', tmp, '--components', path.join(BENCH, 'test-src', 'components.json'), '--seed', '1', '--generated-at', '1970-01-01T00:00:00.000Z'],
      { out: () => {}, err: (s) => io.err(s) },
    );
    if (gen !== 0) return 0;
    /** @type {{ items: Item[] }} */
    const manifest = JSON.parse(readFileSync(path.join(tmp, 'manifest.json'), 'utf8'));
    const { sets } = scoreEngine(manifest.items, tmp);
    const s = sets.variants;
    const components = new Set(manifest.items.map((i) => i.component)).size;
    io.out(
      t('benchQuickSummary', {
        components,
        flagged: s.tp,
        possessed: s.tp + s.fn,
        falseFlagged: s.fp,
        real: s.fp + s.tn,
        tp: s.tp,
        fp: s.fp,
        fn: s.fn,
        tn: s.tn,
      }) + '\n',
    );

    const freeze = spawnSync(process.execPath, [path.join(REPO, 'packages', 'engine', 'bin', 'hexorcist.js'), 'freeze', '--check', '--root', root, '--lang', o.lang ?? 'en'], { encoding: 'utf8' });
    const frozen = freeze.status === 0;
    const section = [
      `Engine on the ${components} test components of \`bench/test-src/\`, seed 1, variants only. This is a smoke check on the current rules, not a benchmark result.`,
      '',
      '| TP | FP | FN | TN |',
      '| --- | --- | --- | --- |',
      `| ${s.tp} | ${s.fp} | ${s.fn} | ${s.tn} |`,
      '',
      frozen ? 'Frozen rule files: unchanged.' : 'Frozen rule files: changed. The benchmark numbers were measured on the frozen rules; this change invalidates them until the benchmark is run again.',
    ].join('\n');
    const tablePath = path.resolve(o.table ?? path.join(root, 'bench', 'TABLE.md'));
    const next = replaceSection(readIf(tablePath), QUICK_START, QUICK_END, section, '## Quick check');
    mkdirSync(path.dirname(tablePath), { recursive: true });
    writeFileSync(tablePath, next);
    if (!frozen) io.out(`${t('benchFrozenWarning')}\n${freeze.stderr || freeze.stdout}`);
  } catch (e) {
    io.err(`bench run --quick: ${e instanceof Error ? e.message : String(e)}\n`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return 0;
}

/**
 * @param {string[]} argv
 * @param {IO} io
 * @returns {Promise<number>}
 */
export async function runBench(argv, io) {
  const o = parseArgs(argv);
  if (o.quick) return runQuick(o, io);
  if (o.error) {
    io.err(`bench run: ${o.error}\n`);
    return 2;
  }
  return runFull(o, io);
}

const mainPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (mainPath === fileURLToPath(import.meta.url) || mainPath === HERE) {
  runBench(process.argv.slice(2), {
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
  }).then((code) => {
    process.exitCode = code;
  });
}
