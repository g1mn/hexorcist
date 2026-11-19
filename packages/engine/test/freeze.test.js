import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { appendFileSync, cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runFreezeCli, parseList, checkFreeze, FROZEN_FILE, FROZEN_DEPS_FILE } from '../src/freeze.js';
import { listRuleIds } from '../src/wire.js';
import { run } from '../src/cli.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SRC = path.join(ROOT, 'packages/engine/src');

/**
 * @param {string[]} argv
 */
function freeze(argv) {
  let out = '';
  let err = '';
  const code = runFreezeCli(argv, { out: (s) => (out += s), err: (s) => (err += s) });
  return { code, out, err };
}

describe('freeze lists of this repository', () => {
  it('freeze --check passes', () => {
    const r = freeze(['--check', '--root', ROOT]);
    expect(r.err).toBe('');
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^freeze ok: 12 rules and \d+ dependency files match the freeze lists\n$/);
  });

  it('FROZEN.txt has one sorted line per rule file, a dated header and the benchmark sentence', () => {
    const text = readFileSync(path.join(SRC, FROZEN_FILE), 'utf8');
    const lines = text.split('\n').filter((l) => l !== '');
    const comments = lines.filter((l) => l.startsWith('#'));
    const entries = lines.filter((l) => !l.startsWith('#'));
    expect(comments.some((l) => /\d{4}-\d{2}-\d{2}/.test(l))).toBe(true);
    expect(comments.join(' ')).toMatch(/frozen before the benchmark was built/);
    expect(comments.join(' ')).toMatch(/stated in the README/);
    const ids = listRuleIds(path.join(SRC, 'rules'));
    expect(entries).toHaveLength(ids.length);
    expect(entries.map((l) => l.split(' ')[0])).toEqual(ids);
    for (const l of entries) expect(l).toMatch(/^[a-z0-9-]+ [0-9a-f]{64}$/);
  });

  it('FROZEN-DEPS.txt lists the runner, checkDocument, shared modules and data, not the registry or locales', () => {
    const deps = [...parseList(readFileSync(path.join(SRC, FROZEN_DEPS_FILE), 'utf8')).keys()];
    for (const f of ['runner.js', 'a11y.js', 'rendered.js', 'speech.js', 'style.js', 'i18n.js', 'aria.js']) {
      expect(deps).toContain(f);
    }
    for (const f of readdirSync(path.join(SRC, 'data'))) expect(deps).toContain(`data/${f}`);
    expect(deps).not.toContain('rules/index.js');
    expect(deps.some((d) => d.includes('locales'))).toBe(false);
    expect(deps.some((d) => d.startsWith('rules/'))).toBe(false);
    expect(deps).toEqual([...deps].sort());
  });

  it('the receipt carries frozen: true', () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'hexorcist-receipt-'));
    try {
      let out = '';
      const code = run(['hook', 'receipt', '--root', tmp], { out: (s) => (out += s), err: () => {}, stdin: () => '' });
      expect(code).toBe(0);
      const rel = out.split(' ')[1];
      const doc = JSON.parse(readFileSync(path.join(tmp, rel), 'utf8'));
      expect(doc.frozen).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('freeze --check in a temporary copy', () => {
  /** @type {string} */
  let tmp;
  /** @type {string} */
  let src;

  beforeEach(() => {
    tmp = mkdtempSync(path.join(tmpdir(), 'hexorcist-freeze-'));
    src = path.join(tmp, 'packages/engine/src');
    cpSync(SRC, src, { recursive: true });
    cpSync(path.join(ROOT, 'packages/engine/locales'), path.join(tmp, 'packages/engine/locales'), { recursive: true });
  });

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  it('passes on an unchanged copy', () => {
    expect(freeze(['--check', '--root', tmp]).code).toBe(0);
  });

  it('fails when one byte of a rule file changes', () => {
    appendFileSync(path.join(src, 'rules/label-in-name.js'), ' ');
    const r = freeze(['--check', '--root', tmp]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('changed: packages/engine/src/rules/label-in-name.js');
    expect(r.err).toMatch(/freeze check failed: 1 difference/);
  });

  it('fails when one byte of a listed dependency changes', () => {
    const file = path.join(src, 'data/generic-names.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace('"button"', '"buttoN"'));
    const r = freeze(['--check', '--root', tmp]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('changed: packages/engine/src/data/generic-names.json');
  });

  it('fails when a dependency is missing', () => {
    rmSync(path.join(src, 'style.js'));
    const r = freeze(['--check', '--root', tmp]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('missing: packages/engine/src/style.js');
  });

  it('fails when an unlisted rule file is added', () => {
    writeFileSync(path.join(src, 'rules/new-rule.js'), 'export default { id: "new-rule", wcag: "1.1.1", run: () => [] };\n');
    const r = freeze(['--check', '--root', tmp]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('unlisted: packages/engine/src/rules/new-rule.js');
    expect(checkFreeze(src).ok).toBe(false);
  });

  it('prints the differences in the requested language', () => {
    appendFileSync(path.join(src, 'rules/label-in-name.js'), ' ');
    const r = freeze(['--check', '--root', tmp, '--lang', 'ko']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('변경됨: packages/engine/src/rules/label-in-name.js');
  });

  it('freeze --write in the copy writes lists that pass again', () => {
    appendFileSync(path.join(src, 'rules/label-in-name.js'), ' ');
    expect(freeze(['--write', '--root', tmp]).code).toBe(0);
    expect(freeze(['--check', '--root', tmp]).code).toBe(0);
  });

  it('usage errors exit 2', () => {
    expect(freeze(['--root', tmp]).code).toBe(2);
    expect(freeze(['--write', '--check', '--root', tmp]).code).toBe(2);
  });
});
