import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { captureFrame } from '../lib/capture';
import type { StripLayout } from '../lib/layout';
import { ASSETS, iconUrl } from '../lib/assets';
import { sfx } from '../lib/sound';
import { PxIcon } from './ui';

/** How long the review of each photo stays up before auto-continuing. */
export const REVIEW_MS = 2500;
const COUNT_FROM = 3;

type Phase = { k: 'ready' } | { k: 'countdown'; n: number } | { k: 'review' } | { k: 'done' };

interface Props {
  stream: MediaStream;
  layout: StripLayout;
  onComplete: (photos: string[]) => void;
}

export function Booth({ stream, layout, onComplete }: Props) {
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
  const [burst, setBurst] = useState(false);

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
    setBurst(true);
    setTimeout(() => setBurst(false), 800);
    sfx.shutter();
    setPhase({ k: 'review' });
  }, [index, layout.aspect]);

  // Each countdown number lasts exactly one second.
  useEffect(() => {
    if (phase.k !== 'countdown') return;
    sfx.tick(phase.n);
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
  // Fit the framed viewfinder in the viewport for any aspect ratio.
  const width = `min(calc(100vw - 80px), 720px, calc((100dvh - 290px) * ${layout.aspect.toFixed(4)}))`;

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pb-8" aria-label="Camera">
      <p className="sr-only" aria-live="assertive">
        {phase.k === 'countdown' ? String(phase.n) : phase.k === 'review' ? `Photo ${index + 1} taken` : ''}
      </p>

      <motion.div
        className="pxpanel px-shadow"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22 }}
      >
        <div className="relative overflow-hidden bg-blush" style={{ width, aspectRatio: String(layout.aspect) }}>
          <video
            ref={videoRef}
            className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
            playsInline
            muted
            autoPlay
            aria-label="Live camera preview"
          />
          {!videoReady && (
            <div className="absolute inset-0 grid place-items-center bg-blush">
              <img src={ASSETS.camera} alt="" className="px w-20 animate-pulse" />
            </div>
          )}

          <AnimatePresence>
            {phase.k === 'countdown' && (
              <motion.div
                key={`cd-${index}-${phase.n}`}
                className="pointer-events-none absolute inset-0 grid place-items-center"
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -8 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.25 }}
                transition={reduced ? { duration: 0.2 } : { type: 'spring', stiffness: 380, damping: 16 }}
              >
                <img
                  src={ASSETS.countdown[phase.n]}
                  alt=""
                  className="px w-[min(34%,160px)] drop-shadow-[4px_4px_0_rgba(107,39,71,.35)]"
                  draggable={false}
                />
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

          {/* pixel flash burst: spark → burst → big burst */}
          <AnimatePresence>
            {burst && !reduced && (
              <motion.div key={`fx-${flashKey}`} className="pointer-events-none absolute inset-0" aria-hidden="true">
                {ASSETS.flash.map((src, i) => (
                  <motion.img
                    key={src}
                    src={src}
                    alt=""
                    className="px absolute left-1/2 top-1/2 w-[70%] -translate-x-1/2 -translate-y-1/2"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: [0, 1, 0], scale: [0.5 + i * 0.2, 0.8 + i * 0.25, 1 + i * 0.25] }}
                    transition={{ duration: 0.32, delay: i * 0.09, ease: 'easeOut' }}
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* progress: one heart per cut */}
      <div className="flex items-center gap-2" aria-label={`Photo ${Math.min(index + 1, shots)} of ${shots}`}>
        {photos.map((p, i) => (
          <motion.img
            key={i}
            src={iconUrl('heart')}
            alt=""
            className="px w-6"
            animate={{
              opacity: p ? 1 : i === index ? 0.9 : 0.35,
              filter: p ? 'grayscale(0)' : i === index ? 'grayscale(0)' : 'grayscale(.8)',
              y: i === index && phase.k !== 'done' && !p ? [0, -4, 0] : 0,
            }}
            transition={{ y: { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }, default: { duration: 0.3 } }}
          />
        ))}
      </div>

      <div className="flex min-h-[64px] items-center justify-center gap-3 pt-3">
        <AnimatePresence mode="wait">
          {phase.k === 'ready' && (
            <motion.button
              key="start"
              type="button"
              className="pxbtn"
              onClick={() => videoReady && setPhase({ k: 'countdown', n: COUNT_FROM })}
              disabled={!videoReady}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <PxIcon name="camera" size={16} /> Start
            </motion.button>
          )}
          {phase.k === 'review' && (
            <motion.div
              key={`review-${index}`}
              className="flex items-center gap-3"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <button type="button" className="pxbtn pxbtn-cream" onClick={retake} aria-label={`Retake photo ${index + 1}`}>
                <PxIcon name="retake" size={15} /> Retake
              </button>
              <button type="button" className="pxbtn" onClick={next} autoFocus>
                {index === shots - 1 ? 'Done' : 'Next'}
                <PxIcon name={index === shots - 1 ? 'check' : 'arrow-right'} size={14} />
                <motion.span
                  className="absolute -bottom-[3px] left-0 h-[3px] bg-rose-dark/50"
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

      {/* soft white flash: ~150ms in, ~400ms out */}
      <AnimatePresence>
        {flashKey > 0 && (
          <motion.div
            key={flashKey}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[70] bg-white"
            initial={{ opacity: 0 }}
            animate={{ opacity: reduced ? [0, 0.4, 0] : [0, 0.85, 0] }}
            transition={{ duration: 0.5, times: [0, 0.25, 1], ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
