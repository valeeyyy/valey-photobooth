import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useState } from 'react';
import { ASSETS } from '../lib/assets';
import { sfx, unlockAudio } from '../lib/sound';
import { PxIcon } from './ui';

export function Landing({ onStart }: { onStart: () => void }) {
  const reduced = useReducedMotion();
  const [flash, setFlash] = useState(false);

  const start = () => {
    if (flash) return;
    unlockAudio();
    sfx.sparkle();
    setFlash(true);
    setTimeout(onStart, reduced ? 150 : 550);
  };

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-12">
      <motion.div
        className="relative"
        initial={reduced ? false : { opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 160, damping: 18 }}
      >
        <motion.img
          src={flash ? ASSETS.boothFlash : ASSETS.boothIdle}
          alt="Pink photobooth machine"
          draggable={false}
          className="px px-shadow relative z-10 h-[min(52dvh,440px)] w-auto select-none"
          animate={reduced || flash ? undefined : { y: [0, -6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <AnimatePresence>
          {flash && !reduced && (
            <motion.img
              src={ASSETS.flash[2]}
              alt=""
              aria-hidden="true"
              className="px pointer-events-none absolute left-1/2 top-[38%] z-20 w-[90%] -translate-x-1/2 -translate-y-1/2"
              initial={{ opacity: 0, scale: 0.3 }}
              animate={{ opacity: [0, 1, 0], scale: [0.3, 1.1, 1.3] }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            />
          )}
        </AnimatePresence>
      </motion.div>

      <motion.button
        type="button"
        className="pxbtn pxbtn-lg"
        onClick={start}
        data-sfx="none"
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, type: 'spring', stiffness: 260, damping: 20 }}
      >
        <PxIcon name="camera" size={20} /> Start
      </motion.button>
    </section>
  );
}
