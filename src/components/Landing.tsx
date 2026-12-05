import { motion, useReducedMotion } from 'framer-motion';
import { MiniStrip } from './ui';

export function Landing({ onStart }: { onStart: () => void }) {
  const reduced = useReducedMotion();
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-14 px-6 pb-16">
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div
          animate={reduced ? undefined : { y: [0, -6, 0], rotate: [-1.5, -0.5, -1.5] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <MiniStrip cuts={4} orientation="portrait" size={2.2} />
        </motion.div>
      </motion.div>
      <motion.button
        type="button"
        className="pill-dark px-10 py-3 text-[13px]"
        onClick={onStart}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 0.4 }}
      >
        Start
      </motion.button>
    </section>
  );
}
