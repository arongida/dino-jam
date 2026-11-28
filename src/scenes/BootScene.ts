import Phaser from 'phaser';
import { generateSprites } from '../sprites/sprites';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateSprites(this);
    this.scene.start('Run', { dino: 'trex' });
  }
}
