import Phaser from 'phaser';
import {
  ABILITIES, DINOS, DINO_ORDER, DinoDef, FONT, DEATH_QUIPS, HATCH_QUIPS, SHRINK_QUIPS, STAGES, FOODS,
} from '../data/content';
import { loadSave, writeSave, SaveData } from '../systems/save';
import { audio } from '../systems/audio';
import { BIOMES, METEOR_AT, METEOR_BONUS, HazardKind, EnemyKind } from '../data/biomes';
import { runStats, runRewards, RunStats } from '../systems/stats';

// World is 320x180 art pixels; the camera is zoomed 2x (see main.ts) so
// half-step sprite scales still land on whole screen pixels.
const W = 320;
const H = 180;
const WALL = 28;
const MIN_X = WALL + 6;
const MAX_X = W - WALL - 6;
const PLAYER_Y = 132;

const START_SPEED = 62; // world scroll px/s
const MAX_SPEED = 160;
const SPEED_RAMP = 1.4; // px/s gained per second (~90s to max)
const JUMP_HEIGHT = 14;
const JUMP_MS = 560;
const INVULN_MS = 1200;

type Kind =
  | 'boulder' | 'rock' | 'log' | 'tar' | 'lava' | 'meteorite'
  | 'fern' | 'fruit' | 'fossil'
  | 'mammal' | 'mosquito' | 'ptero' | 'rival' | 'warn';

interface Thing extends Phaser.GameObjects.Sprite {
  kind: Kind;
  vx: number;
  extraVy: number;
  r: number; // collision radius
  smashLevel: number; // stage.smash needed to plough through it
  value: number; // food value
  heal: number; // hearts restored when eaten
  launched: boolean; // bowled by a tail spin
  passed: boolean; // already went by the player (near-miss check done)
  combo: number;
  // hazards / enemies
  terrain: boolean; // tar, lava: can't be smashed, bowled or roared away
  harmless: boolean; // warnings, scared enemies, lava still warming up
  bounce: boolean; // bounces off the side walls
  scrolls: boolean; // moves with the ground
  rect?: { x0: number; x1: number; h: number }; // box collider, x relative to t.x
  timer: number; // ms until onExpire
  onExpire?: () => void;
  onRemove?: () => void; // cleanup for things it owns (fireball, warning mark)
  target?: Thing; // what a mammal is stealing
  fleeing: boolean;
  shadowImg?: Phaser.GameObjects.Image;
}

/** Things that abilities and bowled rocks can't touch. */
const untouchable = (t: Thing) =>
  t.terrain || t.kind === 'warn' || t.kind === 'meteorite' || t.kind === 'fossil' || t.value > 0;

function pick<K extends string>(weights: Partial<Record<K, number>>): K {
  const entries = Object.entries(weights) as [K, number][];
  let r = Math.random() * entries.reduce((n, [, w]) => n + w, 0);
  for (const [k, w] of entries) if ((r -= w) <= 0) return k;
  return entries[0][0];
}

const BIOME_MUSIC = ['jungle', 'swamp', 'volcano', 'fire'];
const BIOME_DECALS = ['jungle', 'swamp', 'volcano', 'fire'];

/** Ground shadow per kind: [scale, y offset]. Flyers cast theirs further below. */
const SHADOWS: Partial<Record<Kind, [number, number]>> = {
  boulder: [1, 5], rock: [0.6, 3], fern: [0.8, 5], fruit: [0.55, 4], fossil: [0.7, 3],
  mammal: [0.8, 4], mosquito: [0.3, 12], ptero: [1.8, 22], rival: [1.3, 2],
};

