import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkHtml } from '../src/runner.js';
import { isRendered } from '../src/rendered.js';
import { parseHtml } from '../src/parse.js';

/** @param {string} p */
const fixture = (p) => readFileSync(new URL(`../../../fixtures/${p}`, import.meta.url), 'utf8');

/**
 * @param {string} html
 * @param {string} rule
 */
const flagged = (html, rule) => checkHtml(html).filter((f) => f.rule === rule);

/** @param {{ selector: string }[]} found */
const last = (found) => found.map((f) => f.selector.split(' > ').pop());

const SHAPE = ['checkerSees', 'message', 'readerSays', 'rule', 'selector', 'verdict', 'visibleText', 'wcag'].sort();

/** @param {string} body */
const page = (body) => `<!doctype html><html lang="en"><head><title>t</title></head><body>${body}</body></html>`;

describe('rendered helper', () => {
  /** @param {string} body */
  const target = (body) => {
    const doc = parseHtml(page(body));
    return isRendered(/** @type {Element} */ (doc.getElementById('t')));
  };

  it('treats aria-hidden as rendered and the documented hiding mechanisms as not rendered', () => {
    expect(target('<p id="t" aria-hidden="true">x</p>')).toBe(true);
    expect(target('<div hidden><p id="t">x</p></div>')).toBe(false);
    expect(target('<div style="display: none"><p id="t">x</p></div>')).toBe(false);
    expect(target('<div style="color:red; visibility:hidden !important"><p id="t">x</p></div>')).toBe(false);
    expect(target('<noscript><p id="t">x</p></noscript>')).toBe(false);
    expect(target('<dialog><p id="t">x</p></dialog>')).toBe(false);
    expect(target('<dialog open><p id="t">x</p></dialog>')).toBe(true);
    expect(target('<details><summary id="t">More</summary><p>x</p></details>')).toBe(true);
    expect(target('<details><summary>More</summary><p id="t">x</p></details>')).toBe(false);
    expect(target('<details open><summary>More</summary><p id="t">x</p></details>')).toBe(true);
    expect(target('<div inert><p id="t">x</p></div>')).toBe(false);
    expect(target('<div class="d-none"><p id="t">x</p></div>')).toBe(false);
    expect(target('<div class="collapse"><p id="t">x</p></div>')).toBe(false);
    expect(target('<div class="collapse show"><p id="t">x</p></div>')).toBe(true);
    expect(target('<div class="tab-pane active"><p id="t">x</p></div>')).toBe(true);
    expect(target('<div class="modal"><p id="t">x</p></div>')).toBe(false);
  });
});

