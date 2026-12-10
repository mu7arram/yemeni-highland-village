import * as Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create() {
    const { width, height } = this.scale;

    this.cameras.main.setBackgroundColor('#e5dcc8');
    this.add
      .text(width / 2, height / 2 - 14, 'Yemeni Highland Village', {
        color: '#31443a',
        fontFamily: 'Georgia, serif',
        fontSize: '32px',
        align: 'center',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, height / 2 + 28, 'The village world will begin here', {
        color: '#625d50',
        fontFamily: 'system-ui, sans-serif',
        fontSize: '16px',
        align: 'center',
      })
      .setOrigin(0.5);
  }
}
