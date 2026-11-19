import { applyEdits, elementAt, injectionPoint, makeRng, outputOffset, parseSource, parseTree, rangeOf, selectorOf } from './lib.js';

// Pure generation: component bodies in, files and manifest items out. No file
// system access. `bench/gen/index.js` reads and writes the files.

/**
 * @typedef {{ id: string, repo: string, path: string, commit_sha: string, license: string, attribution: string, sha256?: string, what?: string }} Component
 * @typedef {{ set: 'variants' | 'holdout', module: import('./lib.js').TypeModule }} TypeEntry
 * @typedef {{ id: string, set: string, component: string, type: string, variant: string, label: string, strategy: 'mutate' | 'inject',
 *   target: string, extra: string | null, file: string, original: string,
 *   source: { repo: string, path: string, commit_sha: string, license: string, attribution: string } }} Item
 */

/**
 * The comment that starts every derived file.
 * @param {Component} c
 * @param {string} type
 * @param {string} variant
 * @returns {string}
 */
export function headerComment(c, type, variant) {
  const safe = (/** @type {string} */ s) => s.replace(/--+/g, '-').replace(/>/g, '');
  return (
    `<!--\n${safe(c.attribution)}\nLicense: ${safe(c.license)}\nSource: ${safe(c.repo)}/${safe(c.path)} at commit ${safe(c.commit_sha)}\n` +
    `modified by the Hexorcist bench generator: ${type} ${variant}\n-->\n`
  );
}

/**
 * Build one variant of one component.
 * @param {Component} c
 * @param {string} text
 * @param {import('./lib.js').Source} src
 * @param {import('./lib.js').TypeModule} mod
 * @param {'possessed' | 'real'} variant
 * @param {number} seed
 * @returns {{ content: string, strategy: 'mutate' | 'inject', target: string, extra: string | null, ranges: [number, number][] }}
 */
function build(c, text, src, mod, variant, seed) {
  const rng = makeRng(`${seed}|${c.id}|${mod.id}`);
  const candidates = mod.candidates(src, variant, rng);
  /** @type {import('./lib.js').Plan} */
  let plan;
  /** @type {'mutate' | 'inject'} */
  let strategy = 'mutate';
  if (candidates.length > 0) {
    plan = mod.edits(src, rng.pick(candidates), variant, rng);
  } else {
    strategy = 'inject';
    const inj = mod.inject(variant, rng);
    const at = injectionPoint(src);
    const edit = { start: at, end: at, text: `\n${inj.html}\n` };
    plan = {
      edits: [edit],
      target: { at, edit, offset: 1 },
      ...(inj.extraOffset === undefined ? {} : { extra: { at, edit, offset: 1 + inj.extraOffset } }),
    };
  }
  const body = applyEdits(text, plan.edits);
  const tree = parseTree(body);
  const targetEl = elementAt(tree, outputOffset(plan.edits, plan.target));
  if (!targetEl) throw new Error(`${c.id} ${mod.id} ${variant}: target not found in the output`);
  const extraEl = plan.extra ? elementAt(tree, outputOffset(plan.edits, plan.extra)) : null;
  if (plan.extra && !extraEl) throw new Error(`${c.id} ${mod.id} ${variant}: extra element not found in the output`);
  return {
    content: headerComment(c, mod.id, variant) + body,
    strategy,
    target: selectorOf(tree, targetEl),
    extra: extraEl ? selectorOf(tree, extraEl) : null,
    ranges: [rangeOf(targetEl), ...(extraEl ? [rangeOf(extraEl)] : [])],
  };
}

/**
 * Generate every variant.
 * @param {{ components: { meta: Component, text: string }[], seed: number, types: TypeEntry[] }} options
 * @returns {{ files: Map<string, string>, items: Item[], ranges: Map<string, [number, number][]> }}
 */
export function generate({ components, seed, types }) {
  /** @type {Map<string, string>} */
  const files = new Map();
  /** @type {Map<string, [number, number][]>} */
  const ranges = new Map();
  /** @type {Item[]} */
  const items = [];
  for (const { meta, text } of components) {
    const original = `originals/${meta.id}.html`;
    files.set(original, text);
    const src = parseSource(text);
    for (const { set, module: mod } of types) {
      for (const variant of /** @type {const} */ (['possessed', 'real'])) {
        const r = build(meta, text, src, mod, variant, seed);
        const file = `${set === 'holdout' ? 'holdout' : 'variants'}/${meta.id}/${mod.id}.${variant}.html`;
        files.set(file, r.content);
        ranges.set(`${meta.id}.${mod.id}.${variant}`, r.ranges);
        items.push({
          id: `${meta.id}.${mod.id}.${variant}`,
          set,
          component: meta.id,
          type: mod.id,
          variant,
          label: variant,
          strategy: r.strategy,
          target: r.target,
          extra: r.extra,
          file,
          original,
          source: { repo: meta.repo, path: meta.path, commit_sha: meta.commit_sha, license: meta.license, attribution: meta.attribution },
        });
      }
    }
    src.dom.window.close();
  }
  return { files, items, ranges };
}
