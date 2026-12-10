import { AnimatePresence, motion } from 'framer-motion';
import type { IconName } from '../lib/assets';
import { TABS, type TabId } from './tabs';
import { PxIcon } from './ui';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onHome?: () => void;
  tab: TabId;
  onTab: (t: TabId) => void;
}

const TAB_ICON: Record<TabId, IconName> = { classic: 'camera', live: 'sparkle', heart: 'heart' };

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
              className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 font-display text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry sm:px-4 sm:text-[15px] ${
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
              <span className="relative hidden sm:inline-flex">
                <PxIcon name={TAB_ICON[t.id]} size={14} />
              </span>
              <span className="relative">{t.label}</span>
            </button>
          );
        })}
      </nav>

      <SoundButton muted={muted} onToggle={onToggleMute} />
    </header>
  );
}

/** Round sound toggle: little dancing bars while sound is on, a crossed speaker when muted. */
function SoundButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`group relative grid h-12 w-12 shrink-0 place-items-center rounded-full transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-berry ${
        muted ? `text-ink-soft ${glass}` : 'bg-gradient-to-b from-[#b24f7c] to-[#8a3a5e] text-paper shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_8px_22px_rgba(107,39,71,.35)]'
      }`}
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      title={muted ? 'Sound off' : 'Sound on'}
      data-sfx={muted ? undefined : 'none'}
    >
      {muted ? (
        <PxIcon name="sound-off" size={18} />
      ) : (
        <span className="flex h-[18px] items-end gap-[3px]" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <motion.i
              key={i}
              className="block w-[3px] rounded-full bg-current"
              animate={{ height: ['35%', '100%', '55%', '85%', '35%'] }}
              transition={{ duration: 1.1 + i * 0.12, repeat: Infinity, ease: 'easeInOut', delay: i * 0.15 }}
            />
          ))}
        </span>
      )}
    </button>
  );
}
