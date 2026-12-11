import { motion } from 'framer-motion';
import { computeLayout, type LayoutConfig } from '../lib/layout';

/**
 * Empty photo strip in the same look as the Xmas strips: cream paper,
 * plum photo slots, a berry outline and a soft offset shadow. Sized to fit maxW × maxH (px).
 */
export function StripPreview({ config, maxW, maxH }: { config: LayoutConfig; maxW: number; maxH: number }) {
  const l = computeLayout(config);
  const scale = Math.min(maxW / l.w, maxH / l.h);
  const w = Math.round(l.w * scale);
  const h = Math.round(l.h * scale);
  return (
    <div
      className="relative rounded-md bg-champagne"
      style={{ width: w, height: h, boxShadow: '0 0 0 3px #9A3E67, 8px 10px 0 rgba(107,39,71,.18)' }}
      aria-hidden="true"
    >
      {l.slots.map((r, i) => (
        <motion.span
          key={i}
          className="absolute grid place-items-center bg-[#5B2440] font-display font-bold text-paper/35"
          style={{
            left: `${(r.x / l.w) * 100}%`,
            top: `${(r.y / l.h) * 100}%`,
            width: `${(r.w / l.w) * 100}%`,
            height: `${(r.h / l.h) * 100}%`,
            fontSize: Math.max(12, Math.min(r.w, r.h) * scale * 0.22),
          }}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 26, delay: i * 0.05 }}
        >
          {i + 1}
        </motion.span>
      ))}
    </div>
  );
}
