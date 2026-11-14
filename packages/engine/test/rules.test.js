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

describe('label-in-name', () => {
  const rule = 'label-in-name';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('label-in-name/possessed.html'), rule);
    expect(found.map((f) => f.selector.split(' > ').pop())).toEqual([
      'button#send',
      'a',
      'button#del',
      'div#fake',
    ]);
    for (const f of found) {
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('2.5.3');
      expect(f.checkerSees).toContain('accessible name');
    }
    expect(found[0].readerSays).toBe('Send, button');
    expect(found[0].visibleText).toBe('Submit');
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('label-in-name/real.html'))).toEqual([]);
  });

  it('unchanged: name containing the visible text is not flagged', () => {
    expect(flagged('<button aria-label="Submit order">Submit</button>', rule)).toEqual([]);
  });

  it('unchanged: comparison ignores case and extra whitespace', () => {
    expect(flagged('<button aria-label="  SUBMIT   order ">submit</button>', rule)).toEqual([]);
  });

  it('unchanged: icon-only control is not flagged', () => {
    expect(
      flagged('<button aria-label="Close dialog"><svg width="8" height="8"></svg></button>', rule),
    ).toEqual([]);
    expect(
      flagged('<button aria-label="Close dialog"><img src="x.png" alt="X"></button>', rule),
    ).toEqual([]);
  });

  it('unchanged: element without an author-supplied name is not flagged', () => {
    expect(flagged('<button>Submit</button>', rule)).toEqual([]);
    expect(flagged('<button aria-label="  ">Submit</button>', rule)).toEqual([]);
    expect(flagged('<button aria-labelledby="missing">Submit</button>', rule)).toEqual([]);
  });

  it('unchanged: aria-hidden content is not flagged', () => {
    expect(flagged('<button aria-hidden="true" aria-label="Send">Submit</button>', rule)).toEqual([]);
    expect(
      flagged('<div aria-hidden="true"><button aria-label="Send">Submit</button></div>', rule),
    ).toEqual([]);
  });
});

describe('alt-filename-duplicate', () => {
  const rule = 'alt-filename-duplicate';

  it('flags every case in possessed.html', () => {
    const found = flagged(fixture('alt-filename-duplicate/possessed.html'), rule);
    expect(found.map((f) => f.selector.split(' > ').pop())).toEqual([
      'img#a1',
      'img#a2',
      'img#a3',
      'img#a4',
      'img#a5',
    ]);
    for (const f of found) {
      expect(f.verdict).toBe('possessed');
      expect(f.wcag).toBe('1.1.1');
      expect(f.checkerSees).toContain('alt text');
    }
    expect(found[0].readerSays).toBe('IMG_2041.jpg, image');
    expect(found[3].readerSays).toBe('Pricing Pricing, link');
  });

  it('flags nothing in real.html', () => {
    expect(checkHtml(fixture('alt-filename-duplicate/real.html'))).toEqual([]);
  });

  it('flags each generic word', () => {
    for (const w of ['image', 'picture', 'photo', 'graphic', 'img', 'blank', 'spacer', 'Photo']) {
      expect(flagged(`<img src="/a/b.png" alt="${w}">`, rule), w).toHaveLength(1);
    }
  });

  it('unchanged: alt="" decorative image is not flagged', () => {
    expect(flagged('<img src="IMG_1.jpg" alt="">', rule)).toEqual([]);
    expect(flagged('<a href="/x"><img src="x.png" alt=""> Home</a>', rule)).toEqual([]);
  });

  it('unchanged: meaningful alt text is not flagged', () => {
    expect(flagged('<img src="a.jpg" alt="A red bicycle leaning on a wall">', rule)).toEqual([]);
  });

  it('unchanged: alt that differs from nearby text is not flagged', () => {
    expect(
      flagged('<a href="/x"><img src="x.png" alt="Company logo"> Home</a>', rule),
    ).toEqual([]);
    expect(
      flagged('<figure><img src="c.png" alt="Bar chart of sales"><figcaption>Sales</figcaption></figure>', rule),
    ).toEqual([]);
  });
});
