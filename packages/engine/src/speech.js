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
