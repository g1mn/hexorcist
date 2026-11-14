import { computeAccessibleName, getRole } from 'dom-accessibility-api';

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
 * Accessible name computed by dom-accessibility-api.
 * @param {Element} el
 * @returns {string}
 */
export function accessibleName(el) {
  return computeAccessibleName(el).trim();
}

/**
 * Role of the element (explicit or implicit), or "" when none.
 * @param {Element} el
 * @returns {string}
 */
export function roleOf(el) {
  return getRole(el) ?? '';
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
 * A readable CSS-like path to the element.
 * @param {Element} el
 * @returns {string}
 */
export function selectorOf(el) {
  /** @type {string[]} */
  const segs = [];
  /** @type {Element | null} */
  let cur = el;
  while (cur && cur.tagName.toLowerCase() !== 'html') {
    const tag = cur.tagName.toLowerCase();
    if (cur.id) {
      segs.unshift(`${tag}#${cur.id}`);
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
