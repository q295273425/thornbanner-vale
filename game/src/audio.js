// WebAudio synthesis only — no audio files, no network.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, delay = 0, low = 800 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: 'triangle', gain: 0.06 }),
  move: () => { noise(0.12, { gain: 0.04, low: 500 }); tone(220, 0.1, { type: 'triangle', gain: 0.03, slide: 60 }); },
  swing: () => noise(0.14, { gain: 0.09, low: 2400 }),
  hit: () => { noise(0.16, { gain: 0.14, low: 900 }); tone(140, 0.16, { type: 'square', gain: 0.05, slide: -60 }); },
  crit: () => { noise(0.22, { gain: 0.16, low: 1600 }); tone(880, 0.2, { type: 'sawtooth', gain: 0.05, slide: -400 }); },
  miss: () => noise(0.12, { gain: 0.05, low: 3000 }),
  bow: () => { tone(1200, 0.12, { type: 'sawtooth', gain: 0.03, slide: -700 }); noise(0.08, { gain: 0.04, low: 3000 }); },
  magic: () => { tone(520, 0.3, { type: 'sine', gain: 0.09, slide: 500 }); tone(1040, 0.25, { type: 'triangle', gain: 0.05, delay: 0.05, slide: 300 }); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', gain: 0.07, delay: i * 0.08 })),
  guard: () => tone(330, 0.18, { type: 'triangle', gain: 0.08, slide: 110 }),
  death: () => tone(300, 0.45, { type: 'triangle', gain: 0.09, slide: -220 }),
  levelup: () => [440, 554, 659, 880].forEach((f, i) => tone(f, 0.2, { type: 'triangle', gain: 0.08, delay: i * 0.07 })),
  turn: () => { tone(392, 0.14, { type: 'triangle', gain: 0.07 }); tone(523, 0.18, { type: 'triangle', gain: 0.07, delay: 0.1 }); },
  enemyTurn: () => { tone(262, 0.16, { type: 'triangle', gain: 0.07 }); tone(196, 0.22, { type: 'triangle', gain: 0.07, delay: 0.1 }); },
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, { type: 'triangle', gain: 0.09, delay: i * 0.13 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.08, delay: i * 0.16 })),
  ui: () => tone(520, 0.05, { type: 'triangle', gain: 0.04 }),
};
