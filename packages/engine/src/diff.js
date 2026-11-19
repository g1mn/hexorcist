/**
 * @typedef {object} DiffLine
 * @property {'same' | 'added' | 'removed'} type
 * @property {string} line
 */

/**
 * Line-level difference of two approximate speech lists (longest common
 * subsequence). Items come in reading order: a removed line is listed before
 * the added line that replaces it. Pure; no DOM.
 * @param {string[]} before
 * @param {string[]} after
 * @returns {DiffLine[]}
 */
export function diffSpeech(before, after) {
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
  /** @type {DiffLine[]} */
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      out.push({ type: 'same', line: before[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ type: 'removed', line: before[i++] });
    } else {
      out.push({ type: 'added', line: after[j++] });
    }
  }
  while (i < n) out.push({ type: 'removed', line: before[i++] });
  while (j < m) out.push({ type: 'added', line: after[j++] });
  return out;
}
