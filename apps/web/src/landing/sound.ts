/**
 * Every sound on the landing page is synthesised here, so there are no audio files to load
 * and nothing is sampled from anyone else's system. Browsers only allow audio after a tap or
 * key press, so a first visit loads silently and the page finds its voice on the first touch.
 */

const STORAGE_KEY = "grantis:sound";
const SAMPLE_RATE = 44100;

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
const samples = new Map<number, { hall: Float32Array<ArrayBuffer>[]; noise: Float32Array<ArrayBuffer> }>();
let enabled = readPreference();
let lastHover = 0;
let hushed = false;
const listeners = new Set<() => void>();

function readPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function isSoundOn(): boolean {
  return enabled;
}

/** Silences a page without touching the visitor's own sound setting. */
export function hush(on: boolean) {
  hushed = on;
}

export function onSoundChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setSound(on: boolean) {
  enabled = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Private windows can refuse storage. The choice still holds for this visit.
  }
  if (on) unlockSound();
  listeners.forEach((fn) => fn());
}

/** The echo and the noise behind every whoosh. The slow part of starting up, so it is kept. */
function samplesAt(rate: number) {
  let made = samples.get(rate);
  if (!made) {
    const random = (seconds: number, fade: boolean) => {
      const data = new Float32Array(Math.floor(rate * seconds));
      for (let i = 0; i < data.length; i++) {
        const left = fade ? 1 - i / data.length : 1;
        data[i] = (Math.random() * 2 - 1) * left * left * left;
      }
      return data;
    };
    made = { hall: [random(1.4, true), random(1.4, true)], noise: random(1.5, false) };
    samples.set(rate, made);
  }
  return made;
}

/** Call when the page is idle so the first tap has nothing heavy to do. */
export function prepareSound() {
  if (enabled) samplesAt(SAMPLE_RATE);
}

/** Shared output chain: dry signal plus a short stone-hall echo, held under a limiter. */
export function buildBus(ac: BaseAudioContext): GainNode {
  const input = ac.createGain();
  input.gain.value = 2.4;

  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  limiter.connect(ac.destination);
  input.connect(limiter);

  const { hall: echo } = samplesAt(ac.sampleRate);
  const impulse = ac.createBuffer(2, echo[0].length, ac.sampleRate);
  echo.forEach((data, channel) => impulse.copyToChannel(data, channel));
  const hall = ac.createConvolver();
  hall.buffer = impulse;
  const wet = ac.createGain();
  wet.gain.value = 0.22;
  input.connect(hall).connect(wet).connect(limiter);
  return input;
}

/** Call from inside a tap or key press. */
export function unlockSound() {
  if (!enabled || hushed) return;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor({ sampleRate: SAMPLE_RATE });
    bus = buildBus(ctx);
  }
  if (ctx.state !== "running") void ctx.resume();
}

interface Out {
  ac: BaseAudioContext;
  bus: GainNode;
  at: number;
  pan: number;
}

function out(pan = 0): Out | null {
  if (!enabled || hushed || !ctx || !bus || ctx.state !== "running") return null;
  return { ac: ctx, bus, at: ctx.currentTime + 0.004, pan };
}

function voice(o: Out, at: number, dur: number, gain: number, attack: number): GainNode {
  const g = o.ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  const p = o.ac.createStereoPanner();
  p.pan.value = Math.max(-0.8, Math.min(0.8, o.pan));
  g.connect(p).connect(o.bus);
  return g;
}

/** Glass bell: a sine with a quickly fading overtone. */
function bell(o: Out, freq: number, delay: number, dur: number, gain: number, ratio = 3.01, bite = 1.1) {
  const at = o.at + delay;
  const g = voice(o, at, dur, gain, 0.004);
  const car = o.ac.createOscillator();
  const mod = o.ac.createOscillator();
  const depth = o.ac.createGain();
  car.frequency.value = freq;
  mod.frequency.value = freq * ratio;
  depth.gain.setValueAtTime(freq * bite, at);
  depth.gain.exponentialRampToValueAtTime(0.01, at + dur * 0.4);
  mod.connect(depth).connect(car.frequency);
  car.connect(g);
  car.start(at);
  mod.start(at);
  car.stop(at + dur + 0.05);
  mod.stop(at + dur + 0.05);
}

/** Water drop: one tone sliding between two pitches. */
function drop(o: Out, from: number, to: number, delay: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const at = o.at + delay;
  const g = voice(o, at, dur, gain, 0.006);
  const osc = o.ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + dur * 0.7);
  osc.connect(g);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

/** Air: filtered noise sweeping between two pitches. */
function air(o: Out, from: number, to: number, delay: number, dur: number, gain: number, q = 1.2) {
  const { noise } = samplesAt(o.ac.sampleRate);
  const buffer = o.ac.createBuffer(1, noise.length, o.ac.sampleRate);
  buffer.copyToChannel(noise, 0);
  const at = o.at + delay;
  const g = voice(o, at, dur, gain, dur * 0.4);
  const src = o.ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const band = o.ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = q;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + dur * 0.85);
  src.connect(band).connect(g);
  src.start(at);
  src.stop(at + dur + 0.05);
}

