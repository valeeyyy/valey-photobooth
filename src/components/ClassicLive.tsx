import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { captureFrame } from '../lib/capture';
import { canShareFiles, downloadBlob } from '../lib/export';
import type { StripLayout } from '../lib/layout';
import { sfx } from '../lib/sound';
import { PrinterMachine } from './PrinterMachine';
import { LiveVideo } from './shared';
import { CARD } from './Setup';
import { Toast } from './ui';

/** Seconds per photo (the timer under the photo), the same pace as the Xmas booth. */
const POSE = 3.3;
/** Seconds each photo stays up so it can be retaken; then the session moves on by itself. */
const REVIEW = 2.6;

type Phase = 'ready' | 'shooting' | 'review' | 'result' | 'printing' | 'printed';

interface Props {
  stream: MediaStream | null;
  layout: StripLayout;
  /** Called once all photos are in, so the camera can be switched off. */
  onShot: () => void;
  onEdit: (photos: string[]) => void;
  onRetake: () => void;
}

/** Draws the raw strip (cream paper, photos in their slots) as it comes out of the machine. */
async function rawStrip(layout: StripLayout, photos: string[]): Promise<string> {
  const c = document.createElement('canvas');
  c.width = layout.w;
  c.height = layout.h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#FFF6EA';
  g.fillRect(0, 0, c.width, c.height);
  const imgs = await Promise.all(
    photos.map(
      (src) =>
        new Promise<HTMLImageElement>((ok) => {
          const im = new Image();
          im.onload = () => ok(im);
          im.onerror = () => ok(im);
          im.src = src;
        }),
    ),
  );
  layout.slots.forEach((r, i) => {
    g.fillStyle = '#5B2440';
    g.fillRect(r.x, r.y, r.w, r.h);
    const im = imgs[i];
    if (im?.naturalWidth) g.drawImage(im, r.x, r.y, r.w, r.h);
  });
  return c.toDataURL('image/jpeg', 0.9);
}

