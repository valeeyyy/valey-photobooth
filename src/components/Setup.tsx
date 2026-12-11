import { AnimatePresence, motion } from 'framer-motion';
import type { Cuts, LayoutConfig, Orientation } from '../lib/layout';
import { StripPreview } from './StripPreview';

interface Props {
  value: LayoutConfig;
  onChange: (v: LayoutConfig) => void;
  onContinue: () => void;
}

const SHAPES: { id: string; label: string; orientation: Orientation; grid: boolean }[] = [
  { id: 'portrait', label: 'Portrait', orientation: 'portrait', grid: false },
  { id: 'landscape', label: 'Landscape', orientation: 'landscape', grid: false },
  { id: 'grid', label: 'Grid', orientation: 'landscape', grid: true },
];

/** The left card, the same size on every Classic screen. */
export const CARD = 'w-full max-w-[500px] shrink-0 rounded-3xl bg-paper/85 p-6 shadow-[0_10px_40px_rgba(107,39,71,.15)] backdrop-blur-sm lg:w-[480px] lg:p-8';

export function Setup({ value, onChange, onContinue }: Props) {
  const setCuts = (cuts: Cuts) => onChange({ ...value, cuts, grid: cuts === 4 ? value.grid : false });
  const setShape = (orientation: Orientation, grid: boolean) => onChange({ ...value, orientation, grid });
  const shapes = SHAPES.filter((s) => !s.grid || value.cuts === 4);
  const key = `${value.cuts}-${value.orientation}-${value.grid}`;

  return (
    <section className="classic-ui flex flex-1 flex-col px-4 pb-10 pt-2 sm:px-8">
      <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-8 lg:flex-row lg:justify-between lg:gap-12">
        {/* left: the choices */}
        <motion.div
          className={CARD}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark">classic</span>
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
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* phones: the preview sits right above the button */}
          <div className="mt-6 grid min-h-[220px] place-items-center lg:hidden">
            <AnimatePresence mode="wait">
              <motion.div key={key} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.2 }}>
                <StripPreview config={value} maxW={260} maxH={240} />
              </motion.div>
            </AnimatePresence>
          </div>

          <button type="button" className="pxbtn pxbtn-lg mt-6 w-full" onClick={onContinue}>
            Start the booth
          </button>
        </motion.div>

        {/* right: live preview of the strip */}
        <div className="hidden flex-1 items-center justify-center lg:flex" aria-hidden="true">
          <AnimatePresence mode="wait">
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 16, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: -1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            >
              <StripPreview config={value} maxW={560} maxH={520} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
