import Phaser from 'phaser';
import { gridTexture, procTexture, seededRandom, withOutline, Palette } from './pixels';
import { buildDinoFrames, DINO_SPECS, DINO_PALETTES } from './dinoParts';
import { fernRows } from './plants';
import { generateBiomeSprites } from './biomeSprites';

const OUTLINE = '#1b1424';

// ---------- UI hearts ----------
const HEART_PAL: Palette = { R: '#e04050', P: '#ff9aa8', e: '#3a2f45', k: OUTLINE };
const HEART_FULL = [
  '.RR.RR.',
  'RPRRRRR',
  'RRRRRRR',
  '.RRRRR.',
  '..RRR..',
  '...R...',
];
const HEART_EMPTY = HEART_FULL.map((r) => r.replace(/[RP]/g, 'e'));

// ---------- Food ----------
const FOOD_PAL: Palette = {
  k: OUTLINE,
  l: '#6fb84a',
  f: '#3f7a2f',
  F: '#c8ec8a',
  r: '#d0443a',
  R: '#ff8a70',
  g: '#2f6b3a',
  b: '#8a7a3a',
};
const FRUIT = [
  '.rr.rr.',
  'rRrrRrr',
  'rrr.rrr',
  '.rrRrr.',
  '..rrr..',
  '...g...',
];

// ---------- Fossil bone (currency) ----------
const BONE_PAL: Palette = { k: OUTLINE, w: '#efe2c4', d: '#bfae8a' };
const BONE = [
  '.wd....wd.',
  'wwwwwwwwwd',
  '.wd....wd.',
];

// ---------- Egg (3 frames: intact, cracked, about to pop) ----------
const EGG_PAL: Palette = { k: OUTLINE, e: '#efe6c8', E: '#fffaf0', s: '#9bbf6a', c: OUTLINE };
const EGG = [
  '...eeee...',
  '..eEeeee..',
  '.eEeeeeee.',
  '.eeeeseee.',
  'eeeseeeeee',
  'eeeeeeesee',
  'eeeeeeeeee',
  'eseeeeeeee',
  'eeeeeeseee',
  '.eeeeeeee.',
  '..eeeeee..',
  '...eeee...',
];
const crack = (rows: string[], pts: [number, number][]) =>
  rows.map((r, y) => [...r].map((ch, x) => (pts.some(([px, py]) => px === x && py === y) ? 'c' : ch)).join(''));
const EGG_1 = crack(EGG, [[2, 5], [3, 4], [4, 5], [5, 4], [6, 5]]);
const EGG_2 = crack(EGG_1, [[1, 6], [7, 4], [8, 5], [4, 6], [4, 7], [6, 3], [5, 2]]);

/** Round rock, optionally with crack bands that slide down = rolling toward you. */
function rockTexture(scene: Phaser.Scene, key: string, size: number, frames: number, seed: number): void {
  procTexture(scene, key, size, size, frames, (set, f) => {
    const c0 = (size - 1) / 2, r = size / 2 - 0.4;
    const rnd = seededRandom(seed);
    const pits = Array.from({ length: 3 }, () => [rnd() * size, rnd() * size]);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - c0, dy = y - c0;
        const d = Math.hypot(dx, dy);
        if (d > r) continue;
        let c = '#8a7a6b';
        if (dx + dy < -size * 0.3) c = '#b3a291';
        else if (dx + dy > size * 0.3) c = '#5e5148';
        if (frames > 1) {
          // bands bow like lines on a sphere and slide down as it rolls
          const band = Math.round(y - f * 2 - dx * dx * 0.12);
          if (((band % 12) + 12) % 12 === 0 && Math.abs(dx) < size * 0.36) c = '#463b35';
        } else if (pits.some(([px, py]) => Math.abs(px - x) < 1 && Math.abs(py - y) < 1)) {
          c = '#5e5148';
        }
        if (d > r - 1.1) c = OUTLINE;
        set(x, y, c);
      }
    }
  });
}

