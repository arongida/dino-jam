import type { Palette } from './pixels';

/**
 * Top-down dinos are composed from parts (head grid, body, legs, tail, extras)
 * on a char grid, then auto-outlined. Each species is a DinoSpec + palette.
 * Chars: G skin, g legs/shade, d stripes, n nostrils, w eyes, c claws,
 *        h horns/spikes, F frill/plates, f frill/plate shade. Outline k is added.
 */

type Grid = string[][];

export interface DinoSpec {
  head: string[]; // 16 wide, stamped at y=1
  bodyRx: number;
  bodyRy: number;
  legX: [number, number];
  legRx: number;
  legRy: number;
  tailLen: number;
  tailW: number; // width at the base
  tailSway: number; // max tip swing in px
  arms: boolean;
  stripes: number[]; // rows with a dark band across the back
  extras?: (put: (x: number, y: number, ch: string) => void, sway: number, tailX: (i: number) => number) => void;
}

const W = 16;
const BODY_Y = 12;
const TAIL_Y = 16;

const OUTLINE = '#1b1424';
const pal = (p: Omit<Palette, 'k' | 'n'>): Palette => ({ k: OUTLINE, n: OUTLINE, ...p });

export const DINO_PALETTES: Record<string, Palette> = {
  trex: pal({ G: '#4f9a45', g: '#2f6b3a', d: '#3a7a3a', w: '#f4f1de', c: '#e8e0c0' }),
  trike: pal({ G: '#c8803a', g: '#8a5226', d: '#a8682e', w: '#f4f1de', c: '#e8e0c0', h: '#f4ecd0', F: '#e0a050', f: '#8a5226' }),
  raptor: pal({ G: '#6a7fa8', g: '#3e4a6e', d: '#2e3656', w: '#ffe08a', c: '#f4f1de' }),
  stego: pal({ G: '#4a9a8a', g: '#2e6a60', d: '#3a8070', w: '#f4f1de', c: '#e8e0c0', h: '#f4ecd0', F: '#e07a3a', f: '#a04a26' }),
};

export const DINO_SPECS: Record<string, DinoSpec> = {
  trex: {
    head: [
      '......GGGG......',
      '.....GnGGnG.....',
      '....GGGGGGGG....',
      '...wGGGGGGGGw...',
      '...GGGGddGGGG...',
      '....GGGddGGG....',
      '.....GGGGGG.....',
    ],
    bodyRx: 4, bodyRy: 4.6, legX: [2.6, 12.4], legRx: 1.7, legRy: 2.6,
    tailLen: 10, tailW: 4, tailSway: 3, arms: true, stripes: [10, 13],
  },
  trike: {
    head: [
      '.....h....h.....',
      '.....h.hh.h.....',
      '......GGGG......',
      '.....wGGGGw.....',
      '..FFFFGGGGFFFF..',
      '.FFfFFFFFFFFfFF.',
      '..FFFFFFFFFFFF..',
    ],
    bodyRx: 4.8, bodyRy: 4.8, legX: [2.4, 12.6], legRx: 1.8, legRy: 2.4,
    tailLen: 6, tailW: 4, tailSway: 1.5, arms: false, stripes: [11, 14],
  },
  raptor: {
    head: [
      '.......GG.......',
      '.......GG.......',
      '......GnnG......',
      '......GGGG......',
      '.....wGGGGw.....',
      '......GddG......',
      '......GGGG......',
    ],
    bodyRx: 3.2, bodyRy: 4, legX: [3.6, 11.4], legRx: 1.5, legRy: 2.6,
    tailLen: 12, tailW: 3, tailSway: 1.5, arms: true, stripes: [9, 11, 13, 15],
    extras: (put) => {
      // the famous sickle claws
      put(4, 8, 'c');
      put(11, 8, 'c');
    },
  },
  stego: {
    head: [
      '................',
      '......GGGG......',
      '.....wGGGGw.....',
      '......GGGG......',
      '.......GG.......',
      '.......GG.......',
      '.......GG.......',
    ],
    bodyRx: 4.6, bodyRy: 5.4, legX: [2.4, 12.6], legRx: 1.8, legRy: 2.4,
    tailLen: 10, tailW: 4, tailSway: 2.5, arms: false, stripes: [],
    extras: (put, _sway, tailX) => {
      // alternating back plates down the spine and onto the tail
      for (let y = 8, i = 0; y <= 20; y += 2, i++) {
        const cx = y < TAIL_Y ? 7.5 : tailX(y - TAIL_Y);
        const side = i % 2 === 0 ? -1 : 1;
        put(cx + side * 1.5, y, 'F');
        put(cx + side * 2.5, y, 'F');
        put(cx + side * 1.5, y + 1, 'f');
      }
      // thagomizer: tail spikes poking sideways
      const tip = 10 - 2;
      const tx = tailX(tip);
      put(tx - 2, TAIL_Y + tip, 'h');
      put(tx + 2, TAIL_Y + tip, 'h');
      put(tx - 2, TAIL_Y + tip - 1, 'h');
      put(tx + 2, TAIL_Y + tip - 1, 'h');
    },
  },
};

