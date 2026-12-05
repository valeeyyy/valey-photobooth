import { motion } from 'framer-motion';
import { RectangleHorizontal, RectangleVertical, LayoutGrid } from 'lucide-react';
import type { Cuts, LayoutConfig, Orientation } from '../lib/layout';
import { MiniStrip } from './ui';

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
    <section className="flex flex-1 flex-col items-center justify-center gap-10 px-6 pb-14">
      <motion.div
        className="grid min-h-[260px] place-items-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8 }}
      >
        <MiniStrip cuts={value.cuts} orientation={value.orientation} grid={value.grid} size={value.orientation === 'portrait' ? 1.7 : 1.5} />
      </motion.div>

      <div className="w-full max-w-[340px] space-y-6">
        <div className="space-y-2.5">
          <p className="label text-center" id="cuts-label">
            Cuts
          </p>
          <div className="seg" role="radiogroup" aria-labelledby="cuts-label">
            {([1, 2, 3, 4] as Cuts[]).map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={value.cuts === n}
                className="seg-item"
                onClick={() => setCuts(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="label text-center" id="orient-label">
            Orientation
          </p>
          <div className="seg" role="radiogroup" aria-labelledby="orient-label">
            <button
              type="button"
              role="radio"
              aria-checked={value.orientation === 'portrait'}
              className="seg-item flex items-center justify-center gap-1.5"
              onClick={() => setOrientation('portrait')}
            >
              <RectangleVertical size={14} strokeWidth={1.4} /> Portrait
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={value.orientation === 'landscape' && !value.grid}
              className="seg-item flex items-center justify-center gap-1.5"
              onClick={() => setOrientation('landscape')}
            >
              <RectangleHorizontal size={14} strokeWidth={1.4} /> Landscape
            </button>
            {gridAvailable && (
              <button
                type="button"
                role="radio"
                aria-checked={value.orientation === 'landscape' && value.grid}
                className="seg-item flex items-center justify-center gap-1.5"
                onClick={() => setOrientation('landscape', true)}
              >
                <LayoutGrid size={14} strokeWidth={1.4} /> Grid
              </button>
            )}
          </div>
        </div>
      </div>

      <button type="button" className="pill-dark px-10 py-3" onClick={onContinue}>
        Continue
      </button>
    </section>
  );
}
