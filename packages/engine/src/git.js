import { spawnSync } from 'node:child_process';

/**
 * Run git with an argument array (no shell, no network).
 * @param {string} root
 * @param {string[]} args
 * @returns {string | null} stdout, or null when git fails
 */
function git(root, args) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return r.status === 0 ? r.stdout : null;
}

/**
 * @param {string | null} out
 * @returns {string[]}
 */
const lines = (out) => (out ?? '').split('\n').filter((l) => l !== '');

/**
 * Files git reports as changed against HEAD, plus untracked files, relative
 * to the root. Not a repository gives an empty list. Without a first commit,
 * every tracked file counts as changed.
 * @param {string} root
 * @returns {string[]}
 */
export function changedFiles(root) {
  if (git(root, ['rev-parse', '--is-inside-work-tree'])?.trim() !== 'true') return [];
  const diff = git(root, ['diff', '--name-only', '--relative', 'HEAD']);
  const tracked = diff !== null ? lines(diff) : lines(git(root, ['ls-files']));
  const untracked = lines(git(root, ['ls-files', '--others', '--exclude-standard']));
  return [...new Set([...tracked, ...untracked])].sort();
}

/**
 * The commit id of HEAD, or null.
 * @param {string} root
 * @returns {string | null}
 */
export function headCommit(root) {
  const out = git(root, ['rev-parse', 'HEAD']);
  return out === null ? null : out.trim() || null;
}
