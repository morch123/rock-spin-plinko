/**
 * All sounds are synthesised with Web Audio: no files, nothing to download.
 *
 * - peg:    short tick, pitch rises as the ball goes down; rate-limited so 50 balls make a soft rattle, not a buzz;
 * - land:   the ball dropping into a cup, brighter for better multipliers;
 * - bigWin: a cup paying ×10 and more (instead of `land`).
 *
 * Two sets. «rock» is the original one (metal tick, amp kick, power chord) and plays in the game's own designs.
 * «street» plays in the Rock Spin app's «Стрит» skin: light «material» sounds in the spirit of the app's Mines set,
 * picked by Karyna on 15.12 from takes she listened to (RockSpin-app-art/plinko-mockups/sounds-2026-12-15): a bead
 * that steps up a pentatonic run row by row (take Ж), a soft paper cup with a mallet note for a win (В), and coins
 * pouring for a big win (Б, the same coins as the app's Mines win). `renderSounds` plays the same code offline.
 *
 * A compressor on the master bus keeps many overlapping sounds from clipping.
 * The AudioContext is created on the first user gesture (browser autoplay rules).
 */

const PEG_MIN_GAP = 0.028; // s between peg ticks, across all balls
const LAND_MIN_GAP = 0.04;

export type SoundSet = 'rock' | 'street';
/** the set for the design on screen (App.tsx puts it on <html data-skin>) */
const currentSet = (): SoundSet =>
  document.documentElement.dataset.skin === 'street' ? 'street' : 'rock';

/** a major pentatonic run: the street peg plays it from the top row down */
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3, 10 / 3, 4];
const pentaNote = (base: number, k: number) =>
  base * (PENTA[Math.min(PENTA.length - 1, Math.round(k * (PENTA.length - 1)))] ?? 1);

/** everything a sound needs: where to play it and the shared buffers */
interface Bus {
  ctx: BaseAudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  distortion: WaveShaperNode;
}

/** the master chain (gain → compressor → speakers) and the shared noise and distortion */
function makeBus(ctx: BaseAudioContext, level: number): Bus & { master: GainNode } {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.ratio.value = 6;
  const master = ctx.createGain();
  master.gain.value = level;
  master.connect(compressor).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const distortion = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 6);
  }
  distortion.curve = curve;
  return { ctx, out: master, master, noise, distortion };
}

/* ---------- small instruments ---------- */

/** an envelope: quick attack, exponential fall */
function env(b: Bus, t: number, peak: number, len: number, attack = 0.003): GainNode {
  const g = b.ctx.createGain();
  // silent until the envelope starts: a source may start a frame before its first gain event (rounding of t), and
  // a gain node's default of 1 would let one raw noise sample through — a click
  g.gain.value = 0;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  return g;
}

function tone(
  b: Bus,
  t: number,
  f: number,
  len: number,
  peak: number,
  type: OscillatorType = 'sine',
  slideTo?: number,
) {
  const o = b.ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  o.connect(env(b, t, peak, len)).connect(b.out);
  o.start(t);
  o.stop(t + len + 0.03);
}

function hiss(
  b: Bus,
  t: number,
  len: number,
  peak: number,
  kind: BiquadFilterType,
  f: number,
  q = 1,
) {
  const src = b.ctx.createBufferSource();
  src.buffer = b.noise;
  const flt = b.ctx.createBiquadFilter();
  flt.type = kind;
  flt.frequency.setValueAtTime(f, t);
  flt.Q.value = q;
  src
    .connect(flt)
    .connect(env(b, t, peak, len, 0.002))
    .connect(b.out);
  src.start(t, Math.random() * Math.max(0, b.noise.duration - len - 0.05));
  src.stop(t + len + 0.03);
}

