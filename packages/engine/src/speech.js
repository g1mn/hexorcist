/**
 * Approximate spoken text: "<name>, <role>". This is not a recording of a
 * real screen reader.
 * @param {string} name
 * @param {string} role
 * @returns {string}
 */
export function approximateSpeech(name, role) {
  return role ? `${name}, ${role}` : name;
}
