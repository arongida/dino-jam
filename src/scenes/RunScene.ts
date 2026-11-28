import Phaser from 'phaser';
import { DINOS, DinoDef, FONT, DEATH_QUIPS } from '../data/content';

const W = 320;
const H = 180;
const WALL = 28; // foliage width on each side
const MIN_X = WALL + 6;
const MAX_X = W - WALL - 6;
const PLAYER_Y = 132;

const START_SPEED = 60; // world scroll px/s
const MAX_SPEED = 170;
const SPEED_RAMP = 2.2; // px/s gained per second
const JUMP_HEIGHT = 14;
const JUMP_MS = 560;
const INVULN_MS = 1200;

interface Boulder extends Phaser.GameObjects.Sprite {
  vx: number;
  extraVy: number;
}

export class RunScene extends Phaser.Scene {
  private dino!: DinoDef;
  private player!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.TileSprite;
  private walls: Phaser.GameObjects.TileSprite[] = [];
  private boulders!: Phaser.GameObjects.Group;
  private hearts: Phaser.GameObjects.Image[] = [];
  private distText!: Phaser.GameObjects.Text;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;

  private keys!: {
    left: Phaser.Input.Keyboard.Key[];
    right: Phaser.Input.Keyboard.Key[];
    jump: Phaser.Input.Keyboard.Key;
  };

  private speed = START_SPEED;
  private vx = 0;
  private z = 0; // jump height
  private jumping = false;
  private hp = 0;
  private invulnUntil = 0;
  private distance = 0;
  private spawnTimer = 0;
  private dead = false;

  constructor() {
    super('Run');
  }

  init(data: { dino?: string }): void {
    this.dino = DINOS[data.dino ?? 'trex'];
    this.speed = START_SPEED;
    this.vx = 0;
    this.z = 0;
    this.jumping = false;
    this.hp = this.dino.maxHp;
    this.invulnUntil = 0;
    this.distance = 0;
    this.spawnTimer = 800;
    this.dead = false;
    this.hearts = [];
    this.walls = [];
  }

