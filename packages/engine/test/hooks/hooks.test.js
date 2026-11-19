import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeExpectations, stableStringify, collectPayloadPaths } from '../../src/hooks.js';

const bin = fileURLToPath(new URL('../../bin/hexorcist.js', import.meta.url));
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));

/** @param {string} name */
const payload = (name) => readFileSync(path.join(here, 'payloads', name), 'utf8');

/** @type {string[]} */
const tmpDirs = [];

/** Fresh temporary root in the OS temp dir. */
function tmpRoot() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-hook-'));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length) rmSync(/** @type {string} */ (tmpDirs.pop()), { recursive: true, force: true });
});

/**
 * Copy a file into the temp root, creating folders.
 * @param {string} from absolute source
 * @param {string} root
 * @param {string} rel destination relative to root
 */
function put(from, root, rel) {
  const to = path.join(root, rel);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}

/**
 * @param {string[]} args
 * @param {string} input
 * @param {string} root
 */
function hook(args, input, root) {
  const r = spawnSync(process.execPath, [bin, 'hook', ...args, '--root', root], {
    cwd: root,
    input,
    encoding: 'utf8',
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/** Root with a site page pair and one possessed fixture. */
function judgeRoot() {
  const root = tmpRoot();
  put(path.join(here, 'pages', 'checkout.html'), root, 'site/checkout.html');
  put(path.join(here, 'pages', 'about.html'), root, 'site/about.html');
  put(path.join(repo, 'fixtures', 'label-in-name', 'possessed.html'), root, 'fixtures/label-in-name/possessed.html');
  return root;
}

describe('hook judge', () => {
  it('exits 1 and prints both views on stderr for a saved possessed page', () => {
    const root = judgeRoot();
    const r = hook(['judge'], payload('save-possessed.json'), root);
    expect(r.code).toBe(1);
    expect(r.out).toBe('');
    expect(r.err).toContain('site/checkout.html');
    expect(r.err).toContain('label-in-name');
    expect(r.err).toContain('What the checker sees');
    expect(r.err).toContain('What a screen reader would say (approximate)');
    expect(r.err).toContain('has an accessible name: "Send"');
    expect(r.err).toContain('Send, button');
    expect(r.err).toContain('Fix: ');
  });

  it('finds an absolute path nested in the payload', () => {
    const root = judgeRoot();
    const input = JSON.stringify({ a: { b: { c: [path.join(root, 'site', 'checkout.html')] } } });
    expect(hook(['judge'], input, root).code).toBe(1);
  });

  it('exits 0 with no output for a real page', () => {
    const r = hook(['judge'], payload('save-real.json'), judgeRoot());
    expect(r).toEqual({ code: 0, out: '', err: '' });
  });

  it('exits 0 with no output for a path under fixtures/', () => {
    const r = hook(['judge'], payload('save-fixture.json'), judgeRoot());
    expect(r).toEqual({ code: 0, out: '', err: '' });
  });

  it('falls back to the changed files for a payload with no path', () => {
    // judgeRoot is not a git repository: no changed files, so exit 0 with no output.
    expect(hook(['judge'], payload('no-path.json'), judgeRoot())).toEqual({ code: 0, out: '', err: '' });
  });

  it('falls back to the changed files for an unparseable or empty payload', () => {
    const root = judgeRoot();
    expect(hook(['judge'], payload('unparseable.json'), root)).toEqual({ code: 0, out: '', err: '' });
    expect(hook(['judge'], '', root)).toEqual({ code: 0, out: '', err: '' });
  });

  it('drops files outside the root, under node_modules and under packages/engine/test', () => {
    const root = judgeRoot();
    put(path.join(here, 'pages', 'checkout.html'), root, 'node_modules/x/page.html');
    put(path.join(here, 'pages', 'checkout.html'), root, 'packages/engine/test/page.html');
    const outside = tmpRoot();
    put(path.join(here, 'pages', 'checkout.html'), outside, 'page.html');
    const input = JSON.stringify({
      paths: ['node_modules/x/page.html', 'packages/engine/test/page.html', path.join(outside, 'page.html'), '../page.html'],
    });
    expect(hook(['judge'], input, root)).toEqual({ code: 0, out: '', err: '' });
  });

  it('collects strings only up to depth 4', () => {
    expect(collectPayloadPaths({ a: { b: { c: { d: 'x.html' } } } })).toEqual(['x.html']);
    expect(collectPayloadPaths({ a: { b: { c: { d: { e: 'x.html' } } } } })).toEqual([]);
  });
});

/** Root with the two label-in-name fixtures. */
function expectRoot() {
  const root = tmpRoot();
  for (const kind of ['possessed', 'real']) {
    put(path.join(repo, 'fixtures', 'label-in-name', `${kind}.html`), root, `fixtures/label-in-name/${kind}.html`);
  }
  return root;
}

describe('hook expect', () => {
  it('--all with no payload scans the fixtures folder', () => {
    const root = expectRoot();
    const r = hook(['expect', '--all'], '', root);
    expect(r.code).toBe(0);
    expect(r.out).toBe('expected fixtures/expected.json files=2 mismatches=0\n');
    const doc = JSON.parse(readFileSync(path.join(root, 'fixtures', 'expected.json'), 'utf8'));
    expect(doc).toEqual({
      'fixtures/label-in-name/possessed.html': { kind: 'possessed', possessed: 4, rules: ['label-in-name'] },
      'fixtures/label-in-name/real.html': { kind: 'real', possessed: 0, rules: [] },
    });
  });

  it('a payload naming a new fixture adds its entry, and a second run changes no bytes', () => {
    const root = expectRoot();
    expect(hook(['expect', '--all'], '', root).code).toBe(0);
    put(path.join(repo, 'fixtures', 'generic-name', 'possessed.html'), root, 'fixtures/new-rule/possessed.html');
    const r = hook(['expect'], payload('create-fixture.json'), root);
    expect(r.code).toBe(0);
    expect(r.out).toBe('expected fixtures/expected.json files=3 mismatches=0\n');
    const file = path.join(root, 'fixtures', 'expected.json');
    const first = readFileSync(file);
    const doc = JSON.parse(first.toString('utf8'));
    expect(doc['fixtures/new-rule/possessed.html']).toEqual({ kind: 'possessed', possessed: 6, rules: ['generic-name'] });
    expect(Object.keys(doc)).toHaveLength(3);
    expect(hook(['expect'], payload('create-fixture.json'), root).code).toBe(0);
    expect(readFileSync(file).equals(first)).toBe(true);
    expect(hook(['expect', '--all'], '', root).code).toBe(0);
    expect(readFileSync(file).equals(first)).toBe(true);
  });

  it('marks a possessed.html without a finding as a mismatch and exits 1', () => {
    const root = expectRoot();
    put(path.join(repo, 'fixtures', 'label-in-name', 'real.html'), root, 'fixtures/new-rule/possessed.html');
    const r = hook(['expect'], payload('create-fixture.json'), root);
    expect(r.code).toBe(1);
    expect(r.out).toBe('');
    expect(r.err).toContain('fixtures/new-rule/possessed.html');
    expect(r.err).toContain('mismatches=1');
    const doc = JSON.parse(readFileSync(path.join(root, 'fixtures', 'expected.json'), 'utf8'));
    expect(doc['fixtures/new-rule/possessed.html']).toEqual({
      kind: 'possessed',
      mismatch: true,
      possessed: 0,
      rules: [],
    });
  });

  it('marks a real.html with a finding as a mismatch', () => {
    const root = expectRoot();
    put(path.join(repo, 'fixtures', 'label-in-name', 'possessed.html'), root, 'fixtures/other/real.html');
    const r = hook(['expect', '--all'], '', root);
    expect(r.code).toBe(1);
    expect(r.err).toContain('fixtures/other/real.html');
  });
});

describe('hook files', () => {
  const dir = path.join(repo, '.kiro', 'hooks');
  for (const [file, name] of [
    ['judge-on-save.json', 'judge-on-save'],
    ['update-fixture-expectations.json', 'update-fixture-expectations'],
  ]) {
    it(`${file} parses, uses v1 and points at the CLI`, () => {
      const doc = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
      expect(doc.version).toBe('v1');
      expect(Array.isArray(doc.hooks)).toBe(true);
      expect(doc.hooks).toHaveLength(1);
      const h = doc.hooks[0];
      expect(h.name).toBe(name);
      expect(h.action.type).toBe('command');
      expect(h.action.command).toMatch(/^node packages\/engine\/bin\/hexorcist\.js hook (judge|expect)$/);
      expect(existsSync(path.join(repo, 'packages/engine/bin/hexorcist.js'))).toBe(true);
      expect(h.timeout).toBe(60);
      expect(typeof h.description).toBe('string');
    });
  }

  it('matchers select the intended files', () => {
    const judge = JSON.parse(readFileSync(path.join(dir, 'judge-on-save.json'), 'utf8')).hooks[0];
    const exp = JSON.parse(readFileSync(path.join(dir, 'update-fixture-expectations.json'), 'utf8')).hooks[0];
    expect(new RegExp(judge.matcher).test('site/index.htm')).toBe(true);
    expect(new RegExp(judge.matcher).test('site/index.js')).toBe(false);
    expect(new RegExp(exp.matcher).test('fixtures/x/possessed.html')).toBe(true);
    expect(new RegExp(exp.matcher).test('site/x.html')).toBe(false);
  });
});

describe('repository fixtures/expected.json', () => {
  it('equals a fresh computation and has no mismatch', () => {
    const text = readFileSync(path.join(repo, 'fixtures', 'expected.json'), 'utf8');
    const fresh = computeExpectations(repo);
    expect(text).toBe(stableStringify(fresh));
    expect(Object.values(fresh).some((e) => e.mismatch)).toBe(false);
  });
});
