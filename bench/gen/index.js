import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generate } from './generate.js';
import labelInName from './types/label-in-name.js';
import altFilenameDuplicate from './types/alt-filename-duplicate.js';
import genericName from './types/generic-name.js';
import nameProhibited from './types/name-prohibited.js';
import interactiveNotFocusable from './types/interactive-not-focusable.js';
import hiddenVisibleContent from './types/hidden-visible-content.js';
import interactiveTabindexRemoved from './types/interactive-tabindex-removed.js';
import presentationalImageAlt from './types/presentational-image-alt.js';
import roleStripsSemantics from './types/role-strips-semantics.js';
import brokenIdref from './types/broken-idref.js';
import langMismatch from './types/lang-mismatch.js';
import symbolOnlyName from './types/symbol-only-name.js';

// `node bench/gen --src <dir> --out <dir> [--components <json>] [--seed <n>]
//   [--only <type,...>] [--holdout] [--holdout-types <json>] [--generated-at <iso>]`

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BENCH = path.resolve(HERE, '..');

/** The twelve types, in the order of the product list. */
export const TWELVE = [
  labelInName,
  altFilenameDuplicate,
  genericName,
  nameProhibited,
  interactiveNotFocusable,
  hiddenVisibleContent,
  interactiveTabindexRemoved,
  presentationalImageAlt,
  roleStripsSemantics,
  brokenIdref,
  langMismatch,
  symbolOnlyName,
];

/** @typedef {{ out: (s: string) => void, err: (s: string) => void }} IO */

/**
 * @param {string[]} argv
 * @returns {{ opts: Record<string, string | boolean>, error?: string }}
 */
function parseArgs(argv) {
  /** @type {Record<string, string | boolean>} */
  const opts = {};
  const withValue = new Set(['--src', '--out', '--components', '--seed', '--only', '--holdout-types', '--generated-at']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--holdout') opts.holdout = true;
    else if (withValue.has(a)) {
      if (i + 1 >= argv.length) return { opts, error: `missing value for ${a}` };
      opts[a.slice(2)] = argv[++i];
    } else return { opts, error: `unexpected argument ${a}` };
  }
  return { opts };
}

/**
 * @param {string} dir
 */
function clean(dir) {
  for (const sub of ['originals', 'variants', 'holdout']) rmSync(path.join(dir, sub), { recursive: true, force: true });
}

/**
 * Run the generator.
 * @param {string[]} argv
 * @param {IO} io
 * @returns {Promise<number>}
 */
export async function runGen(argv, io) {
  const { opts, error } = parseArgs(argv);
  if (error || typeof opts.src !== 'string' || typeof opts.out !== 'string') {
    io.err(`bench gen: ${error ?? 'expected --src <dir> and --out <dir>'}\nUsage: node bench/gen --src <dir> --out <dir> [--components <json>] [--seed <n>] [--only <type,...>] [--holdout]\n`);
    return 2;
  }
  const seed = opts.seed === undefined ? 1 : Number(opts.seed);
  if (!Number.isInteger(seed)) {
    io.err('bench gen: --seed must be an integer\n');
    return 2;
  }
  const srcDir = path.resolve(opts.src);
  const outDir = path.resolve(opts.out);
  const listFile = path.resolve(typeof opts.components === 'string' ? opts.components : path.join(BENCH, 'components.json'));
  /** @type {{ components: import('./generate.js').Component[] }} */
  const list = JSON.parse(readFileSync(listFile, 'utf8'));

  // Read bodies and check hashes before anything is written.
  /** @type {{ meta: import('./generate.js').Component, text: string }[]} */
  const components = [];
  /** @type {string[]} */
  const problems = [];
  for (const meta of list.components) {
    const file = path.join(srcDir, `${meta.id}.html`);
    if (!existsSync(file)) {
      problems.push(`${meta.id}: missing ${file}`);
      continue;
    }
    const buf = readFileSync(file);
    const actual = createHash('sha256').update(buf).digest('hex');
    if (meta.sha256 !== actual) problems.push(`${meta.id}: sha256 mismatch, expected ${meta.sha256}, got ${actual}`);
    else components.push({ meta, text: buf.toString('utf8') });
  }
  if (problems.length > 0) {
    io.err(`bench gen: refusing to run\n${problems.join('\n')}\n`);
    return 1;
  }

  const only = typeof opts.only === 'string' ? new Set(opts.only.split(',').map((s) => s.trim()).filter(Boolean)) : null;
  /** @type {import('./generate.js').TypeEntry[]} */
  const types = TWELVE.map((module) => ({ set: /** @type {const} */ ('variants'), module }));
  if (opts.holdout) {
    const typesFile = path.resolve(typeof opts['holdout-types'] === 'string' ? opts['holdout-types'] : path.join(BENCH, 'holdout', 'types.json'));
    /** @type {{ types: { id: string }[] }} */
    const holdout = JSON.parse(readFileSync(typesFile, 'utf8'));
    for (const t of holdout.types) {
      if (!/^[a-z0-9-]+$/.test(t.id)) {
        io.err(`bench gen: bad holdout type id ${t.id}\n`);
        return 2;
      }
      const mod = (await import(pathToFileURL(path.join(HERE, 'holdout', `${t.id}.js`)).href)).default;
      types.push({ set: 'holdout', module: mod });
    }
  }
  const chosen = only ? types.filter((t) => only.has(t.module.id)) : types;
  if (only) {
    const known = new Set(types.map((t) => t.module.id));
    const unknown = [...only].filter((id) => !known.has(id));
    if (unknown.length > 0) {
      io.err(`bench gen: unknown type ${unknown.join(', ')}\n`);
      return 2;
    }
  }

  const { files, items } = generate({ components, seed, types: chosen });
  clean(outDir);
  for (const [rel, content] of files) {
    const abs = path.join(outDir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  const manifest = {
    seed,
    generatedAt: typeof opts['generated-at'] === 'string' ? opts['generated-at'] : new Date().toISOString(),
    items,
  };
  writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  const inject = items.filter((i) => i.strategy === 'inject').length;
  io.out(`bench gen: ${components.length} components, ${items.length} variants (${items.filter((i) => i.label === 'possessed').length} possessed, ${items.filter((i) => i.label === 'real').length} control), ${inject} injected, seed ${seed}\n`);
  return 0;
}

const mainPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (mainPath === fileURLToPath(import.meta.url) || mainPath === HERE) {
  runGen(process.argv.slice(2), {
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
  }).then((code) => {
    process.exitCode = code;
  });
}