export function ClassicLive({ stream, layout, onShot, onEdit, onRetake }: Props) {
  const n = layout.slots.length;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [photos, setPhotos] = useState<(string | null)[]>(() => Array(n).fill(null));
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [strip, setStrip] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const capture = useCallback((i: number) => {
    const v = videoRef.current;
    const url = v ? captureFrame(v, layout.aspect, false, 1200, 0.88) : null;
    sfx.shutter();
    setPhotos((p) => {
      const next = [...p];
      next[i] = url;
      return next;
    });
  }, [layout.aspect]);

  // no 3-2-1: the timer under the frame starts running straight away
  const start = () => {
    if (phase !== 'ready') return;
    setPhotos(Array(n).fill(null));
    setIndex(0);
    setProgress(0);
    setPhase('shooting');
  };

  const retake = () => {
    if (phase !== 'review') return;
    setPhotos((p) => {
      const next = [...p];
      next[index] = null;
      return next;
    });
    setProgress(0);
    setPhase('shooting');
  };

  // one photo every POSE seconds, with a timer running under the slot
  useEffect(() => {
    if (phase !== 'shooting') return;
    let raf = 0;
    const t0 = performance.now();
    let ticked = false;
    const loop = () => {
      const p = Math.min(1, (performance.now() - t0) / (POSE * 1000));
      setProgress(p);
      if (!ticked && p > 0.78) {
        ticked = true;
        sfx.tick(1);
      }
      if (p >= 1) {
        capture(index);
        setPhase('review');
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, index, n, capture]);

  const next = useCallback(() => {
    if (index >= n - 1) setPhase('result');
    else {
      setIndex(index + 1);
      setProgress(0);
      setPhase('shooting');
    }
  }, [index, n]);

  // a short pause to retake the photo; when it runs out the session carries on
  useEffect(() => {
    if (phase !== 'review') return;
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const p = Math.min(1, (performance.now() - t0) / (REVIEW * 1000));
      setProgress(p);
      if (p >= 1) {
        next();
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, next]);

  // all in: show the finished strip for a moment, then print it
  useEffect(() => {
    if (phase !== 'result') return;
    onShot();
    const t = setTimeout(() => setPhase('printing'), 2200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // make the strip and print it
  useEffect(() => {
    if (phase !== 'printing' || strip) return;
    const t = setTimeout(async () => {
      setStrip(await rawStrip(layout, photosRef.current.map((p) => p ?? '')));
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, strip]);

  const stripBlob = async () => {
    const res = await fetch(strip!);
    return res.blob();
  };
  const save = async () => downloadBlob(await stripBlob(), `photobooth-${Date.now()}.jpg`);
  const share = async () => {
    const blob = await stripBlob();
    const file = new File([blob], 'photobooth.jpg', { type: 'image/jpeg' });
    if (canShareFiles()) {
      try {
        await navigator.share({ files: [file], text: 'my photobooth strip ♥' });
      } catch {
        /* cancelled */
      }
      return;
    }
    downloadBlob(blob, `photobooth-${Date.now()}.jpg`);
    setToast('Saved: share it from your photos');
  };

  const shooting = phase === 'shooting' || phase === 'review';
  const printing = phase === 'printing' || phase === 'printed';
  const live = phase === 'ready' ? 0 : phase === 'shooting' ? index : -1;

  const title =
    phase === 'ready'
      ? ['ready', 'when you are']
      : shooting
        ? ['strike', 'a pose']
        : phase === 'result'
          ? ['looking', 'good!']
          : phase === 'printing'
            ? ['printing', 'your strip']
            : ['your strip', 'is ready'];
  const sub =
    phase === 'ready'
      ? n === 1
        ? 'One photo. Press start and the timer under the frame shows when it’s taken.'
        : `${n} photos, one after another. Press start and the timer under each frame shows when it’s taken.`
      : phase === 'review'
        ? 'Not happy with it? Retake it now, or it moves on by itself.'
        : phase === 'shooting'
          ? 'The photo is taken when the timer under the frame fills up.'
          : phase === 'result'
            ? 'All done! Sending it to the printer…'
            : phase === 'printing'
            ? 'Hot off the machine…'
            : 'Decorate it with frames, stickers and your own text, or save it just like this.';

  // fit the strip in the space on the right
  const aspect = layout.w / layout.h;
  const stripWidth = `min(calc(100vw - 32px), 640px, calc((100dvh - 150px) * ${aspect.toFixed(4)}))`;

  return (
    <section className="classic-ui flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-8" aria-label="Classic photobooth">
      <p className="sr-only" aria-live="assertive">
        {shooting ? `Photo ${index + 1} of ${n}` : ''}
      </p>
      <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-8 lg:flex-row lg:justify-between lg:gap-12">
        {/* left: words and buttons */}
        <motion.div
          className={CARD}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark">
            classic
          </span>
          <AnimatePresence mode="wait">
            <motion.h1
              key={title.join('|')}
              className="mt-3 font-display text-[40px] font-bold uppercase leading-[0.95] text-ink sm:text-[48px]"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              {title.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </motion.h1>
          </AnimatePresence>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">{sub}</p>

          {shooting && (
            <div className="mt-5" aria-hidden="true">
              <p className="mb-2 text-[13px] font-bold uppercase tracking-wider text-rose-dark">
                photo {Math.min(index + 1, n)} of {n}
              </p>
              <div className="flex gap-1">
                {Array.from({ length: n }, (_, i) => (
                  <i key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-ink/15">
                    <b className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${(i < index || (i === index && phase === 'review') ? 1 : i === index ? progress : 0) * 100}%` }} />
                  </i>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {phase === 'ready' && (
              <>
                <div className="grid grid-cols-[1.4fr_1fr] gap-3">
                  <button type="button" className="pxbtn pxbtn-lg w-full" onClick={start}>
                    Start
                  </button>
                  <button type="button" className="pxbtn pxbtn-soft pxbtn-lg w-full" onClick={onRetake}>
                    Change layout
                  </button>
                </div>
              </>
            )}
            {phase === 'review' && (
              <div className="grid grid-cols-2 gap-3">
                <button type="button" className="pxbtn pxbtn-soft w-full" onClick={retake}>
                  Retake
                </button>
                <button type="button" className="pxbtn w-full" onClick={next}>
                  Keep it
                </button>
              </div>
            )}
            {phase === 'printed' && strip && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" className="pxbtn w-full" onClick={() => onEdit(photosRef.current.map((p) => p ?? ''))}>
                    Decorate it
                  </button>
                  <button type="button" className="pxbtn pxbtn-soft w-full" onClick={() => void save()}>
                    Save
                  </button>
                  <button type="button" className="pxbtn pxbtn-soft w-full" onClick={() => void share()}>
                    Share
                  </button>
                  <button type="button" className="pxbtn pxbtn-soft w-full" onClick={onRetake}>
                    New photos
                  </button>
                </div>
                <p className="text-[14px] text-ink-soft">Tip: drag your strip around inside the machine.</p>
              </>
            )}
          </div>
        </motion.div>

        {/* right: the strip being shot, then the machine printing it */}
        <div className="flex flex-1 items-center justify-center">
          {printing ? (
            <motion.div className="w-full max-w-[min(680px,calc((100dvh-120px)*0.944))]" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
              {strip ? (
                <PrinterMachine strips={[strip]} aspect={aspect} variant="pink" onDone={() => setPhase('printed')} />
              ) : (
                <div style={{ aspectRatio: '1350 / 1430' }} />
              )}
            </motion.div>
          ) : (
            <motion.div
              className="relative rounded-md bg-champagne"
              style={{ width: stripWidth, aspectRatio: `${layout.w} / ${layout.h}`, boxShadow: '0 0 0 3px #9A3E67, 10px 12px 0 rgba(107,39,71,.18)' }}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {layout.slots.map((r, i) => {
                const src = photos[i];
                const isLive = i === live;
                return (
                  <div
                    key={i}
                    className={`absolute overflow-hidden bg-[#5B2440] ${isLive ? 'z-10 outline outline-[3px] outline-offset-2 outline-berry' : ''}`}
                    style={{ left: `${(r.x / layout.w) * 100}%`, top: `${(r.y / layout.h) * 100}%`, width: `${(r.w / layout.w) * 100}%`, height: `${(r.h / layout.h) * 100}%` }}
                  >
                    {isLive && !src ? (
                      <>
                        <LiveVideo ref={videoRef} stream={stream} mirror={false} label="Your camera" />
                        <span className="absolute right-2 top-1.5 z-10 font-display text-[15px] font-bold text-paper" style={{ textShadow: '0 1px 3px rgba(0,0,0,.5)' }}>
                          {i + 1}/{n}
                        </span>
                        {phase === 'shooting' && (
                          <span className="absolute inset-x-0 bottom-0 z-10 h-1.5 bg-paper/30" aria-hidden="true">
                            <span className="block h-full bg-paper" style={{ width: `${progress * 100}%` }} />
                          </span>
                        )}
                      </>
                    ) : src ? (
                      <>
                        <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                        {phase === 'review' && i === index && (
                          <>
                            <button
                              type="button"
                              className="pxbtn pxbtn-soft pxbtn-sm absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
                              onClick={retake}
                            >
                              Retake
                            </button>
                            <span className="absolute inset-x-0 bottom-0 z-10 h-1.5 bg-paper/30" aria-hidden="true">
                              <span className="block h-full bg-paper/90" style={{ width: `${(1 - progress) * 100}%` }} />
                            </span>
                          </>
                        )}
                        <motion.span className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} aria-hidden="true" />
                      </>
                    ) : (
                      <span className="absolute inset-0 grid place-items-center font-display text-[18px] font-bold text-paper/40">{i + 1}</span>
                    )}
                  </div>
                );
              })}
            </motion.div>
          )}
        </div>
      </div>
      <Toast message={toast} />
    </section>
  );
}
