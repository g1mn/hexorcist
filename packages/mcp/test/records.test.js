import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { connect, killAll } from './stdio-client.js';

const bin = fileURLToPath(new URL('../bin/records.js', import.meta.url));
const casesFile = fileURLToPath(new URL('../../../records/cases.json', import.meta.url));

afterEach(() => killAll());

describe('hexorcist-records tools', () => {
  it('lists its three tools', async () => {
    const c = await connect(bin, { cwd: tmpdir() });
    expect(c.init.result.serverInfo.name).toBe('hexorcist-records');
    const r = await c.request('tools/list', {});
    expect(r.result.tools.map((/** @type {{ name: string }} */ t) => t.name).sort()).toEqual([
      'get_case',
      'list_cases',
      'list_readings',
    ]);
  });

  it('list_cases returns the three cases, resolved from the script location', async () => {
    const c = await connect(bin, { cwd: tmpdir() });
    const r = await c.call('list_cases', {});
    expect(r.isError).toBeUndefined();
    const cases = r.structuredContent.cases;
    expect(cases.map((/** @type {{ id: string }} */ x) => x.id)).toEqual(['hx-001', 'hx-002', 'hx-003']);
    expect(Object.keys(cases[0]).sort()).toEqual(['checker', 'expected_rules', 'file', 'id', 'lines', 'pattern', 'pr']);
    expect(cases[0].pr).toBe('https://github.com/Hack23/homepage/pull/1090');
    expect(cases[0].checker.changed_violations).toBe(0);
  });

  it('list_cases filters by rule and cuts to limit', async () => {
    const c = await connect(bin, { cwd: tmpdir() });
    const byRule = await c.call('list_cases', { rule: 'label-in-name' });
    expect(byRule.structuredContent.cases.map((/** @type {{ id: string }} */ x) => x.id)).toEqual(['hx-002', 'hx-003']);
    const limited = await c.call('list_cases', { limit: 1 });
    expect(limited.structuredContent.cases).toHaveLength(1);
    expect((await c.call('list_cases', { limit: 0 })).isError).toBe(true);
  });

  it('get_case returns hx-001 in full and an error result for hx-999', async () => {
    const c = await connect(bin, { cwd: tmpdir() });
    const expected = JSON.parse(readFileSync(casesFile, 'utf8')).cases[0];
    const r = await c.call('get_case', { id: 'hx-001' });
    expect(r.structuredContent).toEqual(expected);
    expect(JSON.parse(r.content[0].text)).toEqual(expected);
    const bad = await c.call('get_case', { id: 'hx-999' });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toContain('hx-999');
  });

  it('list_readings returns an empty list and a note while no real recording exists', async () => {
    const c = await connect(bin, { cwd: tmpdir() });
    const r = await c.call('list_readings', {});
    expect(r.structuredContent.readings).toEqual([]);
    expect(r.structuredContent.note).toMatch(/No real screen reader recording exists yet/);
  });
});
