import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runsGitCommit } from '../../src/hooks.js';

const bin = fileURLToPath(new URL('../../bin/hexorcist.js', import.meta.url));
const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const here = fileURLToPath(new URL('./', import.meta.url));

/** @param {string} name */
const payload = (name) => readFileSync(path.join(here, 'payloads', name), 'utf8');

/** @type {string[]} */
const tmpDirs = [];
afterEach(() => {
  while (tmpDirs.length) rmSync(/** @type {string} */ (tmpDirs.pop()), { recursive: true, force: true });
});

/** Fresh temporary git repository in the OS temp dir. */
function gitRoot() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-b03-'));
  tmpDirs.push(dir);
  const r = spawnSync('git', ['init', '-q'], { cwd: dir });
  expect(r.status).toBe(0);
  return dir;
}

/**
 * @param {string} from
 * @param {string} root
 * @param {string} rel
 */
function put(from, root, rel) {
  const to = path.join(root, rel);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}

/**
 * @param {string[]} args
 * @param {string} input
 * @param {string} root
 */
function hook(args, input, root) {
  const r = spawnSync(process.execPath, [bin, 'hook', ...args, '--root', root], { cwd: root, input, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/** @param {string} root */
const state = (root) => JSON.parse(readFileSync(path.join(root, '.hexorcist', 'last-check.json'), 'utf8'));

const possessedPage = path.join(here, 'pages', 'checkout.html');
const realPage = path.join(here, 'pages', 'about.html');

describe('hook judge (state and fallback)', () => {
  it('a possessed page gives exit 1, both views and a state file', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    const r = hook(['judge'], payload('save-possessed.json'), root);
    expect(r.code).toBe(1);
    expect(r.err).toContain('What the checker sees');
    expect(r.err).toContain('What a screen reader would say (approximate)');
    const s = state(root);
    expect(Object.keys(s).sort()).toEqual(['checkedAt', 'files', 'findings', 'summary']);
    expect(s.files).toEqual(['site/checkout.html']);
    expect(s.summary.possessed).toBeGreaterThan(0);
    const f = s.findings[0];
    expect(f.rule).toBe('label-in-name');
    expect(f.file).toBe('site/checkout.html');
    expect(typeof f.selector).toBe('string');
    expect(f.readerSays).toContain('Send, button');
    expect(f.checkerSees).toContain('Send');
  });

  it('finds the path in a tool_input field', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    expect(hook(['judge'], payload('save-possessed-abs-style.json'), root).code).toBe(1);
  });

  it('a file under fixtures/ is skipped with exit 0', () => {
    const root = gitRoot();
    put(possessedPage, root, 'fixtures/x/possessed.html');
    const input = JSON.stringify({ tool_input: { path: 'fixtures/x/possessed.html' } });
    expect(hook(['judge'], input, root)).toEqual({ code: 0, out: '', err: '' });
  });

  it('a payload without a path falls back to the changed files', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    const r = hook(['judge'], payload('no-path.json'), root);
    expect(r.code).toBe(1);
    expect(r.err).toContain('site/checkout.html');
    expect(state(root).files).toEqual(['site/checkout.html']);
  });

  it('an unparseable or empty payload falls back to the changed files', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    const r = hook(['judge'], payload('unparseable.json'), root);
    expect(r.code).toBe(1);
    expect(r.err).toContain('site/checkout.html');
    expect(hook(['judge'], '', root).code).toBe(1);
  });

  it('a path that is only ignored also falls back, and changed files in ignored folders stay out', () => {
    const root = gitRoot();
    put(possessedPage, root, 'fixtures/x/possessed.html');
    put(realPage, root, 'site/about.html');
    const input = JSON.stringify({ file: 'fixtures/x/possessed.html' });
    expect(hook(['judge'], input, root)).toEqual({ code: 0, out: '', err: '' });
    expect(state(root).files).toEqual(['site/about.html']);
  });

  it('keeps the findings of another possessed page when a real page is saved', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    put(realPage, root, 'site/about.html');
    expect(hook(['judge'], JSON.stringify({ file: 'site/checkout.html' }), root).code).toBe(1);
    expect(hook(['judge'], JSON.stringify({ file: 'site/about.html' }), root).code).toBe(0);
    const s = state(root);
    expect(s.files).toEqual(['site/about.html', 'site/checkout.html']);
    expect(s.summary.possessed).toBeGreaterThan(0);
  });

  it('reads ignore and extensions from hexorcist.config.json', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    writeFileSync(path.join(root, 'hexorcist.config.json'), JSON.stringify({ ignore: ['site/**'], extensions: ['.html'] }));
    expect(hook(['judge'], payload('save-possessed.json'), root)).toEqual({ code: 0, out: '', err: '' });
  });
});

