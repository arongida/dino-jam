import Phaser from 'phaser';
import {
  ABILITIES, DINOS, DinoDef, FONT, DEATH_QUIPS, HATCH_QUIPS, SHRINK_QUIPS, STAGES, FOODS,
} from '../data/content';
import { loadSave, writeSave, SaveData } from '../systems/save';
import { runStats, runRewards, RunStats } from '../systems/stats';

// World is 320x180 art pixels; the camera is zoomed 2x (see main.ts) so
// half-step sprite scales still land on whole screen pixels.
const W = 320;
const H = 180;
const WALL = 28;
const MIN_X = WALL + 6;
const MAX_X = W - WALL - 6;
const PLAYER_Y = 132;

const START_SPEED = 55; // world scroll px/s
const MAX_SPEED = 150;
const SPEED_RAMP = 1.1; // px/s gained per second (~90s to max)
const JUMP_HEIGHT = 14;
const JUMP_MS = 560;
const INVULN_MS = 1200;

type Kind = 'boulder' | 'rock' | 'fern' | 'fruit' | 'fossil';

interface Thing extends Phaser.GameObjects.Sprite {
  kind: Kind;
  vx: number;
  extraVy: number;
  r: number; // collision radius
  smashLevel: number; // stage.smash needed to plough through it
  value: number; // food value
  heal: number; // hearts restored when eaten
  launched: boolean; // bowled by a tail spin
  combo: number;
}

export class RunScene extends Phaser.Scene {
  private dino!: DinoDef;
  private save!: SaveData;
  private stats!: RunStats;
  private fossils = 0; // picked up this run
  private fossilTimer = 0;
  private fossilText!: Phaser.GameObjects.Text;
  private abilityText!: Phaser.GameObjects.Text;
  private abilityBar!: Phaser.GameObjects.Graphics;
  private abilityReadyAt = 0;
  private abilityUntil = 0; // active window for charge / dash / spin
  private ring!: Phaser.GameObjects.Graphics;
  private player!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.TileSprite;
  private walls: Phaser.GameObjects.TileSprite[] = [];
  private things: Thing[] = [];
  private hearts: Phaser.GameObjects.Image[] = [];
  private distText!: Phaser.GameObjects.Text;
  private stageText!: Phaser.GameObjects.Text;
  private growBar!: Phaser.GameObjects.Graphics;
  private fx!: Record<'chip' | 'leaf' | 'shell' | 'dust', Phaser.GameObjects.Particles.ParticleEmitter>;

  private keys!: {
    left: Phaser.Input.Keyboard.Key[];
    right: Phaser.Input.Keyboard.Key[];
    jump: Phaser.Input.Keyboard.Key;
    ability: Phaser.Input.Keyboard.Key;
  };

  private speed = START_SPEED;
  private vx = 0;
  private z = 0;
  private jumping = false;
  private hp = 0;
  private stage = 0;
  private peakStage = 0; // highest stage reached this run
  private food = 0;
  private sizeScale = 1; // tweened toward STAGES[stage].scale
  private invulnUntil = 0;
  private distance = 0;
  private obstacleTimer = 0;
  private foodTimer = 0;
  private started = false;
  private dead = false;
  private slowmo = 1; // world time multiplier, dipped for dramatic moments
  private slowTween?: Phaser.Tweens.Tween;

  constructor() {
    super('Run');
  }

  init(data: { dino?: string }): void {
    this.save = loadSave();
    this.dino = DINOS[data.dino ?? this.save.lastDino] ?? DINOS.trex;
    this.stats = runStats(this.dino, this.save);
    Object.assign(this, {
      speed: START_SPEED, vx: 0, z: 0, jumping: false, stage: 0, peakStage: 0, food: 0, sizeScale: 1,
      invulnUntil: 0, distance: 0, obstacleTimer: 1500, foodTimer: 600, started: false, dead: false, slowmo: 1, abilityReadyAt: 0, abilityUntil: 0, fossils: 0, fossilTimer: 5000,
    });
    this.stage = this.peakStage = this.stats.startStage;
    this.food = this.need(this.stage);
    this.sizeScale = STAGES[this.stage].scale;
    this.hp = this.maxHp();
    this.things = [];
    this.hearts = [];
    this.walls = [];
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2);

