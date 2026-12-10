import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';
import { iconUrl, type IconName } from '../lib/assets';
import { sfx } from '../lib/sound';

const pop = { type: 'spring', stiffness: 420, damping: 26 } as const;

/** A pixel icon from the provided icon sheet. Decorative by default. */
export function PxIcon({ name, size = 18, className = '' }: { name: IconName; size?: number; className?: string }) {
  return <img src={iconUrl(name)} alt="" aria-hidden="true" draggable={false} className={`px ${className}`} style={{ height: size, width: 'auto' }} />;
}

/**
 * Popup on the pixel panel frame (bow on top, strawberry corners).
 * Traps focus, closes on Esc / backdrop click.
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    sfx.open();
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const els = ref.current.querySelectorAll<HTMLElement>('button, [href], input');
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-[#6B2747]/20 p-4 backdrop-blur-[3px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className="pxmodal w-full max-w-[380px] text-center"
            initial={{ opacity: 0, scale: 0.8, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={pop}
          >
            <div className="-mt-1 px-1 pb-1" style={{ imageRendering: 'auto' }}>
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Small pixel toast at the bottom of the screen. */
export function Toast({ message }: { message: string | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" role="status" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            className="pxchip gap-2 px-2 text-[14px]"
            initial={{ opacity: 0, y: 12, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={pop}
          >
            <PxIcon name="heart" size={14} /> {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Pixel mini strip diagram used on the setup screen. */
export function MiniStrip({
  cuts,
  orientation,
  grid,
  size = 1,
  className = '',
}: {
  cuts: number;
  orientation: 'portrait' | 'landscape';
  grid?: boolean;
  size?: number;
  className?: string;
}) {
  const isGrid = grid && cuts === 4 && orientation === 'landscape';
  const cells = Array.from({ length: cuts });
  const u = 2 * size; // one "pixel"
  const pad = 3 * u;
  const gap = 2 * u;
  const bottom = 8 * u;
  let cw: number, ch: number, cols: number;
  if (isGrid) {
    cw = ch = 14 * u;
    cols = 2;
  } else if (orientation === 'portrait') {
    cw = 24 * u;
    ch = 18 * u;
    cols = 1;
  } else {
    cw = 14 * u;
    ch = 19 * u;
    cols = cuts;
  }
  const rows = Math.ceil(cuts / cols);
  const w = pad * 2 + cols * cw + (cols - 1) * gap;
  const h = pad + rows * ch + (rows - 1) * gap + bottom;
  return (
    <div
      className={`relative bg-champagne ${className}`}
      style={{
        width: w,
        height: h,
        boxShadow: `0 0 0 ${u}px #9A3E67, ${u * 2}px ${u * 2}px 0 ${u}px rgba(154,62,103,.25)`,
        transition: 'width .35s steps(6), height .35s steps(6)',
      }}
      aria-hidden="true"
    >
      {cells.map((_, i) => (
        <motion.span
          key={`${orientation}-${isGrid}-${i}`}
          className="absolute"
          style={{
            left: pad + (i % cols) * (cw + gap),
            top: pad + Math.floor(i / cols) * (ch + gap),
            width: cw,
            height: ch,
            background: '#FFAFCC',
            boxShadow: `inset 0 0 0 ${u}px #E285A4, inset ${u}px ${u}px 0 ${u}px #FDC1DB`,
          }}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...pop, delay: i * 0.05 }}
        >
          <img
            src={iconUrl('heart')}
            alt=""
            className="px absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-70"
            style={{ width: Math.min(cw, ch) * 0.34 }}
          />
        </motion.span>
      ))}
      <span
        className="absolute left-1/2 -translate-x-1/2 bg-rose"
        style={{ bottom: bottom / 2 - u / 2, height: u, width: Math.min(w * 0.4, 18 * u) }}
      />
    </div>
  );
}
