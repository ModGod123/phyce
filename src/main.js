
import { Game } from './game.js';
import { UI } from './ui/ui.js';

const game = new Game(document.getElementById('view')), ui = new UI(document.getElementById('ui'), game);
globalThis.phyce = game; game.ui = ui;
const gl = document.createElement('canvas').getContext('webgl2');
if (!gl) ui.fatal('This computer can’t draw the city', 'PHYCE needs WebGL 2. Update your graphics driver, or make sure the game is using your main graphics card, then try again.');
else {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  try {
    await game.init((t, f) => ui.progress(t, f)); const tick = game.update.bind(game); game.update = (dt) => { tick(dt); ui.tick(); }; if (!globalThis.PHYCE_HOLD) game.run(); await ui.ready();
    addEventListener('pointerdown', () => game.audio.start(), { once: true }); addEventListener('keydown', () => game.audio.start(), { once: true });
  } catch (e) { console.error(e.stack); ui.fatal('The game couldn’t start', e.message); }
}
game.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); game.halt = true; ui.fatal('The graphics driver restarted', 'Windows reset the graphics card. Restart the game, and lower the quality in Graphics if it happens again.'); });
