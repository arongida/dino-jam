export interface SaveData {
  fossils: number;
  upgrades: Record<string, number>;
  best: number; // best distance in m
  runs: number;
  unlocked: string[];
  lastDino: string;
  seenIntro: boolean;
}

const KEY = 'extinctish-save-v1';
const fresh = (): SaveData => ({ fossils: 0, upgrades: {}, best: 0, runs: 0, unlocked: [], lastDino: 'trex', seenIntro: false });

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...fresh(), ...JSON.parse(raw) } : fresh();
  } catch {
    return fresh(); // private mode / blocked storage: play without saving
  }
}

export function writeSave(d: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

export const level = (d: SaveData, id: string): number => d.upgrades[id] ?? 0;
