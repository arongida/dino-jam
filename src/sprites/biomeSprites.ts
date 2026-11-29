import Phaser from 'phaser';
import { gridTexture, procTexture, seededRandom, withOutline, Palette } from './pixels';

const OUTLINE = '#1b1424';

/** Tileable 64x64 floor: base colour, two speckle shades, optional decoration. */
function ground(
  scene: Phaser.Scene, key: string, base: string, specks: [string, string], seed: number,
  decorate: (set: (x: number, y: number, c: string) => void, rnd: () => number) => void,
): void {
  procTexture(scene, key, 64, 64, 1, (set) => {
    const rnd = seededRandom(seed);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) set(x, y, base);
    for (let i = 0; i < 220; i++) set(rnd() * 64, rnd() * 64, rnd() < 0.5 ? specks[0] : specks[1]);
    decorate((x, y, c) => set(((x % 64) + 64) % 64, ((y % 64) + 64) % 64, c), rnd);
  });
}

const MAMMAL_PAL: Palette = { k: OUTLINE, b: '#7a5a3a', B: '#a07a50', t: '#5a4030', w: OUTLINE, n: '#e08a8a' };
const MAMMAL_BODY = [
  '.....bbbb...',
  't...bBBBBbb.',
  '.ttbBBBBBbwb',
  '...bBBBBBbbn',
];
const MAMMAL_A = [...MAMMAL_BODY, '....b...b...', '...b.....b..'];
const MAMMAL_B = [...MAMMAL_BODY, '.....b...b..', '......b.b...'];

const MOSQ_PAL: Palette = { k: OUTLINE, w: '#cfe8ff', m: '#4a2e2e' };
const MOSQ_A = ['.w...w.', '..wmw..', '...m...', '..mmm..', '...m...'];
const MOSQ_B = ['.......', 'ww.m.ww', '...m...', '..mmm..', '...m...'];

