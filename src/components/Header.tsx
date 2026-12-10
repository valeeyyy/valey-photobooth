import { motion } from 'framer-motion';
import { TABS, type TabId } from './tabs';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onHome?: () => void;
  tab: TabId;
  onTab: (t: TabId) => void;
}

const iconBtn =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper/85 text-ink shadow-[0_4px_16px_rgba(107,39,71,.15)] ring-1 ring-rose/30 backdrop-blur-md transition hover:bg-paper hover:ring-rose/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry';

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const CLOSE = 'M6 6l12 12M18 6L6 18';
const SOUND_ON = 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12';
const SOUND_OFF = 'M4 9v6h4l5 4V5L8 9H4zM17 9l5 6M22 9l-5 6';

/** Top bar: back button, the booth tabs in a soft pill, and the sound toggle. */
export function Header({ muted, onToggleMute, onHome, tab, onTab }: Props) {
  return (
    <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-3 pt-3 sm:px-6">
      <div className="h-11 w-11 shrink-0">
        {onHome && (
          <button type="button" className={iconBtn} onClick={onHome} aria-label="Back to start" title="Back to start">
            <Icon d={CLOSE} size={18} />
          </button>
        )}
      </div>

      <nav
        aria-label="Booths"
        className="flex min-w-0 gap-1 rounded-full bg-paper/85 p-1 shadow-[0_4px_16px_rgba(107,39,71,.15)] ring-1 ring-rose/30 backdrop-blur-md"
      >
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              className={`relative whitespace-nowrap rounded-full px-3 py-2 font-display text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry sm:px-5 sm:text-[15px] ${
                on ? 'text-paper' : 'text-ink-soft hover:text-ink'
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
                  className="absolute inset-0 rounded-full bg-rose-dark shadow-[0_2px_8px_rgba(107,39,71,.3)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">{t.label}</span>
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        className={iconBtn}
        onClick={onToggleMute}
        aria-pressed={!muted}
        aria-label={muted ? 'Turn sound on' : 'Mute sound'}
        title={muted ? 'Sound off' : 'Sound on'}
        data-sfx={muted ? undefined : 'none'}
      >
        <Icon d={muted ? SOUND_OFF : SOUND_ON} />
      </button>
    </header>
  );
}
