import { DinoDef, HIT_FOOD_LOSS, HIT_FOOD_MIN } from '../data/content';
import { SaveData, level } from './save';

/** Effective run stats: dino base stats with permanent upgrades applied. */
export interface RunStats {
  maxHp: number;
  steer: number;
  growthNeed: number; // multiplier on stage food thresholds
  doubleBite: number; // chance a bite counts twice
  hitLoss: number;
  hitMin: number;
  startStage: number;
  cooldownMult: number;
}

export function runStats(dino: DinoDef, save: SaveData): RunStats {
  const skin = 1 - 0.25 * level(save, 'skin');
  return {
    maxHp: dino.maxHp + level(save, 'toughness'),
    steer: dino.steerSpeed * (1 + 0.1 * level(save, 'legs')),
    growthNeed: dino.growthNeed,
    doubleBite: 0.3 * level(save, 'metabolism'),
    hitLoss: HIT_FOOD_LOSS * skin,
    hitMin: Math.round(HIT_FOOD_MIN * skin),
    startStage: level(save, 'bloomer') > 0 ? 1 : 0,
    cooldownMult: 1 - 0.12 * level(save, 'instinct'),
  };
}

/** Fossils paid out at the end of a run, on top of the ones picked up. */
export function runRewards(found: number, distance: number, peakStage: number, bonus = 0) {
  const dist = Math.floor(distance / 25);
  const size = peakStage * 4;
  return { found, dist, size, bonus, total: found + dist + size + bonus };
}
