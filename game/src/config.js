// Starforge: every tunable number in one place. The arena is a fixed 1280x720 field;
// the renderer scales it to the window, so the game looks the same everywhere.
export const STEP = 1 / 60;
export const FIELD = { width: 1280, height: 720 };
export const BEST_KEY = 'starforge.best';

export const PLAYER = {
  radius: 13,
  accel: 2400,
  maxSpeed: 360,
  drag: 0.9,
  hp: 100,
  lives: 3,
  fireInterval: 0.16,
  rapidInterval: 0.08,
  bulletSpeed: 640,
  bulletDamage: 10,
  invulnSeconds: 1.6,
  respawnSeconds: 1.2,
};

export const BULLET = { radius: 4, life: 1.1 };
export const ENEMY_BULLET = { radius: 6, speed: 240, damage: 8, life: 4 };

// Enemy kinds: one clear job each, one colour each, so the player reads the field at a glance.
export const ENEMIES = {
  drifter: {
    kind: 'drifter', name: 'Drifter', color: '#ff4fd8', dark: '#a3127d',
    radius: 14, hp: 20, speed: 150, score: 100, contact: 12, shape: 'tri',
  },
  spitter: {
    kind: 'spitter', name: 'Spitter', color: '#59ffa0', dark: '#0d7a44',
    radius: 16, hp: 30, speed: 78, score: 150, contact: 10, shape: 'diamond',
    shootInterval: 1.9, keepDistance: 270,
  },
  brute: {
    kind: 'brute', name: 'Brute', color: '#ff9a3d', dark: '#9a5200',
    radius: 27, hp: 95, speed: 48, score: 300, contact: 25, shape: 'hex',
  },
  elite: {
    kind: 'elite', name: 'Forge Tyrant', color: '#ff3b5c', dark: '#7d0a22',
    radius: 42, hp: 420, speed: 34, score: 1000, contact: 35, shape: 'hex',
    shootInterval: 2.4, keepDistance: 320, burst: 8,
  },
};

// Wave n: drifters 4 + 2n, spitters min(1 + n, 6), brutes floor(n / 2); wave 5+ adds one elite.
export function waveComposition(n, rng) {
  const list = [];
  const drifters = 4 + 2 * n;
  const spitters = Math.min(1 + n, 6);
  const brutes = Math.floor(n / 2);
  for (let i = 0; i < drifters; i += 1) list.push('drifter');
  for (let i = 0; i < spitters; i += 1) list.push('spitter');
  for (let i = 0; i < brutes; i += 1) list.push('brute');
  if (n >= 5) list.push('elite');
  // Shuffle so the wave never arrives in one boring block.
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Enemy health and speed grow a little every wave, so wave 1 and wave 8 feel different.
export function waveScale(n) {
  return { hp: 1 + (n - 1) * 0.12, speed: 1 + Math.min((n - 1) * 0.03, 0.3) };
}

export const POWERUPS = {
  spread: { kind: 'spread', label: 'SPREAD', color: '#ffd23d', seconds: 12, weight: 30 },
  shield: { kind: 'shield', label: 'SHIELD', color: '#4dc3ff', seconds: 8, weight: 25 },
  heal: { kind: 'heal', label: '+30 HULL', color: '#7dff6a', seconds: 0, weight: 25 },
  rapid: { kind: 'rapid', label: 'RAPID', color: '#ff7ad9', seconds: 10, weight: 20 },
};
export const DROP_CHANCE = 0.14;

export const COLORS = {
  bgTop: '#04081a',
  bgBottom: '#0a1030',
  nebulaA: 'rgba(124, 58, 237, 0.20)',
  nebulaB: 'rgba(16, 185, 129, 0.14)',
  player: '#4de8ff',
  playerDark: '#0e7490',
  bullet: '#a5f3fc',
  enemyBullet: '#ff6b9d',
  text: '#e6f6ff',
  dim: '#8fb3d9',
  gold: '#ffd23d',
  danger: '#ff3b5c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
