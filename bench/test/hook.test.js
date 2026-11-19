import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const runJs = path.join(repo, 'bench', 'run', 'index.js');

/** @type {string[]} */
const tmps = [];
afterEach(() => {
  while (tmps.length) rmSync(/** @type {string} */ (tmps.pop()), { recursive: true, force: true });
});

/** A temporary repository root with a copy of the engine source and a TABLE.md. */
function tmpRoot() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'hexorcist-benchhook-'));
  tmps.push(root);
  mkdirSync(path.join(root, 'packages', 'engine'), { recursive: true });
  cpSync(path.join(repo, 'packages', 'engine', 'src'), path.join(root, 'packages', 'engine', 'src'), { recursive: true });
  mkdirSync(path.join(root, 'bench'));
  writeFileSync(
    path.join(root, 'bench', 'TABLE.md'),
    '# Table\n\nkeep this line\n\n<!-- table:start -->\nresults\n<!-- table:end -->\n\n## Quick check\n\n<!-- quick-check:start -->\nold\n<!-- quick-check:end -->\n\nkeep this too\n',
  );
  return root;
}

/** @param {string} root */
function hook(root) {
  const payload = JSON.stringify({ hook_event_name: 'PostFileSave', file_path: path.join(root, 'packages/engine/src/rules/label-in-name.js') });
  const r = spawnSync(process.execPath, [runJs, '--quick', '--root', root], { cwd: root, input: payload, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe('hook bench-on-rule-change', () => {
  it('is a File Save hook with the command, matcher and timeout of the spec', () => {
    const h = JSON.parse(readFileSync(path.join(repo, '.kiro', 'hooks', 'bench-on-rule-change.json'), 'utf8'));
    const judge = JSON.parse(readFileSync(path.join(repo, '.kiro', 'hooks', 'judge-on-save.json'), 'utf8'));
    expect(h.version).toBe('v1');
    expect(h.hooks[0]).toMatchObject({
      name: 'bench-on-rule-change',
      trigger: judge.hooks[0].trigger,
      matcher: 'packages/engine/src/(rules/[^/]+\\.js|data/[^/]+\\.json)$',
      action: { type: 'command', command: 'node bench/run --quick' },
      timeout: 120,
    });
    expect(typeof h.hooks[0].description).toBe('string');
    const re = new RegExp(h.hooks[0].matcher);
    expect(re.test('packages/engine/src/rules/label-in-name.js')).toBe(true);
    expect(re.test('packages/engine/src/data/generic-names.json')).toBe(true);
    expect(re.test('packages/engine/src/runner.js')).toBe(false);
  });

  it('exits 0, prints one summary line and changes only the quick section', () => {
    const root = tmpRoot();
    const before = readFileSync(path.join(root, 'bench', 'TABLE.md'), 'utf8');
    const r = hook(root);
    expect(r.code).toBe(0);
    expect(r.out.trim().split('\n')).toHaveLength(1);
    expect(r.out).toMatch(/^bench quick check: \d+ of \d+ possessed variants/);
    expect(r.out).not.toContain('frozen');
    const after = readFileSync(path.join(root, 'bench', 'TABLE.md'), 'utf8');
    const cut = (/** @type {string} */ s) => s.replace(/<!-- quick-check:start -->[\s\S]*<!-- quick-check:end -->/, 'Q');
    expect(cut(after)).toBe(cut(before));
    expect(after).not.toBe(before);
    expect(after).toContain('| TP | FP | FN | TN |');
    expect(after).toContain('Frozen rule files: unchanged.');
  });

  it('prints the freeze warning after a frozen file changed in the copy, and still exits 0', () => {
    const root = tmpRoot();
    const rule = path.join(root, 'packages', 'engine', 'src', 'rules', 'label-in-name.js');
    writeFileSync(rule, readFileSync(rule, 'utf8') + '\n// changed\n');
    const r = hook(root);
    expect(r.code).toBe(0);
    expect(r.out).toContain('invalidates them until the benchmark is run again');
    expect(r.out).toContain('packages/engine/src/rules/label-in-name.js');
    const after = readFileSync(path.join(root, 'bench', 'TABLE.md'), 'utf8');
    expect(after).toContain('Frozen rule files: changed.');
    expect(after).toContain('keep this line');
    expect(after).toContain('keep this too');
  });

  it('exits 0 even when the root has no TABLE.md folder', () => {
    const root = tmpRoot();
    rmSync(path.join(root, 'bench'), { recursive: true });
    expect(hook(root).code).toBe(0);
  });
});
