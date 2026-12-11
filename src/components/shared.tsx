import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ASSETS } from '../lib/assets';

/** A muted, inline <video> showing a MediaStream (mirrored like a selfie by default). */
export const LiveVideo = forwardRef<HTMLVideoElement, { stream: MediaStream | null; mirror?: boolean; className?: string; label?: string }>(
  function LiveVideo({ stream, mirror = true, className = '', label }, ref) {
    // its own ref, so the stream is attached even when the caller passes none
    const inner = useRef<HTMLVideoElement>(null);
    useImperativeHandle(ref, () => inner.current as HTMLVideoElement, []);
    useEffect(() => {
      const v = inner.current;
      if (!v) return;
      if (v.srcObject !== stream) v.srcObject = stream;
      if (stream) v.play().catch(() => undefined);
    }, [stream]);
    return (
      <video
        ref={inner}
        className={`absolute inset-0 h-full w-full object-cover ${mirror ? '-scale-x-100' : ''} ${className}`}
        playsInline
        muted
        autoPlay
        aria-label={label}
      />
    );
  },
);

/** Pixel countdown number popping in the middle of its parent. */
export function CountdownSprite({ n, id, plain = false }: { n: number | null; id: string; plain?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {n !== null && n > 0 && (
        <motion.div
          key={`${id}-${n}`}
          className="pointer-events-none absolute inset-0 z-20 grid place-items-center"
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.25 }}
          transition={reduced ? { duration: 0.2 } : { type: 'spring', stiffness: 380, damping: 16 }}
        >
          {plain ? (
            <span
              className="font-display text-[clamp(56px,14vw,120px)] font-bold leading-none text-paper"
              style={{ textShadow: '0 4px 0 #9A3E67, 0 8px 24px rgba(107,39,71,.45)' }}
            >
              {n}
            </span>
          ) : (
            <img src={ASSETS.countdown[n]} alt="" className="px w-[min(26%,140px)] drop-shadow-[4px_4px_0_rgba(107,39,71,.35)]" draggable={false} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Pixel flash burst inside the frame plus a soft white page flash. */
export function ShotFlash({ k }: { k: number }) {
  const reduced = useReducedMotion();
  if (!k) return null;
  return (
    <>
      {!reduced && (
        <motion.div key={`fx-${k}`} className="pointer-events-none absolute inset-0 z-20" aria-hidden="true" animate={{ opacity: [1, 1, 0] }} transition={{ duration: 0.8, times: [0, 0.8, 1] }}>
          {ASSETS.flash.map((src, i) => (
            <motion.img
              key={src}
              src={src}
              alt=""
              className="px absolute left-1/2 top-1/2 w-[55%]"
              style={{ x: '-50%', y: '-50%' }}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: [0, 1, 0], scale: [0.5 + i * 0.2, 0.8 + i * 0.25, 1 + i * 0.25] }}
              transition={{ duration: 0.32, delay: i * 0.09, ease: 'easeOut' }}
            />
          ))}
        </motion.div>
      )}
      <motion.div
        key={`wf-${k}`}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[70] bg-white"
        initial={{ opacity: 0 }}
        animate={{ opacity: reduced ? [0, 0.4, 0] : [0, 0.85, 0] }}
        transition={{ duration: 0.5, times: [0, 0.25, 1], ease: 'easeOut' }}
      />
    </>
  );
}

/** The panel's outline while a booth is opening: soft bars where the words and buttons go, no text. */
export function PanelSkeleton({ label }: { label: string }) {
  const bar = 'animate-pulse rounded-full bg-ink/[0.08]';
  return (
    <div role="status" aria-label={label} aria-busy="true">
      <div className={`${bar} h-7 w-24`} />
      <div className={`${bar} mt-4 h-10 w-[80%] rounded-xl`} />
      <div className={`${bar} mt-2 h-10 w-[55%] rounded-xl`} />
      <div className={`${bar} mt-6 h-3.5 w-full`} />
      <div className={`${bar} mt-2.5 h-3.5 w-[92%]`} />
      <div className={`${bar} mt-2.5 h-3.5 w-[64%]`} />
      <div className={`${bar} mt-7 h-14 w-full`} />
      <div className={`${bar} mt-5 h-3 w-40`} />
    </div>
  );
}

export function StatusDot({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 text-[14px] text-ink-soft" aria-live="polite">
      <span className={`inline-block h-2.5 w-2.5 ${on ? 'bg-[#4FAE6E]' : 'bg-ink-mute'} ${on ? '' : 'animate-pulse'}`} style={{ boxShadow: '0 0 0 2px #fff' }} />
      {children}
    </p>
  );
}
