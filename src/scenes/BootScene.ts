import Phaser from 'phaser';
import { generateSprites } from '../sprites/sprites';
import { loadSave } from '../systems/save';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateSprites(this);
    // brand-new players pick a free starter first
    this.scene.start(loadSave().unlocked.length === 0 ? 'Select' : 'Nest');
  }
}
