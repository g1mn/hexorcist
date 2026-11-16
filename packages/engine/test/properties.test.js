import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { checkHtml } from '../src/runner.js';
import { checkHtml as mcpCheckHtml } from '../../mcp/src/check-html.js';

// Fixed seed and number of runs so every run is repeatable.
const SETTINGS = { seed: 20261113, numRuns: 200 };

/**
 * Escape text for an HTML attribute value or text node.
 * @param {string} s
 * @returns {string}
 */
const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ---------------------------------------------------------------------------
// Property 1: label in name, both directions.
// ---------------------------------------------------------------------------

const LATIN = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');
const POOL = ['a', 'ab', 'b', 'go', 'send', 'submit', 'order', 'sub', 'mit', '2', '24'];
const CJK = ['저장', '보내기', '취소', '保存', '送信', 'キャンセル', 'メニュー'];

/** A word: lowercase letters and digits, or a Korean or Japanese word. */
const wordArb = fc.oneof(
  { weight: 3, arbitrary: fc.constantFrom(...POOL) },
  { weight: 2, arbitrary: fc.string({ unit: fc.constantFrom(...LATIN), minLength: 1, maxLength: 5 }) },
  { weight: 1, arbitrary: fc.constantFrom(...CJK) },
);

/** Separators: always at least one character that is not a letter or digit. */
const SEPS = [' ', '  ', ', ', '. ', ' - ', '! ', ' & ', ' "', '" ', "'", ': ', '\n', '?', ' / ', ' <'];
const sepArb = fc.constantFrom(...SEPS);
const edgeArb = fc.constantFrom('', '', ' ', '.', '!', '  ', '"', '…', '?');
const caseArb = fc.constantFrom('lower', 'upper', 'title');

/**
 * Render a word list as text with separators and case changes.
 * @param {{ words: string[], cases: string[], seps: string[], lead: string, trail: string }} r
 * @returns {string}
 */
function render(r) {
  const cased = r.words.map((w, i) =>
    r.cases[i] === 'upper' ? w.toUpperCase() : r.cases[i] === 'title' ? w[0].toUpperCase() + w.slice(1) : w,
  );
  let out = r.lead;
  cased.forEach((w, i) => {
    out += w;
    if (i < cased.length - 1) out += r.seps[i];
  });
  return out + r.trail;
}

/**
 * Text arbitrary built from a word list arbitrary.
 * @param {fc.Arbitrary<string[]>} wordsArb
 */
const textArb = (wordsArb) =>
  wordsArb.chain((words) =>
    fc.record({
      words: fc.constant(words),
      cases: fc.array(caseArb, { minLength: words.length, maxLength: words.length }),
      seps: fc.array(sepArb, { minLength: words.length, maxLength: words.length }),
      lead: edgeArb,
      trail: edgeArb,
    }),
  );

/**
 * Oracle on the generated word lists: does `name` contain `visible` as a
 * contiguous run of whole words (case-insensitive)?
 * @param {string[]} name
 * @param {string[]} visible
 */
function oracleContains(name, visible) {
  const n = name.map((w) => w.toLowerCase());
  const v = visible.map((w) => w.toLowerCase());
  for (let i = 0; i + v.length <= n.length; i++) {
    if (v.every((w, j) => n[i + j] === w)) return true;
  }
  return false;
}

const visibleWordsArb = fc.array(wordArb, { minLength: 1, maxLength: 3 });

/** Either a name built around the visible words, or an unrelated name. */
const pairArb = visibleWordsArb.chain((visible) =>
  fc.record({
    visible: fc.constant(visible),
    name: fc.oneof(
      fc
        .tuple(fc.array(wordArb, { maxLength: 3 }), fc.array(wordArb, { maxLength: 3 }))
        .map(([pre, post]) => [...pre, ...visible, ...post]),
      fc.array(wordArb, { minLength: 1, maxLength: 5 }),
    ),
  }),
).chain(({ visible, name }) =>
  fc.record({
    visible: textArb(fc.constant(visible)),
    name: textArb(fc.constant(name)),
  }),
);

/**
 * @param {{ words: string[] }} visible
 * @param {{ words: string[] }} name
 */
function labelInNameCase(visible, name) {
  const html = `<button aria-label="${esc(render(name))}">${esc(render(visible))}</button>`;
  const flagged = checkHtml(html).some((f) => f.rule === 'label-in-name');
  return { html, flagged, expected: !oracleContains(name.words, visible.words) };
}

