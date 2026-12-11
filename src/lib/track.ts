/**
 * The song the Christmas booth poses to.
 *
 * Bring your own song: put an audio file at public/audio/xmas-song.mp3 and
 * fill in `CUSTOM_SONG` below with your own lyric lines and when each line
 * ends (seconds after `offset`). One photo is taken at the end of each line,
 * so 8 lines = 8 photos. Only use music and lyrics you have the right to use.
 *
 * If the file isn't there, the booth falls back to the built-in 8-bit
 * Jingle Bells (public domain).
 */
import { playSong, SONG_LENGTH, SONG_LINES, SONG_SHOTS, type SongHandle } from './song';
import { isMuted } from './sound';

export const CUSTOM_SONG = {
  src: '/audio/xmas-song.mp3',
  /** Seconds into the file where the first lyric line starts. */
  offset: 70,
  /** Seconds after the last photo before the song fades out. */
  tail: 0.2,
  /** 8 lines: your lyric text, and the second (after `offset`) the line ends. Timed from a word-by-word transcription of the song (faster-whisper), so each photo lands right after its line is sung. */
  lines: [
    { text: "Once bitten,", end: 3.2 },
    { text: "and twice shy.", end: 5.8 },
    { text: "I keep my distance,", end: 8.15 },
    { text: "but you still catch my eye.", end: 11.05 },
    { text: "Tell me baby,", end: 12.6 },
    { text: "do you recognize me?", end: 14.9 },
    { text: "Well, it's been a year,", end: 17.1 },
    { text: "it doesn't surprise me.", end: 19.3 },
  ],
};

export interface Track {
  shots: number[];
  lines: string[];
  length: number;
  play(): SongHandle;
}

const jingle: Track = { shots: SONG_SHOTS, lines: SONG_LINES, length: SONG_LENGTH, play: () => playSong(0.05) };

let audio: HTMLAudioElement | null = null;
let ready: Promise<boolean> | null = null;

/** Starts loading the custom song; resolves to whether it can be played. */
export function preloadTrack(): Promise<boolean> {
  if (ready) return ready;
  ready = new Promise((ok) => {
    const a = new Audio();
    a.preload = 'auto';
    a.addEventListener('canplaythrough', () => ok(true), { once: true });
    a.addEventListener('error', () => ok(false), { once: true });
    a.src = CUSTOM_SONG.src;
    a.load();
    audio = a;
    setTimeout(() => ok(a.readyState >= 3), 8000);
  });
  return ready;
}

const customTrack = (a: HTMLAudioElement): Track => {
  const { offset, lines, tail } = CUSTOM_SONG;
  return {
    shots: lines.map((l) => l.end),
    lines: lines.map((l) => l.text || '♪ ♪ ♪'),
    length: lines[lines.length - 1].end + tail,
    play() {
      a.muted = isMuted();
      a.volume = 1;
      a.currentTime = offset;
      void a.play().catch(() => undefined);
      const started = performance.now();
      let fade = 0;
      return {
        // the audio clock when playing, the wall clock until it starts
        now: () => (a.paused || a.currentTime < offset ? (performance.now() - started) / 1000 : a.currentTime - offset),
        stop() {
          if (fade) return;
          fade = window.setInterval(() => {
            a.volume = Math.max(0, a.volume - 0.1);
            if (a.volume <= 0) {
              a.pause();
              clearInterval(fade);
            }
          }, 40);
        },
      };
    },
  };
};

/** The track to use right now: the custom song if it has loaded, else Jingle Bells. */
export function currentTrack(): Track {
  return audio && audio.readyState >= 3 && !audio.error ? customTrack(audio) : jingle;
}
