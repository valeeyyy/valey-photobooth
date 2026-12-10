import { useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';

/** Tiny pixel sprites drawn from a character grid (crisp at any size). */
const PALETTE: Record<string, string> = {
  Y: '#FFD66B',
  O: '#E8A93A',
  G: '#4FAE6E',
  D: '#2E7A4E',
  R: '#E8466B',
  P: '#FFAFCC',
  B: '#8A5A3C',
  W: '#FFFFFF',
  C: '#CFE6FF',
  K: '#9A3E67',
};

const SPRITES = {
  tree: [
    '......Y......',
    '.....YOY.....',
    '......Y......',
    '.....DGD.....',
    '....DGRGD....',
    '...DGGGGGD...',
    '....DGGPD....',
    '...DGGGGGGD..',
    '..DGYGGGGGGD.',
    '...DGGGGRGD..',
    '..DGGRGGGGGD.',
    '.DGGGGGGPGGGD',
    'DGGPGGGGGGGGD',
    '.DDDDDDDDDDD.',
    '.....BBB.....',
    '.....BBB.....',
  ],
  flake: ['...W...', '.W.C.W.', '..WCW..', 'WCCWCCW', '..WCW..', '.W.C.W.', '...W...'],
  gift: [
    '..R...R..',
    '...R.R...',
    'KKKKRKKKK',
    'KPPPRPPPK',
    'KPPPRPPPK',
    'KRRRRRRRK',
    'KPPPRPPPK',
    'KPPPRPPPK',
    'KKKKKKKKK',
  ],
  cane: ['.WRW..', 'R....W', 'W....R', 'R.....', '.R....', '.W....', '.R....', '.W....', '.R....', '.W....'],
} as const;

export type SpriteName = keyof typeof SPRITES;

export function PixelSprite({ name, size = 4, className = '' }: { name: SpriteName; size?: number; className?: string }) {
  const rows = SPRITES[name];
  const w = rows[0].length;
  const h = rows.length;
  return (
    <svg
      width={w * size}
      height={h * size}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => (ch === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={PALETTE[ch]} />)),
      )}
    </svg>
  );
}

/** Soft pixel snowfall over the whole page. */
export function Snow({ density = 70 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    let raf = 0;
    const flakes = Array.from({ length: density }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 2 + Math.floor(Math.random() * 3),
      v: 0.02 + Math.random() * 0.04,
      p: Math.random() * Math.PI * 2,
    }));
    const resize = () => {
      c.width = innerWidth;
      c.height = innerHeight;
    };
    resize();
    addEventListener('resize', resize);
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, c.width, c.height);
      for (const f of flakes) {
        if (!reduced) {
          f.y += f.v * dt;
          f.p += dt;
          if (f.y > 1.02) {
            f.y = -0.02;
            f.x = Math.random();
          }
        }
        const x = Math.round(f.x * c.width + Math.sin(f.p) * 10);
        const y = Math.round(f.y * c.height);
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.fillRect(x, y, f.s, f.s);
        ctx.fillStyle = 'rgba(207,230,255,.7)';
        ctx.fillRect(x + f.s, y + f.s, 1, 1);
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
    };
  }, [density, reduced]);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[5]" aria-hidden="true" />;
}
