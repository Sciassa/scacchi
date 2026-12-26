/**
 * Board sounds, synthesised in the browser: no audio files.
 * The context is created lazily and only after a user gesture.
 */
export type SoundName =
  | 'tap'
  | 'cap'
  | 'rise'
  | 'slam'
  | 'shine'
  | 'good'
  | 'bad'
  | 'mate'
  /** A game has been found: it must be heard from the other side of the room. */
  | 'found'
  | 'check'
  /** A tenth of the time is left. */
  | 'low'
  /** The game is over. */
  | 'end';

let enabled = true;
let volume = 0.7;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let unlocked = false;

function context(): AudioContext | null {
  if (!enabled || !unlocked || typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Browsers allow audio only after a gesture: call once at startup. */
export function unlockSoundOnGesture(target: Window = window): void {
  const unlock = (): void => {
    unlocked = true;
    target.removeEventListener('pointerdown', unlock, true);
    target.removeEventListener('keydown', unlock, true);
  };
  target.addEventListener('pointerdown', unlock, true);
  target.addEventListener('keydown', unlock, true);
}

/**
 * Call from a click that will lead to a sound later (looking for an
 * opponent): the audio is made ready now, while the browser allows it.
 */
export function primeSound(): void {
  unlocked = true;
  context();
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  if (!on && ctx) {
    void ctx.close();
    ctx = null;
    master = null;
  }
}

export function setSoundVolume(value: number): void {
  volume = Math.min(1, Math.max(0, value));
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
}

interface Tone {
  freq: number;
  dur: number;
  gain: number;
  wait?: number;
  type?: OscillatorType;
  /** Glide to this frequency over the duration. */
  to?: number;
}

function tone(au: AudioContext, out: AudioNode, t0: number, tn: Tone): void {
  const start = t0 + (tn.wait ?? 0);
  const osc = au.createOscillator();
  const amp = au.createGain();
  osc.type = tn.type ?? 'sine';
  osc.frequency.setValueAtTime(tn.freq, start);
  if (tn.to) osc.frequency.exponentialRampToValueAtTime(tn.to, start + tn.dur);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(tn.gain, start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + tn.dur);
  osc.connect(amp).connect(out);
  osc.start(start);
  osc.stop(start + tn.dur + 0.02);
}

const chord = (freqs: number[], dur: number, gain: number, step: number, type?: OscillatorType): Tone[] =>
  freqs.map((freq, i) => ({ freq, dur, gain, wait: i * step, ...(type ? { type } : {}) }));

const SOUNDS: Readonly<Record<SoundName, readonly Tone[]>> = {
  tap: [{ freq: 210, dur: 0.07, gain: 0.22, type: 'triangle', to: 120 }],
  cap: [
    { freq: 260, dur: 0.06, gain: 0.2, type: 'triangle', to: 110 },
    { freq: 150, dur: 0.1, gain: 0.22, wait: 0.025, type: 'triangle', to: 70 },
  ],
  rise: [{ freq: 180, dur: 0.5, gain: 0.05, to: 620 }],
  slam: [
    { freq: 120, dur: 0.24, gain: 0.5, to: 42 },
    { freq: 900, dur: 0.05, gain: 0.08, type: 'square', to: 200 },
  ],
  shine: chord([523, 659, 784, 1047, 1319], 0.55, 0.07, 0.06),
  good: chord([523, 784], 0.3, 0.07, 0.07),
  bad: [
    { freq: 233, dur: 0.22, gain: 0.1, type: 'triangle', to: 196 },
    { freq: 185, dur: 0.34, gain: 0.1, wait: 0.13, type: 'triangle', to: 147 },
  ],
  mate: chord([392, 523, 659, 784, 1047], 0.8, 0.08, 0.09, 'triangle'),
  found: [
    { freq: 587, dur: 0.22, gain: 0.16, type: 'triangle' },
    { freq: 880, dur: 0.42, gain: 0.18, wait: 0.16, type: 'triangle' },
    { freq: 1175, dur: 0.5, gain: 0.12, wait: 0.32 },
  ],
  check: [{ freq: 740, dur: 0.16, gain: 0.1, wait: 0.05, type: 'triangle', to: 620 }],
  low: [
    { freq: 990, dur: 0.09, gain: 0.14, type: 'square' },
    { freq: 990, dur: 0.09, gain: 0.14, wait: 0.16, type: 'square' },
  ],
  end: chord([523, 392, 330], 0.5, 0.09, 0.12, 'triangle'),
};

export function playSound(name: SoundName): void {
  const au = context();
  if (!au || !master) return;
  for (const tn of SOUNDS[name]) tone(au, master, au.currentTime, tn);
}
