import { AnimatePresence, motion } from 'framer-motion';
import type { Cuts, LayoutConfig, Orientation } from '../lib/layout';
import { MiniStrip, PxIcon } from './ui';

interface Props {
  value: LayoutConfig;
  onChange: (v: LayoutConfig) => void;
  onContinue: () => void;
}

/** MiniStrip's size at size = 1, so the preview can be scaled to fit its box. */
function stripBox(cuts: number, orientation: Orientation, grid: boolean) {
  const u = 2;
  const isGrid = grid && cuts === 4 && orientation === 'landscape';
  const [cw, ch, cols] = isGrid ? [14 * u, 14 * u, 2] : orientation === 'portrait' ? [24 * u, 18 * u, 1] : [14 * u, 19 * u, cuts];
  const rows = Math.ceil(cuts / cols);
  return { w: 6 * u + cols * cw + (cols - 1) * 2 * u, h: 3 * u + rows * ch + (rows - 1) * 2 * u + 8 * u };
}

const SHAPES: { id: string; label: string; icon: 'portrait' | 'landscape' | 'grid'; orientation: Orientation; grid: boolean }[] = [
  { id: 'portrait', label: 'Portrait', icon: 'portrait', orientation: 'portrait', grid: false },
  { id: 'landscape', label: 'Landscape', icon: 'landscape', orientation: 'landscape', grid: false },
  { id: 'grid', label: 'Grid', icon: 'grid', orientation: 'landscape', grid: true },
];

export function Setup({ value, onChange, onContinue }: Props) {
  const setCuts = (cuts: Cuts) => onChange({ ...value, cuts, grid: cuts === 4 ? value.grid : false });
  const setShape = (orientation: Orientation, grid: boolean) => onChange({ ...value, orientation, grid });
  const shapes = SHAPES.filter((s) => !s.grid || value.cuts === 4);
  const box = stripBox(value.cuts, value.orientation, value.grid);
  const fit = (max: number) => Math.min(max / box.w, max / box.h, 3.2);
  const key = `${value.cuts}-${value.orientation}-${value.grid}`;

  return (
    <section className="flex flex-1 flex-col px-4 pb-10 pt-2 sm:px-8">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center gap-8 lg:flex-row lg:justify-between lg:gap-12">
        {/* left: the choices */}
        <motion.div
          className="w-full max-w-[440px] rounded-3xl bg-paper/85 p-6 shadow-[0_10px_40px_rgba(107,39,71,.15)] backdrop-blur-sm lg:p-8"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark"><PxIcon name="camera" size={14} /> classic</span>
          <h1 className="mt-3 font-display text-[40px] font-bold uppercase leading-[0.95] text-ink sm:text-[52px]">
            <span className="block">pick your</span>
            <span className="block">strip</span>
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">
            Choose how many photos and which way they line up. The preview changes as you pick.
          </p>

          <div className="mt-6 space-y-2">
            <p className="label" id="cuts-label">
              Photos
            </p>
            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-labelledby="cuts-label">
              {([1, 2, 3, 4] as Cuts[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={value.cuts === n}
                  className="pxchip text-[16px]"
                  data-sfx="select"
                  onClick={() => setCuts(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-2">
            <p className="label" id="orient-label">
              Layout
            </p>
            <div className={`grid gap-2 ${shapes.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-labelledby="orient-label">
              {shapes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={value.orientation === s.orientation && value.grid === s.grid}
                  className="pxchip text-[14px] sm:text-[15px]"
                  data-sfx="select"
                  onClick={() => setShape(s.orientation, s.grid)}
                >
                  <PxIcon name={s.icon} size={s.icon === 'landscape' ? 14 : 16} /> {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* phones: the preview sits right above the button */}
          <div className="mt-6 grid min-h-[220px] place-items-center lg:hidden">
            <AnimatePresence mode="wait">
              <motion.div key={key} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.2 }}>
                <MiniStrip cuts={value.cuts} orientation={value.orientation} grid={value.grid} size={fit(220)} />
              </motion.div>
            </AnimatePresence>
          </div>

          <button type="button" className="pxbtn pxbtn-lg mt-6 w-full" onClick={onContinue}>
            <PxIcon name="camera" size={18} /> Start the booth
          </button>
        </motion.div>

        {/* right: live preview of the strip */}
        <div className="hidden flex-1 items-center justify-center lg:flex" aria-hidden="true">
          <AnimatePresence mode="wait">
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 16, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: value.orientation === 'portrait' ? -1.5 : 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              style={{ filter: 'drop-shadow(8px 10px 0 rgba(107,39,71,.18))' }}
            >
              <MiniStrip cuts={value.cuts} orientation={value.orientation} grid={value.grid} size={fit(480)} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
