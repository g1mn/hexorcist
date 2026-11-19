import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTranslator } from 'hexorcist/src/i18n.js';

/** `records/` of this repository, resolved from this file, not from the working directory. */
export const DEFAULT_RECORDS_DIR = fileURLToPath(new URL('../../../records/', import.meta.url));

/**
 * @typedef {Record<string, unknown> & { id: string, expected_rules?: string[] }} Case
 * @typedef {{ cases: Case[] } & Record<string, unknown>} Records
 * @typedef {{ isError: false, value: Record<string, unknown> } | { isError: true, message: string }} RecordsResult
 */

/**
 * Read `cases.json`. Throws a short message when it is missing or invalid.
 * @param {string} dir
 * @returns {Records}
 */
export function loadRecords(dir) {
  const file = path.join(dir, 'cases.json');
  if (!existsSync(file)) throw new Error('records/cases.json not found');
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  if (!doc || !Array.isArray(doc.cases)) throw new Error('records/cases.json has no "cases" list');
  return doc;
}

/**
 * The `list_cases` tool.
 * @param {string} dir
 * @param {{ limit?: number, rule?: string }} args
 * @returns {RecordsResult}
 */
export function listCases(dir, args) {
  if (args.limit !== undefined && (!Number.isInteger(args.limit) || args.limit < 1)) {
    return { isError: true, message: 'limit must be a positive integer' };
  }
  let cases = loadRecords(dir).cases;
  if (args.rule !== undefined) cases = cases.filter((c) => (c.expected_rules ?? []).includes(/** @type {string} */ (args.rule)));
  if (args.limit !== undefined) cases = cases.slice(0, args.limit);
  return {
    isError: false,
    value: {
      cases: cases.map((c) => ({
        id: c.id,
        pr: c.pr,
        file: c.file,
        lines: c.lines,
        pattern: c.pattern,
        expected_rules: c.expected_rules,
        checker: c.checker,
      })),
    },
  };
}

/**
 * The `get_case` tool.
 * @param {string} dir
 * @param {string} id
 * @returns {RecordsResult}
 */
export function getCase(dir, id) {
  const found = loadRecords(dir).cases.find((c) => c.id === id);
  if (!found) return { isError: true, message: `unknown case id: ${id}` };
  return { isError: false, value: found };
}

/**
 * The `list_readings` tool. Serves only files that exist; never invents one.
 * @param {string} dir
 * @param {{ case_id?: string }} args
 * @returns {RecordsResult}
 */
export function listReadings(dir, args) {
  const rdir = path.join(dir, 'readings');
  /** @type {Record<string, unknown>[]} */
  const readings = [];
  if (existsSync(rdir) && statSync(rdir).isDirectory()) {
    for (const f of readdirSync(rdir).filter((n) => n.endsWith('.json')).sort()) {
      let doc;
      try {
        doc = JSON.parse(readFileSync(path.join(rdir, f), 'utf8'));
      } catch {
        continue;
      }
      if (!doc || typeof doc !== 'object' || typeof doc.case !== 'string') continue;
      if (args.case_id !== undefined && doc.case !== args.case_id) continue;
      readings.push({ file: `records/readings/${f}`, ...doc });
    }
  }
  if (readings.length === 0) {
    return { isError: false, value: { readings, note: createTranslator('en')('recordsNoReadings') } };
  }
  return { isError: false, value: { readings } };
}
