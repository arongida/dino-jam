import Phaser from 'phaser';

/** Palette: one char -> CSS color. '.' is always transparent. */
export type Palette = Record<string, string>;

/**
 * Build a (multi-frame) texture from pixel grids. Each frame is an array of
 * equal-length strings, one char per pixel. Frames are laid out horizontally
 * and registered as numbered frames 0..n-1 so they can be used in animations.
 */
export function gridTexture(
  scene: Phaser.Scene,
  key: string,
  frames: string[][],
  palette: Palette,
): void {
  const h = frames[0].length;
  const w = frames[0][0].length;
  const tex = scene.textures.createCanvas(key, w * frames.length, h)!;
  const ctx = tex.getContext();
  frames.forEach((rows, f) => {
    rows.forEach((row, y) => {
      if (row.length !== w) throw new Error(`${key} frame ${f} row ${y}: width ${row.length} != ${w}`);
      for (let x = 0; x < w; x++) {
        const c = row[x];
        if (c === '.') continue;
        const color = palette[c];
        if (!color) throw new Error(`${key}: no palette color for '${c}'`);
        ctx.fillStyle = color;
        ctx.fillRect(f * w + x, y, 1, 1);
      }
    });
    tex.add(f, 0, f * w, 0, w, h);
  });
  tex.refresh();
}

/**
 * Procedural texture: `draw(set, frame)` is called per frame; `set(x, y, color)`
 * paints one pixel. Use for things that are easier as math than as grids.
 */
export function procTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  frameCount: number,
  draw: (set: (x: number, y: number, color: string) => void, frame: number) => void,
): void {
  const tex = scene.textures.createCanvas(key, w * frameCount, h)!;
  const ctx = tex.getContext();
  for (let f = 0; f < frameCount; f++) {
    const set = (x: number, y: number, color: string) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      ctx.fillStyle = color;
      ctx.fillRect(f * w + Math.floor(x), Math.floor(y), 1, 1);
    };
    draw(set, f);
    tex.add(f, 0, f * w, 0, w, h);
  }
  tex.refresh();
}

/** Small deterministic RNG so generated tiles look the same every load. */
export function seededRandom(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pad a grid by 1px and draw a 1px outline ('k') around every filled pixel. */
export function withOutline(rows: string[], ch = 'k'): string[] {
  const w = rows[0].length + 2;
  const g = ['.'.repeat(w), ...rows.map((r) => `.${r}.`), '.'.repeat(w)].map((r) => [...r]);
  const out = g.map((r) => [...r]);
  for (let y = 0; y < g.length; y++)
    for (let x = 0; x < w; x++) {
      if (g[y][x] !== '.') continue;
      const n = [g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]];
      if (n.some((c) => c !== undefined && c !== '.')) out[y][x] = ch;
    }
  return out.map((r) => r.join(''));
}
