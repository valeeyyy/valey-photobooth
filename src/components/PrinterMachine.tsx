import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { ASSETS } from '../lib/assets';
import { sfx } from '../lib/sound';

/**
 * The front-on photo strip printer. Each strip feeds down out of the slot in
 * the header, drops into the window and lands leaning in the tray, one after
 * another. All positions are in % of the machine image (1350 × 1430 units).
 */
const UW = 1350;
const UH = 1430;
const SLOT_Y = 262; // just under the print slot
const LIP_Y = 1205; // front edge of the tray: strips tuck in behind it
const STRIP_W = 320;
const FLOOR = 1196; // where a strip's bottom lands
/** The machine's window, between its two side posts: printed strips can be dragged around in here. */
const WIN_L = 285;
const WIN_R = 1015;

const PRINT = 2.4; // seconds to feed one strip
const DROP = 0.5;
const GAP = 0.5; // pause between strips

/** Where each strip comes to rest: centre x (units) and tilt. */
const REST: { x: number; r: number }[][] = [
  [{ x: 675, r: -2 }],
  [
    { x: 520, r: -4 },
    { x: 832, r: 3.5 },
  ],
  [
    { x: 470, r: -5 },
    { x: 675, r: 1.5 },
    { x: 880, r: 5 },
  ],
];

const pctX = (u: number) => `${(u / UW) * 100}%`;
const pctY = (u: number) => `${(u / UH) * 100}%`;

export function PrinterMachine({
  strips,
  aspect,
  variant = 'pink',
  onDone,
  className = '',
}: {
  /** Image URLs, printed in order. */
  strips: string[];
  /** Width / height of a strip image. */
  aspect: number;
  variant?: 'pink' | 'xmas';
  onDone?: () => void;
  className?: string;
}) {
  const src = ASSETS.printer[variant];
  const n = Math.min(strips.length, 3);
  const rest = REST[Math.max(0, n - 1)];
  // a single strip gets as big as the window allows; two or three share it
  const stripW = n === 1 ? Math.min(560, (FLOOR - SLOT_Y - 30) * aspect) : STRIP_W;
  const sh = stripW / aspect; // strip height in units
  const per = PRINT + DROP + GAP;
  const [landed, setLanded] = useState(0);
  const windowRef = useRef<HTMLDivElement>(null);

  // sounds + done, on the same clock as the animation
  useEffect(() => {
    const t: ReturnType<typeof setTimeout>[] = [];
    for (let i = 0; i < n; i++) {
      const at = 0.4 + i * per;
      t.push(setTimeout(() => sfx.whir(PRINT), at * 1000));
      t.push(setTimeout(() => sfx.drop(), (at + PRINT) * 1000));
      t.push(
        setTimeout(() => {
          sfx.land();
          setLanded(i + 1);
        }, (at + PRINT + DROP) * 1000),
      );
    }
    t.push(setTimeout(() => onDone?.(), (0.4 + n * per) * 1000));
    return () => t.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  return (
    <div
      className={`relative select-none ${className}`}
      style={{ aspectRatio: `${UW} / ${UH}` }}
      role="img"
      aria-label={landed < n ? 'The machine is printing your strips' : 'Your strips are ready'}
    >
      <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full" />

      {/* strips: hidden above the slot line, so they look like they come out of it */}
      <div className="absolute inset-0" style={{ clipPath: `inset(${pctY(SLOT_Y)} 0 0 0)` }}>
        <div
          ref={windowRef}
          className="pointer-events-none absolute"
          style={{ left: pctX(WIN_L), right: pctX(UW - WIN_R), top: pctY(Math.min(SLOT_Y + 150, FLOOR - sh - 10)), bottom: pctY(UH - FLOOR - 14) }}
          aria-hidden="true"
        />
        {strips.slice(0, n).map((s, i) => {
          const at = 0.4 + i * per;
          const total = PRINT + DROP;
          const startTop = SLOT_Y - sh;
          const outTop = SLOT_Y;
          const landTop = FLOOR - sh;
          // feed in little steps like a real printer, then fall and tilt
          const steps = 8;
          const tops: string[] = [];
          const times: number[] = [];
          for (let k = 0; k <= steps; k++) {
            const f = k / steps;
            tops.push(pctY(startTop + (outTop - startTop) * f));
            times.push((PRINT * f) / total);
          }
          tops.push(pctY(landTop - 6), pctY(landTop));
          times.push((PRINT + DROP * 0.8) / total, 1);
          const lefts = times.map((tt) => (tt * total <= PRINT ? pctX(675 - stripW / 2) : pctX(rest[i].x - stripW / 2)));
          const rots = times.map((tt) => (tt * total <= PRINT ? 0 : rest[i].r));
          return (
            <motion.img
              key={s}
              src={s}
              alt={`Strip ${i + 1}`}
              draggable={false}
              drag={landed > i}
              dragConstraints={windowRef}
              dragElastic={0}
              dragMomentum={false}
              whileDrag={{ scale: 1.03, zIndex: 4, cursor: 'grabbing' }}
              onDragStart={() => sfx.select()}
              onDragEnd={() => sfx.land()}
              className={`absolute ${landed > i ? 'cursor-grab touch-none' : ''}`}
              style={{
                width: pctX(stripW),
                zIndex: i,
                boxShadow: '0 4px 10px rgba(107,39,71,.28)',
                transformOrigin: '50% 100%',
              }}
              initial={{ top: tops[0], left: lefts[0], rotate: 0 }}
              animate={{ top: tops, left: lefts, rotate: rots }}
              transition={{ duration: total, delay: at, times, ease: 'easeInOut' }}
            />
          );
        })}
      </div>

      {/* the tray's front lip sits over the strips' feet */}
      <img
        src={src}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ clipPath: `inset(${pctY(LIP_Y)} 0 0 0)`, zIndex: 5 }}
      />
    </div>
  );
}
