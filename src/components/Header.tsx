import { PxIcon } from './ui';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onHome?: () => void;
}

/** Pixel icon top bar. */
export function Header({ muted, onToggleMute, onHome }: Props) {
  return (
    <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between px-3 pt-3 sm:px-6">
      <div className="h-11 w-11">
        {onHome && (
          <button type="button" className="pxicon" onClick={onHome} aria-label="Back to start" title="Back to start">
            <PxIcon name="close" size={26} />
          </button>
        )}
      </div>
      <button
        type="button"
        className="pxicon"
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
