// Tiny WebAudio synth: no audio files, no network. Sounds are short
// oscillator envelopes chosen per event; mute is one keypress away.

let ctx = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureContext() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, start, dur, type = "triangle", gain = 0.12) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t0 = ac.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function slide(from, to, start, dur, type = "sawtooth", gain = 0.07) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t0 = ac.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select() { tone(660, 0, 0.07, "sine", 0.06); },
  move() { tone(330, 0, 0.09, "triangle", 0.07); tone(392, 0.06, 0.09, "triangle", 0.06); },
  hit() { slide(220, 70, 0, 0.16, "square", 0.09); tone(140, 0, 0.14, "triangle", 0.12); },
  miss() { slide(900, 300, 0, 0.14, "sine", 0.05); },
  kill() { tone(523, 0, 0.12); tone(659, 0.09, 0.12); tone(784, 0.18, 0.2); },
  heal() { tone(523, 0, 0.14, "sine", 0.08); tone(784, 0.1, 0.2, "sine", 0.08); },
  chain() { slide(1400, 200, 0, 0.2, "sawtooth", 0.06); slide(1100, 160, 0.08, 0.18, "sawtooth", 0.05); },
  shield() { tone(196, 0, 0.22, "triangle", 0.1); tone(294, 0.05, 0.2, "triangle", 0.08); },
  turn() { tone(440, 0, 0.08, "sine", 0.05); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.28, "triangle", 0.11)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.3, "triangle", 0.1)); },
};
