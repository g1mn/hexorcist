// The judge page. Plain ESM, no framework, no build step.
// Everything the page needs comes from its own files: records/cases.json and
// web/i18n/<lang>.json. Pasted HTML is parsed in the browser and goes nowhere.
import { isKnownLang, resolveLang, createTranslator } from '../packages/engine/src/i18n.js';
import { MAX_HTML, judgePair, diffWords, needsSpace, buildReport, formatPrComment } from '../packages/engine/src/browser.js';
import { buildReaderModel } from './reader-view.js';

/** The hx-001-like fragment: the real navigation, then the possessed one. */
export const EXAMPLE_BEFORE = '<nav><ul><li><a href="#a">A</a></li></ul></nav>';
export const EXAMPLE_AFTER = '<nav><ul aria-hidden="true"><li><a href="#a" tabindex="-1">A</a></li></ul></nav>';

const SVG_NS = 'http://www.w3.org/2000/svg';
const THEME_KEY = 'hexorcist-theme';

/**
 * @typedef {object} Env
 * @property {Document} document
 * @property {Window & typeof globalThis} window
 * @property {(name: string) => Promise<any>} load loads a file of the page: "records/cases.json" or "i18n/<lang>.json"
 * @property {{ getItem(k: string): string | null, setItem(k: string, v: string): void } | null} [storage]
 */

/**
 * Default loader: `fetch` of a file next to the page. The only network use.
 * @param {string} name
 * @returns {Promise<any>}
 */
