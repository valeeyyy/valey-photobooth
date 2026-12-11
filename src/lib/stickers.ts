/** Pixel-art stickers (public/assets/stickers, rebuilt on their pixel grid). */
import { preloadImage } from './assets';

export const STICKERS = {
  // christmas set
  'bow-pink': 'Pink bow',
  'candy-cane': 'Candy cane',
  gingerbread: 'Gingerbread',
  'pink-tree': 'Pink tree',
  'cake-slice': 'Cake slice',
  cocoa: 'Hot cocoa',
  snowflake: 'Snowflake',
  mitten: 'Mitten',
  gift: 'Gift',
  'cherry-bow': 'Cherry bow',
  'heart-ornament': 'Heart ornament',
  twinkle: 'Twinkle',
  snowman: 'Snowman',
  bell: 'Bell',
  'lip-gloss': 'Lip gloss',
  'teddy-santa': 'Santa teddy',
  'letter-heart': 'Heart letter',
  'cupcake-cream': 'Cream cupcake',
  mistletoe: 'Mistletoe',
  bauble: 'Bauble',
  candle: 'Candle',
  perfume: 'Perfume',
  reindeer: 'Reindeer',
  'strawberry-milk': 'Strawberry milk',
  bow: 'Bow',
  heart: 'Heart',
  strawberry: 'Strawberry',
  star: 'Star',
  sparkles: 'Sparkles',
  cherries: 'Cherries',
  cloud: 'Cloud',
  flower: 'Flower',
  crown: 'Crown',
  butterfly: 'Butterfly',
  lollipop: 'Lollipop',
  cupcake: 'Cupcake',
  bunny: 'Bunny',
  cat: 'Cat',
  'heart-sunglasses': 'Heart sunglasses',
  'speech-bubble': 'Speech bubble',
  'heart-wings': 'Winged heart',
  'hearts-love': 'Love hearts',
  'hearts-twin': 'Twin hearts',
  'hearts-stack': 'Stacked hearts',
  'heart-checker': 'Checker heart',
  'heart-stamp': 'Heart stamp',
  'bow-big': 'Big bow',
  'bow-rose': 'Rose bow',
  'bow-berry': 'Berry bow',
  'bow-mint': 'Mint bow',
  'strawberry-cream': 'Cream strawberry',
  'cupcake-cherry': 'Cherry cupcake',
  'star-plush': 'Plush star',
  'sparkle-pink': 'Pink sparkle',
  'sparkle-cream': 'Cream sparkle',
  'love-letter': 'Love letter',
  potion: 'Potion',
  ticket: 'Ticket',
  'ribbon-banner': 'Ribbon banner',
} as const;

export type StickerKind = keyof typeof STICKERS;
export const STICKER_KINDS = Object.keys(STICKERS) as StickerKind[];

export const stickerLabel = (k: StickerKind) => STICKERS[k];
export const stickerUrl = (k: StickerKind) => `/assets/stickers/${k}.png`;

export interface Sticker {
  id: string;
  kind: StickerKind;
  /** Centre, in strip coordinates. */
  x: number;
  y: number;
  /** Width in strip pixels. */
  size: number;
  /** Width / height of the artwork. */
  aspect?: number;
  /** Radians. */
  rotation: number;
}

export function stickerAspect(s: Sticker, img?: HTMLImageElement): number {
  if (s.aspect) return s.aspect;
  return img && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
}

let cache: Promise<Record<StickerKind, HTMLImageElement>> | null = null;
export function loadStickerImages(): Promise<Record<StickerKind, HTMLImageElement>> {
  if (!cache) {
    cache = Promise.all(STICKER_KINDS.map((k) => preloadImage(stickerUrl(k)).then((img) => [k, img] as const))).then(
      (entries) => Object.fromEntries(entries) as Record<StickerKind, HTMLImageElement>,
    );
  }
  return cache;
}
