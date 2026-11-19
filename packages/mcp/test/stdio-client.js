import { spawn } from 'node:child_process';

/** @type {import('node:child_process').ChildProcess[]} */
const children = [];

/** Kill every server started by `connect`. Call it in `afterEach`. */
export function killAll() {
  while (children.length) children.pop()?.kill();
}

/**
 * Start an MCP server with `node <script> [...args]`, send `initialize` and
 * `notifications/initialized`, and return a small JSON-RPC client over stdio.
 * @param {string} script absolute path
 * @param {{ args?: string[], cwd?: string, expectName?: string }} [options]
 */
export async function connect(script, options = {}) {
  const child = spawn('node', [script, ...(options.args ?? [])], {
    cwd: options.cwd,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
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
  const notify = (method, params) => child.stdin?.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  const init = await request('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'hexorcist-test', version: '0.0.0' },
  });
  notify('notifications/initialized');
  /**
   * @param {string} name
   * @param {object} args
   * @returns {Promise<any>} the `result` of tools/call
   */
  const call = async (name, args) => (await request('tools/call', { name, arguments: args })).result;
  return { request, notify, call, init, child };
}
