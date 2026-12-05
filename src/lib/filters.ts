/**
 * Photo filters implemented with direct pixel manipulation (works in every
 * browser, including Safari which ignores `ctx.filter`), plus canvas overlay
 * layers for light leaks, glow and the digicam date stamp.
 *
 * Every filter is a declarative recipe; `applyFilter` runs it at a given
 * intensity (0–1) by blending the processed pixels with the original.
 */
import { clamp, digicamStamp, makeCanvas, mulberry32 } from './util';

type RGB = [number, number, number];

export type FilterId =
  | 'original'
  | 'bw'
  | 'noir'
  | 'digicam'
  | 'flash'
  | 'portra'
  | 'polaroid'
  | 'sepia'
  | 'matte'
  | 'winter'
  | 'xmas'
  | 'grainy'
  | 'leak'
  | 'duotone'
  | 'lomo';

export interface FilterDef {
  id: FilterId;
  name: string;
  /** Multiplicative exposure (1 = none). */
  exposure?: number;
  /** Gamma (>1 darker mids, <1 brighter mids). */
  gamma?: number;
  contrast?: number;
  saturation?: number;
  sepia?: number;
  mult?: RGB;
  add?: RGB;
  shadowTint?: RGB;
  highlightTint?: RGB;
  /** Lifted blacks (0–255). */
  fade?: number;
  /** Rolled-off whites (0–255). */
  cap?: number;
  duotone?: [RGB, RGB];
  grain?: number;
  vignette?: number;
  /** Harsh on-camera flash hotspot strength. */
  flash?: number;
  sharpen?: number;
  leak?: boolean;
  glow?: boolean;
  dateStamp?: boolean;
}

export const FILTERS: FilterDef[] = [
  { id: 'original', name: 'Original' },
  { id: 'bw', name: 'B&W', saturation: 0, contrast: 1.45, exposure: 1.04, gamma: 1.05 },
  { id: 'noir', name: 'Soft Noir', saturation: 0, contrast: 1.08, gamma: 1.12, fade: 26, cap: 238, vignette: 0.45, grain: 10 },
  {
    id: 'digicam',
    name: 'Digicam',
    exposure: 1.14,
    gamma: 0.94,
    contrast: 1.08,
    saturation: 1.08,
    mult: [0.95, 1.0, 1.08],
    add: [0, 2, 8],
    sharpen: 0.7,
    vignette: 0.22,
    grain: 4,
    dateStamp: true,
  },
  {
    id: 'flash',
    name: 'Vintage Flash',
    flash: 0.75,
    vignette: 0.75,
    exposure: 1.06,
    contrast: 1.22,
    saturation: 1.05,
    mult: [1.08, 1.0, 0.9],
    grain: 6,
  },
  {
    id: 'portra',
    name: 'Portra',
    mult: [1.06, 1.0, 0.9],
    gamma: 0.96,
    contrast: 0.94,
    saturation: 0.92,
    fade: 22,
    shadowTint: [6, 0, -6],
    highlightTint: [10, 4, -8],
    grain: 7,
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    contrast: 0.84,
    saturation: 0.86,
    fade: 30,
    cap: 242,
    shadowTint: [-6, 12, 6],
    highlightTint: [10, 6, -6],
    vignette: 0.22,
  },
  { id: 'sepia', name: 'Sepia', sepia: 1, contrast: 1.05, fade: 14, vignette: 0.3, grain: 6 },
  { id: 'matte', name: 'Faded', fade: 46, cap: 232, contrast: 0.88, saturation: 0.82 },
  {
    id: 'winter',
    name: 'Cool Winter',
    mult: [0.9, 1.0, 1.13],
    exposure: 1.08,
    saturation: 0.78,
    fade: 18,
    highlightTint: [0, 6, 16],
  },
  {
    id: 'xmas',
    name: 'Warm Christmas',
    mult: [1.12, 1.02, 0.85],
    exposure: 1.05,
    saturation: 1.08,
    highlightTint: [18, 9, -6],
    vignette: 0.28,
    glow: true,
  },
  { id: 'grainy', name: 'Grainy Film', grain: 46, contrast: 1.12, saturation: 0.85, fade: 12, vignette: 0.2 },
  { id: 'leak', name: 'Light Leak', mult: [1.05, 1.0, 0.94], fade: 10, contrast: 1.02, leak: true },
  { id: 'duotone', name: 'Duotone', contrast: 1.12, duotone: [[94, 15, 28], [247, 236, 220]] },
  { id: 'lomo', name: 'Lomo', saturation: 1.45, contrast: 1.32, vignette: 0.9, mult: [1.03, 1.0, 0.95], gamma: 1.04 },
];

export const FILTER_MAP: Record<FilterId, FilterDef> = Object.fromEntries(
  FILTERS.map((f) => [f.id, f]),
) as Record<FilterId, FilterDef>;

function smoothstep(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** 3×3 unsharp kernel applied from `src` into `dst`. */
function sharpen(dst: Uint8ClampedArray, src: Uint8ClampedArray, w: number, h: number, amount: number) {
  const a = amount;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v =
          src[i + c] * (1 + 4 * a) -
          a * (src[i + c - 4] + src[i + c + 4] + src[i + c - w * 4] + src[i + c + w * 4]);
        dst[i + c] = v;
      }
    }
  }
}

/**
 * Render `src` at w×h with the given filter. Returns a new canvas.
 * `seed` keeps grain deterministic so preview and export match exactly.
 */
