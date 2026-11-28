import type { Palette } from './pixels';

/**
 * Top-down dinos are composed from parts (head grid, body, legs, tail) on a
 * char grid, then auto-outlined. Reusable for other species: swap the head
 * grid, body size, tail length, and add extras (horns, plates, ...).
 */

export const DINO_PAL: Palette = {
  k: '#1b1424', // outline (added automatically)
  G: '#4f9a45', // skin
  g: '#2f6b3a', // legs / shade
  d: '#3a7a3a', // back stripes
  n: '#1b1424', // nostrils
  w: '#f4f1de', // eyes
  c: '#e8e0c0', // claws
};

type Grid = string[][];

const W = 16;
const H = 28;

const grid = (): Grid => Array.from({ length: H }, () => Array(W).fill('.'));

function stamp(g: Grid, rows: string[], ox: number, oy: number): void {
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== '.' && g[oy + y]?.[ox + x] !== undefined) g[oy + y][ox + x] = ch;
    }),
  );
}

function set(g: Grid, x: number, y: number, ch: string): void {
  x = Math.round(x);
  y = Math.round(y);
  if (g[y]?.[x] !== undefined) g[y][x] = ch;
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string): void {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) g[y][x] = ch;
}

/** 1px dark outline around every filled pixel (4-neighbour). */
function outline(g: Grid): Grid {
  const out = g.map((r) => [...r]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (g[y][x] !== '.') continue;
      const n = [g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]];
      if (n.some((c) => c !== undefined && c !== '.')) out[y][x] = 'k';
    }
  return out;
}

const toRows = (g: Grid): string[] => g.map((r) => r.join(''));

// Big blocky head, wider than the neck, eyes bulging out the sides.
const TREX_HEAD = [
  '......GGGG......',
  '.....GnGGnG.....',
  '....GGGGGGGG....',
  '...wGGGGGGGGw...',
  '...GGGGddGGGG...',
  '....GGGddGGG....',
  '.....GGGGGG.....',
];

/** 4-frame walk: legs alternate, tail swings opposite to the stepping leg. */
export function buildTrexFrames(): string[][] {
  const frames: string[][] = [];
  const legOffsets = [-2, 0, 2, 0]; // left leg forward/back; right is mirrored
  for (let f = 0; f < 4; f++) {
    const g = grid();
    const sway = Math.sin((f / 4) * Math.PI * 2 + Math.PI / 2); // -1..1
    const lo = legOffsets[f];

    // tail: tapered, wave grows toward the tip
    const tailLen = 10;
    for (let i = 0; i < tailLen; i++) {
      const t = i / (tailLen - 1);
      const width = Math.max(1, Math.round(4 - 3 * t));
      const cx = 7.5 + sway * Math.pow(t, 1.5) * 3;
      for (let x = 0; x < width; x++) set(g, cx - width / 2 + x + 0.5, 16 + i, 'G');
      if (i % 2 === 0 && width > 1) set(g, cx, 16 + i, 'd');
    }

    // thighs + feet (claws point forward = up)
    for (const [lx, off] of [[2.6, lo], [12.4, -lo]] as const) {
      ellipse(g, lx, 12.5 + off, 1.7, 2.6, 'g');
      set(g, lx - 0.5, 9.5 + off, 'c');
      set(g, lx + 0.5, 9.5 + off, 'c');
    }

    // body + neck + head
    ellipse(g, 7.5, 12, 4, 4.6, 'G');
    for (let y = 7; y <= 8; y++) for (let x = 6; x <= 9; x++) set(g, x, y, 'G');
    stamp(g, TREX_HEAD, 0, 1);

    // the famous tiny arms: one pixel each, plus a claw
    set(g, 3, 9, 'G');
    set(g, 12, 9, 'G');

    // back stripes
    for (const y of [10, 13]) for (let x = 6; x <= 9; x++) set(g, x, y, 'd');

    frames.push(toRows(outline(g)));
  }
  return frames;
}
