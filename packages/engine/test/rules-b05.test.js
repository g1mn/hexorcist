import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkHtml } from '../src/runner.js';
import { rules } from '../src/rules/index.js';

/** @param {string} p */
const fixture = (p) => readFileSync(new URL(`../../../fixtures/${p}`, import.meta.url), 'utf8');

/**
 * @param {string} html
 * @param {string} rule
 */
const flagged = (html, rule) => checkHtml(html).filter((f) => f.rule === rule);

/** @param {{ selector: string }[]} found */
const last = (found) => found.map((f) => f.selector.split(' > ').pop());

/** @param {string} body @param {string} [lang] */
const page = (body, lang = 'en') =>
  `<!doctype html><html lang="${lang}"><head><title>t</title></head><body>${body}</body></html>`;

const KO = '이 페이지의 모든 내용은 한국어로 작성되어 있으며 스크린 리더 사용자가 읽을 수 있어야 합니다. 문의는 아래 양식을 이용해 주시기 바랍니다.';

it('registry lists twelve rules', () => {
  expect(rules.length).toBe(12);
});

describe('presentational-image-alt', () => {
  const rule = 'presentational-image-alt';
  it('flags every case in possessed.html and nothing in real.html', () => {
    const found = flagged(fixture(`${rule}/possessed.html`), rule);
    expect(last(found)).toEqual(['img#chart', 'img#team', 'img#pricing-icon']);
    for (const f of found) {
      expect(f.wcag).toBe('1.1.1');
      expect(f.verdict).toBe('possessed');
      expect(f.readerSays).toContain('nothing');
    }
    expect(checkHtml(fixture(`${rule}/real.html`))).toEqual([]);
  });
  it('8.3 alt="" is not reported', () => {
    expect(flagged(page('<img src="a.png" alt="" role="presentation"><img src="b.png" alt="" role="none"><img src="c.png" alt="">'), rule)).toEqual([]);
  });
  it('8.4 a meaningful alt without a role is not reported', () => {
    expect(flagged(page('<img src="a.png" alt="A red bicycle">'), rule)).toEqual([]);
  });
  it('8.5 role="img" is not reported', () => {
    expect(flagged(page('<img src="a.png" alt="A red bicycle" role="img">'), rule)).toEqual([]);
  });
  it('8.6 an ignored presentational role is not reported', () => {
    const body =
      '<img src="a.png" alt="A" role="presentation" tabindex="0">' +
      '<img src="b.png" alt="B" role="none" aria-label="B label">' +
      '<img src="c.png" alt="C" role="presentation" aria-describedby="d"><p id="d">d</p>';
    expect(flagged(page(body), rule)).toEqual([]);
  });
  it('8.7 content that is not rendered is not reported', () => {
    expect(flagged(page('<div hidden><img src="a.png" alt="A" role="presentation"></div>'), rule)).toEqual([]);
    expect(flagged(page('<img src="a.png" alt="A" role="none" style="display:none">'), rule)).toEqual([]);
  });
  it('8.2 uses the first role token and a non-space alt', () => {
    expect(last(flagged(page('<img id="x" src="a.png" alt=" A " role="none presentation">'), rule))).toEqual(['img#x']);
    expect(flagged(page('<img src="a.png" alt="   " role="none">'), rule)).toEqual([]);
  });
});

