/** Christmas stickers drawn as inline SVG (consistent on every platform). */
import { loadImage } from './util';

export type StickerKind =
  | 'hat'
  | 'bow'
  | 'holly'
  | 'star'
  | 'snowflake'
  | 'candycane'
  | 'gingerbread'
  | 'mistletoe'
  | 'heart'
  | 'sparkle';

export interface Sticker {
  id: string;
  kind: StickerKind;
  /** Centre, in strip coordinates (0–600 × 0–1800). */
  x: number;
  y: number;
  /** Width in strip pixels. */
  size: number;
  /** Radians. */
  rotation: number;
}

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400">${body}</svg>`;

export const STICKER_SVGS: Record<StickerKind, { label: string; svg: string }> = {
  hat: {
    label: 'Santa hat',
    svg: svg(`
      <path d="M14 74 C 18 44, 40 16, 68 18 C 84 19, 92 32, 88 47 C 80 38, 70 37, 64 42 C 72 52, 76 63, 80 74 Z" fill="#C0222F"/>
      <path d="M40 30 C 52 22, 66 22, 74 26 C 64 26, 54 32, 48 44 Z" fill="#E04452" opacity=".55"/>
      <path d="M64 42 C 72 52, 76 63, 80 74 L 66 74 C 64 62, 62 52, 58 44 Z" fill="#8E1424" opacity=".5"/>
      <rect x="8" y="68" width="82" height="20" rx="10" fill="#FFF8EE"/>
      <path d="M12 74 Q 20 70 28 75 Q 36 70 44 75 Q 52 70 60 75 Q 68 70 76 75 Q 82 71 88 74" stroke="#E5DCCC" stroke-width="2" fill="none"/>
      <circle cx="88" cy="48" r="10" fill="#FFF8EE"/>
      <circle cx="85" cy="45" r="3" fill="#fff"/>`),
  },
  bow: {
    label: 'Bow',
    svg: svg(`
      <path d="M50 42 C 36 18, 6 16, 8 36 C 10 54, 36 52, 50 46 Z" fill="#C21F32"/>
      <path d="M50 42 C 64 18, 94 16, 92 36 C 90 54, 64 52, 50 46 Z" fill="#A8192B"/>
      <path d="M46 48 L 30 92 L 39 86 L 44 96 L 50 50 Z" fill="#8E1B2C"/>
      <path d="M54 48 L 70 92 L 61 86 L 56 96 L 50 50 Z" fill="#7A1424"/>
      <rect x="41" y="36" width="18" height="16" rx="6" fill="#D9364A"/>
      <path d="M16 28 C 24 22, 34 26, 42 36" stroke="#FFC9CF" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M8 36 C 10 54, 36 52, 50 46 M92 36 C 90 54, 64 52, 50 46" stroke="#E6C98A" stroke-width="1.5" fill="none"/>`),
  },
  holly: {
    label: 'Holly',
    svg: svg(`
      <path d="M50 56 C 36 26, 10 24, 2 40 C 12 40, 12 50, 6 56 C 16 52, 22 62, 18 70 C 28 60, 40 64, 50 56Z" fill="#2E6A43"/>
      <path d="M50 56 C 64 26, 90 24, 98 40 C 88 40, 88 50, 94 56 C 84 52, 78 62, 82 70 C 72 60, 60 64, 50 56Z" fill="#245536"/>
      <path d="M50 56 C 36 40, 20 36, 8 40 M50 56 C 64 40, 80 36, 92 40" stroke="#174027" stroke-width="1.5" fill="none"/>
      <circle cx="43" cy="58" r="9" fill="#C21F32"/>
      <circle cx="57" cy="58" r="9" fill="#A8192B"/>
      <circle cx="50" cy="70" r="9" fill="#D0293B"/>
      <circle cx="40" cy="55" r="2.5" fill="#fff" opacity=".7"/>
      <circle cx="47" cy="67" r="2.5" fill="#fff" opacity=".7"/>`),
  },
  star: {
    label: 'Star',
    svg: svg(`
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF4D1"/><stop offset=".45" stop-color="#E6C98A"/><stop offset="1" stop-color="#A8843E"/></linearGradient></defs>
      <path d="M50 4 L62 36 L96 37 L69 58 L79 92 L50 72 L21 92 L31 58 L4 37 L38 36 Z" fill="url(#g)" stroke="#8C6A2C" stroke-width="2" stroke-linejoin="round"/>
      <path d="M50 14 L58 38 L50 62 L42 38 Z" fill="#FFF8E4" opacity=".55"/>`),
  },
  snowflake: {
    label: 'Snowflake',
    svg: svg(`
      <g stroke="#EAF4FF" stroke-width="5" stroke-linecap="round" fill="none" transform="translate(50 50)">
        ${[0, 60, 120, 180, 240, 300]
          .map(
            (a) =>
              `<g transform="rotate(${a})"><path d="M0 0 V-42 M0 -24 L-11 -34 M0 -24 L11 -34 M0 -12 L-7 -19 M0 -12 L7 -19"/></g>`,
          )
          .join('')}
      </g>
      <g stroke="#9CC3E6" stroke-width="1.5" stroke-linecap="round" fill="none" transform="translate(50 50)" opacity=".8">
        ${[0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a})" d="M0 -4 V-40"/>`).join('')}
      </g>
      <circle cx="50" cy="50" r="5" fill="#fff"/>`),
  },
  candycane: {
    label: 'Candy cane',
    svg: svg(`
      <defs><clipPath id="c"><path d="M62 94 V36 A16 16 0 0 0 30 36 V42" fill="none" stroke="#000" stroke-width="16" stroke-linecap="round"/></clipPath></defs>
      <path d="M62 94 V36 A16 16 0 0 0 30 36 V42" fill="none" stroke="#7a1020" stroke-width="20" stroke-linecap="round" opacity=".25" transform="translate(2 2)"/>
      <path d="M62 94 V36 A16 16 0 0 0 30 36 V42" fill="none" stroke="#FFFDF8" stroke-width="16" stroke-linecap="round"/>
      <path d="M62 94 V36 A16 16 0 0 0 30 36 V42" fill="none" stroke="#C8202F" stroke-width="16" stroke-dasharray="7 9"/>
      <path d="M57 90 V36 A11 11 0 0 0 46 25" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>`),
  },
  gingerbread: {
    label: 'Gingerbread',
    svg: svg(`
      <path d="M50 6 a14 14 0 0 1 10 24 h16 a8 8 0 0 1 0 16 h-12 l10 30 a8 8 0 0 1 -14 6 l-10 -20 l-10 20 a8 8 0 0 1 -14 -6 l10 -30 h-12 a8 8 0 0 1 0 -16 h16 a14 14 0 0 1 10 -24 z" fill="#B06A35" stroke="#7E4520" stroke-width="2"/>
      <path d="M27 38 l4 -3 l4 3 l4 -3 M61 38 l4 -3 l4 3 l4 -3 M36 76 l4 -3 l4 3 M56 76 l4 -3 l4 3" stroke="#FFF8EE" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="45" cy="17" r="2.4" fill="#2a1408"/><circle cx="55" cy="17" r="2.4" fill="#2a1408"/>
      <path d="M44 23 Q50 28 56 23" stroke="#FFF8EE" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="40" r="3.2" fill="#C21F32"/><circle cx="50" cy="50" r="3.2" fill="#2E6A43"/><circle cx="50" cy="60" r="3.2" fill="#C21F32"/>
      <path d="M44 31 L50 34 L56 31 L56 37 L50 34 L44 37 Z" fill="#C21F32"/>`),
  },
  mistletoe: {
    label: 'Mistletoe',
    svg: svg(`
      <path d="M50 8 V30" stroke="#C21F32" stroke-width="3"/>
      <path d="M50 22 C 40 14, 34 18, 40 26 C 44 30, 50 26, 50 22 Z M50 22 C 60 14, 66 18, 60 26 C 56 30, 50 26, 50 22 Z" fill="#C21F32"/>
      <path d="M50 30 Q 48 50 50 64" stroke="#5E7F3A" stroke-width="3" fill="none"/>
      <ellipse cx="34" cy="50" rx="18" ry="8" transform="rotate(-30 34 50)" fill="#6E9A45"/>
      <ellipse cx="66" cy="50" rx="18" ry="8" transform="rotate(30 66 50)" fill="#5E8A38"/>
      <ellipse cx="32" cy="70" rx="17" ry="7.5" transform="rotate(25 32 70)" fill="#5E8A38"/>
      <ellipse cx="68" cy="70" rx="17" ry="7.5" transform="rotate(-25 68 70)" fill="#6E9A45"/>
      <circle cx="46" cy="64" r="6" fill="#F7F3E6" stroke="#D9D2BE"/><circle cx="55" cy="66" r="6" fill="#F7F3E6" stroke="#D9D2BE"/><circle cx="50" cy="74" r="6" fill="#F7F3E6" stroke="#D9D2BE"/>
      <circle cx="44.5" cy="62" r="1.6" fill="#fff"/><circle cx="53.5" cy="64" r="1.6" fill="#fff"/>`),
  },
  heart: {
    label: 'Heart',
    svg: svg(`
      <path d="M50 88 C 18 66, 6 46, 14 28 C 22 12, 42 12, 50 28 C 58 12, 78 12, 86 28 C 94 46, 82 66, 50 88 Z" fill="#EBA3AA"/>
      <path d="M26 30 C 30 22, 38 21, 42 26" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".7"/>`),
  },
  sparkle: {
    label: 'Sparkle',
    svg: svg(`
      <path d="M50 6 C 54 36, 64 46, 94 50 C 64 54, 54 64, 50 94 C 46 64, 36 54, 6 50 C 36 46, 46 36, 50 6 Z" fill="#E6CFA2"/>
      <path d="M78 12 C 79 20, 82 23, 90 24 C 82 25, 79 28, 78 36 C 77 28, 74 25, 66 24 C 74 23, 77 20, 78 12 Z" fill="#F2DFC0"/>`),
  },
};

export const STICKER_KINDS = Object.keys(STICKER_SVGS) as StickerKind[];

export function stickerDataUrl(kind: StickerKind): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(STICKER_SVGS[kind].svg)}`;
}

let cache: Promise<Record<StickerKind, HTMLImageElement>> | null = null;
export function loadStickerImages(): Promise<Record<StickerKind, HTMLImageElement>> {
  if (!cache) {
    cache = Promise.all(STICKER_KINDS.map((k) => loadImage(stickerDataUrl(k)).then((img) => [k, img] as const))).then(
      (entries) => Object.fromEntries(entries) as Record<StickerKind, HTMLImageElement>,
    );
  }
  return cache;
}
