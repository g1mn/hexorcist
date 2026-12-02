/**
 * @typedef {object} DiffLine
 * @property {'same' | 'added' | 'removed'} type
 * @property {string} line
 */

/**
 * @typedef {object} DiffWord
 * @property {'same' | 'added' | 'removed'} type
 * @property {string} word
 */

/**
 * Longest-common-subsequence difference of two string lists. A removed item is
 * listed before the added item that replaces it.
 * @param {string[]} before
 * @param {string[]} after
 * @returns {{ type: 'same' | 'added' | 'removed', value: string }[]}
 */
function diffSequence(before, after) {
  const n = before.length;
  const m = after.length;
  // lcs[i][j]: length of the common subsequence of before[i..] and after[j..]
  /** @type {number[][]} */
  const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  /** @type {{ type: 'same' | 'added' | 'removed', value: string }[]} */
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      out.push({ type: 'same', value: before[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ type: 'removed', value: before[i++] });
    } else {
      out.push({ type: 'added', value: after[j++] });
    }
  }
  while (i < n) out.push({ type: 'removed', value: before[i++] });
  while (j < m) out.push({ type: 'added', value: after[j++] });
  return out;
}

/**
 * Line-level difference of two approximate speech lists (longest common
 * subsequence). Items come in reading order: a removed line is listed before
 * the added line that replaces it. Pure; no DOM.
 * @param {string[]} before
 * @param {string[]} after
 * @returns {DiffLine[]}
 */
export function diffSpeech(before, after) {
  return diffSequence(before, after).map((d) => ({ type: d.type, line: d.value }));
}

// Han, Hiragana, Katakana (and the iteration mark, the prolonged sound mark).
// Text in these scripts has no spaces between words, so each character is a
// word. Hangul is written with spaces and stays whole.
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/**
 * Split a spoken line into words: runs of non-space characters, except that
 * every Han, Hiragana or Katakana character is a word of its own.
 * @param {string} line
 * @returns {string[]}
 */
export function splitWords(line) {
  /** @type {string[]} */
  const words = [];
  for (const chunk of line.split(/\s+/)) {
    if (chunk === '') continue;
    let run = '';
    for (const ch of chunk) {
      if (CJK.test(ch)) {
        if (run) words.push(run);
        run = '';
        words.push(ch);
      } else {
        run += ch;
      }
    }
    if (run) words.push(run);
  }
  return words;
}

/**
 * Do two neighbouring words need a space between them when a line is shown?
 * No space around a CJK character, a space between other words.
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
export function needsSpace(left, right) {
  return !(CJK.test(left.slice(-1)) || CJK.test(right.charAt(0)));
}

/**
 * Word-level difference of two spoken lines: which words were removed and
 * which were added. Every word of `beforeLine` appears once in the items that
 * are `same` or `removed`, every word of `afterLine` once in the items that
 * are `same` or `added`, both in order. Pure; no DOM.
 * @param {string} beforeLine
 * @param {string} afterLine
 * @returns {DiffWord[]}
 */
export function diffWords(beforeLine, afterLine) {
  return diffSequence(splitWords(beforeLine), splitWords(afterLine)).map((d) => ({ type: d.type, word: d.value }));
}
