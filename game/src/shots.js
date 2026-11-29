// The screenshot scenes behind ?shot=start|play|boss|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (aim at the nearest enemy, fire in range, flee bullets and close enemies), so the frame
// is what a short game really looks like and the same seed always gives the same frame.
// `drain` is called with the world's fx list after every step, so particles land too.
import { FIELD, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 24;
const BOSS_SECONDS = 13;
const END_LIMIT_SECONDS = 300;

/** The autopilot: aim at the nearest enemy, fire in range, keep some distance, flee danger. */
export function autopilot(state) {
  const p = state.player;
  let target = null;
  let td = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < td) { td = d; target = e; }
  }
  let fx = 0; let fy = 0;
  for (const b of state.ebullets) {
    if (!b.active) continue;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < 120) { fx += (p.x - b.x) / d; fy += (p.y - b.y) / d; }
  }
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < 140) { fx += ((p.x - e.x) / d) * 1.6; fy += ((p.y - e.y) / d) * 1.6; }
  }
  let mx = 0; let my = 0;
  if (fx !== 0 || fy !== 0) {
    const m = Math.hypot(fx, fy);
    mx = fx / m; my = fy / m;
  } else if (target) {
    const nx = (target.x - p.x) / td;
    const ny = (target.y - p.y) / td;
    if (td > 340) { mx = nx; my = ny; }
    else if (td < 220) { mx = -nx; my = -ny; }
    else { mx = -ny; my = nx; }
  }
  if (p.x < 90) mx = Math.max(mx, 0.6);
  if (p.x > FIELD.width - 90) mx = Math.min(mx, -0.6);
  if (p.y < 90) my = Math.max(my, 0.6);
  if (p.y > FIELD.height - 90) my = Math.min(my, -0.6);
  return {
    mx, my,
    aimX: target ? target.x : p.x,
    aimY: target ? target.y : p.y - 100,
    firing: !!target && td < 560,
  };
}

/** The doomed pilot: drifts toward the nearest enemy and never fires, so it dies. */
function doomedPilot(state) {
  const p = state.player;
  let target = null;
  let td = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < td) { td = d; target = e; }
  }
  if (!target) return { mx: 0, my: 0, aimX: p.x, aimY: p.y - 100, firing: false };
  return {
    mx: (target.x - p.x) / td,
    my: (target.y - p.y) / td,
    aimX: target.x, aimY: target.y, firing: false,
  };
}

function runSteps(world, seconds, pilot, harmless, drain) {
  const fx = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, pilot(world.state), fx, harmless);
    drain(fx);
    fx.length = 0;
    if (world.state.over) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Unknown names stage the title scene.
 */
export function stageShot(name, world, drain) {
  const fx = [];
  world.reset(fx);
  drain(fx);
  if (name === 'play') {
    runSteps(world, PLAY_SECONDS, autopilot, false, drain);
    const over = world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'boss') {
    world.jumpToWave(5, fx);
    drain(fx);
    runSteps(world, BOSS_SECONDS, autopilot, false, drain);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    runSteps(world, END_LIMIT_SECONDS, doomedPilot, false, drain);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  runSteps(world, START_SECONDS, autopilot, true, drain);
  return { screen: SCREEN_TITLE, best: 0 };
}
