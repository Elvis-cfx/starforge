// Particles, floating score text and screen shake: all the juice. One fixed pool, no
// allocation during play, so the frame rate never stutters on an explosion.
const MAX_PARTICLES = 420;
const MAX_TEXTS = 24;

export function createParticles() {
  const pool = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 2, color: '#fff', drag: 0.92, ring: false });
  }
  const texts = [];
  for (let i = 0; i < MAX_TEXTS; i += 1) {
    texts.push({ active: false, x: 0, y: 0, life: 0, max: 1, str: '', color: '#fff', size: 16 });
  }
  let trauma = 0;
  let cursor = 0;

  function spawn(x, y, vx, vy, life, size, color, drag = 0.92, ring = false) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX_PARTICLES;
    p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.max = life; p.size = size; p.color = color; p.drag = drag; p.ring = ring;
  }

  return {
    // A radial burst of sparks plus an expanding ring; `big` for brutes and the player.
    explosion(x, y, color, big = false) {
      const count = big ? 34 : 16;
      for (let i = 0; i < count; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = (big ? 260 : 170) * (0.3 + Math.random() * 0.7);
        spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.4 + Math.random() * 0.5, big ? 3.5 : 2.5, i % 3 === 0 ? '#ffffff' : color, 0.9);
      }
      spawn(x, y, 0, 0, 0.35, big ? 90 : 46, color, 1, true);
      this.shake(big ? 0.55 : 0.3);
    },
    sparks(x, y, color, n = 6) {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 120 + Math.random() * 160;
        spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.25 + Math.random() * 0.2, 2, color, 0.88);
      }
    },
    // Engine thrust: short-lived cyan dots behind the ship.
    thrust(x, y, angle) {
      const a = angle + Math.PI + (Math.random() - 0.5) * 0.7;
      const sp = 90 + Math.random() * 60;
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.25, 2.5, Math.random() < 0.5 ? '#4de8ff' : '#ffb347', 0.94);
    },
    text(x, y, str, color = '#e6f6ff', size = 16) {
      let t = texts.find((item) => !item.active);
      if (!t) t = texts[0];
      t.active = true; t.x = x; t.y = y; t.life = 0.9; t.max = 0.9; t.str = str; t.color = color; t.size = size;
    },
    shake(amount) { trauma = Math.min(1, trauma + amount); },
    update(dt) {
      trauma = Math.max(0, trauma - dt * 1.6);
      for (const p of pool) {
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) { p.active = false; continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= p.drag; p.vy *= p.drag;
      }
      for (const t of texts) {
        if (!t.active) continue;
        t.life -= dt;
        if (t.life <= 0) { t.active = false; continue; }
        t.y -= 42 * dt;
      }
    },
    // The camera offset for this frame: trauma squared, so small hits barely move it.
    offset(time) {
      const s = trauma * trauma * 13;
      return {
        x: s * (Math.sin(time * 91.7) * 0.6 + Math.sin(time * 47.3) * 0.4),
        y: s * (Math.cos(time * 83.1) * 0.6 + Math.cos(time * 59.7) * 0.4),
      };
    },
    draw(ctx) {
      for (const p of pool) {
        if (!p.active) continue;
        const a = Math.max(p.life / p.max, 0);
        if (p.ring) {
          ctx.globalAlpha = a * 0.8;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - a) + 6, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.globalAlpha = a;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (const t of texts) {
        if (!t.active) continue;
        const a = Math.max(t.life / t.max, 0);
        ctx.globalAlpha = a;
        ctx.font = `700 ${t.size}px ${'system-ui, sans-serif'}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = t.color;
        ctx.fillText(t.str, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    },
    // Only used by the shot scenes, which run the world without a loop.
    reset() {
      for (const p of pool) p.active = false;
      for (const t of texts) t.active = false;
      trauma = 0;
    },
  };
}
