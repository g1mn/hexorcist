import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const WEB = fileURLToPath(new URL('../', import.meta.url));
const LANGS = ['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de', 'pt', 'vi'];

/** @param {string} lang @returns {Record<string, string>} */
const load = (lang) => JSON.parse(readFileSync(path.join(WEB, 'i18n', `${lang}.json`), 'utf8'));
const en = load('en');
const placeholders = (/** @type {string} */ s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('web/i18n files', () => {
  it('are exactly the ten languages', () => {
    expect(readdirSync(path.join(WEB, 'i18n')).sort()).toEqual(LANGS.map((l) => `${l}.json`).sort());
  });
  for (const lang of LANGS) {
    it(`${lang}: same keys as en, no empty values, same placeholders`, () => {
      const table = load(lang);
      expect(Object.keys(table).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(table)) {
        expect(typeof v, `${lang}.${k}`).toBe('string');
        expect(v.trim(), `${lang}.${k}`).not.toBe('');
        expect(placeholders(v), `${lang}.${k}`).toEqual(placeholders(en[k]));
      }
    });
    it(`${lang}: spoken-text headings carry the word for approximate`, () => {
      const table = load(lang);
      for (const key of ['headingReader', 'statReading', 'speechBeforeHeading', 'speechAfterHeading', 'footerNote', 'readerNames']) {
        expect(table[key].toLowerCase(), `${lang}.${key}`).toContain(table.approximate.toLowerCase());
      }
    });
  }
});

describe('keys used by the page exist in en.json', () => {
  it('data-i18n keys of index.html, and the fallback text equals en', () => {
    const html = readFileSync(path.join(WEB, 'index.html'), 'utf8');
    const found = [...html.matchAll(/<(\w+)[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)</g)];
    expect(found.length).toBeGreaterThan(10);
    for (const [, , key, text] of found) {
      expect(en[key], key).toBeDefined();
      expect(text.trim(), key).toBe(en[key]);
    }
  });
  it('keys used in app.js', () => {
    const js = readFileSync(path.join(WEB, 'app.js'), 'utf8');
    const keys = [...js.matchAll(/\b(?:t|rich)\(\s*'([A-Za-z0-9]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(30);
    for (const key of keys) expect(en[key], key).toBeDefined();
  });
  it('en.json has no key that nothing uses', () => {
    const js = readFileSync(path.join(WEB, 'app.js'), 'utf8') + readFileSync(path.join(WEB, 'reader-view.js'), 'utf8');
    const html = readFileSync(path.join(WEB, 'index.html'), 'utf8');
    const used = new Set([
      ...[...js.matchAll(/\b(?:t|rich)\(\s*'([A-Za-z0-9]+)'/g)].map((m) => m[1]),
      ...[...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
      'possessed', 'clean', // used as t(kind)
      'tagAdded', 'tagRemoved', // used as t(d.type === ... ? 'tagAdded' : 'tagRemoved')
    ]);
    expect(Object.keys(en).filter((k) => !used.has(k))).toEqual([]);
  });
});

describe('numbers come from records, not from text files', () => {
  it('html and i18n files hold no recorded number', () => {
    const cases = JSON.parse(readFileSync(path.join(WEB, '..', 'records', 'cases.json'), 'utf8')).cases;
    const text = readFileSync(path.join(WEB, 'index.html'), 'utf8') + JSON.stringify(en);
    for (const c of cases) {
      for (const n of [c.approx_reading.changed_region_items_before, c.checker.page_needs_review.nodes]) {
        if (n >= 10) expect(text).not.toMatch(new RegExp(`(?<![\\w-])${n}(?![\\w-])`));
      }
    }
  });
});
