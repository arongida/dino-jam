import Phaser from 'phaser';
import '@fontsource/press-start-2p';
import { BootScene } from './scenes/BootScene';
import { RunScene } from './scenes/RunScene';

// Wait for the pixel font, otherwise Phaser bakes the first texts in a fallback font.
document.fonts.load('8px "Press Start 2P"').finally(() => {
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 320,
    height: 180,
    pixelArt: true,
    backgroundColor: '#12101a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [BootScene, RunScene],
  });
});
