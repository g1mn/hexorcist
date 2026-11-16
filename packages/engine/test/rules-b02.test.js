import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkHtml } from '../src/runner.js';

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

describe('generic-name', () => {
  const rule = 'generic-name';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('generic-name/possessed.html'), rule);
    expect(last(found)).toEqual(['button#close', 'a#more', 'div#tab1', 'a#img-link', 'input#go', 'button#opts']);
    for (const f of found) {
      expect(Object.keys(f).sort()).toEqual(SHAPE);
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('2.4.4');
      expect(f.checkerSees).toContain('accessible name');
    }
    expect(found[0].readerSays).toBe('button, button');
    expect(found[1].readerSays).toBe('Click here., link');
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('generic-name/real.html'))).toEqual([]);
  });

  it('ignores case, surrounding whitespace and trailing punctuation', () => {
    for (const label of ['BUTTON', '  Read   More… ', 'click here!', 'Learn more:', 'X', 'Info?']) {
      expect(flagged(`<button aria-label="${label}"><svg></svg></button>`, rule), label).toHaveLength(1);
    }
  });

  it('covers each interactive kind and each author-supplied source', () => {
    const cases = [
      '<input type="submit" aria-label="button">',
      '<input type="reset" aria-label="here">',
      '<div role="menuitem" tabindex="-1" aria-label="menu item"></div>',
      '<div role="switch" tabindex="0" aria-checked="false" aria-label="label"></div>',
      '<span role="checkbox" tabindex="0" aria-checked="false" aria-label="untitled"></span>',
      '<span role="radio" tabindex="0" aria-checked="false" aria-label="details"></span>',
      '<a href="/x" title="more"></a>',
    ];
    for (const html of cases) expect(flagged(html, rule), html).toHaveLength(1);
  });

  it('unchanged: generic word from visible content is not flagged', () => {
    expect(flagged('<a href="/post/1">Read more</a>', rule)).toEqual([]);
    expect(flagged('<button>More</button>', rule)).toEqual([]);
    expect(flagged('<input type="submit" value="Click">', rule)).toEqual([]);
    expect(flagged('<a href="/x" title="more">Read the full post</a>', rule)).toEqual([]);
  });

  it('unchanged: specific author-supplied name is not flagged', () => {
    expect(flagged('<button aria-label="Close dialog"><svg></svg></button>', rule)).toEqual([]);
    expect(flagged('<a href="/t"><img src="t.png" alt="Meet the team"></a>', rule)).toEqual([]);
    expect(flagged('<button aria-label="More options"><svg></svg></button>', rule)).toEqual([]);
  });

  it('unchanged: non-interactive element is not flagged', () => {
    expect(flagged('<nav aria-label="menu item"><a href="/">Home</a></nav>', rule)).toEqual([]);
    expect(flagged('<section aria-label="details"><p>Text</p></section>', rule)).toEqual([]);
    expect(flagged('<img src="a.png" alt="icon">', rule)).toEqual([]);
  });
});

