import Phaser from 'phaser';
import { generateSprites } from '../sprites/sprites';
import { loadSave } from '../systems/save';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateSprites(this);
    // first launch gets the full cold open; after that, straight to the title
    this.scene.start(loadSave().seenIntro ? 'Title' : 'Intro');
  }
}
