export type TabId = 'classic' | 'live' | 'heart';

export const TABS: { id: TabId; label: string; long: string }[] = [
  { id: 'classic', label: 'Classic', long: 'Classic photobooth' },
  { id: 'live', label: 'Christmas', long: 'Live Christmas booth for two' },
  { id: 'heart', label: 'Heart', long: 'Heart 3×3 booth for lovers' },
];

export interface TabProps {
  /** How much the pink veil softens the street background (0–1). */
  setVeil: (v: number) => void;
  /** The header's close button; undefined hides it. */
  setHome: (fn: (() => void) | undefined) => void;
}

export function tabFromUrl(): TabId {
  const t = new URLSearchParams(location.search).get('tab');
  return t === 'live' || t === 'heart' ? t : 'classic';
}
