// Reader view model for the judge page. It parses the pasted "after" HTML
// with the browser's DOMParser (no script runs, nothing loads), maps each
// approximate spoken line to an element, marks what the screen reader skips
// and writes a `srcdoc` string for a sandboxed frame. It never runs code in
// the frame and never reads from it: every outline is part of the markup the
// page generates.
import { speakLines } from '../packages/engine/src/speech.js';
import { parseInBrowser } from '../packages/engine/src/browser.js';

/** Content security policy put first in the frame's `head`. */
export const FRAME_CSP = "default-src 'none'; style-src 'unsafe-inline'";

/** Rules whose possessed findings are visible content the reader skips. */
export const SKIPPED_RULES = ['hidden-visible-content', 'interactive-tabindex-removed'];

/** Rows are matched to elements for at most this many elements. */
const MAX_MAPPED = 4000;

// Static styles of the frame. No animation, no transition: the outline is the same with and without reduced motion.
const FRAME_STYLE = `
[data-hx-skip]{background-image:repeating-linear-gradient(135deg,rgba(168,57,10,.45) 0 6px,rgba(255,255,255,.6) 6px 12px)!important;outline:2px dashed #a8390a;outline-offset:2px}
[data-hx-skip]::after{content:attr(data-hx-skip);display:block;font:12px/1.4 system-ui,sans-serif;background:#fff;color:#7a2705;border:1px solid #a8390a;padding:2px 4px}
[data-hx-name]::before{content:attr(data-hx-name);display:block;font:12px/1.4 system-ui,sans-serif;background:#fff;color:#1d1630;border:1px solid #4527a8;padding:2px 4px}
[data-hx-active]{outline:3px solid #0b57d0!important;outline-offset:3px}
`;

/**
 * @typedef {object} ReaderRow
 * @property {string} line approximate spoken line
 * @property {number | null} id element id in the frame, or null when no element matches
 */

/**
 * @typedef {object} ReaderMark
 * @property {'skipped' | 'name'} kind
 * @property {string} rule
 * @property {string} selector
 * @property {string} label localized text shown in the frame and in the list
 * @property {number | null} id
 */

/**
 * Element for a selector of the engine, or null.
 * @param {Document} doc
 * @param {string} selector
 * @returns {Element | null}
 */
function find(doc, selector) {
  try {
    return doc.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Match spoken lines to elements in reading order. A line belongs to the
 * deepest element whose own first line it is; the search for the next line
 * continues after that element.
 * @param {Element[]} candidates elements in document order
 * @param {string[]} lines
 * @returns {(number | null)[]} index into `candidates` for each line
 */
function mapRows(candidates, lines) {
  /** @type {(string | undefined)[]} */
  const first = new Array(candidates.length);
  /** @param {number} k */
  const firstLine = (k) => {
    if (first[k] === undefined) {
      const el = candidates[k];
      first[k] = el.closest('[aria-hidden="true"]') ? '' : (speakLines(el)[0] ?? '');
    }
    return /** @type {string} */ (first[k]);
  };
  let from = 0;
  return lines.map((line) => {
    for (let k = from; k < candidates.length; k++) {
      if (firstLine(k) !== line) continue;
      let best = k;
      for (let m = k + 1; m < candidates.length && candidates[k].contains(candidates[m]); m++) {
        if (firstLine(m) === line && candidates[best].contains(candidates[m])) best = m;
      }
      from = best + 1;
      return best;
    }
    return null;
  });
}

/**
 * @typedef {object} ReaderModel
 * @property {ReaderRow[]} rows
 * @property {ReaderMark[]} marks
 * @property {(activeId: number | null, scroll?: boolean) => string} render `srcdoc` with the element `activeId` outlined; with `scroll` the frame also moves to it
 */

/**
 * Build the reader view of the after HTML.
 * @param {string} html
 * @param {import('../packages/engine/src/runner.js').Finding[]} findings findings of the after version
 * @param {{ Parser?: import('../packages/engine/src/browser.js').ParserCtor, t: (key: string, params?: Record<string, string | number>) => string }} options
 * @returns {ReaderModel}
 */
export function buildReaderModel(html, findings, { Parser, t }) {
  const doc = parseInBrowser(html, Parser);
  const head = doc.head;
  const body = doc.body;
  if (!head || !body) throw new Error('no document');

  // The page cannot leave through a refresh or a new base address.
  for (const e of Array.from(doc.querySelectorAll('base, meta[http-equiv]'))) e.remove();

  const all = Array.from(doc.querySelectorAll('*'));
  /** @type {Map<Element, number>} */
  const ids = new Map(all.map((e, i) => [e, i]));
  const inBody = all.filter((e) => e !== body && body.contains(e));
  const lines = speakLines(doc);

  /** @type {(number | null)[]} */
  const matched = inBody.length <= MAX_MAPPED ? mapRows(inBody, lines) : lines.map(() => null);
  /** @type {ReaderRow[]} */
  const rows = lines.map((line, i) => {
    const k = matched[i];
    return { line, id: k === null ? null : (ids.get(inBody[k]) ?? null) };
  });

  /** @type {ReaderMark[]} */
  const marks = [];
  for (const f of findings) {
    if (f.verdict !== 'possessed') continue;
    const skipped = SKIPPED_RULES.includes(f.rule);
    if (!skipped && f.rule !== 'label-in-name') continue;
    const el = find(doc, f.selector);
    const label = skipped ? t('readerSkipped') : t('readerNameDiffers', { spoken: f.readerSays, visible: f.visibleText });
    if (el) el.setAttribute(skipped ? 'data-hx-skip' : 'data-hx-name', label);
    marks.push({ kind: skipped ? 'skipped' : 'name', rule: f.rule, selector: f.selector, label, id: el ? (ids.get(el) ?? null) : null });
  }
  for (const [el, id] of ids) if (el !== doc.documentElement && el !== head) el.setAttribute('data-hx-id', String(id));

  const csp = doc.createElement('meta');
  csp.setAttribute('http-equiv', 'Content-Security-Policy');
  csp.setAttribute('content', FRAME_CSP);
  const base = doc.createElement('base');
  base.setAttribute('target', '_blank'); // a popup is blocked by the empty sandbox, so a link goes nowhere
  const style = doc.createElement('style');
  style.textContent = FRAME_STYLE;
  head.insertBefore(style, head.firstChild);
  head.insertBefore(base, head.firstChild);
  head.insertBefore(csp, head.firstChild);

  /** @type {Element | null} */
  let outlined = null;
  /** @type {Element | null} */
  let refresh = null;
  /**
   * @param {number | null} activeId
   * @param {boolean} [scroll]
   */
  const render = (activeId, scroll = false) => {
    outlined?.removeAttribute('data-hx-active');
    outlined = null;
    refresh?.remove();
    refresh = null;
    if (activeId !== null) {
      outlined = doc.querySelector(`[data-hx-id="${activeId}"]`);
      outlined?.setAttribute('data-hx-active', '');
      if (scroll && outlined) {
        // A refresh to a fragment of the document itself: the frame scrolls, no script runs.
        if (!outlined.id) outlined.setAttribute('id', `hx-${activeId}`);
        refresh = doc.createElement('meta');
        refresh.setAttribute('http-equiv', 'refresh');
        refresh.setAttribute('content', `0; url=#${encodeURIComponent(outlined.id)}`);
        head.insertBefore(refresh, csp.nextSibling);
      }
    }
    return '<!doctype html>' + doc.documentElement.outerHTML;
  };
  return { rows, marks, render };
}
