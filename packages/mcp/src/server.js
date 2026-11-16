import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { checkHtml } from './check-html.js';

export const SERVER_NAME = 'hexorcist-judge';

/**
 * Build the MCP server with its tools. No network, no writes.
 * @returns {McpServer}
 */
export function createServer() {
  const server = new McpServer({ name: SERVER_NAME, version: '0.1.0' });
  server.registerTool(
    'check_html',
    {
      title: 'Check HTML for possessed accessibility fixes',
      description:
        'Runs the Hexorcist rules on an HTML string and returns the same JSON report as `hexorcist check --json`. ' +
        'The spoken text in the report is approximate. Read-only; nothing leaves the machine.',
      inputSchema: {
        html: z.string().describe('The HTML to check (up to 2 MB).'),
        lang: z.string().optional().describe('Message language: en, ko, ja, zh-Hans, zh-Hant, es, fr, de, pt or vi.'),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ html, lang }) => {
      const r = checkHtml(html, lang);
      if (r.isError) return { isError: true, content: [{ type: 'text', text: r.message }] };
      return {
        content: [{ type: 'text', text: JSON.stringify(r.report) }],
        structuredContent: r.report,
      };
    },
  );
  return server;
}
