/**
 * "Jingle Bells" (James Lord Pierpont, 1857, public domain), chorus played
 * twice as a soft 8-bit tune with Web Audio: square-wave melody, triangle
 * bass and tiny sleigh-bell ticks. No audio files.
 *
 * The live booth takes one photo at the end of every line, so the shot
 * times below are part of the song.
 */
import { audioBus, isMuted } from './sound';

const BPM = 144;
const BEAT = 60 / BPM;

// [midi note, beats]
const LINE_A: [number, number][] = [
  [76, 1], [76, 1], [76, 2],
  [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, 0.5],
  [76, 4],
];
const LINE_B1: [number, number][] = [
  [77, 1], [77, 1], [77, 1.5], [77, 0.5],
  [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [76, 1], [74, 1], [74, 1], [76, 1],
  [74, 2], [79, 2],
];
const LINE_B2: [number, number][] = [
  [77, 1], [77, 1], [77, 1], [77, 1],
  [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [79, 1], [79, 1], [77, 1], [74, 1],
  [72, 4],
];
const MELODY = [...LINE_A, ...LINE_B1, ...LINE_A, ...LINE_B2];
// bass root per bar (16 bars)
const ROOTS = [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Seconds from song start at which each of the 8 photos is taken (end of every line). */
export const SONG_SHOTS = [6, 14, 22, 30, 38, 46, 54, 62].map((b) => b * BEAT);
export const SONG_LENGTH = 64 * BEAT + 0.4;
/** The line sung while each pose is held. */
export const SONG_LINES = [
  'jingle bells, jingle bells',
  'jingle all the way',
  'oh what fun it is to ride',
  'in a one-horse open sleigh, hey!',
  'jingle bells, jingle bells',
  'jingle all the way',
  'oh what fun it is to ride',
  'in a one-horse open sleigh',
];

export interface SongHandle {
  /** Seconds since the song started (negative before it starts). */
  now(): number;
  stop(): void;
}

export function playSong(delay = 0.05): SongHandle {
  const bus = audioBus();
  const perfStart = performance.now() + delay * 1000;
  const fallback: SongHandle = {
    now: () => (performance.now() - perfStart) / 1000,
    stop: () => undefined,
  };
  if (!bus) return fallback;
  const { a, out } = bus;
  const t0 = a.currentTime + delay;
  const gain = a.createGain();
  gain.gain.value = isMuted() ? 0 : 1;
  gain.connect(out);
  const nodes: AudioScheduledSourceNode[] = [];

  const tone = (f: number, at: number, d: number, v: number, type: OscillatorType) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = f;
    const s = t0 + at;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(v, s + 0.01);
    g.gain.exponentialRampToValueAtTime(v * 0.55, s + Math.min(d, 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, s + d * 0.95);
    o.connect(g).connect(gain);
    o.start(s);
    o.stop(s + d);
    nodes.push(o);
  };

  let beat = 0;
  for (const [m, b] of MELODY) {
    tone(mtof(m), beat * BEAT, b * BEAT, 0.035, 'square');
    tone(mtof(m + 12), beat * BEAT, Math.min(b * BEAT, 0.12), 0.008, 'triangle');
    beat += b;
  }
  ROOTS.forEach((r, bar) => {
    tone(mtof(r), bar * 4 * BEAT, 1.8 * BEAT, 0.07, 'triangle');
    tone(mtof(r + 7), (bar * 4 + 2) * BEAT, 1.8 * BEAT, 0.06, 'triangle');
  });

  // sleigh bells on the off-beats
  const len = Math.floor(a.sampleRate * 0.06);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  for (let i = 0; i < 64; i++) {
    const src = a.createBufferSource();
    src.buffer = buf;
    const hp = a.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = a.createGain();
    g.gain.value = i % 2 ? 0.05 : 0.025;
    src.connect(hp).connect(g).connect(gain);
    src.start(t0 + (i + 0.5) * BEAT);
    nodes.push(src);
  }

  let stopped = false;
  return {
    now: () => a.currentTime - t0,
    stop() {
      if (stopped) return;
      stopped = true;
      const t = a.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.15);
      setTimeout(() => {
        nodes.forEach((n) => {
          try {
            n.stop();
          } catch {
            /* already stopped */
          }
        });
        gain.disconnect();
      }, 250);
    },
  };
}
