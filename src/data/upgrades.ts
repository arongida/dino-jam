export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  costs: number[]; // one entry per level
}

/** Order = bottom to top of the evolution tree in the Nest. */
export const UPGRADES: UpgradeDef[] = [
  { id: 'toughness', name: 'TOUGHNESS', desc: '+1 heart per level.\nBones like a shed.', costs: [5, 12, 25] },
  { id: 'legs', name: 'LEGS', desc: '+10% steering/level.\nKnees, finally.', costs: [5, 10, 20] },
  { id: 'metabolism', name: 'METABOLISM', desc: '+30% chance/level\nof a double bite.', costs: [8, 18, 35] },
  { id: 'skin', name: 'THICK SKIN', desc: 'Hits cost 25% less\ngrowth. Leathery.', costs: [10, 25] },
  { id: 'instinct', name: 'INSTINCT', desc: '-12% ability\ncooldown/level.', costs: [8, 18, 35] },
  { id: 'bloomer', name: 'EARLY BLOOMER', desc: 'Hatch as a Juvenile.\nSkip the cringe.', costs: [40] },
];

export const BUY_QUIPS = [
  'Evolution: purchased.',
  'Your ancestors died\nfor this. Worth it.',
  'Darwin would be\nproud. Probably.',
  'Natural selection,\nbut as shopping.',
];
