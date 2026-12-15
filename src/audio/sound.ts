/**
 * All sounds are synthesised with Web Audio: no files, nothing to download.
 *
 * - peg:    short tick, pitch rises as the ball goes down; rate-limited so 50 balls make a soft rattle, not a buzz;
 * - land:   the ball dropping into a cup, brighter for better multipliers;
 * - bigWin: a cup paying ×10 and more (instead of `land`).
 *
 * Each sound has takes A–D while the Rock Spin app's «Стрит» sounds are being chosen (Karyna, 15.12: «подготовь звуки
 * что бы поменять»): A is the original rock set (tick, amp kick, power chord); B–D are light «material» sounds in the
 * spirit of the Mines set she picked the same day (no booming bass, nothing harsh). The game plays A until her picks
 * are set in TAKES below; `renderSounds` plays the same code offline for the recordings she listens to.
 *
 * A compressor on the master bus keeps many overlapping sounds from clipping.
 * The AudioContext is created on the first user gesture (browser autoplay rules).
 */

const PEG_MIN_GAP = 0.028; // s between peg ticks, across all balls
const LAND_MIN_GAP = 0.04;

export type SoundName = 'peg' | 'land' | 'bigWin';
export type Take = 'a' | 'b' | 'c' | 'd';
export const TAKES: Take[] = ['a', 'b', 'c', 'd'];
/** the takes the game plays */
const PLAYING: Record<SoundName, Take> = { peg: 'a', land: 'a', bigWin: 'a' };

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
  fTo?: number,
) {
  const src = b.ctx.createBufferSource();
  src.buffer = b.noise;
  const flt = b.ctx.createBiquadFilter();
  flt.type = kind;
  flt.frequency.setValueAtTime(f, t);
  if (fTo) flt.frequency.exponentialRampToValueAtTime(fTo, t + len);
  flt.Q.value = q;
  src
    .connect(flt)
    .connect(env(b, t, peak, len, 0.002))
    .connect(b.out);
  src.start(t, Math.random() * Math.max(0, b.noise.duration - len - 0.05));
  src.stop(t + len + 0.03);
}

/** a square note through a closing filter (take A's pluck) */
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

/** a glass note: the note and an inharmonic partial over it (the app's Mines crystal) */
function glass(b: Bus, t: number, f: number, len: number, peak: number) {
  tone(b, t, f, len, peak);
  tone(b, t, f * 2.76, len * 0.55, peak * 0.3);
}

/** a soft mallet note: the note, its octave and a short knock (a marimba bar) */
function mallet(b: Bus, t: number, f: number, peak: number) {
  tone(b, t, f, 0.42, peak);
  tone(b, t, f * 3.98, 0.08, peak * 0.22);
  hiss(b, t, 0.012, peak * 0.35, 'bandpass', f * 2, 2);
}

/** how good a cup is: 0 a loss, 1 its stake back or a little more, 2 ×2–×4, 3 ×5 and up */
const tier = (m: number) => (m < 1 ? 0 : m < 2 ? 1 : m < 5 ? 2 : 3);

/* ---------- the sounds, by take ---------- */

