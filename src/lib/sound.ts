/**
 * Tiny synthesized sound effects (no audio files needed).
 * The AudioContext is created lazily on the first user gesture.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

/** Call from a click handler so mobile browsers allow audio later. */
export function unlockAudio(): void {
  audio();
}

function tone(freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'sine') {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** Soft countdown tick; the final "1" is a little higher. */
export function playTick(n: number): void {
  tone(n === 1 ? 1046 : 784, 0, 0.18, 0.05);
}

/** A soft mechanical shutter: two filtered noise clicks. */
export function playShutter(): void {
  const a = audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * 0.09);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  [0, 0.085].forEach((offset, k) => {
    const src = a.createBufferSource();
    src.buffer = buf;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = k === 0 ? 2400 : 1600;
    bp.Q.value = 0.9;
    const g = a.createGain();
    g.gain.value = k === 0 ? 0.35 : 0.22;
    src.connect(bp).connect(g).connect(a.destination);
    src.start(a.currentTime + offset);
  });
}

/** Little bell arpeggio for the reveal. */
export function playChime(): void {
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
    tone(f, i * 0.09, 0.9, 0.035, 'sine');
    tone(f * 2, i * 0.09, 0.4, 0.01, 'triangle');
  });
}
