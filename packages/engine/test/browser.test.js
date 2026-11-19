import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { diffSpeech } from '../src/diff.js';
import { fixKey, judgeHtml, judgePair, MAX_HTML, parseInBrowser } from '../src/browser.js';

const { DOMParser } = new JSDOM('').window;
const Parser = /** @type {any} */ (DOMParser);

const REAL = '<nav><ul><li><a href="#a">A</a></li></ul></nav>';
const POSSESSED = '<nav><ul aria-hidden="true"><li><a href="#a" tabindex="-1">A</a></li></ul></nav>';

describe('diffSpeech', () => {
  it('marks same, removed and added lines in order', () => {
    expect(diffSpeech(['a', 'b', 'c'], ['a', 'c', 'd'])).toEqual([
      { type: 'same', line: 'a' },
      { type: 'removed', line: 'b' },
      { type: 'same', line: 'c' },
      { type: 'added', line: 'd' },
    ]);
  });
  it('handles empty lists', () => {
    expect(diffSpeech([], [])).toEqual([]);
    expect(diffSpeech(['x'], [])).toEqual([{ type: 'removed', line: 'x' }]);
    expect(diffSpeech([], ['x'])).toEqual([{ type: 'added', line: 'x' }]);
  });
  it('keeps a repeated line', () => {
    expect(diffSpeech(['a', 'a'], ['a']).map((d) => d.type)).toEqual(['same', 'removed']);
  });
});

describe('browser entry', () => {
  it('does not import jsdom', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/browser.js', import.meta.url)), 'utf8');
    const diff = readFileSync(fileURLToPath(new URL('../src/diff.js', import.meta.url)), 'utf8');
    expect(src.replace(/\/\/.*$/gm, '')).not.toMatch(/jsdom/);
    expect(diff).not.toMatch(/\bimport\b/);
  });
  it('parses with a DOMParser and speaks lines', () => {
    expect(parseInBrowser('<p>x</p>', Parser).body.textContent).toBe('x');
    expect(judgeHtml(REAL, { Parser }).lines.length).toBeGreaterThan(0);
  });
  it('judges a pair: possessed after, removed lines', () => {
    const r = judgePair(REAL, POSSESSED, { Parser });
    expect(r.approximate).toBe(true);
    expect(r.after.findings.map((f) => f.rule)).toContain('hidden-visible-content');
    expect(r.after.findings[0].fix).toBeTruthy();
    expect(r.summary.removed).toBeGreaterThan(0);
    expect(r.summary.possessed).toBeGreaterThan(0);
    expect(judgePair(REAL, REAL, { Parser }).summary.possessed).toBe(0);
  });
  it('localizes the findings and builds the fix key', () => {
    expect(fixKey('label-in-name')).toBe('fixLabelInName');
    const en = judgeHtml(POSSESSED, { Parser, lang: 'en' }).findings[0];
    const ko = judgeHtml(POSSESSED, { Parser, lang: 'ko' }).findings[0];
    expect(ko.message).not.toBe(en.message);
  });
  it('has a size limit of 2 MB', () => {
    expect(MAX_HTML).toBe(2 * 1024 * 1024);
  });
});
