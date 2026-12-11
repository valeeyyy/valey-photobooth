import { AnimatePresence, motion } from 'framer-motion';
import { TABS, type TabId } from './tabs';
import { PxIcon } from './ui';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onHome?: () => void;
  tab: TabId;
  onTab: (t: TabId) => void;
}

const glass =
  'bg-paper/80 backdrop-blur-xl shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.7),0_0_0_1px_rgba(226,133,164,.28),0_10px_30px_rgba(107,39,71,.16)]';

/** Top bar: back button, the booth tabs in a frosted pill, and the sound toggle. */
export function Header({ muted, onToggleMute, onHome, tab, onTab }: Props) {
  return (
    <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="w-12 shrink-0">
        <AnimatePresence>
          {onHome && (
            <motion.button
              type="button"
              className={`grid h-12 w-12 place-items-center rounded-full text-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry ${glass}`}
              onClick={onHome}
              aria-label="Back to start"
              title="Back to start"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
            >
              <PxIcon name="arrow-left" size={18} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <nav aria-label="Booths" className={`flex min-w-0 items-center gap-1 rounded-full p-1.5 ${glass}`}>
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 font-display text-[14.5px] font-semibold tracking-[-0.01em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry sm:px-4 sm:text-[15px] ${
                on ? 'text-paper' : 'text-ink-soft hover:bg-blush/60 hover:text-ink'
              }`}
              aria-pressed={on}
              aria-label={t.long}
              title={t.long}
              onClick={() => onTab(t.id)}
              data-sfx="select"
            >
              {on && (
                <motion.span
                  layoutId="tab-pill"
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-[#b24f7c] to-[#8a3a5e] shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_4px_12px_rgba(107,39,71,.35)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">{t.label}</span>
            </button>
          );
        })}
      </nav>

      <SoundButton muted={muted} onToggle={onToggleMute} />
    </header>
  );
}

/** Round sound toggle with a speaker; the sound waves fade out when muted. */
function SoundButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-rose-dark transition-transform hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry ${glass}`}
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      title={muted ? 'Sound off' : 'Sound on'}
      data-sfx={muted ? undefined : 'none'}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3.5 9.6c0-.6.5-1.1 1.1-1.1h2.6l4.1-3.4c.7-.6 1.7-.1 1.7.8v12.2c0 .9-1 1.4-1.7.8l-4.1-3.4H4.6c-.6 0-1.1-.5-1.1-1.1z" fill="currentColor" fillOpacity=".14" />
        <AnimatePresence initial={false}>
          {muted ? (
            <motion.path key="x" d="M16.5 9.5l5 5M21.5 9.5l-5 5" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          ) : (
            <motion.g key="w" initial={{ opacity: 0, x: -2 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <path d="M16 9.2a4 4 0 0 1 0 5.6" />
              <path d="M18.8 6.6a7.6 7.6 0 0 1 0 10.8" />
            </motion.g>
          )}
        </AnimatePresence>
      </svg>
    </button>
  );
}
