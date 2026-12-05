import { motion } from 'framer-motion';
import type { Cuts, LayoutConfig, Orientation } from '../lib/layout';
import { MiniStrip, PxIcon } from './ui';

interface Props {
  value: LayoutConfig;
  onChange: (v: LayoutConfig) => void;
  onContinue: () => void;
}

export function Setup({ value, onChange, onContinue }: Props) {
  const setCuts = (cuts: Cuts) => onChange({ ...value, cuts, grid: cuts === 4 ? value.grid : false });
  const setOrientation = (orientation: Orientation, grid = false) => onChange({ ...value, orientation, grid });
  const gridAvailable = value.cuts === 4;

  return (
    <section className="flex flex-1 flex-col items-center justify-center px-4 pb-10 pt-4">
      <motion.div
        className="pxpanel pxpanel-bow w-full max-w-[400px]"
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 22 }}
      >
        <div className="flex flex-col items-center gap-6 px-1 pb-2 pt-3">
          <div className="grid min-h-[200px] place-items-center">
            <MiniStrip
              cuts={value.cuts}
              orientation={value.orientation}
              grid={value.grid}
              size={value.orientation === 'portrait' ? (value.cuts > 3 ? 1.05 : 1.2) : value.grid ? 1.4 : value.cuts > 2 ? 0.85 : 1.25}
            />
          </div>

          <div className="w-full space-y-2">
            <p className="label text-center" id="cuts-label">
              Cuts
            </p>
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-labelledby="cuts-label">
              {([1, 2, 3, 4] as Cuts[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={value.cuts === n}
                  className="pxchip text-[15px]"
                  data-sfx="select"
                  onClick={() => setCuts(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="w-full space-y-2">
            <p className="label text-center" id="orient-label">
              Orientation
            </p>
            <div className={`grid gap-1.5 ${gridAvailable ? 'grid-cols-3' : 'grid-cols-2'}`} role="radiogroup" aria-labelledby="orient-label">
              <button
                type="button"
                role="radio"
                aria-checked={value.orientation === 'portrait'}
                className="pxchip"
                data-sfx="select"
                onClick={() => setOrientation('portrait')}
              >
                <PxIcon name="portrait" size={16} /> Portrait
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={value.orientation === 'landscape' && !value.grid}
                className="pxchip"
                data-sfx="select"
                onClick={() => setOrientation('landscape')}
              >
                <PxIcon name="landscape" size={14} /> Landscape
              </button>
              {gridAvailable && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={value.orientation === 'landscape' && value.grid}
                  className="pxchip"
                  data-sfx="select"
                  onClick={() => setOrientation('landscape', true)}
                >
                  <PxIcon name="grid" size={16} /> Grid
                </button>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      <motion.button
        type="button"
        className="pxbtn mt-9"
        onClick={onContinue}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        Continue <PxIcon name="arrow-right" size={14} />
      </motion.button>
    </section>
  );
}
