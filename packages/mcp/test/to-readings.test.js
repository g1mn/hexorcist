import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, killAll } from './stdio-client.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const script = path.join(root, 'tools/sr-record/to-readings.js');
const recordsBin = path.join(root, 'packages/mcp/bin/records.js');

// A small hand-written artifact in the recorder's output format. The phrases
// are test data, not a recording; they never go into the real records/.
const SAMPLE = {
  case: 'hx-003',
  version: 'head',
  screenReader: 'nvda',
  screenReaderVersion: '2024.4',
  browser: 'chromium 131.0.0.0',
  date: '2026-11-20T10:00:00.000Z',
  steps: 3,
  phrases: ['test phrase one', 'test phrase two', 'test phrase three'],
  source: null,
};

/** @type {string[]} */
const temps = [];

afterEach(() => {
  killAll();
  while (temps.length) rmSync(/** @type {string} */ (temps.pop()), { recursive: true, force: true });
});

describe('tools/sr-record/to-readings.js', () => {
  it('imports only Node built-ins', () => {
    const src = readFileSync(script, 'utf8');
    const specs = [...src.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    expect(specs.length).toBeGreaterThan(0);
    for (const s of specs) expect(s, s).toMatch(/^node:/);
  });

  it('converts a sample artifact into a reading that list_readings returns', async () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'hexorcist-readings-'));
    temps.push(tmp);
    const records = path.join(tmp, 'records');
    cpSync(path.join(root, 'records'), records, { recursive: true });
    writeFileSync(path.join(tmp, 'artifact.json'), JSON.stringify(SAMPLE));
    const realBefore = readdirSync(path.join(root, 'records/readings')).sort();

    const r = spawnSync(
      'node',
      [script, path.join(tmp, 'artifact.json'), '--out', path.join(records, 'readings'), '--source', 'https://example.invalid/run/1'],
      { encoding: 'utf8' },
    );
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    const out = path.join(records, 'readings', 'hx-003.nvda.head.json');
    expect(r.stdout).toBe(`reading ${out}\n`);
    const reading = JSON.parse(readFileSync(out, 'utf8'));
    expect(reading).toEqual({ ...SAMPLE, source: 'https://example.invalid/run/1' });
    expect(readdirSync(path.join(root, 'records/readings')).sort()).toEqual(realBefore);

    const c = await connect(recordsBin, { args: ['--records', records], cwd: tmpdir() });
    const all = await c.call('list_readings', {});
    expect(all.structuredContent.note).toBeUndefined();
    expect(all.structuredContent.readings).toEqual([{ file: 'records/readings/hx-003.nvda.head.json', ...reading }]);
    const other = await c.call('list_readings', { case_id: 'hx-001' });
    expect(other.structuredContent.readings).toEqual([]);
    expect(other.structuredContent.note).toMatch(/No real screen reader recording exists yet/);
  });

  it('rejects an artifact with a bad version and writes nothing', () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'hexorcist-readings-'));
    temps.push(tmp);
    writeFileSync(path.join(tmp, 'bad.json'), JSON.stringify({ ...SAMPLE, version: 'middle' }));
    const r = spawnSync('node', [script, path.join(tmp, 'bad.json'), '--out', path.join(tmp, 'readings')], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/version must be base or head/);
    expect(readdirSync(path.join(tmp, 'readings'))).toEqual([]);
  });
});
