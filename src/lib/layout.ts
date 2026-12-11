/**
 * Strip geometry for every combination of cuts (1–4) × orientation.
 * All values are in strip pixels; the strip is rendered 1:1 for
 * "Strip only" exports and scaled into the Portrait / Story canvases.
 */

export type Orientation = 'portrait' | 'landscape';
export type Cuts = 1 | 2 | 3 | 4;

export interface LayoutConfig {
  cuts: Cuts;
  orientation: Orientation;
  /** 2×2 grid; only used for 4 cuts in landscape. */
  grid: boolean;
  /** Special layouts: a 3 × 3 grid of 4:3 photos (heart booth), two strips of 8 (duo). */
  shape?: 'grid3' | 'duo8';
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StripLayout {
  config: LayoutConfig;
  w: number;
  h: number;
  /** Photo aspect ratio (width / height); also used when capturing. */
  aspect: number;
  photoW: number;
  photoH: number;
  slots: Rect[];
  /** Vertical centre of the date stamp area. */
  dateY: number;
  pad: number;
  gap: number;
  bottom: number;
}

/** Side / top padding ≈ 7.3% of a 600px strip. */
export const PAD = 44;
/** Space between photos ≈ 4.5%. */
export const GAP = 27;
/** Taller bottom margin that holds the date stamp. */
export const BOTTOM = 132;

export const isGrid = (c: LayoutConfig) => c.grid && c.cuts === 4 && c.orientation === 'landscape';

export function computeLayout(config: LayoutConfig): StripLayout {
  const n = config.cuts;
  const slots: Rect[] = [];
  let w: number;
  let h: number;
  let pw: number;
  let ph: number;

  if (config.shape === 'duo8') {
    // two strips side by side, 4 wide photos each (you | your other half)
    pw = 480;
    ph = 240;
    const g = 18;
    const between = 40;
    w = PAD * 2 + pw * 2 + between;
    h = PAD + ph * 4 + g * 3 + BOTTOM;
    for (let i = 0; i < 8; i++) {
      const col = Math.floor(i / 4);
      slots.push({ x: PAD + col * (pw + between), y: PAD + (i % 4) * (ph + g), w: pw, h: ph });
    }
  } else if (config.shape === 'grid3') {
    // 3 × 3 of square photos (heart booth), touching, so the heart reads as one shape
    pw = 400;
    ph = 400;
    const g = 0;
    w = PAD * 2 + pw * 3 + g * 2;
    h = PAD + ph * 3 + g * 2 + BOTTOM;
    for (let i = 0; i < 9; i++) {
      slots.push({ x: PAD + (i % 3) * (pw + g), y: PAD + Math.floor(i / 3) * (ph + g), w: pw, h: ph });
    }
  } else if (isGrid(config)) {
    // 2 × 2 of square photos
    pw = ph = 400;
    w = PAD * 2 + pw * 2 + GAP;
    h = PAD + ph * 2 + GAP + BOTTOM;
    for (let i = 0; i < 4; i++) {
      slots.push({ x: PAD + (i % 2) * (pw + GAP), y: PAD + Math.floor(i / 2) * (ph + GAP), w: pw, h: ph });
    }
  } else if (config.orientation === 'portrait') {
    // Classic vertical strip of 4:3 landscape photos
    pw = 600 - PAD * 2;
    ph = Math.round((pw * 3) / 4);
    w = 600;
    h = PAD + n * ph + (n - 1) * GAP + BOTTOM;
    for (let i = 0; i < n; i++) slots.push({ x: PAD, y: PAD + i * (ph + GAP), w: pw, h: ph });
  } else {
    // Horizontal strip of 3:4 portrait photos side by side
    ph = 520;
    pw = 390;
    w = PAD * 2 + n * pw + (n - 1) * GAP;
    h = PAD + ph + BOTTOM;
    for (let i = 0; i < n; i++) slots.push({ x: PAD + i * (pw + GAP), y: PAD, w: pw, h: ph });
  }

  return {
    config,
    w,
    h,
    aspect: pw / ph,
    photoW: pw,
    photoH: ph,
    slots,
    dateY: h - BOTTOM / 2 - 4,
    pad: PAD,
    gap: GAP,
    bottom: BOTTOM,
  };
}

export const DEFAULT_LAYOUT: LayoutConfig = { cuts: 1, orientation: 'portrait', grid: false };

export const DUO_LAYOUT: LayoutConfig = { cuts: 4, orientation: 'portrait', grid: false, shape: 'duo8' };
export const HEART_LAYOUT: LayoutConfig = { cuts: 4, orientation: 'landscape', grid: false, shape: 'grid3' };
