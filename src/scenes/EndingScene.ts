import Phaser from 'phaser';
import { DINOS, FONT, STAGES } from '../data/content';
import { audio } from '../systems/audio';

const W = 320;
const H = 180;

interface EndingData {
  dino: string;
  dist: number;
  newBest: boolean;
  peak: number;
  reward: { found: number; dist: number; size: number; bonus: number; total: number };
  bank: number;
}

/** You reached the meteor. Aftermath: fossil in the rock, a museum, some chickens. */
export class EndingScene extends Phaser.Scene {
  private d!: EndingData;
  private layer!: Phaser.GameObjects.Container;

  constructor() {
    super('Ending');
  }

  init(data: EndingData): void {
    this.d = data;
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2).setBackgroundColor('#000000');
    this.cameras.main.fadeIn(1800, 255, 250, 230);
    this.layer = this.add.container(0, 0);
    audio.music('ending');
    void this.play();
  }

  private async play(): Promise<void> {
    const dino = DINOS[this.d.dino];
    const theropod = this.d.dino === 'trex' || this.d.dino === 'raptor';

    // 1. silence after the impact
    await this.wait(1600);
    await this.type(W / 2, 84, 'Extinction: achieved.');
    await this.wait(1400);

    // 2. buried in the rock
    this.clear();
    const strata = this.add.graphics();
    const bands = [0x3a2f25, 0x4a3a2c, 0x5a4632, 0x3e3328, 0x6a5238, 0x4a3a2c, 0x332a22];
    bands.forEach((c, i) => strata.fillStyle(c).fillRect(0, i * 26, W, 26));
    for (let i = 0; i < 120; i++) strata.fillStyle(0x2a221c).fillRect(Math.random() * W, Math.random() * H, 2, 1);
    const bones = this.add.sprite(W / 2, 100, `${this.d.dino}-bones`).setScale(3).setAngle(80);
    this.layer.add([strata, bones]);
    await this.wait(600);
    await this.type(W / 2, 30, '66 million years later...', '#f4f1de');
    await this.wait(1800);

    // 3. the museum
    this.clear();
    const room = this.add.graphics();
    room.fillStyle(0x2a2438).fillRect(0, 0, W, H);
    room.fillStyle(0x3a3458).fillRect(0, 0, W, 8).fillRect(40, 20, 8, 120).fillRect(272, 20, 8, 120);
    room.fillStyle(0x5a4632).fillRect(0, 140, W, 40);
    room.fillStyle(0x6a5238).fillRect(0, 140, W, 2);
    room.fillStyle(0xffe08a, 0.08).fillTriangle(160, 0, 92, 98, 228, 98); // spotlight
    room.fillStyle(0x6a6488).fillRect(92, 98, 136, 42); // pedestal
    room.fillStyle(0x8a84a8).fillRect(92, 98, 136, 2);
    room.fillStyle(0xc8b890).fillRect(104, 106, 112, 26); // brass plaque
    const skeleton = this.add.sprite(160, 76, `${this.d.dino}-bones`).setScale(2).setAngle(90);
    const plaque = this.add
      .text(160, 108, `${dino.name}\nran ${this.d.dist}m`, { fontFamily: FONT, fontSize: '8px', color: '#1b1424', align: 'center' })
      .setOrigin(0.5, 0);
    this.layer.add([room, skeleton, plaque]);
    await this.wait(900);
    await this.type(W / 2, 22, theropod ? 'Your descendants:' : 'Your descendants: none.', '#f4f1de');

    // a chicken wanders past
    const chicken = this.add.sprite(-12, 146, 'chicken').setScale(2).play('chicken-anim');
    this.layer.add(chicken);
    this.tweens.add({ targets: chicken, x: 64, duration: 2200 });
    this.time.delayedCall(2300, () => chicken.active && chicken.anims.pause());
    await this.wait(2400);
    audio.sfx('type');
    const bawk = this.add.text(chicken.x, 126, 'bawk.', { fontFamily: FONT, fontSize: '8px', color: '#f4f1de' }).setOrigin(0.5);
    this.layer.add(bawk);
    await this.wait(900);
    await this.type(W / 2, 36, theropod ? 'Mostly chickens. You are welcome.' : 'The chickens send their regards.', '#a7d66b');
    await this.wait(2000);

    // 4. the end, ish
    this.clear();
    const r = this.d.reward;
    const end = this.add.text(W / 2, 30, 'THE END', { fontFamily: FONT, fontSize: '24px', color: '#ffe08a' }).setOrigin(0.5);
    this.layer.add(end);
    audio.sfx('slam');
    this.cameras.main.shake(150, 0.004);
    await this.wait(900);
    await this.type(W / 2, 52, '...ish', '#ff8a70');
    await this.wait(500);
    const lines = [
      `${this.d.dist}m${this.d.newBest ? '  NEW BEST!' : ''}   Peak: ${STAGES[this.d.peak].name}`,
      `${r.found} found  +${r.dist} distance  +${r.size} size`,
      `+${r.bonus} for meeting the meteor`,
      `= ${r.total} fossils  (bank ${this.d.bank})`,
    ];
    for (const [i, l] of lines.entries()) {
      const t = this.add
        .text(W / 2, 82 + i * 14, l, { fontFamily: FONT, fontSize: '8px', color: i === 3 ? '#ffe08a' : '#efe2c4' })
        .setOrigin(0.5)
        .setAlpha(0);
      this.layer.add(t);
      this.tweens.add({ targets: t, alpha: 1, duration: 300 });
      audio.sfx('fossil');
      await this.wait(350);
    }
    const next = this.add.text(W / 2, 156, 'SPACE: back to the Nest', { fontFamily: FONT, fontSize: '8px', color: '#8a7a6b' }).setOrigin(0.5);
    this.layer.add(next);
    this.tweens.add({ targets: next, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });
    this.input.keyboard!.once('keydown-SPACE', () => {
      audio.sfx('confirm');
      this.cameras.main.fadeOut(300);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Nest'));
    });
  }

  private type(x: number, y: number, msg: string, color = '#f4f1de'): Promise<void> {
    const t = this.add.text(x, y, '', { fontFamily: FONT, fontSize: '8px', color, align: 'center' }).setOrigin(0.5);
    this.layer.add(t);
    let i = 0;
    return new Promise((resolve) => {
      this.time.addEvent({
        delay: 45, repeat: msg.length - 1,
        callback: () => {
          t.setText(msg.slice(0, ++i));
          if (i % 2 && msg[i - 1] !== ' ') audio.sfx('type');
          if (i >= msg.length) resolve();
        },
      });
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }

  private clear(): void {
    this.layer.removeAll(true);
  }
}
