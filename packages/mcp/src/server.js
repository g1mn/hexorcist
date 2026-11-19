import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';
import { checkHtml } from './check-html.js';
import { checkInput, DEFAULT_ROOT, explainRule, speakHtml } from './judge-tools.js';

export const SERVER_NAME = 'hexorcist-judge';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const LANG = z.string().optional().describe('Message language: en, ko, ja, zh-Hans, zh-Hant, es, fr, de, pt or vi.');

/**
 * Turn a tool result into an MCP result. Errors never throw.
 * @param {() => import('./judge-tools.js').ToolResult} fn
 */
function respond(fn) {
  try {
    const r = fn();
    if (r.isError) return { isError: true, content: [{ type: /** @type {const} */ ('text'), text: r.message }] };
    return { content: [{ type: /** @type {const} */ ('text'), text: r.text }], structuredContent: r.structured };
  } catch (e) {
    return {
      isError: true,
      content: [{ type: /** @type {const} */ ('text'), text: `internal error: ${e instanceof Error ? e.message : String(e)}` }],
    };
  }
}

/**
 * Build the MCP server with its tools. No network, no writes.
 * @param {{ root?: string }} [options] repository root for `check` with `path`
 * @returns {McpServer}
 */
export function createServer(options = {}) {
  const root = options.root ?? DEFAULT_ROOT;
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
  server.registerTool(
    'check',
    {
      title: 'Check an HTML string or a repository file',
      description:
        'Give exactly one of `html` or `path` (relative to the repository root, inside it, with a configured extension). ' +
        'Returns the `hexorcist check --json` report for one file; spoken text is approximate. Read-only; writes no state.',
      inputSchema: {
        html: z.string().optional().describe('The HTML to check (up to 2 MB).'),
        path: z.string().optional().describe('A file inside the repository, relative to its root, e.g. "site/index.html".'),
        lang: LANG,
      },
      annotations: READ_ONLY,
    },
    async (args) => respond(() => checkInput(root, args)),
  );
  server.registerTool(
    'explain',
    {
      title: 'Explain a Hexorcist rule',
      description:
        'Returns the rule id, its WCAG basis, what a checker sees, what a screen reader would say (approximate), the fix hint and the path of its bugfix spec.',
      inputSchema: { rule: z.string().describe('Rule id, e.g. "label-in-name".'), lang: LANG },
      annotations: READ_ONLY,
    },
    async ({ rule, lang }) => respond(() => explainRule(root, rule, lang)),
  );
  server.registerTool(
    'speak',
    {
      title: 'Approximate spoken text',
      description:
        'Returns the approximate spoken lines for an HTML document, or for the first element matching `selector`, one per line. ' +
        'Built from role and accessible name; not a screen reader recording.',
      inputSchema: {
        html: z.string().describe('The HTML to read (up to 2 MB).'),
        selector: z.string().optional().describe('CSS selector of the element to read.'),
        lang: LANG,
      },
      annotations: READ_ONLY,
    },
    async ({ html, selector, lang }) => respond(() => speakHtml(html, selector, lang)),
  );
  return server;
}
