import { JSDOM } from 'jsdom';
import { parse as parse5Parse } from 'parse5';

// Helpers for the variant generator. Edits are made on the source text with
// node locations from the HTML parser, never by serialising a DOM, so a variant
// differs from its original only where the edit is.

/**
 * @typedef {{ start: number, end: number, text: string }} Edit
 * @typedef {{ startOffset: number, endOffset: number }} Span
 * @typedef {{ startOffset: number, endOffset: number, startTag: Span, endTag?: Span, attrs?: Record<string, Span> }} ElementLoc
 * @typedef {{ at: number, edit?: Edit, offset?: number }} Ref
 *   Element start in the source (`at`), or the start of text inserted by `edit`
 *   (`offset` characters into it).
 * @typedef {{ edits: Edit[], target: Ref, extra?: Ref }} Plan
 * @typedef {{ html: string, extraOffset?: number }} Injection
 * @typedef {{ text: string, dom: JSDOM, doc: Document }} Source
 * @typedef {'possessed' | 'real'} Variant
 * @typedef {ReturnType<typeof makeRng>} Rng
 * @typedef {object} TypeModule
 * @property {string} id
 * @property {(src: Source, variant: Variant, rng: Rng) => Element[]} candidates
 * @property {(src: Source, el: Element, variant: Variant, rng: Rng) => Plan} edits
 * @property {(variant: Variant, rng: Rng) => Injection} inject
 */

/**
 * Parse source text with node locations. Scripts are not run and nothing is loaded.
 * @param {string} text
 * @returns {Source}
 */
export function parseSource(text) {
  const dom = new JSDOM(text, { includeNodeLocations: true });
  return { text, dom, doc: dom.window.document };
}

/**
 * Parse5 location of an element, or null for elements the parser made up.
 * @param {Source} src
 * @param {Element} el
 */
export function locOf(src, el) {
  const loc = src.dom.nodeLocation(el);
  if (!loc || typeof loc !== 'object' || !('startTag' in loc) || !loc.startTag) return null;
  return /** @type {ElementLoc} */ (loc);
}

/**
 * Stateless 32 bit hash of a string (FNV-1a).
 * @param {string} s
 * @returns {number}
 */
export function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Seeded random generator (mulberry32).
 * @param {string} seedText
 */
export function makeRng(seedText) {
  let a = hash32(seedText);
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** @param {number} n @returns {number} integer in [0, n) */
    int: (n) => Math.floor(next() * n),
    /** @template T @param {T[]} list @returns {T} */
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}

/**
 * Escape a value for a double quoted attribute.
 * @param {string} v
 */
export const escAttr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** @param {string} s */
export const collapse = (s) => s.replace(/\s+/g, ' ').trim();

/** @param {string} s */
export const hasLetters = (s) => /\p{L}/u.test(s);

/**
 * Visible text of an element, whitespace collapsed.
 * @param {Element} el
 */
export const textOf = (el) => collapse(el.textContent ?? '');

const SKIP_ANCESTORS = 'head, template, noscript, script, style';

/**
 * Elements that match a selector, have a source location, and are not in the
 * head, a template, a script or inside an svg (an svg itself is fine).
 * @param {Source} src
 * @param {string} selector
 * @returns {Element[]}
 */
export function els(src, selector) {
  return Array.from(src.doc.querySelectorAll(selector)).filter((el) => {
    if (el.closest(SKIP_ANCESTORS)) return false;
    const svg = el.closest('svg');
    if (svg && svg !== el) return false;
    return locOf(src, el) !== null;
  });
}

/**
 * Classes that hide an element in common component libraries unless the
 * second class is present. The generator's own list, kept apart from the
 * engine's, so that a possessed variant is not made on an element that is not
 * on screen.
 * @type {[string, string | null][]}
 */
const HIDDEN_CLASSES = [
  ['d-none', null], ['hidden', null], ['is-hidden', null], ['collapse', 'show'], ['modal', 'show'], ['toast', 'show'],
  ['dropdown-menu', 'show'], ['tab-pane', 'active'], ['carousel-item', 'active'],
];

