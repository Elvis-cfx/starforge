// All sound is synthesised with WebAudio — no audio files, nothing fetched. The context
// is created on the first user gesture (browsers block sound before one), and every effect
// is a short oscillator or filtered-noise burst so the game stays quiet until played.
let ctx = null;
let master = null;
let muted = false;

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function tone({ type = 'square', from = 440, to = null, seconds = 0.08, gain = 0.5, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t0 + seconds);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

function noise({ seconds = 0.3, gain = 0.5, freq = 1200, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const audio = {
  // Call from any click / keydown so the first shot can be heard.
  unlock() { ensure(); },
  toggleMute() {
    muted = !muted;
    return muted;
  },
  shoot() { tone({ type: 'square', from: 880, to: 320, seconds: 0.07, gain: 0.16 }); },
  enemyShoot() { tone({ type: 'sawtooth', from: 220, to: 140, seconds: 0.12, gain: 0.1 }); },
  explosion(big = false) {
    noise({ seconds: big ? 0.55 : 0.3, gain: big ? 0.6 : 0.35, freq: big ? 900 : 1400 });
    tone({ type: 'sine', from: big ? 160 : 220, to: 40, seconds: big ? 0.5 : 0.25, gain: 0.35 });
  },
  hit() { tone({ type: 'sawtooth', from: 180, to: 60, seconds: 0.18, gain: 0.3 }); noise({ seconds: 0.12, gain: 0.2, freq: 800 }); },
  pickup() {
    tone({ type: 'sine', from: 523, seconds: 0.09, gain: 0.3 });
    tone({ type: 'sine', from: 659, seconds: 0.09, gain: 0.3, delay: 0.08 });
    tone({ type: 'sine', from: 784, seconds: 0.14, gain: 0.3, delay: 0.16 });
  },
  wave() {
    tone({ type: 'triangle', from: 330, to: 660, seconds: 0.22, gain: 0.25 });
    tone({ type: 'triangle', from: 495, to: 990, seconds: 0.22, gain: 0.2, delay: 0.12 });
  },
  gameOver() {
    tone({ type: 'sawtooth', from: 392, to: 98, seconds: 0.9, gain: 0.3 });
    tone({ type: 'sawtooth', from: 311, to: 78, seconds: 0.9, gain: 0.25, delay: 0.25 });
  },
  click() { tone({ type: 'sine', from: 660, to: 520, seconds: 0.05, gain: 0.2 }); },
};
