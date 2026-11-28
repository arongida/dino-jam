import Phaser from 'phaser';
import { generateSprites } from '../sprites/sprites';
import { audio } from '../systems/audio';
import { FONT } from '../data/content';

/** Generates all textures, then waits for a key/click: browsers only allow audio after one. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateSprites(this);
    this.cameras.main.setZoom(2).centerOn(160, 90);
    const t = this.add
      .text(160, 84, 'PRESS ANY KEY', { fontFamily: FONT, fontSize: '8px', color: '#f4f1de' })
      .setOrigin(0.5);
    this.add
      .text(160, 100, '(sound on - M to mute)', { fontFamily: FONT, fontSize: '8px', color: '#6a6488' })
      .setOrigin(0.5);
    this.tweens.add({ targets: t, alpha: 0.2, duration: 500, yoyo: true, repeat: -1 });
    const go = () => {
      audio.unlock();
      this.scene.start('Intro');
    };
    this.input.keyboard!.once('keydown', go);
    this.input.once('pointerdown', go);
  }
}
