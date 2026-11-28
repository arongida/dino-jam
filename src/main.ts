import Phaser from 'phaser';
import '@fontsource/press-start-2p';
import { BootScene } from './scenes/BootScene';
import { RunScene } from './scenes/RunScene';
import { PauseScene } from './scenes/PauseScene';
import { NestScene } from './scenes/NestScene';
import { SelectScene } from './scenes/SelectScene';
import { IntroScene } from './scenes/IntroScene';
import { TitleScene } from './scenes/TitleScene';
import { EndingScene } from './scenes/EndingScene';

// Wait for the pixel font, otherwise Phaser bakes the first texts in a fallback font.
document.fonts.load('8px "Press Start 2P"').finally(() => {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 640, // 2x the 320x180 art resolution; scenes zoom the camera 2x
    height: 360,
    pixelArt: true,
    backgroundColor: '#12101a',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [BootScene, IntroScene, TitleScene, NestScene, SelectScene, RunScene, PauseScene, EndingScene],
  });
  // handy for debugging from the console: __game.scene.getScene('Run')
  (window as unknown as { __game: Phaser.Game }).__game = game;
});
