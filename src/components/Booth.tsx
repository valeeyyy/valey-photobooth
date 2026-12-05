import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { RotateCcw, ArrowRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { captureFrame } from '../lib/capture';
import type { StripLayout } from '../lib/layout';
import { playShutter, playTick } from '../lib/sound';

/** How long the review of each photo stays up before auto-continuing. */
export const REVIEW_MS = 2500;
const COUNT_FROM = 3;

type Phase = { k: 'ready' } | { k: 'countdown'; n: number } | { k: 'review' } | { k: 'done' };

interface Props {
  stream: MediaStream;
  layout: StripLayout;
  muted: boolean;
  onComplete: (photos: string[]) => void;
}

export function Booth({ stream, layout, muted, onComplete }: Props) {
  const reduced = useReducedMotion();
  const shots = layout.config.cuts;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [photos, setPhotos] = useState<(string | null)[]>(() => Array(shots).fill(null));
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>({ k: 'ready' });
  const [flashKey, setFlashKey] = useState(0);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = stream;
    const onReady = () => setVideoReady(v.videoWidth > 0);
    v.addEventListener('loadedmetadata', onReady);
    v.addEventListener('playing', onReady);
    v.play().catch(() => undefined);
    return () => {
      v.removeEventListener('loadedmetadata', onReady);
      v.removeEventListener('playing', onReady);
      v.srcObject = null;
    };
  }, [stream]);

  const capture = useCallback(() => {
    const v = videoRef.current;
    const url = v ? captureFrame(v, layout.aspect) : null;
    if (!url) {
      setTimeout(capture, 150);
      return;
    }
    setPhotos((p) => {
      const next = [...p];
      next[index] = url; // a retake only ever replaces the current photo
      return next;
    });
    setFlashKey((k) => k + 1);
    if (!mutedRef.current) playShutter();
    setPhase({ k: 'review' });
  }, [index, layout.aspect]);

  // Each countdown number lasts exactly one second.
  useEffect(() => {
    if (phase.k !== 'countdown') return;
    if (!mutedRef.current) playTick(phase.n);
    const t = setTimeout(() => {
      if (phase.n > 1) setPhase({ k: 'countdown', n: phase.n - 1 });
      else capture();
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, capture]);

  const next = useCallback(() => {
    if (phase.k !== 'review') return;
    if (index >= shots - 1) {
      setPhase({ k: 'done' });
      onComplete(photosRef.current.filter((p): p is string => !!p));
    } else {
      setIndex((i) => i + 1);
      setPhase({ k: 'countdown', n: COUNT_FROM });
    }
  }, [phase.k, index, shots, onComplete]);

  const retake = useCallback(() => {
    if (phase.k === 'review') setPhase({ k: 'countdown', n: COUNT_FROM });
  }, [phase.k]);

  useEffect(() => {
    if (phase.k !== 'review') return;
    const t = setTimeout(next, REVIEW_MS);
    return () => clearTimeout(t);
  }, [phase.k, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('button,input,textarea')) return;
      if (phase.k !== 'review') return;
      if (e.key.toLowerCase() === 'r') retake();
      if (e.key.toLowerCase() === 'n' || e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase.k, retake, next]);

  const current = photos[index];
  // Fit the viewfinder in the viewport for any aspect ratio.
  const width = `min(92vw, 760px, calc((100dvh - 230px) * ${layout.aspect.toFixed(4)}))`;

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-7 px-4 pb-10" aria-label="Camera">
      <p className="sr-only" aria-live="assertive">
        {phase.k === 'countdown' ? String(phase.n) : phase.k === 'review' ? `Photo ${index + 1} taken` : ''}
      </p>

      <motion.div
        className="relative overflow-hidden rounded-[20px] bg-linen shadow-lift"
        style={{ width, aspectRatio: String(layout.aspect) }}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      >
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
          playsInline
          muted
          autoPlay
          aria-label="Live camera preview"
        />
        {!videoReady && <div className="absolute inset-0 animate-pulse bg-linen" />}

        <AnimatePresence>
          {phase.k === 'countdown' && (
            <motion.div
              key={`cd-${index}-${phase.n}`}
              className="pointer-events-none absolute inset-0 grid place-items-center"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.15 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="relative grid h-28 w-28 place-items-center sm:h-32 sm:w-32">
                <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
                  <circle cx="50" cy="50" r="46" fill="rgba(251,248,245,.28)" stroke="rgba(255,255,255,.45)" strokeWidth="1" />
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    pathLength={1}
                    strokeDasharray="1 1"
                    className="countdown-ring"
                  />
                </svg>
                <span className="font-serif text-7xl font-light text-white drop-shadow-[0_2px_12px_rgba(0,0,0,.25)]">
                  {phase.n}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {phase.k === 'review' && current && (
            <motion.img
              key={`rv-${index}-${flashKey}`}
              src={current}
              alt={`Photo ${index + 1}`}
              className="absolute inset-0 h-full w-full object-cover"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            />
          )}
        </AnimatePresence>
      </motion.div>

      {/* progress dots: one per cut */}
      <div className="flex items-center gap-2.5" aria-label={`Photo ${Math.min(index + 1, shots)} of ${shots}`}>
        {photos.map((p, i) => (
          <motion.span
            key={i}
            className="block h-1.5 rounded-full"
            animate={{
              width: i === index && phase.k !== 'done' ? 22 : 6,
              backgroundColor: p ? '#C98B8B' : i === index ? '#3B2F2A' : '#E0D6CE',
            }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </div>

      <div className="flex h-11 items-center justify-center gap-2">
        <AnimatePresence mode="wait">
          {phase.k === 'ready' && (
            <motion.button
              key="start"
              type="button"
              className="pill-dark px-10"
              onClick={() => videoReady && setPhase({ k: 'countdown', n: COUNT_FROM })}
              disabled={!videoReady}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              Start
            </motion.button>
          )}
          {phase.k === 'review' && (
            <motion.div
              key={`review-${index}`}
              className="flex items-center gap-2"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              <button type="button" className="pill-line" onClick={retake} aria-label={`Retake photo ${index + 1}`}>
                <RotateCcw size={14} strokeWidth={1.5} /> Retake
              </button>
              <button type="button" className="pill-fill relative overflow-hidden" onClick={next} autoFocus>
                {index === shots - 1 ? 'Done' : 'Next'} <ArrowRight size={14} strokeWidth={1.5} />
                <motion.span
                  className="absolute bottom-0 left-0 h-[2px] bg-rose/60"
                  initial={{ width: '100%' }}
                  animate={{ width: '0%' }}
                  transition={{ duration: REVIEW_MS / 1000, ease: 'linear' }}
                  aria-hidden="true"
                />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* soft flash: ~150ms in, ~400ms out */}
      <AnimatePresence>
        {flashKey > 0 && (
          <motion.div
            key={flashKey}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[70] bg-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: reduced ? [0, 0.5, 0] : [0, 0.95, 0] }}
            transition={{ duration: 0.55, times: [0, 0.27, 1], ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