/** Warm chord that swells and fades. */
function pad(o: Out, freqs: number[], delay: number, dur: number, gain: number) {
  const at = o.at + delay;
  const g = voice(o, at, dur, gain, dur * 0.32);
  const soft = o.ac.createBiquadFilter();
  soft.type = "lowpass";
  soft.frequency.setValueAtTime(320, at);
  soft.frequency.exponentialRampToValueAtTime(1900, at + dur * 0.4);
  soft.frequency.exponentialRampToValueAtTime(400, at + dur);
  soft.connect(g);
  for (const f of freqs) {
    for (const detune of [-5, 6]) {
      const osc = o.ac.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = f;
      osc.detune.value = detune;
      osc.connect(soft);
      osc.start(at);
      osc.stop(at + dur + 0.05);
    }
  }
}

// D major pentatonic, so any path across the page sounds like a tune.
const SCALE = [587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98];

export type AppSound = "follow" | "receipt" | "checkout" | "studio" | "docs";

export const SOUNDS = {
  /** The loading drop breaking free of the pool. */
  drop(o: Out) {
    drop(o, 150, 420, 0, 0.3, 0.26);
    drop(o, 620, 980, 0.07, 0.12, 0.07);
    air(o, 240, 900, 0, 0.5, 0.06, 0.8);
  },
  /** The drop pinching into three bars: one note for each, then the light in the gap. */
  gather(o: Out) {
    pad(o, [146.83, 220, 293.66, 369.99], 0.1, 2.3, 0.05);
    air(o, 400, 2600, 0.1, 0.9, 0.08, 0.8);
    bell(o, 587.33, 0.3, 1.3, 0.13, 2.005, 0.7);
    bell(o, 739.99, 0.44, 1.3, 0.12, 2.005, 0.7);
    bell(o, 880, 0.58, 1.3, 0.13, 2.005, 0.7);
    bell(o, 1174.66, 0.82, 1.9, 0.15, 2.005, 0.6);
    bell(o, 2349.32, 0.86, 1.3, 0.03, 1.5, 0.3);
  },
  hover(o: Out, note: number) {
    const f = SCALE[Math.max(0, Math.min(SCALE.length - 1, note))];
    bell(o, f, 0, 0.34, 0.11, 3.01, 0.5);
  },
  press(o: Out) {
    drop(o, 430, 170, 0, 0.12, 0.24);
  },
  release(o: Out) {
    drop(o, 320, 1050, 0, 0.14, 0.2);
    bell(o, 1760, 0.03, 0.26, 0.05, 2.4, 0.4);
  },
  genieOpen(o: Out) {
    air(o, 260, 3200, 0, 0.55, 0.34, 1.4);
    drop(o, 130, 520, 0, 0.5, 0.17, "triangle");
  },
  genieClose(o: Out) {
    air(o, 2800, 220, 0, 0.5, 0.28, 1.4);
    drop(o, 560, 110, 0, 0.46, 0.1, "triangle");
    drop(o, 260, 820, 0.44, 0.1, 0.12);
  },
  approve(o: Out) {
    pad(o, [293.66, 440, 587.33], 0, 1.7, 0.035);
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => bell(o, f, i * 0.085, 1.1, 0.13, 2.005, 0.7));
    bell(o, 2349.32, 0.36, 1.2, 0.035, 1.5, 0.3);
  },
  decline(o: Out) {
    bell(o, 587.33, 0, 0.7, 0.12, 2.005, 0.5);
    bell(o, 440, 0.15, 0.9, 0.12, 2.005, 0.5);
    air(o, 1500, 420, 0.05, 0.42, 0.06, 2);
  },
  reset(o: Out) {
    drop(o, 700, 360, 0, 0.14, 0.09);
    drop(o, 500, 760, 0.1, 0.14, 0.08);
  },
  soundOn(o: Out) {
    bell(o, 739.99, 0, 0.5, 0.12, 2.005, 0.5);
    bell(o, 1174.66, 0.1, 0.8, 0.13, 2.005, 0.5);
  },
  /** Each dock app answers in its own voice. */
  follow(o: Out) {
    [587.33, 659.25, 880].forEach((f, i) => bell(o, f, i * 0.09, 0.6, 0.1));
  },
  receipt(o: Out) {
    [0, 0.05, 0.1, 0.15].forEach((d, i) => bell(o, 1318.51 + i * 90, d, 0.12, 0.05, 5.4, 1.6));
    bell(o, 880, 0.24, 0.8, 0.12);
  },
  checkout(o: Out) {
    bell(o, 987.77, 0, 0.18, 0.12, 1.41, 0.9);
    bell(o, 1318.51, 0.08, 0.8, 0.13, 1.41, 0.9);
  },
  studio(o: Out) {
    drop(o, 240, 120, 0, 0.18, 0.2, "triangle");
    drop(o, 320, 160, 0.14, 0.18, 0.18, "triangle");
    bell(o, 739.99, 0.28, 0.7, 0.1, 2.005, 0.5);
  },
  docs(o: Out) {
    air(o, 900, 3400, 0, 0.16, 0.09, 2.4);
    air(o, 1200, 4200, 0.13, 0.18, 0.08, 2.4);
    bell(o, 659.25, 0.26, 0.7, 0.1);
  },
};

export type SoundName = Exclude<keyof typeof SOUNDS, "hover">;

export function play(name: SoundName, pan = 0) {
  const o = out(pan);
  if (o) SOUNDS[name](o);
}

/** Pitch follows how far across the screen you are, and the sound comes from that side. */
export function playHover(xRatio: number) {
  const now = performance.now();
  if (now - lastHover < 45) return;
  const o = out((xRatio - 0.5) * 1.3);
  if (!o) return;
  lastHover = now;
  SOUNDS.hover(o, Math.floor(xRatio * SCALE.length));
}
