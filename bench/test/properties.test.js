import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { generate, headerComment } from '../gen/generate.js';
import { locOf, parseSource } from '../gen/lib.js';
import { TWELVE } from '../gen/index.js';
import applicationRoleWrap from '../gen/holdout/application-role-wrap.js';
import focusableGenericNoRole from '../gen/holdout/focusable-generic-no-role.js';

// Same fixed settings as the property tests of the engine.
const SETTINGS = { seed: 20261113, numRuns: 200 };

/** @param {string} s */
const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Components of the correct-components grammar of b02 (properties.test.js of the engine).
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

const componentArb = fc.record({
  kind: fc.constantFrom('button', 'link', 'img', 'decorative', 'labelled', 'roleImg', 'roleButton', 'heading', 'list', 'field'),
  a: fc.constantFrom(...LABELS),
  b: fc.constantFrom(...EXTRA),
  c: fc.constantFrom(...ALTS),
});

/**
 * @param {{ kind: string, a: string, b: string, c: string }} c
 * @param {number} i
 * @returns {string}
 */
function render(c, i) {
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
    case 'heading':
      return `<h2 id="${id}">${esc(c.a)}</h2><div><p>${esc(c.b)} ${esc(c.a)}</p><a href="/x${i}">${esc(c.a)}</a></div>`;
    case 'list':
      return `<ul id="${id}"><li><a href="/l${i}">${esc(c.a)}</a></li><li>${esc(c.b)}</li></ul>`;
    case 'field':
      return `<label for="${id}">${esc(c.a)}</label><input id="${id}" type="text"><div>${esc(c.b)} ${esc(c.a)}</div>`;
    default:
      return `<div id="${id}" role="button" tabindex="0">${esc(c.a)}</div>`;
  }
}

const docArb = fc
  .tuple(fc.array(componentArb, { minLength: 1, maxLength: 6 }), fc.boolean(), fc.nat(1000000))
  .map(([comps, fullPage, seed]) => {
    const body = `<main>${comps.map(render).join('\n')}</main>`;
    const text = fullPage
      ? `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>p</title></head><body>${body}</body></html>`
      : body;
    return { text, seed };
  });

const META = {
  id: 'GEN',
  repo: 'example/repo',
  path: 'a/b.html',
  commit_sha: 'abc123',
  license: 'MIT',
  attribution: 'Example attribution -- with dashes',
};

const TYPES = [
  ...TWELVE.map((module) => ({ set: /** @type {const} */ ('variants'), module })),
  { set: /** @type {const} */ ('holdout'), module: applicationRoleWrap },
  { set: /** @type {const} */ ('holdout'), module: focusableGenericNoRole },
];

/**
 * Union of the ranges the generator names for an item.
 * @param {[number, number][]} ranges
 * @returns {[number, number]}
 */
const union = (ranges) => [Math.min(...ranges.map((r) => r[0])), Math.max(...ranges.map((r) => r[1]))];

/**
 * Check with a DOM that the selectors of an item find the edited elements
 * where the generator says they are. One item per case: a jsdom window costs
 * memory that is not given back.
 * @param {string} out file content without the comment
 * @param {{ target: string, extra: string | null }} item
 * @param {[number, number][]} ranges
 */
function selectorsPointAtRanges(out, item, ranges) {
  const src = parseSource(out);
  try {
    [item.target, item.extra].filter((s) => s !== null).forEach((sel, i) => {
      const el = src.doc.querySelector(/** @type {string} */ (sel));
      if (!el) throw new Error(`selector ${sel} not found`);
      const loc = /** @type {NonNullable<ReturnType<typeof locOf>>} */ (locOf(src, el));
      expect(loc.startOffset, sel).toBe(ranges[i][0]);
    });
  } finally {
    src.dom.window.close();
  }
}

describe('variant generator', () => {
  it('regression: saved counterexample (lang-mismatch control identical to the original)', () => {
    const saved = JSON.parse(readFileSync(new URL('./counterexamples/variant-only-touches-target.json', import.meta.url), 'utf8'));
    const r = generate({ components: [{ meta: META, text: saved.input.text }], seed: saved.input.seed, types: TYPES });
    for (const item of r.items.filter((i) => i.type === saved.type)) {
      const content = /** @type {string} */ (r.files.get(item.file));
      expect(content.slice(headerComment(META, item.type, item.variant).length), item.id).not.toBe(saved.input.text);
    }
  });

  it('property: variant-only-touches-target', { timeout: 600000 }, () => {
    fc.assert(
      fc.property(docArb, ({ text, seed }) => {
        const a = generate({ components: [{ meta: META, text }], seed, types: TYPES });
        const b = generate({ components: [{ meta: META, text }], seed, types: TYPES });
        expect([...b.files]).toEqual([...a.files]);
        expect(a.items).toEqual(b.items);
        expect(a.items).toHaveLength(TYPES.length * 2);
        for (const item of a.items) {
          const content = /** @type {string} */ (a.files.get(item.file));
          const header = headerComment(META, item.type, item.variant);
          expect(content.startsWith(header), item.id).toBe(true);
          expect(header).toContain('Example attribution - with dashes');
          expect(header).toContain(`modified by the Hexorcist bench generator: ${item.type} ${item.variant}`);
          const out = content.slice(header.length);
          // Common prefix and suffix: what is left in the middle is the edit.
          let p = 0;
          while (p < text.length && p < out.length && text[p] === out[p]) p++;
          let s = 0;
          while (s < text.length - p && s < out.length - p && text[text.length - 1 - s] === out[out.length - 1 - s]) s++;
          // The newlines the generator puts around an injected element are not content.
          let lo = p;
          let hi = out.length - s;
          while (lo < hi && /\s/.test(out[lo])) lo++;
          while (hi > lo && /\s/.test(out[hi - 1])) hi--;
          const [from, to] = union(/** @type {[number, number][]} */ (a.ranges.get(item.id)));
          if (hi > lo) {
            expect(lo, `${item.id} edit starts before its target\n${out}`).toBeGreaterThanOrEqual(from);
            expect(hi, `${item.id} edit ends after its target\n${out}`).toBeLessThanOrEqual(to);
          }
          expect(out, item.id).not.toBe(text);
        }
        const pick = a.items[seed % a.items.length];
        const content = /** @type {string} */ (a.files.get(pick.file));
        selectorsPointAtRanges(content.slice(headerComment(META, pick.type, pick.variant).length), pick, /** @type {[number, number][]} */ (a.ranges.get(pick.id)));
      }),
      SETTINGS,
    );
  });
});
