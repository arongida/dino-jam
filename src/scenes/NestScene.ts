import Phaser from 'phaser';
import { FONT } from '../data/content';
import { audio } from '../systems/audio';
import { UPGRADES, BUY_QUIPS } from '../data/upgrades';
import { loadSave, writeSave, level, SaveData } from '../systems/save';

const W = 320;
const H = 180;
const TRUNK_X = 70;
const PANEL_X = 148;
/** Node positions for UPGRADES, bottom of the tree to the top. */
const NODES: [number, number][] = [
  [26, 130],
  [114, 114],
  [26, 96],
  [114, 78],
  [26, 60],
  [70, 26],
];
const LEAF_SPOTS: [number, number][] = [[-7, -4], [5, -6], [-1, -10], [-9, 3], [7, 2]];

/** Home base: spend fossils on the evolution tree, then hatch a new run. */
export class NestScene extends Phaser.Scene {
  private save!: SaveData;
  private sel = 0;
  private tree!: Phaser.GameObjects.Graphics;
  private cursor!: Phaser.GameObjects.Graphics;
  private ui!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Particles.ParticleEmitter;
  private t: Record<'bank' | 'name' | 'desc' | 'cost' | 'quip' | 'stats', Phaser.GameObjects.Text> =
    {} as never;

  constructor() {
    super('Nest');
  }

  init(): void {
    this.save = loadSave();
    this.sel = 0;
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2).fadeIn(300);
    audio.music('title');

    // backdrop: night sky, ground, a suspicious star
    const bg = this.add.graphics();
    bg.fillStyle(0x1c1a2e).fillRect(0, 0, W, H);
    bg.fillStyle(0x3a2f25).fillRect(0, 160, W, 20);
    bg.fillStyle(0x4f9a45).fillRect(0, 160, W, 2);
    const rnd = new Phaser.Math.RandomDataGenerator(['nest']);
    for (let i = 0; i < 40; i++) bg.fillStyle(0x6a6488).fillRect(rnd.between(0, W), rnd.between(0, 150), 1, 1);
    const meteor = this.add.rectangle(250, 18, 2, 2, 0xff8a70);
    this.tweens.add({ targets: meteor, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });

    this.tree = this.add.graphics();
    this.cursor = this.add.graphics();
    this.ui = this.add.graphics();
    this.fx = this.add.particles(0, 0, 'leaf', {
      speed: { min: 20, max: 60 }, lifespan: 600, gravityY: 60, emitting: false,
    });