const CAUSE_NAMES: Record<string, string> = {
  log: 'tree', ptero: 'pterosaur', rival: 'rival dino', meteor: 'THE meteor',
};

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
  private progress!: Phaser.GameObjects.Graphics;
  private enemyTimer = 0;
  private biome = 0;
  private inTar = false;
  private finale = false;
  private hitStopUntil = 0; // brief freeze on impact
  private jumpBufferUntil = 0; // jump pressed slightly before landing
  private squash = { x: 1, y: 1 }; // jump stretch / landing squash
  private lastSteerDir = 0;
  private lunge = { v: 0 }; // forward snap when eating
  private decals: Phaser.GameObjects.Image[] = [];
  private decalTimer = 0;
  private ambient?: Phaser.GameObjects.Particles.ParticleEmitter;
  private skyTint?: Phaser.GameObjects.Rectangle;
  private popupObjs: Phaser.GameObjects.GameObject[] = []; // the notification currently on screen
  private fading: Phaser.GameObjects.TileSprite[] = []; // previous biome, still scrolling while it fades
  private player!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Image;
  private ground!: Phaser.GameObjects.TileSprite;
  private walls: Phaser.GameObjects.TileSprite[] = [];
  private things: Thing[] = [];
  private hearts: Phaser.GameObjects.Image[] = [];
  private distText!: Phaser.GameObjects.Text;
  private stageText!: Phaser.GameObjects.Text;
  private growBar!: Phaser.GameObjects.Graphics;
  private sparkle!: Phaser.GameObjects.Particles.ParticleEmitter;
  private fx!: Record<'chip' | 'leaf' | 'shell' | 'dust' | 'ember', Phaser.GameObjects.Particles.ParticleEmitter>;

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
      invulnUntil: 0, distance: 0, obstacleTimer: 1500, foodTimer: 600, started: false, dead: false, slowmo: 1, abilityReadyAt: 0, abilityUntil: 0, enemyTimer: 4000, biome: 0, inTar: false, finale: false, fossils: 0, fossilTimer: 5000,
    });
    this.stage = this.peakStage = this.stats.startStage;
    this.food = this.need(this.stage);
    this.sizeScale = STAGES[this.stage].scale;
    this.hp = this.maxHp();
    this.things = [];
    this.hearts = [];
    this.walls = [];
    this.fading = [];
    this.popupObjs = [];
    this.hitStopUntil = 0;
    this.jumpBufferUntil = 0;
    this.squash = { x: 1, y: 1 };
    this.lastSteerDir = 0;
    this.lunge = { v: 0 };
    this.decals = [];
    this.decalTimer = 0;
    this.ambient = undefined;
    this.skyTint = undefined;
  }

  create(): void {
    this.cameras.main.setZoom(2).centerOn(W / 2, H / 2);

    this.ground = this.add.tileSprite(0, 0, W, H, BIOMES[0].ground).setOrigin(0);
    this.walls.push(...this.makeWalls(BIOMES[0]).map((w) => w.setDepth(5)));
    for (let i = 0; i < 16; i++) this.spawnDecal(Phaser.Math.Between(0, H));
    this.setAtmosphere(0);

    this.shadow = this.add.image(W / 2, PLAYER_Y + 2, 'shadow').setAlpha(0.3).setVisible(false);
    this.player = this.add.sprite(W / 2, PLAYER_Y, this.dino.id).setDepth(3).setVisible(false);

    const burst = (tex: string) =>
      this.add.particles(0, 0, tex, {
        speed: { min: 30, max: 90 }, lifespan: 400, gravityY: 120, emitting: false,
      }).setDepth(4);
    this.sparkle = this.add.particles(0, 0, 'star', {
      speed: { min: 40, max: 110 }, lifespan: 600, scale: { start: 2, end: 0 },
      tint: [0xffe08a, 0xffffff, 0xa7d66b], emitting: false,
    }).setDepth(4);
    this.fx = { chip: burst('chip'), leaf: burst('leaf'), shell: burst('shell'), dust: burst('dust'), ember: burst('ember') };

    // HUD
    this.distText = this.text(W - 6, 6, '0m').setOrigin(1, 0).setDepth(10);
    this.growBar = this.add.graphics().setDepth(10);
    this.stageText = this.text(6, 22, STAGES[0].name, '#a7d66b').setDepth(10);
    this.add.image(W - 6, 20, 'fossil').setOrigin(1, 0.5).setDepth(10);
    this.fossilText = this.text(W - 20, 16, '0').setOrigin(1, 0).setDepth(10);
    this.abilityBar = this.add.graphics().setDepth(10);
    this.abilityText = this.text(6, 34, ABILITIES[this.dino.ability].name, '#8a7a6b').setDepth(10);
    this.ring = this.add.graphics().setDepth(4);
    this.progress = this.add.graphics().setDepth(10);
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
      audio.sfx('hatch');
      egg.destroy();
      this.player.setVisible(true).play(`${this.dino.id}-run`);
      this.setSquash(0.5, 1.6, 400); // pops out of the shell
      this.shadow.setVisible(true);
      this.popup(Phaser.Utils.Array.GetRandom(HATCH_QUIPS).replace('{name}', this.dino.name), '#f4f1de', 36, 3200);
      const hint = this.text(W / 2, 88, `A/D steer  SPACE jump\nSHIFT ${ABILITIES[this.dino.ability].name}\nEat plants to grow\n\nPress any key to run`, '#c8ec8a')
        .setOrigin(0.5).setAlign('center').setDepth(10);
      this.tweens.add({ targets: hint, alpha: 0.4, duration: 500, yoyo: true, repeat: -1, delay: 1500 });
      // the world waits for you; the fallback timer covers AFK hatchlings
      const go = () => {
        if (this.started) return;
        this.started = true;
        audio.music(BIOME_MUSIC[this.biome]);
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
    if (time < this.hitStopUntil) return;
    const dt = (Math.min(deltaMs, 50) / 1000) * this.slowmo;
    const worldMs = deltaMs * this.slowmo;
    const st = STAGES[this.stage];

    // world scroll
    this.speed = Math.min(MAX_SPEED, this.speed + SPEED_RAMP * dt);
    const charging = this.dino.ability === 'charge' && time < this.abilityUntil;
    const scroll = this.speed * dt * (charging ? 1.8 : 1);
    this.ground.tilePositionY -= scroll;
    for (const w of [...this.walls, ...this.fading]) if (w.active) w.tilePositionY -= scroll;
    this.distance += scroll / 16;
    for (const d of [...this.decals]) {
      d.y += scroll;
      if (d.y > H + 10) {
        d.destroy();
        this.decals.splice(this.decals.indexOf(d), 1);
      }
    }
    this.decalTimer -= worldMs * (charging ? 1.8 : 1);
    if (this.decalTimer <= 0) {
      this.spawnDecal(-8);
      this.decalTimer = Phaser.Math.Between(120, 260) * (START_SPEED / this.speed);
    }
    this.distText.setText(`${Math.floor(this.distance)}m`);

    // steering: quick to accelerate, near-instant stop; big dinos turn slower
    const left = this.keys.left.some((k) => k.isDown);
    const right = this.keys.right.some((k) => k.isDown);
    const target = (Number(right) - Number(left)) * this.stats.steer * st.steer * (this.inTar ? 0.35 : 1);
    if (!charging) this.vx = Phaser.Math.Linear(this.vx, target, Math.min(1, dt * (target === 0 ? 40 : 25)));
    const halfW = 7 * this.sizeScale;
    this.player.x = Phaser.Math.Clamp(this.player.x + this.vx * dt, MIN_X - 6 + halfW, MAX_X + 6 - halfW);
    // kick up dirt on sharp direction changes, lean into turns
    const dir = Math.sign(target);
    if (dir !== 0 && dir !== this.lastSteerDir && this.z < 2) {
      this.fx.dust.explode(4, this.player.x - dir * 4 * this.sizeScale, PLAYER_Y + 6 * this.sizeScale);
    }
    if (dir !== 0) this.lastSteerDir = dir;
    const spinning = this.dino.ability === 'spin' && time < this.abilityUntil;
    if (!spinning) this.player.setAngle((this.vx / this.stats.steer) * 6);

    // jump
    if (Phaser.Input.Keyboard.JustDown(this.keys.jump)) {
      if (!this.jumping && !this.inTar) this.jump();
      else this.jumpBufferUntil = time + 160; // still airborne: jump again on landing
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.ability) && time >= this.abilityReadyAt) this.useAbility(time);
    this.drawAbilityBar(time);
    this.player.y = PLAYER_Y - this.z - this.lunge.v * this.sizeScale;
    const lift = 1 + this.z / 50;
    this.player.setScale(this.sizeScale * lift * this.squash.x, this.sizeScale * lift * this.squash.y);
    this.shadow.setPosition(this.player.x, PLAYER_Y + 2 * this.sizeScale)
      .setScale(this.sizeScale * (1 - this.z / 40));
    this.player.anims.timeScale = (this.speed / START_SPEED) * this.slowmo;

    const abilityOn = time < this.abilityUntil;
    const invuln = time < this.invulnUntil || abilityOn;
    this.player.setAlpha(time < this.invulnUntil && Math.floor(time / 80) % 2 === 0 ? 0.3 : 1);

    // biomes + the inevitable
    const next = BIOMES[this.biome + 1];
    if (next && this.distance >= next.start) this.enterBiome(this.biome + 1);
    this.drawProgress();
    if (!this.finale && this.distance >= METEOR_AT) return this.theMeteor();

    // spawning
    const biome = BIOMES[this.biome];
    const difficulty = (this.speed - START_SPEED) / (MAX_SPEED - START_SPEED); // 0..1
    this.obstacleTimer -= worldMs;
    if (this.obstacleTimer <= 0) {
      this.spawnHazard(pick(biome.hazards), difficulty);
      this.obstacleTimer = Phaser.Math.Linear(1050, 460, difficulty) * Phaser.Math.FloatBetween(0.7, 1.3);
    }
    this.enemyTimer -= worldMs;
    if (this.enemyTimer <= 0) {
      this.spawnEnemy(pick(biome.enemies));
      this.enemyTimer = Phaser.Math.Between(...biome.enemyEvery);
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
    const groundSpeed = this.speed * (charging ? 1.8 : 1);
    let inTar = false;
    for (const t of [...this.things]) {
      if (!t.active) continue; // destroyed earlier this frame
      if (t.launched) {
        this.updateLaunched(t, dt);
        continue;
      }
      this.move(t, dt, groundSpeed);
      this.syncShadow(t);
      if ((t.kind === 'boulder' || t.kind === 'rival') && !t.harmless) this.bulldoze(t);
      if (t.timer > 0) {
        t.timer -= worldMs;
        if (t.timer <= 0) t.onExpire?.();
        if (!t.active) continue;
      }
      if (t.y > H + 30 || t.y < -80 || t.x < -40 || t.x > W + 40) {
        this.remove(t);
        continue;
      }
      if (t.harmless) continue;
      this.checkNearMiss(t, grounded, invuln, playerR);
      const food = t.value > 0 || t.kind === 'fossil' || t.kind === 'mammal';
      if (!this.overlaps(t, food || t.terrain ? playerR : reach)) continue;

      switch (t.kind) {
        case 'fossil': this.collectFossil(t); break;
        case 'fern': case 'fruit': this.eat(t); break;
        case 'mammal': this.eatCritter(t); break;
        case 'tar': if (grounded && !charging) inTar = true; break;
        case 'lava':
          if (grounded && !invuln) this.takeHit(time, 'lava', t);
          break;
        case 'mosquito':
          if (abilityOn || !grounded) this.swat(t); // jumping shakes them off
          else if (!invuln) this.bitten(t);
          break;
        case 'ptero': // flying: jumping doesn't help
          if (ploughAll) this.smash(t, true);
          else if (!invuln) this.takeHit(time, 'ptero', t);
          break;
        default:
          if (!grounded) break;
          if (ploughAll && this.dino.ability === 'spin') this.launch(t);
          else if (ploughAll || st.smash >= t.smashLevel) this.smash(t, true);
          else if (!invuln) {
            if (t.kind !== 'rival') this.smash(t, false);
            this.takeHit(time, t.kind, t);
          }
      }
      if (this.dead) return;
    }
    if (inTar && !this.inTar) audio.sfx('glorp'),  this.floater(this.player.x, this.player.y - 20, 'glorp', '#8a7a9a');
    this.inTar = inTar;
  }

  // ---------------------------------------------------------------- movement
  private move(t: Thing, dt: number, g: number): void {
    switch (t.kind) {
      case 'mosquito': {
        const dx = this.player.x - t.x, dy = this.player.y - t.y, d = Math.max(1, Math.hypot(dx, dy));
        t.x += (dx / d) * 48 * dt;
        t.y += (g * 0.3 + (dy / d) * 48) * dt;
        t.setFlipX(dx < 0);
        return;
      }
      case 'ptero':
        t.y += 290 * dt;
        return;
      case 'mammal':
        return this.moveMammal(t, dt, g);
      case 'warn':
        if (t.scrolls) t.y += g * dt;
        return;
    }
    if (t.scrolls) t.y += (g + t.extraVy) * dt;
    t.x += t.vx * dt;
    if (t.bounce && (t.x < MIN_X || t.x > MAX_X)) {
      t.vx *= -1;
      t.x = Phaser.Math.Clamp(t.x, MIN_X, MAX_X);
    }
  }

  /** Smug mammals steal the nearest plant ahead of you, then run for the wall. */
  private moveMammal(t: Thing, dt: number, g: number): void {
    t.y += g * dt;
    if (!t.fleeing && !t.target?.active) {
      t.target = this.things
        .filter((o) => (o.kind === 'fern' || o.kind === 'fruit') && o.y > 0 && o.y < this.player.y - 30)
        .sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
      if (!t.target) this.flee(t);
    }
    if (!t.fleeing && t.target) {
      const dx = t.target.x - t.x, dy = t.target.y - t.y, d = Math.max(1, Math.hypot(dx, dy));
      t.x += (dx / d) * 80 * dt;
      t.y += (dy / d) * 80 * dt;
      t.setFlipX(dx < 0);
      if (d < 5) {
        this.remove(t.target);
        this.floater(t.x, t.y - 8, 'mine.', '#c8b890');
        this.flee(t);
      }
      return;
    }
    t.x += t.vx * dt;
  }

  /** Boulders flatten critters; charging rivals plough through obstacles. */
  private bulldoze(t: Thing): void {
    for (const o of [...this.things]) {
      if (o === t || !o.active || o.launched || o.harmless) continue;
      const hitsIt = t.kind === 'boulder' ? o.kind === 'mammal' : ['rock', 'boulder', 'log'].includes(o.kind);
      if (!hitsIt) continue;
      const near = o.rect
        ? t.x > o.x + o.rect.x0 - t.r && t.x < o.x + o.rect.x1 + t.r && Math.abs(t.y - o.y) < o.rect.h + t.r
        : Phaser.Math.Distance.Between(t.x, t.y, o.x, o.y) < t.r + o.r;
      if (!near) continue;
      if (o.kind === 'mammal') {
        this.floater(o.x, o.y - 8, 'squish', '#c8b890');
        audio.sfx('stomp');
        this.fx.chip.explode(5, o.x, o.y);
        this.remove(o);
      } else this.smash(o, true);
    }
  }

  private syncShadow(t: Thing): void {
    if (!t.shadowImg) return;
    const off = SHADOWS[t.kind]?.[1] ?? 3;
    t.shadowImg.setPosition(t.x, t.y + off * (t.launched ? 2.5 : 1)).setVisible(t.visible);
  }

  private makeWalls(b: (typeof BIOMES)[number]): Phaser.GameObjects.TileSprite[] {
    const edge = `edge-${b.wall}`;
    return [
      this.add.tileSprite(0, 0, WALL, H, b.wall).setOrigin(0),
      this.add.tileSprite(W - WALL, 0, WALL, H, b.wall).setOrigin(0).setFlipX(true),
      // ragged overhang so the playfield doesn't end in a ruler-straight line
      this.add.tileSprite(WALL, 0, 12, H, edge).setOrigin(0),
      this.add.tileSprite(W - WALL - 12, 0, 12, H, edge).setOrigin(0).setFlipX(true),
    ].map((w) => w.setTint(b.wallTint));
  }

  /** Purely decorative ground clutter; scrolls with the floor, never collides. */
  private spawnDecal(y: number): void {
    const d = this.add
      .image(Phaser.Math.Between(MIN_X - 4, MAX_X + 4), y, `decal-${BIOME_DECALS[this.biome]}`, Phaser.Math.Between(0, 3))
      .setDepth(0.6)
      .setFlipX(Math.random() < 0.5);
    this.decals.push(d);
  }

  /** Per-biome ambience: fireflies, swamp fog, rising embers, falling ash + a colour wash. */
  private setAtmosphere(i: number): void {
    this.ambient?.stop();
    const old = this.ambient;
    this.time.delayedCall(5000, () => old?.destroy());
    const zone = (x: number, y: number, w: number, h: number) =>
      ({ type: 'random', source: new Phaser.Geom.Rectangle(x, y, w, h), quantity: 1 }) as Phaser.Types.GameObjects.Particles.EmitZoneData;
    const configs: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig[] = [
      { // fern jungle: fireflies
        emitZone: zone(MIN_X, 20, MAX_X - MIN_X, H - 20), speed: { min: 3, max: 12 }, lifespan: 2600,
        alpha: { start: 0.9, end: 0 }, tint: [0xd8ff80, 0xffe08a], frequency: 220,
      },
      { // swamp: low fog
        emitZone: zone(MIN_X - 20, 0, MAX_X - MIN_X + 40, H), speedX: { min: -10, max: 10 }, speedY: { min: 15, max: 30 },
        lifespan: 5000, alpha: { start: 0.55, end: 0 }, scale: { min: 1, max: 2.2 }, frequency: 350,
      },
      { // volcanic plains: embers drifting up
        emitZone: zone(MIN_X, H - 30, MAX_X - MIN_X, 30), speedY: { min: -45, max: -15 }, speedX: { min: -12, max: 12 },
        lifespan: 3200, alpha: { start: 1, end: 0 }, frequency: 110,
      },
      { // the sky is on fire: ash falling
        emitZone: zone(0, -5, W, 5), speedY: { min: 25, max: 55 }, speedX: { min: -20, max: 5 },
        lifespan: 4000, alpha: { start: 0.8, end: 0.2 }, tint: 0x9a9090, frequency: 45,
      },
    ];
    const tex = ['star', 'fog', 'ember', 'star'][i];
    this.ambient = this.add.particles(0, 0, tex, configs[i]).setDepth(8);

    const wash: [number, number][] = [[0x000000, 0], [0x1a3a28, 0.14], [0x3a1000, 0.14], [0x6a0a00, 0.2]];
    const [color, alpha] = wash[i];
    this.skyTint?.destroy();
    this.skyTint = this.add.rectangle(0, 0, W, H, color, 1).setOrigin(0).setDepth(8.5).setAlpha(0);
    this.tweens.add({ targets: this.skyTint, alpha, duration: 1500 });
    if (i === 3) this.tweens.add({ targets: this.skyTint, alpha: 0.28, duration: 1400, yoyo: true, repeat: -1, delay: 1500 });
  }

  private flee(t: Thing): void {
    t.fleeing = true;
    t.target = undefined;
    t.vx = (t.x < W / 2 ? -1 : 1) * 110;
    t.setFlipX(t.vx < 0);
  }

  private overlaps(t: Thing, r: number): boolean {
    if (t.rect) {
      const cx = Phaser.Math.Clamp(this.player.x, t.x + t.rect.x0, t.x + t.rect.x1);
      const cy = Phaser.Math.Clamp(this.player.y, t.y - t.rect.h, t.y + t.rect.h);
      return Math.hypot(this.player.x - cx, this.player.y - cy) < r;
    }
    return Phaser.Math.Distance.Between(t.x, t.y, this.player.x, this.player.y) < r + t.r;
  }

  // ---------------------------------------------------------------- biomes
  private enterBiome(i: number): void {
    this.biome = i;
    audio.music(BIOME_MUSIC[i]);
    const b = BIOMES[i];
    const ground = this.add.tileSprite(0, 0, W, H, b.ground).setOrigin(0).setAlpha(0).setDepth(0.5);
    ground.tilePositionY = this.ground.tilePositionY;
    const walls = this.makeWalls(b).map((w) => w.setAlpha(0).setDepth(5.5));
    this.setAtmosphere(i);
    const old = [this.ground, ...this.walls];
    this.fading = old;
    this.tweens.add({
      targets: [ground, ...walls], alpha: 1, duration: 1500,
      onComplete: () => {
        old.forEach((o) => o.destroy());
        this.fading = [];
        ground.setDepth(0);
        walls.forEach((w) => w.setDepth(5));
      },
    });
    this.ground = ground;
    this.walls = walls;
    this.popup(`${b.name}\n${b.quip}`, '#ffe08a', 46, 2400);
  }

  /** Top-centre strip: how far until the meteor, coloured by biome. */
  private drawProgress(): void {
    const x0 = 110, w = 100, y = 4;
    const g = this.progress.clear().fillStyle(0x1b1424).fillRect(x0 - 1, y - 1, w + 2, 5);
    const colors = [0x4f9a45, 0x4c6a40, 0xc0482a, 0xffb050];
    BIOMES.forEach((b, i) => {
      const a = b.start / METEOR_AT, e = (BIOMES[i + 1]?.start ?? METEOR_AT) / METEOR_AT;
      g.fillStyle(colors[i], 0.5).fillRect(x0 + a * w, y, (e - a) * w, 3);
    });
    const p = Math.min(1, this.distance / METEOR_AT);
    g.fillStyle(colors[this.biome]).fillRect(x0, y, p * w, 3);
    g.fillStyle(0xf4f1de).fillRect(x0 + p * w - 1, y - 2, 2, 7);
    g.fillStyle(0xff8a70).fillRect(x0 + w - 1, y - 1, 3, 5); // the meteor
  }

  private theMeteor(): void {
    this.finale = true;
    this.started = false; // freeze the world
    const fb = this.add.image(W + 40, -60, 'fireball').setScale(8).setDepth(15);
    this.cameras.main.shake(1400, 0.003);
    this.popup("IT'S HERE.", '#ff8a70', 60, 900);
    audio.music(null);
    audio.sfx('rumble');
    this.time.delayedCall(800, () => audio.sfx('boom'));
    this.tweens.add({
      targets: fb, x: this.player.x, y: this.player.y, scale: 16, duration: 1300, ease: 'Quad.In',
      onComplete: () => {
        this.cameras.main.flash(900, 255, 250, 230);
        fb.destroy();
        this.die('meteor');
      },
    });
  }

  // ---------------------------------------------------------------- spawning
  private spawnHazard(kind: HazardKind, difficulty: number): void {
    switch (kind) {
      case 'boulder': {
        const t = this.spawn('boulder', 'boulder');
        t.play('boulder-roll');
        Object.assign(t, { vx: Phaser.Math.Between(-25, 25), extraVy: Phaser.Math.Between(10, 50) * (1 + difficulty * 0.5), r: 6, smashLevel: 2, bounce: true });
        return;
      }
      case 'rock': {
        const t = this.spawn('rock', 'rock');
        Object.assign(t, { r: 3.5, smashLevel: 1 });
        return;
      }
      case 'log': {
        const left = Math.random() < 0.5;
        // a standing tree (canopy from above) creaks at the wall, then falls across the path
        const t = this.spawn('log', 'treetop');
        t.x = left ? WALL + 8 : W - WALL - 8;
        Object.assign(t, { smashLevel: 2, harmless: true });
        t.setDepth(6); // canopy overhangs the jungle wall until it falls
        const sway = this.tweens.add({ targets: t, x: t.x + (left ? 2 : -2), duration: 90, yoyo: true, repeat: -1 });
        // fall once it is well on screen, whatever the speed
        t.timer = Math.max(500, ((55 - t.y) / this.speed) * 1000);
        audio.sfx('creak');
        t.onExpire = () => {
          sway.stop();
          t.setTexture('log').setPosition(left ? WALL : W - WALL, t.y).setDepth(2);
          t.setOrigin(left ? 0 : 1, 0.5).setFlipX(!left).setScale(0.1, 1);
          const sync = () => {
            const len = 104 * t.scaleX;
            t.rect = left ? { x0: 0, x1: len, h: 3 } : { x0: -len, x1: 0, h: 3 };
          };
          sync();
          this.tweens.add({
            targets: t, scaleX: 1, duration: 380, ease: 'Quad.In', onUpdate: sync,
            onComplete: () => {
              sync();
              t.harmless = false;
              audio.sfx('thud');
              this.cameras.main.shake(90, 0.003);
              this.fx.leaf.explode(12, left ? WALL + 100 : W - WALL - 100, t.y);
            },
          });
        };
        return;
      }
      case 'tar': {
        const t = this.spawn('tar', 'tar');
        t.play('tar-anim');
        Object.assign(t, { terrain: true, rect: { x0: -13, x1: 13, h: 4 } });
        t.setDepth(0.8);
        return;
      }
      case 'lava': {
        const left = Math.random() < 0.5;
        const len = Phaser.Math.Between(70, 130);
        const t = this.spawn('lava', 'lava');
        t.x = left ? WALL : W - WALL;
        t.setOrigin(left ? 0 : 1, 0.5).setDepth(0.8);
        Object.assign(t, { terrain: true, harmless: true });
        const crop = (w: number) => {
          t.setCrop(left ? 0 : 140 - w, 0, w, 10);
          t.rect = left ? { x0: 0, x1: w, h: 3 } : { x0: -w, x1: 0, h: 3 };
        };
        // starts pouring out of the wall as soon as it is on screen
        crop(0);
        t.timer = Math.max(150, ((20 - t.y) / this.speed) * 1000);
        t.onExpire = () => {
          t.harmless = false;
          audio.sfx('sizzle');
          const flow = { w: 0 };
          this.tweens.add({ targets: flow, w: len, duration: 700, ease: 'Sine.Out', onUpdate: () => t.active && crop(flow.w) });
          // molten glow pulse while it sits there
          const glow = { v: 0 };
          this.tweens.add({
            targets: glow, v: 1, duration: 450, yoyo: true, repeat: -1,
            onUpdate: () => t.active && t.setTint(Phaser.Display.Color.GetColor(255, 255 - glow.v * 70, 255 - glow.v * 150)),
          });
        };
        return;
      }
      case 'meteorite': {
        // aimed at a spot near you on screen (not on the scrolling ground), so it always lands
        const x = Phaser.Math.Clamp(this.player.x + Phaser.Math.Between(-45, 45), MIN_X, MAX_X);
        const t = this.spawn('meteorite', 'shadow');
        t.setPosition(x, PLAYER_Y + Phaser.Math.Between(-40, 10)).setAlpha(0.45).setScale(0.3).setDepth(0.9);
        Object.assign(t, { harmless: true, scrolls: false, timer: 1250 });
        this.tweens.add({ targets: t, scale: 2.2, duration: 1250 });
        const fb = this.add.image(-99, -99, 'fireball').setDepth(14);
        const p = { v: 0 };
        this.tweens.add({
          targets: p, v: 1, delay: 800, duration: 450, ease: 'Quad.In',
          onUpdate: () => fb.active && fb.setPosition(t.x + 60 * (1 - p.v), t.y - 130 * (1 - p.v)),
        });
        t.onRemove = () => fb.destroy();
        t.onExpire = () => {
          this.impact(t.x, t.y);
          this.remove(t);
        };
        return;
      }
    }
  }

  private impact(x: number, y: number): void {
    this.fx.ember.explode(18, x, y);
    audio.sfx('impact');
    this.cameras.main.shake(100, 0.002);
    for (const o of [...this.things])
      if (!untouchable(o) && Phaser.Math.Distance.Between(o.x, o.y, x, y) < 18) this.smash(o, true);
    const now = this.game.loop.time; // same clock update() uses for invuln
    const invuln = now < this.invulnUntil || now < this.abilityUntil;
    if (!invuln && Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) < 16 + this.dino.radius * this.sizeScale)
      this.takeHit(now, 'meteorite', { x });
  }

  private spawnEnemy(kind: EnemyKind): void {
    switch (kind) {
      case 'mammal': {
        const left = Math.random() < 0.5;
        const t = this.spawn('mammal', 'mammal');
        t.play('mammal-anim');
        t.setPosition(left ? WALL : W - WALL, Phaser.Math.Between(10, 60));
        t.r = 5;
        t.value = 3; // crunchy
        return;
      }
      case 'mosquito': {
        const cx = Phaser.Math.Between(MIN_X + 20, MAX_X - 20);
        for (let i = 0; i < 3; i++) {
          const t = this.spawn('mosquito', 'mosquito');
          t.play('mosquito-anim');
          t.setPosition(cx + Phaser.Math.Between(-14, 14), -10 - i * 8).setDepth(6);
          Object.assign(t, { r: 3, scrolls: false });
        }
        return;
      }
      case 'ptero': {
        // its shadow darkens your lane first, then it dives down that lane
        const x = this.player.x;
        const sh = this.spawn('warn', 'shadow');
        sh.setPosition(x, PLAYER_Y - 30).setScale(0.6, 1).setAlpha(0.15).setDepth(0.9);
        Object.assign(sh, { harmless: true, scrolls: false, timer: 950 });
        this.tweens.add({ targets: sh, scaleX: 2.6, scaleY: 1.8, alpha: 0.45, duration: 950, ease: 'Quad.In' });
        audio.sfx('screech');
        sh.onExpire = () => {
          this.remove(sh);
          const t = this.spawn('ptero', 'ptero');
          t.play('ptero-anim');
          t.setPosition(x, -14).setDepth(7);
          Object.assign(t, { r: 7, scrolls: false });
        };
        return;
      }
      case 'rival': {
        const left = Math.random() < 0.5;
        const y = Phaser.Math.Between(PLAYER_Y - 45, PLAYER_Y + 5);
        // peeks out of the jungle, paws the dirt, then charges across your row
        const others = DINO_ORDER.filter((d) => d !== this.dino.id);
        const t = this.spawn('rival', Phaser.Utils.Array.GetRandom(others));
        t.play(`${t.texture.key}-run`);
        const edge = left ? WALL + 2 : W - WALL - 2;
        t.setPosition(edge, y).setAngle(left ? 90 : -90).setTint(0xff8080).setDepth(6);
        Object.assign(t, { r: 7, smashLevel: 2, scrolls: false, harmless: true, timer: 950 });
        const paw = this.tweens.add({ targets: t, x: edge + (left ? -3 : 3), duration: 110, yoyo: true, repeat: -1 });
        const dust = this.time.addEvent({
          delay: 90, repeat: 9,
          callback: () => t.active && this.fx.dust.explode(3, edge + (left ? 6 : -6), y + Phaser.Math.Between(-4, 4)),
        });
        audio.sfx('snort');
        t.onRemove = () => dust.remove();
        t.onExpire = () => {
          paw.stop();
          dust.remove();
          t.setDepth(2);
          Object.assign(t, { harmless: false, vx: left ? 230 : -230 });
          audio.sfx('charge');
        };
        return;
      }
    }
  }

  private eatCritter(t: Thing): void {
    this.floater(t.x, t.y - 8, 'CRUNCH', '#ffe08a');
    audio.sfx('crunch');
    this.eat(t);
  }

  /** Mosquitoes don't hurt; they drink your growth. */
  private bitten(t: Thing): void {
    this.floater(t.x, t.y - 8, 'bzzt -4', '#e04050');
    audio.sfx('bzz');
    this.remove(t);
    this.food = Math.max(0, this.food - 4);
    const prevStage = this.stage;
    while (this.stage > 0 && this.food < this.need(this.stage)) this.stage--;
    if (this.stage !== prevStage) this.shrinkTo();
    this.refreshHud();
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
    Object.assign(t, {
      kind, vx: 0, extraVy: 0, r: 4, smashLevel: 99, value: 0, heal: 0, launched: false, combo: 0, passed: false,
      terrain: false, harmless: false, bounce: false, scrolls: true, rect: undefined, timer: 0,
      onExpire: undefined, onRemove: undefined, target: undefined, fleeing: false,
    });
    t.setDepth(2);
    const sh = SHADOWS[kind];
    if (sh) t.shadowImg = this.add.image(t.x, t.y, 'shadow').setAlpha(0.25).setScale(sh[0], sh[0] * 0.8).setDepth(0.85);
    this.things.push(t);
    return t;
  }

  private remove(t: Thing): void {
    t.onRemove?.();
    t.onRemove = undefined;
    t.shadowImg?.destroy();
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
        audio.sfx('roar');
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
          const dx = t.x - x, dy = t.y - (y - 10);
          if (!(dy < 0 && Math.hypot(dx, dy) < range && Math.abs(Math.atan2(dx, -dy)) < half)) continue;
          if (t.kind === 'mammal') {
            this.flee(t); // scared off, and too scared to be eaten
            t.harmless = true;
          } else if (!untouchable(t)) this.smash(t, true);
        }
        break;
      }
      case 'charge':
        audio.sfx('charge');
        this.abilityUntil = time + 1400;
        this.floater(this.player.x, this.player.y - 24, 'NO BRAKES', '#ff8a70');
        this.cameras.main.shake(1200, 0.003);
        this.time.addEvent({
          delay: 60, repeat: 18,
          callback: () => this.fx.dust.explode(3, this.player.x, this.player.y + 8 * this.sizeScale),
        });
        break;
      case 'dash': {
        audio.sfx('dash');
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
        audio.sfx('spin');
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
    this.syncShadow(t);
    if (t.x < MIN_X || t.x > MAX_X) {
      t.vx *= -1;
      t.x = Phaser.Math.Clamp(t.x, MIN_X, MAX_X);
    }
    if (t.y < -24) return this.remove(t);
    for (const o of [...this.things]) {
      if (o === t || o.launched || untouchable(o)) continue;
      if (Phaser.Math.Distance.Between(t.x, t.y, o.x, o.y) > t.r + o.r) continue;
      t.combo++;
      this.smash(o, true);
      this.fossils += t.combo; // chains pay more
      this.fossilText.setText(`${this.fossils}`);
      audio.sfx('strike');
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
    audio.sfx('jump');
    this.jumping = true;
    // heavier dinos jump lower and hang slower
    const heavy = this.sizeScale - 1; // 0 .. 1.5
    const height = JUMP_HEIGHT / (1 + heavy * 0.35);
    const duration = JUMP_MS * (1 + heavy * 0.25);
    this.setSquash(0.8, 1.25, 160); // stretch on take-off
    this.fx.dust.explode(5, this.player.x, PLAYER_Y + 6 * this.sizeScale);
    this.tweens.add({
      targets: this,
      z: height,
      duration: duration / 2,
      ease: 'Sine.Out',
      yoyo: true,
      onComplete: () => {
        this.jumping = false;
        this.z = 0;
        this.land();
      },
    });
  }

  private setSquash(x: number, y: number, ms: number): void {
    this.tweens.killTweensOf(this.squash);
    Object.assign(this.squash, { x, y });
    this.tweens.add({ targets: this.squash, x: 1, y: 1, duration: ms, ease: 'Back.Out' });
  }

  private land(): void {
    if (this.dead) return;
    this.setSquash(1.3, 0.75, 220);
    this.fx.dust.explode(8, this.player.x, PLAYER_Y + 6 * this.sizeScale);
    audio.sfx('land');
    const unit = this.stage === STAGES.length - 1;
    const stompR = this.dino.radius * this.sizeScale + (unit ? 22 : 7);
    if (unit) {
      // Absolute Unit landings are a seismic event
      this.cameras.main.shake(140, 0.006);
      audio.sfx('thud');
    }
    for (const o of [...this.things]) {
      if (!o.active || o.launched) continue;
      const d = Phaser.Math.Distance.Between(o.x, o.y, this.player.x, this.player.y);
      if (d > stompR + o.r) continue;
      if (o.kind === 'mammal' && !o.harmless) this.stomp(o, 3);
      else if (o.kind === 'mosquito') this.stomp(o, 1);
      else if (unit && !untouchable(o) && o.kind !== 'ptero') this.smash(o, true);
    }
    if (this.game.loop.time < this.jumpBufferUntil && !this.inTar) {
      this.jumpBufferUntil = 0;
      this.jump();
    }
  }

  private stomp(t: Thing, food: number): void {
    audio.sfx('stomp');
    this.floater(t.x, t.y - 8, `STOMP! +${food}`, '#ffe08a');
    this.fx.chip.explode(6, t.x, t.y);
    this.remove(t);
    this.food += food;
    while (this.stage < STAGES.length - 1 && this.food >= this.need(this.stage + 1)) this.grow();
    this.refreshHud();
  }

  private swat(t: Thing): void {
    audio.sfx('select');
    this.fx.dust.explode(3, t.x, t.y);
    this.remove(t);
  }

  /** Something dangerous just slid past within a whisker: reward it. */
  private checkNearMiss(t: Thing, grounded: boolean, invuln: boolean, playerR: number): void {
    if (t.passed || !['rock', 'boulder', 'rival', 'ptero'].includes(t.kind)) return;
    const past = t.kind === 'rival' ? Math.sign(t.vx) * (t.x - this.player.x) > 0 : t.y > this.player.y;
    if (!past) return;
    t.passed = true;
    if (invuln || (!grounded && t.kind !== 'ptero')) return; // jumping over it isn't a near miss
    const gap = t.kind === 'rival'
      ? Math.abs(t.y - this.player.y) - playerR - t.r
      : Math.abs(t.x - this.player.x) - playerR - t.r;
    if (gap < 0 || gap > 6) return;
    this.fossils++;
    this.fossilText.setText(`${this.fossils}`);
    audio.sfx('close');
    this.floater(this.player.x, this.player.y - 18 * this.sizeScale, 'CLOSE! +1', '#8ab4ff');
  }

  private collectFossil(t: Thing): void {
    this.fx.shell.explode(6, t.x, t.y);
    audio.sfx('fossil');
    this.fossils++;
    this.fossilText.setText(`${this.fossils}`);
    this.tweens.add({ targets: this.fossilText, scale: 1.4, duration: 80, yoyo: true });
    this.remove(t);
  }

  private eat(t: Thing): void {
    this.tweens.killTweensOf(this.lunge);
    this.lunge.v = 0;
    this.tweens.add({ targets: this.lunge, v: 3, duration: 60, yoyo: true, ease: 'Quad.Out' });
    if (this.z === 0) this.setSquash(0.88, 1.15, 140);
    this.fx.leaf.explode(6, t.x, t.y);
    if (t.kind !== 'mammal') audio.sfx('eat');
    let gain = t.value;
    if (Math.random() < this.stats.doubleBite) {
      gain *= 2;
      this.fx.leaf.explode(10, t.x, t.y);
      audio.sfx('chomp');
      this.floater(t.x, t.y - 6, `CHOMP! +${gain}`, '#ffe08a');
    }
    this.food += gain;
    if (t.heal) {
      this.hp = Math.min(this.maxHp(), this.hp + t.heal);
      this.player.setTintFill(0xff9aa8);
      audio.sfx('heal');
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
    audio.sfx('grow');
    this.sparkle.explode(16, this.player.x, this.player.y);
    for (const delay of [0, 220]) {
      const aura = this.add
        .sprite(this.player.x, this.player.y, this.player.texture.key, this.player.frame.name)
        .setTintFill(0xffe08a).setAlpha(0.7).setScale(this.sizeScale).setDepth(2.9);
      this.tweens.add({
        targets: aura, scale: st.scale * 1.5, alpha: 0, delay, duration: 450, ease: 'Quad.Out',
        onUpdate: () => aura.setPosition(this.player.x, this.player.y),
        onComplete: () => aura.destroy(),
      });
    }
    this.popup(`${st.name}!\n${st.quip}`, '#ffe08a', 46);
    this.dramaticSlowmo();
  }

  private smash(t: Thing, ploughed: boolean): void {
    audio.sfx('smash');
    this.fx.chip.explode(ploughed ? 14 : 10, t.x, t.y);
    if (ploughed) this.cameras.main.shake(80, 0.004);
    this.remove(t);
  }

  private takeHit(time: number, cause: string, from?: { x: number }): void {
    this.hitStopUntil = time + 70;
    const away = from ? Math.sign(this.player.x - from.x) || (Math.random() < 0.5 ? -1 : 1) : 0;
    this.vx = away * 220; // shove, steering eases it back
    this.player.setTintFill(0xffffff);
    this.time.delayedCall(110, () => this.player.clearTint());
    this.hp--;
    audio.sfx('hit');
    if (this.hp > 0) this.loseGrowth(); // a fatal hit doesn't need a devolve notice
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
    if (shrunk) this.shrinkTo();
  }

  private shrinkTo(): void {
    audio.sfx('shrink');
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

  /** Flip over, flop, and fossilise on the spot. */
  private deathTumble(): void {
    const p = this.player;
    const side = Math.random() < 0.5 ? -1 : 1;
    this.tweens.killTweensOf(this);
    this.z = 0;
    this.tweens.add({ targets: p, angle: side * 200, duration: 500, ease: 'Quad.Out' });
    this.tweens.add({ targets: p, y: p.y - 10, duration: 220, yoyo: true, ease: 'Quad.Out' });
    this.tweens.add({ targets: p, x: p.x + side * 10, duration: 500 });
    this.time.delayedCall(520, () => {
      this.fx.dust.explode(10, p.x, p.y + 4);
      audio.sfx('land');
      const bones = this.add
        .sprite(p.x, p.y, `${this.dino.id}-bones`)
        .setScale(p.scaleX, p.scaleY).setAngle(p.angle).setAlpha(0).setDepth(p.depth);
      this.tweens.add({ targets: bones, alpha: 1, duration: 600 });
      this.tweens.add({ targets: [p, this.shadow], alpha: 0, duration: 600 });
    });
  }

  private die(cause: string): void {
    this.dead = true;
    if (cause !== 'meteor') {
      audio.music(null);
      audio.sfx('death');
    }
    this.player.anims.stop();
    this.player.setAlpha(1).clearTint();
    this.cameras.main.shake(300, 0.03);
    if (cause !== 'meteor') this.deathTumble();
    for (const o of this.popupObjs) o.destroy();

    // pay out + save before anything can go wrong
    const reward = runRewards(this.fossils, this.distance, this.peakStage, cause === 'meteor' ? METEOR_BONUS : 0);
    const dist = Math.floor(this.distance);
    const newBest = dist > this.save.best;
    this.save.fossils += reward.total;
    this.save.best = Math.max(this.save.best, dist);
    this.save.runs++;
    writeSave(this.save);
    if (cause === 'meteor') {
      this.time.delayedCall(700, () =>
        this.scene.start('Ending', {
          dino: this.dino.id, dist, newBest, peak: this.peakStage, reward, bank: this.save.fossils,
        }),
      );
      return;
    }

    const quip = Phaser.Utils.Array.GetRandom(DEATH_QUIPS[cause] ?? ['You died. Shocking.']);
    this.add.rectangle(0, 0, W, H, 0x12101a, 0.8).setOrigin(0).setDepth(20);
    const lines = [
      this.text(W / 2, 20, 'EXTINCT.', '#e04050').setFontSize(16),
      this.text(W / 2, 40, `Cause of death: ${CAUSE_NAMES[cause] ?? cause}.`),
      this.text(W / 2, 60, quip, '#a7d66b').setAlign('center'),
      this.text(W / 2, 86, `${dist}m${newBest ? '  NEW BEST!' : ''}`, newBest ? '#ffe08a' : '#f4f1de'),
      this.text(W / 2, 98, `Peak: ${STAGES[this.peakStage].name}`),
      this.text(W / 2, 116, `${reward.found} found  +${reward.dist} distance  +${reward.size} size`, '#efe2c4'),
      this.text(W / 2, 128, `${reward.bonus ? `+${reward.bonus} meteor  ` : ''}= ${reward.total}  (bank ${this.save.fossils})`, '#ffe08a'),
      this.text(W / 2, 150, 'SPACE: Nest    R: run again', '#8a7a6b'),
    ];
    lines.forEach((t, i) => {
      t.setOrigin(0.5).setDepth(21).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, delay: 1100 + i * 200, duration: 300 });
    });
    this.time.delayedCall(1900, () => {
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
    // only one notification at a time: a new one replaces whatever is showing
    for (const o of this.popupObjs) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    const t = this.text(W / 2, y, msg, color).setOrigin(0.5).setAlign('center').setDepth(12);
    const panel = this.add
      .rectangle(W / 2, y, Math.ceil(t.width) + 12, Math.ceil(t.height) + 8, 0x12101a, 0.7)
      .setDepth(11);
    const group = [t, panel];
    this.popupObjs = group;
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
