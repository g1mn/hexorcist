import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * @typedef {object} Config
 * @property {string[]} ignore glob list, relative to the root
 * @property {string[]} extensions file extensions with a leading dot
 */

export const CONFIG_FILE = 'hexorcist.config.json';

/** @type {Config} */
export const DEFAULT_CONFIG = {
  ignore: ['fixtures/**', 'packages/engine/test/**', 'node_modules/**'],
  extensions: ['.html', '.htm'],
};

/** Folders that are never judged, at any depth. */
const ALWAYS_IGNORED = new Set(['node_modules', '.git', '.hexorcist']);

/**
 * @param {unknown} v
 * @returns {v is string[]}
 */
function isStringList(v) {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

/**
 * Read `hexorcist.config.json` from the root. A missing or invalid file gives
 * the defaults; a valid key replaces the default of that key.
 * @param {string} root
 * @returns {Config}
 */
export function loadConfig(root) {
  try {
    const doc = JSON.parse(readFileSync(path.join(root, CONFIG_FILE), 'utf8'));
    if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return DEFAULT_CONFIG;
    return {
      ignore: isStringList(doc.ignore) ? doc.ignore : DEFAULT_CONFIG.ignore,
      extensions: isStringList(doc.extensions) && doc.extensions.length > 0
        ? doc.extensions.map((/** @type {string} */ e) => e.toLowerCase())
        : DEFAULT_CONFIG.extensions,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

/**
 * Glob to RegExp. `**` matches anything, `*` and `?` stay inside one segment.
 * @param {string} glob
 * @returns {RegExp}
 */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else re += '.*';
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/**
 * Is this root-relative POSIX path ignored?
 * @param {string} rel
 * @param {Config} config
 * @returns {boolean}
 */
export function isIgnored(rel, config) {
  if (rel.split('/').some((s) => ALWAYS_IGNORED.has(s))) return true;
  return config.ignore.some((g) => globToRegExp(g).test(rel));
}

/**
 * Does the path end in one of the configured extensions?
 * @param {string} p
 * @param {Config} config
 * @returns {boolean}
 */
export function hasConfiguredExtension(p, config) {
  const lower = p.toLowerCase();
  return config.extensions.some((e) => lower.endsWith(e));
}