/** 4-frame walk: legs alternate, tail swings opposite to the stepping leg. */
export function buildDinoFrames(spec: DinoSpec): string[][] {
  const H = TAIL_Y + spec.tailLen + 2;
  const frames: string[][] = [];
  const legOffsets = [-2, 0, 2, 0];
  for (let f = 0; f < 4; f++) {
    const g: Grid = Array.from({ length: H }, () => Array(W).fill('.'));
    const put = (x: number, y: number, ch: string) => {
      x = Math.round(x);
      y = Math.round(y);
      if (g[y]?.[x] !== undefined) g[y][x] = ch;
    };
    const ellipse = (cx: number, cy: number, rx: number, ry: number, ch: string) => {
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) g[y][x] = ch;
    };
    const sway = Math.sin((f / 4) * Math.PI * 2 + Math.PI / 2);
    const lo = legOffsets[f];
    const tailX = (i: number) => 7.5 + sway * Math.pow(i / (spec.tailLen - 1), 1.5) * spec.tailSway;

    for (let i = 0; i < spec.tailLen; i++) {
      const t = i / (spec.tailLen - 1);
      const width = Math.max(1, Math.round(spec.tailW - (spec.tailW - 1) * t));
      const cx = tailX(i);
      for (let x = 0; x < width; x++) put(cx - width / 2 + x + 0.5, TAIL_Y + i, 'G');
      if (i % 2 === 0 && width > 1) put(cx, TAIL_Y + i, 'd');
    }

    for (const [lx, off] of [[spec.legX[0], lo], [spec.legX[1], -lo]] as const) {
      ellipse(lx, BODY_Y + 0.5 + off, spec.legRx, spec.legRy, 'g');
      put(lx - 0.5, BODY_Y - 2.5 + off, 'c');
      put(lx + 0.5, BODY_Y - 2.5 + off, 'c');
    }

    ellipse(7.5, BODY_Y, spec.bodyRx, spec.bodyRy, 'G');
    for (let y = 7; y <= 8; y++) for (let x = 6; x <= 9; x++) put(x, y, 'G');
    spec.head.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch !== '.') put(x, y + 1, ch);
      }),
    );
    if (spec.arms) {
      put(3, 9, 'G');
      put(12, 9, 'G');
    }
    for (const y of spec.stripes) for (let x = 6; x <= 9; x++) put(x, y, 'd');
    spec.extras?.(put, sway, tailX);

    // auto outline
    const out = g.map((r) => [...r]);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (g[y][x] !== '.') continue;
        if ([g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]].some((c) => c !== undefined && c !== '.'))
          out[y][x] = 'k';
      }
    frames.push(out.map((r) => r.join('')));
  }
  return frames;
}
