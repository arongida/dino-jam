/**
 * Top-down fern: fronds radiate from a curled fiddlehead, each frond is a stem
 * with paired leaflets (pinnae) that are longest mid-frond and taper at the tip.
 * Returns a char grid (no outline; wrap with withOutline).
 *   f = stem, l = leaflet, F = young tip leaflet, b = fiddlehead
 */
export function fernRows(fronds = 5, length = 7): string[] {
  const S = length * 2 + 3;
  const c = (S - 1) / 2;
  const g = Array.from({ length: S }, () => Array(S).fill('.'));
  const put = (x: number, y: number, ch: string) => {
    x = Math.round(x);
    y = Math.round(y);
    if (g[y]?.[x] === undefined) return;
    if (g[y][x] === '.' || ch === 'f') g[y][x] = ch; // stems win overlaps
  };
  const pinnae = [0, 0, 1, 2, 2, 1, 1, 0]; // leaflet length by position along the frond
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 - Math.PI / 2 + 0.3;
    const dx = Math.cos(a), dy = Math.sin(a);
    const px = -dy, py = dx; // perpendicular
    for (let s = 1; s <= length; s++) {
      const x = c + dx * s, y = c + dy * s;
      put(x, y, 'f');
      const len = pinnae[Math.round((s / length) * (pinnae.length - 1))];
      const ch = s > length - 2 ? 'F' : 'l';
      for (let k = 1; k <= len; k++) {
        // leaflets angle slightly toward the tip, like a real frond
        put(x + px * k + dx * k * 0.6, y + py * k + dy * k * 0.6, ch);
        put(x - px * k + dx * k * 0.6, y - py * k + dy * k * 0.6, ch);
      }
    }
  }
  g[c][c] = 'b';
  return g.map((r) => r.join(''));
}
