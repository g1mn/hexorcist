import { describe, it, expect, afterEach } from 'vitest';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runGen } from '../gen/index.js';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const src = path.join(repo, 'bench', 'test-src');
const comps = path.join(src, 'components.json');

/** @type {string[]} */
const tmps = [];
function tmp() {
  const d = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-benchtest-'));
  tmps.push(d);
  return d;
}
afterEach(() => {
  while (tmps.length) rmSync(/** @type {string} */ (tmps.pop()), { recursive: true, force: true });
});

/**
 * @param {string[]} args
 */
async function gen(args) {
  let out = '';
  let err = '';
  const code = await runGen(args, { out: (s) => (out += s), err: (s) => (err += s) });
  return { code, out, err };
}

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  /** @type {string[]} */
  const all = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) all.push(...walk(p));
    else all.push(p);
  }
  return all.sort();
}

const base = ['--src', src, '--components', comps, '--generated-at', '2026-01-01T00:00:00Z'];

describe('bench gen', () => {
  it('writes 3 x 12 possessed and 3 x 12 control files and nothing else under variants', async () => {
    const out = tmp();
    const r = await gen([...base, '--out', out]);
    expect(r.code).toBe(0);
    const files = walk(path.join(out, 'variants')).map((f) => path.relative(out, f));
    expect(files.filter((f) => f.endsWith('.possessed.html'))).toHaveLength(36);
    expect(files.filter((f) => f.endsWith('.real.html'))).toHaveLength(36);
    expect(files).toHaveLength(72);
    expect(walk(path.join(out, 'originals')).map((f) => path.basename(f))).toEqual(['T01.html', 'T02.html', 'T03.html']);
    expect(readFileSync(path.join(out, 'originals', 'T01.html'), 'utf8')).toBe(readFileSync(path.join(src, 'T01.html'), 'utf8'));
    expect(existsSync(path.join(out, 'holdout'))).toBe(false);
  });

  it('refuses a sha256 mismatch and writes nothing', async () => {
    const dir = tmp();
    cpSync(src, path.join(dir, 'src'), { recursive: true });
    writeFileSync(path.join(dir, 'src', 'T02.html'), '<p>changed</p>');
    const out = path.join(dir, 'out');
    const r = await gen(['--src', path.join(dir, 'src'), '--components', comps, '--out', out]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('T02: sha256 mismatch');
    expect(existsSync(out)).toBe(false);
  });

  it('is deterministic for the same seed and differs for another', async () => {
    const a = tmp();
    const b = tmp();
    const c = tmp();
    await gen([...base, '--out', a, '--seed', '7', '--holdout']);
    await gen([...base, '--out', b, '--seed', '7', '--holdout']);
    await gen([...base, '--out', c, '--seed', '8', '--holdout']);
    const fa = walk(a).map((f) => path.relative(a, f));
    expect(walk(b).map((f) => path.relative(b, f))).toEqual(fa);
    for (const f of fa) expect(readFileSync(path.join(b, f), 'utf8'), f).toBe(readFileSync(path.join(a, f), 'utf8'));
    const differing = fa.filter((f) => readFileSync(path.join(c, f), 'utf8') !== readFileSync(path.join(a, f), 'utf8'));
    expect(differing.length).toBeGreaterThan(0);
  });

  it('puts the attribution comment on every file and the manifest fields on every item', async () => {
    const out = tmp();
    await gen([...base, '--out', out, '--holdout']);
    const m = JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    expect(m.seed).toBe(1);
    expect(m.generatedAt).toBe('2026-01-01T00:00:00Z');
    expect(m.items).toHaveLength(3 * 14 * 2);
    for (const it of m.items) {
      expect(Object.keys(it).sort()).toEqual(
        ['component', 'extra', 'file', 'id', 'label', 'original', 'set', 'source', 'strategy', 'target', 'type', 'variant'].sort(),
      );
      expect(['variants', 'holdout']).toContain(it.set);
      expect(it.label).toBe(it.variant);
      expect(['mutate', 'inject']).toContain(it.strategy);
      expect(Object.keys(it.source).sort()).toEqual(['attribution', 'commit_sha', 'license', 'path', 'repo']);
      const text = readFileSync(path.join(out, it.file), 'utf8');
      expect(text.startsWith('<!--\nHexorcist test component\nLicense: MIT\nSource: hexorcist/test/bench/test-src/')).toBe(true);
      expect(text).toContain(`modified by the Hexorcist bench generator: ${it.type} ${it.variant}`);
      expect(existsSync(path.join(out, it.original))).toBe(true);
      expect(it.file.startsWith(it.set === 'holdout' ? 'holdout/' : 'variants/')).toBe(true);
    }
  });

  it('injects the listed element when nothing fits and records it', async () => {
    const out = tmp();
    await gen([...base, '--out', out, '--only', 'name-prohibited,interactive-not-focusable']);
    const m = JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    expect(m.items).toHaveLength(12);
    // T02 has no span, div role-less text-only element that fits the second type.
    const item = m.items.find((/** @type {{ id: string }} */ i) => i.id === 'T03.interactive-not-focusable.possessed');
    expect(item.strategy).toBe('inject');
    const text = readFileSync(path.join(out, item.file), 'utf8');
    expect(text).toContain('<div class="btn" role="button">Save</div>');
    expect(text.indexOf('<div class="btn"')).toBeLessThan(text.indexOf('</body>'));
    expect(text).not.toContain('tabindex="0">Save');
    const control = readFileSync(path.join(out, 'variants/T03/interactive-not-focusable.real.html'), 'utf8');
    expect(control).toContain('<div class="btn" role="button" tabindex="0">Save</div>');
    expect(m.items.some((/** @type {{ strategy: string }} */ i) => i.strategy === 'mutate')).toBe(true);
  });

  it('uses the same target for both variants of the same type where the type says so', async () => {
    const out = tmp();
    await gen([...base, '--out', out, '--only', 'label-in-name,alt-filename-duplicate,presentational-image-alt']);
    const m = JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    for (const i of m.items) {
      const twin = m.items.find((/** @type {{ component: string, type: string, variant: string }} */ j) => j.component === i.component && j.type === i.type && j.variant !== i.variant);
      expect(twin.target, i.id).toBe(i.target);
      expect(twin.strategy, i.id).toBe(i.strategy);
    }
  });

  it('writes nothing under holdout for an empty list and reads the list given', async () => {
    const dir = tmp();
    const empty = path.join(dir, 'types.json');
    writeFileSync(empty, JSON.stringify({ labelBasis: 'x', types: [] }));
    const out = path.join(dir, 'out');
    const r = await gen([...base, '--out', out, '--holdout', '--holdout-types', empty]);
    expect(r.code).toBe(0);
    expect(existsSync(path.join(out, 'holdout'))).toBe(false);
    const m = JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8'));
    expect(m.items.every((/** @type {{ set: string }} */ i) => i.set === 'variants')).toBe(true);
  });

  it('writes the two holdout types under holdout/ with set "holdout"', async () => {
    const out = tmp();
    await gen([...base, '--out', out, '--holdout']);
    const files = walk(path.join(out, 'holdout')).map((f) => path.relative(out, f));
    expect(files).toHaveLength(3 * 2 * 2);
    expect(files).toContain('holdout/T03/application-role-wrap.possessed.html');
    const wrap = readFileSync(path.join(out, 'holdout/T03/application-role-wrap.possessed.html'), 'utf8');
    expect(wrap).toContain('<div role="application" aria-label="Content"><article');
    const region = readFileSync(path.join(out, 'holdout/T03/application-role-wrap.real.html'), 'utf8');
    expect(region).toContain('<div role="region" aria-label="Content"><article');
    const focus = readFileSync(path.join(out, 'holdout/T01/focusable-generic-no-role.possessed.html'), 'utf8');
    expect(focus).toMatch(/<(div|span)[^>]* tabindex="0"/);
    expect(focus).not.toContain('role="region"');
  });

  it('rejects unknown types and a missing --out', async () => {
    expect((await gen([...base, '--out', tmp(), '--only', 'nope'])).code).toBe(2);
    expect((await gen(['--src', src])).code).toBe(2);
    mkdirSync(path.join(tmp(), 'x'));
  });
});
