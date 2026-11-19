import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTranslator, resolveLang, LANGUAGES } from '../src/i18n.js';

const bin = fileURLToPath(new URL('../bin/hexorcist.js', import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));

/** @param {string[]} args */
const cli = (args) => {
  const r = spawnSync(process.execPath, [bin, ...args], { cwd: root, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

describe('cli', () => {
  it('prints one valid JSON document and exits 1 for possessed files', () => {
    const r = cli(['check', 'fixtures/label-in-name/possessed.html', '--json']);
    expect(r.code).toBe(1);
    const doc = JSON.parse(r.out);
    expect(doc.tool).toBe('hexorcist');
    expect(doc.version).toBe('0.1.0');
    expect(doc.approximate).toBe(true);
    expect(doc.summary).toEqual({ files: 1, findings: 4, possessed: 4 });
    expect(Object.keys(doc.files[0].findings[0]).sort()).toEqual(
      ['checkerSees', 'message', 'readerSays', 'rule', 'selector', 'verdict', 'visibleText', 'wcag'].sort(),
    );
  });

  it('exits 0 when nothing is possessed', () => {
    const r = cli(['check', 'fixtures/label-in-name/real.html', '--json']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).summary).toEqual({ files: 1, findings: 0, possessed: 0 });
  });

  it('scans a directory in sorted order with relative paths', () => {
    const r = cli(['check', 'fixtures', '--json']);
    expect(r.code).toBe(1);
    const doc = JSON.parse(r.out);
    const names = doc.files.map((/** @type {{file: string}} */ f) => f.file);
    expect(names).toEqual([...names].sort());
    expect(names).toContain('label-in-name/possessed.html');
    const possessedFiles = names.filter((/** @type {string} */ n) => n.endsWith('/possessed.html'));
    expect(possessedFiles).toEqual([
      'alt-filename-duplicate/possessed.html',
      'broken-idref/possessed.html',
      'generic-name/possessed.html',
      'hidden-visible-content/possessed.html',
      'interactive-not-focusable/possessed.html',
      'interactive-tabindex-removed/possessed.html',
      'label-in-name/possessed.html',
      'lang-mismatch/possessed.html',
      'name-prohibited/possessed.html',
      'presentational-image-alt/possessed.html',
      'role-strips-semantics/possessed.html',
      'symbol-only-name/possessed.html',
    ]);
    expect(names.filter((/** @type {string} */ n) => n.endsWith('/real.html'))).toHaveLength(12);
    for (const f of doc.files) {
      const isPossessed = f.file.endsWith('possessed.html');
      expect(f.findings.length > 0, f.file).toBe(isPossessed || f.file === 'smoke.html');
    }
  });

  it('exits 2 on usage errors and unreadable paths, with empty stdout', () => {
    for (const args of [[], ['check'], ['scan', 'fixtures'], ['check', 'fixtures', '--bogus'], ['check', 'nope.html', '--json']]) {
      const r = cli(args);
      expect(r.code, args.join(' ')).toBe(2);
      expect(r.out).toBe('');
      expect(r.err).toContain('hexorcist:');
    }
  });

  it('text output shows both views and says approximate', () => {
    const r = cli(['check', 'fixtures/smoke.html']);
    expect(r.code).toBe(1);
    expect(r.out).toContain('Checker sees');
    expect(r.out).toContain('Screen reader would say (approximate)');
    expect(r.out).toContain('Send, button');
    expect(r.out).toContain('approximate');
  });

  it('translates messages with --lang and keeps machine output English', () => {
    const r = cli(['check', 'fixtures/smoke.html', '--json', '--lang', 'ko']);
    const f = JSON.parse(r.out).files[0].findings[0];
    expect(f.rule).toBe('label-in-name');
    expect(f.verdict).toBe('possessed');
    expect(f.message).toMatch(/[가-힣]/);
  });

  it('falls back to en for an unknown --lang', () => {
    const a = cli(['check', 'fixtures/smoke.html', '--json', '--lang', 'xx']);
    const b = cli(['check', 'fixtures/smoke.html', '--json']);
    expect(a.code).toBe(1);
    expect(a.out).toBe(b.out);
  });
});

describe('locales', () => {
  const dir = new URL('../locales/', import.meta.url);
  /** @param {string} l */
  const keys = (l) => Object.keys(JSON.parse(readFileSync(new URL(`${l}.json`, dir), 'utf8'))).sort();

  it('has exactly the 10 languages', () => {
    expect(readdirSync(dir).map((f) => f.replace('.json', '')).sort()).toEqual([...LANGUAGES].sort());
    expect(LANGUAGES).toHaveLength(10);
  });

  it('has identical keys in every file', () => {
    const en = keys('en');
    for (const l of LANGUAGES) expect(keys(l), l).toEqual(en);
  });

  it('keeps placeholders in every file', () => {
    /** @param {string} s */
    const ph = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
    const en = JSON.parse(readFileSync(new URL('en.json', dir), 'utf8'));
    for (const l of LANGUAGES) {
      const t = JSON.parse(readFileSync(new URL(`${l}.json`, dir), 'utf8'));
      for (const k of Object.keys(en)) expect(ph(t[k]), `${l}.${k}`).toEqual(ph(en[k]));
    }
  });

  it('has a non-empty string for every key in every file', () => {
    for (const l of LANGUAGES) {
      const t = JSON.parse(readFileSync(new URL(`${l}.json`, dir), 'utf8'));
      for (const [k, v] of Object.entries(t)) {
        expect(typeof v, `${l}.${k}`).toBe('string');
        expect(/** @type {string} */ (v).trim(), `${l}.${k} is empty: translate it`).not.toBe('');
      }
    }
  });

  it('resolves codes and falls back to en', () => {
    expect(resolveLang(undefined)).toBe('en');
    expect(resolveLang('xx')).toBe('en');
    expect(resolveLang('zh-TW')).toBe('zh-Hant');
    expect(resolveLang('zh')).toBe('zh-Hans');
    expect(resolveLang('pt-BR')).toBe('pt');
    expect(createTranslator('xx')('nothingPossessed')).toBe('Nothing possessed.');
  });
});

describe('no network in tests', () => {
  it('replaces fetch with a function that throws', () => {
    expect(() => fetch('http://example.invalid')).toThrow(/Network access is disabled/);
  });
});
