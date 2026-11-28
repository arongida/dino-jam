export interface DinoDef {
  id: string;
  name: string;
  texture: string;
  anim: string;
  maxHp: number;
  steerSpeed: number; // px/s sideways
  radius: number; // collision radius in px (at hatchling size)
  growthRate: number; // food multiplier
}

export const DINOS: Record<string, DinoDef> = {
  trex: {
    id: 'trex',
    name: 'T-REX',
    texture: 'trex',
    anim: 'trex-run',
    maxHp: 3,
    steerSpeed: 120,
    radius: 5,
    growthRate: 1,
  },
};

/**
 * In-run growth. Scales are multiples of 0.5 because the camera is zoomed 2x,
 * so every stage lands on whole screen pixels (2/3/4/5px per art pixel).
 * smash: 0 nothing, 1 small rocks, 2 rolling boulders too.
 */
export interface Stage {
  name: string;
  food: number;
  scale: number;
  hpBonus: number;
  steer: number; // steering multiplier
  smash: number;
  quip: string;
}

export const STAGES: Stage[] = [
  { name: 'HATCHLING', food: 0, scale: 1, hpBonus: 0, steer: 1, smash: 0, quip: '' },
  { name: 'JUVENILE', food: 10, scale: 1.5, hpBonus: 1, steer: 0.92, smash: 1, quip: 'Puberty hits different\nin the Cretaceous.' },
  { name: 'ADULT', food: 25, scale: 2, hpBonus: 2, steer: 0.82, smash: 1, quip: 'Fully grown.\nEmotionally? No.' },
  { name: 'ABSOLUTE UNIT', food: 50, scale: 2.5, hpBonus: 4, steer: 0.7, smash: 2, quip: 'You are now a\ngeological event.' },
];

export const FOODS = {
  fern: { texture: 'fern', value: 1, heal: 0, weight: 3 },
  fruit: { texture: 'fruit', value: 2, heal: 1, weight: 1 }, // heart-shaped, so it heals
};

/** On hit you lose this share of your food (at least HIT_FOOD_MIN) and may shrink a stage. */
export const HIT_FOOD_LOSS = 0.25;
export const HIT_FOOD_MIN = 5;

export const SHRINK_QUIPS = [
  'Evolution giveth.\nEvolution taketh away.',
  'Devolved. Darwin is\ndisappointed.',
  'You got smaller.\nThe rock did not.',
];

export const PAUSE_QUIPS = [
  'The meteor is also waiting.\nPolitely.',
  'Time has stopped. Physicists\nare furious.',
  'Take your time. Evolution\ntook 160 million years.',
];

export const FONT = '"Press Start 2P"';

export const HATCH_QUIPS = [
  "Congratulations.\nIt's a T-REX.",
  'A star is born.\nA small, scaly star.',
  'You hatched. The meteor\nhas been notified.',
];

export const DEATH_QUIPS: Record<string, string[]> = {
  boulder: [
    'It was round. It was rolling.\nYou had one job.',
    'The rock did not even\nhave legs. Think about that.',
    'Natural selection has\nreviewed your application.',
    'Somewhere, a mammal\nis laughing at you.',
  ],
  rock: [
    "Killed by a rock that\nwasn't even moving.",
    'The rock was there first.\nThe rock always wins.',
    'Should have eaten\nyour ferns.',
  ],
};
