import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * Collect HTML files. A file gives itself; a directory gives all `*.html`
 * below it, sorted, with paths relative to the directory.
 * Throws when the path cannot be read.
 * @param {string} target
 * @returns {{ file: string, abs: string }[]}
 */
export function collectHtmlFiles(target) {
  const st = statSync(target);
  if (st.isFile()) return [{ file: target, abs: path.resolve(target) }];
  /** @type {{ file: string, abs: string }[]} */
  const found = [];
  /** @param {string} dir */
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        walk(abs);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) {
        found.push({ file: path.relative(target, abs).split(path.sep).join('/'), abs });
      }
    }
  };
  walk(target);
  return found.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}