    // the nest itself, with tomorrow's victim
    const nest = this.add.graphics();
    nest.fillStyle(0x6e5a3a).fillRect(TRUNK_X - 14, 162, 28, 4);
    nest.fillStyle(0x8a7a3a).fillRect(TRUNK_X - 12, 160, 24, 2);
    const egg = this.add.sprite(TRUNK_X, 154, 'egg', 0);
    this.tweens.add({ targets: egg, angle: 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // info panel
    this.add.rectangle(PANEL_X - 4, 6, W - PANEL_X, H - 12, 0x12101a, 0.65).setOrigin(0);
    this.add.image(PANEL_X + 6, 16, 'fossil');
    this.t.bank = this.text(PANEL_X + 16, 12, '');
    this.t.name = this.text(PANEL_X + 2, 32, '', '#ffe08a');
    this.t.desc = this.text(PANEL_X + 2, 56, '');
    this.t.cost = this.text(PANEL_X + 2, 86, '');
    this.t.quip = this.text(PANEL_X + 2, 110, '', '#a7d66b');
    this.text(PANEL_X + 2, 146, 'UP/DOWN  pick\nENTER    evolve\nSPACE    pick dino', '#8a7a6b').setLineSpacing(2);
    this.t.stats = this.text(6, 6, '', '#8a7a6b');
    this.text(6, 16, 'THE NEST', '#f4f1de');

    if (this.save.runs === 0) this.say('Fossils come from\ndying. Go die a bit.');

    const kb = this.input.keyboard!;
    const move = (d: number) => {
      this.sel = (this.sel + d + UPGRADES.length) % UPGRADES.length;
      audio.sfx('select');
      this.say('');
      this.refresh();
    };
    kb.on('keydown-UP', () => move(1)); // up the tree = later in the list
    kb.on('keydown-W', () => move(1));
    kb.on('keydown-DOWN', () => move(-1));
    kb.on('keydown-S', () => move(-1));
    kb.on('keydown-ENTER', () => this.buy());
    kb.on('keydown-SPACE', () => {
      audio.sfx('confirm');
      this.cameras.main.fadeOut(250);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Select'));
    });

    this.tweens.add({ targets: this.cursor, alpha: 0.35, duration: 400, yoyo: true, repeat: -1 });
    this.refresh();
  }

  private buy(): void {
    const u = UPGRADES[this.sel];
    const lv = level(this.save, u.id);
    if (lv >= u.costs.length) return audio.sfx('deny'), this.say('Fully evolved.\nCalm down.');
    const cost = u.costs[lv];
    if (this.save.fossils < cost) {
      this.cameras.main.shake(100, 0.004);
      audio.sfx('deny');
      return this.say('Too poor.\nGo die more.');
    }
    this.save.fossils -= cost;
    this.save.upgrades[u.id] = lv + 1;
    writeSave(this.save);
    const [x, y] = NODES[this.sel];
    this.fx.explode(16, x, y - 4);
    audio.sfx('buy');
    this.say(Phaser.Utils.Array.GetRandom(BUY_QUIPS));
    this.refresh();
  }

  private say(msg: string): void {
    this.t.quip.setText(msg);
  }

  private refresh(): void {
    this.drawTree();
    const u = UPGRADES[this.sel];
    const lv = level(this.save, u.id);
    const maxed = lv >= u.costs.length;
    this.t.bank.setText(`${this.save.fossils}`);
    this.t.name.setText(u.name);
    this.t.desc.setText(u.desc);
    this.t.cost.setText(maxed ? 'MAXED' : `COST: ${u.costs[lv]}`);
    this.t.cost.setColor(maxed ? '#a7d66b' : this.save.fossils >= u.costs[lv] ? '#ffe08a' : '#e04050');
    this.t.stats.setText(`BEST ${this.save.best}m  RUNS ${this.save.runs}`);

    // level pips under the name
    this.ui.clear();
    u.costs.forEach((_, i) => {
      this.ui.fillStyle(0x1b1424).fillRect(PANEL_X + 2 + i * 9, 44, 7, 6);
      this.ui.fillStyle(i < lv ? 0xa7d66b : 0x3a2f45).fillRect(PANEL_X + 3 + i * 9, 45, 5, 4);
    });

    // selection brackets
    const [x, y] = NODES[this.sel];
    const c = this.cursor.clear().fillStyle(0xffe08a);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const cx = x + sx * 10, cy = y + sy * 10;
      c.fillRect(cx - (sx > 0 ? 3 : 0), cy, 4, 1).fillRect(cx, cy - (sy > 0 ? 3 : 0), 1, 4);
    }
  }

  /** The tree grows with your purchases: every level adds a leaf cluster. */
  private drawTree(): void {
    const g = this.tree.clear();
    const px = (x: number, y: number, w: number, h: number, color: number) =>
      g.fillStyle(color).fillRect(Math.round(x), Math.round(y), w, h);
    const line = (x0: number, y0: number, x1: number, y1: number, w: number, color: number) => {
      const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= steps; i++) px(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, w, w, color);
    };

    const totalLv = UPGRADES.reduce((n, u) => n + level(this.save, u.id), 0);
    const top = NODES[NODES.length - 1][1] + 6;
    // trunk thickens a little as the tree grows
    const trunkW = 4 + Math.min(3, Math.floor(totalLv / 4));
    for (let y = top; y < 162; y++) {
      const w = trunkW + (y > 140 ? 2 : 0);
      px(TRUNK_X - w / 2, y, w, 1, 0x5a4330);
      px(TRUNK_X - w / 2, y, 1, 1, 0x3e2e22);
    }

    UPGRADES.forEach((u, i) => {
      const [nx, ny] = NODES[i];
      const lv = level(this.save, u.id);
      const max = u.costs.length;
      if (i < NODES.length - 1) line(TRUNK_X, ny + 10, nx, ny, 2, 0x5a4330);

      for (let k = 0; k < lv; k++) {
        const [ox, oy] = LEAF_SPOTS[k];
        px(nx + ox - 3, ny + oy - 2, 7, 5, 0x2f6b3a);
        px(nx + ox - 2, ny + oy - 3, 5, 5, 0x4f9a45);
        px(nx + ox - 1, ny + oy - 3, 3, 1, 0xa7d66b);
      }
      if (lv >= max) {
        // maxed branch bears golden fruit
        px(nx - 1, ny + 3, 3, 3, 0xffe08a);
        px(nx, ny + 3, 1, 1, 0xfffaf0);
      } else {
        const affordable = this.save.fossils >= u.costs[lv];
        px(nx - 2, ny - 2, 4, 4, 0x1b1424);
        px(nx - 1, ny - 1, 2, 2, affordable ? 0xffe08a : 0x8a7a3a);
      }
    });
  }

  private text(x: number, y: number, s: string, color = '#f4f1de'): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT, fontSize: '8px', color, lineSpacing: 4 });
  }
}
