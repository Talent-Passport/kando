// Mirrors Python's string.Template, which the backend uses to fill prompts:
// `$name` and `${name}` are variables, `$$` is an escaped dollar sign.
const PLACEHOLDER_PATTERN =
  /\$(?:(\$)|([_a-z][_a-z0-9]*)|\{([_a-z][_a-z0-9]*)\})/gi;

/**
 * Variable names the backend would fill in `text`.
 * @param {string} text
 * @returns {Set<string>}
 */
export function findPlaceholders(text) {
  const names = new Set();
  for (const match of text.matchAll(PLACEHOLDER_PATTERN)) {
    const name = match[2] || match[3];
    if (name) names.add(name);
  }
  return names;
}

/**
 * Compares the variables in `text` with the ones the code fills in.
 * @param {string} text
 * @param {string[]} expected - variables the code passes for this prompt
 * @returns {{ present: string[], missing: string[], unknown: string[] }}
 *   `unknown` variables are sent to the AI literally, as `$name`.
 */
export function checkPlaceholders(text, expected) {
  const found = findPlaceholders(text);
  return {
    present: expected.filter((name) => found.has(name)),
    missing: expected.filter((name) => !found.has(name)),
    unknown: [...found].filter((name) => !expected.includes(name)).sort(),
  };
}
