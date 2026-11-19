// CI-only. Records what a real screen reader says on the recorded field cases.
// For each selected case of records/cases.json and for `base` and `head`, it
// downloads the page and the relative stylesheets it links (same repository,
// same commit) into a temporary folder, opens the page in Chromium, reads from
// the top with the screen reader's "next" command and saves the spoken phrases.
//
// Usage: node record.js nvda --cases <all|hx-001,hx-002> --steps <n> --out <dir>
// Do not run this locally: it needs a real screen reader and the network.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { nvda } from '@guidepup/guidepup';

const RAW_BASE = 'https://raw.githubusercontent.com';
const CASE_ID = /^hx-\d{3,}$/;
const SHA = /^[0-9a-f]{40}$/;

/**
 * @param {string[]} argv
 */
function parseArgs(argv) {
  const r = { screenReader: argv[0], cases: 'all', steps: 400, out: 'out' };
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    const v = argv[i + 1];
    if (a === '--cases' && v !== undefined) (r.cases = v), i++;
    else if (a === '--steps' && v !== undefined) (r.steps = Number(v)), i++;
    else if (a === '--out' && v !== undefined) (r.out = v), i++;
    else throw new Error(`unexpected argument ${a}`);
  }
  if (r.screenReader !== 'nvda') throw new Error('only "nvda" is supported');
  if (!Number.isInteger(r.steps) || r.steps < 1 || r.steps > 5000) throw new Error('--steps must be an integer from 1 to 5000');
  return r;
}

/**
 * Repository-relative path, posix, that must not leave the repository.
 * @param {string} p
 */
function safeRepoPath(p) {
  const n = path.posix.normalize(p).replace(/^\/+/, '');
  if (n.startsWith('..') || n.includes('\0')) throw new Error(`unsafe path ${p}`);
  return n;
}

/**
 * @param {string} repo owner/name
 * @param {string} sha
 * @param {string} file
 */
async function download(repo, sha, file) {
  const url = `${RAW_BASE}/${repo}/${sha}/${file.split('/').map(encodeURIComponent).join('/')}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed ${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Relative stylesheet links of a page: <link rel="stylesheet" href="...">,
 * leaving out absolute URLs, protocol-relative URLs and data: URLs.
 * @param {string} html
 * @returns {string[]}
 */
function relativeStylesheets(html) {
  /** @type {string[]} */
  const out = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\brel\s*=\s*["']?[^"'>]*\bstylesheet\b/i.test(tag)) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const value = href ? (href[1] ?? href[2] ?? href[3] ?? '') : '';
    if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) continue;
    out.push(value.split(/[?#]/)[0]);
  }
  return out;
}

/**
 * Download the page and its relative stylesheets into a fresh folder.
 * @param {{ repo: string, file: string }} c
 * @param {string} sha
 * @returns {Promise<string>} absolute path of the page
 */
async function fetchPage(c, sha) {
  if (!SHA.test(sha)) throw new Error(`bad sha ${sha}`);
  const dir = mkdtempSync(path.join(tmpdir(), 'sr-record-'));
  const file = safeRepoPath(c.file);
  const page = await download(c.repo, sha, file);
  const pageAbs = path.join(dir, ...file.split('/'));
  mkdirSync(path.dirname(pageAbs), { recursive: true });
  writeFileSync(pageAbs, page);
  for (const href of relativeStylesheets(page.toString('utf8'))) {
    const rel = href.startsWith('/') ? safeRepoPath(href) : safeRepoPath(path.posix.join(path.posix.dirname(file), href));
    try {
      const css = await download(c.repo, sha, rel);
      const abs = path.join(dir, ...rel.split('/'));
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, css);
    } catch (e) {
      console.error(`stylesheet skipped: ${rel} (${e instanceof Error ? e.message : String(e)})`);
    }
  }
  return pageAbs;
}

const args = parseArgs(process.argv.slice(2));
const records = JSON.parse(readFileSync(new URL('../../records/cases.json', import.meta.url), 'utf8'));
const wanted =
  args.cases.trim() === '' || args.cases.trim() === 'all'
    ? records.cases.map((/** @type {{ id: string }} */ c) => c.id)
    : args.cases.split(',').map((s) => s.trim()).filter(Boolean);
for (const id of wanted) if (!CASE_ID.test(id)) throw new Error(`bad case id ${id}`);
const selected = records.cases.filter((/** @type {{ id: string }} */ c) => wanted.includes(c.id));
const unknown = wanted.filter((id) => !selected.some((/** @type {{ id: string }} */ c) => c.id === id));
if (unknown.length > 0) throw new Error(`unknown case ids: ${unknown.join(', ')}`);

const source =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : null;

mkdirSync(args.out, { recursive: true });
const browser = await chromium.launch({ headless: false });
const browserName = `chromium ${browser.version()}`;
try {
  await nvda.start();
  for (const c of selected) {
    for (const version of /** @type {const} */ (['base', 'head'])) {
      const sha = version === 'base' ? c.base_sha : c.head_sha;
      const pageAbs = await fetchPage(c, sha);
      const tab = await browser.newPage();
      try {
        await tab.goto(pathToFileURL(pageAbs).href);
        await tab.bringToFront();
        await nvda.clearSpokenPhraseLog();
        await nvda.press('Control+Home');
        for (let i = 0; i < args.steps; i++) await nvda.next();
        const phrases = await nvda.spokenPhraseLog();
        const doc = {
          case: c.id,
          version,
          screenReader: 'nvda',
          screenReaderVersion: process.env.SR_VERSION || null,
          browser: browserName,
          date: new Date().toISOString(),
          steps: args.steps,
          phrases,
          source,
        };
        const out = path.join(args.out, `${c.id}.nvda.${version}.json`);
        writeFileSync(out, JSON.stringify(doc, null, 2) + '\n');
        console.log(`recorded ${out} phrases=${phrases.length}`);
      } finally {
        await tab.close();
      }
    }
  }
} finally {
  await nvda.stop().catch(() => {});
  await browser.close();
}
