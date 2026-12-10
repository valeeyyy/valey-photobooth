import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { ASSETS } from '../lib/assets';
import { canShareFiles, downloadBlob, exportFilename, shareBlob } from '../lib/export';
import { sfx } from '../lib/sound';
import { PixelUi, PxIcon, Toast } from './ui';

/** Where the paper slot is on booth-machine.png (912 × 1408). */
const SLOT = { left: 486 / 912, width: 108 / 912, top: 1108 / 1408 };
const MACHINE_ASPECT = 912 / 1408;

interface Props {
  /** Object URL of the strip PNG (revoked on unmount). */
  strip: string;
  /** Strip width / height. */
  aspect: number;
  /** The image in the chosen canvas, for download/share. */
  final: Blob;
  filename?: string;
  onBack: () => void;
  onNew: () => void;
  newLabel?: string;
}

type Phase = 'pull' | 'drop' | 'big';
const revokeTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * The finished strip is pushed out of the machine's slot in little
 * printer steps (developing from pale to full colour), falls out, then
 * jumps up into your hands.
 */
/** The editor's print-out keeps its original pixel look. */
export function PrintOut(props: Props) {
  return (
    <PixelUi>
      <PrintOutInner {...props} />
    </PixelUi>
  );
}

function PrintOutInner({ strip, aspect, final, filename, onBack, onNew, newLabel = 'New booth' }: Props) {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(reduced ? 'big' : 'pull');
  const [toast, setToast] = useState<string | null>(null);
  const [canShare] = useState(canShareFiles);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // revoke a little later so a StrictMode re-mount can still use the URL
  useEffect(() => {
    const t = revokeTimers.get(strip);
    if (t) clearTimeout(t);
    return () => {
      revokeTimers.set(strip, setTimeout(() => URL.revokeObjectURL(strip), 1500));
    };
  }, [strip]);

  useEffect(() => {
    if (reduced) {
      sfx.chime();
      return;
    }
    const t = timers.current;
    sfx.whir(2.5);
    t.push(setTimeout(() => setPhase('drop'), 2800));
    t.push(setTimeout(() => sfx.land(), 3300));
    t.push(setTimeout(() => setPhase('big'), 3900));
    t.push(setTimeout(() => sfx.chime(), 4300));
    return () => t.forEach(clearTimeout);
  }, [reduced]);

  const skip = () => {
    if (phase === 'big') return;
    timers.current.forEach(clearTimeout);
    setPhase('big');
    sfx.chime();
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const name = filename ?? exportFilename();
  const download = () => {
    downloadBlob(final, name);
    sfx.saved();
    setToast('Saved');
  };
  const share = async () => {
    const r = await shareBlob(final, name);
    if (r === 'unsupported') download();
    else if (r === 'shared') setToast('Shared');
  };

  // big strip size: fits beside the actions on any screen
  const bigW = `min(80vw, 440px, calc((100dvh - 230px) * ${aspect.toFixed(4)}))`;
  const machineH = 'min(64dvh, 540px, calc(92vw / 0.6477))';

  return (
    <motion.div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Your printed photo"
      onClick={skip}
    >
      <div className="absolute inset-0 bg-paper/90 backdrop-blur-[2px]" aria-hidden="true" />
      <p className="sr-only" aria-live="polite">
        {phase === 'big' ? 'Your photo is printed' : 'Printing…'}
      </p>

      <button
        type="button"
        className="pxicon absolute left-3 top-3 z-20 sm:left-6"
        onClick={(e) => {
          e.stopPropagation();
          onBack();
        }}
        aria-label="Back to editing"
        title="Back to editing"
      >
        <PxIcon name="arrow-left" size={26} />
      </button>

      {/* the machine */}
      <motion.div
        className="relative"
        style={{ height: machineH, aspectRatio: String(MACHINE_ASPECT) }}
        animate={phase === 'big' ? { opacity: 0.28, scale: 0.92, y: 0 } : { opacity: 1, scale: 1, y: phase === 'pull' ? [0, -2, 0] : 0 }}
        transition={phase === 'pull' ? { y: { duration: 0.22, repeat: Infinity }, default: { duration: 0.5 } } : { duration: 0.5 }}
      >
        <img src={phase === 'pull' ? ASSETS.boothPrint : ASSETS.boothMachine} alt="" className="px h-full w-full select-none" draggable={false} />

        {phase !== 'big' && (
          <div
            className="absolute overflow-hidden"
            style={{
              left: `${SLOT.left * 100}%`,
              width: `${SLOT.width * 100}%`,
              top: `${SLOT.top * 100}%`,
              height: '400%',
            }}
          >
            <motion.div
              initial={{ marginTop: '0%' }}
              animate={phase === 'drop' ? { marginTop: '22%', rotate: 7 } : { marginTop: '0%', rotate: 0 }}
              transition={{ duration: 0.5, ease: [0.5, 0, 0.9, 0.55] }}
            >
              <motion.img
                layoutId="print-strip"
                src={strip}
                alt=""
                className="block w-full"
                style={{ boxShadow: '1px 2px 0 rgba(107,39,71,.25)' }}
                initial={{ y: '-100%', filter: 'brightness(1.75) contrast(.42)' }}
                animate={{
                  y: ['-100%', '-76%', '-75%', '-51%', '-50%', '-26%', '-25%', '0%'],
                  filter: 'brightness(1) contrast(1)',
                }}
                transition={{
                  y: { duration: 2.5, times: [0, 0.22, 0.27, 0.47, 0.52, 0.72, 0.77, 1], ease: 'linear' },
                  filter: { duration: 3.6, ease: 'easeOut' },
                }}
              />
            </motion.div>
          </div>
        )}
      </motion.div>

      {/* in your hands */}
      {phase === 'big' && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 px-4 pb-4 pt-14" onClick={(e) => e.stopPropagation()}>
          <motion.img
            layoutId="print-strip"
            src={strip}
            alt="Your printed photo"
            className="block select-none"
            style={{ width: bigW, boxShadow: '6px 8px 0 rgba(107,39,71,.22)' }}
            initial={reduced ? { opacity: 0 } : { rotate: 7 }}
            animate={{ rotate: -1.5, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 120, damping: 15 }}
            draggable={false}
          />
          <motion.div
            className="flex flex-wrap items-center justify-center gap-2"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduced ? 0 : 0.5 }}
          >
            <button type="button" className="pxbtn pxbtn-berry" onClick={download} data-sfx="none">
              <PxIcon name="download" size={15} /> Download
            </button>
            {canShare && (
              <button type="button" className="pxicon" onClick={share} aria-label="Share" title="Share">
                <PxIcon name="share" size={26} />
              </button>
            )}
            <button type="button" className="pxbtn pxbtn-cream" onClick={onNew}>
              <PxIcon name="retake" size={15} /> {newLabel}
            </button>
          </motion.div>
        </div>
      )}
      <Toast message={toast} />
    </motion.div>
  );
}
