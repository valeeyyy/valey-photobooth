/**
 * Papers used for strip frames AND canvas backgrounds.
 * Everything is generated in code: seamless canvas tiles (used with
 * createPattern) or full-rect painters for gradients / edge details.
 */
import type { CSSProperties } from 'react';
import { ASSETS, cachedImage, preloadImage } from './assets';
import { makeCanvas, mulberry32 } from './util';

type Ctx = CanvasRenderingContext2D;
export type PaperCategory = 'Scenes' | 'Pixel' | 'Solid' | 'Patterns' | 'Aesthetic' | 'Seasonal';

export interface PaperDef {
  id: string;
  label: string;
  category: PaperCategory;
  /** Base colour (shadows, fallbacks). */
  color: string;
  /** Text colour for the date stamp on top of this paper. */
  ink: string;
  /** Busy papers get a small label behind the date stamp. */
  busy?: boolean;
  tile?: () => HTMLCanvasElement;
  paint?: (ctx: Ctx, x: number, y: number, w: number, h: number) => void;
  /** Pixel-art image paper: repeated tile or a cover-fit scene. */
  image?: { src: string; mode: 'tile' | 'cover'; scale?: number };
}

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------

function tile(w: number, h: number, bg: string, draw: (ctx: Ctx, w: number, h: number) => void) {
  return () => {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    draw(ctx, w, h);
    return c;
  };
}

/** Draw at all wrap offsets so motifs crossing the edge stay seamless. */
function wrap(w: number, h: number, fn: (dx: number, dy: number) => void) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(dx, dy);
}

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.45, y - s * 0.95, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.45, y - s * 0.95, x + s * 0.9, y - s * 0.25, x, y + s * 0.35);
  ctx.fill();
}

function star(ctx: Ctx, x: number, y: number, r: number, points = 5, inset = 0.45, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * inset;
    const a = rot + (i * Math.PI) / points;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function bow(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-s * 0.9, -s * 0.7, -s * 1.1, s * 0.5, 0, 0);
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(s * 0.9, -s * 0.7, s * 1.1, s * 0.5, 0, 0);
  ctx.fill();
  ctx.lineWidth = s * 0.14;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, s * 0.05);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.6, -s * 0.45, s * 0.95);
  ctx.moveTo(s * 0.08, s * 0.05);
  ctx.quadraticCurveTo(s * 0.3, s * 0.6, s * 0.45, s * 0.95);
  ctx.stroke();
  circle(ctx, 0, 0, s * 0.16);
  ctx.restore();
}

function snowflake(ctx: Ctx, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineWidth = Math.max(1.2, r / 7);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.25, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.25, -r * 0.78);
  }
  ctx.stroke();
  ctx.restore();
}

/** Diagonal stripes, period p, inside a tile of size s (multiple of p). */
function diagonal(ctx: Ctx, s: number, p: number, width: number, offset = 0) {
  for (let c = -2 * s; c < 2 * s; c += p) {
    const a = c + offset;
    ctx.beginPath();
    ctx.moveTo(a, 0);
    ctx.lineTo(a + width, 0);
    ctx.lineTo(a + width - s, s);
    ctx.lineTo(a - s, s);
    ctx.closePath();
    ctx.fill();
  }
}

function dots(bg: string, fg: string, s: number, r: number) {
  return tile(s, s, bg, (ctx) => {
    ctx.fillStyle = fg;
    circle(ctx, s / 4, s / 4, r);
    circle(ctx, (3 * s) / 4, (3 * s) / 4, r);
  });
}

function gingham(bg: string, band: string, s: number) {
  return tile(s, s, bg, (ctx) => {
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, s / 2, s);
    ctx.fillRect(0, 0, s, s / 2);
  });
}

function checker(a: string, b: string, s: number) {
  return tile(s, s, a, (ctx) => {
    ctx.fillStyle = b;
    ctx.fillRect(0, 0, s / 2, s / 2);
    ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
  });
}

