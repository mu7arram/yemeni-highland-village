import * as Phaser from 'phaser';
import { BootScene } from './bootScene';

function applyCanvasAttributes(canvas: HTMLCanvasElement) {
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'A non-interactive technical preview for the Yemeni Highland Village game.',
  );
}

export function createGame(parent: HTMLElement) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: 960,
    height: 540,
    backgroundColor: '#e5dcc8',
    scene: [BootScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
  });

  if (game.canvas) {
    applyCanvasAttributes(game.canvas);
  } else {
    game.events.once(Phaser.Core.Events.BOOT, () => {
      if (game.canvas) {
        applyCanvasAttributes(game.canvas);
      }
    });
  }

  return game;
}
