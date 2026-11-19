#!/usr/bin/env node
import { readFileSync } from 'node:fs';

/** Read all of STDIN. A terminal or an unreadable STDIN gives "". */
function readStdin() {
  if (process.stdin.isTTY) return '';
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

const argv = process.argv.slice(2);
const io = {
  out: (/** @type {string} */ s) => process.stdout.write(s),
  err: (/** @type {string} */ s) => process.stderr.write(s),
  stdin: readStdin,
};

// `wire` and `hook wire` load no rule file, so they still work while a new
// rule file is empty or half written.
if (argv[0] === 'wire' || (argv[0] === 'hook' && argv[1] === 'wire')) {
  const { runWireCli } = await import('../src/wire.js');
  process.exitCode = runWireCli(argv, io);
} else if (argv[0] === 'freeze') {
  // Like wire, freeze reads rule files as text and never imports them.
  const { runFreezeCli } = await import('../src/freeze.js');
  process.exitCode = runFreezeCli(argv.slice(1), io);
} else if (argv[0] === 'docs') {
  // Like wire and freeze, docs reads rule files as text and never imports them.
  const { runDocsCli } = await import('../src/docs.js');
  process.exitCode = runDocsCli(argv.slice(1), io);
} else {
  const { run } = await import('../src/cli.js');
  process.exitCode = run(argv, io);
}
