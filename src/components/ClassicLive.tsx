import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { captureFrame } from '../lib/capture';
import { canShareFiles, downloadBlob } from '../lib/export';
import type { StripLayout } from '../lib/layout';
import { sfx } from '../lib/sound';
import { PrinterMachine } from './PrinterMachine';
import { CountdownSprite, LiveVideo } from './shared';
import { PxIcon, Toast } from './ui';

/** Seconds each pose is held after the first one (the timer under the photo). */
const POSE = 4;
const COUNT_FROM = 3;

type Phase = 'ready' | 'countdown' | 'shooting' | 'printing' | 'printed';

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
  g.fillStyle = '#9A3E67';
  g.font = `600 ${Math.round(layout.w * 0.045)}px Fredoka, Nunito, sans-serif`;
  g.textAlign = 'center';
  g.fillText('photobooth ♥', c.width / 2, c.height - Math.round(layout.h * 0.04) - 10);
  return c.toDataURL('image/jpeg', 0.9);
}

export function ClassicLive({ stream, layout, onShot, onEdit, onRetake }: Props) {
  const n = layout.slots.length;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [count, setCount] = useState<number | null>(null);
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

  const start = () => {
    if (phase !== 'ready') return;
    setPhotos(Array(n).fill(null));
    setIndex(0);
    setPhase('countdown');
    setCount(COUNT_FROM);
  };

  // 3-2-1 only before the first photo
  useEffect(() => {
    if (phase !== 'countdown' || count === null) return;
    sfx.tick(count);
    const t = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else {
        setCount(null);
        capture(0);
        if (n === 1) setPhase('printing');
        else {
          setIndex(1);
          setPhase('shooting');
        }
      }
    }, 800);
    return () => clearTimeout(t);
  }, [phase, count, capture, n]);

  // then one photo every POSE seconds, with a timer running under the slot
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
        if (index >= n - 1) setPhase('printing');
        else setIndex(index + 1);
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, index, n, capture]);

  // all in: camera off, make the strip and print it
  useEffect(() => {
    if (phase !== 'printing' || strip) return;
    onShot();
    const t = setTimeout(async () => {
      setStrip(await rawStrip(layout, photosRef.current.map((p) => p ?? '')));
    }, 500);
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

  const shooting = phase === 'countdown' || phase === 'shooting';
  const printing = phase === 'printing' || phase === 'printed';
  const live = phase === 'ready' ? 0 : shooting ? index : -1;

  const title =
    phase === 'ready'
      ? ['ready', 'when you are']
      : shooting
        ? ['strike', 'a pose']
        : phase === 'printing'
          ? ['printing', 'your strip']
          : ['your strip', 'is ready'];
  const sub =
    phase === 'ready'
      ? `${n} ${n === 1 ? 'photo' : 'photos'}, one after another. After the 3-2-1 the timer under each photo shows when the next one is taken.`
      : phase === 'countdown'
        ? 'Get ready…'
        : phase === 'shooting'
          ? 'Next photo when the timer under the frame fills up.'
          : phase === 'printing'
            ? 'Hot off the machine…'
            : 'Decorate it with frames, stickers and a date, or save it just like this.';

  // fit the strip in the space on the right
  const aspect = layout.w / layout.h;
  const stripWidth = `min(calc(100vw - 32px), 640px, calc((100dvh - 150px) * ${aspect.toFixed(4)}))`;

  return (
    <section className="flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-8" aria-label="Classic photobooth">
      <p className="sr-only" aria-live="assertive">
        {phase === 'countdown' && count ? String(count) : shooting ? `Photo ${index + 1} of ${n}` : ''}
      </p>
      <div className={`mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-6 lg:flex-row ${printing ? 'lg:justify-center lg:gap-16' : 'lg:justify-between lg:gap-10'}`}>
        {/* left: words and buttons */}
        <motion.div
          className="w-full max-w-[440px] rounded-3xl bg-paper/85 p-6 shadow-[0_10px_40px_rgba(107,39,71,.15)] backdrop-blur-sm lg:max-w-[360px] lg:p-8"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark">
            <PxIcon name="camera" size={14} /> classic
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
                    <b className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${(photos[i] ? 1 : i === index && phase === 'shooting' ? progress : 0) * 100}%` }} />
                  </i>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {phase === 'ready' && (
              <>
                <button type="button" className="pxbtn pxbtn-lg w-full" onClick={start} data-sfx="none">
                  <PxIcon name="camera" size={18} /> Start
                </button>
                <button type="button" className="pxlink self-start px-0" onClick={onRetake}>
                  ← Change layout
                </button>
              </>
            )}
            {phase === 'printed' && strip && (
              <>
                <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => onEdit(photosRef.current.map((p) => p ?? ''))}>
                  <PxIcon name="sparkle" size={18} /> Decorate it
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" className="pxbtn w-full" onClick={() => void share()}>
                    <PxIcon name="share" size={16} /> Share
                  </button>
                  <button type="button" className="pxbtn w-full" onClick={() => void save()}>
                    <PxIcon name="download" size={16} /> Save
                  </button>
                </div>
                <div className="mt-1 border-t border-dashed border-rose/40 pt-3">
                  <button type="button" className="pxlink px-0" onClick={onRetake}>
                    <PxIcon name="retake" size={15} /> Take new photos
                  </button>
                </div>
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
                        <LiveVideo ref={videoRef} stream={stream} label="Your camera" />
                        <span className="absolute right-2 top-1.5 z-10 font-display text-[15px] font-bold text-paper" style={{ textShadow: '0 1px 3px rgba(0,0,0,.5)' }}>
                          {i + 1}/{n}
                        </span>
                        {phase === 'shooting' && (
                          <span className="absolute inset-x-0 bottom-0 z-10 h-1.5 bg-paper/30" aria-hidden="true">
                            <span className="block h-full bg-paper" style={{ width: `${progress * 100}%` }} />
                          </span>
                        )}
                        <CountdownSprite n={phase === 'countdown' ? count : null} id="classic" plain />
                      </>
                    ) : src ? (
                      <>
                        <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                        <motion.span className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} aria-hidden="true" />
                      </>
                    ) : (
                      <span className="absolute inset-0 grid place-items-center font-display text-[18px] font-bold text-paper/40">{i + 1}</span>
                    )}
                  </div>
                );
              })}
              <span
                className="absolute inset-x-0 text-center font-display font-semibold text-rose-dark"
                style={{ bottom: `${(layout.h * 0.04 / layout.h) * 100}%`, fontSize: 'clamp(11px, 1.6vw, 16px)' }}
              >
                photobooth ♥
              </span>
            </motion.div>
          )}
        </div>
      </div>
      <Toast message={toast} />
    </section>
  );
}
