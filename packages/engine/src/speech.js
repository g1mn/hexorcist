/**
 * Approximate spoken text: "<name>, <role>". Empty parts are left out.
 * This is not a recording of a real screen reader.
 * @param {string} name
 * @param {string} role
 * @returns {string}
 */
export function approximateSpeech(name, role) {
  return [name, role].filter((s) => s !== '').join(', ');
}

/**
 * Approximate spoken text for content that the screen reader skips: a locale
 * key and its placeholders. Links first, then other controls, then text.
 * @param {{ links: number, controls: number, text: string }} skipped
 * @returns {{ key: string, params: Record<string, string> }}
 */
export function skippedSpeech({ links, controls, text }) {
  if (links > 0) return { key: 'readerSkippedLinks', params: { count: String(links) } };
  if (controls > 0) return { key: 'readerSkippedControls', params: { count: String(controls) } };
  const short = text.length > 60 ? `${text.slice(0, 59)}…` : text;
  return { key: 'readerSkippedText', params: { text: short } };
}