describe('property: label-in-name both directions', () => {
  it('regression: saved counterexample (punctuation in visible text)', () => {
    const saved = JSON.parse(
      readFileSync(new URL('./counterexamples/label-in-name-both-directions.json', import.meta.url), 'utf8'),
    );
    const r = labelInNameCase(saved.counterexample.visible, saved.counterexample.name);
    expect(r.html).toBe(saved.html);
    expect(r.flagged).toBe(saved.expectedFlagged);
  });

  it('regression: whole words, not substrings', () => {
    const flag = (/** @type {string} */ html) => checkHtml(html).some((f) => f.rule === 'label-in-name');
    expect(flag('<button aria-label="Resubmit">Submit</button>')).toBe(true);
    expect(flag('<button aria-label="Submit order!">Submit…</button>')).toBe(false);
    expect(flag('<button aria-label="保存する">保存</button>')).toBe(true);
    expect(flag('<button aria-label="保存 する">保存</button>')).toBe(false);
    expect(flag('<button aria-label="Next page">→</button>')).toBe(false);
  });

  it('flags exactly when the name does not contain the visible words', () => {
    fc.assert(
      fc.property(pairArb, ({ visible, name }) => {
        const r = labelInNameCase(visible, name);
        expect(r.flagged, r.html).toBe(r.expected);
      }),
      SETTINGS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property 2: no false alarms on correct markup, and order does not matter.
// ---------------------------------------------------------------------------

const LABELS = ['Save', 'Send', 'Open', 'Profile', 'Search', 'Pricing', 'Settings', 'Account', 'Download report', 'Docs', '저장', '保存'];
const EXTRA = ['now', 'your', 'the', 'page', 'menu', 'draft', 'today'];
const ALTS = [
  'A red bicycle leaning on a wall',
  'Five engineers in front of a whiteboard',
  'Bar chart: revenue grows each quarter',
  'Map of the office floor',
  '서울 야경',
  '富士山の写真',
];
const ICON_NAMES = ['Rating: 4 of 5 stars', 'Warning', 'Verified account', 'New message'];

/** @typedef {{ kind: string, a: string, b: string, c: string }} Component */

/** @type {fc.Arbitrary<Component>} */
const componentArb = fc.record({
  kind: fc.constantFrom('button', 'link', 'img', 'decorative', 'labelled', 'roleImg', 'roleButton'),
  a: fc.constantFrom(...LABELS),
  b: fc.constantFrom(...EXTRA),
  c: fc.constantFrom(...ALTS, ...ICON_NAMES),
});

/**
 * @param {Component} c
 * @param {number} i unique index, used for the id
 * @returns {string}
 */
function renderComponent(c, i) {
  const id = `c${i}`;
  switch (c.kind) {
    case 'button':
      return `<button id="${id}">${esc(c.a)}</button>`;
    case 'link':
      return `<a id="${id}" href="/p${i}">${esc(c.a)}</a>`;
    case 'img':
      return `<img id="${id}" src="/img/pic${i}.jpg" alt="${esc(c.c)}">`;
    case 'decorative':
      return `<img id="${id}" src="/img/deco${i}.png" alt="">`;
    case 'labelled':
      return `<button id="${id}" aria-label="${esc(`${c.a} ${c.b}`)}">${esc(c.a)}</button>`;
    case 'roleImg':
      return `<span id="${id}" role="img" aria-label="${esc(c.c)}">★</span>`;
    default:
      return `<div id="${id}" role="button" tabindex="0">${esc(c.a)}</div>`;
  }
}

/**
 * @param {string[]} parts rendered top-level components
 * @returns {string}
 */
const page = (parts) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>p</title></head><body><main>${parts.join('\n')}</main></body></html>`;

/** @param {import('../src/runner.js').Finding[]} fs */
const findingSet = (fs) => fs.map((f) => `${f.rule}|${f.selector}|${f.verdict}`).sort();

/** Components with stable ids, plus a permutation of them. */
const pageArb = fc.array(componentArb, { minLength: 1, maxLength: 8 }).chain((comps) => {
  const parts = comps.map(renderComponent);
  const idx = parts.map((_, i) => i);
  return fc.record({
    parts: fc.constant(parts),
    order: fc.shuffledSubarray(idx, { minLength: idx.length, maxLength: idx.length }),
  });
});

describe('property: correct markup', () => {
  it('reports nothing possessed, shuffling changes nothing, and checkHtml over MCP agrees', () => {
    fc.assert(
      fc.property(pageArb, ({ parts, order }) => {
        const html = page(parts);
        const shuffled = page(order.map((i) => parts[i]));
        const a = checkHtml(html);
        const b = checkHtml(shuffled);
        expect(a.filter((f) => f.verdict === 'possessed'), html).toEqual([]);
        expect(findingSet(b), shuffled).toEqual(findingSet(a));
        const viaMcp = mcpCheckHtml(html);
        if (viaMcp.isError) throw new Error(viaMcp.message);
        expect(findingSet(viaMcp.report.files.flatMap((f) => f.findings)), html).toEqual(findingSet(a));
      }),
      SETTINGS,
    );
  });
});
