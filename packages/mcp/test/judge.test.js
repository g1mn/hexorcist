import { describe, it, expect, afterEach } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rules } from 'hexorcist/src/rules/index.js';
import { createTranslator } from 'hexorcist/src/i18n.js';
import { connect, killAll } from './stdio-client.js';

const bin = fileURLToPath(new URL('../bin/judge.js', import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));

afterEach(() => killAll());

const POSSESSED = '<button aria-label="Go forward">Next</button>';

/** Snapshot of the state file, to prove that `check` writes none. */
function stateSnapshot() {
  const file = path.join(root, '.hexorcist', 'last-check.json');
  if (!existsSync(file)) return null;
  return { mtime: statSync(file).mtimeMs, text: readFileSync(file, 'utf8') };
}

describe('hexorcist-judge tools', () => {
  it('lists exactly check_html, check, explain and speak', async () => {
    const c = await connect(bin, { cwd: root });
    expect(c.init.result.serverInfo.name).toBe('hexorcist-judge');
    const r = await c.request('tools/list', {});
    const names = r.result.tools.map((/** @type {{ name: string }} */ t) => t.name).sort();
    expect(names).toEqual(['check', 'check_html', 'explain', 'speak']);
    for (const t of r.result.tools) expect(t.annotations.readOnlyHint).toBe(true);
  });

  it('check with html returns the same result as check_html', async () => {
    const c = await connect(bin, { cwd: root });
    for (const html of [POSSESSED, '<button>Save</button>', '<img src="a.png" alt="IMG_0042.png">']) {
      const a = await c.call('check_html', { html, lang: 'de' });
      const b = await c.call('check', { html, lang: 'de' });
      expect(b).toEqual(a);
    }
  });

  it('check reports a possessed label-in-name finding with approximate: true', async () => {
    const c = await connect(bin, { cwd: root });
    const r = await c.call('check', { html: POSSESSED });
    expect(r.isError).toBeUndefined();
    expect(r.structuredContent.approximate).toBe(true);
    expect(JSON.parse(r.content[0].text)).toEqual(r.structuredContent);
    const f = r.structuredContent.files[0].findings;
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule: 'label-in-name', verdict: 'possessed', readerSays: 'Go forward, button' });
  });

  it('check with a path inside the repository reports that file and writes no state', async () => {
    const before = stateSnapshot();
    const c = await connect(bin, { cwd: tmpdir() });
    const r = await c.call('check', { path: 'fixtures/label-in-name/possessed.html' });
    expect(r.isError).toBeUndefined();
    expect(r.structuredContent.files[0].file).toBe('fixtures/label-in-name/possessed.html');
    expect(r.structuredContent.summary.possessed).toBeGreaterThan(0);
    expect(r.structuredContent.approximate).toBe(true);
    expect(stateSnapshot()).toEqual(before);
  });

  it('check with a path outside the repository is an error result', async () => {
    const c = await connect(bin, { cwd: root });
    for (const p of ['../outside.html', '../../etc/x.html', path.join(tmpdir(), 'x.html'), 'fixtures/../../x.html']) {
      const r = await c.call('check', { path: p });
      expect(r.isError, p).toBe(true);
      expect(r.content[0].text).toMatch(/outside the repository root|relative to the repository root/);
    }
  });

  it('check rejects a wrong extension, a missing file, both inputs and neither input', async () => {
    const c = await connect(bin, { cwd: root });
    expect((await c.call('check', { path: 'package.json' })).content[0].text).toMatch(/must end in one of/);
    expect((await c.call('check', { path: 'fixtures/nope.html' })).content[0].text).toMatch(/no such file/);
    expect((await c.call('check', { html: POSSESSED, path: 'fixtures/smoke.html' })).isError).toBe(true);
    expect((await c.call('check', {})).isError).toBe(true);
    expect((await c.call('check', { html: 'x'.repeat(2 * 1024 * 1024 + 1) })).isError).toBe(true);
    expect((await c.call('check', { html: POSSESSED, lang: 'xx' })).isError).toBe(true);
  });

  it('explain mentions the WCAG basis of every registered rule', async () => {
    const c = await connect(bin, { cwd: root });
    for (const rule of rules) {
      const r = await c.call('explain', { rule: rule.id });
      expect(r.isError, rule.id).toBeUndefined();
      expect(r.content[0].text).toContain(`WCAG ${rule.wcag}`);
      const s = r.structuredContent;
      expect(s.rule).toBe(rule.id);
      expect(s.approximate).toBe(true);
      for (const k of ['checkerSees', 'readerSays', 'fix']) {
        expect(s[k], `${rule.id} ${k}`).not.toBe('');
        expect(s[k]).not.toMatch(/^(explain|fix)[A-Z]/);
      }
      expect(existsSync(path.join(root, s.spec)), s.spec).toBe(true);
      expect(r.content[0].text).toMatch(/approximate/);
    }
  });

  it('explain speaks the requested language and rejects an unknown rule', async () => {
    const c = await connect(bin, { cwd: root });
    const ko = await c.call('explain', { rule: 'label-in-name', lang: 'ko' });
    expect(ko.structuredContent.fix).toBe(createTranslator('ko')('fixLabelInName'));
    expect(ko.structuredContent.spec).toBe('.kiro/specs/possessed-label-in-name/bugfix.md');
    const bad = await c.call('explain', { rule: 'no-such-rule' });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toContain('label-in-name');
  });

  it('speak returns the spoken lines and ends with the approximate note', async () => {
    const c = await connect(bin, { cwd: root });
    const r = await c.call('speak', { html: '<button>Save draft</button>' });
    expect(r.isError).toBeUndefined();
    const lines = r.content[0].text.split('\n');
    expect(r.content[0].text).toContain('Save draft');
    expect(lines[lines.length - 1]).toMatch(/approximate/);
    expect(r.structuredContent).toMatchObject({ lines: ['Save draft, button'], approximate: true });
  });

  it('speak reads one selected element, in the requested language, and rejects bad selectors', async () => {
    const c = await connect(bin, { cwd: root });
    const html = '<h1>Inbox</h1><nav><a href="/a">Archive</a></nav>';
    const r = await c.call('speak', { html, selector: 'nav a', lang: 'ja' });
    const lines = r.content[0].text.split('\n');
    expect(lines[0]).toBe('Archive, link');
    expect(lines[lines.length - 1]).toBe(createTranslator('ja')('approximateNote'));
    expect((await c.call('speak', { html, selector: 'main' })).isError).toBe(true);
    expect((await c.call('speak', { html, selector: '[[' })).isError).toBe(true);
    expect((await c.call('speak', { html: '' })).isError).toBe(true);
  });
});
