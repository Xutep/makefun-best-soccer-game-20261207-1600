// Harbor Cup — entry point: boot the match, run the loop, handle the keys.
// One clear job: wire the canvas, the input, the sound and the match together.

import { VIEW } from './config.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { Match, PHASE } from './match.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7');

const input = new Input(canvas);
const sound = new SoundEngine();
const match = new Match(seed);
const renderer = new Renderer(canvas);

if (shot) {
  // Screenshot scenes: no sound, no input — the state is placed by the
  // match itself and rendered by the same code the player sees. Let the
  // physics settle for half a second of fixed steps, then freeze the scene
  // so the composed moment holds for the screenshot.
  match.applyShotMode(shot, seed);
  // Freeze the placed scene: no settle steps, so the composed moment holds
  // exactly (a defender could otherwise steal the ball before the shot).
} else {
  match.phase = PHASE.TITLE;
}

// Global keys: Enter starts, R restarts after full time, P pauses, M mutes.
function onKeyDown(event) {
  if (event.code === 'Enter' && match.phase === PHASE.TITLE) {
    sound.unlock();
    sound.click();
    if (match.startMatch() === 'whistle') sound.whistle(1);
  } else if (event.code === 'KeyR' && match.phase === PHASE.FULL_TIME) {
    sound.unlock();
    sound.click();
    match.startMatch();
    sound.whistle(1);
  } else if (event.code === 'KeyP' && (match.phase === PHASE.PLAYING || match.paused)) {
    match.paused = !match.paused;
  } else if (event.code === 'KeyM') {
    sound.unlock();
    sound.toggleMute();
  }
}
window.addEventListener('keydown', onKeyDown);

// A click on the title screen kicks off, too.
canvas.addEventListener('mousedown', () => {
  if (match.phase === PHASE.TITLE) {
    sound.unlock();
    sound.click();
    if (match.startMatch() === 'whistle') sound.whistle(1);
  }
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    const cue = match.update(dt, input, sound);
    if (cue === 'goal') sound.cheer(1);
    if (cue === 'whistle') sound.whistle(3);
  }
  renderer.draw(match);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A hook the play-tester uses to know the game booted without errors.
window.__harborCup = { match, version: '1.0.0' };
