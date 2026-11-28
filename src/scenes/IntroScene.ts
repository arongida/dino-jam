import Phaser from 'phaser';
import { DINO_ORDER, DINOS, FONT } from '../data/content';
import { audio } from '../systems/audio';

const W = 320;
const H = 180;

const CARDS: Record<string, { color: number; line: string }> = {
  trex: { color: 0x2f6b3a, line: 'Apex predator.\nCannot clap.' },
  trike: { color: 0x8a5226, line: 'Three horns.\nZero brakes.' },
  raptor: { color: 0x3e4a6e, line: 'Fast. Clever.\nHas seen one movie.' },
  stego: { color: 0x2e6a60, line: 'Walnut brain.\nProud of it.' },
};

/** ~30s skippable cold open: big bang, Earth, anime roll call, meteor. */
export class IntroScene extends Phaser.Scene {
  private skipped = false;
  private layer!: Phaser.GameObjects.Container; // everything per beat, cleared between beats

  constructor() {
    super('Intro');
  }

  init(): void {
    this.skipped = false;
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2).setBackgroundColor('#000000');
    this.layer = this.add.container(0, 0);
    // speed-line listeners must not outlive the scene (skip mid-card, replay later)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.emit('card-done'));
    this.text(W - 6, H - 10, 'any key: skip', '#3a3458').setOrigin(1, 0).setDepth(100);
    this.time.delayedCall(300, () => this.input.keyboard!.once('keydown', () => this.finish()));
    audio.music(null);
    void this.play();
  }

  private async play(): Promise<void> {
    // 1. nothing
    await this.wait(600);
    await this.type(W / 2, 80, 'In the beginning,\nthere was nothing.');
    await this.wait(1200);
    this.clear();
    await this.type(W / 2, 80, 'Then it exploded.');
    await this.wait(500);
    if (this.skipped) return;

    // 2. big bang
    this.clear();
    audio.sfx('boom');
    this.cameras.main.flash(500, 255, 255, 255);
    this.cameras.main.shake(400, 0.006);
    const bang = this.add.particles(W / 2, H / 2, 'star', {
      speed: { min: 30, max: 260 }, lifespan: 2600, scale: { start: 1, end: 0.5 },
      tint: [0xffffff, 0xffe08a, 0xff8a70, 0x8ab4ff], emitting: false,
    });
    bang.explode(260);
    this.layer.add(bang);
    await this.wait(900);
    await this.type(W / 2, 150, 'Classic.');
    await this.wait(1300);
    if (this.skipped) return;

    // 3. Earth forms: dust spirals in, planet appears
    this.clear();
    this.starfield();
    audio.music('title');
    const cx = W / 2, cy = 78;
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, r = 80 + Math.random() * 90;
      const dot = this.add.image(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 'star').setTint(0xc8b890);
      this.layer.add(dot);
      this.tweens.add({
        targets: dot, x: cx + (Math.random() - 0.5) * 30, y: cy + (Math.random() - 0.5) * 30, alpha: 0,
        duration: 1400 + Math.random() * 600, ease: 'Quad.In',
      });
    }
    const planet = this.add.image(cx, cy, 'planet').setScale(0.2).setAlpha(0);
    this.layer.add(planet);
    this.tweens.add({ targets: planet, scale: 1, alpha: 1, delay: 1300, duration: 900, ease: 'Back.Out' });
    await this.wait(2200);
    await this.type(W / 2, 130, '4.5 billion years later,\nsome lizards got ambitious.');
    await this.wait(1500);
    if (this.skipped) return;

    // 4. anime roll call
    audio.music('jungle');
    for (const id of DINO_ORDER) {
      if (this.skipped) return;
      await this.card(id);
    }
    if (this.skipped) return;

    // 5. the meteor
    this.clear();
    this.starfield();
    audio.music(null);
    audio.sfx('whoosh');
    this.time.delayedCall(900, () => audio.sfx('rumble'));
    const earth = this.add.image(W / 2, H + 40, 'planet').setScale(4);
    const rock = this.add.image(W + 20, -20, 'fireball').setScale(1.5);
    const trail = this.add.particles(0, 0, 'ember', { speed: 10, lifespan: 600, frequency: 30, follow: rock });
    this.layer.add([earth, trail, rock]);
    this.tweens.add({ targets: rock, x: 230, y: 40, duration: 2500, ease: 'Sine.Out' });
    await this.wait(1600);
    await this.type(W / 2, 100, 'Anyway.');
    await this.wait(900);
    await this.type(W / 2, 116, 'You have about three minutes.');
    await this.wait(1800);
    this.finish();
  }

  /** One anime character card: speed lines, the dino dashes in, name slams down. */
  private async card(id: string): Promise<void> {
    this.clear();
    const { color, line } = CARDS[id];
    const g = this.add.graphics();
    g.fillStyle(color).fillRect(0, 0, W, H);
    g.fillStyle(0x000000, 0.35).fillTriangle(0, H, W, 40, W, H);
    this.layer.add(g);

    // speed lines streak right to left
    const lines = this.add.graphics();
    this.layer.add(lines);
    const streaks = Array.from({ length: 26 }, () => ({ y: Math.random() * H, x: Math.random() * W, len: 20 + Math.random() * 60 }));
    const tick = () => {
      lines.clear().fillStyle(0xffffff, 0.35);
      for (const s of streaks) {
        s.x -= 14;
        if (s.x + s.len < 0) Object.assign(s, { x: W + Math.random() * 40, y: Math.random() * H });
        lines.fillRect(Math.round(s.x), Math.round(s.y), Math.round(s.len), 1);
      }
    };
    this.events.on(Phaser.Scenes.Events.UPDATE, tick);
    this.events.once('card-done', () => this.events.off(Phaser.Scenes.Events.UPDATE, tick));

    const dino = this.add.sprite(-60, 96, id).setScale(4).setAngle(90).play(`${id}-run`);
    this.layer.add(dino);
    this.tweens.add({ targets: dino, x: 96, duration: 380, ease: 'Back.Out' });
    audio.sfx('dash');
    await this.wait(380);
    this.cameras.main.shake(120, 0.004);
    audio.sfx('slam');

    const name = this.text(220, 60, DINOS[id].name, '#ffe08a').setFontSize(16).setOrigin(0.5).setScale(3).setAlpha(0);
    this.layer.add(name);
    this.tweens.add({ targets: name, scale: 1, alpha: 1, duration: 200, ease: 'Quad.In' });
    await this.wait(250);
    await this.type(220, 96, line, '#f4f1de', 25);
    await this.wait(1300);
    this.events.emit('card-done');
  }

  private starfield(): void {
    const g = this.add.graphics();
    for (let i = 0; i < 70; i++) g.fillStyle(0x6a6488, Math.random()).fillRect(Math.random() * W, Math.random() * H, 1, 1);
    this.layer.add(g);
  }

  /** Typewriter text; resolves when fully typed. */
  private type(x: number, y: number, msg: string, color = '#f4f1de', msPerChar = 40): Promise<void> {
    const t = this.text(x, y, '', color).setOrigin(0.5).setAlign('center');
    this.layer.add(t);
    let i = 0;
    return new Promise((resolve) => {
      if (this.skipped) return resolve();
      this.time.addEvent({
        delay: msPerChar, repeat: msg.length - 1,
        callback: () => {
          t.setText(msg.slice(0, ++i));
          if (i % 2 && msg[i - 1] !== ' ') audio.sfx('type');
          if (i >= msg.length) resolve();
        },
      });
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => (this.skipped ? resolve() : this.time.delayedCall(ms, resolve)));
  }

  private clear(): void {
    this.events.emit('card-done');
    this.layer.removeAll(true);
  }

  private finish(): void {
    if (this.skipped) return;
    this.skipped = true;
    this.cameras.main.fadeOut(400);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Title'));
  }

  private text(x: number, y: number, s: string, color = '#f4f1de'): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT, fontSize: '8px', color, lineSpacing: 5 });
  }
}
