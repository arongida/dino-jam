export type AbilityId = 'roar' | 'charge' | 'dash' | 'spin';

export interface AbilityDef {
  name: string;
  cooldown: number; // ms
  desc: string;
}

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  roar: { name: 'ROAR', cooldown: 7000, desc: 'Clears the way\nahead. Loudly.' },
  charge: { name: 'CHARGE', cooldown: 8000, desc: 'No brakes.' },
  dash: { name: 'DASH', cooldown: 3000, desc: 'Quick sidestep.' },
  spin: { name: 'TAIL SPIN', cooldown: 7000, desc: 'Swing first.\nBowl later.' },
};

export interface DinoDef {
  id: string;
  name: string;
  maxHp: number;
  steerSpeed: number; // px/s sideways
  radius: number; // collision radius in px (at hatchling size)
  growthNeed: number; // multiplies the food needed per stage
  ability: AbilityId;
  cost: number; // fossils to unlock
  blurb: string;
}

/** Every dino costs the same; stats are balanced to 10 pips (HP + speed + growth). */
const DINO_COST = 40;

export const DINOS: Record<string, DinoDef> = {
  trex: {
    id: 'trex', name: 'T-REX', maxHp: 3, steerSpeed: 100, radius: 5, growthNeed: 0.85,
    ability: 'roar', cost: DINO_COST, blurb: 'Tiny arms. Big ego.\nAlways hungry.',
  },
  trike: {
    id: 'trike', name: 'TRICERATOPS', maxHp: 5, steerSpeed: 95, radius: 6, growthNeed: 1.3,
    ability: 'charge', cost: DINO_COST, blurb: 'Has no brakes.\nNever needed them.',
  },
  raptor: {
    id: 'raptor', name: 'VELOCIRAPTOR', maxHp: 2, steerSpeed: 165, radius: 4, growthNeed: 1,
    ability: 'dash', cost: DINO_COST, blurb: 'Thinks it is in a\nmovie. Fragile ego.',
  },
  stego: {
    id: 'stego', name: 'STEGOSAURUS', maxHp: 4, steerSpeed: 100, radius: 6, growthNeed: 1,
    ability: 'spin', cost: DINO_COST, blurb: 'Brain: walnut.\nTail: murder.',
  },
};

export const DINO_ORDER = ['trex', 'trike', 'raptor', 'stego'];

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
  "Congratulations.\nIt's a {name}.",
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
  log: [
    'A tree fell in the forest.\nYou heard it. Briefly.',
    'Timber.',
  ],
  tar: ['Preserved for future\nmuseums. Congrats.'],
  lava: ['You found out why\nthe floor is lava.', 'Medium rare.'],
  meteorite: ['A small preview of\nthe main event.', 'Hit by space.\nRare. Not special.'],
  mosquito: ['Drained by bugs.\nTruly a legacy.'],
  ptero: ['Technically not a\ndinosaur. Still won.', 'Death from above.\nWith a beak.'],
  rival: ['Out-dino\'d.', 'He had right of way.'],
  meteor: ['It was always going\nto end like this.', 'Extinction: achieved.\nRight on schedule.'],
  rock: [
    "Killed by a rock that\nwasn't even moving.",
    'The rock was there first.\nThe rock always wins.',
    'Should have eaten\nyour ferns.',
  ],
};
