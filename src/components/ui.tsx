import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';

const soft = { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const };

/**
 * Minimal modal: small centered card, 24px radius, soft shadow, blurred
 * backdrop. Traps focus, closes on Esc / backdrop click.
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
          className="fixed inset-0 z-50 grid place-items-center bg-ink/10 p-6 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className="w-full max-w-[320px] rounded-card bg-white px-7 pb-6 pt-8 text-center shadow-lift"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={soft}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Small pill toast at the bottom of the screen. */
export function Toast({ message }: { message: string | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4" role="status" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message}
            className="rounded-full bg-white px-5 py-2.5 text-[12px] text-ink-soft shadow-lift"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={soft}
          >
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Mini strip diagram used on the landing and setup screens. */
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
  const pad = 5 * size;
  const gap = 3.5 * size;
  const bottom = 14 * size;
  let cw: number, ch: number, cols: number;
  if (isGrid) {
    cw = ch = 24 * size;
    cols = 2;
  } else if (orientation === 'portrait') {
    cw = 40 * size;
    ch = 30 * size;
    cols = 1;
  } else {
    cw = 24 * size;
    ch = 32 * size;
    cols = cuts;
  }
  const rows = Math.ceil(cuts / cols);
  const w = pad * 2 + cols * cw + (cols - 1) * gap;
  const h = pad + rows * ch + (rows - 1) * gap + bottom;
  return (
    <div
      className={`relative rounded-[3px] bg-white shadow-strip ${className}`}
      style={{ width: w, height: h, transition: 'width .5s cubic-bezier(.22,1,.36,1), height .5s cubic-bezier(.22,1,.36,1)' }}
      aria-hidden="true"
    >
      {cells.map((_, i) => (
        <motion.span
          key={`${orientation}-${isGrid}-${i}`}
          className="absolute rounded-[1.5px] bg-blush"
          style={{
            left: pad + (i % cols) * (cw + gap),
            top: pad + Math.floor(i / cols) * (ch + gap),
            width: cw,
            height: ch,
          }}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...soft, delay: i * 0.05 }}
        />
      ))}
      <span
        className="absolute left-1/2 h-[1.5px] -translate-x-1/2 rounded bg-ink-mute/50"
        style={{ bottom: bottom / 2 - 1, width: Math.min(w * 0.35, 26 * size) }}
      />
    </div>
  );
}
