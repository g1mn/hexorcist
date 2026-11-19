import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { run } from '../../packages/engine/src/cli.js';

const INDEX = path.join(fileURLToPath(new URL('../', import.meta.url)), 'index.html');

describe('dogfooding', () => {
  it('hexorcist check web/index.html reports zero possessed findings', () => {
    let out = '';
    const code = run(['check', INDEX, '--json'], { out: (s) => (out += s), err: () => {} });
    const report = JSON.parse(out);
    expect(report.summary.possessed, JSON.stringify(report.files)).toBe(0);
    expect(report.approximate).toBe(true);
    expect(code).toBe(0);
  });
});
