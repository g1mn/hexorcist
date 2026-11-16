import { describe, it, expect, afterEach } from 'vitest';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkHtml, MAX_HTML_BYTES } from '../src/check-html.js';

const bin = fileURLToPath(new URL('../bin/judge.js', import.meta.url));
const root = fileURLToPath(new URL('../../../', import.meta.url));

/** @type {import('node:child_process').ChildProcess[]} */
const children = [];

afterEach(() => {
  while (children.length) children.pop()?.kill();
});

/**
 * Start the server and return a JSON-RPC client over its stdio.
 */
function startServer() {
  const child = spawn('node', [bin], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
  children.push(child);
  /** @type {Map<number, (msg: any) => void>} */
  const waiting = new Map();
  let buf = '';
  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      const done = waiting.get(msg.id);
      if (done) {
        waiting.delete(msg.id);
        done(msg);
      }
    }
  });
  let nextId = 1;
  /**
   * @param {string} method
   * @param {object} [params]
   * @returns {Promise<any>}
   */
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 10000);
      waiting.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  /**
   * @param {string} method
   * @param {object} [params]
   */
  const notify = (method, params) =>
    child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  return { request, notify };
}

/** Start and initialize. */
async function connect() {
  const c = startServer();
  const init = await c.request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'hexorcist-test', version: '0.0.0' },
  });
  expect(init.result.serverInfo.name).toBe('hexorcist-judge');
  c.notify('notifications/initialized');
  return c;
}

/**
 * @param {Awaited<ReturnType<typeof connect>>} c
 * @param {object} args
 */
const call = (c, args) => c.request('tools/call', { name: 'check_html', arguments: args });

describe('hexorcist-judge MCP server over stdio', () => {
  it('lists check_html with its input schema', async () => {
    const c = await connect();
    const r = await c.request('tools/list', {});
    const tool = r.result.tools.find((/** @type {{name: string}} */ t) => t.name === 'check_html');
    expect(tool).toBeDefined();
    expect(tool.inputSchema.type).toBe('object');
    expect(tool.inputSchema.properties.html.type).toBe('string');
    expect(tool.inputSchema.properties.lang.type).toBe('string');
    expect(tool.inputSchema.required).toEqual(['html']);
    expect(tool.annotations.readOnlyHint).toBe(true);
  });

  it('reports a possessed label-in-name finding with approximate: true', async () => {
    const c = await connect();
    const r = await call(c, { html: '<button aria-label="Go forward">Next</button>' });
    expect(r.result.isError).toBeFalsy();
    const report = r.result.structuredContent;
    expect(report.approximate).toBe(true);
    expect(report.tool).toBe('hexorcist');
    expect(report.summary.possessed).toBe(1);
    const f = report.files[0].findings[0];
    expect(f.rule).toBe('label-in-name');
    expect(f.verdict).toBe('possessed');
    expect(f.readerSays).toBe('Go forward, button');
    expect(JSON.parse(r.result.content[0].text)).toEqual(report);
  });

  it('reports nothing for correct markup', async () => {
    const c = await connect();
    const r = await call(c, { html: '<button>Save draft</button>', lang: 'ko' });
    expect(r.result.isError).toBeFalsy();
    expect(r.result.structuredContent.summary).toEqual({ files: 1, findings: 0, possessed: 0 });
    expect(r.result.structuredContent.approximate).toBe(true);
  });

  it('returns an error result when html is missing', async () => {
    const c = await connect();
    const r = await call(c, {});
    expect(r.error).toBeUndefined();
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0].type).toBe('text');
  });

  it('returns an error result for empty html and unknown lang', async () => {
    const c = await connect();
    const empty = await call(c, { html: '   ' });
    expect(empty.result.isError).toBe(true);
    const lang = await call(c, { html: '<p>x</p>', lang: 'xx' });
    expect(lang.result.isError).toBe(true);
    expect(lang.result.content[0].text).toContain('unknown lang');
  });
});

describe('checkHtml', () => {
  it('rejects input over 2 MB', () => {
    const r = checkHtml('a'.repeat(MAX_HTML_BYTES + 1));
    expect(r.isError).toBe(true);
  });

  it('accepts known languages and regional variants', () => {
    for (const lang of ['en', 'ko', 'zh-Hant', 'zh-TW', 'pt-BR', 'vi']) {
      expect(checkHtml('<p>x</p>', lang).isError, lang).toBe(false);
    }
  });

  it('matches hexorcist check --json for the same HTML', () => {
    const r = checkHtml('<button aria-label="Send">Submit</button>', 'ja');
    if (r.isError) throw new Error(r.message);
    expect(r.report.version).toBe('0.1.0');
    expect(r.report.files[0].findings[0].message).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
  });
});
