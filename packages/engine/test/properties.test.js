import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { rules } from '../src/rules/index.js';
import { checkHtml, parseHtml } from '../src/parse.js';
import { checkHtml as mcpCheckHtml } from '../../mcp/src/check-html.js';
import { diffSpeech, diffWords, splitWords } from '../src/diff.js';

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

describe('label-in-name both directions', () => {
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

  it('property: label-in-name-both-directions', () => {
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

describe('correct markup', () => {
  it('property: no-false-alarms-order-independent', () => {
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

// ---------------------------------------------------------------------------
// Property 3: aria-hidden on visible content.
// ---------------------------------------------------------------------------

const FRAG_WORDS = ['Home', 'Pricing', 'Save', 'Docs', 'Contact', 'Read', 'order', '42', '2024', '저장', '保存', 'メニュー', 'Привет'];
const SYMBOLS = ['×', '☰', '›', '⋮', '…', '★', '→', '✓', '•'];

/**
 * @typedef {{ tag: 'span' | 'i' | 'svg', symbol: string }} Icon
 * @typedef {{ kind: 'container', tag: string, children: Frag[] }
 *   | { kind: 'p', words: string[] }
 *   | { kind: 'link', words: string[], removed: boolean, icon: Icon | null }
 *   | { kind: 'button', words: string[], icon: Icon | null }
 *   | { kind: 'iconButton', label: string, icon: Icon }
 *   | { kind: 'vhPair', words: string[] }} Frag
 */

const fragWordsArb = fc.array(fc.constantFrom(...FRAG_WORDS), { minLength: 1, maxLength: 3 });
/** @type {fc.Arbitrary<Icon>} */
const iconArb = fc.record({ tag: fc.constantFrom('span', 'i', 'svg'), symbol: fc.constantFrom(...SYMBOLS) });

/** @type {fc.Arbitrary<Frag>} */
const leafArb = fc.oneof(
  fc.record({ kind: fc.constant(/** @type {const} */ ('p')), words: fragWordsArb }),
  fc.record({
    kind: fc.constant(/** @type {const} */ ('link')),
    words: fragWordsArb,
    removed: fc.boolean(),
    icon: fc.option(iconArb, { nil: null }),
  }),
  fc.record({ kind: fc.constant(/** @type {const} */ ('button')), words: fragWordsArb, icon: fc.option(iconArb, { nil: null }) }),
  fc.record({ kind: fc.constant(/** @type {const} */ ('iconButton')), label: fc.constantFrom('Close', 'Menu', 'Next', 'More options'), icon: iconArb }),
  fc.record({ kind: fc.constant(/** @type {const} */ ('vhPair')), words: fragWordsArb }),
);

const { frag: fragArb } = fc.letrec((tie) => ({
  frag: fc.oneof(
    { depthSize: 'small', withCrossShrink: true },
    leafArb,
    fc.record({
      kind: fc.constant(/** @type {const} */ ('container')),
      tag: fc.constantFrom('div', 'section', 'nav', 'header'),
      children: fc.array(/** @type {fc.Arbitrary<Frag>} */ (tie('frag')), { minLength: 1, maxLength: 3 }),
    }),
  ),
}));

/**
 * Render fragments. Every candidate node gets an id `n<i>`; ids do not depend
 * on the target. The target gets `aria-hidden="true"`.
 * @param {Frag[]} frags
 * @param {string | null} target
 * @returns {{ html: string, visible: string[], icons: string[] }}
 */
function renderFrags(frags, target) {
  let next = 0;
  /** @type {string[]} */
  const visible = [];
  /** @type {string[]} */
  const icons = [];
  /** @param {string} id */
  const attrs = (id) => `id="${id}"${id === target ? ' aria-hidden="true"' : ''}`;
  /** @param {Icon} icon */
  const renderIcon = (icon) => {
    const id = `n${next++}`;
    icons.push(id);
    if (icon.tag === 'svg') return `<svg ${attrs(id)} width="9" height="9"><title>icon</title><text>${esc(icon.symbol)}</text></svg>`;
    return `<${icon.tag} ${attrs(id)}>${esc(icon.symbol)}</${icon.tag}>`;
  };
  /** @param {Frag} f @returns {string} */
  const render = (f) => {
    const id = `n${next++}`;
    visible.push(id);
    switch (f.kind) {
      case 'container':
        return `<${f.tag} ${attrs(id)}>${f.children.map(render).join('')}</${f.tag}>`;
      case 'p':
        return `<p ${attrs(id)}>${esc(f.words.join(' '))}</p>`;
      case 'link': {
        const icon = f.icon ? ` ${renderIcon(f.icon)}` : '';
        return `<a ${attrs(id)} href="/${id}"${f.removed ? ' tabindex="-1"' : ''}>${esc(f.words.join(' '))}${icon}</a>`;
      }
      case 'button': {
        const icon = f.icon ? ` ${renderIcon(f.icon)}` : '';
        return `<button ${attrs(id)} type="button">${esc(f.words.join(' '))}${icon}</button>`;
      }
      case 'iconButton':
        return `<button ${attrs(id)} type="button" aria-label="${esc(f.label)}">${renderIcon(f.icon)}</button>`;
      default:
        return `<span ${attrs(id)}><span aria-hidden="true">${esc(f.words.join(' '))} ★</span>`
          + `<span class="visually-hidden">${esc(f.words.join(' '))} stars</span></span>`;
    }
  };
  const html = page(frags.map(render));
  return { html, visible, icons };
}

/** Fragments that always hold one icon in a named control, plus a choice. */
const ariaHiddenCaseArb = fc.record({
  frags: fc.array(fragArb, { minLength: 1, maxLength: 4 }),
  named: fc.record({ kind: fc.constant(/** @type {const} */ ('iconButton')), label: fc.constantFrom('Close', 'Menu'), icon: iconArb }),
  hideIcon: fc.boolean(),
  pick: fc.nat(),
});

describe('aria-hidden on visible content', () => {
  it('property: aria-hidden-visible-content', () => {
    fc.assert(
      fc.property(ariaHiddenCaseArb, ({ frags, named, hideIcon, pick }) => {
        const all = [...frags, named];
        const ids = renderFrags(all, null);
        const pool = hideIcon ? ids.icons : ids.visible;
        const target = pool[pick % pool.length];
        const { html } = renderFrags(all, target);
        const hits = checkHtml(html).filter(
          (f) => f.rule === 'hidden-visible-content' && f.selector.endsWith(`#${target}`),
        );
        expect(hits.length, html).toBe(hideIcon ? 0 : 1);
      }),
      SETTINGS,
    );
  });
});

// ---------------------------------------------------------------------------
// Properties 4 and 5: a grammar of small HTML documents.
// ---------------------------------------------------------------------------

/**
 * A node of the document model: an element, or a text node.
 * @typedef {{ text: string }} TextNode
 * @typedef {{ tag: string, attrs: [string, string][], children: DocNode[] }} ElementNode
 * @typedef {TextNode | ElementNode} DocNode
 * @typedef {{ lang: string | null, body: DocNode[] }} DocModel
 */

const TAGS = [
  'div', 'span', 'p', 'a', 'button', 'img', 'ul', 'ol', 'li', 'h1', 'h2', 'nav', 'main', 'table', 'tr', 'td', 'th',
  'caption', 'input', 'label', 'select', 'textarea', 'svg', 'title', 'dialog', 'details', 'summary',
];
const VOID = new Set(['img', 'input']);
const TEXT_ONLY = new Set(['textarea', 'title']);
const BLOCK = new Set(['div', 'p', 'ul', 'ol', 'li', 'h1', 'h2', 'nav', 'main', 'table', 'caption', 'dialog', 'details']);

const ROLE_NAMES = [
  'alert', 'alertdialog', 'application', 'article', 'banner', 'button', 'cell', 'checkbox', 'columnheader', 'combobox',
  'complementary', 'contentinfo', 'definition', 'dialog', 'directory', 'document', 'feed', 'figure', 'form', 'generic',
  'grid', 'gridcell', 'group', 'heading', 'img', 'link', 'list', 'listbox', 'listitem', 'log', 'main', 'marquee', 'math',
  'menu', 'menubar', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'meter', 'navigation', 'none', 'note', 'option',
  'presentation', 'progressbar', 'radio', 'radiogroup', 'region', 'row', 'rowgroup', 'rowheader', 'scrollbar', 'search',
  'searchbox', 'separator', 'slider', 'spinbutton', 'status', 'switch', 'tab', 'table', 'tablist', 'tabpanel', 'term',
  'textbox', 'timer', 'toolbar', 'tooltip', 'tree', 'treegrid', 'treeitem',
];
const BAD_ROLES = ['foo', '', 'button link', 'Presentation', 'NONE', ' none', 'none presentation', 'x-widget'];
const GRAMMAR_TEXTS = [
  '', ' ', '   ', '×', '☰', '›', '⋮', '…', '★', '\uE8B6', 'Save', 'Close dialog', 'Home', 'Submit order', 'click here',
  'image', 'photo.jpg', '저장', '한국어로 작성된 긴 문장입니다 정말로 아주 길게 이어집니다 끝까지', 'ボタン',
  'これはとてもながいにほんごのぶんしょうです', 'Привет всем', '42',
];
const GRAMMAR_IDS = ['a1', 'a2', 'b', 'A1', '1x', 'a:b', 'dup'];
const GRAMMAR_IDREFS = ['a1', 'a2 b', 'A1', 'zz', 'dup a1', '', ' ', 'a:b', '1x', 'b b'];
const GRAMMAR_LANGS = ['en', 'ko', 'ja', 'zh-Hant', 'sr-Latn', 'ru', 'fr-CA', 'xx', 'e', 'en_US', '', '123', 'ko-KR', 'EN', 'de-'];
const STYLES = ['display:none', 'display: none !important', 'color:red', 'visibility:hidden', 'DISPLAY:NONE', 'display:block'];

// Classes of the grammar: the hidden-state and visually-hidden names of the
// data file keep their name in transforms, the others are renamed.
const HIDDEN_STATE = JSON.parse(readFileSync(new URL('../src/data/hidden-state.json', import.meta.url), 'utf8'));
const KEEP_CLASSES = new Set([
  ...HIDDEN_STATE.hiddenState.flatMap((/** @type {{ class: string, unless?: string }} */ e) => [e.class, ...(e.unless ? [e.unless] : [])]),
  ...HIDDEN_STATE.visuallyHidden,
]);
const GRAMMAR_CLASSES = [...KEEP_CLASSES, 'card', 'btn', 'row', 'wrap', 'x1'];

const gTextArb = fc.constantFrom(...GRAMMAR_TEXTS);
const idrefArb = fc.constantFrom(...GRAMMAR_IDREFS);
const intArb = fc.integer({ min: -2, max: 3 }).map(String);

const attrsArb = fc
  .record(
    {
      id: fc.constantFrom(...GRAMMAR_IDS),
      role: fc.oneof(fc.constantFrom(...ROLE_NAMES), fc.constantFrom(...BAD_ROLES)),
      'aria-label': gTextArb,
      'aria-labelledby': idrefArb,
      'aria-describedby': idrefArb,
      'aria-errormessage': idrefArb,
      'aria-activedescendant': idrefArb,
      'aria-controls': idrefArb,
      'aria-owns': idrefArb,
      'aria-hidden': fc.constantFrom('true', 'false', 'TRUE', '', ' true', 'x'),
      'aria-expanded': fc.constantFrom('true', 'false'),
      'aria-checked': fc.constantFrom('true', 'false', 'mixed'),
      'aria-disabled': fc.constantFrom('true', 'false'),
      'aria-live': fc.constantFrom('polite', 'off', 'assertive'),
      'aria-level': fc.integer({ min: 1, max: 6 }).map(String),
      'aria-roledescription': gTextArb,
      tabindex: fc.oneof(intArb, fc.constantFrom('x', '')),
      alt: gTextArb,
      title: gTextArb,
      lang: fc.constantFrom(...GRAMMAR_LANGS),
      hidden: fc.constant(''),
      inert: fc.constant(''),
      open: fc.constant(''),
      disabled: fc.constant(''),
      contenteditable: fc.constantFrom('true', 'false', ''),
      style: fc.constantFrom(...STYLES),
      class: fc.array(fc.constantFrom(...GRAMMAR_CLASSES), { minLength: 1, maxLength: 3 }).map((c) => c.join(' ')),
      href: fc.constantFrom('/x', '#', ''),
      src: fc.constantFrom('/a.png', '/img/photo.jpg', ''),
      for: idrefArb,
      headers: idrefArb,
      type: fc.constantFrom('text', 'checkbox', 'radio', 'hidden', 'button', 'submit', 'image'),
      value: gTextArb,
    },
    { requiredKeys: [] },
  )
  .map((r) => /** @type {[string, string][]} */ (Object.entries(r)));

/** @type {fc.Arbitrary<DocNode>} */
const { node: nodeArb } = fc.letrec((tie) => ({
  node: fc.oneof(
    { maxDepth: 5, depthIdentifier: 'grammar-depth' },
    fc.record({ text: gTextArb }),
    fc.record({
      tag: fc.constantFrom(...TAGS),
      attrs: attrsArb,
      children: fc.array(/** @type {fc.Arbitrary<DocNode>} */ (tie('node')), { maxLength: 3 }),
    }),
  ),
}));

/** @type {fc.Arbitrary<DocModel>} */
const randomDocArb = fc.record({
  lang: fc.option(fc.constantFrom(...GRAMMAR_LANGS), { nil: null }),
  body: fc.array(nodeArb, { minLength: 1, maxLength: 4 }),
});

/**
 * The components of b02 (correct markup) as document nodes.
 * @param {Component} c
 * @param {number} i
 * @returns {ElementNode}
 */
function componentNode(c, i) {
  const id = `c${i}`;
  /** @param {string} tag @param {[string, string][]} attrs @param {string} text @returns {ElementNode} */
  const el = (tag, attrs, text) => ({ tag, attrs: [['id', id], ...attrs], children: text ? [{ text }] : [] });
  switch (c.kind) {
    case 'button':
      return el('button', [], c.a);
    case 'link':
      return el('a', [['href', `/p${i}`]], c.a);
    case 'img':
      return el('img', [['src', `/img/pic${i}.jpg`], ['alt', c.c]], '');
    case 'decorative':
      return el('img', [['src', `/img/deco${i}.png`], ['alt', '']], '');
    case 'labelled':
      return el('button', [['aria-label', `${c.a} ${c.b}`]], c.a);
    case 'roleImg':
      return el('span', [['role', 'img'], ['aria-label', c.c]], '★');
    default:
      return el('div', [['role', 'button'], ['tabindex', '0']], c.a);
  }
}

/** @type {fc.Arbitrary<DocModel>} */
const correctDocArb = fc
  .array(componentArb, { minLength: 1, maxLength: 8 })
  .map((comps) => ({ lang: 'en', body: [{ tag: 'main', attrs: [], children: comps.map(componentNode) }] }));

/** @typedef {{ comments: boolean, whitespace: boolean, reverseAttrs: boolean, rename: boolean }} Transform */

/** @type {Transform} */
const PLAIN = { comments: false, whitespace: false, reverseAttrs: false, rename: false };

/**
 * @param {DocNode} n
 * @returns {n is TextNode}
 */
const isText = (n) => 'text' in n;

/**
 * Render a node list. Comments go between element siblings only; whitespace
 * goes between two block-level siblings only.
 * @param {DocNode[]} nodes
 * @param {Transform} t
 * @param {string} parent
 * @returns {string}
 */
function renderNodes(nodes, t, parent) {
  const rcdata = TEXT_ONLY.has(parent);
  const foreign = parent === 'svg';
  let out = '';
  nodes.forEach((n, i) => {
    const prev = i > 0 ? nodes[i - 1] : null;
    if (t.comments && !rcdata && !isText(n) && (i === 0 || (prev && !isText(prev)))) out += '<!--c-->';
    if (t.whitespace && !rcdata && !foreign && prev && !isText(prev) && !isText(n) && BLOCK.has(n.tag) && BLOCK.has(prev.tag)) {
      out += '\n  ';
    }
    out += renderNode(n, t);
    if (t.comments && !rcdata && !isText(n) && i === nodes.length - 1) out += '<!--c-->';
  });
  return out;
}

/**
 * @param {DocNode} n
 * @param {Transform} t
 * @returns {string}
 */
function renderNode(n, t) {
  if (isText(n)) return esc(n.text);
  let attrs = t.reverseAttrs ? [...n.attrs].reverse() : n.attrs;
  if (t.rename) {
    attrs = attrs.map(([k, v]) =>
      k === 'class' ? [k, v.split(' ').map((c) => (KEEP_CLASSES.has(c) ? c : `zz_${c}`)).join(' ')] : [k, v],
    );
  }
  const open = `<${n.tag}${attrs.map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>`;
  if (VOID.has(n.tag)) return open;
  const inner = TEXT_ONLY.has(n.tag)
    ? n.children.filter(isText).map((c) => esc(c.text)).join('')
    : renderNodes(n.children, t, n.tag);
  return `${open}${inner}</${n.tag}>`;
}

/**
 * @param {DocModel} m
 * @param {Transform} t
 * @returns {string}
 */
function renderDoc(m, t) {
  const lang = m.lang === null ? '' : ` lang="${esc(m.lang)}"`;
  return `<!doctype html><html${lang}><head><meta charset="utf-8"><title>g</title></head><body>${renderNodes(m.body, t, 'body')}</body></html>`;
}

describe('grammar of small documents', () => {
  it('regression: saved counterexample (selector of an id that starts with a digit)', () => {
    const saved = JSON.parse(
      readFileSync(new URL('./counterexamples/never-throws-well-formed.json', import.meta.url), 'utf8'),
    );
    const model = saved.counterexample[0];
    const html = renderDoc(model, PLAIN);
    expect(html).toBe(saved.html);
    const doc = parseHtml(html);
    const found = checkHtml(html);
    expect(found.length).toBeGreaterThan(0);
    for (const f of found) expect(doc.querySelector(f.selector), f.selector).not.toBeNull();
  });

  it('property: never-throws-well-formed', () => {
    const ids = new Set(rules.map((r) => r.id));
    fc.assert(
      fc.property(randomDocArb, (model) => {
        const html = renderDoc(model, PLAIN);
        const result = mcpCheckHtml(html);
        if (result.isError) throw new Error(result.message);
        expect(result.report.approximate, html).toBe(true);
        const doc = parseHtml(html);
        for (const f of checkHtml(html)) {
          expect(ids.has(f.rule), `${f.rule} in ${html}`).toBe(true);
          expect(f.verdict, html).toBe('possessed');
          expect(typeof f.selector === 'string' && f.selector !== '', html).toBe(true);
          expect(doc.querySelector(f.selector), `${f.selector} in ${html}`).not.toBeNull();
          expect(typeof f.checkerSees, html).toBe('string');
          expect(typeof f.readerSays, html).toBe('string');
        }
      }),
      SETTINGS,
    );
  });

  /**
   * Findings as (rule, element position in document order), sorted.
   * @param {string} html
   * @returns {string[]}
   */
  const positions = (html) => {
    const doc = parseHtml(html);
    const all = Array.from(doc.querySelectorAll('*'));
    return checkHtml(html)
      .map((f) => {
        const el = doc.querySelector(f.selector);
        return `${f.rule}@${el ? all.indexOf(el) : -1}`;
      })
      .sort();
  };

  it('property: non-semantic-invariance', () => {
    fc.assert(
      fc.property(
        fc.oneof(randomDocArb, correctDocArb),
        fc.record({
          comments: fc.boolean(),
          whitespace: fc.boolean(),
          reverseAttrs: fc.boolean(),
          rename: fc.boolean(),
        }),
        (model, transform) => {
          const plain = renderDoc(model, PLAIN);
          const changed = renderDoc(model, transform);
          expect(positions(changed), `${plain}\n${changed}`).toEqual(positions(plain));
        },
      ),
      SETTINGS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property: the speech diff rebuilds both lists.
// ---------------------------------------------------------------------------

describe('diff speech', () => {
  const linesArb = fc.array(
    fc.constantFrom('Home, link', 'Menu, button', 'Close, button', 'Title, heading level 1', 'text'),
    { maxLength: 12 },
  );

  it('property: diff-speech-rebuilds-both-lists', () => {
    fc.assert(
      fc.property(linesArb, linesArb, (before, after) => {
        const d = diffSpeech(before, after);
        expect(d.filter((x) => x.type !== 'added').map((x) => x.line)).toEqual(before);
        expect(d.filter((x) => x.type !== 'removed').map((x) => x.line)).toEqual(after);
      }),
      SETTINGS,
    );
  });
});

// ---------------------------------------------------------------------------
// Property: the line-level and the word-level speech diffs are consistent.
// ---------------------------------------------------------------------------

describe('speech diff consistency', () => {
  const wordArb = fc.constantFrom(
    'Close', 'menu,', 'button', 'Home', 'link', 'heading', 'level', // Latin
    '닫기', '버튼', '메뉴,', '제목', // Hangul
    'ボタン', 'ひらがな', 'リンク,', // Kana
    '关闭', '對話框', '导航', // Han
  );
  const lineArb = fc.array(wordArb, { maxLength: 6 }).map((words) => words.join(' '));
  const listArb = fc.array(lineArb, { maxLength: 8 });

  it('property: speech-diff-consistent', () => {
    fc.assert(
      fc.property(listArb, listArb, lineArb, lineArb, (before, after, a, b) => {
        // the line-level diff applied to before gives after, and the other way round
        const d = diffSpeech(before, after);
        expect(d.filter((x) => x.type !== 'added').map((x) => x.line)).toEqual(before);
        expect(d.filter((x) => x.type !== 'removed').map((x) => x.line)).toEqual(after);
        // the diff of a list with itself has only unchanged lines
        expect(diffSpeech(before, before).every((x) => x.type === 'same')).toBe(true);
        expect(diffSpeech(before, before).map((x) => x.line)).toEqual(before);
        // the word-level diff keeps every word of both lines exactly once, in order
        const w = diffWords(a, b);
        expect(w.filter((x) => x.type !== 'added').map((x) => x.word)).toEqual(splitWords(a));
        expect(w.filter((x) => x.type !== 'removed').map((x) => x.word)).toEqual(splitWords(b));
        expect(diffWords(a, a).every((x) => x.type === 'same')).toBe(true);
      }),
      SETTINGS,
    );
  });
});
