// `npm run release-check`: runs every check of the repository, one line per
// step ("pass <name>" or "FAIL <name>"), exit 1 when any step failed.
// Node built-ins plus the repository's own docs module; no network, no shell.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i18nGaps } from '../packages/engine/src/docs.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CLI = path.join('packages', 'engine', 'bin', 'hexorcist.js');
const VITEST = path.join('node_modules', 'vitest', 'vitest.mjs');
const TSC = path.join('node_modules', 'typescript', 'bin', 'tsc');

/**
 * @param {string[]} args node arguments
 * @returns {{ status: number | null, stdout: string, stderr: string }}
 */
function node(args) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * `check --json` exits 1 when it finds possessed files, which the fixtures
 * contain on purpose; only the report must parse. The page must be clean.
 * @param {string} target
 * @param {boolean} mustBeClean
 * @returns {{ ok: boolean, detail: string }}
 */
function checkJson(target, mustBeClean) {
  const r = node([CLI, 'check', target, '--json']);
  try {
    JSON.parse(r.stdout);
  } catch {
    return { ok: false, detail: `no JSON report (exit ${r.status}) ${r.stderr.trim()}` };
  }
  const ok = mustBeClean ? r.status === 0 : r.status === 0 || r.status === 1;
  return { ok, detail: `exit ${r.status}` };
}

/**
 * @param {{ status: number | null, stdout: string, stderr: string }} r
 * @returns {{ ok: boolean, detail: string }}
 */
const byStatus = (r) => ({ ok: r.status === 0, detail: `exit ${r.status}\n${(r.stdout + r.stderr).trim().split('\n').slice(-6).join('\n')}` });

/** @type {{ name: string, run: () => { ok: boolean, detail: string } }[]} */
const STEPS = [
  { name: 'vitest', run: () => byStatus(node([VITEST, 'run'])) },
  { name: 'typecheck', run: () => byStatus(node([TSC, '--noEmit', '-p', '.'])) },
  { name: 'check fixtures --json', run: () => checkJson('fixtures', false) },
  { name: 'check web/index.html --json', run: () => checkJson('web/index.html', true) },
  { name: 'freeze --check', run: () => byStatus(node([CLI, 'freeze', '--check'])) },
  { name: 'docs --check', run: () => byStatus(node([CLI, 'docs', '--check'])) },
  {
    name: 'i18n gaps',
    run: () => {
      const gaps = i18nGaps(ROOT);
      return { ok: gaps.length === 0, detail: gaps.join('\n') };
    },
  },
  { name: 'power test', run: () => byStatus(node([VITEST, 'run', 'packages/mcp/test/power.test.js'])) },
];

let failed = 0;
for (const step of STEPS) {
  const r = step.run();
  if (r.ok) {
    process.stdout.write(`pass ${step.name}\n`);
  } else {
    failed++;
    process.stdout.write(`FAIL ${step.name}\n${r.detail}\n`);
  }
}
process.stdout.write(failed === 0 ? `release-check ok steps=${STEPS.length}\n` : `release-check failed=${failed} of ${STEPS.length}\n`);
process.exit(failed === 0 ? 0 : 1);
