// Scoring and table rendering. The same code scores the engine and every
// external tool; nothing here knows which tool a result came from.

export const Z = 1.959964;

/**
 * Wilson score interval for k successes in n trials.
 * @param {number} k
 * @param {number} n
 * @param {number} [z]
 * @returns {[number, number] | null} null when n is 0
 */
export function wilson(k, n, z = Z) {
  if (n === 0) return null;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

/**
 * A rate with its interval; null when the denominator is zero.
 * @param {number} k
 * @param {number} n
 * @returns {{ value: number | null, ci: [number, number] | null }}
 */
export function rate(k, n) {
  return n === 0 ? { value: null, ci: null } : { value: k / n, ci: wilson(k, n) };
}

/**
 * Count findings per rule.
 * @param {{ rule: string }[]} findings
 * @returns {Record<string, number>}
 */
export function countRules(findings) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const f of findings) out[f.rule] = (out[f.rule] ?? 0) + 1;
  return out;
}

/**
 * New findings of a variant: per rule, the surplus over its original.
 * @param {Record<string, number>} variant
 * @param {Record<string, number>} original
 * @returns {{ rule: string, count: number }[]}
 */
export function newFindings(variant, original) {
  return Object.keys(variant)
    .sort()
    .map((rule) => ({ rule, count: Math.max(0, variant[rule] - (original[rule] ?? 0)) }))
    .filter((r) => r.count > 0);
}

/**
 * @typedef {{ counts: Record<string, number> } | { error: string }} Lookup
 * @typedef {{ tool: string, id: string, set: string, type: string, label: string, flagged: boolean | null,
 *   newFindings: { rule: string, count: number }[], error: string | null }} ItemRecord
 * @typedef {{ tp: number, fp: number, fn: number, tn: number, precision: number | null, precisionCi: [number, number] | null,
 *   recall: number | null, recallCi: [number, number] | null, errors: number, matched?: number, possessed: number }} SetStats
 */

/**
 * Score one tool on a list of manifest items.
 * @param {string} tool
 * @param {{ id: string, set: string, type: string, label: string, file: string, original: string }[]} items
 * @param {(file: string) => Lookup | null} lookup result of the tool for a path relative to out, or null when missing
 * @param {{ matched?: boolean }} [options]
 * @returns {{ sets: Record<string, SetStats>, records: ItemRecord[] }}
 */
export function scoreTool(tool, items, lookup, options = {}) {
  /** @type {Record<string, SetStats>} */
  const sets = {};
  /** @type {ItemRecord[]} */
  const records = [];
  for (const item of items) {
    const s = (sets[item.set] ??= {
      tp: 0, fp: 0, fn: 0, tn: 0, precision: null, precisionCi: null, recall: null, recallCi: null, errors: 0, possessed: 0,
      ...(options.matched ? { matched: 0 } : {}),
    });
    const v = lookup(item.file);
    const o = lookup(item.original);
    /** @type {string | null} */
    let error = null;
    if (!v) error = `no result for ${item.file}`;
    else if ('error' in v) error = v.error;
    else if (!o) error = `no result for ${item.original}`;
    else if ('error' in o) error = o.error;
    if (error !== null || !v || !o || 'error' in v || 'error' in o) {
      s.errors++;
      records.push({ tool, id: item.id, set: item.set, type: item.type, label: item.label, flagged: null, newFindings: [], error });
      continue;
    }
    const fresh = newFindings(v.counts, o.counts);
    const flagged = fresh.length > 0;
    const positive = item.label === 'possessed';
    if (positive) s.possessed++;
    if (positive && flagged) s.tp++;
    else if (!positive && flagged) s.fp++;
    else if (positive) s.fn++;
    else s.tn++;
    if (options.matched && positive && fresh.some((r) => r.rule === item.type)) s.matched = (s.matched ?? 0) + 1;
    records.push({ tool, id: item.id, set: item.set, type: item.type, label: item.label, flagged, newFindings: fresh, error: null });
  }
  for (const s of Object.values(sets)) {
    const p = rate(s.tp, s.tp + s.fp);
    const r = rate(s.tp, s.tp + s.fn);
    s.precision = p.value;
    s.precisionCi = p.ci;
    s.recall = r.value;
    s.recallCi = r.ci;
  }
  return { sets, records };
}

