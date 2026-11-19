import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { checkDocument } from '../src/runner.js';
import { speakLines } from '../src/speech.js';
import { run } from '../src/cli.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SRC = fileURLToPath(new URL('../src/', import.meta.url));

// Only the DOMParser of a jsdom window is used; documents are not built with
// the JSDOM constructor, so they have no window (defaultView is null), as in a
// browser.
const { DOMParser } = new JSDOM('').window;

/** @param {string} html */
const parse = (html) => new DOMParser().parseFromString(html, 'text/html');

/**
 * Run the CLI in-process and return its JSON report.
 * @param {string[]} argv
 */
function cliJson(argv) {
  let out = '';
  run(argv, { out: (s) => (out += s), err: () => {} });
  return JSON.parse(out);
}

const possessed = readdirSync(path.join(ROOT, 'fixtures'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => path.join('fixtures', d.name, 'possessed.html'))
  .sort();

describe('checkDocument on a DOMParser document', () => {
  it('covers every rule fixture', () => {
    expect(possessed.length).toBe(12);
  });

  for (const rel of possessed) {
    it(`gives the same result as the CLI for ${rel}`, () => {
      const abs = path.join(ROOT, rel);
      const cli = cliJson(['check', abs, '--json']);
      expect(cli.files).toHaveLength(1);
      const doc = parse(readFileSync(abs, 'utf8'));
      expect(doc.defaultView).toBeNull();
      const result = checkDocument(doc, { file: cli.files[0].file, lang: 'en' });
      expect(result.findings.length).toBeGreaterThan(0);
      expect(result).toEqual(cli.files[0]);
    });
  }

  it('localizes with lang like the CLI does', () => {
    const abs = path.join(ROOT, 'fixtures/label-in-name/possessed.html');
    const cli = cliJson(['check', abs, '--json', '--lang', 'ko']);
    const result = checkDocument(parse(readFileSync(abs, 'utf8')), { file: cli.files[0].file, lang: 'ko' });
    expect(result).toEqual(cli.files[0]);
  });

  it('leaves the document without a window afterwards', () => {
    const doc = parse('<button aria-label="Go forward">Next</button>');
    checkDocument(doc);
    expect(doc.defaultView).toBeNull();
  });
});

describe('approximate speech on a Document or an Element', () => {
  it('speaks a document and a single element', () => {
    const doc = parse('<h1>Drafts</h1><p>Two saved.</p><button>Save draft</button>');
    expect(speakLines(doc)).toEqual(['Drafts, heading level 1', 'Two saved.', 'Save draft, button']);
    const button = doc.querySelector('button');
    expect(button).not.toBeNull();
    expect(speakLines(/** @type {Element} */ (button))).toEqual(['Save draft, button']);
  });

  it('skips aria-hidden and hidden content', () => {
    const doc = parse('<p aria-hidden="true">Gone</p><p hidden>Also gone</p><a href="/x">Stay</a>');
    expect(speakLines(doc)).toEqual(['Stay, link']);
  });
});

describe('jsdom stays in the Node parsing module', () => {
  it('no rule, the runner, the speech or style module imports jsdom or node built-ins', () => {
    const files = [
      'runner.js', 'speech.js', 'style.js', 'a11y.js', 'aria.js', 'rendered.js', 'i18n.js',
      ...readdirSync(path.join(SRC, 'rules')).filter((f) => f.endsWith('.js')).map((f) => `rules/${f}`),
    ];
    for (const f of files) {
      const src = readFileSync(path.join(SRC, f), 'utf8');
      expect(src, f).not.toMatch(/from\s+['"]jsdom['"]/);
      expect(src, f).not.toMatch(/from\s+['"]node:/);
    }
    expect(readFileSync(path.join(SRC, 'parse.js'), 'utf8')).toMatch(/from 'jsdom'/);
  });
});
