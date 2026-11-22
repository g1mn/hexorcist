import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/cli.js';
import { RULES_END, RULES_START, CASE_START, CASE_END, KIRO_START, KIRO_END, batchCommitCount, slugOf } from '../src/docs.js';
import { spawnSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** @param {string[]} argv */
function docs(argv) {
  let out = '';
  let err = '';
  const code = run(['docs', ...argv], { out: (s) => (out += s), err: (s) => (err += s) });
  return { code, out, err };
}

/** @type {string} */
let tmp;
beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), 'hexorcist-docs-'));
  // The files the command reads: rule files, locales, web i18n and specs.
  cpSync(path.join(ROOT, 'packages/engine/src/rules'), path.join(tmp, 'packages/engine/src/rules'), { recursive: true });
  cpSync(path.join(ROOT, 'packages/engine/locales'), path.join(tmp, 'packages/engine/locales'), { recursive: true });
  cpSync(path.join(ROOT, 'web/i18n'), path.join(tmp, 'web/i18n'), { recursive: true });
  cpSync(path.join(ROOT, '.kiro/specs'), path.join(tmp, '.kiro/specs'), { recursive: true });
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

describe('docs in a temporary directory', () => {
  it('--write then --check exits 0, and a second --write changes nothing', () => {
    const w = docs(['--write', '--root', tmp]);
    expect(w.code).toBe(0);
    expect(w.out).toMatch(/docs written files=2 rules=12 gaps=0\n$/);
    const c = docs(['--check', '--root', tmp]);
    expect(c.code).toBe(0);
    expect(c.out).toBe('docs ok rules=12 gaps=0\n');
    const again = docs(['--write', '--root', tmp]);
    expect(again.out).toBe('docs written files=0 rules=12 gaps=0\n');
  });

  it('--check exits 1 before the first --write', () => {
    const c = docs(['--check', '--root', tmp]);
    expect(c.code).toBe(1);
    expect(c.err).toContain('would change docs/rules.md');
  });

  it('renders one row per rule with basis, both views and a spec link', () => {
    docs(['--write', '--root', tmp]);
    const md = readFileSync(path.join(tmp, 'docs/rules.md'), 'utf8');
    const rows = md.split('\n').filter((l) => l.startsWith('| `'));
    const ids = readdirSync(path.join(tmp, 'packages/engine/src/rules')).filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.startsWith('_')).map((f) => f.slice(0, -3));
    expect(rows).toHaveLength(12);
    for (const id of ids) expect(rows.some((r) => r.startsWith(`| \`${id}\` |`)), id).toBe(true);
    expect(md).toContain('| `label-in-name` | WCAG 2.5.3 |');
    expect(md).toContain('(../.kiro/specs/possessed-label-in-name/bugfix.md)');
    expect(md).toContain('(../.kiro/specs/possessed-field-patterns/bugfix.md#block-6-hidden-visible-content)');
    expect(md).toContain('What a screen reader would say (approximate)');
  });

  it('creates the README section, and keeps the text around existing markers', () => {
    docs(['--write', '--root', tmp]);
    const created = readFileSync(path.join(tmp, 'README.md'), 'utf8');
    expect(created).toContain(RULES_START);
    expect(created).toContain(RULES_END);
    writeFileSync(path.join(tmp, 'README.md'), `before\n\n${RULES_START}\nold\n${RULES_END}\n\nafter\n`);
    expect(docs(['--check', '--root', tmp]).code).toBe(1);
    docs(['--write', '--root', tmp]);
    const text = readFileSync(path.join(tmp, 'README.md'), 'utf8');
    expect(text.startsWith('before\n\n' + RULES_START)).toBe(true);
    expect(text.endsWith(RULES_END + '\n\nafter\n')).toBe(true);
    expect(text).not.toContain('\nold\n');
    writeFileSync(path.join(tmp, 'README.md'), '# Title\n');
    docs(['--write', '--root', tmp]);
    expect(readFileSync(path.join(tmp, 'README.md'), 'utf8')).toMatch(/^# Title\n\n## Rules\n\n<!-- hexorcist:rules:start -->/);
  });

  it('editing a locale value makes --check exit 1 until --write runs', () => {
    docs(['--write', '--root', tmp]);
    const file = path.join(tmp, 'packages/engine/locales/en.json');
    const table = JSON.parse(readFileSync(file, 'utf8'));
    table.explainReaderLabelInName = 'says something else entirely';
    writeFileSync(file, JSON.stringify(table, null, 2) + '\n');
    const stale = docs(['--check', '--root', tmp]);
    expect(stale.code).toBe(1);
    expect(stale.err).toContain('would change docs/rules.md');
    expect(docs(['--write', '--root', tmp]).code).toBe(0);
    expect(docs(['--check', '--root', tmp]).code).toBe(0);
    expect(readFileSync(path.join(tmp, 'docs/rules.md'), 'utf8')).toContain('says something else entirely');
  });

  it('reports an empty value in one web/i18n file as a gap; --write exits 0 and names it', () => {
    docs(['--write', '--root', tmp]);
    const file = path.join(tmp, 'web/i18n/ko.json');
    const table = JSON.parse(readFileSync(file, 'utf8'));
    table.retry = '  ';
    delete table.loading;
    writeFileSync(file, JSON.stringify(table, null, 2) + '\n');
    const c = docs(['--check', '--root', tmp]);
    expect(c.code).toBe(1);
    expect(c.err).toContain('gap web/i18n/ko.json: empty value retry');
    expect(c.err).toContain('gap web/i18n/ko.json: missing key loading');
    const w = docs(['--write', '--root', tmp]);
    expect(w.code).toBe(0);
    expect(w.out).toContain('gap web/i18n/ko.json: empty value retry');
    expect(w.out).toMatch(/gaps=2\n$/);
  });

  it('reports a gap in a locale of the engine too', () => {
    docs(['--write', '--root', tmp]);
    const file = path.join(tmp, 'packages/engine/locales/de.json');
    const table = JSON.parse(readFileSync(file, 'utf8'));
    table.summary = '';
    writeFileSync(file, JSON.stringify(table, null, 2) + '\n');
    expect(docs(['--check', '--root', tmp]).err).toContain('gap packages/engine/locales/de.json: empty value summary');
  });

  it('is deterministic: two roots give the same bytes', () => {
    const other = mkdtempSync(path.join(tmpdir(), 'hexorcist-docs-'));
    try {
      cpSync(tmp, other, { recursive: true });
      docs(['--write', '--root', tmp]);
      docs(['--write', '--root', other]);
      for (const f of ['docs/rules.md', 'README.md']) {
        expect(readFileSync(path.join(other, f), 'utf8')).toBe(readFileSync(path.join(tmp, f), 'utf8'));
      }
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });

  it('usage errors exit 2', () => {
    expect(docs([]).code).toBe(2);
    expect(docs(['--write', '--check']).code).toBe(2);
    expect(docs(['--bogus']).code).toBe(2);
    expect(docs(['--check', '--root', path.join(tmp, 'missing')]).code).toBe(2);
  });
});

describe('docs case block and Kiro block', () => {
  /** @param {string} rel */
  const copy = (rel) => cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
  beforeEach(() => {
    for (const rel of ['records/cases.json', '.kiro/steering', '.kiro/hooks', '.kiro/agents/exorcist.json', 'power/hexorcist', 'packages/mcp/src/server.js', 'packages/mcp/src/records-server.js', 'packages/engine/test/properties.test.js']) copy(rel);
  });

  it('the case block carries the numbers of records/cases.json and the no-recording note', () => {
    docs(['--write', '--root', tmp]);
    const text = readFileSync(path.join(tmp, 'README.md'), 'utf8');
    const block = text.slice(text.indexOf(CASE_START), text.indexOf(CASE_END));
    const c = JSON.parse(readFileSync(path.join(ROOT, 'records/cases.json'), 'utf8')).cases.find((/** @type {{ id: string }} */ x) => x.id === 'hx-001');
    expect(block).toContain(c.pattern);
    expect(block).toContain(c.pr);
    expect(block).toContain(`${c.checker.changed_elements} changed elements`);
    expect(block).toContain(`${c.approx_reading.changed_region_items_before} items in the changed region before`);
    expect(block).toContain('No real screen reader recording exists');
    expect(block).toContain('approximate');
  });

  it('the Kiro block lists steering, specs, hooks, tools, properties, power and agent', () => {
    docs(['--write', '--root', tmp]);
    const text = readFileSync(path.join(tmp, 'README.md'), 'utf8');
    const block = text.slice(text.indexOf(KIRO_START), text.indexOf(KIRO_END));
    expect(block).toContain('`policy.md`: always');
    expect(block).toContain('`web.md`: fileMatch');
    expect(block).toContain('- `hexorcist-judge`: `check_html`, `check`, `explain`, `speak`');
    expect(block).toContain('- `hexorcist-records`: `list_cases`, `get_case`, `list_readings`');
    expect(block).toContain('`block-commit`: PreToolUse');
    expect(block).toContain('`property: label-in-name-both-directions`');
    expect(block).toContain('`judge-accessibility-fix`');
    expect(block).toContain('`.kiro/agents/exorcist.json`');
  });

  it('says "not available" without git, never a number', () => {
    docs(['--write', '--root', tmp]);
    expect(readFileSync(path.join(tmp, 'README.md'), 'utf8')).toMatch(/generated\): not available\n/);
  });

  it('counts b0 and b1 commits when git works', () => {
    expect(batchCommitCount(ROOT)).toBeGreaterThan(0);
    const git = (/** @type {string[]} */ args) => spawnSync('git', ['-C', tmp, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' });
    git(['init', '-q']);
    for (const m of ['b01: x', 'b10: y', 'other', 'b2: z']) git(['commit', '-q', '--allow-empty', '-m', m]);
    expect(batchCommitCount(tmp)).toBe(2);
  });

  it('--check exits 1 when a block is stale, ignores only the commit number', () => {
    docs(['--write', '--root', tmp]);
    expect(docs(['--check', '--root', tmp]).code).toBe(0);
    const file = path.join(tmp, 'README.md');
    const text = readFileSync(file, 'utf8');
    writeFileSync(file, text.replace('generated): not available', 'generated): 7'));
    expect(docs(['--check', '--root', tmp]).code).toBe(0);
    writeFileSync(file, text.replace('`block-commit`: PreToolUse', '`block-commit`: Stop'));
    expect(docs(['--check', '--root', tmp]).code).toBe(1);
    writeFileSync(file, text.replace('0 violations', '9 violations'));
    expect(docs(['--check', '--root', tmp]).code).toBe(1);
  });

  it('output is deterministic', () => {
    const other = mkdtempSync(path.join(tmpdir(), 'hexorcist-docs-'));
    try {
      cpSync(tmp, other, { recursive: true });
      docs(['--write', '--root', tmp]);
      docs(['--write', '--root', other]);
      expect(readFileSync(path.join(other, 'README.md'), 'utf8')).toBe(readFileSync(path.join(tmp, 'README.md'), 'utf8'));
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });
});

describe('docs of this repository', () => {
  it('--check exits 0', () => {
    const r = docs(['--check', '--root', ROOT]);
    expect(r.err).toBe('');
    expect(r.code).toBe(0);
  });
  it('slugOf matches the GitHub anchor of a block heading', () => {
    expect(slugOf('Block 6: `hidden-visible-content`')).toBe('block-6-hidden-visible-content');
  });
});

describe('hook docs-sync', () => {
  const hook = JSON.parse(readFileSync(path.join(ROOT, '.kiro/hooks/docs-sync.json'), 'utf8')).hooks[0];
  const other = JSON.parse(readFileSync(path.join(ROOT, '.kiro/hooks/judge-on-save.json'), 'utf8')).hooks[0];
  it('has the File Save trigger of the other hooks, the command and the timeout', () => {
    expect(hook.name).toBe('docs-sync');
    expect(hook.trigger).toBe(other.trigger);
    expect(hook.action).toEqual({ type: 'command', command: 'node packages/engine/bin/hexorcist.js docs --write' });
    expect(hook.timeout).toBe(60);
    expect(hook.description).not.toMatch(/\n/);
  });
  it('matches rule files, locale files, web i18n files and bugfix specs, and nothing else', () => {
    const re = new RegExp(hook.matcher);
    for (const p of [
      'packages/engine/src/rules/label-in-name.js',
      'packages/engine/locales/ko.json',
      'web/i18n/vi.json',
      '.kiro/specs/possessed-label-in-name/bugfix.md',
    ]) expect(re.test(p), p).toBe(true);
    for (const p of ['docs/rules.md', 'README.md', 'web/app.js', '.kiro/specs/judge-page/design.md', 'packages/engine/src/rules/sub/x.js']) {
      expect(re.test(p), p).toBe(false);
    }
  });
});
