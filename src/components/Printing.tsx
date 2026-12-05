import { motion, useReducedMotion } from 'framer-motion';
import { Pencil, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { renderStrip, type DateStamp } from '../lib/compose';
import type { StripLayout } from '../lib/layout';
import { playChime } from '../lib/sound';
import { loadImage, makeCanvas } from '../lib/util';

interface Props {
  photos: string[];
  layout: StripLayout;
  stamp: DateStamp;
  muted: boolean;
  onRetake: () => void;
  onEdit: () => void;
}

const DROP = 3; // seconds the strip takes to unroll
const EASE = [0.16, 1, 0.3, 1] as const;

/** Render the plain (white, unfiltered) strip with the same compositor as the editor. */
async function renderPlainStrip(photos: string[], layout: StripLayout, stamp: DateStamp) {
  const imgs = await Promise.all(photos.map(loadImage));
  const c = makeCanvas(layout.w, layout.h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  renderStrip(ctx, { layout, photos: imgs, frame: 'white', corner: 0, stamp, stickers: [], stickerImages: {} });
  return c.toDataURL('image/png');
}

export function Printing({ photos, layout, stamp, muted, onRetake, onEdit }: Props) {
  const reduced = useReducedMotion();
  const [src, setSrc] = useState<string | null>(null);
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

  useEffect(() => {
    if (!src) return;
    const t = setTimeout(() => {
      setLanded(true);
      if (!muted) playChime();
    }, reduced ? 400 : DROP * 1000 + 300);
    return () => clearTimeout(t);
  }, [src, reduced]);

  const ratio = layout.w / layout.h;
  const width = `min(calc(100vw - 72px), ${layout.w > layout.h ? 640 : 300}px, calc((100dvh - 250px) * ${ratio.toFixed(4)}))`;

  return (
    <section className="flex flex-1 flex-col items-center justify-center px-4 pb-16 pt-2" aria-label="Your strip">
      <p className="sr-only" aria-live="polite">
        {landed ? 'Your strip is ready.' : 'Printing…'}
      </p>

      <div className="relative flex flex-col items-center" style={{ width }}>
        {/* the rod */}
        <motion.div
          className="relative z-10 h-[7px] rounded-full"
          style={{
            width: 'calc(100% + 44px)',
            background: 'linear-gradient(180deg,#E9E3DC 0%,#C9BFB5 55%,#B5AAA0 100%)',
            boxShadow: '0 2px 6px -1px rgba(59,47,42,.25)',
          }}
          initial={reduced ? { opacity: 0 } : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.9, ease: EASE }}
        >
          <span className="absolute -left-1 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-[#BDB2A7]" />
          <span className="absolute -right-1 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-[#BDB2A7]" />
        </motion.div>

        {src && (
          <motion.div
            className="relative -mt-[2px] w-full"
            style={{ transformOrigin: '50% 0%' }}
            animate={landed && !reduced ? { rotate: [0, 1.1, -0.7, 0.3, 0] } : { rotate: 0 }}
            transition={{ duration: 3.4, ease: 'easeInOut' }}
          >
            {/* two little clips */}
            {[18, 82].map((l) => (
              <span
                key={l}
                aria-hidden="true"
                className="absolute top-[-3px] z-10 h-4 w-2.5 -translate-x-1/2 rounded-[2px] bg-gradient-to-b from-[#E9E3DC] to-[#BDB2A7] shadow-sm"
                style={{ left: `${l}%` }}
              />
            ))}
            <motion.div
              className="relative w-full"
              initial={
                reduced
                  ? { opacity: 0 }
                  : { clipPath: 'inset(0% 0% 100% 0%)', y: -10, filter: 'drop-shadow(0 0 0 rgba(59,47,42,0))' }
              }
              animate={
                reduced
                  ? { opacity: 1 }
                  : {
                      clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)'],
                      y: [-10, 0, 5, 0],
                      filter: [
                        'drop-shadow(0 0 0 rgba(59,47,42,0))',
                        'drop-shadow(0 6px 10px rgba(59,47,42,.10))',
                        'drop-shadow(0 18px 22px rgba(59,47,42,.18))',
                        'drop-shadow(0 18px 22px rgba(59,47,42,.18))',
                      ],
                    }
              }
              transition={reduced ? { duration: 0.6 } : { duration: DROP + 0.5, times: [0, 0.82, 0.92, 1], ease: EASE }}
            >
              <img src={src} alt="Your photo strip" className="block w-full select-none" draggable={false} />
              {/* each photo develops from pale cream as it unrolls */}
              {layout.slots.map((r, i) => (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className="absolute bg-[#F3ECE3]"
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
                      : { duration: 1.3, delay: 0.5 + ((r.y + r.h) / layout.h) * DROP * 0.75 + i * 0.12, ease: 'easeOut' }
                  }
                />
              ))}
            </motion.div>
          </motion.div>
        )}
      </div>

      <motion.div
        className="mt-10 flex items-center gap-2"
        initial={{ opacity: 0, y: 6 }}
        animate={landed ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
        transition={{ duration: 0.6, ease: EASE }}
        style={{ pointerEvents: landed ? 'auto' : 'none' }}
      >
        <button type="button" className="pill-line" onClick={onRetake} tabIndex={landed ? 0 : -1}>
          <RotateCcw size={14} strokeWidth={1.5} /> Retake
        </button>
        <button type="button" className="pill-dark" onClick={onEdit} tabIndex={landed ? 0 : -1}>
          <Pencil size={13} strokeWidth={1.5} /> Edit
        </button>
      </motion.div>
    </section>
  );
}