describe('role-strips-semantics', () => {
  const rule = 'role-strips-semantics';
  it('flags every case in possessed.html and nothing in real.html', () => {
    const found = flagged(fixture(`${rule}/possessed.html`), rule);
    expect(last(found)).toEqual(['nav#site-nav', 'h2#pricing', 'h3#account', 'ul#features', 'table#plans']);
    for (const f of found) {
      expect(f.wcag).toBe('1.3.1');
      expect(f.verdict).toBe('possessed');
    }
    expect(found[1].readerSays).toBe('Pricing');
    expect(found[2].readerSays).toBe('Account, button');
    expect(checkHtml(fixture(`${rule}/real.html`))).toEqual([]);
  });
  it('9.2 covers the element set and respects named, and sectioning-contained, elements', () => {
    const body =
      '<main id="m" role="none"><p>x</p></main><aside id="a" role="presentation">x</aside>' +
      '<form id="f1" role="none" title="Search"><input aria-label="q"></form><form id="f2" role="none"></form>' +
      '<section id="s1" role="generic" title="News">x</section><section id="s3" role="generic" aria-label="News">x</section><section id="s2" role="generic">x</section>' +
      '<header id="h" role="none">x</header><article><header id="h2" role="none">x</header></article>' +
      '<dl id="d" role="none"><dt>a</dt><dd>b</dd></dl><ol id="o" role="none"><li>one</li></ol>';
    expect(last(flagged(page(body), rule))).toEqual(['main#m', 'aside#a', 'form#f1', 'section#s1', 'header#h', 'dl#d', 'ol#o']);
  });
  it('9.3 heading with a button, link, tab or menuitem role', () => {
    const body = ['button', 'link', 'tab', 'menuitem'].map((r) => `<h2 id="${r}" role="${r}">T</h2>`).join('');
    expect(last(flagged(page(body), rule))).toEqual(['h2#button', 'h2#link', 'h2#tab', 'h2#menuitem']);
  });
  it('9.4 and 9.9 ignored presentational roles are not reported', () => {
    const body =
      '<h2 role="presentation" tabindex="0">A</h2><h2 role="none" aria-label="B">B</h2>' +
      '<ul role="none" aria-live="polite"><li>x</li></ul><nav role="none" tabindex="-1">n</nav>';
    expect(flagged(page(body), rule)).toEqual([]);
  });
  it('9.5 a layout table with a presentational role is not reported', () => {
    expect(flagged(page('<table role="presentation"><tr><td>a</td><td>b</td></tr></table>'), rule)).toEqual([]);
    expect(flagged(page('<table role="none" summary="layout"><tr><td>a</td></tr></table>'), rule)).toEqual([]);
  });
  it('9.6 ul role="list" is not reported', () => {
    expect(flagged(page('<ul role="list"><li>a</li></ul>'), rule)).toEqual([]);
  });
  it('9.7 lists with a composite widget role are not reported', () => {
    const body = ['tablist', 'menu', 'menubar', 'listbox', 'tree'].map((r) => `<ul role="${r}"><li>x</li></ul>`).join('');
    expect(flagged(page(body), rule)).toEqual([]);
  });
  it('9.8 li role="none" inside a widget is not reported', () => {
    expect(flagged(page('<ul role="menubar"><li role="none"><a role="menuitem" href="/">Home</a></li></ul>'), rule)).toEqual([]);
  });
  it('9.10 content that is not rendered is not reported', () => {
    expect(flagged(page('<div hidden><h2 role="presentation">A</h2></div><h3 role="none" style="display:none">B</h3>'), rule)).toEqual([]);
  });
});

