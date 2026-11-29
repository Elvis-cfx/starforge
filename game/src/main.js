// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the spawn pattern. ?shot=start|play|boss|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { audio } from './audio.js';
import { createParticles } from './particles.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const particles = createParticles();
const renderer = createRenderer(canvas, particles);

// Debug handle for automated play-testing; harmless in play.
window.__starforge = { world };

// One-frame effects out of the world become particles and sound here.
function applyFx(list) {
  for (const f of list) {
    if (f.type === 'explosion') { particles.explosion(f.x, f.y, f.color, f.big); audio.explosion(f.big); }
    else if (f.type === 'sparks') particles.sparks(f.x, f.y, f.color);
    else if (f.type === 'thrust') particles.thrust(f.x, f.y, f.angle);
    else if (f.type === 'text') particles.text(f.x, f.y, f.str, f.color, f.size);
    else if (f.type === 'shoot') audio.shoot();
    else if (f.type === 'enemyShoot') audio.enemyShoot();
    else if (f.type === 'wave') audio.wave();
    else if (f.type === 'hit') { audio.hit(); particles.shake(0.35); }
    else if (f.type === 'shieldHit') { particles.sparks(f.x, f.y, '#4dc3ff', 8); audio.hit(); }
    else if (f.type === 'pickup') { audio.pickup(); particles.sparks(f.x, f.y, f.color, 10); }
    else if (f.type === 'drop') particles.sparks(f.x, f.y, f.color, 6);
    else if (f.type === 'spawn') particles.sparks(f.x, f.y, f.color, 4);
    else if (f.type === 'gameover') audio.gameOver();
  }
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const fx = [];
  const scene = stageShot(name, world, (list) => {
    applyFx(list);
    particles.update(STEP);
  });
  void fx;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { time: world.state.time, mouse: { x: 640, y: 360, inside: false } });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  const fx = [];

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset(fx);
    applyFx(fx);
    fx.length = 0;
    particles.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Three hulls. Good luck, pilot.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.unlock();
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      audio.unlock();
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function readWorldInput() {
    const move = input.move();
    const aimX = input.mouse.inside ? input.mouse.x : world.state.player.x;
    const aimY = input.mouse.inside ? input.mouse.y : world.state.player.y - 100;
    return { mx: move.x, my: move.y, aimX, aimY, firing: input.firing() };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, autopilot(world.state), fx, true);
      applyFx(fx);
      fx.length = 0;
      particles.update(STEP);
      return;
    }
    const events = world.step(STEP, readWorldInput(), fx, false);
    applyFx(fx);
    fx.length = 0;
    particles.update(STEP);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(`Hit. Hull ${Math.max(world.state.hp, 0)}. ${world.state.lives} ${world.state.lives === 1 ? 'hull' : 'hulls'} left.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { time: world.state.time, mouse: input.mouse });
  }

  // Leaving the tab pauses a running game rather than letting the swarm fire unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starforge. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
