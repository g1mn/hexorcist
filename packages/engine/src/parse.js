import { JSDOM } from 'jsdom';

/**
 * Parse HTML into a DOM document.
 * Scripts are not run (jsdom default) and no subresources are loaded
 * (the `resources` option is left unset).
 * @param {string} html
 * @returns {Document}
 */
export function parseHtml(html) {
  const dom = new JSDOM(html);
  return dom.window.document;
}