describe('broken-idref', () => {
  const rule = 'broken-idref';
  it('flags every case in possessed.html and nothing in real.html', () => {
    const found = flagged(fixture(`${rule}/possessed.html`), rule);
    expect(last(found)).toEqual(['input#email', 'label#name-label', 'input#pw', 'input#phone']);
    for (const f of found) {
      expect(f.wcag).toBe('1.3.1');
      expect(f.verdict).toBe('possessed');
    }
    expect(found[0].readerSays).toBe('textbox');
    expect(found[3].readerSays).toBe('Phone, textbox');
    expect(found[2].message).toContain('no text');
    expect(checkHtml(fixture(`${rule}/real.html`))).toEqual([]);
  });
  it('10.2 covers every IDREF attribute and headers', () => {
    const body =
      '<div id="a" aria-describedby="x"></div><div id="b" aria-errormessage="x"></div>' +
      '<div id="c" role="listbox" aria-activedescendant="x"></div>' +
      '<table><tr><th id="th">H</th></tr><tr><td id="td" headers="nope">c</td></tr></table>';
    expect(last(flagged(page(body), rule))).toEqual(['div#a', 'div#b', 'div#c', 'td#td']);
  });
  it('10.2 ids are case-sensitive', () => {
    expect(last(flagged(page('<p id="Lbl">x</p><input id="i" aria-labelledby="lbl">'), rule))).toEqual(['input#i']);
  });
  it('10.5 references to existing elements with text are not reported', () => {
    const body = '<p id="l">Name</p><input aria-labelledby="l"><label for="f">F</label><input id="f">';
    expect(flagged(page(body), rule)).toEqual([]);
  });
  it('10.6 references to hidden elements are not reported', () => {
    const body = '<p id="l" hidden>Name</p><input aria-labelledby="l"><p id="d" style="display:none">d</p><input aria-label="x" aria-describedby="d">';
    expect(flagged(page(body), rule)).toEqual([]);
  });
  it('10.7 lists with at least one id that resolves to text are not reported', () => {
    expect(flagged(page('<p id="l">Name</p><input aria-labelledby="gone l">'), rule)).toEqual([]);
    expect(flagged(page('<p id="e"></p><p id="l">Name</p><input aria-labelledby="e l">'), rule)).toEqual([]);
  });
  it('10.8 content that is not rendered is not reported', () => {
    expect(flagged(page('<div hidden><input aria-labelledby="gone"></div><label style="display:none" for="gone">x</label>'), rule)).toEqual([]);
  });
  it('10.3 an aria-label or image alt on the target counts as text', () => {
    expect(flagged(page('<span id="a" aria-label="Name"></span><input aria-labelledby="a"><span id="b"><img alt="Mail" src="m.png"></span><input aria-labelledby="b">'), rule)).toEqual([]);
  });
});

describe('lang-mismatch', () => {
  const rule = 'lang-mismatch';
  it('flags every case in possessed.html and nothing in real.html', () => {
    const found = flagged(fixture(`${rule}/possessed.html`), rule);
    expect(last(found)).toEqual(['html', 'p#passage']);
    expect(found.map((f) => f.wcag)).toEqual(['3.1.1', '3.1.2']);
    expect(found[0].readerSays).toContain('Hangul');
    expect(found[0].readerSays.startsWith('(')).toBe(true);
    expect(checkHtml(fixture(`${rule}/real.html`))).toEqual([]);
  });
  it('11.2 a Korean page with lang="en" is flagged, with lang="ko" it is not', () => {
    expect(flagged(page(`<p>${KO}</p>`, 'en'), rule).length).toBe(1);
    expect(flagged(page(`<p>${KO}</p>`, 'ko'), rule)).toEqual([]);
    expect(flagged(page(`<p>${KO}</p>`, 'ko-KR'), rule)).toEqual([]);
  });
  it('11.2 subtrees with their own lang do not count toward the page', () => {
    expect(flagged(page(`<p lang="ko">${KO}</p><p>Hello there, this is a short English line.</p>`, 'en'), rule)).toEqual([]);
  });
  it('11.2 a script subtag replaces the table entry', () => {
    const sr = '<p>Ово је довољно дуг текст на ћирилици који се чита наглас.</p>';
    expect(flagged(page(sr, 'sr-Latn'), rule).length).toBe(1);
    expect(flagged(page(sr, 'sr-Cyrl'), rule)).toEqual([]);
    expect(flagged(page(sr, 'sr'), rule)).toEqual([]);
  });
  it('11.3 an element with its own lang is judged on 20 letters', () => {
    const ru = 'Это достаточно длинное русское предложение';
    expect(last(flagged(page(`<p id="r" lang="en">${ru}</p>`, 'en'), rule))).toEqual(['p#r']);
    expect(flagged(page(`<p lang="ru">${ru}</p>`, 'en'), rule)).toEqual([]);
  });
  it('11.4 a missing lang is not reported', () => {
    expect(flagged(`<!doctype html><html><head><title>t</title></head><body><p>${KO}</p></body></html>`, rule)).toEqual([]);
  });
  it('11.5 unknown or malformed language subtags are skipped', () => {
    for (const lang of ['xx', 'e', 'en_US', 'english', '', 'en-', '123']) {
      expect(flagged(page(`<p>${KO}</p>`, lang), rule), lang).toEqual([]);
    }
  });
  it('11.6 texts under the thresholds are not reported', () => {
    expect(flagged(page('<p>짧은 한국어 문장입니다</p>', 'en'), rule)).toEqual([]);
    expect(flagged(page('<p lang="en">짧은 한국어 문장</p>', 'en'), rule)).toEqual([]);
  });
  it('11.7 pages without a dominant script are not reported', () => {
    const mixed = '<p>한국어로작성된문장입니다한국어로작성된문장</p><p>ThisIsEnglishTextHere</p>';
    expect(flagged(page(mixed, 'en'), rule)).toEqual([]);
    expect(flagged(page(mixed, 'ko'), rule)).toEqual([]);
  });
  it('11.8 languages that share a script are not reported', () => {
    const fr = '<p>Ceci est une phrase française assez longue pour dépasser le seuil de lettres.</p>';
    expect(flagged(page(fr, 'en'), rule)).toEqual([]);
    expect(flagged(page(fr, 'de'), rule)).toEqual([]);
  });
  it('skips script, style, template and noscript text', () => {
    expect(flagged(page(`<template>${KO}</template><noscript>${KO}</noscript><style>.a{}</style><p>Hello world</p>`, 'en'), rule)).toEqual([]);
  });
});

