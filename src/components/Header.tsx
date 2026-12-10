import { TABS, type TabId } from './tabs';
import { PxIcon } from './ui';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onHome?: () => void;
  tab: TabId;
  onTab: (t: TabId) => void;
}

/** Pixel icon top bar with the booth tabs in the middle. */
export function Header({ muted, onToggleMute, onHome, tab, onTab }: Props) {
  return (
    <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-3 pt-3 sm:px-6">
      <div className="h-11 w-11 shrink-0">
        {onHome && (
          <button type="button" className="pxicon" onClick={onHome} aria-label="Back to start" title="Back to start">
            <PxIcon name="close" size={26} />
          </button>
        )}
      </div>
      <nav aria-label="Booths" className="flex min-w-0 gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="pxchip whitespace-nowrap px-1 text-[13px] sm:px-2 sm:text-[14px]"
            aria-pressed={tab === t.id}
            aria-label={t.long}
            title={t.long}
            onClick={() => onTab(t.id)}
            data-sfx="select"
          >
            {t.label}
          </button>
        ))}
      </nav>
      <button
        type="button"
        className="pxicon shrink-0"
        onClick={onToggleMute}
        aria-pressed={!muted}
        aria-label={muted ? 'Turn sound on' : 'Mute sound'}
        title={muted ? 'Sound off' : 'Sound on'}
        data-sfx={muted ? undefined : 'none'}
      >
        <PxIcon name={muted ? 'sound-off' : 'sound-on'} size={26} />
      </button>
    </header>
  );
}