  create(): void {
    this.ground = this.add.tileSprite(0, 0, W, H, 'ground-jungle').setOrigin(0);
    this.walls.push(this.add.tileSprite(0, 0, WALL, H, 'foliage').setOrigin(0).setDepth(5));
    this.walls.push(
      this.add.tileSprite(W - WALL, 0, WALL, H, 'foliage').setOrigin(0).setFlipX(true).setDepth(5),
    );

    this.boulders = this.add.group();

    this.shadow = this.add.image(W / 2, PLAYER_Y + 2, 'shadow').setAlpha(0.3);
    this.player = this.add.sprite(W / 2, PLAYER_Y, this.dino.texture).play(this.dino.anim).setDepth(3);

    this.chips = this.add.particles(0, 0, 'chip', {
      speed: { min: 30, max: 90 },
      lifespan: 400,
      gravityY: 120,
      quantity: 10,
      emitting: false,
    }).setDepth(4);

    // HUD
    for (let i = 0; i < this.dino.maxHp; i++) {
      this.hearts.push(this.add.image(6 + i * 9, 6, 'heart', 0).setOrigin(0).setDepth(10));
    }
    this.distText = this.text(W - 6, 6, '0m').setOrigin(1, 0).setDepth(10);

    const hint = this.text(W / 2, 70, 'A/D or ARROWS to steer\nSPACE to jump', '#f4f1de')
      .setOrigin(0.5)
      .setDepth(10);
    this.tweens.add({ targets: hint, alpha: 0, delay: 2500, duration: 800, onComplete: () => hint.destroy() });

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: [kb.addKey(K.A), kb.addKey(K.LEFT)],
      right: [kb.addKey(K.D), kb.addKey(K.RIGHT)],
      jump: kb.addKey(K.SPACE),
    };
  }

  update(time: number, deltaMs: number): void {
    if (this.dead) return;
    const dt = Math.min(deltaMs, 50) / 1000;

    // --- world scroll ---
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    this.ground.tilePositionY -= this.speed * dt;
    for (const w of this.walls) w.tilePositionY -= this.speed * dt;
    this.distance += (this.speed * dt) / 16;
    this.distText.setText(`${Math.floor(this.distance)}m`);

    // --- steering (with a bit of inertia, dinos are heavy) ---
    const left = this.keys.left.some((k) => k.isDown);
    const right = this.keys.right.some((k) => k.isDown);
    const target = (Number(right) - Number(left)) * this.dino.steerSpeed;
    // snappy: quick to accelerate, near-instant stop when you let go
    const response = target === 0 ? 40 : 25;
    this.vx = Phaser.Math.Linear(this.vx, target, Math.min(1, dt * response));
    this.player.x = Phaser.Math.Clamp(this.player.x + this.vx * dt, MIN_X, MAX_X);

    // --- jump ---
    if (Phaser.Input.Keyboard.JustDown(this.keys.jump) && !this.jumping) this.jump();
    this.player.y = PLAYER_Y - this.z;
    this.player.setScale(1 + this.z / 50);
    this.shadow.setPosition(this.player.x, PLAYER_Y + 2).setScale(1 - this.z / 40);
    this.player.anims.timeScale = this.speed / START_SPEED;

    // --- invulnerability flicker ---
    const invuln = time < this.invulnUntil;
    this.player.setAlpha(invuln && Math.floor(time / 80) % 2 === 0 ? 0.3 : 1);

    // --- spawning ---
    this.spawnTimer -= deltaMs;
    if (this.spawnTimer <= 0) {
      this.spawnBoulder();
      const t = (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED); // 0..1 difficulty
      this.spawnTimer = Phaser.Math.Linear(1300, 420, t) * Phaser.Math.FloatBetween(0.7, 1.3);
    }

    // --- boulders ---
    for (const obj of this.boulders.getChildren() as Boulder[]) {
      obj.y += (this.speed + obj.extraVy) * dt;
      obj.x += obj.vx * dt;
      if (obj.x < MIN_X || obj.x > MAX_X) {
        obj.vx *= -1;
        obj.x = Phaser.Math.Clamp(obj.x, MIN_X, MAX_X);
      }
      if (obj.y > H + 16) {
        obj.destroy();
        continue;
      }
      const grounded = this.z < 6;
      if (grounded && !invuln) {
        const hit = Phaser.Math.Distance.Between(obj.x, obj.y, this.player.x, this.player.y);
        if (hit < this.dino.radius + 6) {
          this.smash(obj);
          this.takeHit(time, 'boulder');
          if (this.dead) return;
        }
      }
    }
  }

  private jump(): void {
    this.jumping = true;
    this.tweens.add({
      targets: this,
      z: JUMP_HEIGHT,
      duration: JUMP_MS / 2,
      ease: 'Sine.Out',
      yoyo: true,
      onComplete: () => {
        this.jumping = false;
        this.z = 0;
      },
    });
  }

  private spawnBoulder(): void {
    const b = this.add.sprite(
      Phaser.Math.Between(MIN_X, MAX_X),
      -10,
      'boulder',
    ).play('boulder-roll') as Boulder;
    b.vx = Phaser.Math.Between(-25, 25);
    b.extraVy = Phaser.Math.Between(10, 50);
    b.setDepth(2);
    this.boulders.add(b);
  }

  private smash(b: Phaser.GameObjects.Sprite): void {
    this.chips.explode(10, b.x, b.y);
    b.destroy();
  }

  private takeHit(time: number, cause: string): void {
    this.hp--;
    this.hearts[this.hp]?.setFrame(1);
    this.cameras.main.shake(150, 0.02);
    this.invulnUntil = time + INVULN_MS;
    if (this.hp <= 0) this.die(cause);
  }

  private die(cause: string): void {
    this.dead = true;
    this.player.anims.stop();
    this.player.setAlpha(1).setTint(0x888888);
    this.cameras.main.shake(300, 0.03);

    const quips = DEATH_QUIPS[cause] ?? ['You died. Shocking.'];
    const quip = Phaser.Utils.Array.GetRandom(quips);

    this.add.rectangle(0, 0, W, H, 0x12101a, 0.75).setOrigin(0).setDepth(20);
    const lines = [
      this.text(W / 2, 40, 'EXTINCT.', '#e04050').setFontSize(16),
      this.text(W / 2, 66, `Cause of death: ${cause}.`, '#f4f1de'),
      this.text(W / 2, 90, quip, '#a7d66b').setAlign('center'),
      this.text(W / 2, 120, `Distance: ${Math.floor(this.distance)}m`, '#f4f1de'),
      this.text(W / 2, 150, 'SPACE to evolve harder', '#8a7a6b'),
    ];
    lines.forEach((t, i) => {
      t.setOrigin(0.5).setDepth(21).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, delay: 300 + i * 250, duration: 300 });
    });

    this.time.delayedCall(1200, () => {
      this.input.keyboard!.once('keydown-SPACE', () => this.scene.restart({ dino: this.dino.id }));
    });
  }

  private text(x: number, y: number, s: string, color = '#f4f1de'): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, {
      fontFamily: FONT,
      fontSize: '8px',
      color,
      lineSpacing: 4,
    });
  }
}