describe('symbol-only-name', () => {
  const rule = 'symbol-only-name';
  it('flags every case in possessed.html and nothing in real.html', () => {
    const found = flagged(fixture(`${rule}/possessed.html`), rule);
    expect(last(found)).toEqual(['button#close', 'button#menu', 'a#next', 'button#search']);
    for (const f of found) {
      expect(f.wcag).toBe('4.1.2');
      expect(f.verdict).toBe('possessed');
    }
    expect(found.map((f) => f.readerSays)).toEqual([
      'times, button',
      'menu symbol, button',
      'single right angle quotation mark, link',
      'button',
    ]);
    expect(found[3].message).toContain('private use');
    expect(found[3].message).toContain('U+E8B6');
    expect(checkHtml(fixture(`${rule}/real.html`))).toEqual([]);
  });
  it('12.2 covers the roles of generic-name', () => {
    const body =
      '<a id="l" href="/">→</a><div id="t" role="tab" tabindex="0">⋮</div><div id="s" role="switch" tabindex="0" aria-label="★"></div>' +
      '<input id="c" type="checkbox" aria-label="…"><input id="r" type="radio" aria-label="+"><div id="mi" role="menuitem" tabindex="0">-</div>';
    expect(last(flagged(page(body), rule))).toEqual(['a#l', 'div#t', 'div#s', 'input#c', 'input#r', 'div#mi']);
  });
  it('12.3 unknown characters give the role alone', () => {
    const found = flagged(page('<button>§</button><button>×+</button>'), rule);
    expect(found.map((f) => f.readerSays)).toEqual(['button', 'times plus, button']);
  });
  it('12.4 names with a letter or digit are not reported', () => {
    expect(flagged(page('<button>× Close</button><button>2</button><button>保存</button>'), rule)).toEqual([]);
  });
  it('12.5 a symbol inside aria-hidden plus a text name is not reported', () => {
    expect(flagged(page('<button><span aria-hidden="true">×</span> Close</button><button aria-label="Close"><span aria-hidden="true">×</span></button>'), rule)).toEqual([]);
  });
  it('12.6 non-interactive elements are not reported', () => {
    expect(flagged(page('<span>×</span><p>…</p><div role="img" aria-label="★">★</div>'), rule)).toEqual([]);
  });
  it('12.7 decorative images with alt="" are not reported', () => {
    expect(flagged(page('<a href="/"><img src="a.png" alt=""></a><button><img src="x.png" alt=""></button>'), rule)).toEqual([]);
  });
  it('12.8 content that is not rendered is not reported', () => {
    expect(flagged(page('<div hidden><button>×</button></div><button style="display:none">☰</button>'), rule)).toEqual([]);
  });
});
