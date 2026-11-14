// CI-only. Opens fixtures/smoke.html in a browser, moves through the page with
// the screen reader's "next" command and saves the spoken phrase log as JSON.
// Usage: node smoke.js <nvda|voiceover> [outFile]
// Do not run this locally: it needs a real screen reader on the machine.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { nvda, voiceOver } from '@guidepup/guidepup';

const STEPS = 8;
const which = process.argv[2];
const outFile = process.argv[3] ?? `sr-smoke-${which}.json`;

if (which !== 'nvda' && which !== 'voiceover') {
  console.error('usage: node smoke.js <nvda|voiceover> [outFile]');
  process.exit(2);
}

const sr = which === 'nvda' ? nvda : voiceOver;
const page = pathToFileURL(path.resolve(import.meta.dirname, '../../fixtures/smoke.html')).href;

const browser = await chromium.launch({ headless: false });
try {
  const tab = await browser.newPage();
  await tab.goto(page);
  await sr.start();
  for (let i = 0; i < STEPS; i++) {
    await sr.next();
  }
  const log = await sr.spokenPhraseLog();
  writeFileSync(outFile, JSON.stringify({ screenReader: which, steps: STEPS, spokenPhraseLog: log }, null, 2));
} finally {
  await sr.stop().catch(() => {});
  await browser.close();
}