function scatter(
  s: number,
  bg: string,
  seed: number,
  count: number,
  draw: (ctx: Ctx, x: number, y: number, r: () => number, i: number) => void,
) {
  return tile(s, s, bg, (ctx) => {
    const r = mulberry32(seed);
    // jittered grid so motifs don't clump
    const g = Math.ceil(Math.sqrt(count));
    const cell = s / g;
    for (let i = 0; i < g * g; i++) {
      const x = (i % g) * cell + cell / 2 + (r() - 0.5) * cell * 0.5 + ((Math.floor(i / g) % 2) * cell) / 2;
      const y = Math.floor(i / g) * cell + cell / 2 + (r() - 0.5) * cell * 0.4;
      // same seed per copy so wrapped copies are identical
      wrap(s, s, (dx, dy) => draw(ctx, x + dx, y + dy, mulberry32(seed * 31 + i), i));
    }
  });
}

function noise(ctx: Ctx, w: number, h: number, amt: number, seed: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const r = mulberry32(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amt;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function linear(ctx: Ctx, x: number, y: number, w: number, h: number, stops: string[], diagonalDir = true) {
  const g = diagonalDir ? ctx.createLinearGradient(x, y, x + w, y + h) : ctx.createLinearGradient(x, y, x, y + h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

// ---------------------------------------------------------------------------
// The library
// ---------------------------------------------------------------------------

const solid = (id: string, label: string, color: string, ink: string): PaperDef => ({
  id,
  label,
  category: 'Solid',
  color,
  ink,
});

const LIST: PaperDef[] = [
  // Solid / minimal
  solid('white', 'White', '#FFFFFF', '#6E5F57'),
  solid('cream', 'Cream', '#F6EFE4', '#6E5F57'),
  solid('black', 'Black', '#171414', '#E9E1DA'),
  solid('blush', 'Blush', '#F2D7D5', '#8E5A5B'),
  solid('baby-blue', 'Baby blue', '#D3E3F1', '#4D6680'),
  solid('butter', 'Butter', '#F7EBB0', '#7A6532'),
  solid('sage', 'Sage', '#CBD7C2', '#4E5E47'),
  solid('lavender', 'Lavender', '#DDD5EF', '#5E5280'),
  solid('mocha', 'Mocha', '#8A6B57', '#F4EEE8'),
  solid('cherry', 'Cherry', '#B3242F', '#FBEDEA'),

  // Patterns
  { id: 'dots-small', label: 'Tiny dots', category: 'Patterns', color: '#FBF5F0', ink: '#8E5A5B', tile: dots('#FBF5F0', '#D9A3A2', 28, 3) },
  { id: 'dots-big', label: 'Big dots', category: 'Patterns', color: '#FFFFFF', ink: '#3B2F2A', busy: true, tile: dots('#FFFFFF', '#1E1A19', 96, 13) },
  { id: 'gingham-pink', label: 'Pink check', category: 'Patterns', color: '#FBEFEF', ink: '#A86F70', busy: true, tile: gingham('#FFF8F7', 'rgba(232,160,165,.42)', 40) },
  { id: 'gingham-red', label: 'Picnic red', category: 'Patterns', color: '#F6E3E3', ink: '#9A2630', busy: true, tile: gingham('#FFFBF8', 'rgba(190,40,52,.45)', 40) },
  { id: 'gingham-blue', label: 'Picnic blue', category: 'Patterns', color: '#E7EEF7', ink: '#3E5D85', busy: true, tile: gingham('#FBFCFF', 'rgba(90,130,190,.4)', 40) },
  {
    id: 'stripes-thin',
    label: 'Thin stripes',
    category: 'Patterns',
    color: '#FBF5EF',
    ink: '#A86F70',
    tile: tile(18, 18, '#FBF5EF', (c) => {
      c.fillStyle = '#E3B9B6';
      c.fillRect(0, 0, 3, 18);
    }),
  },
  {
    id: 'stripes-candy',
    label: 'Candy stripes',
    category: 'Patterns',
    color: '#FFFFFF',
    ink: '#B3242F',
    busy: true,
    tile: tile(80, 80, '#FFFFFF', (c) => {
      c.fillStyle = '#D6404C';
      diagonal(c, 80, 40, 18);
    }),
  },
  {
    id: 'stripes-pastel',
    label: 'Pastel stripes',
    category: 'Patterns',
    color: '#F4E6EE',
    ink: '#6E5F57',
    busy: true,
    tile: tile(120, 10, '#F6D9DC', (c) => {
      ['#F6D9DC', '#F7EBB0', '#CBE3D3', '#D3E3F1', '#DDD5EF'].forEach((col, i) => {
        c.fillStyle = col;
        c.fillRect(i * 24, 0, 24, 10);
      });
    }),
  },
  { id: 'checker-pastel', label: 'Pastel check', category: 'Patterns', color: '#F8E9EC', ink: '#8E5A5B', busy: true, tile: checker('#FFF7F4', '#F2D0D4', 56) },
  { id: 'checker-bw', label: 'Checkerboard', category: 'Patterns', color: '#FFFFFF', ink: '#1E1A19', busy: true, tile: checker('#FFFFFF', '#1E1A19', 56) },
  {
    id: 'hearts',
    label: 'Hearts',
    category: 'Patterns',
    color: '#FBEDEE',
    ink: '#A86F70',
    tile: scatter(140, '#FBEDEE', 4, 9, (c, x, y, r, i) => {
      c.fillStyle = i % 3 === 0 ? '#E0868D' : '#EDB2B6';
      heart(c, x, y, 9 + r() * 4);
    }),
  },
  {
    id: 'cherries',
    label: 'Cherries',
    category: 'Patterns',
    color: '#FFF9F2',
    ink: '#9A2630',
    busy: true,
    tile: scatter(150, '#FFF9F2', 7, 4, (c, x, y) => {
      c.strokeStyle = '#4F7A3C';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 7, y + 6);
      c.quadraticCurveTo(x - 4, y - 12, x + 4, y - 16);
      c.moveTo(x + 8, y + 7);
      c.quadraticCurveTo(x + 6, y - 6, x + 4, y - 16);
      c.stroke();
      c.fillStyle = '#6E9A45';
      c.beginPath();
      c.ellipse(x + 10, y - 17, 7, 3.5, -0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#C8202F';
      circle(c, x - 7, y + 9, 7);
      circle(c, x + 8, y + 10, 7);
      c.fillStyle = 'rgba(255,255,255,.6)';
      circle(c, x - 9, y + 7, 1.8);
      circle(c, x + 6, y + 8, 1.8);
    }),
  },
  {
    id: 'stars-tiny',
    label: 'Tiny stars',
    category: 'Patterns',
    color: '#FBF6EE',
    ink: '#8B7348',
    tile: scatter(120, '#FBF6EE', 9, 9, (c, x, y, r) => {
      c.fillStyle = '#D8C3A0';
      star(c, x, y, 4 + r() * 3);
    }),
  },
  {
    id: 'floral',
    label: 'Ditsy floral',
    category: 'Patterns',
    color: '#DCE5D3',
    ink: '#4E5E47',
    busy: true,
    tile: scatter(130, '#DCE5D3', 12, 9, (c, x, y, r) => {
      const petal = ['#FFFFFF', '#F6D3D6', '#F7EBB0'][Math.floor(r() * 3)];
      const s = 4 + r() * 2.5;
      c.fillStyle = petal;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        circle(c, x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.75);
      }
      c.fillStyle = '#E3B04B';
      circle(c, x, y, s * 0.55);
    }),
  },
  {
    id: 'bows',
    label: 'Ribbons',
    category: 'Patterns',
    color: '#FFF6F6',
    ink: '#A86F70',
    tile: scatter(140, '#FFF6F6', 5, 4, (c, x, y) => bow(c, x, y, 14, '#E3A3A8')),
  },
  {
    id: 'leopard',
    label: 'Leopard',
    category: 'Patterns',
    color: '#D9B98C',
    ink: '#3B2A1E',
    busy: true,
    tile: scatter(160, '#DDBE90', 21, 16, (c, x, y, r) => {
      const s = 7 + r() * 5;
      c.fillStyle = '#B9874F';
      c.beginPath();
      c.ellipse(x, y, s, s * 0.8, r() * 3, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#2E2119';
      c.lineWidth = 3;
      c.lineCap = 'round';
      const segs = 3;
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2 + r() * 0.5;
        c.beginPath();
        c.arc(x, y, s * 1.15, a0, a0 + 1.3 + r() * 0.4);
        c.stroke();
      }
    }),
  },
  {
    id: 'cow',
    label: 'Cow print',
    category: 'Patterns',
    color: '#FFFFFF',
    ink: '#1E1A19',
    busy: true,
    tile: scatter(220, '#FFFFFF', 33, 4, (c, x, y, r) => {
      c.fillStyle = '#1E1A19';
      c.beginPath();
      const k = 9;
      for (let i = 0; i <= k; i++) {
        const a = (i / k) * Math.PI * 2;
        const rad = 18 + r() * 20;
        const px = x + Math.cos(a) * rad;
        const py = y + Math.sin(a) * rad * 0.8;
        if (i === 0) c.moveTo(px, py);
        else c.quadraticCurveTo(x + Math.cos(a - 0.3) * (rad + 8), y + Math.sin(a - 0.3) * (rad + 8) * 0.8, px, py);
      }
      c.closePath();
      c.fill();
    }),
  },
  {
    id: 'plaid',
    label: 'Plaid',
    category: 'Patterns',
    color: '#E9DCCB',
    ink: '#5B4636',
    busy: true,
    tile: tile(120, 120, '#EFE4D6', (c) => {
      const bands: [number, number, string][] = [
        [0, 30, 'rgba(139,107,87,.35)'],
        [46, 6, 'rgba(201,139,139,.5)'],
        [70, 18, 'rgba(139,107,87,.25)'],
        [100, 2, 'rgba(59,47,42,.35)'],
      ];
      for (const [p, w, col] of bands) {
        c.fillStyle = col;
        c.fillRect(p, 0, w, 120);
        c.fillRect(0, p, 120, w);
      }
    }),
  },
  {
    id: 'wavy',
    label: 'Wavy lines',
    category: 'Patterns',
    color: '#FBF4EE',
    ink: '#A86F70',
    tile: tile(80, 28, '#FBF4EE', (c, w, h) => {
      c.strokeStyle = '#E2B3AF';
      c.lineWidth = 3;
      c.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const y = h / 2 + Math.sin((x / w) * Math.PI * 2) * 6;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }),
  },
  {
    id: 'grid',
    label: 'Grid paper',
    category: 'Patterns',
    color: '#FFFFFF',
    ink: '#5B7293',
    tile: tile(100, 100, '#FFFFFF', (c) => {
      c.fillStyle = 'rgba(120,150,190,.22)';
      for (let i = 0; i < 100; i += 20) {
        c.fillRect(i, 0, 1, 100);
        c.fillRect(0, i, 100, 1);
      }
      c.fillStyle = 'rgba(120,150,190,.38)';
      c.fillRect(0, 0, 1.5, 100);
      c.fillRect(0, 0, 100, 1.5);
    }),
  },
  {
    id: 'lace',
    label: 'Lace',
    category: 'Patterns',
    color: '#FFFDF9',
    ink: '#8C7B72',
    paint: (c, x, y, w, h) => {
      c.fillStyle = '#FFFDF9';
      c.fillRect(x, y, w, h);
      // eyelet border
      const s = 22;
      const inset = 14;
      c.save();
      c.strokeStyle = 'rgba(160,140,130,.45)';
      c.lineWidth = 1.2;
      const eyelet = (px: number, py: number) => {
        c.beginPath();
        c.arc(px, py, 4, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(px, py, 9, 0, Math.PI * 2);
        c.stroke();
      };
      for (let t = s / 2; t < w; t += s) {
        eyelet(x + t, y + inset);
        eyelet(x + t, y + h - inset);
      }
      for (let t = s / 2; t < h; t += s) {
        eyelet(x + inset, y + t);
        eyelet(x + w - inset, y + t);
      }
      c.restore();
    },
  },

  // Aesthetic
  {
    id: 'coquette',
    label: 'Coquette',
    category: 'Aesthetic',
    color: '#F6DADB',
    ink: '#8E5A5B',
    busy: true,
    tile: scatter(150, '#F7DFE0', 3, 4, (c, x, y, _r, i) => {
      if (i % 2 === 0) bow(c, x, y, 15, '#FFFFFF');
      else {
        for (let k = 0; k < 3; k++) {
          const g = c.createRadialGradient(x - 2 + k * 9, y - 2, 0.5, x + k * 9, y, 5);
          g.addColorStop(0, '#FFFFFF');
          g.addColorStop(1, '#E6D8D2');
          c.fillStyle = g;
          circle(c, x + k * 9 - 9, y, 4.5);
        }
      }
    }),
  },
  {
    id: 'y2k',
    label: 'Y2K chrome',
    category: 'Aesthetic',
    color: '#D8DAE3',
    ink: '#4B4D63',
    paint: (c, x, y, w, h) => {
      linear(c, x, y, w, h, ['#EEF0F6', '#B9BED0', '#FBFBFF', '#A7AFC6', '#E7DDF6', '#C9CDE0']);
      const r = mulberry32(99);
      const n = Math.round((w * h) / 2600);
      c.fillStyle = 'rgba(255,255,255,.95)';
      for (let i = 0; i < n; i++) {
        const px = x + r() * w;
        const py = y + r() * h;
        const s = 1 + r() * 3.5;
        star(c, px, py, s, 4, 0.18, 0);
      }
    },
  },
  {
    id: 'film',
    label: 'Film negative',
    category: 'Aesthetic',
    color: '#161313',
    ink: '#E3A85C',
    paint: (c, x, y, w, h) => {
      c.fillStyle = '#161313';
      c.fillRect(x, y, w, h);
      c.fillStyle = '#F4EEE8';
      const vertical = h >= w;
      const len = vertical ? h : w;
      const step = 30;
      for (let t = 12; t < len - 12; t += step) {
        if (vertical) {
          c.fillRect(x + 12, y + t, 13, 17);
          c.fillRect(x + w - 25, y + t, 13, 17);
        } else {
          c.fillRect(x + t, y + 12, 17, 13);
          c.fillRect(x + t, y + h - 25, 17, 13);
        }
      }
    },
  },
  {
    id: 'polaroid',
    label: 'Polaroid',
    category: 'Aesthetic',
    color: '#FCFBF7',
    ink: '#6E5F57',
    paint: (c, x, y, w, h) => linear(c, x, y, w, h, ['#FFFFFF', '#FAF8F2', '#F4F1EA'], false),
  },
  {
    id: 'kraft',
    label: 'Vintage kraft',
    category: 'Aesthetic',
    color: '#BF9A70',
    ink: '#4A3220',
    tile: tile(200, 200, '#C29D73', (c, w, h) => noise(c, w, h, 22, 3)),
  },
  {
    id: 'newspaper',
    label: 'Newspaper',
    category: 'Aesthetic',
    color: '#ECE8DF',
    ink: '#2E2A26',
    busy: true,
    tile: tile(180, 180, '#EDE9E0', (c, w, h) => {
      noise(c, w, h, 10, 8);
      const r = mulberry32(17);
      c.fillStyle = 'rgba(46,42,38,.32)';
      for (let col = 0; col < 3; col++) {
        for (let row = 6; row < h; row += 7) {
          const x0 = col * 60 + 4;
          const len = row % 49 === 6 ? 30 : 44 + r() * 8;
          c.fillRect(x0, row, len, 2.4);
        }
      }
      c.fillStyle = 'rgba(46,42,38,.5)';
      c.fillRect(64, 60, 52, 6);
    }),
  },
  {
    id: 'pastel-gradient',
    label: 'Pastel haze',
    category: 'Aesthetic',
    color: '#EBDDF0',
    ink: '#6B5A80',
    paint: (c, x, y, w, h) => linear(c, x, y, w, h, ['#F8D9E2', '#E6DBF6', '#D5E7F6']),
  },
  {
    id: 'sky',
    label: 'Sky',
    category: 'Aesthetic',
    color: '#CFE3F5',
    ink: '#4D6680',
    paint: (c, x, y, w, h) => {
      linear(c, x, y, w, h, ['#B9D6F2', '#DCEBF8', '#F3F8FD'], false);
      const r = mulberry32(5);
      const n = Math.max(3, Math.round((w * h) / 90000));
      c.fillStyle = 'rgba(255,255,255,.92)';
      for (let i = 0; i < n; i++) {
        const cx = x + r() * w;
        const cy = y + r() * h;
        const s = Math.min(w, h) * (0.05 + r() * 0.05);
        circle(c, cx, cy, s);
        circle(c, cx + s * 0.9, cy + s * 0.2, s * 0.8);
        circle(c, cx - s * 0.9, cy + s * 0.25, s * 0.7);
        circle(c, cx + s * 0.2, cy + s * 0.45, s * 0.8);
      }
    },
  },
  {
    id: 'strawberry',
    label: 'Strawberry',
    category: 'Aesthetic',
    color: '#FCE6E6',
    ink: '#B3242F',
    busy: true,
    tile: scatter(140, '#FDEBEA', 14, 4, (c, x, y) => {
      c.fillStyle = '#E2404B';
      c.beginPath();
      c.moveTo(x, y + 14);
      c.bezierCurveTo(x - 16, y + 2, x - 12, y - 10, x, y - 8);
      c.bezierCurveTo(x + 12, y - 10, x + 16, y + 2, x, y + 14);
      c.fill();
      c.fillStyle = '#FFE9A8';
      for (const [dx, dy] of [
        [-5, -2],
        [3, -3],
        [-2, 4],
        [5, 3],
        [0, 9],
      ])
        circle(c, x + dx, y + dy, 1.1);
      c.fillStyle = '#5E8A38';
      star(c, x, y - 9, 6, 5, 0.4);
    }),
  },
  {
    id: 'cute',
    label: 'Cloud smile',
    category: 'Aesthetic',
    color: '#DCEAF6',
    ink: '#4D6680',
    tile: scatter(150, '#DDEBF7', 25, 4, (c, x, y, _r, i) => {
      if (i % 2 === 0) {
        c.fillStyle = '#FFFFFF';
        circle(c, x - 8, y + 2, 8);
        circle(c, x + 2, y - 3, 10);
        circle(c, x + 11, y + 3, 7);
        c.fillRect(x - 8, y + 2, 19, 8);
        c.fillStyle = '#4D6680';
        circle(c, x - 2, y + 1, 1.3);
        circle(c, x + 5, y + 1, 1.3);
        c.strokeStyle = '#4D6680';
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(x + 1.5, y + 3, 2.5, 0.2, Math.PI - 0.2);
        c.stroke();
      } else {
        c.fillStyle = '#F7EBB0';
        star(c, x, y, 6, 4, 0.35, 0);
      }
    }),
  },

  // Seasonal
  {
    id: 'xmas-gingham',
    label: 'Christmas check',
    category: 'Seasonal',
    color: '#F2E2DA',
    ink: '#8E1B2C',
    busy: true,
    tile: tile(48, 48, '#FFFAF4', (c) => {
      c.fillStyle = 'rgba(178,28,44,.5)';
      c.fillRect(0, 0, 24, 48);
      c.fillStyle = 'rgba(31,90,55,.45)';
      c.fillRect(0, 0, 48, 24);
    }),
  },
  {
    id: 'snowflakes',
    label: 'Snowflakes',
    category: 'Seasonal',
    color: '#24402D',
    ink: '#F4EEE8',
    tile: scatter(180, '#24402D', 11, 4, (c, x, y, r) => {
      c.strokeStyle = 'rgba(255,255,255,.85)';
      snowflake(c, x, y, 12 + r() * 8, r() * Math.PI);
    }),
  },
  {
    id: 'candy-cane',
    label: 'Candy cane',
    category: 'Seasonal',
    color: '#F6E4E4',
    ink: '#B3242F',
    busy: true,
    tile: tile(96, 96, '#FBF6EE', (c) => {
      c.fillStyle = '#C21F32';
      diagonal(c, 96, 48, 20);
      c.fillStyle = '#2E5A3F';
      diagonal(c, 96, 48, 3, 34);
    }),
  },
  {
    id: 'winter',
    label: 'Winter',
    category: 'Seasonal',
    color: '#DFEAF2',
    ink: '#4D6680',
    paint: (c, x, y, w, h) => {
      linear(c, x, y, w, h, ['#EEF4F9', '#D6E5F1', '#C5D9EA'], false);
      const r = mulberry32(42);
      const n = Math.round((w * h) / 1500);
      c.fillStyle = 'rgba(255,255,255,.9)';
      for (let i = 0; i < n; i++) circle(c, x + r() * w, y + r() * h, 0.8 + r() * 2.4);
    },
  },
  {
    id: 'valentine',
    label: 'Valentine',
    category: 'Seasonal',
    color: '#C9303D',
    ink: '#FFF1F1',
    tile: scatter(120, '#C9303D', 8, 4, (c, x, y, r) => {
      c.fillStyle = r() > 0.5 ? '#F7C6CB' : '#FFFFFF';
      heart(c, x, y, 10 + r() * 5);
    }),
  },
];

// Pixel-art papers made from the provided assets
LIST.unshift(
  {
    id: 'pixel-gingham',
    label: 'Pixel gingham',
    category: 'Pixel',
    color: '#FDD1E5',
    ink: '#9A3E67',
    busy: true,
    image: { src: ASSETS.gingham, mode: 'tile', scale: 0.5 },
  },
);

// Illustrated scenes (the page backgrounds)
LIST.unshift(
  {
    id: 'scene-street',
    label: 'Pink street',
    category: 'Scenes',
    color: '#F9D3E0',
    ink: '#9A3E67',
    busy: true,
    image: { src: ASSETS.scenes.default.tall, mode: 'cover' },
  },
  {
    id: 'scene-christmas',
    label: 'Christmas',
    category: 'Scenes',
    color: '#E6DDF2',
    ink: '#9A3E67',
    busy: true,
    image: { src: ASSETS.scenes.christmas.tall, mode: 'cover' },
  },
  {
    id: 'scene-valentine',
    label: 'Rose garden',
    category: 'Scenes',
    color: '#FAD9DC',
    ink: '#9A3E67',
    busy: true,
    image: { src: ASSETS.scenes.valentine.tall, mode: 'cover' },
  },
);

export const PAPERS: Record<string, PaperDef> = Object.fromEntries(LIST.map((p) => [p.id, p]));
export const PAPER_LIST = LIST;
export const CATEGORIES: PaperCategory[] = ['Scenes', 'Pixel', 'Solid', 'Patterns', 'Aesthetic', 'Seasonal'];
export type PaperId = string;

const tileCache = new Map<string, HTMLCanvasElement>();
function getTile(def: PaperDef): HTMLCanvasElement | null {
  if (!def.tile) return null;
  let t = tileCache.get(def.id);
  if (!t) {
    t = def.tile();
    tileCache.set(def.id, t);
  }
  return t;
}

export function paperDef(id: string): PaperDef {
  return PAPERS[id] ?? PAPERS.white;
}

/** Fill a rectangle (in the current transform) with the given paper. */
export function fillPaper(ctx: Ctx, id: string, x: number, y: number, w: number, h: number): void {
  const def = paperDef(id);
  if (def.image) {
    fillImagePaper(ctx, def, x, y, w, h);
    return;
  }
  if (def.paint) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    def.paint(ctx, x, y, w, h);
    ctx.restore();
    return;
  }
  const t = getTile(def);
  const pat = t ? ctx.createPattern(t, 'repeat') : null;
  ctx.fillStyle = pat ?? def.color;
  ctx.fillRect(x, y, w, h);
}

function fillImagePaper(ctx: Ctx, def: PaperDef, x: number, y: number, w: number, h: number) {
  const spec = def.image!;
  const img = cachedImage(spec.src);
  ctx.save();
  ctx.fillStyle = def.color;
  ctx.fillRect(x, y, w, h);
  if (!img) {
    void preloadImage(spec.src).catch(() => undefined);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  if (spec.mode === 'tile') {
    const pat = ctx.createPattern(img, 'repeat');
    if (pat) {
      const sc = spec.scale ?? 1;
      pat.setTransform(new DOMMatrix([sc, 0, 0, sc, x, y]));
      ctx.fillStyle = pat;
      ctx.fillRect(x, y, w, h);
    }
  } else {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    ctx.imageSmoothingEnabled = s < 1;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh), dw, dh);
  }
  ctx.restore();
}

const swatchCache = new Map<string, string>();
/** CSS for small swatch thumbnails. */
export function paperSwatchStyle(id: string): CSSProperties {
  const def = paperDef(id);
  if (def.image) {
    return {
      backgroundColor: def.color,
      backgroundImage: `url(${def.image.src})`,
      backgroundSize: def.image.mode === 'tile' ? '64px' : 'cover',
      backgroundPosition: 'center bottom',
      imageRendering: 'pixelated',
    };
  }
  if (!def.tile && !def.paint) return { background: def.color };
  let url = swatchCache.get(id);
  if (!url) {
    const c = makeCanvas(160, 160);
    const ctx = c.getContext('2d')!;
    if (def.paint) fillPaper(ctx, id, 0, 0, 160, 160);
    else {
      ctx.scale(0.6, 0.6);
      fillPaper(ctx, id, 0, 0, 160 / 0.6, 160 / 0.6);
    }
    url = c.toDataURL();
    swatchCache.set(id, url);
  }
  return { backgroundColor: def.color, backgroundImage: `url(${url})`, backgroundSize: 'cover' };
}
