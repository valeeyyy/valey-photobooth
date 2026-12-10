/**
 * Pixel-art assets (public/assets). All PNGs are rebuilt on their native
 * pixel grid and upscaled 8× (the gingham tile 4×, flash 2×) with
 * nearest-neighbour, so they stay crisp at any size.
 */
const A = '/assets';

export const ASSETS = {
  /** Scene backgrounds per theme: wide (16:9) for desktop, tall (9:16) for phones. */
  scenes: {
    default: { wide: `${A}/backgrounds/default-wide.jpg`, tall: `${A}/backgrounds/default-tall.jpg` },
    christmas: { wide: `${A}/backgrounds/christmas-wide.jpg`, tall: `${A}/backgrounds/christmas-tall.jpg` },
    valentine: { wide: `${A}/backgrounds/valentine-wide.jpg`, tall: `${A}/backgrounds/valentine-tall.jpg` },
  },
  gingham: `${A}/backgrounds/gingham-hearts.png`,
  printer: { pink: `${A}/printer/printer-pink.webp`, xmas: `${A}/printer/printer-xmas.webp` },
  boothIdle: `${A}/booth/booth-idle.png`,
  boothFlash: `${A}/booth/booth-flash.png`,
  boothPrint: `${A}/booth/booth-print.png`,
  boothMachine: `${A}/booth/booth-machine.png`,
  camera: `${A}/decor/camera.png`,
  rod: `${A}/decor/heart-rod.png`,
  countdown: { 3: `${A}/countdown/countdown-3.png`, 2: `${A}/countdown/countdown-2.png`, 1: `${A}/countdown/countdown-1.png` } as Record<number, string>,
  flash: [`${A}/effects/flash-spark.png`, `${A}/effects/flash-burst.png`, `${A}/effects/flash-burst-big.png`],
  panelBow: `${A}/ui/panel-bow.png`,
  plateBow: `${A}/ui/plate-bow.png`,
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

/** Rod sprite geometry (native rows): the bar sits on rows 9–12 of 32. */
export const ROD = { aspect: 357 / 32, barBottom: 13 / 32 };

const cache = new Map<string, HTMLImageElement>();

/** Returns a loaded image from the cache, or undefined if it isn't ready yet. */
export function cachedImage(src: string): HTMLImageElement | undefined {
  const img = cache.get(src);
  return img && img.complete && img.naturalWidth > 0 ? img : undefined;
}

export function preloadImage(src: string): Promise<HTMLImageElement> {
  const hit = cachedImage(src);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve, reject) => {
    const img = cache.get(src) ?? new Image();
    cache.set(src, img);
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load ' + src));
    if (!img.src) img.src = src;
  });
}

/** Warm the cache for the images the UI needs right away. */
export function preloadUi(): Promise<unknown> {
  const list = [
    ASSETS.scenes.default.tall,
    ASSETS.scenes.christmas.tall,
    ASSETS.scenes.valentine.tall,
    ASSETS.gingham,
    ASSETS.boothIdle,
    ASSETS.boothFlash,
    ASSETS.boothPrint,
    ASSETS.camera,
    ASSETS.rod,
    ...Object.values(ASSETS.countdown),
    ...ASSETS.flash,
  ];
  return Promise.allSettled(list.map(preloadImage));
}