export function applyFilter(
  src: CanvasImageSource,
  w: number,
  h: number,
  filter: FilterDef,
  intensity: number,
  seed = 1,
  date = new Date(),
): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);

  const t = clamp(intensity);
  if (filter.id === 'original' || t === 0) return c;

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const orig = new Uint8ClampedArray(d);
  if (filter.sharpen) sharpen(d, orig, w, h, filter.sharpen);

  // Per-channel tone curve (exposure → gamma → contrast) as a lookup table.
  const exposure = filter.exposure ?? 1;
  const gamma = filter.gamma ?? 1;
  const contrast = filter.contrast ?? 1;
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let v = (i / 255) * exposure;
    v = Math.pow(Math.max(0, v), gamma);
    v = (v - 0.5) * contrast + 0.5;
    lut[i] = v * 255;
  }

  const sat = filter.saturation ?? 1;
  const sepia = filter.sepia ?? 0;
  const mult = filter.mult;
  const add = filter.add;
  const st = filter.shadowTint;
  const ht = filter.highlightTint;
  const lo = filter.fade ?? 0;
  const hi = filter.cap ?? 255;
  const tone = lo !== 0 || hi !== 255;
  const duo = filter.duotone;
  const vig = filter.vignette ?? 0;
  const flash = filter.flash ?? 0;
  const grain = filter.grain ?? 0;
  const rand = mulberry32(seed);
  const cx = w / 2;
  const cy = h / 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = lut[d[i]];
      let g = lut[d[i + 1]];
      let b = lut[d[i + 2]];

      if (sat !== 1) {
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        r = l + (r - l) * sat;
        g = l + (g - l) * sat;
        b = l + (b - l) * sat;
      }
      if (sepia) {
        const sr = r * 0.393 + g * 0.769 + b * 0.189;
        const sg = r * 0.349 + g * 0.686 + b * 0.168;
        const sb = r * 0.272 + g * 0.534 + b * 0.131;
        r += (sr - r) * sepia;
        g += (sg - g) * sepia;
        b += (sb - b) * sepia;
      }
      if (mult) {
        r *= mult[0];
        g *= mult[1];
        b *= mult[2];
      }
      if (add) {
        r += add[0];
        g += add[1];
        b += add[2];
      }
      if (st || ht) {
        const l = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255);
        const sw = (1 - l) * (1 - l);
        const hw = l * l;
        if (st) {
          r += st[0] * sw;
          g += st[1] * sw;
          b += st[2] * sw;
        }
        if (ht) {
          r += ht[0] * hw;
          g += ht[1] * hw;
          b += ht[2] * hw;
        }
      }
      if (duo) {
        const l = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255);
        r = duo[0][0] + (duo[1][0] - duo[0][0]) * l;
        g = duo[0][1] + (duo[1][1] - duo[0][1]) * l;
        b = duo[0][2] + (duo[1][2] - duo[0][2]) * l;
      }
      if (tone) {
        const k = (hi - lo) / 255;
        r = lo + clamp(r, 0, 255) * k;
        g = lo + clamp(g, 0, 255) * k;
        b = lo + clamp(b, 0, 255) * k;
      }
      if (vig || flash) {
        const dx = (x - cx) / cx;
        const dy = (y - cy) / cy;
        const dist = Math.sqrt(dx * dx + dy * dy) / Math.SQRT2;
        let f = 1;
        if (flash) {
          const hot = Math.max(0, 1 - dist * 1.7);
          f *= 1 + flash * hot * hot;
        }
        if (vig) f *= 1 - vig * smoothstep(0.32, 1.05, dist);
        r *= f;
        g *= f;
        b *= f;
      }
      if (grain) {
        const n = (rand() - 0.5) * grain * 2;
        r += n;
        g += n;
        b += n;
      }

      // Blend with the original by intensity (Uint8ClampedArray clamps/rounds).
      d[i] = orig[i] + (r - orig[i]) * t;
      d[i + 1] = orig[i + 1] + (g - orig[i + 1]) * t;
      d[i + 2] = orig[i + 2] + (b - orig[i + 2]) * t;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Overlay layers
  if (filter.leak) {
    ctx.save();
    ctx.globalAlpha = t;
    ctx.globalCompositeOperation = 'screen';
    let g = ctx.createRadialGradient(w * 0.02, h * 0.25, 0, w * 0.02, h * 0.25, w * 0.7);
    g.addColorStop(0, 'rgba(255,70,30,.9)');
    g.addColorStop(0.35, 'rgba(255,110,40,.45)');
    g.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    g = ctx.createRadialGradient(w * 0.98, h * 0.95, 0, w * 0.98, h * 0.95, w * 0.5);
    g.addColorStop(0, 'rgba(255,180,70,.75)');
    g.addColorStop(1, 'rgba(255,180,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    g = ctx.createLinearGradient(0, 0, w * 0.3, 0);
    g.addColorStop(0, 'rgba(255,40,60,.55)');
    g.addColorStop(1, 'rgba(255,40,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (filter.glow) {
    ctx.save();
    ctx.globalAlpha = t;
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(w * 0.5, h * 0.2, 0, w * 0.5, h * 0.2, w * 0.75);
    g.addColorStop(0, 'rgba(255,205,120,.38)');
    g.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  if (filter.dateStamp) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, t);
    const size = Math.round(h * 0.1);
    ctx.font = `${size}px "VT323", "Courier New", monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(255,110,0,.9)';
    ctx.shadowBlur = h * 0.02;
    ctx.fillStyle = '#FF9A2E';
    ctx.fillText(digicamStamp(date), w * 0.95, h * 0.93);
    ctx.restore();
  }
  return c;
}