export function generateBiomeSprites(scene: Phaser.Scene): void {
  // ---------- floors ----------
  ground(scene, 'ground-swamp', '#3f5a3a', ['#34492f', '#4c6a40'], 11, (set, rnd) => {
    for (let i = 0; i < 4; i++) {
      const px = rnd() * 64, py = rnd() * 64, rx = 4 + rnd() * 5, ry = 2 + rnd() * 2;
      for (let y = -ry; y <= ry; y++)
        for (let x = -rx; x <= rx; x++)
          if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) set(px + x, py + y, y < -ry / 2 ? '#4a6470' : '#2c3f44');
    }
  });
  ground(scene, 'ground-volcano', '#3a2f2f', ['#2a2222', '#4a3a36'], 21, (set, rnd) => {
    for (let i = 0; i < 5; i++) {
      let x = rnd() * 64, y = rnd() * 64;
      for (let j = 0; j < 12; j++) {
        set(x, y, j % 3 ? '#c0482a' : '#ff8a3a');
        x += rnd() < 0.5 ? 1 : 0;
        y += rnd() < 0.6 ? 1 : -1;
      }
    }
  });
  ground(scene, 'ground-fire', '#4a2a22', ['#3a1e18', '#6a3a2a'], 31, (set, rnd) => {
    for (let i = 0; i < 18; i++) set(rnd() * 64, rnd() * 64, rnd() < 0.5 ? '#ffb050' : '#e0602a');
    for (let i = 0; i < 3; i++) {
      const px = rnd() * 64, py = rnd() * 64;
      for (let j = 0; j < 10; j++) set(px + rnd() * 5, py + rnd() * 4, '#2a1612');
    }
  });

  // ---------- cliff wall for the hot biomes ----------
  procTexture(scene, 'cliff', 32, 64, 1, (set) => {
    const rnd = seededRandom(5);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) set(x, y, '#2e2626');
    for (let i = 0; i < 26; i++) {
      const bx = rnd() * 32, by = rnd() * 64, w = 4 + rnd() * 6, h = 3 + rnd() * 4;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) set(bx + x, (by + y) % 64, y === 0 ? '#5a4a44' : x === 0 ? '#1e1818' : '#463a36');
    }
  });

  // ---------- hazards ----------
  // fallen tree trunk: cut end at x=0 (wall side), leafy crown at the far end
  procTexture(scene, 'log', 110, 10, 1, (set) => {
    for (let x = 0; x < 96; x++)
      for (let y = 2; y < 8; y++) set(x, y, y === 2 || y === 7 ? OUTLINE : (x + y * 3) % 7 === 0 ? '#4e3420' : '#6e4a2a');
    for (let y = 2; y < 8; y++) set(0, y, '#c8a070');
    const rnd = seededRandom(9);
    for (let i = 0; i < 70; i++) {
      const x = 92 + rnd() * 17, y = rnd() * 10;
      set(x, y, rnd() < 0.4 ? '#2f6b3a' : rnd() < 0.5 ? '#4f9a45' : '#a7d66b');
    }
  });
  // standing tree seen from above: round leafy canopy with darker rim
  procTexture(scene, 'treetop', 22, 22, 1, (set) => {
    const rnd = seededRandom(17);
    for (let y = 0; y < 22; y++)
      for (let x = 0; x < 22; x++) {
        const d = Math.hypot(x - 10.5, y - 10.5) + (rnd() - 0.5) * 2;
        if (d > 10.5) continue;
        set(x, y, d > 9.5 ? OUTLINE : d > 7.5 ? '#2f6b3a' : rnd() < 0.3 ? '#a7d66b' : x + y < 20 ? '#5fa83f' : '#4f9a45');
      }
  });
  procTexture(scene, 'tar', 30, 14, 2, (set, f) => {
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 30; x++) {
        const e = ((x - 14.5) / 15) ** 2 + ((y - 6.5) / 7) ** 2;
        if (e > 1) continue;
        set(x, y, e > 0.8 ? '#2a2430' : '#1a161e');
      }
    set(8, 4, '#4a4458'); set(9, 4, '#4a4458'); set(18, 8, '#4a4458');
    const [bx, by] = f === 0 ? [20, 5] : [11, 8]; // bubble
    set(bx, by, '#5a5468'); set(bx + 1, by, '#3a3444');
  });
  procTexture(scene, 'lava', 140, 10, 2, (set, f) => {
    const rnd = seededRandom(13);
    for (let x = 0; x < 140; x++)
      for (let y = 0; y < 10; y++) {
        const edge = y === 0 || y === 9;
        const glow = ((x + f * 5 + y * 2) % 11) < 3;
        set(x, y, edge ? '#3a1a12' : y === 1 || y === 8 ? '#a0301e' : glow ? '#ffb050' : '#e0602a');
      }
    for (let i = 0; i < 20; i++) set(rnd() * 140, 2 + rnd() * 6, '#ffe08a');
  });
  procTexture(scene, 'fireball', 8, 8, 1, (set) => {
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const d = Math.hypot(x - 3.5, y - 3.5);
        if (d < 3.8) set(x, y, d < 1.8 ? '#fffaf0' : d < 2.8 ? '#ffe08a' : '#ff8a3a');
      }
  });
  procTexture(scene, 'ember', 2, 2, 1, (set) => {
    set(0, 0, '#ffe08a'); set(1, 0, '#ff8a3a'); set(0, 1, '#ff8a3a'); set(1, 1, '#c0482a');
  });

  // ---------- intro: a star pixel and a small Earth ----------
  procTexture(scene, 'star', 1, 1, 1, (set) => set(0, 0, '#ffffff'));
  procTexture(scene, 'planet', 48, 48, 1, (set) => {
    const rnd = seededRandom(77);
    const blobs = Array.from({ length: 7 }, () => [rnd() * 48, rnd() * 48, 5 + rnd() * 8]);
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x - 23.5, y - 23.5);
        if (d > 23.5) continue;
        const land = blobs.some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r);
        let c = land ? (x + y < 40 ? '#7cc04f' : '#4f9a45') : x + y < 36 ? '#4a7ac0' : '#2e5a9a';
        if (x + y > 62) c = land ? '#2f6b3a' : '#1e3a6a'; // night side
        if (d > 22.5) c = '#1b1424';
        set(x, y, c);
      }
  });

  // ---------- ending: the descendants ----------
  const CHICKEN_PAL: Palette = { k: OUTLINE, r: '#e04050', w: '#f4f1de', W: '#c8c0b0', e: OUTLINE, o: '#ffb050', y: '#e0a050' };
  const CHICKEN_TOP = [
    '...rr.....',
    '..wwww....',
    '.wwewwo...',
    '..wwww....',
    '..wwwwww..',
    '.wwWWwwww.',
    '..wwwwww..',
  ];
  gridTexture(scene, 'chicken', [
    withOutline([...CHICKEN_TOP, '...y..y...', '...y..y...']),
    withOutline([...CHICKEN_TOP, '..y....y..', '..y....y..']),
  ], CHICKEN_PAL);

  // ---------- ground decals: 4 frames per biome, scattered to break up the floor tile ----------
  const blob = (set: (x: number, y: number, c: string) => void, cx: number, cy: number, rx: number, ry: number, c: string, edge?: string) => {
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        const e = (x / rx) ** 2 + (y / ry) ** 2;
        if (e <= 1) set(cx + x, cy + y, edge && e > 0.6 ? edge : c);
      }
  };
  const decals: Record<string, (set: (x: number, y: number, c: string) => void, f: number) => void> = {
    jungle: (set, f) => {
      if (f === 0) for (const [x, y] of [[3, 4], [8, 3], [6, 8]]) { blob(set, x, y, 1, 1, '#e07aa0'); set(x, y, '#ffe08a'); }
      if (f === 1) { blob(set, 4, 6, 2, 1, '#8a7a6b', '#5e5148'); blob(set, 8, 4, 1, 1, '#b3a291'); }
      if (f === 2) for (let i = 0; i < 6; i++) { set(3 + i, 9 - (i % 3), '#3f6327'); set(3 + i, 10, '#3f6327'); }
      if (f === 3) for (const [x, y] of [[6, 9], [5, 8], [7, 8], [4, 7], [8, 7], [6, 7], [6, 6], [3, 6], [9, 6]]) set(x, y, '#2f6b3a');
    },
    swamp: (set, f) => {
      if (f === 0) { blob(set, 6, 6, 4, 3, '#4f9a45', '#2f6b3a'); set(6, 6, '#2c3f44'); set(7, 5, '#2c3f44'); }
      if (f === 1) for (let i = 0; i < 4; i++) for (let y = 3 + i; y < 11; y++) set(3 + i * 2, y, i % 2 ? '#6a8a4a' : '#8a7a3a');
      if (f === 2) blob(set, 6, 6, 5, 2, '#2c3f44', '#34492f');
      if (f === 3) { blob(set, 6, 5, 3, 2, '#c05050'); set(5, 4, '#f4f1de'); set(7, 5, '#f4f1de'); for (let y = 7; y < 10; y++) set(6, y, '#e8e0c0'); }
    },
    volcano: (set, f) => {
      if (f === 0) for (let i = 0; i < 9; i++) set(2 + i, 6 + ((i * 7) % 3) - 1, i % 3 ? '#c0482a' : '#ff8a3a');
      if (f === 1) { blob(set, 6, 6, 3, 2, '#2a2222', '#4a3a36'); set(5, 5, '#5a4a44'); }
      if (f === 2) { for (let x = 2; x < 10; x++) set(x, 6, '#d8ccb0'); blob(set, 2, 6, 1, 1, '#d8ccb0'); blob(set, 9, 6, 1, 1, '#d8ccb0'); }
      if (f === 3) { blob(set, 6, 6, 3, 2, '#1e1818'); blob(set, 6, 6, 1, 1, '#ff8a3a'); }
    },
    fire: (set, f) => {
      if (f === 0) { blob(set, 6, 6, 5, 3, '#2a1612', '#5a2e22'); blob(set, 6, 6, 2, 1, '#1a0e0c'); }
      if (f === 1) for (const [x, y] of [[3, 3], [8, 5], [5, 8], [9, 9]]) set(x, y, y % 2 ? '#ffb050' : '#ff8a3a');
      if (f === 2) { for (let y = 2; y < 10; y++) set(6, y, '#d8ccb0'); for (const y of [4, 6, 8]) { set(5, y, '#d8ccb0'); set(7, y, '#d8ccb0'); } }
      if (f === 3) blob(set, 6, 6, 5, 2, '#3a1e18');
    },
  };
  for (const [biome, draw] of Object.entries(decals)) procTexture(scene, `decal-${biome}`, 12, 12, 4, (set, f) => draw(set, f));

  // ---------- irregular wall edges: overhang into the playfield, tileable vertically ----------
  const edge = (key: string, base: string, light: string, dark: string, seed: number) =>
    procTexture(scene, key, 12, 64, 1, (set) => {
      const rnd = seededRandom(seed);
      const ph = [rnd() * 6, rnd() * 6];
      for (let y = 0; y < 64; y++) {
        // sum of sines with whole periods over 64px keeps it tileable
        const w = Math.round(4 + 2.5 * Math.sin((y / 64) * Math.PI * 2 * 3 + ph[0]) + 2 * Math.sin((y / 64) * Math.PI * 2 * 7 + ph[1]));
        for (let x = 0; x <= w; x++) set(x, y, x === w ? OUTLINE : x === w - 1 ? dark : (x + y) % 5 === 0 ? light : base);
      }
    });
  edge('edge-foliage', '#2f6b3a', '#4f9a45', '#1f3f22', 3);
  edge('edge-cliff', '#463a36', '#5a4a44', '#2e2626', 4);

  // ---------- atmosphere ----------
  procTexture(scene, 'fog', 40, 14, 1, (set) => {
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 40; x++) {
        const e = ((x - 19.5) / 20) ** 2 + ((y - 6.5) / 7) ** 2;
        if (e <= 1) set(x, y, `rgba(200, 220, 200, ${((1 - e) * 0.5).toFixed(2)})`);
      }
  });

  // ---------- enemies ----------
  gridTexture(scene, 'mammal', [withOutline(MAMMAL_A), withOutline(MAMMAL_B)], MAMMAL_PAL);
  gridTexture(scene, 'mosquito', [withOutline(MOSQ_A), withOutline(MOSQ_B)], MOSQ_PAL);
  // pterosaur, top-down, diving head-first toward the bottom of the screen
  procTexture(scene, 'ptero', 24, 12, 2, (set, f) => {
    const lift = f === 0 ? -2 : 1;
    for (let d = 1; d <= 11; d++) {
      const tipRise = Math.round((d / 11) * lift);
      const top = 3 + tipRise, bottom = 3 + tipRise + Math.max(1, Math.round(4 - d * 0.3));
      for (let y = top; y <= bottom; y++) {
        const c = y === top ? '#5a2e44' : '#b06a8a';
        set(11.5 - d, y, c);
        set(12.5 + d - 1, y, c);
      }
    }
    for (let y = 0; y < 11; y++) {
      set(11, y, y < 2 ? '#e0a050' : '#8a4a6a');
      set(12, y, y < 2 ? '#e0a050' : '#8a4a6a');
    }
    set(11, 11, '#e0a050'); set(12, 11, '#e0a050'); // beak
  });

  const anim = (key: string, rate: number) =>
    scene.anims.create({ key: `${key}-anim`, frames: scene.anims.generateFrameNumbers(key, { start: 0, end: 1 }), frameRate: rate, repeat: -1 });
  anim('mammal', 10);
  anim('mosquito', 16);
  anim('ptero', 6);
  anim('chicken', 6);
  anim('tar', 2);
  anim('lava', 4);
}
