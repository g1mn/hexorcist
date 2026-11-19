/**
 * A finding as produced by a rule, before localization.
 * @typedef {object} RawFinding
 * @property {string} rule
 * @property {string} wcag
 * @property {'possessed'} verdict
 * @property {string} selector
 * @property {string} visibleText
 * @property {string} checkerKey locale key for the "checker sees" text
 * @property {string} readerSays approximate spoken text
 * @property {string} [readerKey] locale key for the approximate spoken text; when set it replaces `readerSays`
 * @property {string} messageKey locale key for the message
 * @property {Record<string, string>} params placeholders for the locale strings
 */

/**
 * @typedef {object} Rule
 * @property {string} id
 * @property {string} wcag
 * @property {(doc: Document) => import('./_types.js').RawFinding[]} run
 */

export {};
