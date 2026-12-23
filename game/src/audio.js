// Synthesized WebAudio: engine hum, item chime, boost whoosh, EMP zap, fanfare.
let ctx = null, engine = null, muted = false;
export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.value = 60; g.gain.value = 0;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
  o.connect(f).connect(g).connect(ctx.destination); o.start();
  engine = { o, g };
}
export function engineSound(speedRatio, on) {
  if (!engine) return;
  engine.o.frequency.value = 55 + speedRatio * 165;
  engine.g.gain.value = muted || !on ? 0 : 0.028 + speedRatio * 0.03;
}
export function toggleMute() { muted = !muted; return muted; }
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
export const sfx = {
  count: () => tone(440, 0.16, 'square', 0.08),
  go: () => tone(880, 0.4, 'square', 0.1),
  item: () => { tone(990, 0.1, 'sine', 0.12); setTimeout(() => tone(1320, 0.14, 'sine', 0.12), 70); },
  boost: () => tone(300, 0.45, 'sawtooth', 0.09, 700),
  emp: () => tone(1200, 0.35, 'square', 0.08, -1000),
  bump: () => tone(120, 0.15, 'triangle', 0.14, -60),
  lap: () => { tone(784, 0.12, 'sine', 0.11); setTimeout(() => tone(1046, 0.18, 'sine', 0.11), 110); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.32, 'triangle', 0.13), i * 150)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.11), i * 170)),
};
