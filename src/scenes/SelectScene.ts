import Phaser from 'phaser';
import { ABILITIES, DINOS, DINO_ORDER, FONT } from '../data/content';
import { loadSave, writeSave, SaveData } from '../systems/save';
import { audio } from '../systems/audio';

const W = 320;
const H = 180;
const CARD_W = 62;

/** Pick (or unlock) a dino, then hatch. */
export class SelectScene extends Phaser.Scene {
  private save!: SaveData;
  private sel = 0;
  private starter = false; // first visit: one dino of your choice is free
  private sprites: Phaser.GameObjects.Sprite[] = [];
  private costTexts: Phaser.GameObjects.Text[] = [];
  private frames!: Phaser.GameObjects.Graphics;
  private pips!: Phaser.GameObjects.Graphics;
  private t: Record<'name' | 'blurb' | 'ability' | 'abDesc' | 'action' | 'msg', Phaser.GameObjects.Text> =
    {} as never;

  constructor() {
    super('Select');
  }

  init(): void {
    this.save = loadSave();
    this.starter = this.save.unlocked.length === 0;
    this.sel = Math.max(0, DINO_ORDER.indexOf(this.save.lastDino));
    this.sprites = [];
    this.costTexts = [];
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2).fadeIn(200);
    this.add.rectangle(0, 0, W, H, 0x1c1a2e).setOrigin(0);
    this.text(W / 2, 8, this.starter ? 'PICK YOUR STARTER' : 'PICK YOUR DINO', '#ffe08a').setOrigin(0.5, 0);
    this.frames = this.add.graphics();
    this.pips = this.add.graphics();

    DINO_ORDER.forEach((id, i) => {
      const x = this.cardX(i);
      this.sprites.push(this.add.sprite(x, 48, id));
      this.costTexts.push(this.text(x, 66, '', '#efe2c4').setOrigin(0.5, 0));
    });

    this.t.name = this.text(14, 86, '', '#ffe08a');
    this.t.blurb = this.text(14, 100, '', '#a7d66b');
    this.text(14, 126, 'HP\nSPEED\nGROWTH', '#8a7a6b').setLineSpacing(4);
    this.t.ability = this.text(176, 126, '', '#ffe08a');
    this.t.abDesc = this.text(176, 138, '');
    this.t.msg = this.text(176, 86, '', '#e04050');
    this.t.action = this.text(W / 2, 166, '', '#8a7a6b').setOrigin(0.5, 0);

    const kb = this.input.keyboard!;
    const move = (d: number) => {
      this.sel = (this.sel + d + DINO_ORDER.length) % DINO_ORDER.length;
      audio.sfx('select');
      this.t.msg.setText('');
      this.refresh();
    };
    kb.on('keydown-LEFT', () => move(-1));
    kb.on('keydown-A', () => move(-1));
    kb.on('keydown-RIGHT', () => move(1));
    kb.on('keydown-D', () => move(1));
    kb.on('keydown-SPACE', () => this.confirm());
    kb.on('keydown-ENTER', () => this.confirm());
    kb.on('keydown-ESC', () => !this.starter && this.scene.start('Nest'));
    this.refresh();
  }

  private cardX(i: number): number {
    return W / 2 + (i - (DINO_ORDER.length - 1) / 2) * (CARD_W + 8);
  }

  private unlocked(id: string): boolean {
    return this.starter || this.save.unlocked.includes(id);
  }

  private confirm(): void {
    const dino = DINOS[DINO_ORDER[this.sel]];
    if (!this.unlocked(dino.id)) {
      if (this.save.fossils < dino.cost) {
        this.cameras.main.shake(100, 0.004);
        audio.sfx('deny');
        this.t.msg.setText(`Need ${dino.cost - this.save.fossils}\nmore fossils.`);
        return;
      }
      this.save.fossils -= dino.cost;
      this.save.unlocked.push(dino.id);
      writeSave(this.save);
      this.cameras.main.flash(200, 255, 240, 200);
      audio.sfx('buy');
      this.t.msg.setColor('#a7d66b').setText('De-extincted!');
      this.refresh();
      return;
    }
    if (this.starter) this.save.unlocked.push(dino.id);
    audio.sfx('confirm');
    this.save.lastDino = dino.id;
    writeSave(this.save);
    this.cameras.main.fadeOut(250);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Run', { dino: dino.id }));
  }

  private refresh(): void {
    const dino = DINOS[DINO_ORDER[this.sel]];
    const open = this.unlocked(dino.id);

    // cards
    const g = this.frames.clear();
    DINO_ORDER.forEach((id, i) => {
      const x = this.cardX(i);
      const on = i === this.sel;
      g.fillStyle(on ? 0x3a3458 : 0x26223a).fillRect(x - CARD_W / 2, 24, CARD_W, 54);
      if (on) g.lineStyle(1, 0xffe08a).strokeRect(x - CARD_W / 2 + 0.5, 24.5, CARD_W - 1, 53);
      const s = this.sprites[i];
      if (this.unlocked(id)) {
        s.setTexture(id);
        if (on) s.play(`${id}-run`, true);
        else s.stop().setFrame(0);
      } else {
        s.stop().setTexture(`${id}-locked`);
      }
      this.costTexts[i].setText(this.unlocked(id) ? '' : `${DINOS[id].cost}`);
    });

    // details (locked dinos keep their stats visible so you know what you're buying)
    this.t.name.setText(open ? dino.name : `${dino.name} (LOCKED)`);
    this.t.blurb.setText(dino.blurb);
    const ab = ABILITIES[dino.ability];
    this.t.ability.setText(`SHIFT: ${ab.name}`);
    this.t.abDesc.setText(ab.desc);

    const p = this.pips.clear();
    const rows = [dino.maxHp, Math.round(dino.steerSpeed / 33), Math.round(3 / dino.growthNeed)];
    rows.forEach((n, r) => {
      for (let i = 0; i < 5; i++) {
        p.fillStyle(0x1b1424).fillRect(70 + i * 9, 126 + r * 12, 7, 7);
        p.fillStyle(i < n ? [0xe04050, 0x8ab4ff, 0xa7d66b][r] : 0x3a2f45).fillRect(71 + i * 9, 127 + r * 12, 5, 5);
      }
    });

    this.t.action.setText(
      this.starter
        ? 'L/R pick  SPACE choose (free!)'
        : open
        ? 'L/R pick  SPACE hatch  ESC nest'
        : `L/R pick  SPACE unlock (${dino.cost})  ESC nest`,
    );
  }

  private text(x: number, y: number, s: string, color = '#f4f1de'): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT, fontSize: '8px', color, lineSpacing: 4 });
  }
}