describe('name-prohibited', () => {
  const rule = 'name-prohibited';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('name-prohibited/possessed.html'), rule);
    expect(last(found)).toEqual(['span#info', 'div#price', 'p#note', 'strong#warn']);
    for (const f of found) {
      expect(Object.keys(f).sort()).toEqual(SHAPE);
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('4.1.2');
    }
    expect(found[0].checkerSees).toBe('has aria-label: "More info"');
    expect(found[0].readerSays).toBe('ⓘ');
    expect(found[1].checkerSees).toBe('has aria-labelledby: "Price per month, billed yearly"');
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('name-prohibited/real.html'))).toEqual([]);
  });

  it('flags each role which cannot be named, implicit roles included', () => {
    const cases = [
      '<span aria-label="n">x</span>',
      '<div aria-label="n">x</div>',
      '<code aria-label="n">x</code>',
      '<del aria-label="n">x</del>',
      '<em aria-label="n">x</em>',
      '<ins aria-label="n">x</ins>',
      '<p aria-label="n">x</p>',
      '<strong aria-label="n">x</strong>',
      '<sub aria-label="n">x</sub>',
      '<sup aria-label="n">x</sup>',
      '<table><caption aria-label="n">x</caption></table>',
      '<div role="generic" aria-label="n">x</div>',
      '<div role="paragraph" aria-label="n">x</div>',
      '<span role="presentation" aria-label="n">x</span>',
      '<span role="none" aria-label="n">x</span>',
    ];
    for (const html of cases) expect(flagged(html, rule), html).toHaveLength(1);
  });

  it('unchanged: label on a role that allows naming is not flagged', () => {
    const cases = [
      '<button aria-label="Close">x</button>',
      '<a href="/" aria-label="Home">h</a>',
      '<img src="a.png" alt="" aria-label="Logo">',
      '<nav aria-label="Main"><a href="/">Home</a></nav>',
      '<section aria-label="News"><p>x</p></section>',
      '<div role="region" aria-label="News">x</div>',
      '<div role="dialog" aria-label="Settings">x</div>',
      '<div role="group" aria-label="Price">x</div>',
      '<button role="none" aria-label="Close">x</button>',
    ];
    for (const html of cases) expect(flagged(html, rule), html).toEqual([]);
  });

  it('unchanged: span role="img" with aria-label is not flagged', () => {
    expect(flagged('<span role="img" aria-label="More info">ⓘ</span>', rule)).toEqual([]);
  });

  it('unchanged: visually hidden text inside the element is not flagged', () => {
    expect(
      flagged('<span class="info">ⓘ<span class="visually-hidden">More info</span></span>', rule),
    ).toEqual([]);
  });
});

describe('interactive-not-focusable', () => {
  const rule = 'interactive-not-focusable';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('interactive-not-focusable/possessed.html'), rule);
    expect(last(found)).toEqual(['div#save', 'span#docs', 'div#t1', 'div#t2', 'div#agree']);
    for (const f of found) {
      expect(Object.keys(f).sort()).toEqual(SHAPE);
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('2.1.1');
    }
    expect(found[0].readerSays).toBe('Save, button');
    expect(found[0].checkerSees).toBe('has role "button"');
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('interactive-not-focusable/real.html'))).toEqual([]);
  });

  it('flags each interactive role without focus', () => {
    for (const role of ['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem']) {
      expect(flagged(`<section><div role="${role}">Do it</div></section>`, rule), role).toHaveLength(1);
    }
  });

  it('unchanged: native button, link and form controls are not flagged', () => {
    const cases = [
      '<button role="tab">A</button>',
      '<a href="/x" role="button">A</a>',
      '<input type="checkbox" role="switch">',
      '<select role="menuitem"><option>a</option></select>',
      '<textarea role="button"></textarea>',
      '<summary role="button">More</summary>',
    ];
    for (const html of cases) expect(flagged(html, rule), html).toEqual([]);
  });

  it('unchanged: tabindex="0" is not flagged', () => {
    expect(flagged('<div role="button" tabindex="0">Save</div>', rule)).toEqual([]);
    expect(flagged('<div role="button" tabindex="3">Save</div>', rule)).toEqual([]);
  });

  it('unchanged: items inside an aria-activedescendant container are not flagged', () => {
    expect(
      flagged(
        '<div role="menu" tabindex="0" aria-activedescendant="m1"><div id="m1" role="menuitem">Cut</div><div role="menuitem">Copy</div></div>',
        rule,
      ),
    ).toEqual([]);
  });

  it('unchanged: roving tabindex group is not flagged', () => {
    expect(
      flagged(
        '<div role="tablist"><div role="tab" tabindex="0">A</div><div role="tab" tabindex="-1">B</div><div role="tab">C</div></div>',
        rule,
      ),
    ).toEqual([]);
    expect(
      flagged(
        '<div role="radiogroup"><span role="radio" tabindex="-1">A</span><span role="radio" tabindex="0">B</span></div>',
        rule,
      ),
    ).toEqual([]);
  });

  it('unchanged: disabled and aria-disabled="true" are not flagged', () => {
    expect(flagged('<div role="button" aria-disabled="true">Save</div>', rule)).toEqual([]);
    expect(flagged('<div role="button" disabled>Save</div>', rule)).toEqual([]);
  });
});
