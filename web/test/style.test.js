import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PAIRS, contrastRatio, tokensOf } from '../contrast.js';

const WEB = fileURLToPath(new URL('../', import.meta.url));
const css = readFileSync(path.join(WEB, 'style.css'), 'utf8');
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');

describe('style.css tokens', () => {
  const root = tokensOf(css, ':root');
  it('defines the type scale, spacing, radius and font stacks', () => {
    for (const name of ['--step--1', '--step-0', '--step-1', '--step-2', '--step-3', '--step-4']) {
      expect(root[name], name).toMatch(/^clamp\(/);
    }
    for (let i = 1; i <= 7; i++) expect(root[`--space-${i}`], `--space-${i}`).toBeDefined();
    expect(root['--radius']).toBeDefined();
    expect(root['--font-mono']).toMatch(/monospace$/);
    expect(root['--font-ui']).toMatch(/system-ui/);
    for (const cjk of ['Malgun Gothic', 'Hiragino Sans', 'PingFang SC', 'PingFang TC']) expect(root['--font-ui']).toContain(cjk);
  });
  it('spacing is a 4 px base: 4, 8, 12, 16, 24, 32, 48', () => {
    const px = [1, 2, 3, 4, 5, 6, 7].map((i) => parseFloat(root[`--space-${i}`]) * 16);
    expect(px).toEqual([4, 8, 12, 16, 24, 32, 48]);
  });
  it('the type scale reaches about 14, 16, 20, 28 and 44 px at 1440 px wide', () => {
    /** @param {string} v */
    const at1440 = (v) => {
      const m = /clamp\(([\d.]+)rem,\s*([\d.]+)rem \+ ([\d.]+)vw,\s*([\d.]+)rem\)/.exec(v);
      if (!m) throw new Error(v);
      const [min, base, vw, max] = m.slice(1).map(Number);
      return Math.min(max, Math.max(min, base + (vw * 1440) / 100 / 16)) * 16;
    };
    const near = (/** @type {string} */ name, /** @type {number} */ want) => expect(Math.abs(at1440(root[name]) - want), name).toBeLessThan(0.6);
    near('--step--1', 14);
    near('--step-0', 16);
    near('--step-1', 20);
    near('--step-3', 28);
    near('--step-4', 44);
  });
  it('no max-width in ch or px', () => {
    expect(bare).not.toMatch(/max-width\s*:\s*[\d.]+\s*(ch|px)/i);
  });
  it('sizes and gaps use tokens', () => {
    const outside = bare.replace(/(:root|\[data-theme="light"\])\s*\{[^}]*\}/g, '');
    const bad = [...outside.matchAll(/(^|[;{\s])(font-size|gap|row-gap|column-gap|padding[\w-]*|margin[\w-]*)\s*:\s*([^;{}]+);/g)]
      .filter((m) => !/var\(/.test(m[3]) && !/^(0|auto|inherit|normal)(\s+(0|auto))*$/.test(m[3].trim()))
      .map((m) => `${m[2]}: ${m[3]}`);
    expect(bad).toEqual([]);
  });
  it('has the layout rules for wrapping and CJK text', () => {
    expect(bare).toMatch(/body\s*\{[^}]*overflow-wrap:\s*break-word/);
    for (const l of ['ko', 'ja', 'zh-Hans', 'zh-Hant']) expect(bare).toContain(`:lang(${l})`);
    expect(bare).toMatch(/word-break:\s*keep-all/);
    expect(bare).toMatch(/\.nowrap\s*\{\s*white-space:\s*nowrap/);
  });
  it('has one short animation that stops under reduced motion and never loops', () => {
    expect(bare).toMatch(/--motion:\s*(\d+)ms/);
    expect(Number(/--motion:\s*(\d+)ms/.exec(bare)?.[1])).toBeLessThanOrEqual(200);
    expect(bare).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.enter\s*\{\s*animation:\s*none/);
    expect(bare).not.toMatch(/infinite/);
  });
  it('has a visible focus style', () => {
    expect(bare).toMatch(/:focus-visible\s*\{[^}]*outline:/);
  });
});

describe('contrast', () => {
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeGreaterThan(4.4);
    expect(contrastRatio('#777777', '#ffffff')).toBeLessThan(4.6);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
  });
  const dark = tokensOf(css, ':root');
  const light = { ...dark, ...tokensOf(css, '[data-theme="light"]') };
  for (const [name, tokens] of /** @type {[string, Record<string, string>][]} */ ([['dark', dark], ['light', light]])) {
    for (const { fg, bg, min } of PAIRS) {
      it(`${name}: ${fg} on ${bg} is at least ${min}:1`, () => {
        expect(contrastRatio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(min);
      });
    }
  }
  it('the light theme redefines every color token', () => {
    const colors = Object.keys(dark).filter((k) => /^#/.test(dark[k]));
    expect(Object.keys(tokensOf(css, '[data-theme="light"]')).sort()).toEqual(colors.sort());
  });
});
