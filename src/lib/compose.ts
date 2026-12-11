/**
 * Canvas composition. `renderStrip()` and `renderCanvas()` are the ONLY
 * drawing paths: the editor preview and the PNG export both call them, so
 * what you see is exactly what you download.
 *
 * `renderCanvas` draws in output pixels (e.g. 1080×1350); `renderStrip`
 * draws in strip pixels (layout.w × layout.h). The preview adds a
 * devicePixelRatio transform on top.
 */
import type { StripLayout } from './layout';
import { fillPaper, paperDef, type PaperId } from './patterns';
import { stickerAspect, type Sticker, type StickerKind } from './stickers';
import { roundRectPath } from './util';

export type Format = 'strip' | 'portrait' | 'story';

export const FORMAT_INFO: Record<Format, { label: string; w?: number; h?: number }> = {
  strip: { label: 'Strip' },
  portrait: { label: '4:5', w: 1080, h: 1350 },
  story: { label: '9:16', w: 1080, h: 1920 },
};

export function outputSize(format: Format, layout: StripLayout) {
  const f = FORMAT_INFO[format];
  return f.w && f.h ? { w: f.w, h: f.h } : { w: layout.w, h: layout.h };
}

export interface Placement {
  w: number;
  h: number;
  x: number;
  y: number;
  scale: number;
}

/** Where the strip sits inside each output format. */
export function getPlacement(format: Format, layout: StripLayout): Placement {
  const { w, h } = outputSize(format, layout);
  if (format === 'strip') return { w, h, x: 0, y: 0, scale: 1 };
  const fit = format === 'portrait' ? 0.8 : 0.78;
  const scale = Math.min((w * fit) / layout.w, (h * (format === 'portrait' ? 0.86 : 0.8)) / layout.h);
  return { w, h, x: (w - layout.w * scale) / 2, y: (h - layout.h * scale) / 2, scale };
}

export type StampFont = 'rounded' | 'pixel' | 'serif' | 'mono' | 'typewriter' | 'script';

export const STAMP_FONTS: Record<StampFont, { label: string; css: string; size: number; spacing: number }> = {
  rounded: { label: 'Bricolage', css: '600 {s}px "Bricolage Grotesque", sans-serif', size: 26, spacing: 2 },
  pixel: { label: 'Pixel', css: '600 {s}px "Pixelify Sans", ui-monospace, monospace', size: 26, spacing: 3 },
  serif: { label: 'Serif', css: 'italic 400 {s}px "Cormorant Garamond", Georgia, serif', size: 30, spacing: 2 },
  mono: { label: 'Mono', css: '400 {s}px "DM Mono", ui-monospace, monospace', size: 20, spacing: 4 },
  typewriter: { label: 'Type', css: '400 {s}px "Special Elite", "Courier New", monospace', size: 22, spacing: 2 },
  script: { label: 'Script', css: '400 {s}px "Pinyon Script", cursive', size: 38, spacing: 0 },
};

export interface DateStamp {
  show: boolean;
  text: string;
  font: StampFont;
}

export type Background = { kind: 'paper'; id: PaperId } | { kind: 'image'; img: HTMLImageElement };

export interface StripRenderOptions {
  layout: StripLayout;
  /** Photos already filtered, at layout.photoW × layout.photoH. */
  photos: (CanvasImageSource | null)[];
  frame: PaperId;
  /** Photo corner radius in strip px (0 = sharp). */
  corner: number;
  stamp: DateStamp;
  stickers: Sticker[];
  stickerImages: Partial<Record<StickerKind, HTMLImageElement>>;
}

export interface CanvasRenderOptions extends StripRenderOptions {
  background: Background;
}

/** Canvas shadows ignore the transform; scale them so preview == export. */
function setShadow(ctx: CanvasRenderingContext2D, color: string, blur: number, offsetY: number) {
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b);
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * k;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = offsetY * k;
}

