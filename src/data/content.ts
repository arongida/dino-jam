export interface DinoDef {
  id: string;
  name: string;
  texture: string;
  anim: string;
  maxHp: number;
  steerSpeed: number; // px/s sideways
  radius: number; // collision radius in px (at hatchling size)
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
  },
};

export const FONT = '"Press Start 2P"';

export const DEATH_QUIPS: Record<string, string[]> = {
  boulder: [
    'It was round. It was rolling.\nYou had one job.',
    'The rock did not even\nhave legs. Think about that.',
    'Natural selection has\nreviewed your application.',
    'Somewhere, a mammal\nis laughing at you.',
  ],
};

export const LOADING_TIPS = [
  'TIP: rocks hurt. Avoid rocks.',
  'TIP: jumping is free.',
  'TIP: the meteor is always coming.',
];
