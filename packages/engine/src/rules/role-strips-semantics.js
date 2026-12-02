import { accessibleName, explicitRole, selectorOf, visibleText } from '../a11y.js';
import { presentationalIgnored } from '../aria.js';
import { hasLetterOrDigit, isRendered } from '../rendered.js';
import { approximateSpeech } from '../speech.js';

/** @typedef {import('./_types.js').RawFinding} RawFinding */

const PRESENTATIONAL = new Set(['presentation', 'none', 'generic']);
const HEADING_WIDGET_ROLES = new Set(['button', 'link', 'tab', 'menuitem']);
const SECTIONING = 'article, aside, main, nav, section';

/** @type {Record<string, string>} */
const LANDMARK = {
  nav: 'navigation', main: 'main', aside: 'complementary', form: 'form',
  section: 'region', header: 'banner', footer: 'contentinfo',
};

/**
 * Non-empty `aria-label`, `aria-labelledby` that resolves to text, or `title`.
 * @param {Element} el
 * @returns {boolean}
 */
function isNamed(el) {
  if ((el.getAttribute('aria-label') ?? '').trim() !== '') return true;
  const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
  if (ids.some((id) => (el.ownerDocument.getElementById(id)?.textContent ?? '').trim() !== '')) return true;
  return (el.getAttribute('title') ?? '').trim() !== '';
}

/**
 * List items with text that belong to the list (`li`, `dt`, `dd`; for `dl`
 * also inside a wrapping `div`).
 * @param {Element} list
 * @returns {number}
 */
function itemCount(list) {
  const items = [];
  for (const c of Array.from(list.children)) {
    if (['li', 'dt', 'dd'].includes(c.localName)) items.push(c);
    else if (list.localName === 'dl' && c.localName === 'div') {
      items.push(...Array.from(c.children).filter((x) => ['dt', 'dd'].includes(x.localName)));
    }
  }
  return items.filter((i) => hasLetterOrDigit(i.textContent ?? '')).length;
}

/**
 * @param {Element} table
 * @returns {boolean}
 */
const tableHasStructure = (table) => table.querySelector('th, caption') !== null;

/**
 * What kind of structure does a presentational role remove from the element?
 * @param {Element} el
 * @returns {{ kind: 'heading' | 'list' | 'table' | 'landmark', landmark?: string, count?: number } | null}
 */
function lostStructure(el) {
  const tag = el.localName;
  if (/^h[1-6]$/.test(tag)) return { kind: 'heading' };
  if (tag === 'ul' || tag === 'ol' || tag === 'dl') {
    const count = itemCount(el);
    return count > 0 ? { kind: 'list', count } : null;
  }
  if (tag === 'table') return tableHasStructure(el) ? { kind: 'table' } : null;
  if (tag === 'nav' || tag === 'main' || tag === 'aside') return { kind: 'landmark', landmark: LANDMARK[tag] };
  if (tag === 'form' || tag === 'section') return isNamed(el) ? { kind: 'landmark', landmark: LANDMARK[tag] } : null;
  if (tag === 'header' || tag === 'footer') {
    return el.parentElement?.closest(SECTIONING) ? null : { kind: 'landmark', landmark: LANDMARK[tag] };
  }
  return null;
}

/**
 * @param {string} s
 * @returns {string}
 */
const shorten = (s) => (s.length > 80 ? `${s.slice(0, 79)}…` : s);

export default {
  id: 'role-strips-semantics',
  wcag: '1.3.1',
  /**
   * @param {Document} doc
   * @returns {RawFinding[]}
   */
  run(doc) {
    /** @type {RawFinding[]} */
    const findings = [];
    for (const el of Array.from(doc.querySelectorAll('[role]'))) {
      const role = explicitRole(el);
      const heading = /^h([1-6])$/.exec(el.localName);
      /** @type {ReturnType<typeof lostStructure>} */
      let lost = null;
      const widget = heading !== null && HEADING_WIDGET_ROLES.has(role);
      if (widget) lost = { kind: 'heading' };
      else if (PRESENTATIONAL.has(role)) lost = lostStructure(el);
      if (!lost) continue;
      if (!widget && presentationalIgnored(el)) continue;
      if (!isRendered(el)) continue;

      const text = visibleText(el);
      const name = widget ? accessibleName(el) || text : text;
      const speech = widget ? approximateSpeech(shorten(name), role) : shorten(name);
      /** @type {RawFinding} */
      const base = {
        rule: 'role-strips-semantics',
        wcag: '1.3.1',
        verdict: 'possessed',
        selector: selectorOf(el),
        visibleText: shorten(text),
        checkerKey: 'checkerRolePresent',
        readerSays: speech,
        messageKey: 'roleStripsHeading',
        params: { role },
      };
      if (speech === '') base.readerKey = 'readerNoName';
      const level = heading ? heading[1] : '';
      if (widget) {
        findings.push({ ...base, messageKey: 'roleStripsHeadingWidget', params: { role, level } });
      } else if (lost.kind === 'heading') {
        findings.push({ ...base, messageKey: 'roleStripsHeading', params: { role, level } });
      } else if (lost.kind === 'list') {
        findings.push({ ...base, messageKey: 'roleStripsList', params: { role, count: String(lost.count) } });
      } else if (lost.kind === 'table') {
        findings.push({ ...base, messageKey: 'roleStripsTable', params: { role } });
      } else {
        findings.push({ ...base, messageKey: 'roleStripsLandmark', params: { role, landmark: lost.landmark ?? '' } });
      }
    }
    return findings;
  },
};
