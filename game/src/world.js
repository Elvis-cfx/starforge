// Starforge's rules and state, with no drawing and no browser in it: the ship, bullets,
// three enemy kinds plus an elite, waves, power-ups, collisions and score. step() advances
// one fixed step and returns what happened as bit flags, and pushes one-frame effects into
// the fx list the caller drains (particles and sound). Nothing here allocates after boot:
// bullets, enemy bullets, enemies and power-ups live in fixed pools.
import {
  BULLET, ENEMIES, ENEMY_BULLET, FIELD, PLAYER, POWERUPS, DROP_CHANCE,
  waveComposition, waveScale,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;
export const EVENT_CLEAR = 8;

const MAX_BULLETS = 160;
const MAX_EBULLETS = 160;
const MAX_ENEMIES = 48;
const MAX_POWERUPS = 16;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx; const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const bullets = [];
  for (let i = 0; i < MAX_BULLETS; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const ebullets = [];
  for (let i = 0; i < MAX_EBULLETS; i += 1) ebullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  const enemies = [];
  for (let i = 0; i < MAX_ENEMIES; i += 1) {
    enemies.push({
      active: false, kind: 'drifter', x: 0, y: 0, vx: 0, vy: 0, angle: 0,
      hp: 1, maxHp: 1, radius: 10, speed: 0, score: 0, contact: 0,
      shootTimer: 0, windup: 0, flash: 0, wobble: 0, spawnT: 0,
    });
  }
  const powerups = [];
  for (let i = 0; i < MAX_POWERUPS; i += 1) {
    powerups.push({ active: false, kind: 'spread', x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  }

  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
    radius: PLAYER.radius, alive: true, invuln: 0, fireTimer: 0, respawnTimer: 0, thrust: 0,
  };
  const power = { spread: 0, rapid: 0, shield: 0 };
  const banner = { text: '', sub: '', t: 0 };
  const state = {
    player, power, banner, bullets, ebullets, enemies, powerups,
    time: 0, score: 0, kills: 0, shotsFired: 0, shotsHit: 0,
    wave: 0, waveState: 'banner', waveTimer: 0,
    lives: PLAYER.lives, hp: PLAYER.hp,
    spawnQueue: [], spawnTimer: 0, flash: 0, over: false,
  };

  function free(list) {
    for (let i = 0; i < list.length; i += 1) if (!list[i].active) return list[i];
    return null;
  }

  function spawnEnemy(kind, fx) {
    const def = ENEMIES[kind];
    const e = free(enemies);
    if (!e) return;
    const scale = waveScale(state.wave);
    // Enter from a random edge so the player sees them arrive.
    const edge = random.int(0, 3);
    if (edge === 0) { e.x = random.range(40, FIELD.width - 40); e.y = -40; }
    else if (edge === 1) { e.x = random.range(40, FIELD.width - 40); e.y = FIELD.height + 40; }
    else if (edge === 2) { e.x = -40; e.y = random.range(40, FIELD.height - 40); }
    else { e.x = FIELD.width + 40; e.y = random.range(40, FIELD.height - 40); }
    e.active = true; e.kind = kind;
    e.hp = Math.round(def.hp * scale.hp); e.maxHp = e.hp;
    e.radius = def.radius; e.speed = def.speed * scale.speed;
    e.score = def.score; e.contact = def.contact;
    e.vx = 0; e.vy = 0; e.angle = random.angle();
    e.shootTimer = random.range(1, 2); e.windup = 0; e.flash = 0;
    e.wobble = random.range(0, Math.PI * 2); e.spawnT = 0.6;
    if (fx) fx.push({ type: 'spawn', x: e.x, y: e.y, color: def.color });
  }

  function startWave(n, fx) {
    state.wave = n;
    state.spawnQueue = waveComposition(n, random);
    state.spawnTimer = 0.4;
    state.waveState = 'banner';
    state.waveTimer = 2.0;
    banner.text = `WAVE ${n}`;
    banner.sub = n >= 5 && n % 5 === 0 ? 'Something huge is coming…' : `${state.spawnQueue.length} hostiles inbound`;
    banner.t = 2.0;
    fx.push({ type: 'wave' });
  }

  function dropPowerup(x, y, fx) {
    if (random.next() > DROP_CHANCE) return;
    const p = free(powerups);
    if (!p) return;
    const total = Object.values(POWERUPS).reduce((s, v) => s + v.weight, 0);
    let roll = random.next() * total;
    let kind = 'spread';
    for (const def of Object.values(POWERUPS)) {
      roll -= def.weight;
      if (roll <= 0) { kind = def.kind; break; }
    }
    p.active = true; p.kind = kind; p.x = x; p.y = y;
    p.vx = random.range(-30, 30); p.vy = random.range(10, 40); p.life = 10;
    fx.push({ type: 'drop', x, y, color: POWERUPS[kind].color });
  }

  function damagePlayer(dmg, fx) {
    if (!player.alive || player.invuln > 0 || state.over) return;
    if (power.shield > 0) {
      fx.push({ type: 'shieldHit', x: player.x, y: player.y });
      return;
    }
    state.hp -= dmg;
    state.flash = 0.35;
    fx.push({ type: 'hit', x: player.x, y: player.y });
    if (state.hp > 0) return;
    // Hull destroyed.
    state.lives -= 1;
    player.alive = false;
    player.respawnTimer = PLAYER.respawnSeconds;
    fx.push({ type: 'explosion', x: player.x, y: player.y, color: '#4de8ff', big: true });
    fx.push({ type: 'text', x: player.x, y: player.y - 30, str: state.lives > 0 ? 'SHIP DOWN' : '', color: '#ff3b5c', size: 20 });
    if (state.lives <= 0) {
      state.over = true;
      fx.push({ type: 'gameover' });
    }
  }

  function fireBullet(fx) {
    const spread = power.spread > 0;
    const angles = spread ? [-0.14, 0, 0.14] : [0];
    for (const off of angles) {
      const b = free(bullets);
      if (!b) return;
      const a = player.angle + off;
      b.active = true;
      b.x = player.x + Math.cos(a) * 20;
      b.y = player.y + Math.sin(a) * 20;
      b.vx = Math.cos(a) * PLAYER.bulletSpeed;
      b.vy = Math.sin(a) * PLAYER.bulletSpeed;
      b.life = BULLET.life;
    }
    state.shotsFired += angles.length;
    fx.push({ type: 'shoot' });
  }

  function fireEnemyBullet(e, angle, fx) {
    const b = free(ebullets);
    if (!b) return;
    b.active = true;
    b.x = e.x + Math.cos(angle) * (e.radius + 6);
    b.y = e.y + Math.sin(angle) * (e.radius + 6);
    b.vx = Math.cos(angle) * ENEMY_BULLET.speed;
    b.vy = Math.sin(angle) * ENEMY_BULLET.speed;
    b.life = ENEMY_BULLET.life;
  }

  function reset(fx) {
    player.x = FIELD.width / 2; player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0; player.angle = -Math.PI / 2;
    player.alive = true; player.invuln = 0; player.fireTimer = 0; player.respawnTimer = 0;
    power.spread = 0; power.rapid = 0; power.shield = 0;
    for (const b of bullets) b.active = false;
    for (const b of ebullets) b.active = false;
    for (const e of enemies) e.active = false;
    for (const p of powerups) p.active = false;
    state.time = 0; state.score = 0; state.kills = 0; state.shotsFired = 0; state.shotsHit = 0;
    state.lives = PLAYER.lives; state.hp = PLAYER.hp; state.over = false; state.flash = 0;
    banner.text = ''; banner.sub = ''; banner.t = 0;
    startWave(1, fx || []);
  }

  /**
   * One fixed step. `input` is {mx, my, aimX, aimY, firing}; with `harmless` set (the title
   * screen's backdrop) nothing can hurt the player and nothing scores — the field just lives.
   */
  function step(dt, input, fx, harmless = false) {
    let events = 0;
    state.time += dt;
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (banner.t > 0) banner.t = Math.max(0, banner.t - dt);
    for (const k of Object.keys(power)) if (power[k] > 0) power[k] = Math.max(0, power[k] - dt);

    // --- wave flow ---
    if (!harmless) {
      if (state.waveState === 'banner') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) state.waveState = 'fight';
      } else if (state.waveState === 'fight') {
        if (state.spawnQueue.length > 0) {
          state.spawnTimer -= dt;
          if (state.spawnTimer <= 0) {
            spawnEnemy(state.spawnQueue.shift(), fx);
            state.spawnTimer = 0.45;
          }
        } else {
          let any = false;
          for (const e of enemies) if (e.active) { any = true; break; }
          if (!any) {
            const bonus = 100 + 50 * state.wave;
            state.score += bonus;
            fx.push({ type: 'text', x: FIELD.width / 2, y: FIELD.height / 2 - 60, str: `WAVE CLEAR  +${bonus}`, color: '#ffd23d', size: 24 });
            state.waveState = 'clear';
            state.waveTimer = 2.5;
            events |= EVENT_CLEAR;
          }
        }
      } else if (state.waveState === 'clear') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0 && !state.over) {
          startWave(state.wave + 1, fx);
          events |= EVENT_WAVE;
        }
      }
    } else if (state.enemies.length === 0 || true) {
      // Title backdrop: keep a few drifters wandering, never a full wave.
      let count = 0;
      for (const e of enemies) if (e.active) count += 1;
      if (count < 5 && random.next() < dt * 0.8) spawnEnemy(random.pick(['drifter', 'drifter', 'spitter']), fx);
    }

    // --- player ---
    if (player.alive && !state.over) {
      const ax = input.mx * PLAYER.accel;
      const ay = input.my * PLAYER.accel;
      player.vx += ax * dt; player.vy += ay * dt;
      player.vx *= PLAYER.drag; player.vy *= PLAYER.drag;
      const sp = Math.hypot(player.vx, player.vy);
      if (sp > PLAYER.maxSpeed) { player.vx *= PLAYER.maxSpeed / sp; player.vy *= PLAYER.maxSpeed / sp; }
      player.x = Math.min(FIELD.width - player.radius, Math.max(player.radius, player.x + player.vx * dt));
      player.y = Math.min(FIELD.height - player.radius, Math.max(player.radius, player.y + player.vy * dt));
      player.angle = Math.atan2(input.aimY - player.y, input.aimX - player.x);
      if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
      player.fireTimer -= dt;
      if (input.firing && player.fireTimer <= 0) {
        fireBullet(fx);
        player.fireTimer = power.rapid > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
      }
      if (sp > 120) {
        player.thrust += dt;
        if (player.thrust > 0.03) {
          player.thrust = 0;
          fx.push({ type: 'thrust', x: player.x - Math.cos(player.angle) * 16, y: player.y - Math.sin(player.angle) * 16, angle: player.angle });
        }
      }
    } else if (!player.alive && !state.over) {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0 && state.lives > 0) {
        player.x = FIELD.width / 2; player.y = FIELD.height / 2;
        player.vx = 0; player.vy = 0; player.hp = 0;
        state.hp = PLAYER.hp;
        player.alive = true;
        player.invuln = PLAYER.invulnSeconds;
        fx.push({ type: 'text', x: player.x, y: player.y - 34, str: 'BACK IN THE FIGHT', color: '#4de8ff', size: 18 });
      }
    }

    // --- bullets ---
    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) { b.active = false; continue; }
      for (const e of enemies) {
        if (!e.active) continue;
        const rr = e.radius + BULLET.radius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          b.active = false;
          e.hp -= PLAYER.bulletDamage;
          e.flash = 0.09;
          state.shotsHit += 1;
          fx.push({ type: 'sparks', x: b.x, y: b.y, color: ENEMIES[e.kind].color });
          if (e.hp <= 0) {
            e.active = false;
            state.kills += 1;
            if (!harmless) {
              state.score += e.score;
              fx.push({ type: 'text', x: e.x, y: e.y - e.radius - 6, str: `+${e.score}`, color: ENEMIES[e.kind].color, size: 15 });
            }
            fx.push({ type: 'explosion', x: e.x, y: e.y, color: ENEMIES[e.kind].color, big: e.kind === 'brute' || e.kind === 'elite' });
            if (!harmless) dropPowerup(e.x, e.y, fx);
          }
          break;
        }
      }
    }

    // --- enemies ---
    for (const e of enemies) {
      if (!e.active) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
      if (e.spawnT > 0) e.spawnT = Math.max(0, e.spawnT - dt);
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d; const ny = dy / d;
      e.wobble += dt;
      if (e.kind === 'drifter') {
        const wob = Math.sin(e.wobble * 3) * 0.5;
        e.vx += (nx * e.speed + -ny * wob * e.speed * 0.6 - e.vx) * Math.min(1, dt * 3);
        e.vy += (ny * e.speed + nx * wob * e.speed * 0.6 - e.vy) * Math.min(1, dt * 3);
        e.angle = Math.atan2(e.vy, e.vx);
      } else if (e.kind === 'spitter' || e.kind === 'elite') {
        const def = ENEMIES[e.kind];
        const want = def.keepDistance;
        let tx = 0; let ty = 0;
        if (d > want + 40) { tx = nx; ty = ny; }
        else if (d < want - 60) { tx = -nx; ty = -ny; }
        else { tx = -ny * 0.6; ty = nx * 0.6; }
        e.vx += (tx * e.speed - e.vx) * Math.min(1, dt * 2);
        e.vy += (ty * e.speed - e.vy) * Math.min(1, dt * 2);
        e.angle = Math.atan2(dy, dx);
        if (!harmless && player.alive) {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0.35 && e.shootTimer > 0) e.windup = 0.35;
          if (e.shootTimer <= 0) {
            e.shootTimer = def.shootInterval * random.range(0.85, 1.2);
            e.windup = 0;
            if (e.kind === 'elite') {
              for (let i = 0; i < def.burst; i += 1) fireEnemyBullet(e, (i / def.burst) * Math.PI * 2 + state.time, fx);
            } else {
              fireEnemyBullet(e, Math.atan2(dy, dx), fx);
            }
            fx.push({ type: 'enemyShoot' });
          }
        }
      } else { // brute
        e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 2);
        e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 2);
        e.angle = Math.atan2(e.vy, e.vx);
      }
      e.x += e.vx * dt; e.y += e.vy * dt;
      // Keep them inside the arena once they have arrived.
      if (e.spawnT <= 0) {
        e.x = Math.min(FIELD.width + 30, Math.max(-30, e.x));
        e.y = Math.min(FIELD.height + 30, Math.max(-30, e.y));
      }
      // Contact with the player.
      if (!harmless && player.alive && !state.over) {
        const rr = e.radius + player.radius - 2;
        if (dist2(e.x, e.y, player.x, player.y) < rr * rr) {
          damagePlayer(e.contact, fx);
          e.hp -= 15;
          e.flash = 0.09;
          const push = 260;
          player.vx += nx * push; player.vy += ny * push;
          if (e.hp <= 0) {
            e.active = false;
            state.kills += 1;
            state.score += e.score;
            fx.push({ type: 'explosion', x: e.x, y: e.y, color: ENEMIES[e.kind].color, big: e.kind === 'brute' || e.kind === 'elite' });
            dropPowerup(e.x, e.y, fx);
          }
          if (state.over) events |= EVENT_OVER;
          else if (state.hp <= PLAYER.hp) events |= EVENT_HIT;
        }
      }
    }
    // Gentle separation so enemies never stack into one blob.
    for (let i = 0; i < enemies.length; i += 1) {
      const a = enemies[i];
      if (!a.active) continue;
      for (let j = i + 1; j < enemies.length; j += 1) {
        const b = enemies[j];
        if (!b.active) continue;
        const rr = a.radius + b.radius;
        const d2 = dist2(a.x, a.y, b.x, b.y);
        if (d2 < rr * rr && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (rr - d) * 0.5;
          const nx = (b.x - a.x) / d; const ny = (b.y - a.y) / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }

    // --- enemy bullets ---
    for (const b of ebullets) {
      if (!b.active) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) { b.active = false; continue; }
      if (!harmless && player.alive && !state.over) {
        const rr = ENEMY_BULLET.radius + player.radius - 2;
        if (dist2(b.x, b.y, player.x, player.y) < rr * rr) {
          b.active = false;
          damagePlayer(ENEMY_BULLET.damage, fx);
          if (state.over) events |= EVENT_OVER;
          else events |= EVENT_HIT;
        }
      }
    }

    // --- power-ups ---
    for (const p of powerups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      if (player.alive) {
        const d2 = dist2(p.x, p.y, player.x, player.y);
        if (d2 < 130 * 130) {
          const d = Math.sqrt(d2) || 1;
          p.vx += ((player.x - p.x) / d) * 900 * dt;
          p.vy += ((player.y - p.y) / d) * 900 * dt;
        }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
      if (!harmless && player.alive && dist2(p.x, p.y, player.x, player.y) < (player.radius + 16) ** 2) {
        p.active = false;
        const def = POWERUPS[p.kind];
        if (p.kind === 'heal') {
          state.hp = Math.min(PLAYER.hp, state.hp + 30);
          fx.push({ type: 'text', x: player.x, y: player.y - 30, str: '+30 HULL', color: def.color, size: 17 });
        } else {
          power[p.kind] = def.seconds;
          fx.push({ type: 'text', x: player.x, y: player.y - 30, str: def.label, color: def.color, size: 17 });
        }
        fx.push({ type: 'pickup', x: player.x, y: player.y, color: def.color });
      }
    }

    if (state.over) events |= EVENT_OVER;
    return events;
  }

  // Staging hook for screenshots: jump straight to wave n with a plausible score.
  function jumpToWave(n, fx) {
    for (const b of bullets) b.active = false;
    for (const b of ebullets) b.active = false;
    for (const e of enemies) e.active = false;
    for (const p of powerups) p.active = false;
    state.score = 1800 + n * 400;
    state.kills = 12 + n * 9;
    state.hp = PLAYER.hp;
    state.lives = PLAYER.lives;
    state.over = false;
    player.x = FIELD.width / 2; player.y = FIELD.height / 2;
    player.vx = 0; player.vy = 0; player.alive = true; player.invuln = 0;
    power.spread = 0; power.rapid = 0; power.shield = 0;
    startWave(n, fx);
    // The elite leads the parade so the scene shows it.
    if (n >= 5) {
      const i = state.spawnQueue.indexOf('elite');
      if (i > 0) { state.spawnQueue.splice(i, 1); state.spawnQueue.unshift('elite'); }
    }
    state.waveTimer = 0.6;
    banner.t = 0.6;
  }

  reset([]);
  return { state, reset, step, jumpToWave };
}