describe('check --changed', () => {
  it('checks untracked web files under --root and skips ignored ones', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    put(possessedPage, root, 'fixtures/x/possessed.html');
    writeFileSync(path.join(root, 'notes.txt'), 'x');
    const r = spawnSync(process.execPath, [bin, 'check', '--changed', '--json', '--root', root], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    const report = JSON.parse(r.stdout);
    expect(report.approximate).toBe(true);
    expect(report.files.map((/** @type {{ file: string }} */ f) => f.file)).toEqual(['site/checkout.html']);
  });

  it('checks no file outside a git repository', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-b03-'));
    tmpDirs.push(dir);
    put(possessedPage, dir, 'site/checkout.html');
    const r = spawnSync(process.execPath, [bin, 'check', '--changed', '--json', '--root', dir], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).summary.files).toBe(0);
  });
});

describe('hook gate', () => {
  it('blocks git commit after a possessed judgement and names the findings', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    expect(hook(['judge'], payload('save-possessed.json'), root).code).toBe(1);
    const r = hook(['gate'], payload('gate-commit.json'), root);
    expect(r.code).not.toBe(0);
    expect(r.out).toBe('');
    expect(r.err).toContain('commit blocked');
    expect(r.err).toContain('site/checkout.html');
    expect(r.err).toContain('label-in-name');
    expect(r.err).toContain('approximate');
    expect(hook(['gate'], payload('gate-chained-commit.json'), root).code).not.toBe(0);
  });

  it('allows other commands after a possessed judgement', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    hook(['judge'], payload('save-possessed.json'), root);
    expect(hook(['gate'], payload('gate-status.json'), root)).toEqual({ code: 0, out: '', err: '' });
    expect(hook(['gate'], payload('gate-commit-word.json'), root)).toEqual({ code: 0, out: '', err: '' });
    expect(hook(['gate'], payload('unparseable.json'), root)).toEqual({ code: 0, out: '', err: '' });
    expect(hook(['gate'], '', root)).toEqual({ code: 0, out: '', err: '' });
  });

  it('allows git commit when there is no state file, and writes nothing', () => {
    const root = gitRoot();
    expect(hook(['gate'], payload('gate-commit.json'), root)).toEqual({ code: 0, out: '', err: '' });
    expect(existsSync(path.join(root, '.hexorcist'))).toBe(false);
  });

  it('allows git commit after the markup is fixed and judged again', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    expect(hook(['judge'], payload('save-possessed.json'), root).code).toBe(1);
    expect(hook(['gate'], payload('gate-commit.json'), root).code).not.toBe(0);
    put(realPage, root, 'site/checkout.html');
    expect(hook(['judge'], payload('save-possessed.json'), root).code).toBe(0);
    expect(hook(['gate'], payload('gate-commit.json'), root)).toEqual({ code: 0, out: '', err: '' });
  });

  it('has no environment bypass', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    hook(['judge'], payload('save-possessed.json'), root);
    const r = spawnSync(process.execPath, [bin, 'hook', 'gate', '--root', root], {
      input: payload('gate-commit.json'),
      encoding: 'utf8',
      env: { ...process.env, HEXORCIST_SKIP: '1', HEXORCIST_GATE: 'off', SKIP: 'all' },
    });
    expect(r.status).toBe(2);
  });

  it('recognises git commit forms', () => {
    for (const c of ['git commit', 'git commit -m "x"', 'git -C dir commit -m x', 'cd a && git commit -m x', 'git --no-pager commit']) {
      expect(runsGitCommit(c), c).toBe(true);
    }
    for (const c of ['git status', 'git log --oneline', 'echo git commit', 'git add a.html', 'npm run commit']) {
      expect(runsGitCommit(c), c).toBe(false);
    }
  });
});