describe('hidden-visible-content', () => {
  const rule = 'hidden-visible-content';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('hidden-visible-content/possessed.html'), rule);
    expect(last(found)).toEqual(['ul#desktop-nav', 'p#notice', 'span#stars', 'div#promo']);
    for (const f of found) {
      expect(Object.keys(f).sort()).toEqual(SHAPE);
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('1.3.1');
      expect(f.checkerSees).toContain('aria-hidden="true"');
      expect(f.readerSays.startsWith('(nothing;')).toBe(true);
    }
    expect(found[0].readerSays).toBe('(nothing; 7 visible links are skipped)');
    expect(found[0].visibleText).toContain('Home');
    expect(found[3].readerSays).toBe('(nothing; 2 visible controls are skipped)');
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('hidden-visible-content/real.html'))).toEqual([]);
  });

  it('counts letters and digits of any script and reports only the outermost element', () => {
    expect(last(flagged(page('<p id="k" aria-hidden="true">저장되었습니다</p>'), rule))).toEqual(['p#k']);
    expect(last(flagged(page('<p id="n" aria-hidden="true">42</p>'), rule))).toEqual(['p#n']);
    const nested = page('<div id="outer" aria-hidden="true"><p aria-hidden="true">Text</p><a href="/">Go</a></div>');
    expect(last(flagged(nested, rule))).toEqual(['div#outer']);
    expect(last(flagged(page('<div id="f" aria-hidden="true"><button>✓</button></div>'), rule))).toEqual(['div#f']);
  });

  it('ignores text inside svg title (unchanged 6.5, 6.6)', () => {
    expect(flagged(page('<svg aria-hidden="true"><title>Logo of ACME</title></svg>'), rule)).toEqual([]);
  });

  it('unchanged 6.5: decorative symbols without a letter or digit', () => {
    expect(flagged(page('<button aria-label="Close"><span aria-hidden="true">×</span></button>'), rule)).toEqual([]);
    expect(flagged(page('<span aria-hidden="true">★ ☰ → …</span>'), rule)).toEqual([]);
  });

  it('unchanged 6.6: an svg or icon inside a link or button named by other content', () => {
    const cases = [
      '<a href="/">Home <svg aria-hidden="true" width="9" height="9"><text>H</text></svg></a>',
      '<button><i class="material-icons" aria-hidden="true">search</i> Search</button>',
      '<button aria-label="Search"><span class="icon-search" aria-hidden="true">search</span></button>',
      '<a href="/cart">Cart <span class="fa fa-cart" aria-hidden="true">cart</span></a>',
    ];
    for (const c of cases) expect(flagged(page(c), rule), c).toEqual([]);
    // Without a name from other content, the icon text is the only label.
    expect(flagged(page('<button><i class="material-icons" aria-hidden="true">search</i></button>'), rule)).toHaveLength(1);
  });

  it('unchanged 6.7: visual text repeated by a visually hidden sibling', () => {
    for (const cls of ['visually-hidden', 'sr-only', 'screen-reader-text']) {
      const html = page(`<p><span aria-hidden="true">4.5★</span><span class="${cls}">4.5 out of 5 stars</span></p>`);
      expect(flagged(html, rule), cls).toEqual([]);
    }
    // A twin in another parent does not count.
    const apart = page('<p><span id="v" aria-hidden="true">4.5★</span></p><p><span class="sr-only">4.5 out of 5 stars</span></p>');
    expect(last(flagged(apart, rule))).toEqual(['span#v']);
  });

  it('unchanged 6.8: content that is not rendered', () => {
    const cases = [
      '<ul aria-hidden="true" hidden><li><a href="/">Home</a></li></ul>',
      '<ul aria-hidden="true" style="display:none"><li><a href="/">Home</a></li></ul>',
      '<ul aria-hidden="true" class="d-none"><li><a href="/">Home</a></li></ul>',
      '<div class="collapse"><p aria-hidden="true">Menu</p></div>',
      '<details><summary>More</summary><p aria-hidden="true">Hidden details</p></details>',
      '<dialog><p aria-hidden="true">Dialog text</p></dialog>',
      '<div inert><p aria-hidden="true">Inert text</p></div>',
      '<template><p aria-hidden="true">Template</p></template>',
    ];
    for (const c of cases) expect(flagged(page(c), rule), c).toEqual([]);
  });

  it('unchanged 6.9: aria-hidden="false"', () => {
    expect(flagged(page('<nav aria-hidden="false"><a href="/">Home</a></nav>'), rule)).toEqual([]);
  });

  it('translates the reader text and keeps it approximate in the heading', () => {
    const ko = checkHtml(fixture('hidden-visible-content/possessed.html'), {
      t: (k, p) => `${k}:${JSON.stringify(p ?? {})}`,
    }).find((f) => f.rule === rule);
    expect(ko?.readerSays).toBe('readerSkippedLinks:{"count":"7"}');
  });
});

