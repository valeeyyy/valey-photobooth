import { Volume2, VolumeX, X } from 'lucide-react';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  onHome?: () => void;
}

/** Icon-only top bar. */
export function Header({ muted, onToggleMute, onHome }: Props) {
  return (
    <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between px-4 pt-4 sm:px-6">
      <div className="h-9 w-9">
        {onHome && (
          <button type="button" className="icon-btn" onClick={onHome} aria-label="Back to start">
            <X size={18} strokeWidth={1.4} />
          </button>
        )}
      </div>
      <button
        type="button"
        className="icon-btn"
        onClick={onToggleMute}
        aria-pressed={!muted}
        aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      >
        {muted ? <VolumeX size={18} strokeWidth={1.4} /> : <Volume2 size={18} strokeWidth={1.4} />}
      </button>
    </header>
  );
}
