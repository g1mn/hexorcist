// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const WEB = path.join(ROOT, 'web');
const indexHtml = readFileSync(path.join(WEB, 'index.html'), 'utf8');
const bodyHtml = /<body>([\s\S]*)<\/body>/.exec(indexHtml)?.[1] ?? '';
/** @type {any} */
const cases = JSON.parse(readFileSync(path.join(ROOT, 'records', 'cases.json'), 'utf8')).cases;
const i18n = (/** @type {string} */ l) => JSON.parse(readFileSync(path.join(WEB, 'i18n', `${l}.json`), 'utf8'));

const REAL = '<nav><ul><li><a href="#a">A</a></li></ul></nav>';
const POSSESSED = '<nav><ul aria-hidden="true"><li><a href="#a" tabindex="-1">A</a></li></ul></nav>';

/** @type {typeof import('../app.js')} */
let mod;
beforeAll(async () => {
  /** @type {any} */ (globalThis).__HEXORCIST_TEST__ = true;
  mod = await import('../app.js');
});

/** Loader injected in place of fetch: reads the page's own files from disk. */
const diskLoader = async (/** @type {string} */ name) =>
  JSON.parse(readFileSync(name.startsWith('records/') ? path.join(ROOT, name) : path.join(WEB, name), 'utf8'));

/** @type {() => any} */
const q = (id) => document.getElementById(id);

/**
 * @param {{ search?: string, load?: (name: string) => Promise<any>, storage?: any }} [o]
 */
async function mount(o = {}) {
  document.body.innerHTML = bodyHtml;
  document.documentElement.setAttribute('lang', 'en');
  document.documentElement.setAttribute('data-theme', 'dark');
  window.history.replaceState(null, '', `/web/${o.search ?? ''}`);
  const app = mod.createApp({
    document,
    window: /** @type {any} */ (window),
    load: o.load ?? diskLoader,
    storage: o.storage ?? null,
  });
  await app.init();
  return app;
}

const pick = (/** @type {string} */ id, /** @type {string} */ value) => {
  q(id).value = value;
  q(id).dispatchEvent(new window.Event('change', { bubbles: true }));
};
const tick = () => new Promise((r) => setTimeout(r, 20));

describe('first screen', () => {
  it('shows hx-001 with the recorded numbers', async () => {
    await mount();
    const c = cases[0];
    const en = i18n('en');
    const view = q('case-view').textContent;
    expect(c.id).toBe('hx-001');
    expect(q('case-select').value).toBe('hx-001');
    expect(view).toContain(`changed elements: violations ${c.checker.changed_violations}, needs review ${c.checker.changed_needs_review}`);
    expect(view).toContain(`items before: ${c.approx_reading.changed_region_items_before}, after: ${c.approx_reading.changed_region_items_after}`);
    expect(q('case-view').querySelector('.result-line')?.textContent).toBe(
      `The checker found new problems: 0. Approximate reading, items before: 13, after: 0.`,
    );
    expect(q('case-view').querySelector('.result-note')).toBeNull();
    const nums = [...q('case-view').querySelectorAll('.num')].map((n) => n.textContent);
    expect(nums).toEqual([String(c.checker.changed_violations), `${c.approx_reading.changed_region_items_before} → ${c.approx_reading.changed_region_items_after}`]);
    expect(view).toContain(String(c.checker.page_needs_review.nodes));
    expect(view).toContain(c.file);
    expect(view).toContain(en.noRealReading);
    expect(q('case-view').querySelector(`a[href="${c.pr}"]`)).not.toBeNull();
    const headings = [...q('case-view').querySelectorAll('h3')].map((h) => h.textContent);
    expect(headings).toEqual([en.headingChecker, en.headingReader]);
  });

  it('marks clean for the checker and possessed for the reader with words', async () => {
    await mount();
    const words = [...q('case-view').querySelectorAll('.verdict')].map((v) => v.textContent);
    expect(words).toEqual(['clean', 'possessed']);
    expect(q('case-view').querySelectorAll('svg[aria-hidden="true"]').length).toBe(2);
  });

  it('switches between the three recorded cases', async () => {
    await mount();
    expect([...q('case-select').options].map((o) => o.value)).toEqual(cases.map((c) => c.id));
    pick('case-select', 'hx-003');
    expect(q('case-view').textContent).toContain('templates/simple_chat_index.html');
    expect(q('live').textContent).toBe('Showing case hx-003.');
  });

  it('shows the loading state, then an error with a retry when records fail', async () => {
    let fail = true;
    const load = async (/** @type {string} */ n) => {
      if (n.startsWith('records/') && fail) throw new Error('no');
      return diskLoader(n);
    };
    await mount({ load });
    expect(q('case-view').textContent).toContain(i18n('en').errRecords);
    fail = false;
    q('case-view').querySelector('button').click();
    await tick();
    expect(q('case-view').querySelector('.result-line')).not.toBeNull();
  });
});