describe('interactive-tabindex-removed', () => {
  const rule = 'interactive-tabindex-removed';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('interactive-tabindex-removed/possessed.html'), rule);
    expect(last(found)).toEqual(['a#skip', 'a#nav-home', 'a#nav-pricing', 'a#nav-docs', 'input#email', 'button#save']);
    for (const f of found) {
      expect(Object.keys(f).sort()).toEqual(SHAPE);
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('2.1.1');
      expect(f.checkerSees).toBe('has a valid tabindex: "-1"');
    }
    expect(found[0].readerSays).toBe('Skip to content, link');
    expect(found[1].readerSays).toBe('(nothing; it is inside aria-hidden)');
    expect(found[5].readerSays).toBe('Subscribe, button');
  });

  it('the visible nav list with aria-hidden and tabindex="-1" links is flagged by both rules', () => {
    const all = checkHtml(fixture('interactive-tabindex-removed/possessed.html'));
    expect(all.filter((f) => f.rule === 'hidden-visible-content').map((f) => f.selector)).toEqual(['ul#desktop-nav']);
    expect(all.filter((f) => f.rule === rule && f.selector.startsWith('a#nav-'))).toHaveLength(3);
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('interactive-tabindex-removed/real.html'))).toEqual([]);
  });

  it('covers every native interactive element and interactive roles that the older rule does not', () => {
    const cases = [
      '<a href="/x" tabindex="-1">X</a>',
      '<map name="m"><area href="/x" alt="X" tabindex="-1"></map>',
      '<button tabindex="-1">X</button>',
      '<input aria-label="X" tabindex="-1">',
      '<select aria-label="X" tabindex="-1"><option>a</option></select>',
      '<textarea aria-label="X" tabindex="-1"></textarea>',
      '<details><summary tabindex="-1">X</summary></details>',
      '<div contenteditable="true" aria-label="X" tabindex="-1">x</div>',
      '<div role="option" aria-selected="false" tabindex="-1">X</div>',
      '<a href="/x" tabindex="-5">X</a>',
    ];
    for (const c of cases) expect(flagged(page(c), rule), c).toHaveLength(1);
    expect(flagged(page('<input type="hidden" name="x" tabindex="-1">'), rule)).toEqual([]);
    // One bug, one finding: role="link" without focus is left to interactive-not-focusable.
    const span = checkHtml(page('<span role="link" tabindex="-1">Docs</span>')).map((f) => f.rule);
    expect(span).toEqual(['interactive-not-focusable']);
  });

  it('unchanged 7.5: items inside a container with aria-activedescendant', () => {
    const html = page(
      '<div role="listbox" tabindex="0" aria-label="Fruit" aria-activedescendant="o1">'
        + '<div role="option" id="o1" tabindex="-1" aria-selected="true">Apple</div>'
        + '<div role="option" id="o2" tabindex="-1" aria-selected="false">Pear</div></div>',
    );
    expect(flagged(html, rule)).toEqual([]);
  });

  it('unchanged 7.6: roving tabindex in a composite widget', () => {
    const zero = page('<div role="toolbar" aria-label="F"><button tabindex="0">Bold</button><button tabindex="-1">Italic</button></div>');
    const native = page('<div role="toolbar" aria-label="F"><button>Bold</button><button tabindex="-1">Italic</button></div>');
    const options = page(
      '<ul role="listbox" aria-label="F"><li role="option" tabindex="0" aria-selected="true">A</li>'
        + '<li role="option" tabindex="-1" aria-selected="false">B</li></ul>',
    );
    for (const html of [zero, native, options]) expect(flagged(html, rule), html).toEqual([]);
    // No item in the tab order: the whole toolbar is unreachable.
    const none = page('<div role="toolbar" aria-label="F"><button id="b" tabindex="-1">Bold</button><button id="i" tabindex="-1">Italic</button></div>');
    expect(last(flagged(none, rule))).toEqual(['button#b', 'button#i']);
    // A peer of another kind does not count.
    const other = page('<div role="toolbar" aria-label="F"><a href="/h">Help</a><button id="b" tabindex="-1">Bold</button></div>');
    expect(last(flagged(other, rule))).toEqual(['button#b']);
  });

  it('unchanged 7.7: disabled and aria-disabled elements', () => {
    const cases = [
      '<button disabled tabindex="-1">Save</button>',
      '<a href="/x" aria-disabled="true" tabindex="-1">Next</a>',
      '<fieldset disabled><input aria-label="Name" tabindex="-1"></fieldset>',
    ];
    for (const c of cases) expect(flagged(page(c), rule), c).toEqual([]);
  });

  it('unchanged 7.8: non-interactive programmatic focus targets', () => {
    const cases = ['<h2 id="main" tabindex="-1">Main</h2>', '<div tabindex="-1">Panel</div>', '<main tabindex="-1">x</main>'];
    for (const c of cases) expect(flagged(page(c), rule), c).toEqual([]);
  });

  it('unchanged 7.9: content that is not rendered', () => {
    const cases = [
      '<div hidden><button tabindex="-1">Save</button></div>',
      '<div style="display:none"><a href="/" tabindex="-1">Home</a></div>',
      '<div class="dropdown-menu"><a href="/" tabindex="-1">Home</a></div>',
      '<details><summary>More</summary><a href="/" tabindex="-1">Home</a></details>',
      '<dialog><button tabindex="-1">OK</button></dialog>',
    ];
    for (const c of cases) expect(flagged(page(c), rule), c).toEqual([]);
  });

  it('7.3: an aria-hidden ancestor does not make a visible control "not rendered"', () => {
    expect(last(flagged(page('<div aria-hidden="true"><button id="b" tabindex="-1">Save</button></div>'), rule))).toEqual(['button#b']);
  });
});