function pegSound(b: Bus, t: number, row: number, rows: number, take: Take) {
  const k = rows > 0 ? row / rows : 0;
  const jitter = Math.random();
  if (take === 'b') {
    // B «стекло»: a tiny glass tick, a little higher row by row
    glass(b, t, 2300 + k * 900 + jitter * 80, 0.07, 0.035);
  } else if (take === 'c') {
    // C «дерево»: a soft wooden tock — a short knock and a low round note
    hiss(b, t, 0.012, 0.05, 'bandpass', 2600, 3);
    tone(b, t, 720 + k * 320 + jitter * 40, 0.03, 0.05);
  } else if (take === 'd') {
    // D «бусина»: a light metal bead, two high partials, very short and quiet
    const f = 3200 + k * 700 + jitter * 120;
    tone(b, t, f, 0.025, 0.034);
    tone(b, t, f * 1.47, 0.018, 0.018);
  } else {
    // A: the original metallic tick
    const osc = b.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 1100 + k * 700 + jitter * 60;
    osc.connect(env(b, t, 0.05, 0.05)).connect(b.out);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}

function landSound(b: Bus, t: number, m: number, take: Take) {
  const level = tier(m);
  if (take === 'b') {
    // B «монета в стакан»: a metal clink in the cup, then for a win one glass note, higher for a better cup
    tone(b, t, 2637, 0.1, level ? 0.11 : 0.07);
    tone(b, t, 3951, 0.07, level ? 0.065 : 0.04);
    hiss(b, t, 0.05, 0.08, 'bandpass', 1400, 1.5);
    if (level) glass(b, t + 0.05, [0, 988, 1319, 1760][level] ?? 1760, 0.45, 0.15);
  } else if (take === 'c') {
    // C «мягкий стакан»: a soft paper-cup tap, then for a win a mallet note, higher for a better cup
    hiss(b, t, 0.06, 0.16, 'bandpass', 520, 1.4);
    tone(b, t, 260, 0.06, 0.1);
    if (level) mallet(b, t + 0.03, [0, 523.25, 659.25, 783.99][level] ?? 783.99, 0.18);
  } else if (take === 'd') {
    // D «двойной дзинь»: a loss only ticks; a win rings the Mines crystal's double ding, higher for a better cup
    if (!level) {
      hiss(b, t, 0.02, 0.065, 'bandpass', 1800, 2);
      tone(b, t, 1175, 0.06, 0.04);
    } else {
      const f = [0, 880, 987.77, 1174.66][level] ?? 1174.66;
      glass(b, t, f, 0.14, 0.13);
      glass(b, t + 0.085, f * 1.335, 0.45, 0.16);
    }
  } else {
    // A: the original amp kick, grille rattle and, for a win, a square pluck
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

function bigWinSound(b: Bus, t: number, take: Take) {
  if (take === 'b') {
    // B «монеты сыплются»: a soft low push and a long stream of coins, no tune (the Mines win she picked)
    tone(b, t, 180, 0.18, 0.3, 'sine', 90);
    const coins = 30;
    for (let i = 0; i < coins; i++)
      coin(
        b,
        t + 0.04 + 1.3 * Math.pow(i / coins, 1.3) + Math.random() * 0.03,
        2200 + Math.random() * 2000,
        0.09 + Math.random() * 0.08,
      );
  } else if (take === 'c') {
    // C «стеклянный аккорд»: four glass notes running up, a soft shimmer over them
    [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) =>
      glass(b, t + i * 0.09, f, 1.3 - i * 0.1, 0.17),
    );
    hiss(b, t + 0.1, 0.9, 0.04, 'highpass', 7000);
  } else if (take === 'd') {
    // D «колокол и монеты»: two bell notes up, then a handful of coins
    glass(b, t, 1318.51, 0.7, 0.18);
    glass(b, t + 0.14, 1975.53, 1.0, 0.2);
    for (let i = 0; i < 12; i++)
      coin(b, t + 0.3 + i * 0.06 + Math.random() * 0.03, 2400 + Math.random() * 1600, 0.09);
  } else {
    // A: the original distorted E5 power chord with a rising sweep
    const pre = b.ctx.createGain();
    pre.gain.value = 0.35;
    const tone2 = b.ctx.createBiquadFilter();
    tone2.type = 'lowpass';
    tone2.frequency.setValueAtTime(900, t);
    tone2.frequency.exponentialRampToValueAtTime(3200, t + 0.35);
    const out = b.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
    out.gain.setValueAtTime(0.32, t + 0.5);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    pre.connect(b.distortion).connect(tone2).connect(out).connect(b.out);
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
    pegSound(this.bus, t, row, rows, PLAYING.peg);
  }

  /** Ball landed in a bin paying `multiplier`. */
  land(multiplier: number): void {
    const ctx = this.ready();
    if (!ctx || !this.bus) return;
    const t = ctx.currentTime;
    if (t - this.lastLand < LAND_MIN_GAP) return;
    this.lastLand = t;
    landSound(this.bus, t, multiplier, PLAYING.land);
  }

  /** A big win (×10 and more). */
  bigWin(): void {
    const ctx = this.ready();
    if (!ctx || !this.bus) return;
    bigWinSound(this.bus, ctx.currentTime, PLAYING.bigWin);
  }
}

/** One sound at a moment of a recording. */
export type SoundCue =
  | { at: number; name: 'peg'; take: Take; row: number; rows: number }
  | { at: number; name: 'land'; take: Take; mult: number }
  | { at: number; name: 'bigWin'; take: Take };

/** Plays cues into a buffer, offline, through the same chain the game uses: the recordings of the takes. */
export async function renderSounds(
  cues: SoundCue[],
  seconds: number,
  rate = 48000,
): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const bus = makeBus(ctx, 0.8);
  for (const c of cues) {
    if (c.name === 'peg') pegSound(bus, c.at, c.row, c.rows, c.take);
    else if (c.name === 'land') landSound(bus, c.at, c.mult, c.take);
    else bigWinSound(bus, c.at, c.take);
  }
  return ctx.startRendering();
}
