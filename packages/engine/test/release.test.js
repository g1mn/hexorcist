import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
/** @param {string} f */
const json = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));

describe('release metadata', () => {
  const license = readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
  for (const file of ['package.json', 'packages/engine/package.json']) {
    it(`${file} has description, keywords, license of LICENSE and node >= 20`, () => {
      const p = json(file);
      expect(p.description.length).toBeGreaterThan(10);
      expect(p.keywords.length).toBeGreaterThan(0);
      expect(license.startsWith(`${p.license} License`)).toBe(true);
      expect(p.engines.node).toMatch(/^>=20/);
    });
  }
  it('the engine keeps its hexorcist bin entry', () => {
    expect(json('packages/engine/package.json').bin).toEqual({ hexorcist: 'bin/hexorcist.js' });
  });
  it('npm run release-check runs a node file of this repository', () => {
    const script = json('package.json').scripts['release-check'];
    expect(script).toBe('node tools/release-check.js');
    expect(existsSync(path.join(ROOT, 'tools/release-check.js'))).toBe(true);
  });
  it('.kiro is not ignored', () => {
    for (const f of ['.gitignore']) {
      const lines = readFileSync(path.join(ROOT, f), 'utf8').split('\n').map((l) => l.trim());
      expect(lines.filter((l) => /^\/?\.kiro\/?$|^\.kiro\/\*\*?$/.test(l))).toEqual([]);
    }
  });
});
