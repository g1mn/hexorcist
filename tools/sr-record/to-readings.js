#!/usr/bin/env node
// Converts artifact JSON files of the sr-record workflow into
// records/readings/<case>.<screen reader>.<base|head>.json.
// Imports only Node built-ins, never the recorder's own dependencies, so it
// runs (and is tested) without installing them.
//
// Usage: node tools/sr-record/to-readings.js <file or folder>... [--out <dir>] [--source <run url>]
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_OUT = fileURLToPath(new URL('../../records/readings/', import.meta.url));

const CASE_ID = /^hx-\d{3,}$/;
const SCREEN_READER = /^[a-z][a-z0-9-]*$/;

/**
 * @typedef {object} Reading
 * @property {string} case
 * @property {string} screenReader
 * @property {string | null} screenReaderVersion
 * @property {string | null} browser
 * @property {'base' | 'head'} version
 * @property {string} date
 * @property {number} steps
 * @property {string[]} phrases
 * @property {string | null} source
 */

/**
 * Validate one artifact object and turn it into a reading.
 * @param {unknown} raw
 * @param {string | null} source
 * @returns {Reading}
 */
export function toReading(raw, source) {
  if (!raw || typeof raw !== 'object') throw new Error('artifact entry is not an object');
  const a = /** @type {Record<string, unknown>} */ (raw);
  if (typeof a.case !== 'string' || !CASE_ID.test(a.case)) throw new Error(`bad case id: ${String(a.case)}`);
  if (typeof a.screenReader !== 'string' || !SCREEN_READER.test(a.screenReader)) {
    throw new Error(`bad screenReader: ${String(a.screenReader)}`);
  }
  if (a.version !== 'base' && a.version !== 'head') throw new Error(`version must be base or head: ${String(a.version)}`);
  if (typeof a.date !== 'string' || Number.isNaN(Date.parse(a.date))) throw new Error(`bad date: ${String(a.date)}`);
  if (!Number.isInteger(a.steps) || /** @type {number} */ (a.steps) < 1) throw new Error(`bad steps: ${String(a.steps)}`);
  if (!Array.isArray(a.phrases) || !a.phrases.every((p) => typeof p === 'string')) throw new Error('phrases must be a list of strings');
  const str = (/** @type {unknown} */ v) => (typeof v === 'string' && v !== '' ? v : null);
  return {
    case: a.case,
    screenReader: a.screenReader,
    screenReaderVersion: str(a.screenReaderVersion),
    browser: str(a.browser),
    version: a.version,
    date: a.date,
    steps: /** @type {number} */ (a.steps),
    phrases: /** @type {string[]} */ (a.phrases),
    source: source ?? str(a.source),
  };
}

/**
 * JSON files named by the inputs (files, or folders scanned recursively).
 * @param {string[]} inputs
 * @returns {string[]}
 */
function jsonFiles(inputs) {
  /** @type {string[]} */
  const out = [];
  /** @param {string} p */
  const walk = (p) => {
    if (!existsSync(p)) throw new Error(`not found: ${p}`);
    if (statSync(p).isDirectory()) {
      for (const f of readdirSync(p).sort()) walk(path.join(p, f));
    } else if (p.endsWith('.json')) out.push(p);
  };
  inputs.forEach(walk);
  return out;
}

/**
 * Convert artifact files into reading files.
 * @param {string[]} inputs
 * @param {{ outDir?: string, source?: string | null }} [options]
 * @returns {string[]} written files
 */
export function convert(inputs, options = {}) {
  const outDir = options.outDir ?? DEFAULT_OUT;
  mkdirSync(outDir, { recursive: true });
  /** @type {string[]} */
  const written = [];
  for (const file of jsonFiles(inputs)) {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    for (const entry of Array.isArray(doc) ? doc : [doc]) {
      const r = toReading(entry, options.source ?? null);
      const out = path.join(outDir, `${r.case}.${r.screenReader}.${r.version}.json`);
      writeFileSync(out, JSON.stringify(r, null, 2) + '\n');
      written.push(out);
    }
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  /** @type {string[]} */
  const inputs = [];
  /** @type {string | undefined} */
  let outDir;
  /** @type {string | null} */
  let source = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && i + 1 < argv.length) outDir = path.resolve(argv[++i]);
    else if (argv[i] === '--source' && i + 1 < argv.length) source = argv[++i];
    else if (argv[i].startsWith('--')) {
      process.stderr.write(`to-readings: unexpected argument ${argv[i]}\n`);
      process.exit(2);
    } else inputs.push(argv[i]);
  }
  if (inputs.length === 0) {
    process.stderr.write('usage: node tools/sr-record/to-readings.js <file or folder>... [--out <dir>] [--source <run url>]\n');
    process.exit(2);
  }
  try {
    for (const f of convert(inputs, { outDir, source })) process.stdout.write(`reading ${f}\n`);
  } catch (e) {
    process.stderr.write(`to-readings: ${e instanceof Error ? e.message : String(e)}\n`);
    process.exit(1);
  }
}
