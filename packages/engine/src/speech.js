import { accessibleName, effectiveRole } from './a11y.js';
import { isRendered } from './rendered.js';
import { staticDisplay } from './style.js';

// Approximate spoken text, built from role and accessible name. This is not a
// recording of a real screen reader. Works on any DOM `Document` or `Element`
// (jsdom, `DOMParser`, a browser page); no window is needed.

/**
 * Approximate spoken text: "<name>, <role>". Empty parts are left out.
 * @param {string} name
 * @param {string} role
 * @returns {string}
 */
export function approximateSpeech(name, role) {
  return [name, role].filter((s) => s !== '').join(', ');
}

/**
 * Approximate spoken text for content that the screen reader skips: a locale
 * key and its placeholders. Links first, then other controls, then text.
 * @param {{ links: number, controls: number, text: string }} skipped
 * @returns {{ key: string, params: Record<string, string> }}
 */
export function skippedSpeech({ links, controls, text }) {
  if (links > 0) return { key: 'readerSkippedLinks', params: { count: String(links) } };
  if (controls > 0) return { key: 'readerSkippedControls', params: { count: String(controls) } };
  const short = text.length > 60 ? `${text.slice(0, 59)}…` : text;
  return { key: 'readerSkippedText', params: { text: short } };
}

// Roles announced as one item, with their name; their content is not read again.
const ATOMIC = new Set([
  'button', 'link', 'heading', 'img', 'image', 'checkbox', 'radio', 'switch', 'tab', 'textbox',
  'searchbox', 'combobox', 'slider', 'spinbutton', 'menuitem', 'menuitemcheckbox',
  'menuitemradio', 'option', 'treeitem', 'progressbar', 'meter',
]);

// Roles announced on entry, then their content is read.
const CONTAINERS = new Set([
  'navigation', 'main', 'banner', 'contentinfo', 'complementary', 'region', 'form', 'search',
  'list', 'table', 'dialog', 'alertdialog', 'group', 'listbox', 'menu', 'menubar', 'tablist',
  'tree', 'grid', 'radiogroup', 'toolbar',
]);

const SKIP = new Set(['script', 'style', 'template', 'noscript', 'head']);

/**
 * Role word for the spoken line.
 * @param {Element} el
 * @param {string} role
 * @returns {string}
 */
function roleWord(el, role) {
  if (role === 'img') return 'image';
  if (role === 'heading') {
    const m = /^h([1-6])$/.exec(el.localName);
    const level = el.getAttribute('aria-level') ?? (m ? m[1] : '2');
    return `heading level ${level.trim()}`;
  }
  return role;
}

/**
 * Approximate spoken lines for a document or an element, in reading order:
 * one line per announced item ("<name>, <role>") or run of text. Content that
 * is not rendered or is inside `aria-hidden="true"` is left out.
 * @param {Document | Element} target
 * @returns {string[]}
 */
export function speakLines(target) {
  const root = 'documentElement' in target ? (target.body ?? target.documentElement) : target;
  /** @type {string[]} */
  const lines = [];
  if (!root) return lines;
  /** @type {string[]} */
  let text = [];
  const flush = () => {
    const s = text.join(' ').replace(/\s+/g, ' ').trim();
    if (s) lines.push(s);
    text = [];
  };
  /** @param {Element} el */
  const visit = (el) => {
    if (SKIP.has(el.localName)) return;
    if (el.getAttribute('aria-hidden') === 'true') return;
    if (!isRendered(el)) return;
    const role = effectiveRole(el);
    if (ATOMIC.has(role)) {
      flush();
      const line = approximateSpeech(accessibleName(el), roleWord(el, role));
      if (line) lines.push(line);
      return;
    }
    const block = staticDisplay(el) !== '' && staticDisplay(el) !== 'inline';
    if (block || CONTAINERS.has(role)) flush();
    if (CONTAINERS.has(role)) {
      const line = approximateSpeech(accessibleName(el), role);
      if (line) lines.push(line);
    }
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 3) text.push(child.textContent ?? '');
      else if (child.nodeType === 1) visit(/** @type {Element} */ (child));
    }
    if (block || CONTAINERS.has(role)) flush();
  };
  visit(root);
  flush();
  return lines;
}
