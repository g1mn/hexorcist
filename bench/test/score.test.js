import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGen } from '../gen/index.js';
import { runBench } from '../run/index.js';
import { newFindings, rate, renderTable, scoreTool, wilson } from '../run/score.js';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const src = path.join(repo, 'bench', 'test-src');

/** @type {string[]} */
const tmps = [];
function tmp() {
  const d = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-benchscore-'));
  tmps.push(d);
  return d;
}
afterEach(() => {
  while (tmps.length) rmSync(/** @type {string} */ (tmps.pop()), { recursive: true, force: true });
});

describe('Wilson interval', () => {
  it('matches hand-computed values', () => {
    // 5 of 10: centre 0.5, half width 1.959964 * sqrt(0.025 + 0.0096036) / 1.3841459 = 0.2634
    const a = /** @type {[number, number]} */ (wilson(5, 10));
    expect(a[0]).toBeCloseTo(0.2366, 3);
    expect(a[1]).toBeCloseTo(0.7634, 3);
    // 0 of 10: lower 0, upper z^2 / (n + z^2) = 3.841459 / 13.841459
    const b = /** @type {[number, number]} */ (wilson(0, 10));
    expect(b[0]).toBe(0);
    expect(b[1]).toBeCloseTo(0.2775, 3);
    // 8 of 10: centre 0.71674, half width 0.22657
    const c = /** @type {[number, number]} */ (wilson(8, 10));
    expect(c[0]).toBeCloseTo(0.4902, 3);
    expect(c[1]).toBeCloseTo(0.9433, 3);
  });

  it('gives null, not a number, for a zero denominator', () => {
    expect(wilson(0, 0)).toBeNull();
    expect(rate(0, 0)).toEqual({ value: null, ci: null });
  });
});

describe('new findings', () => {
  it('counts the surplus per rule and ignores selectors', () => {
    expect(newFindings({ a: 3, b: 1 }, { a: 1, b: 2 })).toEqual([{ rule: 'a', count: 2 }]);
    expect(newFindings({ a: 1 }, { a: 1, c: 4 })).toEqual([]);
  });
});

/** Items of two components with hand-made result files. */
const items = [
  { id: 'p1', set: 'variants', type: 't', label: 'possessed', file: 'v/p1.html', original: 'o/a.html' },
  { id: 'p2', set: 'variants', type: 't', label: 'possessed', file: 'v/p2.html', original: 'o/a.html' },
  { id: 'r1', set: 'variants', type: 't', label: 'real', file: 'v/r1.html', original: 'o/a.html' },
  { id: 'r2', set: 'variants', type: 't', label: 'real', file: 'v/r2.html', original: 'o/a.html' },
];

/**
 * @param {Record<string, number>} counts
 * @returns {import('../run/score.js').Lookup}
 */
const ok = (counts) => ({ counts });

describe('scoring', () => {
  it('a tool that flags everything has recall 1 and precision 0.5', () => {
    const r = scoreTool('all', items, (f) => (f.startsWith('o/') ? ok({ x: 1 }) : ok({ x: 2 })));
    const s = r.sets.variants;
    expect([s.tp, s.fp, s.fn, s.tn]).toEqual([2, 2, 0, 0]);
    expect(s.precision).toBe(0.5);
    expect(s.recall).toBe(1);
  });

  it('a tool that flags nothing has recall 0 and precision null', () => {
    const r = scoreTool('none', items, () => ok({ x: 5 }));
    const s = r.sets.variants;
    expect([s.tp, s.fp, s.fn, s.tn]).toEqual([0, 0, 2, 2]);
    expect(s.precision).toBeNull();
    expect(s.precisionCi).toBeNull();
    expect(s.recall).toBe(0);
    expect(s.recallCi?.[0]).toBe(0);
  });

  it('flags only the surplus over the original and counts errors apart', () => {
    /** @type {Record<string, import('../run/score.js').Lookup | null>} */
    const table = {
      'o/a.html': ok({ x: 1 }),
      'v/p1.html': ok({ x: 2 }),
      'v/p2.html': { error: 'timeout' },
      'v/r1.html': ok({ x: 1 }),
      'v/r2.html': null,
    };
    const r = scoreTool('t', items, (f) => table[f] ?? null);
    const s = r.sets.variants;
    expect([s.tp, s.fp, s.fn, s.tn, s.errors]).toEqual([1, 0, 0, 1, 2]);
    expect(r.records.filter((x) => x.error !== null)).toHaveLength(2);
  });

  it('reports matched only when asked', () => {
    const lookup = (/** @type {string} */ f) => (f.startsWith('o/') ? ok({}) : ok({ t: 1 }));
    expect(scoreTool('e', items, lookup, { matched: true }).sets.variants.matched).toBe(2);
    expect(scoreTool('e', items, lookup).sets.variants.matched).toBeUndefined();
  });
});

