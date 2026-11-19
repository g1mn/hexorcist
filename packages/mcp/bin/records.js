#!/usr/bin/env node
import path from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createRecordsServer } from '../src/records-server.js';

// `records/` is resolved from this script's location. `--records <dir>` points
// the server at another folder; it is meant for tests only.
const argv = process.argv.slice(2);
/** @type {string | undefined} */
let dir;
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--records' && i + 1 < argv.length) dir = path.resolve(argv[++i]);
  else if (argv[i].startsWith('--records=')) dir = path.resolve(argv[i].slice('--records='.length));
  else {
    process.stderr.write(`hexorcist-records: unexpected argument ${argv[i]}\nUsage: records.js [--records <dir>]\n`);
    process.exit(2);
  }
}

await createRecordsServer({ dir }).connect(new StdioServerTransport());