export const TOOL_ORDER = ['hexorcist', 'axe-violations', 'axe-violations-needs-review', 'lighthouse'];
export const SET_ORDER = ['variants', 'holdout', 'field'];

export const TABLE_START = '<!-- table:start -->';
export const TABLE_END = '<!-- table:end -->';
export const QUICK_START = '<!-- quick-check:start -->';
export const QUICK_END = '<!-- quick-check:end -->';

/**
 * @param {number | null} v
 * @param {[number, number] | null} ci
 */
function cell(v, ci) {
  if (v === null || ci === null) return 'n/a';
  return `${v.toFixed(2)} (${ci[0].toFixed(2)} to ${ci[1].toFixed(2)})`;
}

/**
 * Render the table section.
 * @param {{ tools: Record<string, Record<string, SetStats>>, itemCounts: Record<string, number>, seed: number | null, labelBasis?: string }} data
 * @returns {string}
 */
export function renderTable(data) {
  const present = SET_ORDER.filter((s) => (data.itemCounts[s] ?? 0) > 0);
  const extra = Object.keys(data.itemCounts).filter((s) => !SET_ORDER.includes(s) && data.itemCounts[s] > 0);
  const sets = [...SET_ORDER, ...extra];
  const toolNames = [...TOOL_ORDER, ...Object.keys(data.tools).filter((t) => !TOOL_ORDER.includes(t)).sort()];
  const ran = [...present, ...extra].map((s) => `${s} (${data.itemCounts[s]} items)`);
  const lines = [
    'Spoken text shown by Hexorcist is approximate: it is built from role and accessible name and is not a recording of a real screen reader. This table scores findings, not speech.',
    '',
    `Sets run: ${ran.length > 0 ? ran.join(', ') : 'none'}. Sets not run: ${sets.filter((s) => !present.includes(s) && !extra.includes(s)).join(', ') || 'none'}.${data.seed === null ? '' : ` Seed: ${data.seed}.`}`,
    'Precision and recall are shown with a Wilson 95% interval in brackets. "n/a" means the denominator is zero. "not run" means there is no result file for the tool.',
    '',
  ];
  const head = ['Tool', ...sets.flatMap((s) => [`${s} precision`, `${s} recall`, `${s} TP / FP / FN / TN`])];
  lines.push(`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`);
  for (const tool of toolNames) {
    const row = [tool];
    for (const set of sets) {
      const st = data.tools[tool]?.[set];
      if (!st) row.push('not run', 'not run', 'not run');
      else {
        row.push(cell(st.precision, st.precisionCi), cell(st.recall, st.recallCi));
        row.push(`${st.tp} / ${st.fp} / ${st.fn} / ${st.tn}${st.errors > 0 ? ` (${st.errors} errors)` : ''}`);
      }
    }
    lines.push(`| ${row.join(' | ')} |`);
  }
  const engine = data.tools.hexorcist;
  if (engine) {
    const parts = Object.entries(engine)
      .filter(([, st]) => st.matched !== undefined)
      .map(([set, st]) => `${set} ${st.matched} of ${st.possessed}`);
    if (parts.length > 0) lines.push('', `Engine matched (possessed items whose new findings include the item's own type): ${parts.join(', ')}.`);
  }
  if (present.includes('holdout') && data.labelBasis) lines.push('', `Holdout label basis: ${data.labelBasis}`);
  return lines.join('\n');
}

/**
 * Replace the text between two markers, or append the section when the markers are missing.
 * @param {string} file current file text ('' when missing)
 * @param {string} start
 * @param {string} end
 * @param {string} content
 * @param {string} heading used when the section has to be appended
 * @returns {string}
 */
export function replaceSection(file, start, end, content, heading) {
  const a = file.indexOf(start);
  const b = file.indexOf(end);
  const block = `${start}\n${content}\n${end}`;
  if (a !== -1 && b !== -1 && b > a) return file.slice(0, a) + block + file.slice(b + end.length);
  const sep = file === '' ? '' : file.endsWith('\n') ? '\n' : '\n\n';
  return `${file}${sep}${heading}\n\n${block}\n`;
}
