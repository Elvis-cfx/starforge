// Keyboard and mouse, read fresh every frame. WASD or arrows move, the mouse aims,
// holding click or Space fires. P / Escape pauses, M mutes, Space or click confirms.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, inside: false };
  let actions = 0;

  function toGame(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) actions |= ACTION_CONFIRM; }
    if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) actions |= ACTION_PAUSE; }
    if (e.code === 'KeyM') { if (!e.repeat) actions |= ACTION_MUTE; }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const p = toGame(e);
    mouse.x = p.x; mouse.y = p.y; mouse.inside = true;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGame(e);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.inside = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    mouse,
    // Normalised move vector from the keys held down right now.
    move() {
      let x = 0; let y = 0;
      keys.forEach((code) => {
        const d = MOVE_KEYS[code];
        if (d) { x += d[0]; y += d[1]; }
      });
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    firing() { return mouse.down || keys.has('Space'); },
    takeActions() { const a = actions; actions = 0; return a; },
  };
}