/**
 * Static check whether an element is on screen: no `hidden`, `inert`, inline
 * `display:none` or `visibility:hidden`, no hiding class (see above) on it or
 * an ancestor, no closed dialog. This is the generator's own helper,
 * independent of the engine.
 * @param {Element} el
 * @returns {boolean}
 */
export function isRendered(el) {
  /** @type {Element | null} */
  let e = el;
  while (e) {
    if (e.hasAttribute('hidden') || e.hasAttribute('inert')) return false;
    const style = (e.getAttribute('style') ?? '').toLowerCase().replace(/\s+/g, '');
    if (/(^|;)display:none/.test(style) || /(^|;)visibility:hidden/.test(style)) return false;
    if (e.localName === 'dialog' && !e.hasAttribute('open')) return false;
    for (const [cls, unless] of HIDDEN_CLASSES) {
      if (e.classList.contains(cls) && !(unless && e.classList.contains(unless))) return false;
    }
    e = e.parentElement;
  }
  return true;
}

/**
 * Is the element or an ancestor `aria-hidden="true"`?
 * @param {Element} el
 */
export const insideAriaHidden = (el) => el.closest('[aria-hidden="true"]') !== null;

/**
 * Edit that sets an attribute in the start tag, in place.
 * @param {Source} src
 * @param {Element} el
 * @param {string} name
 * @param {string} value
 * @returns {Edit}
 */
export function setAttr(src, el, name, value) {
  const loc = locOf(src, el);
  if (!loc) throw new Error(`no location for <${el.localName}>`);
  const existing = loc.attrs?.[name.toLowerCase()];
  const text = `${name}="${escAttr(value)}"`;
  if (existing) return { start: existing.startOffset, end: existing.endOffset, text };
  if (el.hasAttribute(name)) throw new Error(`cannot locate attribute ${name} on <${el.localName}>`);
  const tagEnd = loc.startTag.endOffset;
  let at = tagEnd - 1;
  const lastAttrEnd = Math.max(0, ...Object.values(loc.attrs ?? {}).map((a) => a.endOffset));
  if (src.text[tagEnd - 2] === '/' && lastAttrEnd < tagEnd - 1) at = tagEnd - 2;
  return { start: at, end: at, text: ` ${text}` };
}

/**
 * Edit that removes an attribute (with the space before it), or null.
 * @param {Source} src
 * @param {Element} el
 * @param {string} name
 * @returns {Edit | null}
 */
export function removeAttr(src, el, name) {
  const loc = locOf(src, el);
  const a = loc?.attrs?.[name.toLowerCase()];
  if (!a) return null;
  let start = a.startOffset;
  while (start > 0 && /\s/.test(src.text[start - 1])) start--;
  return { start, end: a.endOffset, text: '' };
}

/**
 * Range between the start tag and the end tag of an element, or null.
 * @param {Source} src
 * @param {Element} el
 * @returns {{ start: number, end: number } | null}
 */
export function innerRange(src, el) {
  const loc = locOf(src, el);
  if (!loc) return null;
  return { start: loc.startTag.endOffset, end: loc.endTag ? loc.endTag.startOffset : loc.endOffset };
}

/**
 * Where an injected element goes: before `</body>`, else before `</html>`, else the end.
 * @param {Source} src
 * @returns {number}
 */
export function injectionPoint(src) {
  const body = src.doc.body;
  const loc = body ? locOf(src, body) : null;
  if (loc?.endTag) return loc.endTag.startOffset;
  const html = locOf(src, src.doc.documentElement);
  if (html?.endTag) return html.endTag.startOffset;
  return src.text.length;
}

/**
 * Apply non-overlapping edits. Edits at the same offset keep their order.
 * @param {string} text
 * @param {Edit[]} edits
 * @returns {string}
 */
export function applyEdits(text, edits) {
  const sorted = edits.map((e, i) => ({ e, i })).sort((a, b) => a.e.start - b.e.start || a.i - b.i);
  let out = '';
  let cursor = 0;
  for (const { e } of sorted) {
    if (e.start < cursor || e.end < e.start) throw new Error(`overlapping edit at ${e.start}`);
    out += text.slice(cursor, e.start) + e.text;
    cursor = e.end;
  }
  return out + text.slice(cursor);
}

