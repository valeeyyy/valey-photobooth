/**
 * Papers used for strip frames AND canvas backgrounds: the wallpaper images in
 * public/assets/papers (each with a small -thumb copy for the editor tiles),
 * plus plain White, the default frame.
 */
import type { CSSProperties } from 'react';
import { cachedImage, preloadImage } from './assets';

type Ctx = CanvasRenderingContext2D;

export interface PaperDef {
  id: string;
  label: string;
  /** Average colour (shadows, fallbacks while the image loads). */
  color: string;
  /** Text colour for the date stamp on top of this paper. */
  ink: string;
  /** Busy papers get a small label behind the date stamp. */
  busy?: boolean;
  /** Wallpaper image, cover-fit and centred; `thumb` is for the editor tiles. */
  image?: { src: string; thumb: string };
}

const img = (id: string, label: string, color: string, ink: string): PaperDef => ({
  id,
  label,
  color,
  ink,
  busy: true,
  image: { src: `/assets/papers/${id}.webp`, thumb: `/assets/papers/${id}-thumb.webp` },
});

const LIST: PaperDef[] = [
  { id: 'white', label: 'White', color: '#FFFFFF', ink: '#6E5F57' },
  img('cream-bears', 'Bears', '#F3DFC4', '#5A3A3A'),
  img('starry-swirl', 'Swirl', '#557885', '#FFF6F0'),
  img('olive-dots', 'Olive dots', '#A3A866', '#5A3A3A'),
  img('pink-dots', 'Pink dots', '#E9D0D5', '#5A3A3A'),
  img('cocoa-dots', 'Cocoa dots', '#6E514C', '#FFF6F0'),
  img('pink-gingham', 'Gingham', '#F1D0CF', '#5A3A3A'),
  img('bow-gingham', 'Bows', '#F8D5DB', '#5A3A3A'),
  img('starry-night', 'Starry', '#3E2C26', '#FFF6F0'),
  img('pastel-stripes', 'Pastel', '#F8EAE5', '#5A3A3A'),
  img('strawberry-lace', 'Berry lace', '#F8E6E9', '#5A3A3A'),
  img('pink-leopard', 'Leopard', '#EFC8C7', '#5A3A3A'),
  img('plaid-stars', 'Star plaid', '#B05F63', '#FFF6F0'),
  img('gingerbread-red', 'Cookies', '#904D45', '#FFF6F0'),
  img('christmas-bears', 'Teddies', '#B2644B', '#FFF6F0'),
  img('red-knit', 'Red knit', '#CF746D', '#FFF6F0'),
  img('wine-ribbons', 'Ribbons', '#7C1A29', '#FFF6F0'),
  img('candy-cane-check', 'Candy cane', '#EFD7D6', '#5A3A3A'),
  img('snoopy-christmas', 'Snoopy', '#A12E27', '#FFF6F0'),
  img('blue-bears', 'Blue bears', '#E6E2DF', '#5A3A3A'),
  img('pink-star-plaid', 'Star check', '#F3A3BC', '#5A3A3A'),
  img('pink-gingerbread', 'Pink cookie', '#F7D5D2', '#5A3A3A'),
  img('cocoa-stars', 'Cocoa stars', '#7A5E46', '#FFF6F0'),
  img('melody-cherries', 'Cherries', '#F2D1D8', '#5A3A3A'),
  img('autumn-hearts', 'Autumn', '#DFBB99', '#5A3A3A'),
  img('pink-sage-plaid', 'Sage plaid', '#E9D0C2', '#5A3A3A'),
  img('pink-stars', 'Pink stars', '#FDD6D8', '#5A3A3A'),
  img('strawberry-lace-wide', 'Lace wide', '#EDD3CC', '#5A3A3A'),
  img('wine-stripes', 'Stripes', '#B25E7E', '#FFF6F0'),
  img('cocoa-check', 'Choco', '#AF8185', '#FFF6F0'),
  img('cocoa-leopard', 'Spots', '#C9A799', '#5A3A3A'),
  img('pink-tartan', 'Pink tartan', '#C59FA6', '#5A3A3A'),
  img('lily-dots', 'Lily dots', '#8B7676', '#FFF6F0'),
  img('heart-gingham', 'Hearts', '#F7C5C4', '#5A3A3A'),
  img('cream-stars', 'Starlight', '#F8F3DD', '#5A3A3A'),
  img('pink-cocoa-plaid', 'Cocoa plaid', '#DEBAAB', '#5A3A3A'),
];

export const PAPERS: Record<string, PaperDef> = Object.fromEntries(LIST.map((p) => [p.id, p]));
export const PAPER_LIST = LIST;
export type PaperId = string;

export function paperDef(id: string): PaperDef {
  return PAPERS[id] ?? PAPERS.white;
}

/** Load a paper's full image ahead of drawing it (the canvas redraws once it's in). */
export function preloadPaper(id: string): Promise<unknown> {
  const def = paperDef(id);
  return def.image ? preloadImage(def.image.src).catch(() => undefined) : Promise.resolve();
}
/** The small swatch image: tiny, usually already loaded by the swatch grid, so a picked paper shows at once. */
export function preloadPaperThumb(id: string): Promise<unknown> {
  const def = paperDef(id);
  return def.image ? preloadImage(def.image.thumb).catch(() => undefined) : Promise.resolve();
}

/** Fill a rectangle (in the current transform) with the given paper. */
export function fillPaper(ctx: Ctx, id: string, x: number, y: number, w: number, h: number): void {
  const def = paperDef(id);
  ctx.save();
  ctx.fillStyle = def.color;
  ctx.fillRect(x, y, w, h);
  // the sharp image if it's here, else the small swatch one while the sharp one downloads
  const full = def.image ? cachedImage(def.image.src) : undefined;
  if (def.image && !full) void preloadPaper(id);
  const im = full ?? (def.image ? cachedImage(def.image.thumb) : undefined);
  if (im) {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    // cover the rectangle, centred, smoothly scaled
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight);
    const dw = im.naturalWidth * s;
    const dh = im.naturalHeight * s;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  ctx.restore();
}

/** CSS for the small swatch tiles. */
export function paperSwatchStyle(id: string): CSSProperties {
  const def = paperDef(id);
  if (!def.image) return { background: def.color };
  return { backgroundColor: def.color, backgroundImage: `url(${def.image.thumb})`, backgroundSize: 'cover', backgroundPosition: 'center' };
}
