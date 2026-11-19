import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES } from '../../src/i18n.js';

const bin = fileURLToPath(new URL('../../bin/hexorcist.js', import.meta.url));
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));

/** @param {string} name */
const payload = (name) => readFileSync(path.join(here, 'payloads', name), 'utf8');

/** @type {string[]} */
const tmpDirs = [];
afterEach(() => {
  while (tmpDirs.length) rmSync(/** @type {string} */ (tmpDirs.pop()), { recursive: true, force: true });
});

/**
 * @param {string} root
 * @param {string} rel
 */
function copyIn(root, rel) {
  const to = path.join(root, rel);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(path.join(repo, rel), to);
}

/**
 * A temporary git repository with the engine layout: locales, two wired
 * rules with fixtures, and the generated registry.
 */
function wireRoot() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-b04-'));
  tmpDirs.push(root);
  expect(spawnSync('git', ['init', '-q'], { cwd: root }).status).toBe(0);
  for (const l of LANGUAGES) copyIn(root, `packages/engine/locales/${l}.json`);
  for (const id of ['label-in-name', 'generic-name']) {
    copyIn(root, `packages/engine/src/rules/${id}.js`);
    copyIn(root, `fixtures/${id}/possessed.html`);
    copyIn(root, `fixtures/${id}/real.html`);
  }
  copyIn(root, 'packages/engine/src/rules/_types.js');
  expect(wire(['wire'], '', root).code).toBe(0);
  return root;
}

/**
 * @param {string[]} args
 * @param {string} input
 * @param {string} root
 */
function wire(args, input, root) {
  const r = spawnSync(process.execPath, [bin, ...args, '--root', root], { cwd: root, input, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/**
 * Every file under the root except `.git`, with its bytes.
 * @param {string} root
 * @returns {Record<string, string>}
 */
function snapshot(root) {
  /** @type {Record<string, string>} */
  const out = {};
  /** @param {string} dir */
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git') continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else out[path.relative(root, abs).split(path.sep).join('/')] = readFileSync(abs, 'utf8');
    }
  };
  walk(root);
  return out;
}

const DEMO_RULE = `/** @typedef {import('./_types.js').RawFinding} RawFinding */
export default {
  id: 'demo-rule',
  wcag: '4.1.2',
  /** @param {Document} _doc @returns {RawFinding[]} */
  run(_doc) {
    return [{ rule: 'demo-rule', wcag: '4.1.2', verdict: 'possessed', selector: 'x', visibleText: '',
      checkerKey: 'checkerNamePresent', readerSays: '', messageKey: 'demoRule', params: {} }].slice(0, 0);
  },
};
`;

/** @param {string} root */
const locale = (root, /** @type {string} */ l) =>
  JSON.parse(readFileSync(path.join(root, 'packages', 'engine', 'locales', `${l}.json`), 'utf8'));

/** @param {string} root */
const registry = (root) => readFileSync(path.join(root, 'packages', 'engine', 'src', 'rules', 'index.js'), 'utf8');

/** @param {string} root */
function createDemoRule(root) {
  writeFileSync(path.join(root, 'packages', 'engine', 'src', 'rules', 'demo-rule.js'), DEMO_RULE);
}

describe('hook wire', () => {
  it('wires a newly created rule named in the payload', () => {
    const root = wireRoot();
    createDemoRule(root);
    const r = wire(['hook', 'wire'], payload('create-rule.json'), root);
    expect(r.code).toBe(0);
    expect(r.err).toBe('');
    expect(registry(root)).toContain("import demoRule from './demo-rule.js';");
    expect(registry(root)).toContain('  demoRule,');
    for (const kind of ['possessed', 'real']) {
      const stub = readFileSync(path.join(root, 'fixtures', 'demo-rule', `${kind}.html`), 'utf8');
      expect(stub).toMatch(/<!-- hexorcist-stub: add /);
    }
    for (const l of LANGUAGES) {
      const t = locale(root, l);
      expect(t.demoRule, l).toBe('');
      expect(t.fixDemoRule, l).toBe('');
      // Existing keys keep their values.
      expect(t.checkerNamePresent.length, l).toBeGreaterThan(0);
    }
    expect(r.out).toContain('wire demo-rule');
    expect(r.out).toContain('[ ] Real cases in fixtures/demo-rule/possessed.html');
    expect(r.out).toContain('[ ] Locale values translated in all 10 languages (20 empty)');
    expect(r.out).toContain('[x] Rule registry updated: packages/engine/src/rules/index.js');
    expect(r.out).toMatch(/wired packages\/engine\/src\/rules\/index\.js rules=3 changes=\d+\n$/);
    // Rules that were already wired are not touched.
    expect(existsSync(path.join(root, 'fixtures', 'label-in-name', 'possessed.html'))).toBe(true);
  });

  it('changes nothing on a second run', () => {
    const root = wireRoot();
    createDemoRule(root);
    expect(wire(['hook', 'wire'], payload('create-rule.json'), root).code).toBe(0);
    const before = snapshot(root);
    const again = wire(['hook', 'wire'], payload('create-rule.json'), root);
    expect(again.code).toBe(0);
    expect(snapshot(root)).toEqual(before);
    expect(again.out).toMatch(/changes=0\n$/);
    const scan = wire(['hook', 'wire'], payload('no-path.json'), root);
    expect(scan.code).toBe(0);
    expect(snapshot(root)).toEqual(before);
    expect(scan.out).toBe('wired packages/engine/src/rules/index.js rules=3 changes=0\n');
  });

  it('falls back to scanning the rules folder when the payload names no path', () => {
    const root = wireRoot();
    createDemoRule(root);
    const r = wire(['hook', 'wire'], payload('no-path.json'), root);
    expect(r.code).toBe(0);
    expect(registry(root)).toContain("import demoRule from './demo-rule.js';");
    expect(existsSync(path.join(root, 'fixtures', 'demo-rule', 'real.html'))).toBe(true);
    expect(locale(root, 'ko').demoRule).toBe('');
    expect(r.out).toContain('wire demo-rule');
    expect(r.out).not.toContain('wire label-in-name');
  });

  it('does not crash on an unparseable or empty payload, and still wires', () => {
    for (const input of [payload('unparseable.json'), '']) {
      const root = wireRoot();
      createDemoRule(root);
      const r = wire(['hook', 'wire'], input, root);
      expect(r.code).toBe(0);
      expect(r.err).toBe('');
      expect(registry(root)).toContain('demoRule');
    }
  });

  it('writes a rule skeleton into an empty rule file so the registry still loads', () => {
    const root = wireRoot();
    writeFileSync(path.join(root, 'packages', 'engine', 'src', 'rules', 'demo-rule.js'), '');
    expect(wire(['hook', 'wire'], payload('create-rule.json'), root).code).toBe(0);
    const text = readFileSync(path.join(root, 'packages', 'engine', 'src', 'rules', 'demo-rule.js'), 'utf8');
    expect(text).toContain("id: 'demo-rule'");
    expect(text).toContain('export default');
    expect(locale(root, 'en').demoRule).toBe('');
  });

  it('exits 0 even on bad arguments, and `wire` regenerates the registry', () => {
    const root = wireRoot();
    expect(wire(['hook', 'wire', '--bogus'], '', root).code).toBe(0);
    createDemoRule(root);
    const r = wire(['wire'], '', root);
    expect(r.code).toBe(0);
    expect(r.out).toBe('wired packages/engine/src/rules/index.js rules=3 changes=1\n');
    expect(wire(['wire', '--bogus'], '', root).code).toBe(2);
  });
});