/**
 * Offset in the edited text of a reference.
 * @param {Edit[]} edits
 * @param {Ref} ref
 * @returns {number}
 */
export function outputOffset(edits, ref) {
  let shift = 0;
  for (const e of edits) {
    if (e === ref.edit) continue;
    if (e.end <= ref.at) shift += e.text.length - (e.end - e.start);
  }
  return ref.at + shift + (ref.edit ? (ref.offset ?? 0) : 0);
}

/**
 * @typedef {import('parse5').DefaultTreeAdapterMap['element']} TreeElement
 * @typedef {{ doc: import('parse5').DefaultTreeAdapterMap['document'], elements: TreeElement[] }} Tree
 */

/**
 * Parse with parse5 only (no DOM, so no window per call). Used to find the
 * edited element in the output and to build its selector.
 * @param {string} text
 * @returns {Tree}
 */
export function parseTree(text) {
  const doc = parse5Parse(text, { sourceCodeLocationInfo: true });
  /** @type {TreeElement[]} */
  const elements = [];
  /** @param {import('parse5').DefaultTreeAdapterMap['parentNode']} n */
  const walk = (n) => {
    for (const c of n.childNodes) {
      if ('tagName' in c) {
        elements.push(c);
        walk(c);
      }
    }
  };
  walk(doc);
  return { doc, elements };
}

/**
 * Element whose start tag begins at a source offset.
 * @param {Tree} tree
 * @param {number} offset
 * @returns {TreeElement | null}
 */
export function elementAt(tree, offset) {
  return tree.elements.find((e) => e.sourceCodeLocation?.startOffset === offset) ?? null;
}

/**
 * Source range an edit of the element may touch: the start tag for `html`,
 * else the whole element.
 * @param {TreeElement} el
 * @returns {[number, number]}
 */
export function rangeOf(el) {
  const loc = /** @type {NonNullable<TreeElement['sourceCodeLocation']>} */ (el.sourceCodeLocation);
  return [loc.startOffset, el.nodeName === 'html' ? /** @type {{ endOffset: number }} */ (loc.startTag).endOffset : loc.endOffset];
}

/**
 * CSS selector of an element: `#id` when the id is simple and unique, else a
 * path of `:nth-of-type` steps from `html`.
 * @param {Tree} tree
 * @param {TreeElement} el
 * @returns {string}
 */
export function selectorOf(tree, el) {
  const id = el.attrs.find((a) => a.name === 'id')?.value;
  if (id && /^[A-Za-z][\w-]*$/.test(id) && tree.elements.filter((e) => e.attrs.some((a) => a.name === 'id' && a.value === id)).length === 1) {
    return `#${id}`;
  }
  /** @type {string[]} */
  const parts = [];
  /** @type {TreeElement} */
  let e = el;
  for (;;) {
    const parent = e.parentNode;
    if (!parent || !('tagName' in parent)) {
      parts.unshift(e.nodeName);
      break;
    }
    const name = e.nodeName;
    const same = parent.childNodes.filter((c) => 'tagName' in c && c.nodeName === name);
    parts.unshift(`${name}:nth-of-type(${same.indexOf(e) + 1})`);
    e = parent;
  }
  return parts.join(' > ');
}

/**
 * Common words for several types.
 */
export const SYMBOLS = ['×', '›', '☰', '⋮'];

/**
 * A fresh id that is not used in the document.
 * @param {Source} src
 * @param {string} prefix
 * @param {Rng} rng
 * @returns {string}
 */
export function freshId(src, prefix, rng) {
  for (let i = 0; i < 1000; i++) {
    const id = `${prefix}-${rng.int(1000)}`;
    if (!src.doc.getElementById(id)) return id;
  }
  return `${prefix}-x`;
}

/**
 * Plan for an attribute-only change of one element.
 * @param {Source} src
 * @param {Element} el
 * @param {Edit[]} edits
 * @returns {Plan}
 */
export function attrPlan(src, el, edits) {
  const loc = /** @type {NonNullable<ReturnType<typeof locOf>>} */ (locOf(src, el));
  return { edits, target: { at: loc.startOffset } };
}
