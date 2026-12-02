// A static stand-in for `getComputedStyle`, used for the accessible name
// computation. It reads inline `style` attributes and the HTML user agent
// defaults only; stylesheets are not visible to static analysis. Because it
// needs no window, the engine gives the same result for a jsdom document, a
// `DOMParser` document (whose `defaultView` is null) and a browser document.

const NONE = new Set([
  'base', 'basefont', 'datalist', 'head', 'link', 'meta', 'noembed', 'noframes',
  'param', 'rp', 'script', 'style', 'template', 'title', 'source', 'track',
]);

const BLOCK = new Set([
  'body', 'address', 'blockquote', 'center', 'dialog', 'div', 'figure', 'figcaption',
  'footer', 'form', 'header', 'hr', 'legend', 'listing', 'main', 'p', 'plaintext', 'pre',
  'search', 'xmp', 'details', 'summary', 'article', 'aside', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hgroup', 'nav', 'section', 'dir', 'dd', 'dl', 'dt', 'menu', 'ol', 'ul', 'fieldset', 'optgroup',
  'option', 'frameset', 'frame',
]);

const INLINE_BLOCK = new Set(['button', 'input', 'select', 'textarea', 'meter', 'progress', 'marquee']);

/** @type {Record<string, string>} */
const OTHER = {
  li: 'list-item',
  table: 'table',
  caption: 'table-caption',
  colgroup: 'table-column-group',
  col: 'table-column',
  thead: 'table-header-group',
  tbody: 'table-row-group',
  tfoot: 'table-footer-group',
  tr: 'table-row',
  td: 'table-cell',
  th: 'table-cell',
  ruby: 'ruby',
  rt: 'ruby-text',
  area: 'inline',
  map: 'inline',
  output: 'inline',
  q: 'inline',
};

const HTML_NS = 'http://www.w3.org/1999/xhtml';

/**
 * Last value of a property in the inline `style` attribute, lowercased, or "".
 * @param {Element} el
 * @param {string} prop
 * @returns {string}
 */
function inlineValue(el, prop) {
  const style = el.getAttribute('style');
  if (!style) return '';
  let value = '';
  for (const decl of style.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    if (decl.slice(0, i).trim().toLowerCase() !== prop) continue;
    value = decl.slice(i + 1).replace(/!\s*important\s*$/i, '').trim().toLowerCase();
  }
  return value;
}

/**
 * User agent default `display` of an element. Elements that are inline by
 * default give "" (no declared value), as jsdom's `getComputedStyle` did when
 * the engine used it: the name computation then keeps a space between the
 * texts of child elements, matching how `visibleText` joins them.
 * @param {Element} el
 * @returns {string}
 */
function defaultDisplay(el) {
  const tag = el.localName;
  if (el.hasAttribute('hidden')) return 'none';
  if (NONE.has(tag)) return 'none';
  if (el.namespaceURI !== HTML_NS) return '';
  if (tag === 'dialog' && !el.hasAttribute('open')) return 'none';
  if (tag === 'input' && (el.getAttribute('type') ?? '').trim().toLowerCase() === 'hidden') return 'none';
  if (BLOCK.has(tag)) return 'block';
  if (INLINE_BLOCK.has(tag)) return 'inline-block';
  return OTHER[tag] ?? '';
}

/**
 * `display` from the inline style, else the user agent default.
 * @param {Element} el
 * @returns {string}
 */
export function staticDisplay(el) {
  return inlineValue(el, 'display') || defaultDisplay(el);
}

/**
 * Inherited `visibility` from inline styles on the element and its ancestors.
 * @param {Element} el
 * @returns {string}
 */
export function staticVisibility(el) {
  /** @type {Element | null} */
  let cur = el;
  while (cur) {
    const v = inlineValue(cur, 'visibility');
    if (v && v !== 'inherit') return v;
    cur = cur.parentElement;
  }
  return 'visible';
}

/**
 * A minimal `CSSStyleDeclaration` with `display` and `visibility`.
 * @param {Element} el
 * @returns {CSSStyleDeclaration}
 */
export function staticStyle(el) {
  const display = staticDisplay(el);
  const visibility = staticVisibility(el);
  /** @type {Record<string, string>} */
  const values = { display, visibility };
  const decl = {
    display,
    visibility,
    /** @param {string} prop */
    getPropertyValue: (prop) => values[prop] ?? '',
  };
  return /** @type {CSSStyleDeclaration} */ (/** @type {unknown} */ (decl));
}
