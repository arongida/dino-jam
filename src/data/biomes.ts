export type HazardKind = 'rock' | 'boulder' | 'log' | 'tar' | 'lava' | 'meteorite';
export type EnemyKind = 'mammal' | 'mosquito' | 'ptero' | 'rival';

export interface BiomeDef {
  name: string;
  quip: string;
  start: number; // metres
  ground: string; // texture key
  wall: string;
  wallTint: number;
  hazards: Partial<Record<HazardKind, number>>; // spawn weights
  enemies: Partial<Record<EnemyKind, number>>;
  enemyEvery: [number, number]; // ms between enemy spawns
}

export const BIOMES: BiomeDef[] = [
  {
    name: 'FERN JUNGLE', quip: 'Lush. Green.\nMostly harmless.', start: 0,
    ground: 'ground-jungle', wall: 'foliage', wallTint: 0xffffff,
    hazards: { rock: 3, boulder: 3, log: 2 },
    enemies: { mammal: 1 }, enemyEvery: [4500, 7500],
  },
  {
    name: 'SWAMP', quip: 'Smells like\nyour cousin.', start: 350,
    ground: 'ground-swamp', wall: 'foliage', wallTint: 0x9fb0a0,
    hazards: { rock: 2, boulder: 2, tar: 3, log: 1 },
    enemies: { mosquito: 3, mammal: 1 }, enemyEvery: [2800, 5000],
  },
  {
    name: 'VOLCANIC PLAINS', quip: 'The floor is lava.\nPartially.', start: 700,
    ground: 'ground-volcano', wall: 'cliff', wallTint: 0xffffff,
    hazards: { boulder: 3, rock: 1, lava: 3 },
    enemies: { rival: 2, mosquito: 1 }, enemyEvery: [2800, 4600],
  },
  {
    name: 'THE SKY IS ON FIRE', quip: 'This is fine.', start: 1050,
    ground: 'ground-fire', wall: 'cliff', wallTint: 0xff9a80,
    hazards: { meteorite: 3, boulder: 2, lava: 2, rock: 1 },
    enemies: { ptero: 3, rival: 1 }, enemyEvery: [2600, 4200],
  },
];

/** Where the big one lands. Nobody outruns extinction; reaching it pays out. */
export const METEOR_AT = 1500;
export const METEOR_BONUS = 25;
