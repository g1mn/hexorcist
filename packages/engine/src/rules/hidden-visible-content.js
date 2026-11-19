import { accessibleName, roleOf, selectorOf } from '../a11y.js';
import {
  hasLetterOrDigit,
  hasVisuallyHiddenClass,
  isRendered,
  isTabbable,
  nativelyFocusable,
  renderedText,
} from '../rendered.js';
import { skippedSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const ICON_TAGS = new Set(['svg', 'img', 'i', 'picture', 'canvas']);
const ICON_CLASSES = new Set(['icon', 'icons', 'material-icons', 'glyphicon', 'fa', 'fas', 'far', 'fab', 'bi', 'mdi']);
const CONTROL_ROLES = new Set(['link', 'button', 'menuitem', 'tab']);

/**
 * @param {Element} el
 * @returns {boolean}
 */
const ariaHiddenTrue = (el) => (el.getAttribute('aria-hidden') ?? '').trim().toLowerCase() === 'true';

/**
 * Is the element an icon (an image-like element or an icon-font class)?
 * @param {Element} el
 * @returns {boolean}
 */
export function isIcon(el) {
  if (ICON_TAGS.has(el.localName)) return true;
  return Array.from(el.classList).some(
    (c) => ICON_CLASSES.has(c) || c.startsWith('material-symbols') || c.startsWith('icon-') || c.endsWith('-icon'),
  );
}

/**
 * Closest link or button ancestor has a non-empty accessible name.
 * @param {Element} el
 * @returns {boolean}
 */
function insideNamedControl(el) {
  for (let cur = el.parentElement; cur; cur = cur.parentElement) {
    if (CONTROL_ROLES.has(roleOf(cur))) return accessibleName(cur) !== '';
  }
  return false;
}

/**
 * A sibling with a visually hidden class repeats the content in text.
 * @param {Element} el
 * @returns {boolean}
 */
function hasVisuallyHiddenTwin(el) {
  const parent = el.parentElement;
  if (!parent) return false;
  return Array.from(parent.children).some(
    (s) => s !== el && hasVisuallyHiddenClass(s) && hasLetterOrDigit(s.textContent ?? ''),
  );
}

/**
 * @param {Element} el
 * @returns {boolean}
 */
const isLink = (el) => (el.localName === 'a' || el.localName === 'area') && el.hasAttribute('href');

export default {
  id: 'hidden-visible-content',
  wcag: '1.3.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('[aria-hidden]'))) {
      if (!ariaHiddenTrue(el)) continue;
      if (!isRendered(el)) continue;
      let nested = false;
      for (let a = el.parentElement; a; a = a.parentElement) if (ariaHiddenTrue(a)) nested = true;
      if (nested) continue;

      const text = renderedText(el);
      const subtree = [el, ...Array.from(el.querySelectorAll('*'))];
      const tabbable = subtree.filter(isTabbable);
      if (!hasLetterOrDigit(text) && tabbable.length === 0) continue;
      if (tabbable.length === 0 && isIcon(el) && insideNamedControl(el)) continue;
      if (tabbable.length === 0 && hasVisuallyHiddenTwin(el)) continue;

      const shown = subtree.filter((x) => isRendered(x));
      const links = shown.filter(isLink).length;
      const controls = shown.filter((x) => !isLink(x) && (nativelyFocusable(x) || isTabbable(x))).length;
      const speech = skippedSpeech({ links, controls, text });
      findings.push({
        rule: 'hidden-visible-content',
        wcag: '1.3.1',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: text.length > 120 ? `${text.slice(0, 119)}…` : text,
        checkerKey: 'checkerAriaHidden',
        readerSays: '',
        readerKey: speech.key,
        messageKey: 'hiddenVisibleContent',
        params: speech.params,
      });
    }
    return findings;
  },
};