/** a square note through a closing filter (the rock set's pluck) */
function pluck(b: Bus, t: number, freq: number, level: number, length: number) {
  const osc = b.ctx.createOscillator();
  const gain = b.ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  const filter = b.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq * 6, t);
  filter.frequency.exponentialRampToValueAtTime(freq * 1.5, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(filter).connect(gain).connect(b.out);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

/** one coin: two bright inharmonic partials, a short ring (as the app's Mines win) */
function coin(b: Bus, t: number, f: number, peak: number) {
  tone(b, t, f, 0.22, peak);
  tone(b, t, f * 1.47, 0.16, peak * 0.6);
  hiss(b, t, 0.02, peak * 0.5, 'highpass', 6000);
}

/** a soft mallet note: the note, a high partial and a short knock (a marimba bar) */
function mallet(b: Bus, t: number, f: number, peak: number) {
  tone(b, t, f, 0.42, peak);
  tone(b, t, f * 3.98, 0.08, peak * 0.22);
  hiss(b, t, 0.012, peak * 0.35, 'bandpass', f * 2, 2);
}

/** how good a cup is: 0 a loss, 1 its stake back or a little more, 2 ×2–×4, 3 ×5 and up */
const tier = (m: number) => (m < 1 ? 0 : m < 2 ? 1 : m < 5 ? 2 : 3);

/* ---------- the sounds ---------- */

function pegSound(b: Bus, t: number, row: number, rows: number, set: SoundSet) {
  const k = rows > 0 ? row / rows : 0;
  if (set === 'street') {
    // a light bead, each row a step up a pentatonic run, so a fall sounds like a little tune
    const f = pentaNote(1568, k);
    tone(b, t, f, 0.04, 0.032);
    tone(b, t, f * 1.47, 0.02, 0.012);
  } else {
    // a metallic tick
    const osc = b.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 1100 + k * 700 + Math.random() * 60;
    osc.connect(env(b, t, 0.05, 0.05)).connect(b.out);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}

function landSound(b: Bus, t: number, m: number, set: SoundSet) {
  if (set === 'street') {
    // a soft paper-cup tap, then for a win a mallet note, higher for a better cup
    const level = tier(m);
    hiss(b, t, 0.06, 0.16, 'bandpass', 520, 1.4);
    tone(b, t, 260, 0.06, 0.1);
    if (level) mallet(b, t + 0.03, [0, 523.25, 659.25, 783.99][level] ?? 783.99, 0.18);
  } else {
    // an amp kick, grille rattle and, for a win, a square pluck
    const win = m >= 1;
    const kick = b.ctx.createOscillator();
    const kickGain = b.ctx.createGain();
    kick.frequency.setValueAtTime(win ? 150 : 110, t);
    kick.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    kickGain.gain.setValueAtTime(win ? 0.45 : 0.3, t);
    kickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    kick.connect(kickGain).connect(b.out);
    kick.start(t);
    kick.stop(t + 0.25);
    hiss(b, t, 0.12, win ? 0.12 : 0.06, 'bandpass', win ? 2400 : 900, 1.2);
    if (win) pluck(b, t, 330 * 2 ** (Math.min(4, Math.log2(m + 1)) / 2), 0.08, 0.25);
  }
}

function bigWinSound(b: Bus, t: number, set: SoundSet) {
  if (set === 'street') {
    // coins pouring out, no tune: a soft low push and a long stream of coins
    tone(b, t, 180, 0.18, 0.3, 'sine', 90);
    const coins = 30;
    for (let i = 0; i < coins; i++)
      coin(
        b,
        t + 0.04 + 1.3 * Math.pow(i / coins, 1.3) + Math.random() * 0.03,
        2200 + Math.random() * 2000,
        0.09 + Math.random() * 0.08,
      );
  } else {
    // a distorted E5 power chord with a rising sweep
    const pre = b.ctx.createGain();
    pre.gain.value = 0.35;
    const sweep = b.ctx.createBiquadFilter();
    sweep.type = 'lowpass';
    sweep.frequency.setValueAtTime(900, t);
    sweep.frequency.exponentialRampToValueAtTime(3200, t + 0.35);
    const out = b.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
    out.gain.setValueAtTime(0.32, t + 0.5);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    pre.connect(b.distortion).connect(sweep).connect(out).connect(b.out);
    for (const freq of [82.41, 123.47, 164.81]) {
      for (const detune of [-7, 7]) {
        const osc = b.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(pre);
        osc.start(t);
        osc.stop(t + 1.7);
      }
    }
    pluck(b, t + 0.08, 659.25, 0.12, 0.6);
    pluck(b, t + 0.2, 987.77, 0.1, 0.7);
  }
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private bus: (Bus & { master: GainNode }) | null = null;
  private muted = false;
  private lastPeg = 0;
  private lastLand = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bus && this.ctx) {
      this.bus.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    }
  }

  /** Call from a user gesture (pointerdown / keydown). Safe to call many times. */
  unlock(): void {
    if (!this.ctx) this.create();
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  private create(): void {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      this.bus = makeBus(ctx, this.muted ? 0 : 0.8);
      this.ctx = ctx;
    } catch {
      this.ctx = null;
      this.bus = null;
    }
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || !this.bus || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Ball touched a peg on `row` of `rows`. */
  peg(row: number, rows: number): void {
    const ctx = this.ready();
    if (!ctx || !this.bus) return;
    const t = ctx.currentTime;
    if (t - this.lastPeg < PEG_MIN_GAP) return;
    this.lastPeg = t;
    pegSound(this.bus, t, row, rows, currentSet());
  }

  /** Ball landed in a bin paying `multiplier`. */
  land(multiplier: number): void {
    const ctx = this.ready();
    if (!ctx || !this.bus) return;
    const t = ctx.currentTime;
    if (t - this.lastLand < LAND_MIN_GAP) return;
    this.lastLand = t;
    landSound(this.bus, t, multiplier, currentSet());
  }

  /** A big win (×10 and more). */
  bigWin(): void {
    const ctx = this.ready();
    if (!ctx || !this.bus) return;
    bigWinSound(this.bus, ctx.currentTime, currentSet());
  }
}

/** One sound at a moment of a recording. */
export type SoundCue =
  | { at: number; name: 'peg'; set: SoundSet; row: number; rows: number }
  | { at: number; name: 'land'; set: SoundSet; mult: number }
  | { at: number; name: 'bigWin'; set: SoundSet };

/** Plays cues into a buffer, offline, through the same chain the game uses (for recordings of the sounds). */
export async function renderSounds(
  cues: SoundCue[],
  seconds: number,
  rate = 48000,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const bus = makeBus(ctx, 0.8);
  for (const c of cues) {
    if (c.name === 'peg') pegSound(bus, c.at, c.row, c.rows, c.set);
    else if (c.name === 'land') landSound(bus, c.at, c.mult, c.set);
    else bigWinSound(bus, c.at, c.set);
  }
  return ctx.startRendering();
}
