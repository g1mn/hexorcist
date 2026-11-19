import { readFileSync } from 'node:fs';

// Static analysis cannot see stylesheets, media queries or scripts. The
// hidden-state classes are a documented approximation of common framework
// conventions; see .kiro/specs/possessed-field-patterns/design.md, section 1.

/** @type {{ hiddenState: { class: string, unless?: string }[], visuallyHidden: string[] }} */
const DATA = JSON.parse(readFileSync(new URL('./data/hidden-state.json', import.meta.url), 'utf8'));

export const VISUALLY_HIDDEN = new Set(DATA.visuallyHidden);

const NOT_RENDERED_TAGS = new Set(['template', 'noscript', 'head']);

/**
 * Does an inline style hide the element?
 * @param {Element} el
 * @returns {boolean}
 */
export function styleHides(el) {
  const style = el.getAttribute('style');
  if (!style) return false;
  return /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:!\s*important\s*)?(?:;|$)/i.test(style);
}

/**
 * Does the element match a hidden-state entry?
 * @param {Element} el
 * @returns {boolean}
 */
export function hiddenByClass(el) {
  const list = el.classList;
  if (!list || list.length === 0) return false;
  return DATA.hiddenState.some((e) => list.contains(e.class) && !(e.unless && list.contains(e.unless)));
}

/**
 * Is the element itself (not its ancestors) a reason for "not rendered"?
 * `child` is the child on the path to the element being judged, if any.
 * @param {Element} el
 * @param {Element | null} child
 * @returns {boolean}
 */
function hidesSubtree(el, child) {
  if (el.hasAttribute('hidden') || el.hasAttribute('inert')) return true;
  if (NOT_RENDERED_TAGS.has(el.localName)) return true;
  if (el.localName === 'dialog' && !el.hasAttribute('open')) return true;
  if (el.localName === 'details' && !el.hasAttribute('open') && child) {
    const summary = Array.from(el.children).find((c) => c.localName === 'summary');
    if (child !== summary) return true;
  }
  return styleHides(el) || hiddenByClass(el);
}

/**
 * An element counts as rendered unless it or an ancestor is hidden by the
 * `hidden` attribute, an inline `display:none` or `visibility:hidden`, a
 * `template`, `noscript` or `head`, a `dialog` without `open`, a closed
 * `details` (except its `summary`), `inert`, or a hidden-state class.
 * `aria-hidden` does not change whether an element is rendered.
 * @param {Element} el
 * @returns {boolean}
 */
export function isRendered(el) {
  /** @type {Element | null} */
  let child = null;
  /** @type {Element | null} */
  let cur = el;
  while (cur) {
    if (hidesSubtree(cur, child)) return false;
    child = cur;
    cur = cur.parentElement;
  }
  return true;
}

/**
 * Is the element, or an ancestor, visually hidden (an `sr-only`-style class)?
 * Such content reaches assistive technology but is not on screen.
 * @param {Element} el
 * @returns {boolean}
 */
export function isVisuallyHidden(el) {
  /** @type {Element | null} */
  let cur = el;
  while (cur) {
    if (hasVisuallyHiddenClass(cur)) return true;
    cur = cur.parentElement;
  }
  return false;
}

/**
 * @param {Element} el
 * @returns {boolean}
 */
export function hasVisuallyHiddenClass(el) {
  return Array.from(el.classList ?? []).some((c) => VISUALLY_HIDDEN.has(c));
}

/**
 * Does the string have a letter or digit in any script?
 * @param {string} s
 * @returns {boolean}
 */
export function hasLetterOrDigit(s) {
  return /[\p{L}\p{N}]/u.test(s);
}

const TEXT_SKIP = new Set(['script', 'style', 'template', 'noscript']);

/**
 * Text a sighted user sees in the subtree: text nodes whose parent is
 * rendered and not visually hidden. Skips scripts, styles, and `title` and
 * `desc` inside `svg`. `aria-hidden` is not a reason to skip.
 * @param {Element} el
 * @returns {string}
 */
export function renderedText(el) {
  /** @type {string[]} */
  const parts = [];
  if (!isRendered(el) || isVisuallyHidden(el)) return '';
  /** @param {Element} node */
  const walk = (node) => {
    const closedDetails = node.localName === 'details' && !node.hasAttribute('open');
    const summary = closedDetails ? Array.from(node.children).find((c) => c.localName === 'summary') : undefined;
    for (const child of Array.from(node.childNodes)) {
      if (closedDetails && child !== summary) continue;
      if (child.nodeType === 3) {
        parts.push(child.textContent ?? '');
      } else if (child.nodeType === 1) {
        const c = /** @type {Element} */ (child);
        const name = c.localName;
        if (TEXT_SKIP.has(name)) continue;
        if ((name === 'title' || name === 'desc') && c.closest('svg')) continue;
        if (hidesSubtree(c, null) || hasVisuallyHiddenClass(c)) continue;
        walk(c);
      }
    }
  };
  walk(el);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Parse a tabindex attribute. Returns null when absent or not an integer.
 * @param {Element} el
 * @returns {number | null}
 */
function tabIndex(el) {
  const v = el.getAttribute('tabindex');
  if (v === null || !/^\s*[+-]?\d+\s*$/.test(v)) return null;
  return parseInt(v, 10);
}

/**
 * Natively focusable by the HTML focus rules (ignoring tabindex).
 * @param {Element} el
 * @returns {boolean}
 */
export function nativelyFocusable(el) {
  switch (el.localName) {
    case 'a':
    case 'area':
      return el.hasAttribute('href');
    case 'button':
    case 'select':
    case 'textarea':
    case 'iframe':
    case 'summary':
      return true;
    case 'input':
      return (el.getAttribute('type') ?? '').trim().toLowerCase() !== 'hidden';
    case 'audio':
    case 'video':
      return el.hasAttribute('controls');
  }
  const ce = el.getAttribute('contenteditable');
  return ce !== null && ce.trim().toLowerCase() !== 'false';
}

/**
 * Disabled by `disabled` on a form control, a `fieldset[disabled]` ancestor
 * (outside its first legend), or `aria-disabled="true"`.
 * @param {Element} el
 * @returns {boolean}
 */
export function isDisabled(el) {
  if ((el.getAttribute('aria-disabled') ?? '').trim().toLowerCase() === 'true') return true;
  const control = ['button', 'input', 'select', 'textarea', 'fieldset', 'optgroup', 'option'].includes(el.localName);
  if (control && el.hasAttribute('disabled')) return true;
  if (!control) return false;
  const fs = el.parentElement?.closest('fieldset[disabled]');
  if (!fs) return false;
  const legend = Array.from(fs.children).find((c) => c.localName === 'legend');
  return !(legend && legend.contains(el));
}

/**
 * Reachable with Tab: rendered, enabled, and `tabindex` of 0 or more, or
 * natively focusable without a negative `tabindex`.
 * @param {Element} el
 * @returns {boolean}
 */
export function isTabbable(el) {
  if (!isRendered(el) || isDisabled(el)) return false;
  const t = tabIndex(el);
  if (t !== null) return t >= 0;
  return nativelyFocusable(el);
}
