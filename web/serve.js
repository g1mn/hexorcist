// A tiny static server for the judge page. Local use and tests only.
// Binds 127.0.0.1, answers GET, serves the repository root.
import http from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

/** @type {Record<string, string>} */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

/**
 * Content type by extension.
 * @param {string} file
 * @returns {string}
 */
export function contentType(file) {
  return TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Map a raw request target to a path inside `root`, or a refusal.
 * @param {string} rawUrl request target as sent, for example "/web/index.html?x=1"
 * @param {string} root absolute root folder
 * @returns {{ file: string } | { status: number }}
 */
export function resolveRequest(rawUrl, root) {
  const rawPath = rawUrl.split(/[?#]/)[0];
  if (!rawPath.startsWith('/')) return { status: 400 };
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return { status: 400 };
  const segments = decoded.split('/').filter((s) => s !== '');
  // Refuse "..", and dot-files and dot-folders such as .git, .env and .hexorcist.
  if (segments.some((s) => s === '..' || s.startsWith('.'))) return { status: 403 };
  const file = path.resolve(root, ...segments);
  if (file !== root && !file.startsWith(root + path.sep)) return { status: 403 };
  return { file };
}

/**
 * Create the server (not yet listening).
 * @param {{ root?: string }} [options]
 * @returns {http.Server}
 */
export function createServer(options = {}) {
  const root = path.resolve(options.root ?? REPO_ROOT);
  return http.createServer(async (req, res) => {
    /** @param {number} status @param {string} [text] */
    const end = (status, text = http.STATUS_CODES[status] ?? '') => {
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', Allow: 'GET' });
      res.end(text + '\n');
    };
    if (req.method !== 'GET') return end(405);
    const address = /** @type {import('node:net').AddressInfo} */ (req.socket.address());
    const host = (req.headers.host ?? '').toLowerCase();
    if (![`127.0.0.1:${req.socket.localPort}`, `localhost:${req.socket.localPort}`].includes(host) || address.address !== '127.0.0.1') {
      return end(403);
    }
    const url = req.url ?? '/';
    if (url.split(/[?#]/)[0] === '/') {
      res.writeHead(302, { Location: '/web/' });
      return res.end();
    }
    const r = resolveRequest(url, root);
    if ('status' in r) return end(r.status);
    try {
      let file = r.file;
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      // A symbolic link must not lead out of the root.
      const real = await realpath(file);
      const realRoot = await realpath(root);
      if (!real.startsWith(realRoot + path.sep)) return end(403);
      const body = await readFile(real);
      res.writeHead(200, { 'Content-Type': contentType(real), 'Content-Length': body.length, 'Cache-Control': 'no-store' });
      res.end(body);
    } catch {
      end(404);
    }
  });
}

/**
 * Start listening on 127.0.0.1.
 * @param {{ port?: number, root?: string }} [options] port 0 picks a free port
 * @returns {Promise<{ server: http.Server, port: number }>}
 */
export function startServer(options = {}) {
  const server = createServer(options);
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, '127.0.0.1', () => {
      resolve({ server, port: /** @type {import('node:net').AddressInfo} */ (server.address()).port });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? 8080);
  const { port: bound } = await startServer({ port });
  process.stdout.write(`http://127.0.0.1:${bound}/web/\n`);
}