function drawStamp(ctx: CanvasRenderingContext2D, o: StripRenderOptions) {
  const text = o.stamp.text.trim();
  if (!o.stamp.show || !text) return;
  const { layout } = o;
  const def = paperDef(o.frame);
  const f = STAMP_FONTS[o.stamp.font];
  let size = f.size;
  const font = () => f.css.replace('{s}', String(size));
  ctx.save();
  ctx.font = font();
  const spaced = text;
  const ls = f.spacing;
  const measure = () => ctx.measureText(spaced).width + ls * (spaced.length - 1);
  while (size > 10 && measure() > layout.w * 0.7) {
    size -= 1;
    ctx.font = font();
  }
  const tw = measure();
  let ink = def.ink;

  if (def.busy) {
    // small paper label keeps the stamp readable on busy patterns
    const lw = tw + 40;
    const lh = size + 22;
    ctx.save();
    setShadow(ctx, 'rgba(59,47,42,.12)', 6, 1);
    ctx.fillStyle = '#FFFDFA';
    roundRectPath(ctx, (layout.w - lw) / 2, layout.dateY - lh / 2, lw, lh, lh / 2);
    ctx.fill();
    ctx.restore();
    ink = '#6E5F57';
  }

  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  // manual letter-spacing (works in every browser)
  let x = (layout.w - tw) / 2;
  for (const ch of spaced) {
    ctx.fillText(ch, x, layout.dateY);
    x += ctx.measureText(ch).width + ls;
  }
  ctx.restore();
}

export function drawSticker(ctx: CanvasRenderingContext2D, s: Sticker, img: HTMLImageElement | undefined) {
  if (!img) return;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rotation);
  const w = s.size;
  const h = s.size / stickerAspect(s, img);
  // pixel art: keep the pixels sharp when drawn larger than the source
  const m = ctx.getTransform();
  const scale = Math.hypot(m.a, m.b) * (w / img.naturalWidth);
  ctx.imageSmoothingEnabled = scale < 1;
  setShadow(ctx, 'rgba(107,39,71,.22)', 0, s.size * 0.025);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** Draws the strip in strip coordinates (0..layout.w × 0..layout.h). */
export function renderStrip(ctx: CanvasRenderingContext2D, o: StripRenderOptions): void {
  const { layout } = o;
  ctx.save();
  roundRectPath(ctx, 0, 0, layout.w, layout.h, 6);
  ctx.clip();
  fillPaper(ctx, o.frame, 0, 0, layout.w, layout.h);

  layout.slots.forEach((r, i) => {
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.w, r.h, o.corner);
    ctx.fillStyle = '#E9E1DA';
    ctx.fill();
    ctx.clip();
    const p = o.photos[i];
    if (p) ctx.drawImage(p, r.x, r.y, r.w, r.h);
    ctx.restore();
  });

  drawStamp(ctx, o);
  ctx.restore();

  // Stickers may overhang the strip edge on Portrait / Story canvases.
  for (const s of o.stickers) drawSticker(ctx, s, o.stickerImages[s.kind]);
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

/** Draws the full output composition in output pixel coordinates. */
export function renderCanvas(ctx: CanvasRenderingContext2D, format: Format, o: CanvasRenderOptions): void {
  const p = getPlacement(format, o.layout);
  ctx.save();
  ctx.clearRect(0, 0, p.w, p.h);

  if (format !== 'strip') {
    if (o.background.kind === 'image') drawCover(ctx, o.background.img, p.w, p.h);
    else fillPaper(ctx, o.background.id, 0, 0, p.w, p.h);

    // soft layered shadow under the strip
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(p.scale, p.scale);
    for (const [blur, oy, a] of [
      [6, 2, 0.12],
      [40, 22, 0.16],
    ] as const) {
      setShadow(ctx, `rgba(59,47,42,${a})`, blur / p.scale, oy / p.scale);
      ctx.fillStyle = paperDef(o.frame).color;
      roundRectPath(ctx, 0, 0, o.layout.w, o.layout.h, 6);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.translate(p.x, p.y);
  ctx.scale(p.scale, p.scale);
  renderStrip(ctx, o);
  ctx.restore();
}
