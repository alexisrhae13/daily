/*
 * sounds.js — tiny synthesized desk sounds. No audio files, ever.
 *
 * Everything is made with the WebAudio API from filtered noise and
 * little sine "pops", so the journal stays a handful of text files:
 *   peel()    sticker lifting off the sheet  (soft sticky tear + pop)
 *   place()   sticker/tape landing on paper  (gentle pat)
 *   tear()    washi pulled / lengthened      (papery rip)
 *   scratch   pen on paper while drawing     (start/move/stop)
 *   flip()    page turning                  (soft whoosh)
 *   crumple() item into the trash            (crinkly ball of paper)
 *   tick()    quiet UI click for tabs/menus
 *
 * Rules: the AudioContext is created lazily on the first user gesture
 * (browsers require it, and silence until touched is calmer anyway).
 * The mute choice persists in localStorage. Volumes are deliberately
 * low — these are desk sounds, not notifications.
 */

let ctx = null;          // created on first gesture
let master = null;       // one gain knob for everything
let noiseBuffer = null;  // shared white-noise buffer, filtered per sound
let muted = localStorage.getItem("journal-muted") === "1";

export const isMuted = () => muted;
export function setMuted(value) {
  muted = value;
  localStorage.setItem("journal-muted", value ? "1" : "0");
  if (master) master.gain.value = value ? 0 : 0.9;
}

/* Build the audio graph once, on first use (always inside a gesture). */
function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false; // very old browser: stay silent, stay calm
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  // Two seconds of white noise; every sound below is this, sculpted.
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

/* One burst of filtered noise with an envelope — the workhorse. */
function noiseBurst({ duration = 0.2, type = "bandpass", from = 1200, to = null,
                      q = 1, gain = 0.15, attack = 0.01, delay = 0 }) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t0);
  if (to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + duration);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter).connect(env).connect(master);
  src.start(t0); src.stop(t0 + duration + 0.05);
}

/* A short sine blip — the "pop" half of peel/place. */
function pop({ from = 500, to = 180, duration = 0.09, gain = 0.12, delay = 0 }) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(to, t0 + duration);
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(env).connect(master);
  osc.start(t0); osc.stop(t0 + duration + 0.02);
}

/* Sticker peeling off its sheet: sticky high tear, then a soft pop. */
export function peel() {
  noiseBurst({ duration: 0.22, from: 2600, to: 900, q: 2.5, gain: 0.10, attack: 0.03 });
  pop({ from: 720, to: 240, duration: 0.08, gain: 0.07, delay: 0.10 });
}
/* Something landing flat on paper. */
export function place() {
  noiseBurst({ duration: 0.10, type: "lowpass", from: 900, gain: 0.12, attack: 0.005 });
  pop({ from: 340, to: 150, duration: 0.07, gain: 0.06 });
}
/* Washi tape pulled from the roll / stretched longer: papery rip. */
export function tear() {
  noiseBurst({ duration: 0.28, from: 1800, to: 500, q: 1.2, gain: 0.12, attack: 0.02 });
  noiseBurst({ duration: 0.18, from: 3200, to: 1400, q: 3, gain: 0.05, delay: 0.04 });
}
/* Page turning: a slow filtered whoosh, down then up. */
export function flip() {
  noiseBurst({ duration: 0.45, from: 500, to: 1600, q: 0.8, gain: 0.10, attack: 0.12 });
  noiseBurst({ duration: 0.35, from: 1400, to: 400, q: 0.8, gain: 0.07, attack: 0.10, delay: 0.16 });
}
/* Paper ball into the trash: a few crinkly bursts. */
export function crumple() {
  for (let i = 0; i < 5; i++) {
    noiseBurst({ duration: 0.07, from: 900 + Math.random() * 2200, q: 4,
                 gain: 0.10, attack: 0.004, delay: i * 0.055 });
  }
  pop({ from: 220, to: 90, duration: 0.12, gain: 0.08, delay: 0.28 });
}
/* Quiet tab/menu tick. */
export function tick() {
  pop({ from: 880, to: 620, duration: 0.045, gain: 0.035 });
}

/* Pen scratch: a continuous filtered-noise loop whose volume follows
   drawing speed — still pen, silent page; fast pen, audible scritch.
   Call scratchStart() on stroke begin, scratchMove(speed) per move,
   scratchStop() on lift. */
let scratch = null;
export function scratchStart(kind = "pen") {
  if (!ensureAudio() || muted || scratch) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass"; filter.Q.value = 0.7;
  // Markers squeak lower, highlighters hiss soft and wide, pens
  // scritch, and the eraser is a low rubber-on-paper hush.
  filter.frequency.value = kind === "marker" ? 1400
    : kind === "highlighter" ? 2600
    : kind === "eraser" ? 750 : 3400;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(master);
  src.start();
  scratch = { src, gain, kind };
}
export function scratchMove(speedPxPerSec) {
  if (!scratch) return;
  const target = Math.min(0.16, speedPxPerSec / 9000) *
                 (scratch.kind === "highlighter" ? 0.6
                  : scratch.kind === "eraser" ? 0.85 : 1);
  scratch.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.03);
}
export function scratchStop() {
  if (!scratch) return;
  const { src, gain } = scratch;
  scratch = null;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } }, 160);
}
