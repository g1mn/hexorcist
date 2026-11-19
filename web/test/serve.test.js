import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { startServer, resolveRequest, contentType } from '../serve.js';

/** @type {import('node:http').Server} */
let server;
let port = 0;

beforeAll(async () => {
  ({ server, port } = await startServer({ port: 0 }));
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
});

/**
 * Raw request: the path is sent as given, no normalization.
 * @param {string} p
 * @param {string} [method]
 * @returns {Promise<{ status: number, type: string, body: string }>}
 */
const get = (p, method = 'GET') =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), body }));
    });
    req.on('error', reject);
    req.end();
  });

describe('web/serve.js', () => {
  it('binds 127.0.0.1 only', () => {
    expect(/** @type {import('node:net').AddressInfo} */ (server.address()).address).toBe('127.0.0.1');
  });
  it('serves /web/index.html as text/html with status 200', async () => {
    const r = await get('/web/index.html');
    expect(r.status).toBe(200);
    expect(r.type).toContain('text/html');
    expect(r.body).toContain('<h1');
  });
  it('serves /web/, /packages/ and /node_modules/ files with the right types', async () => {
    expect((await get('/web/')).status).toBe(200);
    const js = await get('/packages/engine/src/browser.js');
    expect(js.status).toBe(200);
    expect(js.type).toContain('text/javascript');
    const mjs = await get('/node_modules/dom-accessibility-api/dist/index.mjs');
    expect(mjs.status).toBe(200);
    expect(mjs.type).toContain('text/javascript');
    expect((await get('/records/cases.json')).type).toContain('application/json');
    expect((await get('/web/style.css')).type).toContain('text/css');
  });
  it('refuses a path that leaves the root', async () => {
    const r = await get('/../package.json');
    expect(r.status).toBe(403);
    expect(r.body).not.toContain('hexorcist-monorepo');
    expect((await get('/web/../package.json')).status).toBe(403);
    expect((await get('/%2e%2e/package.json')).status).toBe(403);
    expect((await get('/web/%2e%2e/%2e%2e/etc/passwd')).status).toBe(403);
  });
  it('refuses dot-files, other methods and a foreign Host header', async () => {
    expect((await get('/.git/config')).status).toBe(403);
    expect((await get('/web/index.html', 'POST')).status).toBe(405);
    const status = await new Promise((resolve) => {
      http.get({ host: '127.0.0.1', port, path: '/web/index.html', headers: { Host: 'example.test' } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
    });
    expect(status).toBe(403);
  });
  it('answers 404 for a missing file', async () => {
    expect((await get('/web/nope.html')).status).toBe(404);
  });
});

describe('resolveRequest and contentType', () => {
  it('maps and refuses', () => {
    expect(resolveRequest('/a/b.txt?x=1', '/root')).toEqual({ file: '/root/a/b.txt' });
    expect(resolveRequest('/../x', '/root')).toEqual({ status: 403 });
    expect(resolveRequest('/%zz', '/root')).toEqual({ status: 400 });
    expect(resolveRequest('/a%00b', '/root')).toEqual({ status: 400 });
    expect(resolveRequest('x', '/root')).toEqual({ status: 400 });
    expect(contentType('a.unknown')).toBe('application/octet-stream');
  });
});
