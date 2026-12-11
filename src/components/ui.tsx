import { AnimatePresence, motion } from 'framer-motion';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { iconUrl, type IconName } from '../lib/assets';
import { sfx } from '../lib/sound';

const pop = { type: 'spring', stiffness: 420, damping: 26 } as const;

/** Inside the strip editor the original pixel icons are kept. */
const PixelIcons = createContext(false);
/** Line icons inside the editor, for the buttons that match the rest of the site. */
export function LineIcons({ children }: { children: ReactNode }) {
  return <PixelIcons.Provider value={false}>{children}</PixelIcons.Provider>;
}
export function PixelUi({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <PixelIcons.Provider value={true}>
      <div className={`pixel-ui contents ${className}`}>{children}</div>
    </PixelIcons.Provider>
  );
}

/** Line icons (24 × 24, round caps) for the modern UI. */
const LINE: Record<IconName, string> = {
  camera: 'M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.4-2h5.2L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5zM12 16a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z',
  retake: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4v4.5H9',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  share: 'M12 15V4M8 7.5 12 3.5l4 4M6 11.5v6A2.5 2.5 0 0 0 8.5 20h7a2.5 2.5 0 0 0 2.5-2.5v-6',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z',
  sparkle: 'M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5zM18.5 16l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6z',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2.1 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.6a7 7 0 0 0 2.1-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
  close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
  'arrow-right': 'M5 12h14M13 6l6 6-6 6',
  'sound-on': 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11',
  'sound-off': 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  image: 'M5.5 4.5h13a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18V6a1.5 1.5 0 0 1 1.5-1.5zM4.5 16l4.5-4.5 4 4 2.5-2.5 4 4M15 9.5a1 1 0 1 0 0-.1z',
  'magic-wand': 'M4 20 15 9M13.5 4.5v2M18.5 9.5h2M17.3 5.7l-1.4 1.4M10 6.5l1 1M17.5 14l-1-1',
  sticker: 'M19.5 13V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h7zM13 19.5c0-3.6 2.9-6.5 6.5-6.5M9 10h.01M15 10h.01M9 14.5c1.5 1.3 3.5 1.3 5 0',
  grid: 'M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z',
  portrait: 'M8 3.5h8A1.5 1.5 0 0 1 17.5 5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5z',
  landscape: 'M3.5 8A1.5 1.5 0 0 1 5 6.5h14A1.5 1.5 0 0 1 20.5 8v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16z',
};

/** An icon: line art in the modern UI, the original pixel icon inside the strip editor. */
export function PxIcon({ name, size = 18, className = '' }: { name: IconName; size?: number; className?: string }) {
  const pixel = useContext(PixelIcons);
  if (pixel) return <img src={iconUrl(name)} alt="" aria-hidden="true" draggable={false} className={`px ${className}`} style={{ height: size, width: 'auto' }} />;
  const s = Math.round(size * 1.12);
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={LINE[name]} />
    </svg>
  );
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

  // always drawn on <body> in the modern style, even when opened from the pixel editor
  return createPortal(
    <PixelIcons.Provider value={false}>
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
    </PixelIcons.Provider>,
    document.body,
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
      className={`relative rounded-[6px] bg-champagne ${className}`}
      style={{
        width: w,
        height: h,
        boxShadow: `0 0 0 ${Math.max(2, u * 0.75)}px #9A3E67, 0 ${u * 4}px ${u * 10}px rgba(107,39,71,.22)`,
        transition: 'width .35s ease, height .35s ease',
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
            background: 'linear-gradient(160deg, #FFC9DC 0%, #F9A3C3 100%)',
            borderRadius: Math.max(2, u * 0.8),
            boxShadow: 'inset 0 0 0 1.5px rgba(154,62,103,.18)',
          }}
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...pop, delay: i * 0.05 }}
        >
          <span className="absolute inset-0 grid place-items-center text-paper/90">
            <PxIcon name="heart" size={Math.min(cw, ch) * 0.3} />
          </span>
        </motion.span>
      ))}
      <span
        className="absolute left-1/2 -translate-x-1/2 rounded-full bg-rose"
        style={{ bottom: bottom / 2 - u / 2, height: Math.max(2, u * 0.8), width: Math.min(w * 0.4, 18 * u) }}
      />
    </div>
  );
}
