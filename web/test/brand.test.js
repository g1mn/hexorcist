import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { tokensOf } from '../contrast.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const css = readFileSync(path.join(ROOT, 'web/style.css'), 'utf8');
const brand = JSON.parse(readFileSync(path.join(ROOT, 'web/brand/tokens.json'), 'utf8'));

describe('web/brand/tokens.json', () => {
  it('has the name and the first sentence of the README as tagline', () => {
    expect(brand.name).toBe('Hexorcist');
    const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    expect(readme.split('\n')[2]).toBe(brand.tagline);
  });

  it('matches the tokens of web/style.css exactly', () => {
    const dark = tokensOf(css, ':root');
    const light = tokensOf(css, '[data-theme="light"]');
    expect(Object.keys(brand.colors.dark).length).toBeGreaterThan(0);
    for (const [k, v] of Object.entries(brand.colors.dark)) expect(dark[k], `dark ${k}`).toBe(v);
    for (const [k, v] of Object.entries(brand.colors.light)) expect(light[k], `light ${k}`).toBe(v);
    for (const [k, v] of Object.entries(brand.type)) expect(dark[k], k).toBe(v);
  });

  it('covers every color and type token of the stylesheet', () => {
    const dark = tokensOf(css, ':root');
    const color = Object.keys(dark).filter((k) => /^--(bg|surface|surface-2|text|muted|link|accent|on-accent|border|focus)$/.test(k));
    expect(Object.keys(brand.colors.dark).sort()).toEqual(color.sort());
    expect(Object.keys(brand.colors.light).sort()).toEqual(Object.keys(tokensOf(css, '[data-theme="light"]')).sort());
    const type = Object.keys(dark).filter((k) => k.startsWith('--step-') || k.startsWith('--font-'));
    expect(Object.keys(brand.type).sort()).toEqual(type.sort());
  });

  it('uses brand/mark.svg only when the file exists (this test records which case holds)', () => {
    const exists = existsSync(path.join(ROOT, 'brand/mark.svg'));
    const html = readFileSync(path.join(ROOT, 'web/index.html'), 'utf8');
    const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    if (exists) {
      expect(brand.mark).toBe('brand/mark.svg');
      expect(html).toContain('brand/mark.svg');
      expect(readme).toContain('brand/mark.svg');
    } else {
      expect(brand.mark).toBeNull();
      expect(html).not.toContain('brand/mark.svg');
      expect(readme).not.toContain('brand/mark.svg');
    }
  });
});
