// All-pairs (pairwise) covering sets: rows of factor levels in which every pair of levels of any
// two factors appears in at least one row. Deterministic (IPOG: start from the cross product of
// the two largest factors, then add one factor at a time, horizontally then vertically), so the
// same factors always give the same rows. Used by the docs site's states matrix page
// (apps/docs/src/lib/matrix.ts) when the full cross product of a component's properties is too
// large to draw. Zero dependencies.

/**
 * Rows covering every pair of levels of `sizes` (one entry per factor: its number of levels).
 * A level left free by the construction takes the factor's `defaults` entry (0 when absent).
 * Each row holds one level index per factor, in the order of `sizes`; rows are unique.
 * @param {number[]} sizes
 * @param {number[]} [defaults]
 * @returns {number[][]}
 */
export function allPairs(sizes, defaults = []) {
  if (sizes.some((s) => !Number.isInteger(s) || s < 1)) throw new Error(`allPairs: every factor needs at least one level (${sizes.join(', ')})`);
  const n = sizes.length;
  if (n === 0) return [[]];
  const range = (k) => Array.from({ length: k }, (_, i) => i);
  if (n === 1) return range(sizes[0]).map((v) => [v]);
  // Largest factors first (ties in the given order): the first two are crossed in full.
  const order = range(n).sort((a, b) => sizes[b] - sizes[a] || a - b);
  const size = order.map((i) => sizes[i]);
  const FREE = -1;
  /** @type {number[][]} */
  const rows = [];
  for (let a = 0; a < size[0]; a++) for (let b = 0; b < size[1]; b++) rows.push([a, b]);
  for (let k = 2; k < n; k++) {
    // Pairs of factor k with each earlier factor still to cover, as "j:vj:vk".
    const uncovered = new Set();
    for (let j = 0; j < k; j++) for (let vj = 0; vj < size[j]; vj++) for (let vk = 0; vk < size[k]; vk++) uncovered.add(`${j}:${vj}:${vk}`);
    const cover = (row) => {
      if (row[k] === FREE) return;
      for (let j = 0; j < k; j++) if (row[j] !== FREE) uncovered.delete(`${j}:${row[j]}:${row[k]}`);
    };
    // Horizontal growth: each row takes the level of k covering the most new pairs (the lowest on a tie).
    for (const row of rows) {
      let best = 0;
      let gain = -1;
      for (let v = 0; v < size[k]; v++) {
        let g = 0;
        for (let j = 0; j < k; j++) if (row[j] !== FREE && uncovered.has(`${j}:${row[j]}:${v}`)) g++;
        if (g > gain) [best, gain] = [v, g];
      }
      row.push(best);
      cover(row);
    }
    // Vertical growth: every pair left goes in a row with free cells for it, or in a new row.
    for (const pair of [...uncovered]) {
      if (!uncovered.has(pair)) continue;
      const [j, vj, vk] = pair.split(':').map(Number);
      let row = rows.find((r) => (r[j] === vj || r[j] === FREE) && (r[k] === vk || r[k] === FREE));
      if (!row) {
        row = Array(k + 1).fill(FREE);
        rows.push(row);
      }
      row[j] = vj;
      row[k] = vk;
      cover(row);
    }
  }
  // Free cells take the default level; rows go back to the given factor order, duplicates dropped.
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const back = Array(n);
    order.forEach((factor, col) => (back[factor] = row[col] === FREE ? (defaults[factor] ?? 0) : row[col]));
    const key = back.join(',');
    if (!seen.has(key)) {
      seen.add(key);
      out.push(back);
    }
  }
  return out;
}

/**
 * The pairs of levels `rows` leave uncovered, as [factor a, level a, factor b, level b] (a < b);
 * empty for a covering set of `sizes`.
 * @param {number[]} sizes
 * @param {number[][]} rows
 */
export function uncoveredPairs(sizes, rows) {
  const out = [];
  for (let a = 0; a < sizes.length; a++)
    for (let b = a + 1; b < sizes.length; b++)
      for (let va = 0; va < sizes[a]; va++)
        for (let vb = 0; vb < sizes[b]; vb++) if (!rows.some((r) => r[a] === va && r[b] === vb)) out.push([a, va, b, vb]);
  return out;
}
