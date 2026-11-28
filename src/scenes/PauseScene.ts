import Phaser from 'phaser';
import { FONT, PAUSE_QUIPS } from '../data/content';
import { audio } from '../systems/audio';

const W = 320;
const H = 180;

/** Overlay launched on top of the paused Run scene. */
export class PauseScene extends Phaser.Scene {
  private dino = 'trex';
  private index = 0;
  private items: Phaser.GameObjects.Text[] = [];
  private readonly options = [
    { label: 'RESUME', action: () => this.resume() },
    { label: 'RESTART RUN', action: () => this.restart() },
    { label: 'BACK TO NEST', action: () => this.toNest() },
  ];

  constructor() {
    super('Pause');
  }

  init(data: { dino?: string }): void {
    this.dino = data.dino ?? 'trex';
    this.index = 0;
    this.items = [];
  }

  create(): void {
    audio.sfx('pause');
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2);
    this.add.rectangle(0, 0, W, H, 0x12101a, 0.7).setOrigin(0);
    this.text(W / 2, 46, 'PAUSED', '#ffe08a').setFontSize(16);
    this.text(W / 2, 72, Phaser.Utils.Array.GetRandom(PAUSE_QUIPS), '#a7d66b');

    this.options.forEach((o, i) => this.items.push(this.text(W / 2, 100 + i * 14, o.label)));
    this.text(W / 2, 162, 'UP/DOWN  ENTER   P to resume', '#8a7a6b');
    this.text(W / 2, 150, "(quitting forfeits this run's fossils)", '#5e5148');
    this.highlight();

    const kb = this.input.keyboard!;
    const move = (d: number) => {
      this.index = (this.index + d + this.options.length) % this.options.length;
      audio.sfx('select');
      this.highlight();
    };
    kb.on('keydown-UP', () => move(-1));
    kb.on('keydown-W', () => move(-1));
    kb.on('keydown-DOWN', () => move(1));
    kb.on('keydown-S', () => move(1));
    kb.on('keydown-ENTER', () => this.options[this.index].action());
    kb.on('keydown-SPACE', () => this.options[this.index].action());
    kb.on('keydown-P', () => this.resume());
    kb.on('keydown-ESC', () => this.resume());
  }

  private highlight(): void {
    this.items.forEach((t, i) => {
      const on = i === this.index;
      t.setText(on ? `> ${this.options[i].label} <` : this.options[i].label);
      t.setColor(on ? '#ffe08a' : '#f4f1de');
    });
  }

  private resume(): void {
    this.scene.stop();
    this.scene.resume('Run');
  }

  private restart(): void {
    this.scene.stop();
    this.scene.get('Run').scene.restart({ dino: this.dino });
  }

  /** Quitting forfeits the run's fossils. Quitters don't fossilize. */
  private toNest(): void {
    audio.music('title');
    this.scene.stop('Run');
    this.scene.start('Nest');
  }

  private text(x: number, y: number, s: string, color = '#f4f1de'): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: '8px', color, lineSpacing: 4, align: 'center' })
      .setOrigin(0.5);
  }
}
