import { accessibleName, explicitRole, roleOf, selectorOf, tabIndexOf, visibleText } from '../a11y.js';
import { isDisabled, isRendered, nativelyFocusable } from '../rendered.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const INTERACTIVE_ROLES = new Set([
  'button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio',
  'option', 'treeitem', 'gridcell', 'slider', 'spinbutton', 'combobox', 'textbox', 'searchbox',
]);

// A non-native element with one of these roles and no keyboard focus is
// already reported by interactive-not-focusable: one bug, one finding.
const LEFT_TO_NOT_FOCUSABLE = new Set(['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem']);

const COMPOSITE = new Set(['toolbar', 'tablist', 'menu', 'menubar', 'listbox', 'grid', 'tree', 'treegrid', 'radiogroup']);

/**
 * Natively interactive by the list of block 7.
 * @param {Element} el
 * @returns {boolean}
 */
function nativeInteractive(el) {
  switch (el.localName) {
    case 'a':
    case 'area':
      return el.hasAttribute('href');
    case 'button':
    case 'select':
    case 'textarea':
    case 'summary':
      return true;
    case 'input':
      return (el.getAttribute('type') ?? '').trim().toLowerCase() !== 'hidden';
  }
  const ce = el.getAttribute('contenteditable');
  return ce !== null && ['', 'true'].includes(ce.trim().toLowerCase());
}

/**
 * Roving tabindex: the nearest composite ancestor holds another item of the
 * same role that is in the tab order.
 * @param {Element} el
 * @returns {boolean}
 */
function rovingPeer(el) {
  /** @type {Element | null} */
  let container = el.parentElement;
  while (container && !COMPOSITE.has(explicitRole(container))) container = container.parentElement;
  if (!container) return false;
  const kind = roleOf(el);
  return Array.from(container.querySelectorAll('*')).some((other) => {
    if (other === el || roleOf(other) !== kind || !isRendered(other)) return false;
    const t = tabIndexOf(other);
    if (t !== null) return t >= 0;
    return !other.hasAttribute('tabindex') && nativelyFocusable(other);
  });
}

export default {
  id: 'interactive-tabindex-removed',
  wcag: '2.1.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('[tabindex]'))) {
      const t = tabIndexOf(el);
      if (t === null || t >= 0) continue;
      const native = nativeInteractive(el);
      const role = explicitRole(el);
      if (!native && !INTERACTIVE_ROLES.has(role)) continue;
      if (!native && LEFT_TO_NOT_FOCUSABLE.has(role)) continue;
      if (!isRendered(el)) continue;
      if (isDisabled(el)) continue;
      if (el.parentElement?.closest('[aria-activedescendant]')) continue;
      if (rovingPeer(el)) continue;
      const name = accessibleName(el);
      const effective = roleOf(el) || role;
      let insideHidden = false;
      for (let a = /** @type {Element | null} */ (el); a; a = a.parentElement) {
        if ((a.getAttribute('aria-hidden') ?? '').trim().toLowerCase() === 'true') insideHidden = true;
      }
      /** @type {RawFinding} */
      const finding = {
        rule: 'interactive-tabindex-removed',
        wcag: '2.1.1',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: visibleText(el) || el.textContent?.replace(/\s+/g, ' ').trim() || '',
        checkerKey: 'checkerTabindexNegative',
        readerSays: approximateSpeech(name, effective),
        messageKey: 'interactiveTabindexRemoved',
        params: { tabindex: (el.getAttribute('tabindex') ?? '').trim(), role: effective, name },
      };
      if (insideHidden) finding.readerKey = 'readerInsideAriaHidden';
      findings.push(finding);
    }
    return findings;
  },
};