/** Generate every texture + animation the game uses. Call once in Boot. */
export function generateSprites(scene: Phaser.Scene): void {
  generateBiomeSprites(scene);
  gridTexture(scene, 'heart', [HEART_FULL, HEART_EMPTY], HEART_PAL);
  gridTexture(scene, 'fern', [withOutline(fernRows())], FOOD_PAL);
  gridTexture(scene, 'fruit', [withOutline(FRUIT)], FOOD_PAL);
  gridTexture(scene, 'fossil', [withOutline(BONE)], BONE_PAL);
  gridTexture(scene, 'egg', [EGG, EGG_1, EGG_2].map((r) => withOutline(r)), EGG_PAL);

  for (const id of Object.keys(DINO_SPECS)) {
    gridTexture(scene, id, buildDinoFrames(DINO_SPECS[id]), DINO_PALETTES[id]);
    // silhouette for locked dinos on the select screen
    const dark = Object.fromEntries(Object.keys(DINO_PALETTES[id]).map((k) => [k, k === 'k' ? '#0c0a12' : '#2a2438']));
    gridTexture(scene, `${id}-locked`, [buildDinoFrames(DINO_SPECS[id])[0]], dark);
    // fossil: outline, back stripes and claws become bone; flesh is gone
    const bone = Object.fromEntries(
      Object.keys(DINO_PALETTES[id]).map((k) => [k, 'kdcnh'.includes(k) ? '#efe2c4' : k === 'w' ? '#1b1424' : 'rgba(0,0,0,0)']),
    );
    gridTexture(scene, `${id}-bones`, [buildDinoFrames(DINO_SPECS[id])[0]], bone);
    scene.anims.create({
      key: `${id}-run`,
      frames: scene.anims.generateFrameNumbers(id, { start: 0, end: 3 }),
      frameRate: 10,
      repeat: -1,
    });
  }

  rockTexture(scene, 'boulder', 14, 6, 1);
  rockTexture(scene, 'rock', 8, 1, 3);
  scene.anims.create({
    key: 'boulder-roll',
    frames: scene.anims.generateFrameNumbers('boulder', { start: 0, end: 5 }),
    frameRate: 14,
    repeat: -1,
  });

  // ---------- Soft shadow ellipse ----------
  procTexture(scene, 'shadow', 14, 6, 1, (set) => {
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 14; x++)
        if (((x - 6.5) / 7) ** 2 + ((y - 2.5) / 3) ** 2 <= 1) set(x, y, '#000000');
  });

  // ---------- Fern jungle floor (64x64, tileable) ----------
  procTexture(scene, 'ground-jungle', 64, 64, 1, (set) => {
    const rnd = seededRandom(42);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) set(x, y, '#5a7d34');
    for (let i = 0; i < 220; i++)
      set(rnd() * 64, rnd() * 64, rnd() < 0.5 ? '#4c6c2c' : '#6a9140');
    for (let i = 0; i < 6; i++) {
      const tx = 3 + Math.floor(rnd() * 58), ty = 3 + Math.floor(rnd() * 58);
      for (const [ox, oy] of [[0, 0], [-1, -1], [1, -1], [-2, -2], [2, -2], [0, -1], [0, -2]])
        set(tx + ox, ty + oy, '#3f6327');
    }
    for (let i = 0; i < 3; i++) {
      const px = rnd() * 64, py = rnd() * 64;
      for (let j = 0; j < 14; j++) set(px + rnd() * 6, py + rnd() * 4, '#6e5a3a');
    }
  });

  // ---------- Dense foliage wall for the play-area edges (32x64, tileable) ----------
  procTexture(scene, 'foliage', 32, 64, 1, (set) => {
    const rnd = seededRandom(7);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) set(x, y, '#1f3f22');
    const leaf = ['#2f6b3a', '#3f8a43', '#264f2b', '#4f9a45'];
    for (let i = 0; i < 70; i++) {
      const lx = rnd() * 32, ly = rnd() * 64, c = leaf[Math.floor(rnd() * leaf.length)];
      const len = 2 + Math.floor(rnd() * 4);
      for (let j = 0; j < len; j++) {
        set(lx + j, ly + j * 0.5, c);
        set(lx + j, (ly + j * 0.5 + 1) % 64, c);
      }
    }
  });

  // ---------- Particles ----------
  procTexture(scene, 'chip', 2, 2, 1, (set) => {
    set(0, 0, '#b3a291'); set(1, 0, '#8a7a6b'); set(0, 1, '#8a7a6b'); set(1, 1, '#5e5148');
  });
  procTexture(scene, 'leaf', 2, 2, 1, (set) => {
    set(0, 0, '#c8ec8a'); set(1, 0, '#a7d66b'); set(0, 1, '#a7d66b'); set(1, 1, '#5fa83f');
  });
  procTexture(scene, 'dust', 2, 2, 1, (set) => {
    set(0, 0, '#c8b890'); set(1, 1, '#a08a60');
  });
  procTexture(scene, 'shell', 2, 2, 1, (set) => {
    set(0, 0, '#fffaf0'); set(1, 0, '#efe6c8'); set(0, 1, '#efe6c8');
  });
}