export async function fetchOwnFile(name) {
  const url = name.startsWith('records/') ? new URL(`../${name}`, import.meta.url) : new URL(`./${name}`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.json();
}

/**
 * Normalize a pull request address for comparison: host and path, no scheme, query, fragment or trailing slash.
 * @param {string} address
 * @returns {string}
 */
export function normalizeAddress(address) {
  const s = address.trim();
  try {
    const u = new URL(s);
    return `${u.host}${u.pathname}`.toLowerCase().replace(/\/+$/, '');
  } catch {
    return s.toLowerCase().replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  }
}

/**
 * Byte size of a string when TextEncoder exists, else its length.
 * @param {string} s
 * @returns {number}
 */
function sizeOf(s) {
  return typeof TextEncoder === 'undefined' ? s.length : new TextEncoder().encode(s).length;
}

/**
 * @param {Env} env
 */
export function createApp(env) {
  const { document: doc, window: win } = env;
  /** @type {(id: string) => any} */
  const $ = (id) => doc.getElementById(id);

  /** @type {Record<string, string>} */
  let en = {};
  /** @type {Record<string, string>} */
  let dict = {};
  let lang = 'en';
  /** @type {Record<string, Record<string, string>>} */
  const cache = {};
  /** @type {any[]} */
  let cases = [];
  /** @type {any} */
  let current = null;
  /** @type {{ before: string, after: string } | null} */
  let lastJudged = null;
  /** @type {ReturnType<typeof judgePair> | null} */
  let lastResult = null;
  /** @type {import('./reader-view.js').ReaderModel | null} */
  let readerModel = null;
  /** @type {number | null} */
  let activeId = null;

  /**
   * @param {string} key
   * @param {Record<string, string | number>} [params]
   * @returns {string}
   */
  const t = (key, params = {}) =>
    (dict[key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));

  /**
   * Localized text with the values in `white-space: nowrap` spans (numbers, dates) or as given nodes.
   * @param {string} key
   * @param {Record<string, string | number | Node>} [params]
   * @returns {DocumentFragment}
   */
  const rich = (key, params = {}) => {
    const frag = doc.createDocumentFragment();
    const template = dict[key] ?? en[key] ?? key;
    for (const part of template.split(/(\{\w+\})/)) {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m || !(m[1] in params)) {
        if (part) frag.append(part);
        continue;
      }
      const v = params[m[1]];
      if (typeof v === 'object') frag.append(v);
      else frag.append(el('span', { class: 'nowrap' }, String(v)));
    }
    return frag;
  };

  /**
   * @param {string} tag
   * @param {Record<string, string>} [attrs]
   * @param {...(string | Node | null)} kids
   * @returns {HTMLElement}
   */
  function el(tag, attrs = {}, ...kids) {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    for (const k of kids) if (k !== null) e.append(k);
    return e;
  }

  /**
   * Inline SVG mark. Always paired with a word, so it is hidden from assistive technology.
   * @param {'possessed' | 'clean'} kind
   * @returns {SVGElement}
   */
  function mark(kind) {
    const svg = doc.createElementNS(SVG_NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 16 16', width: '1em', height: '1em', 'aria-hidden': 'true', focusable: 'false', class: 'mark' })) {
      svg.setAttribute(k, v);
    }
    if (kind === 'possessed') {
      const p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', 'M8 1c.5 2.6 4.5 4.2 4.5 8A4.5 4.5 0 0 1 8 14.5 4.5 4.5 0 0 1 3.5 9c0-1.7.9-2.7 1.6-3.6C5.2 6.6 6 7 6.5 7 6.8 4.8 7.2 3 8 1Z');
      p.setAttribute('fill', 'currentColor');
      svg.append(p);
    } else {
      const c = doc.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', '8');
      c.setAttribute('cy', '8');
      c.setAttribute('r', '6.5');
      c.setAttribute('fill', 'none');
      c.setAttribute('stroke', 'currentColor');
      c.setAttribute('stroke-width', '1.5');
      const p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', 'M5 8.2 7.2 10.4 11 6');
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', '1.5');
      svg.append(c, p);
    }
    return svg;
  }

  /**
   * @param {'possessed' | 'clean'} kind
   * @returns {HTMLElement}
   */
  function verdict(kind) {
    return el('span', { class: `verdict ${kind}` }, mark(kind), t(kind));
  }

  /**
   * Two equal columns that line up row by row.
   * @param {{ checker: (Node | null)[], reader: (Node | null)[] }} cols
   * @returns {HTMLElement}
   */
  function views({ checker, reader }) {
    const n = Math.max(checker.length, reader.length);
    /**
     * @param {string} heading
     * @param {(Node | null)[]} cells
     */
    const col = (heading, cells) => {
      const c = el('div', { class: 'views-col' }, el('h3', {}, heading));
      c.style.setProperty('--rows', String(n + 1));
      for (let i = 0; i < n; i++) c.append(cells[i] ?? el('div'));
      return c;
    };
    return el('div', { class: 'views' }, col(t('headingChecker'), checker), col(t('headingReader'), reader));
  }

  /**
   * @param {...(string | Node | null)} kids
   * @returns {HTMLElement}
   */
  const cell = (...kids) => el('div', { class: 'cell' }, ...kids);

  /** @param {string} iso */
  function formatDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
      return d.toLocaleDateString(lang, { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
      return iso.slice(0, 10);
    }
  }

  /** @param {string} text */
  function say(text) {
    const live = $('live');
    live.textContent = '';
    live.textContent = text;
  }

  // ---------------------------------------------------------------- case

  /** @param {any} c */
  function renderCase(c) {
    const view = $('case-view');
    view.replaceChildren();
    const ck = c.checker;
    const ar = c.approx_reading;
    const problems = ck.changed_violations + ck.changed_needs_review;
    const same = ar.changed_region_items_before === ar.changed_region_items_after && typeof ar.names_changed === 'number';
    const line = same
      ? rich('resultLineSame', { problems, before: ar.changed_region_items_before, names: ar.names_changed })
      : rich('resultLine', { problems, before: ar.changed_region_items_before, after: ar.changed_region_items_after });
    const stats = el(
      'div',
      { class: 'stats' },
      el('div', { class: 'stat' }, el('p', { class: 'num' }, el('span', { class: 'nowrap' }, String(ck.changed_violations))), el('p', { class: 'label' }, t('statViolations'))),
      el(
        'div',
        { class: 'stat' },
        el('p', { class: 'num' }, rich('statReadingValue', { before: ar.changed_region_items_before, after: ar.changed_region_items_after })),
        el('p', { class: 'label' }, t('statReading')),
      ),
    );
    const prNumber = String(c.pr).split('/').filter(Boolean).pop();
    const meta = el(
      'div',
      { class: 'meta' },
      el('p', {}, `${t('cardPr')}: `, el('a', { href: c.pr, rel: 'noopener' }, `${c.repo} #${prNumber}`)),
      el('p', {}, `${t('cardFile')}: `, fileAndLines(c)),
      el('p', {}, `${t('cardPattern')}: `, el('span', { class: 'pattern', lang: 'en' }, c.pattern)),
      el('p', {}, rich('cardMeasured', { date: formatDate(ck.measured_at) })),
    );

    /** @type {Node[]} */
    const checker = [];
    const clean = ck.changed_violations === 0 && ck.changed_needs_review === 0;
    checker.push(
      cell(
        clean ? verdict('clean') : null,
        el('p', {}, rich('checkerChanged', { violations: ck.changed_violations, review: ck.changed_needs_review, elements: ck.changed_elements })),
      ),
    );
    if (ck.changed_experimental_violations > 0) {
      checker.push(
        cell(
          el('p', {}, rich('checkerExperimental', { count: ck.changed_experimental_violations, ids: el('code', {}, (ck.changed_experimental_ids ?? []).join(', ')) })),
        ),
      );
    }
    const ids = (/** @type {string[]} */ list) => (list.length ? el('code', {}, list.join(', ')) : t('none'));
    checker.push(
      cell(
        el(
          'p',
          {},
          rich('checkerPage', {
            vRules: ck.page_violations.rules,
            vNodes: ck.page_violations.nodes,
            vIds: ids(ck.page_violations.ids),
            rRules: ck.page_needs_review.rules,
            rNodes: ck.page_needs_review.nodes,
            rIds: ids(ck.page_needs_review.ids),
          }),
        ),
      ),
    );
    /** @type {Node[]} */
    const reader = [];
    reader.push(
      cell(
        c.expected_rules.length > 0 ? verdict('possessed') : null,
        el('p', {}, rich('readerCount', { before: ar.changed_region_items_before, after: ar.changed_region_items_after })),
        c.expected_rules.length > 0 ? el('p', {}, ...c.expected_rules.flatMap((/** @type {string} */ r, /** @type {number} */ i) => (i ? [', ', el('code', {}, r)] : [el('code', {}, r)]))) : null,
      ),
    );
    if (typeof ar.names_changed === 'number') reader.push(cell(el('p', {}, rich('readerNames', { count: ar.names_changed }))));

    view.append(
      el('p', { class: 'result-line' }, line),
      ck.changed_experimental_violations > 0 ? el('p', { class: 'result-note' }, t('resultDefaultNote')) : null,
      stats,
      meta,
      views({ checker, reader }),
      c.real_reading === null ? el('p', { class: 'notice' }, t('noRealReading')) : null,
    );
    view.classList.remove('enter');
    void view.offsetWidth;
    view.classList.add('enter');
  }

  /** @param {any} c */
  function fileAndLines(c) {
    const span = el('span', {});
    const code = el('code', {}, c.file);
    const text = t('cardFileLines', { file: '\u0000', from: c.lines[0], to: c.lines[1] });
    const [pre, post] = text.split('\u0000');
    span.append(pre, code, el('span', { class: 'nowrap' }, post));
    return span;
  }

  /**
   * @param {string} id
   * @param {boolean} [announce]
   */
  function showCase(id, announce = true) {
    const c = cases.find((x) => x.id === id);
    if (!c) return;
    current = c;
    $('case-select').value = c.id;
    $('pr-message').hidden = true;
    renderCase(c);
    if (announce) say(t('liveCase', { id: c.id }));
  }

  function renderCaseOptions() {
    const select = $('case-select');
    const value = current ? current.id : (cases[0]?.id ?? '');
    select.replaceChildren(...cases.map((c) => el('option', { value: c.id }, t('caseOption', { id: c.id, repo: c.repo }))));
    select.value = value;
  }

  async function loadCases() {
    const view = $('case-view');
    view.replaceChildren(el('p', { class: 'notice' }, t('loading')));
    try {
      const data = await env.load('records/cases.json');
      cases = data.cases;
      if (!Array.isArray(cases) || cases.length === 0) throw new Error('no cases');
    } catch {
      const retry = el('button', { type: 'button', class: 'secondary' }, t('retry'));
      retry.addEventListener('click', () => void loadCases());
      view.replaceChildren(el('div', { class: 'notice error' }, el('p', {}, t('errRecords')), retry));
      say(t('errRecords'));
      return;
    }
    renderCaseOptions();
    showCase(current ? current.id : cases[0].id, false);
  }

  /** @param {string} address */
  function openAddress(address) {
    const msg = $('pr-message');
    if (address.trim() === '') {
      msg.textContent = t('prEmpty');
      msg.hidden = false;
      return;
    }
    const wanted = normalizeAddress(address);
    const hit = cases.find((c) => normalizeAddress(c.pr) === wanted);
    if (hit) {
      showCase(hit.id);
      return;
    }
    msg.textContent = t('prNotInVersion');
    msg.hidden = false;
    say(t('prNotInVersion'));
  }

  // ---------------------------------------------------------------- paste

  function updateEmptyState() {
    const empty = $('html-before').value.trim() === '' && $('html-after').value.trim() === '';
    $('empty-state').hidden = !empty;
  }

  /** @param {string} text */
  function showPasteError(text) {
    $('paste-error-text').textContent = text;
    $('paste-error').hidden = false;
    say(text);
  }

  /** @param {{ before: string, after: string }} input */
  function judge(input) {
    $('paste-error').hidden = true;
    const { before, after } = input;
    if (before.trim() === '' || after.trim() === '') return showPasteError(t('errNothing'));
    if (sizeOf(before) > MAX_HTML || sizeOf(after) > MAX_HTML) return showPasteError(t('errTooLarge'));
    /** @type {ReturnType<typeof judgePair>} */
    let result;
    try {
      result = judgePair(before, after, { lang, Parser: /** @type {any} */ (env.window).DOMParser });
    } catch (e) {
      return showPasteError(t('errJudge', { message: e instanceof Error ? e.message : String(e) }));
    }
    lastJudged = input;
    lastResult = result;
    renderResults(result);
    renderReader();
    $('results-heading').focus();
    say(t('summaryLine', result.summary));
  }

  /** Render the last judged input again, for example after a language change. No focus move. */
  function rerender() {
    if (!lastJudged) return;
    try {
      lastResult = judgePair(lastJudged.before, lastJudged.after, { lang, Parser: /** @type {any} */ (env.window).DOMParser });
      renderResults(lastResult);
      renderReader();
    } catch {
      /* the previous result stays */
    }
  }

  // ---------------------------------------------------------------- reader view

  /**
   * The reader view could not be shown: switch it off and show the error state.
   * @param {string} text
   */
  function readerFailed(text) {
    $('reader-toggle').checked = false;
    readerModel = null;
    $('reader-view').replaceChildren();
    $('reader-view').hidden = true;
    showPasteError(text);
  }

  /**
   * @param {number | null} id element to outline, null for none
   * @param {boolean} [scroll] also scroll the frame to the element
   */
  function setActive(id, scroll = false) {
    if (!readerModel || (id === activeId && !scroll)) return;
    activeId = id;
    const frame = $('reader-view').querySelector('iframe');
    if (frame) frame.setAttribute('srcdoc', readerModel.render(id, scroll));
  }

  /** Build or clear the reader view of the after version, as the toggle says. */
  function renderReader() {
    const box = $('reader-view');
    readerModel = null;
    activeId = null;
    if (!$('reader-toggle').checked || !lastJudged || !lastResult) {
      box.replaceChildren();
      box.hidden = true;
      return;
    }
    if (sizeOf(lastJudged.after) > MAX_HTML) return readerFailed(t('errTooLarge'));
    /** @type {import('./reader-view.js').ReaderModel} */
    let model;
    /** @type {HTMLElement} */
    let frame;
    try {
      model = buildReaderModel(lastJudged.after, lastResult.after.findings, { Parser: /** @type {any} */ (env.window).DOMParser, t });
      // Empty `sandbox`: no scripts, no forms, no same origin. The page never reads or runs anything in the frame.
      frame = el('iframe', { class: 'reader-frame', sandbox: '', title: t('readerFrameTitle'), referrerpolicy: 'no-referrer' });
      frame.setAttribute('srcdoc', model.render(null));
    } catch {
      return readerFailed(t('errReaderView'));
    }
    readerModel = model;
    let focused = /** @type {number | null} */ (null);
    /** @param {HTMLElement} item @param {number | null} id */
    const wire = (item, id) => {
      item.setAttribute('tabindex', '0');
      item.addEventListener('focus', () => {
        focused = id;
        setActive(id);
      });
      item.addEventListener('blur', () => {
        focused = null;
        setActive(null);
      });
      item.addEventListener('mouseenter', () => setActive(id));
      item.addEventListener('mouseleave', () => setActive(focused));
      item.addEventListener('keydown', (/** @type {Event} */ e) => {
        if (/** @type {KeyboardEvent} */ (e).key === 'Enter' && id !== null) {
          e.preventDefault();
          setActive(id, true);
        }
      });
      return item;
    };
    const rows = el('ul', { class: 'speech reader-rows' });
    if (model.rows.length === 0) rows.append(el('li', {}, t('speechEmpty')));
    for (const r of model.rows) rows.append(wire(el('li', { class: 'reader-row' }, r.line), r.id));
    const marks = el('ul', { class: 'speech reader-marks' });
    if (model.marks.length === 0) marks.append(el('li', {}, t('readerNoMarks')));
    for (const m of model.marks) {
      marks.append(wire(el('li', { class: `reader-mark ${m.kind}` }, el('code', {}, m.selector), ` ${m.label}`), m.id));
    }
    box.replaceChildren(
      el(
        'div',
        { class: 'reader-grid' },
        frame,
        el('div', { class: 'reader-side' }, el('h3', {}, t('speechAfterHeading')), el('p', { class: 'hint' }, t('readerKeyboardHint')), rows, el('h3', {}, t('readerMarksHeading')), marks),
      ),
    );
    box.hidden = false;
  }

  // ---------------------------------------------------------------- export

  /** @returns {ReturnType<typeof buildReport> | null} the report of `check --json` for the after version */
  function currentReport() {
    if (!lastResult) return null;
    return buildReport([{ file: 'after.html', findings: lastResult.after.findings.map(({ fix: _fix, ...finding }) => finding) }]);
  }

  /** @param {string} text */
  function exportStatus(text) {
    const p = $('export-status');
    p.textContent = text;
    p.hidden = text === '';
    if (text) say(text);
  }

  async function copyPrComment() {
    const report = currentReport();
    if (!report) return;
    const markdown = formatPrComment(report, createTranslator(lang));
    try {
      await win.navigator.clipboard.writeText(markdown);
      $('pr-comment-box').hidden = true;
      exportStatus(t('copied'));
    } catch {
      const area = $('pr-comment-text');
      area.value = markdown;
      $('pr-comment-box').hidden = false;
      area.focus();
      area.select();
      exportStatus(t('copyFallback'));
    }
  }

  function downloadJson() {
    const report = currentReport();
    if (!report) return;
    const json = JSON.stringify(report, null, 2) + '\n';
    /** @type {string | null} */
    let blobUrl = null;
    try {
      blobUrl = win.URL.createObjectURL(new win.Blob([json], { type: 'application/json' }));
    } catch {
      blobUrl = null;
    }
    const link = el('a', { download: 'hexorcist-report.json', href: blobUrl ?? `data:application/json;charset=utf-8,${encodeURIComponent(json)}` });
    doc.body.append(link);
    link.click();
    link.remove();
    if (blobUrl) win.URL.revokeObjectURL(blobUrl);
  }

  /** @param {ReturnType<typeof judgePair>} result */
  function renderResults(result) {
    const body = $('results-body');
    const wrap = el('div', { class: 'enter results-wrap' });
    wrap.append(el('p', { class: 'summary' }, rich('summaryLine', result.summary)));
    const possessed = result.after.findings.filter((f) => f.verdict === 'possessed');
    if (possessed.length === 0) {
      wrap.append(el('div', { class: 'notice' }, verdict('clean'), el('p', {}, t('noFindings'))));
    }
    for (const f of possessed) {
      wrap.append(
        el(
          'div',
          { class: 'finding' },
          el('p', {}, verdict('possessed'), ' ', el('code', {}, f.rule), ` WCAG ${f.wcag} `, el('code', {}, f.selector)),
          el('p', {}, f.message),
          views({
            checker: [cell(el('p', {}, f.checkerSees))],
            reader: [cell(el('p', {}, el('span', { class: 'tag' }, t('approximate')), ' ', f.readerSays))],
          }),
          f.visibleText ? el('p', {}, `${t('findingVisible')}: "${f.visibleText}"`) : null,
          el('p', { class: 'fix' }, el('strong', {}, `${t('findingFix')}: `), f.fix ?? ''),
        ),
      );
    }
    /**
     * Words of one line with the changed ones in `<del>` (removed) or `<ins>` (added). Each element
     * starts with a visually hidden word, so the meaning does not depend on color or strike-through.
     * @param {string} line
     * @param {string} other the line on the other side of the change
     * @param {'removed' | 'added'} kind
     * @returns {Node[]}
     */
    const wordNodes = (line, other, kind) => {
      const words = (kind === 'removed' ? diffWords(line, other) : diffWords(other, line)).filter((w) => w.type === 'same' || w.type === kind);
      /** @type {Node[]} */
      const nodes = [];
      /** @type {{ type: string, words: string[] }[]} */
      const groups = [];
      for (const w of words) {
        const last = groups[groups.length - 1];
        if (last && last.type === w.type) last.words.push(w.word);
        else groups.push({ type: w.type, words: [w.word] });
      }
      /** @type {string} */
      let prev = '';
      for (const g of groups) {
        const text = g.words.reduce((acc, w, i) => acc + (i > 0 && needsSpace(g.words[i - 1], w) ? ' ' : '') + w, '');
        if (prev && needsSpace(prev, g.words[0])) nodes.push(doc.createTextNode(' '));
        if (g.type === 'same') nodes.push(doc.createTextNode(text));
        else nodes.push(el(kind === 'removed' ? 'del' : 'ins', {}, el('span', { class: 'visually-hidden' }, `${t(kind === 'removed' ? 'tagRemoved' : 'tagAdded')}: `), text));
        prev = g.words[g.words.length - 1];
      }
      return nodes;
    };
    // A removed line and the added line that replaces it (same position in a run of changes) are compared word by word.
    /** @type {Map<number, string>} */
    const partner = new Map();
    for (let i = 0; i < result.diff.length; ) {
      if (result.diff[i].type === 'same') {
        i++;
        continue;
      }
      let end = i;
      while (end < result.diff.length && result.diff[end].type !== 'same') end++;
      const run = Array.from({ length: end - i }, (_, k) => i + k);
      const gone = run.filter((k) => result.diff[k].type === 'removed');
      const came = run.filter((k) => result.diff[k].type === 'added');
      for (let k = 0; k < Math.min(gone.length, came.length); k++) {
        partner.set(gone[k], result.diff[came[k]].line);
        partner.set(came[k], result.diff[gone[k]].line);
      }
      i = end;
    }
    /**
     * @param {string} heading
     * @param {'removed' | 'added'} skip tag shown on this side
     */
    const list = (heading, skip) => {
      const kept = result.diff.map((d, index) => ({ d, index })).filter(({ d }) => d.type === 'same' || d.type === skip);
      const ul = el('ul', { class: 'speech' });
      if (kept.length === 0) ul.append(el('li', {}, t('speechEmpty')));
      for (const { d, index } of kept) {
        const other = partner.get(index);
        ul.append(
          el(
            'li',
            d.type === 'same' ? {} : { class: d.type },
            d.type === 'same' ? null : el('span', { class: 'tag' }, t(d.type === 'added' ? 'tagAdded' : 'tagRemoved')),
            el('span', { class: 'line' }, ...(d.type === 'same' || other === undefined ? [d.line] : wordNodes(d.line, other, d.type))),
          ),
        );
      }
      return el('div', {}, el('h3', {}, heading), ul);
    };
    wrap.append(el('div', { class: 'speech-grid' }, list(t('speechBeforeHeading'), 'removed'), list(t('speechAfterHeading'), 'added')));
    body.replaceChildren(wrap);
    $('results').hidden = false;
  }

  // ---------------------------------------------------------------- language and theme

  /** @param {string} code */
  async function dictionary(code) {
    if (!cache[code]) {
      try {
        cache[code] = await env.load(`i18n/${code}.json`);
      } catch {
        cache[code] = {};
      }
    }
    return cache[code];
  }

  /** @returns {string} */
  function chooseLang() {
    const param = new URLSearchParams(win.location.search).get('lang');
    if (param !== null) return isKnownLang(param) ? resolveLang(param) : 'en';
    const prefs = win.navigator.languages?.length ? win.navigator.languages : [win.navigator.language];
    for (const p of prefs) if (p && isKnownLang(p)) return resolveLang(p);
    return 'en';
  }

  function applyStatic() {
    doc.documentElement.setAttribute('lang', lang);
    doc.title = t('pageTitle');
    for (const node of Array.from(doc.querySelectorAll('[data-i18n]'))) {
      node.textContent = t(/** @type {string} */ (node.getAttribute('data-i18n')));
    }
    $('lang-select').value = lang;
  }

  /** @param {string} code */
  async function setLang(code) {
    const next = resolveLang(code);
    const table = await dictionary(next);
    lang = next;
    dict = table;
    applyStatic();
    renderCaseOptions();
    if (current) renderCase(current);
    if (lastJudged) rerender();
    try {
      const url = new URL(win.location.href);
      url.searchParams.set('lang', lang);
      win.history.replaceState(null, '', url);
    } catch {
      /* the address stays as it is */
    }
  }

  /** @param {'dark' | 'light'} theme */
  function applyTheme(theme) {
    doc.documentElement.setAttribute('data-theme', theme);
    $('theme-toggle').setAttribute('aria-pressed', String(theme === 'light'));
  }

  function toggleTheme() {
    const next = doc.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try {
      env.storage?.setItem(THEME_KEY, next);
    } catch {
      /* storage is optional */
    }
  }

  async function init() {
    let stored = null;
    try {
      stored = env.storage ? env.storage.getItem(THEME_KEY) : null;
    } catch {
      stored = null;
    }
    applyTheme(stored === 'light' ? 'light' : 'dark');
    en = await dictionary('en');
    dict = en;
    $('theme-toggle').addEventListener('click', toggleTheme);
    $('lang-select').addEventListener('change', (/** @type {Event} */ e) => void setLang(/** @type {HTMLSelectElement} */ (e.target).value));
    $('case-select').addEventListener('change', (/** @type {Event} */ e) => showCase(/** @type {HTMLSelectElement} */ (e.target).value));
    $('pr-form').addEventListener('submit', (/** @type {Event} */ e) => {
      e.preventDefault();
      openAddress($('pr-input').value);
    });
    $('html-before').addEventListener('input', updateEmptyState);
    $('reader-toggle').addEventListener('change', renderReader);
    $('copy-pr').addEventListener('click', () => void copyPrComment());
    $('download-json').addEventListener('click', downloadJson);
    $('html-after').addEventListener('input', updateEmptyState);
    $('fill-example').addEventListener('click', () => {
      $('html-before').value = EXAMPLE_BEFORE;
      $('html-after').value = EXAMPLE_AFTER;
      updateEmptyState();
    });
    $('judge').addEventListener('click', () => judge({ before: $('html-before').value, after: $('html-after').value }));
    $('paste-retry').addEventListener('click', () => {
      $('paste-error').hidden = true;
      $('html-before').focus();
    });
    await setLang(chooseLang());
    updateEmptyState();
    await loadCases();
  }

  return { init, setLang, showCase, judge, t };
}

// In a browser the page starts itself. Tests set the flag and call createApp.
if (typeof document !== 'undefined' && !(/** @type {any} */ (globalThis).__HEXORCIST_TEST__)) {
  let storage = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  void createApp({ document, window, load: fetchOwnFile, storage }).init();
}
