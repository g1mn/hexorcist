// @vitest-environment jsdom
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createTranslator } from '../../packages/engine/src/i18n.js';

const ROOT = process.cwd();
const WEB = path.join(ROOT, 'web');
const indexHtml = readFileSync(path.join(WEB, 'index.html'), 'utf8');
const bodyHtml = /<body>([\s\S]*)<\/body>/.exec(indexHtml)?.[1] ?? '';
const css = readFileSync(path.join(WEB, 'style.css'), 'utf8');
/** @type {any[]} */
const cases = JSON.parse(readFileSync(path.join(ROOT, 'records', 'cases.json'), 'utf8')).cases;
const i18n = (/** @type {string} */ l) => JSON.parse(readFileSync(path.join(WEB, 'i18n', `${l}.json`), 'utf8'));
const en = i18n('en');

const REAL = '<nav><ul><li><a href="#a">A</a></li></ul></nav>';
const POSSESSED = '<nav><ul aria-hidden="true"><li><a href="#a" tabindex="-1">A</a></li></ul></nav>';
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`;

/** @type {typeof import('../app.js')} */
let mod;
beforeAll(async () => {
  /** @type {any} */ (globalThis).__HEXORCIST_TEST__ = true;
  mod = await import('../app.js');
});

const diskLoader = async (/** @type {string} */ name) =>
  JSON.parse(readFileSync(name.startsWith('records/') ? path.join(ROOT, name) : path.join(WEB, name), 'utf8'));
/** @type {() => any} */
const q = (id) => document.getElementById(id);

/** @param {{ search?: string }} [o] */
async function mount(o = {}) {
  document.body.innerHTML = bodyHtml;
  document.documentElement.setAttribute('lang', 'en');
  window.history.replaceState(null, '', `/web/${o.search ?? ''}`);
  const app = mod.createApp({ document, window: /** @type {any} */ (window), load: diskLoader, storage: null });
  await app.init();
  return app;
}
const tick = () => new Promise((r) => setTimeout(r, 20));

/**
 * Judge two fragments and turn the reader view on.
 * @param {string} before
 * @param {string} after
 * @param {boolean} [readerOn]
 */
async function judge(before, after, readerOn = true) {
  q('html-before').value = before;
  q('html-after').value = after;
  q('judge').click();
  if (readerOn) {
    q('reader-toggle').checked = true;
    q('reader-toggle').dispatchEvent(new window.Event('change', { bubbles: true }));
  }
}
const frame = () => q('reader-view').querySelector('iframe');
const srcdoc = () => frame().getAttribute('srcdoc');
const active = () => new window.DOMParser().parseFromString(srcdoc(), 'text/html').querySelector('[data-hx-active]');

describe('b08 page review fixes', () => {
  it('has an inline icon so the browser asks for no favicon.ico', () => {
    expect(indexHtml).toMatch(/<link rel="icon" href="data:image\/svg\+xml,/);
  });

  it('gives #case-view a vertical rhythm made of a spacing token', () => {
    const rule = /#case-view\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/display:\s*grid/);
    expect(rule).toMatch(/gap:\s*var\(--space-[1-7]\)/);
  });

  it('says that the zero is for the default rules when an experimental rule flagged an element', async () => {
    await mount();
    const withNote = cases.filter((c) => c.checker.changed_experimental_violations > 0);
    expect(withNote.length).toBeGreaterThan(0);
    for (const c of cases) {
      q('case-select').value = c.id;
      q('case-select').dispatchEvent(new window.Event('change', { bubbles: true }));
      const note = q('case-view').querySelector('.result-note');
      if (c.checker.changed_experimental_violations > 0) {
        expect(note?.textContent, c.id).toBe(en.resultDefaultNote);
        expect(q('case-view').textContent).toContain(`experimental rules: ${c.checker.changed_experimental_violations}`);
      } else {
        expect(note, c.id).toBeNull();
      }
    }
  });

  it('count strings put the number after a label in every language (no "{n} rules with")', () => {
    for (const lang of ['en', 'es', 'fr', 'de', 'pt']) {
      const table = i18n(lang);
      for (const key of ['checkerPage', 'checkerChanged', 'readerCount', 'readerNames', 'summaryLine', 'resultLine', 'resultLineSame']) {
        expect(table[key], `${lang}.${key}`).not.toMatch(/\{\w+\}\s+(rules|nodes|violations|problems|items|names|findings|lines|règles|nœuds|éléments|noms|constats|lignes|reglas|nodos|elementos|nombres|hallazgos|líneas|Regeln|Knoten|Einträge|Namen|Befunde|Zeilen|regras|nós|itens|nomes|deteções|linhas)/i);
      }
    }
  });

  it('the English page reads "rules with violations: 1, nodes: 4" for a count of one', async () => {
    const text = en.checkerPage.replace('{vRules}', '1').replace('{vNodes}', '4');
    expect(text).toContain('rules with violations: 1, nodes: 4');
  });
});

describe('reader view toggle and frame', () => {
  it('is a labelled checkbox, off by default, and shows no frame until it is on', async () => {
    await mount();
    expect(q('reader-toggle').type).toBe('checkbox');
    expect(q('reader-toggle').checked).toBe(false);
    expect(document.querySelector('label[for="reader-toggle"]')?.textContent).toBe('Reader view');
    await judge(REAL, POSSESSED, false);
    expect(frame()).toBeNull();
    expect(q('reader-view').hidden).toBe(true);
  });

  it('shows the after HTML in an iframe with an empty sandbox, srcdoc and the CSP as the first child of head', async () => {
    await mount();
    await judge(REAL, POSSESSED);
    const f = frame();
    expect(f).not.toBeNull();
    expect(f.hasAttribute('sandbox')).toBe(true);
    expect(f.getAttribute('sandbox')).toBe('');
    expect(f.hasAttribute('src')).toBe(false);
    expect(f.getAttribute('title')).toBe(en.readerFrameTitle);
    const html = srcdoc();
    expect(html.startsWith('<!doctype html><html><head>' + CSP)).toBe(true);
    const parsed = new window.DOMParser().parseFromString(html, 'text/html');
    expect(parsed.head.firstElementChild?.outerHTML).toBe(CSP);
    expect(parsed.querySelector('nav')).not.toBeNull();
    expect(q('reader-view').hidden).toBe(false);
  });

  it('makes the pasted page unable to navigate or load: no refresh, no base address, no script run', async () => {
    await mount();
    const hostile = '<meta http-equiv="refresh" content="0; url=https://example.invalid/"><base href="https://example.invalid/"><script>window.top.location="https://example.invalid/"</script><img src="https://example.invalid/x.png"><p>Hello</p>';
    await judge(REAL, hostile);
    const parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    expect(parsed.querySelectorAll('meta[http-equiv]').length).toBe(1);
    expect(parsed.querySelector('meta[http-equiv]')?.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    const bases = [...parsed.querySelectorAll('base')];
    expect(bases.length).toBe(1);
    expect(bases[0].getAttribute('href')).toBeNull();
    expect(bases[0].getAttribute('target')).toBe('_blank');
    expect(/** @type {any} */ (window).top.location.href).not.toContain('example.invalid');
  });

  it('removes the frame when the checkbox is switched off', async () => {
    await mount();
    await judge(REAL, POSSESSED);
    q('reader-toggle').checked = false;
    q('reader-toggle').dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(frame()).toBeNull();
    expect(q('reader-view').hidden).toBe(true);
  });

  it('is built again in the new language, with the localized labels', async () => {
    await mount();
    await judge(REAL, POSSESSED);
    expect(srcdoc()).toContain(en.readerSkipped);
    q('lang-select').value = 'ko';
    q('lang-select').dispatchEvent(new window.Event('change', { bubbles: true }));
    await tick();
    const ko = i18n('ko');
    expect(q('reader-toggle').checked).toBe(true);
    expect(frame().getAttribute('title')).toBe(ko.readerFrameTitle);
    expect(srcdoc()).toContain(ko.readerSkipped);
    expect(srcdoc()).not.toContain(en.readerSkipped);
    expect(document.querySelector('label[for="reader-toggle"]')?.textContent).toBe(ko.readerViewToggle);
  });
});

describe('spoken lines and marks', () => {
  it('lists the approximate lines of the after version, one per row, under a heading with the word approximate', async () => {
    await mount();
    await judge(
      '<h1>Docs</h1><button>Close</button>',
      '<h1>Docs</h1><button>Close</button><a href="/x">Read more</a>',
    );
    const rows = [...q('reader-view').querySelectorAll('.reader-rows li')].map((li) => li.textContent);
    expect(rows).toEqual(['Docs, heading level 1', 'Close, button', 'Read more, link']);
    const heading = q('reader-view').querySelector('.reader-side h3').textContent;
    expect(heading).toContain('approximate');
    expect(q('reader-view').querySelector('.hint').textContent).toBe(en.readerKeyboardHint);
  });

  it('marks what the reader skips, with a hatched overlay label in the frame and a text list', async () => {
    await mount();
    await judge(REAL, POSSESSED);
    const parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    const skipped = parsed.querySelector('[data-hx-skip]');
    expect(skipped?.getAttribute('data-hx-skip')).toBe('skipped by the screen reader (approximate)');
    expect(parsed.querySelector('style')?.textContent).toMatch(/repeating-linear-gradient/);
    const marks = [...q('reader-view').querySelectorAll('.reader-marks li')];
    expect(marks.length).toBeGreaterThan(0);
    expect(marks[0].textContent).toContain('skipped by the screen reader (approximate)');
    expect(marks[0].classList.contains('skipped')).toBe(true);
  });

  it('marks tabindex-removed controls the same way', async () => {
    await mount();
    await judge('<button>Save</button>', '<button tabindex="-1">Save</button>');
    const parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    expect(parsed.querySelector('button')?.getAttribute('data-hx-skip')).toBe(en.readerSkipped);
  });

  it('labels an element whose spoken name differs from its visible text with both strings', async () => {
    await mount();
    await judge('<button>Submit</button>', '<button aria-label="Send">Submit</button>');
    const parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    const label = parsed.querySelector('button')?.getAttribute('data-hx-name') ?? '';
    expect(label).toContain('Send');
    expect(label).toContain('Submit');
    expect(label).toContain('approximate');
    expect(q('reader-view').querySelector('.reader-mark.name').textContent).toContain('Submit');
  });

  it('says so when there is no mark', async () => {
    await mount();
    await judge(REAL, REAL);
    expect(q('reader-view').querySelector('.reader-marks').textContent).toBe(en.readerNoMarks);
    expect(new window.DOMParser().parseFromString(srcdoc(), 'text/html').querySelector('[data-hx-skip]')).toBeNull();
  });
});

describe('keyboard and motion', () => {
  it('rows and marks are focusable; focus outlines the element, blur clears it, Enter scrolls through a fragment refresh', async () => {
    await mount();
    await judge('<p>Intro</p><button>Close</button>', '<p>Intro</p><button>Close</button><h2 id="end">End</h2>');
    const rows = [...q('reader-view').querySelectorAll('.reader-rows li')];
    expect(rows.map((r) => r.getAttribute('tabindex'))).toEqual(['0', '0', '0']);
    expect(active()).toBeNull();
    rows[2].focus();
    let parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    expect(parsed.querySelector('[data-hx-active]')?.id).toBe('end');
    expect(parsed.querySelector('meta[http-equiv="refresh"]')).toBeNull();
    rows[2].dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    expect(parsed.querySelector('meta[http-equiv="refresh"]')?.getAttribute('content')).toBe('0; url=#end');
    expect(parsed.head.firstElementChild?.outerHTML).toBe(CSP);
    rows[2].blur();
    expect(active()).toBeNull();
    expect(srcdoc()).not.toContain('http-equiv="refresh"');
  });

  it('hover outlines the matching element and leaving clears it; a row without an element outlines nothing', async () => {
    await mount();
    await judge('<p>x</p>', '<nav><ul><li><a href="#a">Home</a></li></ul></nav>');
    const rows = [...q('reader-view').querySelectorAll('.reader-rows li')];
    const link = rows.find((r) => r.textContent === 'Home, link');
    expect(link).toBeDefined();
    link?.dispatchEvent(new window.Event('mouseenter'));
    let parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    expect(parsed.querySelector('[data-hx-active]')?.localName).toBe('a');
    link?.dispatchEvent(new window.Event('mouseleave'));
    expect(active()).toBeNull();
    // a line spoken for no element of its own: body text
    await judge('<p>x</p>', 'plain text only');
    const only = q('reader-view').querySelector('.reader-rows li');
    expect(only.getAttribute('tabindex')).toBe('0');
    only.focus();
    parsed = new window.DOMParser().parseFromString(srcdoc(), 'text/html');
    expect(parsed.querySelector('[data-hx-active]')).toBeNull();
  });

  it('adds no animation: the frame style and the page css have no animation for the reader view', async () => {
    await mount();
    await judge(REAL, POSSESSED);
    expect(srcdoc()).not.toMatch(/animation|transition|@keyframes/);
    const readerCss = css.split('\n').filter((l) => /reader|\.speech del|\.speech ins/.test(l)).join('\n');
    expect(readerCss).not.toMatch(/animation|transition/);
    // the only animation of the page stays switched off under reduced motion
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.enter \{ animation: none; \}/);
  });
});

describe('errors', () => {
  it('shows the error state and switches the checkbox off when the frame cannot be built', async () => {
    await mount();
    await judge(REAL, POSSESSED, false);
    const Real = window.DOMParser;
    /** @type {any} */ (window).DOMParser = class {
      parseFromString() {
        throw new Error('no parser');
      }
    };
    try {
      q('reader-toggle').checked = true;
      q('reader-toggle').dispatchEvent(new window.Event('change', { bubbles: true }));
    } finally {
      window.DOMParser = Real;
    }
    expect(q('paste-error').hidden).toBe(false);
    expect(q('paste-error-text').textContent).toBe(en.errReaderView);
    expect(q('reader-toggle').checked).toBe(false);
    expect(frame()).toBeNull();
  });

  it('shows the too-large error instead of the view when the after HTML is above 2 MB', async () => {
    await mount();
    await judge(REAL, POSSESSED, false);
    q('html-after').value = 'a'.repeat(2 * 1024 * 1024 + 1);
    // the judged input is the last one that passed, so call the toggle through a second, oversized judge
    q('judge').click();
    expect(q('paste-error-text').textContent).toBe(en.errTooLarge);
    expect(frame()).toBeNull();
  });
});

describe('word-level lines', () => {
  it('shows removed words in <del> and added words in <ins>, each with a visually hidden word', async () => {
    await mount();
    await judge('<button>Close dialog</button>', '<button aria-label="Close window">Close dialog</button>', false);
    const del = q('results-body').querySelectorAll('li.removed del');
    const ins = q('results-body').querySelectorAll('li.added ins');
    expect(del.length).toBe(1);
    expect(ins.length).toBe(1);
    expect(del[0].querySelector('.visually-hidden').textContent).toBe('removed: ');
    expect(ins[0].querySelector('.visually-hidden').textContent).toBe('added: ');
    expect(del[0].textContent).toContain('dialog,');
    expect(ins[0].textContent).toContain('window,');
    expect(q('results-body').querySelector('li.removed .line').textContent).toContain('Close');
  });

  it('localizes the hidden words', async () => {
    await mount({ search: '?lang=de' });
    await judge('<button>Close dialog</button>', '<button aria-label="Close window">Close dialog</button>', false);
    const de = i18n('de');
    expect(q('results-body').querySelector('del .visually-hidden').textContent).toBe(`${de.tagRemoved}: `);
    expect(q('results-body').querySelector('ins .visually-hidden').textContent).toBe(`${de.tagAdded}: `);
  });

  it('leaves a line without a partner to its tag', async () => {
    await mount();
    await judge(REAL, POSSESSED, false);
    expect(q('results-body').querySelectorAll('del, ins').length).toBe(0);
    expect(q('results-body').querySelector('li.removed .tag').textContent).toBe('removed');
  });
});

describe('export', () => {
  it('copies the Markdown block to the clipboard', async () => {
    await mount();
    await judge(REAL, POSSESSED, false);
    const writeText = vi.fn(async () => {});
    Object.defineProperty(window.navigator, 'clipboard', { value: { writeText }, configurable: true });
    q('copy-pr').click();
    await tick();
    expect(writeText).toHaveBeenCalledTimes(1);
    const md = /** @type {any} */ (writeText.mock.calls[0])[0];
    expect(md).toContain('### Hexorcist report');
    expect(md).toContain('#### `hidden-visible-content`');
    expect(md).toContain('What the checker sees');
    expect(md).toContain('What a screen reader would say (approximate)');
    expect(md).toContain('_Generated by Hexorcist. Spoken text is approximate; no real screen reader was run._');
    expect(q('pr-comment-box').hidden).toBe(true);
    expect(q('export-status').textContent).toBe(en.copied);
    expect(q('live').textContent).toBe(en.copied);
  });

  it('falls back to a selected read-only text area when the clipboard is missing or refuses', async () => {
    await mount();
    await judge(REAL, POSSESSED, false);
    for (const clipboard of [undefined, { writeText: async () => { throw new Error('denied'); } }]) {
      Object.defineProperty(window.navigator, 'clipboard', { value: clipboard, configurable: true });
      q('pr-comment-box').hidden = true;
      q('copy-pr').click();
      await tick();
      const area = q('pr-comment-text');
      expect(q('pr-comment-box').hidden).toBe(false);
      expect(area.readOnly).toBe(true);
      expect(area.value).toContain('### Hexorcist report');
      expect(area.selectionStart).toBe(0);
      expect(area.selectionEnd).toBe(area.value.length);
      expect(document.activeElement).toBe(area);
      expect(q('export-status').textContent).toBe(en.copyFallback);
      expect(document.querySelector('label[for="pr-comment-text"]')).not.toBeNull();
    }
  });

  it('uses the language of the page for the Markdown', async () => {
    await mount({ search: '?lang=ko' });
    await judge(REAL, POSSESSED, false);
    Object.defineProperty(window.navigator, 'clipboard', { value: undefined, configurable: true });
    q('copy-pr').click();
    await tick();
    expect(q('pr-comment-text').value).toContain(createTranslator('ko')('prFooter'));
  });

  it('downloads the same report as check --json, approximate true', async () => {
    await mount();
    await judge(REAL, POSSESSED, false);
    /** @type {string[]} */
    const hrefs = [];
    const click = vi.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(function (/** @type {HTMLAnchorElement} */ this_) {
      hrefs.push(/** @type {any} */ (this).getAttribute('href'));
    });
    try {
      q('download-json').click();
    } finally {
      click.mockRestore();
    }
    expect(hrefs.length).toBe(1);
    const json = decodeURIComponent(hrefs[0].replace(/^data:application\/json;charset=utf-8,/, ''));
    const report = JSON.parse(json);
    expect(report.tool).toBe('hexorcist');
    expect(report.approximate).toBe(true);
    expect(Object.keys(report).sort()).toEqual(['approximate', 'files', 'summary', 'tool', 'version']);
    expect(report.summary.possessed).toBeGreaterThan(0);
    expect(Object.keys(report.files[0].findings[0]).sort()).toEqual(
      ['checkerSees', 'message', 'readerSays', 'rule', 'selector', 'verdict', 'visibleText', 'wcag'].sort(),
    );
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('does nothing before a result exists', async () => {
    await mount();
    q('copy-pr').click();
    await tick();
    expect(q('pr-comment-box').hidden).toBe(true);
  });
});

describe('every new key', () => {
  it('has a value with the word approximate where it speaks about spoken text, in all ten languages', () => {
    for (const lang of ['en', 'ko', 'ja', 'zh-Hans', 'zh-Hant', 'es', 'fr', 'de', 'pt', 'vi']) {
      const table = i18n(lang);
      for (const key of ['readerSkipped', 'readerNameDiffers', 'readerMarksHeading']) {
        expect(table[key].toLowerCase(), `${lang}.${key}`).toContain(table.approximate.toLowerCase());
      }
    }
  });
});
