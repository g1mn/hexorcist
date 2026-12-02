// WCAG 2 contrast ratio, pure functions. Used by the tests of the page.

/**
 * @param {string} hex "#rrggbb" or "#rgb"
 * @returns {[number, number, number]}
 */
export function parseHex(hex) {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error(`not a hex color: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return [r, g, b];
}

/**
 * Relative luminance of an sRGB color.
 * @param {string} hex
 * @returns {number}
 */
export function luminance(hex) {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Contrast ratio of two colors, from 1 to 21.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Custom properties of a rule block, for example `:root` or `[data-theme="light"]`.
 * @param {string} css
 * @param {string} selector
 * @returns {Record<string, string>}
 */
export function tokensOf(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) return {};
  const end = css.indexOf('}', start);
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of css.slice(start, end).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/**
 * Text and background token pairs with the ratio each must reach.
 * The large numbers need 3:1, all other text 4.5:1.
 * @type {{ fg: string, bg: string, min: number }[]}
 */
export const PAIRS = [
  { fg: '--text', bg: '--bg', min: 4.5 },
  { fg: '--text', bg: '--surface', min: 4.5 },
  { fg: '--text', bg: '--surface-2', min: 4.5 },
  { fg: '--muted', bg: '--bg', min: 4.5 },
  { fg: '--muted', bg: '--surface', min: 4.5 },
  { fg: '--muted', bg: '--surface-2', min: 4.5 },
  { fg: '--link', bg: '--bg', min: 4.5 },
  { fg: '--link', bg: '--surface', min: 4.5 },
  { fg: '--accent', bg: '--bg', min: 4.5 },
  { fg: '--accent', bg: '--surface', min: 4.5 },
  { fg: '--accent', bg: '--surface-2', min: 4.5 },
  { fg: '--on-accent', bg: '--accent', min: 4.5 },
  { fg: '--text', bg: '--surface', min: 3 }, // the large numbers sit on --surface
];
