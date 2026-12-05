import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { getPlacement, outputSize, renderCanvas, type CanvasRenderOptions, type Format } from '../../lib/compose';
import { stickerAspect, stickerLabel, type Sticker } from '../../lib/stickers';
import { PxIcon } from '../ui';

interface Props {
  format: Format;
  opts: CanvasRenderOptions;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<Sticker>) => void;
  onDelete: (id: string) => void;
}

type Drag =
  | { mode: 'move'; id: string; px: number; py: number; ox: number; oy: number }
  | { mode: 'transform'; id: string; cx: number; cy: number; a0: number; d0: number; rot0: number; size0: number };

const MIN_SIZE = 50;
const MAX_SIZE = 1000;

/**
 * Live, high-DPI preview. It calls the same `renderCanvas()` as the export,
 * just with a device-pixel transform, so the preview always matches the PNG.
 * Also handles sticker drag / scale / rotate / delete (pointer + keyboard).
 */
export function PreviewCanvas({ format, opts, selectedId, onSelect, onChange, onDelete }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const drag = useRef<Drag | null>(null);

  const out = outputSize(format, opts.layout);
  const place = getPlacement(format, opts.layout);

  // Track the available area.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const aspect = out.w / out.h;
  const dispW = Math.max(1, Math.floor(Math.min(box.w, box.h * aspect)));
  const dispH = Math.max(1, Math.floor(dispW / aspect));
  const cssScale = dispW / out.w; // output px → CSS px

  // Draw (crisp on retina: backing store = CSS size × devicePixelRatio).
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || box.w === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const bw = Math.min(out.w, Math.round(dispW * dpr));
    const bh = Math.round(bw / aspect);
    if (c.width !== bw || c.height !== bh) {
      c.width = bw;
      c.height = bh;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const raf = requestAnimationFrame(() => {
      ctx.setTransform(bw / out.w, 0, 0, bh / out.h, 0, 0);
      ctx.imageSmoothingQuality = 'high';
      renderCanvas(ctx, format, opts);
    });
    return () => cancelAnimationFrame(raf);
  }, [format, opts, dispW, aspect, out.w, out.h, box.w]);

  // --- coordinate helpers -------------------------------------------------
  const toStrip = (clientX: number, clientY: number) => {
    const r = canvasRef.current!.getBoundingClientRect();
    const ox = ((clientX - r.left) / r.width) * out.w;
    const oy = ((clientY - r.top) / r.height) * out.h;
    return { x: (ox - place.x) / place.scale, y: (oy - place.y) / place.scale };
  };

  const hitTest = (x: number, y: number): Sticker | null => {
    for (let i = opts.stickers.length - 1; i >= 0; i--) {
      const s = opts.stickers[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const cos = Math.cos(-s.rotation);
      const sin = Math.sin(-s.rotation);
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      const h = s.size / stickerAspect(s, opts.stickerImages[s.kind]);
      if (Math.abs(rx) <= s.size / 2 && Math.abs(ry) <= h / 2) return s;
    }
    return null;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const p = toStrip(e.clientX, e.clientY);
    const hit = hitTest(p.x, p.y);
    if (!hit) {
      onSelect(null);
      return;
    }
    e.preventDefault();
    onSelect(hit.id);
    drag.current = { mode: 'move', id: hit.id, px: p.x, py: p.y, ox: hit.x, oy: hit.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHandleDown = (e: PointerEvent<HTMLButtonElement>, s: Sticker) => {
    e.stopPropagation();
    e.preventDefault();
    const r = canvasRef.current!.getBoundingClientRect();
    const cx = r.left + (place.x + s.x * place.scale) * cssScale;
    const cy = r.top + (place.y + s.y * place.scale) * cssScale;
    drag.current = {
      mode: 'transform',
      id: s.id,
      cx,
      cy,
      a0: Math.atan2(e.clientY - cy, e.clientX - cx),
      d0: Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy)),
      rot0: s.rotation,
      size0: s.size,
    };
    stageRef.current?.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.mode === 'move') {
      const p = toStrip(e.clientX, e.clientY);
      onChange(d.id, { x: d.ox + (p.x - d.px), y: d.oy + (p.y - d.py) });
    } else {
      const a = Math.atan2(e.clientY - d.cy, e.clientX - d.cx);
      const dist = Math.hypot(e.clientX - d.cx, e.clientY - d.cy);
      const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, d.size0 * (dist / d.d0)));
      onChange(d.id, { rotation: d.rot0 + (a - d.a0), size });
    }
  };

  const endDrag = () => {
    drag.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const s = opts.stickers.find((st) => st.id === selectedId);
    if (!s) return;
    const step = e.shiftKey ? 40 : 10;
    const map: Record<string, Partial<Sticker> | 'delete' | 'deselect'> = {
      ArrowLeft: { x: s.x - step },
      ArrowRight: { x: s.x + step },
      ArrowUp: { y: s.y - step },
      ArrowDown: { y: s.y + step },
      '+': { size: Math.min(MAX_SIZE, s.size * 1.1) },
      '=': { size: Math.min(MAX_SIZE, s.size * 1.1) },
      '-': { size: Math.max(MIN_SIZE, s.size / 1.1) },
      '[': { rotation: s.rotation - Math.PI / 36 },
      ']': { rotation: s.rotation + Math.PI / 36 },
      Delete: 'delete',
      Backspace: 'delete',
      Escape: 'deselect',
    };
    const action = map[e.key];
    if (!action) return;
    e.preventDefault();
    if (action === 'delete') onDelete(s.id);
    else if (action === 'deselect') onSelect(null);
    else onChange(s.id, action);
  };

  const sel = opts.stickers.find((s) => s.id === selectedId) ?? null;
  const selBox = sel
    ? {
        left: (place.x + sel.x * place.scale) * cssScale,
        top: (place.y + sel.y * place.scale) * cssScale,
        w: sel.size * place.scale * cssScale,
        h: (sel.size / stickerAspect(sel, opts.stickerImages[sel.kind])) * place.scale * cssScale,
      }
    : null;

  return (
    <div ref={boxRef} className="absolute inset-0 grid place-items-center">
      <div
        ref={stageRef}
        className={`relative outline-none ${format === 'strip' ? 'checkerboard rounded' : ''}`}
        style={{
          width: dispW,
          height: dispH,
          touchAction: opts.stickers.length ? 'none' : 'auto',
          cursor: sel ? 'move' : 'default',
        }}
        tabIndex={0}
        role="application"
        aria-roledescription="photo strip preview"
        aria-label={
          sel
            ? `${stickerLabel(sel.kind)} sticker selected. Arrows move, plus and minus resize, brackets rotate, Delete removes.`
            : 'Strip preview'
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          style={{ boxShadow: '0 0 0 3px #9A3E67, 6px 6px 0 3px rgba(154,62,103,.25)' }}
          aria-hidden="true"
        />
        {sel && selBox && (
          <div
            className="pointer-events-none absolute"
            style={{
              left: selBox.left,
              top: selBox.top,
              width: selBox.w,
              height: selBox.h,
              transform: `translate(-50%, -50%) rotate(${sel.rotation}rad)`,
            }}
          >
            <div className="absolute -inset-1 border-2 border-dashed border-[#9A3E67] shadow-[0_0_0_2px_rgba(255,255,255,.8)]" />
            <button
              type="button"
              aria-label="Delete sticker"
              className="pointer-events-auto absolute -right-4 -top-4 grid h-8 w-8 place-items-center"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onDelete(sel.id)}
              data-sfx="none"
              style={{ transform: `rotate(${-sel.rotation}rad)` }}
            >
              <PxIcon name="close" size={22} className="drop-shadow-[1px_1px_0_#fff]" />
            </button>
            <button
              type="button"
              aria-label="Drag to resize and rotate sticker"
              className="pointer-events-auto absolute -bottom-4 -right-4 grid h-8 w-8 cursor-nwse-resize place-items-center"
              style={{ touchAction: 'none', transform: `rotate(${-sel.rotation}rad)` }}
              onPointerDown={(e) => onHandleDown(e, sel)}
              data-sfx="none"
            >
              <PxIcon name="sparkle" size={24} className="drop-shadow-[1px_1px_0_#fff]" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
