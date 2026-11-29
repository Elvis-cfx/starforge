// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// field is scaled to fit the window and centred. One cohesive neon-space look: deep-space
// gradient, parallax starfield, nebula glow, and every enemy in its own bright colour.
import { COLORS, ENEMIES, FIELD, FONT, PLAYER, POWERUPS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const STAR_LAYERS = [
  { count: 110, size: 1.2, speed: 6, alpha: 0.5 },
  { count: 70, size: 1.8, speed: 14, alpha: 0.75 },
  { count: 36, size: 2.6, speed: 26, alpha: 1 },
];

function makeStars() {
  const rng = createRandom(1337);
  const layers = STAR_LAYERS.map((layer) => {
    const stars = [];
    for (let i = 0; i < layer.count; i += 1) {
      stars.push({ x: rng.range(0, FIELD.width), y: rng.range(0, FIELD.height), phase: rng.range(0, Math.PI * 2), tw: rng.range(0.6, 2.2) });
    }
    return { ...layer, stars };
  });
  return layers;
}

const NEBULAE = [
  { x: 260, y: 180, r: 340, color: COLORS.nebulaA },
  { x: 1050, y: 540, r: 380, color: COLORS.nebulaB },
  { x: 980, y: 120, r: 260, color: 'rgba(255, 79, 216, 0.10)' },
];

export function createRenderer(canvas, particles) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const stars = makeStars();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, weight = 400) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', weight = 400) {
    ctx.font = font(size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function glow(color, blur) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }

  function drawBackground(time) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const n of NEBULAE) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
    for (const layer of stars) {
      for (const s of layer.stars) {
        const y = (s.y + time * layer.speed) % FIELD.height;
        const tw = 0.55 + 0.45 * Math.sin(time * s.tw + s.phase);
        ctx.globalAlpha = layer.alpha * tw;
        ctx.fillStyle = '#cfe8ff';
        ctx.fillRect(s.x, y, layer.size, layer.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawShipShape(radius, color, dark) {
    ctx.beginPath();
    ctx.moveTo(radius + 4, 0);
    ctx.lineTo(-radius * 0.8, radius * 0.75);
    ctx.lineTo(-radius * 0.35, 0);
    ctx.lineTo(-radius * 0.8, -radius * 0.75);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = dark;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(radius * 0.25, 0, radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  function drawEnemyShape(e) {
    const def = ENEMIES[e.kind];
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    glow(def.color, 14);
    if (def.shape === 'tri') {
      ctx.beginPath();
      ctx.moveTo(e.radius + 4, 0);
      ctx.lineTo(-e.radius, e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.4, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.85);
      ctx.closePath();
      ctx.fillStyle = def.color;
      ctx.fill();
    } else if (def.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(e.radius + 2, 0);
      ctx.lineTo(0, e.radius * 0.8);
      ctx.lineTo(-e.radius - 2, 0);
      ctx.lineTo(0, -e.radius * 0.8);
      ctx.closePath();
      ctx.fillStyle = def.color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else {
      polygon(6, e.radius);
      ctx.fillStyle = def.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = def.dark;
      ctx.stroke();
      polygon(6, e.radius * 0.55);
      ctx.fillStyle = def.dark;
      ctx.fill();
    }
    ctx.restore();
    ctx.shadowBlur = 0;
    // Hit flash: a white shell for one blink.
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(1, e.flash / 0.09) * 0.85;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Spitter telegraph: a bright ring while it winds up.
    if (e.windup > 0) {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 6 + (0.35 - e.windup) * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Brutes and elites show their health.
    if ((e.kind === 'brute' || e.kind === 'elite') && e.hp < e.maxHp) {
      const w = e.radius * 2;
      const y = e.y - e.radius - 12;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(e.x - w / 2, y, w, 6);
      ctx.fillStyle = def.color;
      ctx.fillRect(e.x - w / 2, y, w * Math.max(e.hp / e.maxHp, 0), 6);
    }
    if (e.kind === 'elite') {
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(stateTime * 1.2);
      ctx.strokeStyle = def.color;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 10, 0, Math.PI * 1.4);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  let stateTime = 0;

  function polygon(sides, radius) {
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const y = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawPowerupIcon(p, time) {
    const def = POWERUPS[p.kind];
    const bob = Math.sin(time * 3 + p.x) * 3;
    const blink = p.life < 3 ? (Math.floor(time * 6) % 2 === 0 ? 0.35 : 1) : 1;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.globalAlpha = blink;
    glow(def.color, 16);
    ctx.fillStyle = 'rgba(4, 10, 26, 0.9)';
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    roundRect(-15, -15, 30, 30, 8);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = def.color;
    ctx.fillStyle = def.color;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    if (p.kind === 'spread') {
      ctx.beginPath();
      ctx.moveTo(0, 8); ctx.lineTo(-7, -6); ctx.moveTo(0, 8); ctx.lineTo(0, -9); ctx.moveTo(0, 8); ctx.lineTo(7, -6);
      ctx.stroke();
    } else if (p.kind === 'shield') {
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'heal') {
      ctx.beginPath();
      ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(2, -9); ctx.lineTo(-4, 1); ctx.lineTo(0, 1); ctx.lineTo(-2, 9); ctx.lineTo(4, -1); ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawHud(state, best) {
    // Score, top left.
    text(`SCORE  ${state.score}`, 24, 40, 26, COLORS.text, 'left', 700);
    text(`BEST  ${Math.max(best, state.score)}`, 24, 66, 15, COLORS.dim, 'left', 600);
    // Wave, top centre.
    text(`WAVE ${Math.max(state.wave, 1)}`, FIELD.width / 2, 40, 26, COLORS.gold, 'center', 700);
    let hostiles = state.spawnQueue.length;
    for (const e of state.enemies) if (e.active) hostiles += 1;
    text(`${hostiles} HOSTILE${hostiles === 1 ? '' : 'S'} LEFT`, FIELD.width / 2, 64, 13, COLORS.dim, 'center', 600);
    // Lives and hull, top right.
    const px = FIELD.width - 24;
    for (let i = 0; i < PLAYER.lives; i += 1) {
      ctx.save();
      ctx.translate(px - i * 30, 32);
      ctx.rotate(-Math.PI / 2);
      ctx.globalAlpha = i < state.lives ? 1 : 0.25;
      drawShipShape(9, COLORS.player, COLORS.playerDark);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    const bw = 170; const bx = FIELD.width - 24 - bw; const by = 52;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(bx, by, bw, 12, 6);
    ctx.fill();
    const hpr = Math.max(state.hp / PLAYER.hp, 0);
    ctx.fillStyle = hpr > 0.5 ? '#59ffa0' : hpr > 0.25 ? '#ffd23d' : '#ff3b5c';
    if (hpr > 0) {
      roundRect(bx, by, bw * hpr, 12, 6);
      ctx.fill();
    }
    text('HULL', bx - 8, by + 11, 12, COLORS.dim, 'right', 700);
    // Active power-ups, bottom left.
    let py = FIELD.height - 24;
    for (const [kind, def] of Object.entries(POWERUPS)) {
      const t = state.power[kind];
      if (t > 0 && def.seconds > 0) {
        text(`${def.label} ${Math.ceil(t)}s`, 24, py, 14, def.color, 'left', 700);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(110, py - 11, 90, 7);
        ctx.fillStyle = def.color;
        ctx.fillRect(110, py - 11, 90 * Math.min(t / def.seconds, 1), 7);
        py -= 22;
      }
    }
  }

  function drawBanner(state) {
    const b = state.banner;
    if (!b.t || !b.text) return;
    const a = Math.min(1, b.t / 0.4, (2.0 - b.t) / 0.3 + 0.4);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.textAlign = 'center';
    glow(COLORS.gold, 24);
    ctx.font = font(64, 800);
    ctx.fillStyle = COLORS.text;
    ctx.fillText(b.text, FIELD.width / 2, FIELD.height / 2 - 40);
    ctx.shadowBlur = 0;
    ctx.font = font(20, 600);
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(b.sub, FIELD.width / 2, FIELD.height / 2 + 2);
    ctx.restore();
  }

  function drawPanel(title, titleColor, lines, prompt, promptColor = COLORS.gold) {
    ctx.fillStyle = 'rgba(3, 6, 20, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 640;
    const h = 130 + lines.length * 34 + 84;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = 'rgba(10, 16, 48, 0.92)';
    ctx.strokeStyle = 'rgba(77, 232, 255, 0.45)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    glow(titleColor, 22);
    ctx.font = font(52, 800);
    ctx.fillStyle = titleColor;
    ctx.fillText(title, FIELD.width / 2, y + 82);
    ctx.shadowBlur = 0;
    lines.forEach((line, i) => {
      ctx.font = font(line.size || 19, line.weight || 500);
      ctx.fillStyle = line.color || COLORS.dim;
      ctx.fillText(line.text, FIELD.width / 2, y + 132 + i * 34);
    });
    ctx.font = font(21, 700);
    ctx.fillStyle = promptColor;
    ctx.fillText(prompt, FIELD.width / 2, y + h - 34);
  }

  function draw(state, screen, best, opts = {}) {
    stateTime = opts.time ?? state.time;
    const time = stateTime;
    const shake = particles ? particles.offset(time) : { x: 0, y: 0 };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.bgTop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + shake.x * view.scale, view.y + shake.y * view.scale);

    drawBackground(time);

    for (const p of state.powerups) if (p.active) drawPowerupIcon(p, time);

    for (const e of state.enemies) if (e.active) drawEnemyShape(e);

    // Enemy bullets: pink orbs.
    for (const b of state.ebullets) {
      if (!b.active) continue;
      glow(COLORS.enemyBullet, 10);
      ctx.fillStyle = COLORS.enemyBullet;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Player bullets: cyan streaks along their flight.
    for (const b of state.bullets) {
      if (!b.active) continue;
      const len = 14;
      const mag = Math.hypot(b.vx, b.vy) || 1;
      const nx = b.vx / mag; const ny = b.vy / mag;
      glow(COLORS.bullet, 8);
      ctx.strokeStyle = COLORS.bullet;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - nx * len, b.y - ny * len);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // The player's ship.
    const pl = state.player;
    if (pl.alive) {
      const blink = pl.invuln > 0 && Math.floor(time * 12) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(pl.x, pl.y);
        ctx.rotate(pl.angle);
        // Engine flame, flickering with time.
        const flame = 10 + Math.sin(time * 40) * 4 + (Math.hypot(pl.vx, pl.vy) > 60 ? 6 : 0);
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.moveTo(-12, 6);
        ctx.lineTo(-12 - flame, 0);
        ctx.lineTo(-12, -6);
        ctx.closePath();
        ctx.fill();
        glow(COLORS.player, 18);
        drawShipShape(14, COLORS.player, COLORS.playerDark);
        ctx.restore();
        ctx.shadowBlur = 0;
        if (state.power.shield > 0) {
          ctx.globalAlpha = 0.55 + 0.25 * Math.sin(time * 6);
          ctx.strokeStyle = POWERUPS.shield.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(pl.x, pl.y, 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }

    if (particles) particles.draw(ctx);

    // Aim reticle while playing.
    if (screen === SCREEN_PLAY && opts.mouse && opts.mouse.inside) {
      ctx.strokeStyle = 'rgba(230, 246, 255, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(opts.mouse.x, opts.mouse.y, 10, 0, Math.PI * 2);
      ctx.moveTo(opts.mouse.x - 15, opts.mouse.y);
      ctx.lineTo(opts.mouse.x - 6, opts.mouse.y);
      ctx.moveTo(opts.mouse.x + 6, opts.mouse.y);
      ctx.lineTo(opts.mouse.x + 15, opts.mouse.y);
      ctx.moveTo(opts.mouse.x, opts.mouse.y - 15);
      ctx.lineTo(opts.mouse.x, opts.mouse.y - 6);
      ctx.moveTo(opts.mouse.x, opts.mouse.y + 6);
      ctx.lineTo(opts.mouse.x, opts.mouse.y + 15);
      ctx.stroke();
    }

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, best);
    drawBanner(state);

    // Damage flash: a red vignette that fades with state.flash.
    if (state.flash > 0) {
      const g = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.3, FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.75);
      g.addColorStop(0, 'rgba(255,59,92,0)');
      g.addColorStop(1, `rgba(255,59,92,${(state.flash * 1.4).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }

    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(3, 6, 20, 0.45)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      glow('#4de8ff', 30);
      ctx.font = font(92, 800);
      ctx.fillStyle = '#eafcff';
      ctx.fillText('STARFORGE', FIELD.width / 2, 218);
      ctx.shadowBlur = 0;
      ctx.font = font(22, 600);
      ctx.fillStyle = COLORS.gold;
      ctx.fillText('FORGE YOUR LEGEND AMONG THE STARS', FIELD.width / 2, 258);
      ctx.font = font(19, 500);
      ctx.fillStyle = COLORS.text;
      ctx.fillText('WASD / arrows to fly  ·  mouse to aim  ·  hold click or Space to fire', FIELD.width / 2, 330);
      ctx.fillStyle = COLORS.dim;
      ctx.fillText('Survive the waves. Grab spread, shield, heal and rapid-fire.', FIELD.width / 2, 362);
      ctx.fillText('P pauses  ·  M mutes  ·  brutes are slow but tanky, spitters shoot back', FIELD.width / 2, 394);
      ctx.font = font(20, 700);
      ctx.fillStyle = COLORS.dim;
      ctx.fillText(`BEST  ${best}`, FIELD.width / 2, 452);
      const pulse = 0.65 + 0.35 * Math.sin(time * 4);
      ctx.globalAlpha = pulse;
      ctx.font = font(24, 700);
      ctx.fillStyle = COLORS.gold;
      ctx.fillText('CLICK OR PRESS SPACE TO LAUNCH', FIELD.width / 2, 516);
      ctx.globalAlpha = 1;
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', COLORS.text, [{ text: 'The swarm will wait for you.' }], 'PRESS P TO RESUME');
    } else if (screen === SCREEN_OVER) {
      const acc = state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0;
      drawPanel('SHIP DESTROYED', COLORS.danger, [
        { text: `SCORE   ${state.score}`, size: 24, weight: 700, color: COLORS.text },
        { text: `BEST   ${Math.max(best, state.score)}`, size: 20, weight: 600 },
        { text: `WAVE REACHED   ${state.wave}      KILLS   ${state.kills}`, size: 20, weight: 600 },
        { text: `ACCURACY   ${acc}%`, size: 20, weight: 600 },
      ], 'PRESS SPACE TO FLY AGAIN');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