describe('hook receipt', () => {
  it('writes a receipt with rule hashes, exit 0, also without a state file', () => {
    const root = gitRoot();
    const r = hook(['receipt'], '', root);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/^receipt \.hexorcist\/receipts\/\S+\.json possessed=0 rules=12\n$/);
    const dir = path.join(root, '.hexorcist', 'receipts');
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const doc = JSON.parse(readFileSync(path.join(dir, files[0]), 'utf8'));
    expect(doc.approximate).toBe(true);
    expect(doc.head).toBeNull();
    expect(doc.lastCheck).toBeNull();
    expect(typeof doc.version).toBe('string');
    expect(doc.rules).toHaveLength(12);
    for (const rule of doc.rules) {
      const file = path.join(repo, 'packages', 'engine', 'src', 'rules', `${rule.id}.js`);
      expect(rule.sha256).toBe(createHash('sha256').update(readFileSync(file)).digest('hex'));
    }
  });

  it('carries the summary of the last check and the git HEAD', () => {
    const root = gitRoot();
    put(possessedPage, root, 'site/checkout.html');
    hook(['judge'], payload('save-possessed.json'), root);
    const git = (/** @type {string[]} */ ...a) =>
      spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: root, encoding: 'utf8' });
    expect(git('add', 'site/checkout.html').status).toBe(0);
    expect(git('commit', '-q', '-m', 'x').status).toBe(0);
    const r = hook(['receipt'], '', root);
    expect(r.code).toBe(0);
    const dir = path.join(root, '.hexorcist', 'receipts');
    const doc = JSON.parse(readFileSync(path.join(dir, readdirSync(dir)[0]), 'utf8'));
    expect(doc.head).toBe(git('rev-parse', 'HEAD').stdout.trim());
    expect(doc.lastCheck.possessed).toBeGreaterThan(0);
    expect(r.out).toContain(`possessed=${doc.lastCheck.possessed}`);
  });
});

describe('all four hook files', () => {
  const dir = path.join(repo, '.kiro', 'hooks');
  const expected = [
    ['judge-on-save.json', 'judge-on-save', 'PostFileSave', 'hook judge', 60],
    ['update-fixture-expectations.json', 'update-fixture-expectations', 'PostFileCreate', 'hook expect', 60],
    ['block-commit.json', 'block-commit', 'PreToolUse', 'hook gate', 30],
    ['receipt-on-stop.json', 'receipt-on-stop', 'Stop', 'hook receipt', 30],
  ];
  for (const [file, name, trigger, mode, timeout] of expected) {
    it(`${file} parses and points at the CLI`, () => {
      const doc = JSON.parse(readFileSync(path.join(dir, String(file)), 'utf8'));
      expect(doc.version).toBe('v1');
      expect(doc.hooks).toHaveLength(1);
      const h = doc.hooks[0];
      expect(h.name).toBe(name);
      expect(h.trigger).toBe(trigger);
      expect(h.action).toEqual({ type: 'command', command: `node packages/engine/bin/hexorcist.js ${mode}` });
      expect(h.timeout).toBe(timeout);
      expect(existsSync(path.join(repo, 'packages/engine/bin/hexorcist.js'))).toBe(true);
    });
  }

  it('block-commit matches shell and receipt-on-stop has no matcher', () => {
    const block = JSON.parse(readFileSync(path.join(dir, 'block-commit.json'), 'utf8')).hooks[0];
    const stop = JSON.parse(readFileSync(path.join(dir, 'receipt-on-stop.json'), 'utf8')).hooks[0];
    expect(block.matcher).toBe('shell');
    expect('matcher' in stop).toBe(false);
  });

  it('judge-on-save mentions the state file', () => {
    const h = JSON.parse(readFileSync(path.join(dir, 'judge-on-save.json'), 'utf8')).hooks[0];
    expect(h.description).toContain('last-check.json');
  });
});

describe('repository configuration', () => {
  it('hexorcist.config.json holds the ignore list and extensions', () => {
    const cfg = JSON.parse(readFileSync(path.join(repo, 'hexorcist.config.json'), 'utf8'));
    expect(cfg).toEqual({
      ignore: ['fixtures/**', 'packages/engine/test/**', 'node_modules/**'],
      extensions: ['.html', '.htm'],
    });
    expect(readFileSync(path.join(repo, '.gitignore'), 'utf8').split('\n')).toContain('.hexorcist/');
  });
});
