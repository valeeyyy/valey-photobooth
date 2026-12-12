/**
 * Image assets (public/assets): the page scenes, the printer machines, and the
 * pixel-art countdown, flash and icon sprites.
 */
const A = '/assets';

export const ASSETS = {
  /** Scene backgrounds per theme: wide (16:9) for desktop, tall (9:16) for phones. */
  scenes: {
    default: { wide: `${A}/backgrounds/default-wide.jpg`, tall: `${A}/backgrounds/default-tall.jpg` },
    christmas: { wide: `${A}/backgrounds/christmas-wide.jpg`, tall: `${A}/backgrounds/christmas-tall.jpg` },
    valentine: { wide: `${A}/backgrounds/valentine-wide.jpg`, tall: `${A}/backgrounds/valentine-tall.jpg` },
  },
  printer: { pink: `${A}/printer/printer-pink.webp`, xmas: `${A}/printer/printer-xmas.webp` },
  countdown: { 3: `${A}/countdown/countdown-3.png`, 2: `${A}/countdown/countdown-2.png`, 1: `${A}/countdown/countdown-1.png` } as Record<number, string>,
  flash: [`${A}/effects/flash-spark.png`, `${A}/effects/flash-burst.png`, `${A}/effects/flash-burst-big.png`],
} as const;

export type IconName =
  | 'camera'
  | 'retake'
  | 'download'
  | 'share'
  | 'heart'
  | 'sparkle'
  | 'settings'
  | 'close'
  | 'check'
  | 'arrow-left'
  | 'arrow-right'
  | 'sound-on'
  | 'sound-off'
  | 'image'
  | 'magic-wand'
  | 'sticker'
  | 'grid'
  | 'portrait'
  | 'landscape';

export const iconUrl = (name: IconName) => `${A}/icons/${name}.png`;


const cache = new Map<string, HTMLImageElement>();

/** Returns a loaded image from the cache, or undefined if it isn't ready yet. */
export function cachedImage(src: string): HTMLImageElement | undefined {
  const img = cache.get(src);
  return img && img.complete && img.naturalWidth > 0 ? img : undefined;
}

const pending = new Map<string, Promise<HTMLImageElement>>();
/** Load an image once; everyone asking for it while it loads gets the same promise. */
export function preloadImage(src: string): Promise<HTMLImageElement> {
  const hit = cachedImage(src);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        cache.set(src, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error('Failed to load ' + src));
      img.src = src;
    }).finally(() => pending.delete(src));
    pending.set(src, p);
  }
  return p;
}

/** Warm the cache for the images the UI needs right away. */
export function preloadUi(): Promise<unknown> {
  const list = [
    ...Object.values(ASSETS.countdown),
    ...ASSETS.flash,
  ];
  return Promise.allSettled(list.map(preloadImage));
}