    this.ground = this.add.tileSprite(0, 0, W, H, 'ground-jungle').setOrigin(0);
    this.walls.push(this.add.tileSprite(0, 0, WALL, H, 'foliage').setOrigin(0).setDepth(5));
    this.walls.push(
      this.add.tileSprite(W - WALL, 0, WALL, H, 'foliage').setOrigin(0).setFlipX(true).setDepth(5),
    );

    this.shadow = this.add.image(W / 2, PLAYER_Y + 2, 'shadow').setAlpha(0.3).setVisible(false);
    this.player = this.add.sprite(W / 2, PLAYER_Y, this.dino.id).setDepth(3).setVisible(false);

    const burst = (tex: string) =>
      this.add.particles(0, 0, tex, {
        speed: { min: 30, max: 90 }, lifespan: 400, gravityY: 120, emitting: false,
      }).setDepth(4);
    this.fx = { chip: burst('chip'), leaf: burst('leaf'), shell: burst('shell'), dust: burst('dust') };

    // HUD
    this.distText = this.text(W - 6, 6, '0m').setOrigin(1, 0).setDepth(10);
    this.growBar = this.add.graphics().setDepth(10);
    this.stageText = this.text(6, 22, STAGES[0].name, '#a7d66b').setDepth(10);
    this.add.image(W - 6, 20, 'fossil').setOrigin(1, 0.5).setDepth(10);
    this.fossilText = this.text(W - 20, 16, '0').setOrigin(1, 0).setDepth(10);
    this.abilityBar = this.add.graphics().setDepth(10);
    this.abilityText = this.text(6, 34, ABILITIES[this.dino.ability].name, '#8a7a6b').setDepth(10);
    this.ring = this.add.graphics().setDepth(4);
    this.refreshHud();

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: [kb.addKey(K.A), kb.addKey(K.LEFT)],
      right: [kb.addKey(K.D), kb.addKey(K.RIGHT)],
      jump: kb.addKey(K.SPACE),
      ability: kb.addKey(K.SHIFT),
    };
    kb.on('keydown-P', () => this.pause());
    // keys released while paused never reached this scene; clear them
    this.events.on(Phaser.Scenes.Events.RESUME, () => kb.resetKeys());
    kb.on('keydown-ESC', () => this.pause());
    // alt-tabbing mid-run shouldn't get you killed
    const onBlur = () => this.pause();
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));

    this.hatch();
  }

  // ---------------------------------------------------------------- intro
  private hatch(): void {
    const egg = this.add.sprite(W / 2, PLAYER_Y, 'egg', 0).setDepth(3);
    const wobble = (delay: number, frame: number) =>
      this.time.delayedCall(delay, () => {
        egg.setFrame(frame);
        this.tweens.add({ targets: egg, x: W / 2 + 1, duration: 40, yoyo: true, repeat: 2 });
      });
    wobble(250, 0);
    wobble(650, 1);
    wobble(1000, 2);
    this.time.delayedCall(1350, () => {
      this.fx.shell.explode(14, egg.x, egg.y);
      egg.destroy();
      this.player.setVisible(true).play(`${this.dino.id}-run`);
      this.shadow.setVisible(true);
      this.popup(Phaser.Utils.Array.GetRandom(HATCH_QUIPS).replace('{name}', this.dino.name), '#f4f1de', 50, 3200);
      const hint = this.text(W / 2, 92, `A/D steer  SPACE jump\nSHIFT ${ABILITIES[this.dino.ability].name}\nEat plants to grow\n\nPress any key to run`, '#c8ec8a')
        .setOrigin(0.5).setAlign('center').setDepth(10);
      this.tweens.add({ targets: hint, alpha: 0.4, duration: 500, yoyo: true, repeat: -1, delay: 1500 });
      // the world waits for you; the fallback timer covers AFK hatchlings
      const go = () => {
        if (this.started) return;
        this.started = true;
        this.tweens.killTweensOf(hint);
        this.tweens.add({ targets: hint, alpha: 0, duration: 300, onComplete: () => hint.destroy() });
      };
      this.time.delayedCall(400, () => this.input.keyboard!.once('keydown', go));
      this.time.delayedCall(4000, go);
    });
  }

  // ---------------------------------------------------------------- loop
  update(time: number, deltaMs: number): void {
    if (!this.started || this.dead) return;
    const dt = (Math.min(deltaMs, 50) / 1000) * this.slowmo;
    const worldMs = deltaMs * this.slowmo;
    const st = STAGES[this.stage];

    // world scroll
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    const charging = this.dino.ability === 'charge' && time < this.abilityUntil;
    const scroll = this.speed * dt * (charging ? 1.8 : 1);
    this.ground.tilePositionY -= scroll;
    for (const w of this.walls) w.tilePositionY -= scroll;
    this.distance += scroll / 16;
    this.distText.setText(`${Math.floor(this.distance)}m`);

    // steering: quick to accelerate, near-instant stop; big dinos turn slower
    const left = this.keys.left.some((k) => k.isDown);
    const right = this.keys.right.some((k) => k.isDown);
    const target = (Number(right) - Number(left)) * this.stats.steer * st.steer;
    if (!charging) this.vx = Phaser.Math.Linear(this.vx, target, Math.min(1, dt * (target === 0 ? 40 : 25)));
    const halfW = 7 * this.sizeScale;
    this.player.x = Phaser.Math.Clamp(this.player.x + this.vx * dt, MIN_X - 6 + halfW, MAX_X + 6 - halfW);

    // jump
    if (Phaser.Input.Keyboard.JustDown(this.keys.jump) && !this.jumping) this.jump();
    if (Phaser.Input.Keyboard.JustDown(this.keys.ability) && time >= this.abilityReadyAt) this.useAbility(time);
    this.drawAbilityBar(time);
    this.player.y = PLAYER_Y - this.z;
    this.player.setScale(this.sizeScale * (1 + this.z / 50));
    this.shadow.setPosition(this.player.x, PLAYER_Y + 2 * this.sizeScale)
      .setScale(this.sizeScale * (1 - this.z / 40));
    this.player.anims.timeScale = (this.speed / START_SPEED) * this.slowmo;

    const abilityOn = time < this.abilityUntil;
    const invuln = time < this.invulnUntil || abilityOn;
    this.player.setAlpha(time < this.invulnUntil && Math.floor(time / 80) % 2 === 0 ? 0.3 : 1);

    // spawning
    const difficulty = (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED); // 0..1
    this.obstacleTimer -= worldMs;
    if (this.obstacleTimer <= 0) {
      this.spawnObstacle(difficulty);
      this.obstacleTimer = Phaser.Math.Linear(1300, 480, difficulty) * Phaser.Math.FloatBetween(0.7, 1.3);
    }
    this.fossilTimer -= worldMs;
    if (this.fossilTimer <= 0) {
      const f = this.spawn('fossil', 'fossil');
      f.r = 5;
      f.setDepth(1);
      this.fossilTimer = Phaser.Math.FloatBetween(3500, 7000);
    }
    this.foodTimer -= worldMs;
    if (this.foodTimer <= 0) {
      this.spawnFood();
      this.foodTimer = Phaser.Math.FloatBetween(450, 1000);
    }

    // move + collide
    const grounded = this.z < 6;
    const playerR = this.dino.radius * this.sizeScale;
    // charge and tail spin plough through everything they touch
    const ploughAll = abilityOn && (this.dino.ability === 'charge' || this.dino.ability === 'spin');
    const reach = this.dino.ability === 'spin' && abilityOn ? 22 * this.sizeScale : playerR;
    for (const t of [...this.things]) {
      if (!t.active) continue; // destroyed earlier this frame by a bowled rock
      if (t.launched) {
        this.updateLaunched(t, dt);
        continue;
      }
      t.y += (this.speed * (charging ? 1.8 : 1) + t.extraVy) * dt;
      t.x += t.vx * dt;
      if (t.x < MIN_X || t.x > MAX_X) {
        t.vx *= -1;
        t.x = Phaser.Math.Clamp(t.x, MIN_X, MAX_X);
      }
      if (t.y > H + 20) {
        this.remove(t);
        continue;
      }
      const d = Phaser.Math.Distance.Between(t.x, t.y, this.player.x, this.player.y);
      if (d > (t.value > 0 || t.kind === 'fossil' ? playerR : reach) + t.r) continue;

      if (t.kind === 'fossil') {
        this.collectFossil(t);
      } else if (t.value > 0) {
        this.eat(t);
      } else if (grounded) {
        if (ploughAll && this.dino.ability === 'spin') {
          this.launch(t);
        } else if (ploughAll || st.smash >= t.smashLevel) {
          this.smash(t, true);
        } else if (!invuln) {
          this.smash(t, false);
          this.takeHit(time, t.kind);
          if (this.dead) return;
        }
      }
    }
  }

  // ---------------------------------------------------------------- spawning
  private spawnObstacle(difficulty: number): void {
    const rolling = Math.random() < 0.45 + difficulty * 0.3;
    const t = this.spawn(rolling ? 'boulder' : 'rock', rolling ? 'boulder' : 'rock');
    if (rolling) {
      t.play('boulder-roll');
      t.vx = Phaser.Math.Between(-25, 25);
      t.extraVy = Phaser.Math.Between(10, 50);
      t.r = 6;
      t.smashLevel = 2;
    } else {
      t.r = 3.5;
      t.smashLevel = 1;
    }
  }

  private spawnFood(): void {
    const roll = Math.random() * (FOODS.fern.weight + FOODS.fruit.weight);
    const kind = roll < FOODS.fern.weight ? 'fern' : 'fruit';
    const t = this.spawn(kind, FOODS[kind].texture);
    t.value = FOODS[kind].value;
    t.heal = FOODS[kind].heal;
    t.r = kind === 'fern' ? 6 : 4;
    t.setDepth(1);
  }

  private spawn(kind: Kind, texture: string): Thing {
    const t = this.add.sprite(Phaser.Math.Between(MIN_X, MAX_X), -12, texture) as Thing;
    Object.assign(t, { kind, vx: 0, extraVy: 0, r: 4, smashLevel: 99, value: 0, heal: 0, launched: false, combo: 0 });
    t.setDepth(2);
    this.things.push(t);
    return t;
  }

  private remove(t: Thing): void {
    this.things.splice(this.things.indexOf(t), 1);
    t.destroy();
  }

  // ---------------------------------------------------------------- actions
  // ---------------------------------------------------------------- abilities
  private useAbility(time: number): void {
    const ab = ABILITIES[this.dino.ability];
    this.abilityReadyAt = time + ab.cooldown * this.stats.cooldownMult;
    switch (this.dino.ability) {
      case 'roar': {
        // a cone straight ahead: clears what's coming, not what's on you
        const range = 120, half = 0.7;
        const { x, y } = this.player;
        this.floater(x, y - 24, 'RAWR', '#ffe08a');
        this.cameras.main.shake(250, 0.012);
        const wave = { r: 8 };
        this.tweens.add({
          targets: wave, r: range, duration: 320, ease: 'Quad.Out',
          onUpdate: () => {
            const a = 1 - wave.r / range;
            this.ring.clear().lineStyle(2, 0xffe08a, a).beginPath()
              .arc(x, y - 10, wave.r, -Math.PI / 2 - half, -Math.PI / 2 + half).strokePath()
              .lineStyle(1, 0xffe08a, a * 0.6).beginPath()
              .arc(x, y - 10, wave.r * 0.7, -Math.PI / 2 - half, -Math.PI / 2 + half).strokePath();
          },
          onComplete: () => this.ring.clear(),
        });
        for (const t of [...this.things]) {
          if (t.value > 0 || t.kind === 'fossil') continue;
          const dx = t.x - x, dy = t.y - (y - 10);
          if (dy < 0 && Math.hypot(dx, dy) < range && Math.abs(Math.atan2(dx, -dy)) < half) this.smash(t, true);
        }
        break;
      }
      case 'charge':
        this.abilityUntil = time + 1400;
        this.floater(this.player.x, this.player.y - 24, 'NO BRAKES', '#ff8a70');
        this.cameras.main.shake(1200, 0.003);
        this.time.addEvent({
          delay: 60, repeat: 18,
          callback: () => this.fx.dust.explode(3, this.player.x, this.player.y + 8 * this.sizeScale),
        });
        break;
      case 'dash': {
        const left = this.keys.left.some((k) => k.isDown);
        const right = this.keys.right.some((k) => k.isDown);
        const dir = right ? 1 : left ? -1 : Math.sign(this.vx) || 1;
        this.abilityUntil = time + 260;
        const halfW = 7 * this.sizeScale;
        const tx = Phaser.Math.Clamp(this.player.x + dir * 56, MIN_X - 6 + halfW, MAX_X + 6 - halfW);
        this.tweens.add({ targets: this.player, x: tx, duration: 140, ease: 'Quad.Out' });
        this.player.setTintFill(0xc8d8ff);
        this.time.delayedCall(140, () => this.player.clearTint());
        this.fx.dust.explode(6, this.player.x, this.player.y);
        break;
      }
      case 'spin':
        this.abilityUntil = time + 500;
        this.tweens.add({ targets: this.player, angle: 360, duration: 500, onComplete: () => this.player.setAngle(0) });
        this.floater(this.player.x, this.player.y - 24, 'WHEEE', '#ffe08a');
        break;
    }
  }

  /** Tail spin doesn't destroy: it bowls the obstacle back up the screen. */
  private launch(t: Thing): void {
    t.launched = true;
    t.combo = 0;
    t.vx = Math.sign(t.x - this.player.x || 1) * Phaser.Math.Between(30, 110);
    t.extraVy = -260;
    t.anims?.stop();
    this.tweens.add({ targets: t, angle: 720, duration: 900 });
    this.fx.chip.explode(4, t.x, t.y);
  }

  private updateLaunched(t: Thing, dt: number): void {
    t.y += t.extraVy * dt;
    t.x += t.vx * dt;
    if (t.x < MIN_X || t.x > MAX_X) {
      t.vx *= -1;
      t.x = Phaser.Math.Clamp(t.x, MIN_X, MAX_X);
    }
    if (t.y < -24) return this.remove(t);
    for (const o of [...this.things]) {
      if (o === t || o.launched || o.value > 0 || o.kind === 'fossil') continue;
      if (Phaser.Math.Distance.Between(t.x, t.y, o.x, o.y) > t.r + o.r) continue;
      t.combo++;
      this.smash(o, true);
      this.fossils += t.combo; // chains pay more
      this.fossilText.setText(`${this.fossils}`);
      this.floater(o.x, o.y - 6, t.combo > 1 ? `STRIKE x${t.combo}! +${t.combo}` : 'STRIKE! +1', '#efe2c4');
    }
  }

  private drawAbilityBar(time: number): void {
    const ab = ABILITIES[this.dino.ability];
    const ready = time >= this.abilityReadyAt;
    const p = ready ? 1 : 1 - (this.abilityReadyAt - time) / (ab.cooldown * this.stats.cooldownMult);
    this.abilityBar.clear()
      .fillStyle(0x1b1424).fillRect(6, 44, 52, 4)
      .fillStyle(ready ? 0xffe08a : 0x6a6488).fillRect(7, 45, Math.round(50 * p), 2);
    this.abilityText.setColor(ready ? '#ffe08a' : '#8a7a6b');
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

  private collectFossil(t: Thing): void {
    this.fx.shell.explode(6, t.x, t.y);
    this.fossils++;
    this.fossilText.setText(`${this.fossils}`);
    this.tweens.add({ targets: this.fossilText, scale: 1.4, duration: 80, yoyo: true });
    this.remove(t);
  }

  private eat(t: Thing): void {
    this.fx.leaf.explode(6, t.x, t.y);
    let gain = t.value;
    if (Math.random() < this.stats.doubleBite) {
      gain *= 2;
      this.fx.leaf.explode(10, t.x, t.y);
      this.floater(t.x, t.y - 6, `CHOMP! +${gain}`, '#ffe08a');
    }
    this.food += gain;
    if (t.heal) {
      this.hp = Math.min(this.maxHp(), this.hp + t.heal);
      this.player.setTintFill(0xff9aa8);
      this.time.delayedCall(90, () => this.player.clearTint());
    }
    this.remove(t);
    while (this.stage < STAGES.length - 1 && this.food >= this.need(this.stage + 1)) this.grow();
    this.refreshHud();
  }

  private grow(): void {
    const prev = STAGES[this.stage];
    this.stage++;
    this.peakStage = Math.max(this.peakStage, this.stage);
    const st = STAGES[this.stage];
    this.hp += st.hpBonus - prev.hpBonus;
    this.tweens.add({ targets: this, sizeScale: st.scale, duration: 450, ease: 'Back.Out' });
    this.player.setTintFill(0xffffff);
    this.time.delayedCall(120, () => this.player.clearTint());
    this.cameras.main.shake(200, 0.006);
    this.popup(`${st.name}!\n${st.quip}`, '#ffe08a', 46);
    this.dramaticSlowmo();
  }

  private smash(t: Thing, ploughed: boolean): void {
    this.fx.chip.explode(ploughed ? 14 : 10, t.x, t.y);
    if (ploughed) this.cameras.main.shake(80, 0.004);
    this.remove(t);
  }

  private takeHit(time: number, cause: string): void {
    this.hp--;
    this.loseGrowth();
    this.refreshHud();
    this.cameras.main.shake(150, 0.02);
    this.invulnUntil = time + INVULN_MS;
    if (this.hp <= 0) this.die(cause);
  }

  /** Getting hit knocks food out of you; drop below your stage and you shrink. */
  private loseGrowth(): void {
    const loss = Math.max(this.stats.hitMin, Math.round(this.food * this.stats.hitLoss));
    this.food = Math.max(0, this.food - loss);
    let shrunk = false;
    while (this.stage > 0 && this.food < this.need(this.stage)) {
      this.stage--;
      shrunk = true;
    }
    if (!shrunk) return;
    const st = STAGES[this.stage];
    this.hp = Math.min(this.hp, this.maxHp());
    this.tweens.add({ targets: this, sizeScale: st.scale, duration: 300, ease: 'Quad.Out' });
    this.dramaticSlowmo();
    this.popup(`${st.name} again.\n${Phaser.Utils.Array.GetRandom(SHRINK_QUIPS)}`, '#ff8a70', 46, 1800);
  }

  /** Anime moment: drop world time to 20%, hold, then ease back to full. */
  private dramaticSlowmo(): void {
    this.slowTween?.stop();
    this.slowmo = 0.2;
    this.slowTween = this.tweens.add({ targets: this, slowmo: 1, delay: 500, duration: 1400, ease: 'Quad.In' });
  }

  private pause(): void {
    if (this.dead || this.scene.isPaused()) return;
    this.scene.pause();
    this.scene.launch('Pause', { dino: this.dino.id });
  }

  /** Food needed to reach a stage for this dino. */
  private need(stage: number): number {
    return Math.round(STAGES[stage].food * this.stats.growthNeed);
  }

  private maxHp(): number {
    return this.stats.maxHp + STAGES[this.stage].hpBonus;
  }

  private die(cause: string): void {
    this.dead = true;
    this.player.anims.stop();
    this.player.setAlpha(1).setTint(0x888888);
    this.cameras.main.shake(300, 0.03);

    // pay out + save before anything can go wrong
    const reward = runRewards(this.fossils, this.distance, this.peakStage);
    const dist = Math.floor(this.distance);
    const newBest = dist > this.save.best;
    this.save.fossils += reward.total;
    this.save.best = Math.max(this.save.best, dist);
    this.save.runs++;
    writeSave(this.save);

    const quip = Phaser.Utils.Array.GetRandom(DEATH_QUIPS[cause] ?? ['You died. Shocking.']);
    this.add.rectangle(0, 0, W, H, 0x12101a, 0.8).setOrigin(0).setDepth(20);
    const lines = [
      this.text(W / 2, 22, 'EXTINCT.', '#e04050').setFontSize(16),
      this.text(W / 2, 42, `Cause of death: ${cause}.`),
      this.text(W / 2, 62, quip, '#a7d66b').setAlign('center'),
      this.text(W / 2, 88, `${dist}m${newBest ? '  NEW BEST!' : ''}   Peak: ${STAGES[this.peakStage].name}`, newBest ? '#ffe08a' : '#f4f1de'),
      this.text(W / 2, 106, `Fossils: ${reward.found} found +${reward.dist} dist +${reward.size} size`, '#efe2c4'),
      this.text(W / 2, 120, `= ${reward.total}  (bank: ${this.save.fossils})`, '#ffe08a'),
      this.text(W / 2, 150, 'SPACE: Nest    R: run again', '#8a7a6b'),
    ];
    lines.forEach((t, i) => {
      t.setOrigin(0.5).setDepth(21).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, delay: 300 + i * 200, duration: 300 });
    });
    this.time.delayedCall(1200, () => {
      const kb = this.input.keyboard!;
      kb.once('keydown-SPACE', () => this.scene.start('Nest'));
      kb.once('keydown-R', () => this.scene.restart({ dino: this.dino.id }));
    });
  }

  // ---------------------------------------------------------------- HUD
  private refreshHud(): void {
    const maxHp = this.maxHp();
    while (this.hearts.length > maxHp) this.hearts.pop()!.destroy();
    while (this.hearts.length < maxHp)
      this.hearts.push(this.add.image(6 + this.hearts.length * 9, 6, 'heart', 0).setOrigin(0).setDepth(10));
    this.hearts.forEach((h, i) => h.setFrame(i < this.hp ? 0 : 1));

    const cur = STAGES[this.stage];
    const next = STAGES[this.stage + 1];
    const p = next ? (this.food - this.need(this.stage)) / (this.need(this.stage + 1) - this.need(this.stage)) : 1;
    this.growBar.clear()
      .fillStyle(0x1b1424).fillRect(6, 15, 52, 5)
      .fillStyle(next ? 0x7cc04f : 0xffe08a).fillRect(7, 16, Math.round(50 * Phaser.Math.Clamp(p, 0, 1)), 3);
    this.stageText.setText(cur.name);
  }

  /** Small text that rises off something and fades. */
  private floater(x: number, y: number, msg: string, color: string): void {
    const t = this.text(x, y, msg, color).setOrigin(0.5).setDepth(11);
    this.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 700, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  private popup(msg: string, color: string, y: number, hold = 2600): void {
    const t = this.text(W / 2, y, msg, color).setOrigin(0.5).setAlign('center').setDepth(12);
    const panel = this.add
      .rectangle(W / 2, y, Math.ceil(t.width) + 12, Math.ceil(t.height) + 8, 0x12101a, 0.7)
      .setDepth(11);
    const group = [t, panel];
    group.forEach((o) => o.setScale(0.6));
    this.tweens.add({ targets: group, scale: 1, duration: 250, ease: 'Back.Out' });
    this.tweens.add({
      targets: group, alpha: 0, y: y - 10, delay: hold, duration: 500,
      onComplete: () => group.forEach((o) => o.destroy()),
    });
  }

  private text(x: number, y: number, s: string, color = '#f4f1de'): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: FONT, fontSize: '8px', color, lineSpacing: 4 });
  }
}
