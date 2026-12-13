// Tiny WebAudio synth: clicks, shots, hits, heals, victory. No audio files.
// Starts on first user gesture; M toggles mute.
let ctx = null;
let muted = false;

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(240, 0.12, 'sine', 0.05, 120),
  shoot: () => tone(920, 0.14, 'square', 0.035, -620),
  hit: () => { tone(150, 0.18, 'sawtooth', 0.07, -70); tone(80, 0.22, 'sine', 0.09, -30); },
  miss: () => tone(520, 0.16, 'sine', 0.04, 260),
  heal: () => { tone(523, 0.16, 'sine', 0.05); setTimeout(() => tone(784, 0.2, 'sine', 0.05), 90); },
  ability: () => tone(440, 0.2, 'triangle', 0.06, 330),
  momentum: () => { tone(784, 0.12, 'triangle', 0.06); setTimeout(() => tone(1175, 0.16, 'triangle', 0.06), 80); },
  down: () => tone(220, 0.4, 'sawtooth', 0.06, -160),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.07), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.32, 'triangle', 0.07), i * 160)),
};
