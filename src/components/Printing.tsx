import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ASSETS, ROD } from '../lib/assets';
import { renderStrip, type DateStamp } from '../lib/compose';
import type { StripLayout } from '../lib/layout';
import { sfx } from '../lib/sound';
import { loadImage, makeCanvas } from '../lib/util';
import { PxIcon } from './ui';

interface Props {
  photos: string[];
  layout: StripLayout;
  stamp: DateStamp;
  onRetake: () => void;
  onEdit: () => void;
}

const PRINT = 1.3; // seconds the machine "prints" before the strip appears
const DROP = 3; // seconds the strip takes to unroll
const EASE = [0.16, 1, 0.3, 1] as const;
/** How far the heart rod sticks out past the strip on each side (px). */
const ROD_OVER = 70;

/** Render the plain (white, unfiltered) strip with the same compositor as the editor. */
async function renderPlainStrip(photos: string[], layout: StripLayout, stamp: DateStamp) {
  const imgs = await Promise.all(photos.map(loadImage));
  const c = makeCanvas(layout.w, layout.h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  renderStrip(ctx, { layout, photos: imgs, frame: 'white', corner: 0, stamp, stickers: [], stickerImages: {} });
  return c.toDataURL('image/png');
}

export function Printing({ photos, layout, stamp, onRetake, onEdit }: Props) {
  const reduced = useReducedMotion();
  const [src, setSrc] = useState<string | null>(null);
  const [printed, setPrinted] = useState(!!reduced);
  const [landed, setLanded] = useState(false);

  useEffect(() => {
    let alive = true;
    document.fonts?.ready
      .then(() => renderPlainStrip(photos, layout, stamp))
      .then((url) => alive && setSrc(url))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [photos, layout, stamp]);

  // 1) the machine prints
  useEffect(() => {
    if (reduced) return;
    sfx.print();
    const t = setTimeout(() => setPrinted(true), PRINT * 1000);
    return () => clearTimeout(t);
  }, [reduced]);

  // 2) the strip drops from the rod, then settles
  useEffect(() => {
    if (!src || !printed) return;
    if (!reduced) sfx.drop();
    const t = setTimeout(
      () => {
        setLanded(true);
        sfx.chime();
      },
      reduced ? 400 : DROP * 1000 + 300,
    );
    return () => clearTimeout(t);
  }, [src, printed, reduced]);

  const ratio = layout.w / layout.h;
  const width = `min(calc(100vw - ${ROD_OVER * 2 + 8}px), ${layout.w > layout.h ? 620 : 290}px, calc((100dvh - 270px) * ${ratio.toFixed(4)}))`;

  return (
    <section className="flex flex-1 flex-col items-center justify-center px-4 pb-12 pt-2" aria-label="Your strip">
      <p className="sr-only" aria-live="polite">
        {landed ? 'Your strip is ready.' : 'Printing…'}
      </p>

      <AnimatePresence mode="wait">
        {!printed ? (
          <motion.img
            key="machine"
            src={ASSETS.boothPrint}
            alt="The photobooth is printing"
            className="px px-shadow h-[min(50dvh,420px)] w-auto"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1, x: [0, -2, 2, -2, 2, 0] }}
            exit={{ opacity: 0, scale: 0.92, y: -10 }}
            transition={{ x: { duration: 0.3, repeat: 3, ease: 'linear' }, default: { duration: 0.35 } }}
          />
        ) : (
          <motion.div key="strip" className="relative flex flex-col items-center" style={{ width }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {/* heart rod: the strip hangs from the bar, the hearts dangle over its top */}
            <motion.img
              src={ASSETS.rod}
              alt=""
              aria-hidden="true"
              className="px pointer-events-none absolute left-1/2 top-0 z-10 max-w-none"
              style={{ width: `calc(100% + ${ROD_OVER * 2}px)`, x: '-50%' }}
              initial={reduced ? { opacity: 0 } : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.7, ease: EASE }}
            />
            <div className="w-full" style={{ paddingTop: `calc((100% + ${ROD_OVER * 2}px) / ${ROD.aspect} * ${ROD.barBottom} - 2px)` }} />
            {src && (
              <motion.div
                className="relative w-full"
                style={{ transformOrigin: '50% 0%' }}
                animate={landed && !reduced ? { rotate: [0, 1.4, -0.9, 0.4, 0] } : { rotate: 0 }}
                transition={{ duration: 3, ease: 'easeInOut' }}
              >
                <motion.div
                  className="relative w-full"
                  initial={reduced ? { opacity: 0 } : { clipPath: 'inset(0% 0% 100% 0%)', y: -10 }}
                  animate={
                    reduced
                      ? { opacity: 1 }
                      : {
                          clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)'],
                          y: [-10, 0, 6, 0],
                        }
                  }
                  transition={reduced ? { duration: 0.6 } : { duration: DROP + 0.5, times: [0, 0.82, 0.92, 1], ease: EASE }}
                >
                  <img
                    src={src}
                    alt="Your photo strip"
                    className="block w-full select-none"
                    style={{ boxShadow: '0 0 0 3px #9A3E67, 6px 6px 0 3px rgba(154,62,103,.28)' }}
                    draggable={false}
                  />
                  {/* each photo develops from pale pink as it unrolls */}
                  {layout.slots.map((r, i) => (
                    <motion.span
                      key={i}
                      aria-hidden="true"
                      className="absolute bg-[#FDE3EE]"
                      style={{
                        left: `${(r.x / layout.w) * 100}%`,
                        top: `${(r.y / layout.h) * 100}%`,
                        width: `${(r.w / layout.w) * 100}%`,
                        height: `${(r.h / layout.h) * 100}%`,
                      }}
                      initial={{ opacity: 1 }}
                      animate={{ opacity: 0 }}
                      transition={
                        reduced
                          ? { duration: 0.4 }
                          : { duration: 1.2, delay: 0.5 + ((r.y + r.h) / layout.h) * DROP * 0.75 + i * 0.12, ease: 'easeOut' }
                      }
                    />
                  ))}
                </motion.div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        className="mt-12 flex items-center gap-3"
        initial={{ opacity: 0, y: 8 }}
        animate={landed ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20 }}
        style={{ pointerEvents: landed ? 'auto' : 'none' }}
      >
        <button type="button" className="pxbtn pxbtn-cream" onClick={onRetake} tabIndex={landed ? 0 : -1}>
          <PxIcon name="retake" size={15} /> Retake
        </button>
        <button type="button" className="pxbtn" onClick={onEdit} tabIndex={landed ? 0 : -1}>
          <PxIcon name="magic-wand" size={16} /> Edit
        </button>
      </motion.div>
    </section>
  );
}
