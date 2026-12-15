/**
 * What readers see describes the system as it is (apps/docs/content/AGENTS.md "Content rules"):
 * the guidance pages and the spec prose the site shows (summary, description, rules, statements).
 * The history of the tokens (where they were imported from, what an export changed, what a value
 * was before) belongs to the specs' decisions[] and changelog, their provenance to
 * agents/token-sources.md.
 * The token descriptions too: the tokens are the source of truth, and their $description reaches
 * the site and the Figma, Penpot and Tokens Studio exports, so it never names Figma either.
 * Pure: checkCurrentState(markdown) lists the lines that tell that history, checkSpecProse(spec)
 * the strings of a spec that do, outside its decisions[] and changelog, and
 * checkTokenDescriptions(tree) the $description of a token file that do or that name Figma.
 */

/** Each phrase that tells the history of the tokens, with why it does not belong in the docs. */
export const HISTORY_PHRASES = [
  { pattern: /\bFigma library\b/i, reason: 'names the Figma library the tokens were imported from' },
  { pattern: /\bPOC\s?\d\b/i, reason: 'names a Figma export' },
  { pattern: /\b(?:its|an?|the)\s+(?:[\w']+\s+){0,3}(?:export|import)\s+of\s+\d{4}-\d{2}-\d{2}\b/i, reason: 'dates an export or an import' },
  { pattern: /\bsince\s+(?:its|the)\s+(?:[\w']+\s+){0,4}(?:export|import)\b/i, reason: 'tells what changed since an export or an import' },
  { pattern: /\brecreated from\b/i, reason: 'tells where the tokens were recreated from' },
  { pattern: /\bwas\s+\d+(?:\.\d+)?:1\b/i, reason: 'gives a ratio a value had before' },
];

/** What a token description never says, on top of HISTORY_PHRASES. */
export const TOKEN_PHRASES = [
  { pattern: /\bFigma\b/i, reason: 'names Figma, which the tokens are the source of' },
];

/** The keys of a spec that hold its history, which the check skips. */
export const HISTORY_KEYS = ['decisions', 'changelog'];

const findPhrases = (text, phrases = HISTORY_PHRASES) => phrases.flatMap(({ pattern, reason }) => {
  const match = text.match(pattern);
  return match ? [`"${match[0]}" ${reason}: describe the current state, the history goes to the spec's decisions[]`] : [];
});

/** Problems ({ line, message }) for every line of `markdown` that tells the history of the tokens. */
export function checkCurrentState(markdown) {
  const problems = [];
  markdown.split('\n').forEach((text, i) => {
    for (const message of findPhrases(text)) problems.push({ line: i + 1, message });
  });
  return problems;
}

/** Problems ({ pointer, message }) for every string of `spec`, outside HISTORY_KEYS, that tells the history of the tokens. */
export function checkSpecProse(spec) {
  const problems = [];
  const walk = (value, pointer) => {
    if (typeof value === 'string') for (const message of findPhrases(value)) problems.push({ pointer, message });
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${pointer}/${i}`));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) if (!(pointer === '' && HISTORY_KEYS.includes(k))) walk(v, `${pointer}/${k}`);
    }
  };
  walk(spec, '');
  return problems;
}

/** Problems ({ pointer, message }) for every $description of a token file (`tree`) that tells the history of the tokens or names Figma. */
export function checkTokenDescriptions(tree) {
  const problems = [];
  const walk = (node, pointer) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.$description === 'string') {
      for (const message of findPhrases(node.$description, [...HISTORY_PHRASES, ...TOKEN_PHRASES])) problems.push({ pointer: pointer || '/', message: message.replace("the history goes to the spec's decisions[]", 'say what the token is') });
    }
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) walk(v, `${pointer}/${k}`);
  };
  walk(tree, '');
  return problems;
}
