import { accessibleName, explicitRole, isHidden, selectorOf, tabIndexOf, visibleText } from '../a11y.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem']);
const CONTAINERS = '[role~="tablist"], [role~="menu"], [role~="menubar"], [role~="radiogroup"], '
  + '[role~="toolbar"], [role~="listbox"], [role~="grid"], [role~="tree"], [role~="group"]';

/**
 * @param {Element} el
 * @returns {boolean}
 */
function nativelyFocusable(el) {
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
      return (el.getAttribute('type') ?? '').toLowerCase() !== 'hidden';
    case 'audio':
    case 'video':
      return el.hasAttribute('controls');
  }
  const ce = el.getAttribute('contenteditable');
  return ce !== null && ce.toLowerCase() !== 'false';
}

/**
 * @param {Element} el
 * @returns {boolean}
 */
function inTabOrder(el) {
  const t = tabIndexOf(el);
  return t !== null && t >= 0;
}

/**
 * Another item with the same role in the same container is in the tab order.
 * @param {Element} el
 * @param {string} role
 * @returns {boolean}
 */
function rovingPeerFocusable(el, role) {
  const container = el.parentElement?.closest(CONTAINERS) ?? el.parentElement;
  if (!container) return false;
  return Array.from(container.querySelectorAll('[role]')).some(
    (other) => other !== el && explicitRole(other) === role && inTabOrder(other),
  );
}

export default {
  id: 'interactive-not-focusable',
  wcag: '2.1.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('[role]'))) {
      const role = explicitRole(el);
      if (!ROLES.has(role)) continue;
      if (isHidden(el)) continue;
      if (nativelyFocusable(el) || inTabOrder(el)) continue;
      if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') continue;
      if (el.parentElement?.closest('[aria-activedescendant]')) continue;
      if (rovingPeerFocusable(el, role)) continue;
      const name = accessibleName(el);
      findings.push({
        rule: 'interactive-not-focusable',
        wcag: '2.1.1',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visibleText(el),
        checkerKey: 'checkerRolePresent',
        readerSays: approximateSpeech(name, role),
        messageKey: 'interactiveNotFocusable',
        params: { name, role },
      });
    }
    return findings;
  },
};