describe('table', () => {
  it('shows "not run" for tools without a result, the approximate note, the sets and the label basis', () => {
    const r = scoreTool('hexorcist', items, () => ok({}));
    const text = renderTable({
      tools: { hexorcist: r.sets },
      itemCounts: { variants: 4, holdout: 2 },
      seed: 1,
      labelBasis: 'Chosen from adjudicated labels.',
    });
    expect(text).toContain('approximate');
    expect(text).toContain('Sets run: variants (4 items), holdout (2 items). Sets not run: field.');
    expect(text).toMatch(/\| axe-violations \| not run \|/);
    expect(text).toMatch(/\| lighthouse \| not run \|/);
    expect(text).toContain('Holdout label basis: Chosen from adjudicated labels.');
    expect(text).toContain('n/a');
  });

  it('omits the label basis when the holdout set is not shown', () => {
    const text = renderTable({ tools: {}, itemCounts: { variants: 4 }, seed: 1, labelBasis: 'basis' });
    expect(text).not.toContain('label basis');
  });
});

describe('bench run with external files', () => {
  it('scores the engine and two hand-made tools through the CLI path and writes bench.json', async () => {
    const dir = tmp();
    const out = path.join(dir, 'out');
    await runGen(
      ['--src', src, '--components', path.join(src, 'components.json'), '--out', out, '--only', 'generic-name', '--generated-at', '2026-01-01T00:00:00Z'],
      { out: () => {}, err: () => {} },
    );
    const m = JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    /** @type {Record<string, { findings: { rule: string, selector: string }[], error: null }>} */
    const all = {};
    /** @type {Record<string, { findings: { rule: string, selector: string }[], error: null }>} */
    const none = {};
    for (const i of m.items) {
      all[i.file] = { findings: [{ rule: 'x', selector: 'a' }, { rule: 'x', selector: 'b' }], error: null };
      all[i.original] = { findings: [{ rule: 'x', selector: 'a' }], error: null };
      none[i.file] = { findings: [], error: null };
      none[i.original] = { findings: [], error: null };
    }
    writeFileSync(path.join(dir, 'all.json'), JSON.stringify({ tool: 'axe-violations', version: '1', ranAt: 'x', results: all }));
    writeFileSync(path.join(dir, 'none.json'), JSON.stringify({ tool: 'lighthouse', version: '1', ranAt: 'x', results: none }));
    const table = path.join(dir, 'TABLE.md');
    mkdirSync(dir, { recursive: true });
    const res = path.join(dir, 'res');
    const code = await runBench(
      ['--manifest', path.join(out, 'manifest.json'), '--engine', '--external', path.join(dir, 'all.json'), path.join(dir, 'none.json'), '--results', res, '--table', table],
      { out: () => {}, err: () => {} },
    );
    expect(code).toBe(0);
    const bench = JSON.parse(readFileSync(path.join(res, 'bench.json'), 'utf8'));
    expect(Object.keys(bench.tools).sort()).toEqual(['axe-violations', 'hexorcist', 'lighthouse']);
    expect(bench.tools['axe-violations'].variants).toMatchObject({ tp: 3, fp: 3, fn: 0, tn: 0, precision: 0.5, recall: 1 });
    expect(bench.tools.lighthouse.variants).toMatchObject({ tp: 0, fp: 0, fn: 3, tn: 3, precision: null, recall: 0 });
    expect(bench.tools.hexorcist.variants.errors).toBe(0);
    expect(bench.seed).toBe(1);
    const lines = readFileSync(path.join(res, 'items.jsonl'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(18);
    const md = readFileSync(table, 'utf8');
    expect(md).toMatch(/\| axe-violations-needs-review \| not run \|/);
    expect(md).toContain('| axe-violations | 0.50');
  });
});
