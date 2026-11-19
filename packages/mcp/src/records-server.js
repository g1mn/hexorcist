import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { DEFAULT_RECORDS_DIR, getCase, listCases, listReadings } from './records.js';

export const RECORDS_SERVER_NAME = 'hexorcist-records';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

/**
 * @param {() => import('./records.js').RecordsResult} fn
 */
function respond(fn) {
  try {
    const r = fn();
    if (r.isError) return { isError: true, content: [{ type: /** @type {const} */ ('text'), text: r.message }] };
    return { content: [{ type: /** @type {const} */ ('text'), text: JSON.stringify(r.value) }], structuredContent: r.value };
  } catch (e) {
    return { isError: true, content: [{ type: /** @type {const} */ ('text'), text: e instanceof Error ? e.message : String(e) }] };
  }
}

/**
 * Build the records server. Reads files under the records folder only.
 * @param {{ dir?: string }} [options]
 * @returns {McpServer}
 */
export function createRecordsServer(options = {}) {
  const dir = options.dir ?? DEFAULT_RECORDS_DIR;
  const server = new McpServer({ name: RECORDS_SERVER_NAME, version: '0.1.0' });
  server.registerTool(
    'list_cases',
    {
      title: 'List recorded field cases',
      description:
        'Public pull requests where an accessibility edit left checkers quiet: id, PR link, file, lines, pattern, expected rules and checker numbers.',
      inputSchema: {
        limit: z.number().int().min(1).optional().describe('Largest number of cases to return.'),
        rule: z.string().optional().describe('Keep only cases that expect this rule id.'),
      },
      annotations: READ_ONLY,
    },
    async (args) => respond(() => listCases(dir, args)),
  );
  server.registerTool(
    'get_case',
    {
      title: 'Get one field case',
      description: 'Returns one recorded case in full, or an error result for an unknown id.',
      inputSchema: { id: z.string().describe('Case id, e.g. "hx-001".') },
      annotations: READ_ONLY,
    },
    async ({ id }) => respond(() => getCase(dir, id)),
  );
  server.registerTool(
    'list_readings',
    {
      title: 'List real screen reader readings',
      description:
        'Real screen reader output recorded for the cases (records/readings/*.json). Empty, with a note, while no real recording exists.',
      inputSchema: { case_id: z.string().optional().describe('Keep only readings of this case id.') },
      annotations: READ_ONLY,
    },
    async (args) => respond(() => listReadings(dir, args)),
  );
  return server;
}
