import Phaser from 'phaser';
import { gridTexture, procTexture, seededRandom, Palette } from './pixels';

const OUTLINE = '#1b1424';

// ---------- T-Rex (top-down, facing up, 16x16, 2-frame walk) ----------
const TREX_PAL: Palette = {
  k: OUTLINE,
  g: '#2f6b3a',
  G: '#4f9a45',
  l: '#a7d66b',
  w: '#f4f1de',
};

const TREX_HEAD = [
  '......kkkk......',
  '.....kGGGGk.....',
  '....kGwGGwGk....',
  '....kGGGGGGk....',
  '.....kGGGGk.....',
  '....kGkGGkGk....', // the famous tiny arms
];
const TREX_TAIL = [
  '......kGGk......',
  '......kGGk......',
  '.......kk.......',
  '................',
];
const TREX_A = [
  ...TREX_HEAD,
  '..kk.kGllGk.....',
  '.kgGkGGllGGk....',
  '.kgGkGGllGGkkk..',
  '..kkkGGllGGkGgk.',
  '....kGGGGGGkGgk.',
  '.....kGGGGk.kk..',
  ...TREX_TAIL,
];
const TREX_B = [
  ...TREX_HEAD,
  '.....kGllGk.kk..',
  '....kGGllGGkGgk.',
  '..kkkGGllGGkGgk.',
  '.kgGkGGllGGkkk..',
  '.kgGkGGGGGGk....',
  '..kk.kGGGGk.....',
  ...TREX_TAIL,
];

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

/** Generate every texture + animation the game uses. Call once in Boot. */
export function generateSprites(scene: Phaser.Scene): void {
  gridTexture(scene, 'trex', [TREX_A, TREX_B], TREX_PAL);
  gridTexture(scene, 'heart', [HEART_FULL, HEART_EMPTY], HEART_PAL);

  scene.anims.create({
    key: 'trex-run',
    frames: scene.anims.generateFrameNumbers('trex', { start: 0, end: 1 }),
    frameRate: 8,
    repeat: -1,
  });

  // ---------- Boulder: 14x14, 4 frames, crack lines scroll down = rolling at you ----------
  procTexture(scene, 'boulder', 14, 14, 4, (set, f) => {
    const cx = 6.5, cy = 6.5, r = 6.6;
    for (let y = 0; y < 14; y++) {
      for (let x = 0; x < 14; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > r) continue;
        let c = '#8a7a6b';
        if (dx + dy < -4) c = '#b3a291';
        else if (dx + dy > 4) c = '#5e5148';
        if ((y + f * 3) % 12 === 0 && Math.abs(dx) < 4) c = '#463b35';
        if (d > r - 1.1) c = OUTLINE;
        set(x, y, c);
      }
    }
  });
  scene.anims.create({
    key: 'boulder-roll',
    frames: scene.anims.generateFrameNumbers('boulder', { start: 0, end: 3 }),
    frameRate: 10,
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
    // small fern tufts
    for (let i = 0; i < 6; i++) {
      const tx = 3 + Math.floor(rnd() * 58), ty = 3 + Math.floor(rnd() * 58);
      for (const [ox, oy] of [[0, 0], [-1, -1], [1, -1], [-2, -2], [2, -2], [0, -1], [0, -2]])
        set(tx + ox, ty + oy, '#3f6327');
    }
    // dirt patches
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

  // ---------- 2x2 debris particle ----------
  procTexture(scene, 'chip', 2, 2, 1, (set) => {
    set(0, 0, '#b3a291'); set(1, 0, '#8a7a6b'); set(0, 1, '#8a7a6b'); set(1, 1, '#5e5148');
  });
}
