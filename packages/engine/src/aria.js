import { tabIndexOf } from './a11y.js';
import { isDisabled, nativelyFocusable } from './rendered.js';

// Global ARIA attributes of the design (.kiro/specs/possessed-field-patterns/design.md,
// section 5, item 3). `aria-hidden` is handled apart: only a value other than
// "true" counts.
const GLOBAL_ARIA = [
  'aria-atomic', 'aria-busy', 'aria-controls', 'aria-current', 'aria-describedby', 'aria-details',
  'aria-dropeffect', 'aria-flowto', 'aria-grabbed', 'aria-haspopup', 'aria-invalid', 'aria-keyshortcuts',
  'aria-label', 'aria-labelledby', 'aria-live', 'aria-owns', 'aria-relevant', 'aria-roledescription',
];

/**
 * Does the element carry a global ARIA attribute?
 * @param {Element} el
 * @returns {boolean}
 */
export function hasGlobalAria(el) {
  if (GLOBAL_ARIA.some((a) => el.hasAttribute(a))) return true;
  const hidden = el.getAttribute('aria-hidden');
  return hidden !== null && hidden.trim().toLowerCase() !== 'true';
}

/**
 * Focusable for the presentational-role conflict rule: a valid `tabindex`
 * (negative values too, the element can still receive focus) or native focus.
 * @param {Element} el
 * @returns {boolean}
 */
export function isFocusableForConflict(el) {
  if (isDisabled(el)) return false;
  return tabIndexOf(el) !== null || nativelyFocusable(el);
}

/**
 * ARIA presentational-role conflict rule: a presentational role is ignored
 * when the element is focusable or has a global ARIA attribute.
 * @param {Element} el
 * @returns {boolean}
 */
export function presentationalIgnored(el) {
  return isFocusableForConflict(el) || hasGlobalAria(el);
}
