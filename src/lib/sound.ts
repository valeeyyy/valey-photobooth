/**
 * Cute, quiet 8-bit sound effects, synthesized with Web Audio (no files).
 * Everything goes through a soft low-pass and a low master volume so the
 * sounds stay gentle. A global mute flag is set by the app.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function setMuted(m: boolean): void {
  muted = m;
}

function audio(): { a: AudioContext; out: AudioNode } | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      lp.Q.value = 0.4;
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(lp).connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return { a: ctx, out: master! };
}

/** The shared context and master bus (for the song). */
export function audioBus(): { a: AudioContext; out: AudioNode } | null {
  return audio();
}
export const isMuted = () => muted;

/** Call from a click handler so mobile browsers allow audio later. */
export function unlockAudio(): void {
  audio();
}

interface Note {
  f: number; // start frequency
  to?: number; // glide target
  at?: number; // start offset (s)
  d: number; // duration (s)
  v?: number; // volume
  type?: OscillatorType;
}

function play(notes: Note[]): void {
  if (muted) return;
  const au = audio();
  if (!au) return;
  const { a, out } = au;
  for (const n of notes) {
    const t0 = a.currentTime + (n.at ?? 0);
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = n.type ?? 'triangle';
    o.frequency.setValueAtTime(n.f, t0);
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t0 + n.d * 0.9);
    const v = n.v ?? 0.06;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + n.d + 0.03);
  }
}

function noise(at: number, d: number, freq: number, v: number): void {
  if (muted) return;
  const au = audio();
  if (!au) return;
  const { a, out } = au;
  const len = Math.max(1, Math.floor(a.sampleRate * d));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 1.2;
  const g = a.createGain();
  g.gain.value = v;
  src.connect(bp).connect(g).connect(out);
  src.start(a.currentTime + at);
}

let lastTap = 0;
const throttle = (ms: number) => {
  const now = performance.now();
  if (now - lastTap < ms) return false;
  lastTap = now;
  return true;
};

export const sfx = {
  /** Soft "pop" for ordinary buttons. */
  tap() {
    if (!throttle(45)) return;
    play([
      { f: 660, to: 990, d: 0.08, v: 0.09, type: 'sine' },
      { f: 1320, at: 0.03, d: 0.06, v: 0.025, type: 'triangle' },
    ]);
  },
  /** Two tiny blips for picking an option (chips, tabs, swatches). */
  select() {
    if (!throttle(45)) return;
    play([
      { f: 988, d: 0.06, v: 0.07, type: 'triangle' },
      { f: 1319, at: 0.055, d: 0.08, v: 0.06, type: 'triangle' },
    ]);
  },
  /** Countdown blip; rises 3 → 2 → 1. */
  tick(n: number) {
    const f = { 3: 659, 2: 784, 1: 1047 }[n] ?? 784;
    play([
      { f, d: 0.12, v: 0.05, type: 'square' },
      { f: f * 2, d: 0.06, v: 0.012, type: 'sine' },
    ]);
  },
  /** "Pi-chu!": a soft click with a little upward chirp. */
  shutter() {
    noise(0, 0.05, 2600, 0.18);
    play([
      { f: 1200, to: 2000, at: 0.02, d: 0.09, v: 0.045, type: 'triangle' },
      { f: 1568, at: 0.11, d: 0.12, v: 0.035, type: 'sine' },
    ]);
  },
  /** Sparkly arpeggio (start, landing). */
  sparkle() {
    [1319, 1568, 2093, 2637].forEach((f, i) => play([{ f, at: i * 0.06, d: 0.18, v: 0.03, type: 'triangle' }]));
  },
  /** The machine printing: a soft purr of tiny clicks. */
  print() {
    for (let i = 0; i < 8; i++) noise(i * 0.09, 0.035, 900 + (i % 2) * 300, 0.06);
    play([{ f: 196, to: 262, d: 0.8, v: 0.025, type: 'triangle' }]);
  },
  /** A soft printer whir with tiny steps, for `d` seconds. */
  whir(d: number) {
    const steps = Math.max(1, Math.round(d / 0.11));
    for (let i = 0; i < steps; i++) noise(i * 0.11, 0.06, 620 + (i % 3) * 90, 0.05);
    play([{ f: 147, to: 175, d, v: 0.018, type: 'triangle' }]);
  },
  /** Paper landing on the table. */
  land() {
    noise(0, 0.05, 700, 0.14);
    play([{ f: 330, to: 220, d: 0.08, v: 0.03, type: 'triangle' }]);
  },
  /** Little "someone joined" bell. */
  joined() {
    [784, 1047, 1319].forEach((f, i) => play([{ f, at: i * 0.09, d: 0.3, v: 0.035, type: 'triangle' }]));
  },
  /** Gentle downward swoosh as the strip drops. */
  drop() {
    play([{ f: 880, to: 330, d: 0.45, v: 0.03, type: 'sine' }]);
  },
  /** Ding-ding when the strip settles. */
  chime() {
    play([
      { f: 1047, d: 0.5, v: 0.04, type: 'sine' },
      { f: 1568, at: 0.12, d: 0.6, v: 0.035, type: 'sine' },
      { f: 2093, at: 0.12, d: 0.3, v: 0.01, type: 'triangle' },
    ]);
  },
  /** Bubbly pop when a sticker is placed. */
  stickerAdd() {
    play([{ f: 420, to: 1250, d: 0.1, v: 0.05, type: 'sine' }]);
  },
  /** Little downward boop when something is removed. */
  remove() {
    play([{ f: 900, to: 320, d: 0.12, v: 0.04, type: 'sine' }]);
  },
  /** Happy jingle after saving. */
  saved() {
    [1047, 1319, 1568, 2093].forEach((f, i) => play([{ f, at: i * 0.07, d: 0.16, v: 0.035, type: 'square' }]));
  },
  /** Soft bloop for popups. */
  open() {
    play([{ f: 660, to: 990, d: 0.12, v: 0.035, type: 'sine' }]);
  },
  /** Two soft descending notes for errors. */
  error() {
    play([
      { f: 523, d: 0.12, v: 0.04, type: 'triangle' },
      { f: 392, at: 0.12, d: 0.18, v: 0.04, type: 'triangle' },
    ]);
  },
};

/**
 * Every button plays a soft tap, unless it opts out (data-sfx="none") or
 * asks for the "select" blip (data-sfx="select"). Installed once by the app.
 */
export function installButtonSounds(): () => void {
  const onClick = (e: MouseEvent) => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('button, label[data-sfx]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const kind = el.dataset.sfx;
    if (kind === 'none') return;
    if (kind === 'select') sfx.select();
    else sfx.tap();
  };
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
