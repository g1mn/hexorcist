import { realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasConfiguredExtension } from './config.js';

/** @typedef {import('./config.js').Config} Config */

const MAX_DEPTH = 4;

/**
 * Parse a hook payload. Empty or invalid JSON gives undefined.
 * @param {string} text
 * @returns {unknown}
 */
export function parsePayload(text) {
  if (text.trim() === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Every string in the payload, up to depth 4, that looks like a path ending
 * in `.html` or `.htm`.
 * @param {unknown} payload
 * @param {Config} [config] when given, its extensions replace `.html`/`.htm`
 * @returns {string[]}
 */
export function collectPayloadPaths(payload, config) {
  /** @type {string[]} */
  const found = [];
  /**
   * @param {unknown} v
   * @param {number} depth
   */
  const walk = (v, depth) => {
    if (depth > MAX_DEPTH) return;
    if (typeof v === 'string') {
      const s = v.trim();
      if (s.length > 0 && s.length < 4096 && !/[\r\n\0]/.test(s)) {
        if (config ? hasConfiguredExtension(s, config) : /\.html?$/i.test(s)) found.push(s);
      }
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + 1);
    } else if (v !== null && typeof v === 'object') {
      for (const x of Object.values(v)) walk(x, depth + 1);
    }
  };
  walk(payload, 0);
  return found;
}

/**
 * Resolve candidate paths inside the root. Drops missing files and files
 * outside the root. Returns sorted, unique, root-relative POSIX paths.
 * @param {string[]} candidates
 * @param {string} root
 * @returns {{ rel: string, abs: string }[]}
 */
export function resolveInRoot(candidates, root) {
  const realRoot = realpathSync(root);
  /** @type {Map<string, string>} */
  const out = new Map();
  for (const c of candidates) {
    let p = c;
    if (/^file:\/\//i.test(p)) {
      try {
        p = fileURLToPath(p);
      } catch {
        continue;
      }
    }
    const abs = path.resolve(realRoot, p);
    let real;
    try {
      real = realpathSync(abs);
      if (!statSync(real).isFile()) continue;
    } catch {
      continue;
    }
    const rel = path.relative(realRoot, real);
    if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) continue;
    out.set(rel.split(path.sep).join('/'), real);
  }
  return [...out.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([rel, abs]) => ({ rel, abs }));
}
