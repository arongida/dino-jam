import Phaser from 'phaser';
import { FONT } from '../data/content';
import { loadSave } from '../systems/save';
import { audio } from '../systems/audio';

const W = 320;
const H = 180;

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2).setBackgroundColor('#12101a').fadeIn(500);
    audio.music('title');
    const g = this.add.graphics();
    for (let i = 0; i < 80; i++) g.fillStyle(0x6a6488, Math.random()).fillRect(Math.random() * W, Math.random() * H, 1, 1);
    this.add.image(W / 2, H + 60, 'planet').setScale(5);

    // the meteor, patiently waiting
    const rock = this.add.image(262, 28, 'fireball').setScale(1.2);
    this.add.particles(0, 0, 'ember', { speed: 8, lifespan: 500, frequency: 60, follow: rock });
    this.tweens.add({ targets: rock, y: 31, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    const title = this.text(W / 2, 54, 'EXTINCT-ISH', '#ffe08a').setFontSize(24).setOrigin(0.5);
    this.add.text(W / 2 + 2, 56, 'EXTINCT-ISH', { fontFamily: FONT, fontSize: '24px', color: '#a04a26' })
      .setOrigin(0.5).setDepth(-1);
    this.tweens.add({ targets: title, y: 52, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    this.text(W / 2, 82, 'a game about the beginning of the end', '#a7d66b').setOrigin(0.5);

    const start = this.text(W / 2, 120, 'PRESS SPACE', '#f4f1de').setOrigin(0.5);
    this.tweens.add({ targets: start, alpha: 0.2, duration: 500, yoyo: true, repeat: -1 });
    this.text(6, 6, 'I: replay intro', '#6a6488');
    this.text(W - 6, 6, 'M: mute', '#6a6488').setOrigin(1, 0);

    const kb = this.input.keyboard!;
    kb.once('keydown-SPACE', () => {
      audio.sfx('confirm');
      this.cameras.main.fadeOut(250);
      // brand-new players pick a free starter first
      this.cameras.main.once('camerafadeoutcomplete', () =>
        this.scene.start(loadSave().unlocked.length === 0 ? 'Select' : 'Nest'),
      );
    });
    kb.once('keydown-I', () => this.scene.start('Intro'));
  }

  private text(x: number, y: number, s: string, color: string): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT, fontSize: '8px', color });
  }
}
