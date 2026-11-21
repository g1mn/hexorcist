// Report helpers shared by the CLI and the judge page. Pure: no DOM, no
// `node:` module. The spoken text in a report is approximate.

export const VERSION = '0.1.0';

/**
 * `label-in-name` → `fixLabelInName`.
 * @param {string} id
 * @returns {string}
 */
export function fixKey(id) {
  return 'fix' + id.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
}

/**
 * Build the JSON report of `check --json`.
 * @param {{ file: string, findings: import('./runner.js').Finding[] }[]} files
 */
export function buildReport(files) {
  const findings = files.reduce((n, f) => n + f.findings.length, 0);
  const possessed = files.reduce((n, f) => n + f.findings.filter((x) => x.verdict === 'possessed').length, 0);
  return {
    tool: 'hexorcist',
    version: VERSION,
    approximate: /** @type {true} */ (true),
    files,
    summary: { files: files.length, findings, possessed },
  };
}

/**
 * One line of Markdown text: line breaks become spaces.
 * @param {string} s
 * @returns {string}
 */
function oneLine(s) {
  return s.replace(/\s*\n\s*/g, ' ').trim();
}

/**
 * Inline code span that survives backticks in the text.
 * @param {string} s
 * @returns {string}
 */
function code(s) {
  const text = oneLine(s);
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((m) => m.length));
  const fence = '`'.repeat(longest + 1);
  return longest > 0 ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
}

/**
 * Markdown block for a pull request comment: the summary line, one section
 * per possessed finding with both views (the reader view labelled
 * approximate) and the fix hint, and the closing line.
 * @param {ReturnType<typeof buildReport>} report
 * @param {(key: string, params?: Record<string, string | number>) => string} t
 * @returns {string}
 */
export function formatPrComment(report, t) {
  /** @type {string[]} */
  const out = [`### ${t('prCommentTitle')}`, '', t('summary', report.summary), ''];
  let any = false;
  for (const f of report.files) {
    for (const x of f.findings) {
      if (x.verdict !== 'possessed') continue;
      any = true;
      out.push(`#### ${code(x.rule)} (WCAG ${x.wcag}): ${code(f.file)} ${code(x.selector)}`, '', oneLine(x.message), '');
      if (x.visibleText) out.push(`- ${t('visibleText')}: ${code(x.visibleText)}`);
      out.push(`- **${t('prCheckerHeading')}:** ${oneLine(x.checkerSees)}`);
      out.push(`- **${t('prReaderHeading')}:** ${oneLine(x.readerSays)}`);
      out.push(`- **${t('prFixHeading')}:** ${oneLine(t(fixKey(x.rule)))}`, '');
    }
  }
  if (!any) out.push(t('nothingPossessed'), '');
  out.push(`_${t('prFooter')}_`);
  return out.join('\n') + '\n';
}