describe('language', () => {
  it('switching to ko changes html[lang], the title and the headings', async () => {
    await mount();
    pick('lang-select', 'ko');
    await tick();
    const ko = i18n('ko');
    expect(document.documentElement.getAttribute('lang')).toBe('ko');
    expect(document.title).toBe(ko.pageTitle);
    expect(document.querySelector('h1')?.textContent).toBe(ko.pageHeading);
    const headings = [...q('case-view').querySelectorAll('h3')].map((h) => h.textContent);
    expect(headings).toEqual([ko.headingChecker, ko.headingReader]);
    expect(window.location.search).toBe('?lang=ko');
  });

  it('?lang=xx falls back to en, ?lang=ja is used, ?lang=pt-BR maps to pt', async () => {
    await mount({ search: '?lang=xx' });
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    await mount({ search: '?lang=ja' });
    expect(document.documentElement.getAttribute('lang')).toBe('ja');
    await mount({ search: '?lang=pt-BR' });
    expect(document.documentElement.getAttribute('lang')).toBe('pt');
  });

  it('every place with spoken text carries the localized word for approximate', async () => {
    for (const lang of ['en', 'ko', 'de']) {
      await mount({ search: `?lang=${lang}` });
      q('fill-example').click();
      q('judge').click();
      const word = i18n(lang).approximate.toLowerCase();
      const spoken = [...document.querySelectorAll('.views-col > h3:nth-child(1), .speech-grid h3')].filter(
        (h) => h.textContent !== i18n(lang).headingChecker,
      );
      expect(spoken.length).toBeGreaterThanOrEqual(3);
      for (const h of spoken) expect(h.textContent?.toLowerCase(), lang).toContain(word);
    }
  });
});

describe('paste mode', () => {
  it('shows the empty state text, and the example button fills both boxes', async () => {
    await mount();
    expect(q('empty-state').hidden).toBe(false);
    expect(q('empty-state').textContent).toBe(i18n('en').emptyState);
    q('fill-example').click();
    expect(q('html-before').value).toBe(REAL);
    expect(q('html-after').value).toBe(POSSESSED);
    expect(q('empty-state').hidden).toBe(true);
  });

  it('reports hidden-visible-content and removed speech lines for the hx-001-like fragment', async () => {
    await mount();
    q('html-before').value = REAL;
    q('html-after').value = POSSESSED;
    q('judge').click();
    expect(q('results').hidden).toBe(false);
    const body = q('results-body');
    expect([...body.querySelectorAll('.finding code')].map((c) => c.textContent)).toContain('hidden-visible-content');
    const removed = [...body.querySelectorAll('li.removed')];
    expect(removed.length).toBeGreaterThan(0);
    expect(removed[0].querySelector('.tag').textContent).toBe('removed');
    expect(body.querySelector('.fix').textContent).toContain('Fix:');
    expect(document.activeElement).toBe(q('results-heading'));
    expect(q('live').textContent).toMatch(/Possessed in the after version/);
    expect(q('live').getAttribute('aria-live')).toBe('polite');
    expect(document.querySelectorAll('[aria-live]').length).toBe(1);
  });

  it('shows the no-findings text and the word clean when the after version is fine', async () => {
    await mount();
    q('html-before').value = REAL;
    q('html-after').value = REAL;
    q('judge').click();
    const body = q('results-body');
    expect(body.textContent).toContain(i18n('en').noFindings);
    expect(body.querySelector('.verdict').textContent).toBe('clean');
    expect(body.querySelectorAll('.finding').length).toBe(0);
  });

  it('shows errors: nothing to compare, and input over 2 MB, each with a way to try again', async () => {
    await mount();
    q('judge').click();
    expect(q('paste-error').hidden).toBe(false);
    expect(q('paste-error-text').textContent).toBe(i18n('en').errNothing);
    q('paste-retry').click();
    expect(q('paste-error').hidden).toBe(true);
    expect(document.activeElement).toBe(q('html-before'));
    q('html-before').value = 'a'.repeat(2 * 1024 * 1024 + 1);
    q('html-after').value = REAL;
    q('judge').click();
    expect(q('paste-error-text').textContent).toBe(i18n('en').errTooLarge);
    expect(q('results').hidden).toBe(true);
  });
});

describe('pull request address', () => {
  it('opens a recorded case, ignoring a trailing slash, query and scheme', async () => {
    await mount();
    q('pr-input').value = `${cases[1].pr}/?tab=files`.replace('https://', 'http://');
    q('pr-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
    expect(q('case-select').value).toBe('hx-002');
    expect(q('pr-message').hidden).toBe(true);
  });

  it('says that live loading is not in this version for an unknown address', async () => {
    await mount();
    q('pr-input').value = 'https://github.com/example/none/pull/1';
    q('pr-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
    expect(q('pr-message').hidden).toBe(false);
    expect(q('pr-message').textContent).toBe(i18n('en').prNotInVersion);
    expect(q('case-select').value).toBe('hx-001');
  });

  it('asks for an address when the field is empty', async () => {
    await mount();
    q('pr-form').dispatchEvent(new window.Event('submit', { cancelable: true }));
    expect(q('pr-message').textContent).toBe(i18n('en').prEmpty);
  });
});

describe('theme', () => {
  it('the toggle flips data-theme and aria-pressed, and keeps the choice', async () => {
    /** @type {Record<string, string>} */
    const store = {};
    const storage = { getItem: (/** @type {string} */ k) => store[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => void (store[k] = v) };
    await mount({ storage });
    const root = document.documentElement;
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(q('theme-toggle').getAttribute('aria-pressed')).toBe('false');
    q('theme-toggle').click();
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(q('theme-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(store['hexorcist-theme']).toBe('light');
    q('theme-toggle').click();
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(q('theme-toggle').getAttribute('aria-pressed')).toBe('false');
  });

  it('works when storage throws', async () => {
    const storage = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    await mount({ storage });
    q('theme-toggle').click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('starts light when the stored choice is light', async () => {
    await mount({ storage: { getItem: () => 'light', setItem: () => {} } });
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(q('theme-toggle').getAttribute('aria-pressed')).toBe('true');
  });
});
