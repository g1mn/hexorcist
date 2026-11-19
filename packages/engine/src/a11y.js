import { computeAccessibleName, getRole } from 'dom-accessibility-api';
import { staticStyle } from './style.js';

/**
 * Lowercase, collapse whitespace, trim.
 * @param {string} s
 * @returns {string}
 */
export function normalize(s) {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * True when the element is, or is inside, aria-hidden="true" or `hidden`.
 * @param {Element} el
 * @returns {boolean}
 */
export function isHidden(el) {
  return el.closest('[aria-hidden="true"], [hidden]') !== null;
}

/**
 * Accessible name computed by dom-accessibility-api, with the static style of
 * ./style.js instead of the window's `getComputedStyle`, so it works on a
 * document without a window (`DOMParser`) and gives the same name everywhere.
 * @param {Element} el
 * @returns {string}
 */
export function accessibleName(el) {
  const options = { getComputedStyle: staticStyle, computedStyleSupportsPseudoElements: false };
  const doc = el.ownerDocument;
  if (doc.defaultView) return computeAccessibleName(el, options).trim();
  // dom-accessibility-api asks for `ownerDocument.defaultView` before it looks
  // at the options, and a `DOMParser` document has none. A stand-in that is
  // never called (the options carry the style function) is set for the call
  // and removed afterwards.
  Object.defineProperty(doc, 'defaultView', { value: NO_WINDOW, configurable: true });
  try {
    return computeAccessibleName(el, options).trim();
  } finally {
    delete (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (doc))).defaultView;
  }
}

const NO_WINDOW = Object.freeze({ getComputedStyle: staticStyle });

/**
 * Role of the element (explicit or implicit), or "" when none.
 * @param {Element} el
 * @returns {string}
 */
export function roleOf(el) {
  return getRole(el) ?? '';
}

// HTML-AAM implicit roles that dom-accessibility-api 0.7 leaves as null.
/** @type {Record<string, string>} */
const IMPLICIT_FALLBACK = {
  div: 'generic', span: 'generic', a: 'generic', b: 'generic', i: 'generic', u: 'generic',
  s: 'generic', small: 'generic', bdi: 'generic', bdo: 'generic', data: 'generic',
  pre: 'generic', q: 'generic', samp: 'generic',
  code: 'code', del: 'deletion', em: 'emphasis', ins: 'insertion', p: 'paragraph',
  strong: 'strong', sub: 'subscript', sup: 'superscript', caption: 'caption',
};

/**
 * Role from `getRole`, with HTML-AAM implicit roles filled in where
 * `getRole` returns null (for example `generic` for `span`).
 * @param {Element} el
 * @returns {string}
 */
export function effectiveRole(el) {
  const r = getRole(el);
  if (r) return r;
  return IMPLICIT_FALLBACK[el.localName] ?? '';
}

/**
 * Words of a string for label comparison: NFKC, lowercase, then maximal runs
 * of letters, marks and digits. Everything else is a separator.
 * @param {string} s
 * @returns {string[]}
 */
export function wordsOf(s) {
  return s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

/**
 * True when `needle` occurs in `hay` as a contiguous run of whole words.
 * @param {string[]} hay
 * @param {string[]} needle
 * @returns {boolean}
 */
export function containsWords(hay, needle) {
  if (needle.length === 0) return true;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/**
 * Parse a tabindex attribute. Returns null when absent or not an integer.
 * @param {Element} el
 * @returns {number | null}
 */
export function tabIndexOf(el) {
  const v = el.getAttribute('tabindex');
  if (v === null || !/^\s*[+-]?\d+\s*$/.test(v)) return null;
  return parseInt(v, 10);
}

/**
 * First token of the role attribute, lowercased, or "".
 * @param {Element} el
 * @returns {string}
 */
export function explicitRole(el) {
  return (el.getAttribute('role') ?? '').trim().split(/\s+/)[0].toLowerCase();
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IMG', 'SVG', 'PICTURE', 'CANVAS', 'VIDEO', 'AUDIO']);

/**
 * Text a sighted user reads inside the element. Skips aria-hidden and hidden
 * subtrees, scripts, styles and images (an image alt is not visible text).
 * @param {Element} el
 * @param {Element[]} [exclude] subtrees to leave out
 * @returns {string}
 */
export function visibleText(el, exclude = []) {
  /** @type {string[]} */
  const parts = [];
  /** @param {Node} node */
  const walk = (node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        parts.push(child.textContent ?? '');
      } else if (child.nodeType === 1) {
        const c = /** @type {Element} */ (child);
        if (SKIP_TAGS.has(c.tagName.toUpperCase())) continue;
        if (c.getAttribute('aria-hidden') === 'true' || c.hasAttribute('hidden')) continue;
        if (exclude.includes(c)) continue;
        walk(c);
      }
    }
  };
  walk(el);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Tag and id as a selector: `tag#id` for a plain identifier, else an
 * attribute selector with a quoted value (hex-escaped identifiers are not
 * matched by every selector engine).
 * @param {string} tag
 * @param {string} id
 * @returns {string}
 */
export function idSelector(tag, id) {
  if (/^-?[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) return `${tag}#${id}`;
  return `${tag}[id="${id.replace(/["\\]/g, '\\$&').replace(/\n/g, '\\a ')}"]`;
}

/**
 * A readable CSS-like path to the element.
 * @param {Element} el
 * @returns {string}
 */
export function selectorOf(el) {
  if (el.localName === 'html') return 'html';
  /** @type {string[]} */
  const segs = [];
  /** @type {Element | null} */
  let cur = el;
  while (cur && cur.tagName.toLowerCase() !== 'html') {
    const tag = cur.tagName.toLowerCase();
    if (cur.id) {
      segs.unshift(idSelector(tag, cur.id));
      break;
    }
    /** @type {Element | null} */
    const parent = cur.parentElement;
    if (!parent || tag === 'body') {
      segs.unshift(tag);
      break;
    }
    const self = cur;
    const same = Array.from(parent.children).filter((c) => c.tagName === self.tagName);
    segs.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(self) + 1})` : tag);
    cur = parent;
  }
  return segs.join(' > ');
}
