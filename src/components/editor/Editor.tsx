import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { STAMP_FONTS, type CanvasRenderOptions, type DateStamp, type Format } from '../../lib/compose';
import { downloadBlob, exportFilename, renderPng, shareBlob } from '../../lib/export';
import { applyFilter, FILTER_MAP, FILTERS, type FilterId } from '../../lib/filters';
import type { StripLayout } from '../../lib/layout';
import type { PaperId } from '../../lib/patterns';
import { loadStickerImages, type Sticker, type StickerKind } from '../../lib/stickers';
import { preloadUi } from '../../lib/assets';
import { sfx } from '../../lib/sound';
import { loadImage } from '../../lib/util';
import { LineIcons, Modal, PixelUi, PxIcon, Toast } from '../ui';
import { FilterPanel, FramePanel, LayoutPanel, StickerPanel } from './Controls';
import { PreviewCanvas } from './PreviewCanvas';

type Tab = 'layout' | 'frame' | 'filter' | 'stickers';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'layout', label: 'Layout', icon: '/assets/icons2/layout.png' },
  { id: 'frame', label: 'Frame', icon: '/assets/icons2/frame.png' },
  { id: 'filter', label: 'Filter', icon: '/assets/icons2/filter.png' },
  { id: 'stickers', label: 'Stickers', icon: '/assets/icons2/sticker.png' },
];

type Bg = { kind: 'paper'; id: PaperId } | { kind: 'image' };

interface Props {
  photos: string[];
  layout: StripLayout;
  stamp: DateStamp;
  onStamp: (s: DateStamp) => void;
  onStartOver: () => void;
  /** When set, the main button prints the strip out of the machine instead of downloading. */
  onPrint?: (out: { strip: string; final: Blob; format: Format }) => void;
  initialFrame?: PaperId;
  initialBackground?: PaperId;
  /** The illustrated frame around the edit panel: the original one, or the Christmas one. */
  panel?: 'default' | 'xmas';
}

/** Panel frame images and where their decorated top and bottom end (in image pixels). */
const PANELS = {
  default: { src: '/assets/ui2/panel.webp', w: 978, top: 260, bottom: 200, padTop: 150, padX: 56, padBottom: 56 },
  xmas: { src: '/assets/ui2/panel-xmas.webp', w: 905, top: 320, bottom: 240, padTop: 172, padX: 58, padBottom: 58 },
} as const;

let stickerSeq = 0;

/** The strip editor keeps its original pixel look. */
export function Editor(props: Props) {
  return (
    <PixelUi>
      <EditorInner {...props} />
    </PixelUi>
  );
}

function EditorInner({ photos, layout, stamp, onStamp, onStartOver, onPrint, initialFrame, initialBackground, panel = 'default' }: Props) {
  // the frame image scales with the panel's width, so its bow and corners keep their shape
  const panelRef = useRef<HTMLElement>(null);
  const [panelW, setPanelW] = useState(380);
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPanelW(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const P = PANELS[panel];
  const k = panelW / P.w;
  const [tab, setTab] = useState<Tab>('frame');
  const [format, setFormat] = useState<Format>('portrait');
  const [filterId, setFilterId] = useState<FilterId>('original');
  const [intensity, setIntensity] = useState(100);
  const deferredIntensity = useDeferredValue(intensity);
  const [frame, setFrame] = useState<PaperId>(initialFrame ?? 'white');
  const [corner, setCorner] = useState(0);
  const [bg, setBg] = useState<Bg>({ kind: 'paper', id: initialBackground ?? 'pixel-gingham' });
  const [assetsReady, setAssetsReady] = useState(false);
  const [custom] = useState<{ url: string; img: HTMLImageElement } | null>(null);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [images, setImages] = useState<HTMLImageElement[] | null>(null);
  const [stickerImages, setStickerImages] = useState<Record<StickerKind, HTMLImageElement> | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [busy, setBusy] = useState<null | 'download' | 'share' | 'print'>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    let alive = true;
    Promise.all(photos.map(loadImage))
      .then((imgs) => alive && setImages(imgs))
      .catch(() => alive && setToast('Couldn’t load photos'));
    return () => {
      alive = false;
    };
  }, [photos]);

  useEffect(() => {
    let alive = true;
    preloadUi().then(() => alive && setAssetsReady(true));
    loadStickerImages()
      .then((s) => alive && setStickerImages(s))
      .catch(() => alive && setToast('Couldn’t load stickers'));
    return () => {
      alive = false;
    };
  }, []);

  // Canvas text needs web fonts; re-render once they're ready.
  useEffect(() => {
    if (!document.fonts?.load) return;
    const specs = [...Object.values(STAMP_FONTS).map((f) => f.css.replace('{s}', '30')), '40px "VT323"'];
    Promise.all(specs.map((s) => document.fonts.load(s).catch(() => [])))
      .then(() => setFontsVersion((v) => v + 1))
      .catch(() => undefined);
  }, []);

  useEffect(
    () => () => {
      if (custom) URL.revokeObjectURL(custom.url);
    },
    [custom],
  );

  // fontsVersion is a dependency so the digicam date stamp redraws once VT323 loads
  const filtered = useMemo(() => {
    if (!images) return null;
    const f = FILTER_MAP[filterId];
    return images.map((img, i) => applyFilter(img, layout.photoW, layout.photoH, f, deferredIntensity / 100, i + 1));
  }, [images, filterId, deferredIntensity, layout.photoW, layout.photoH, fontsVersion]);

  const thumbs = useMemo(() => {
    if (!images) return {};
    const tw = 132;
    const th = Math.round(tw / layout.aspect);
    const out: Partial<Record<FilterId, string>> = {};
    for (const f of FILTERS) out[f.id] = applyFilter(images[0], tw, th, f, 1, 1).toDataURL('image/jpeg', 0.82);
    return out;
  }, [images, layout.aspect, fontsVersion]);

  const renderOpts: CanvasRenderOptions = useMemo(
    () => ({
      layout,
      photos: filtered ?? layout.slots.map(() => null),
      frame,
      corner,
      stamp,
      stickers,
      stickerImages: stickerImages ?? {},
      background:
        bg.kind === 'image' && custom ? { kind: 'image', img: custom.img } : { kind: 'paper', id: bg.kind === 'paper' ? bg.id : 'white' },
    }),
    // fontsVersion: new object (and redraw) once fonts arrive
    [layout, filtered, frame, corner, stamp, stickers, stickerImages, bg, custom, fontsVersion, assetsReady],
  );

  const addSticker = (kind: StickerKind) => {
    const n = stickers.length;
    const slot = layout.slots[n % layout.slots.length];
    const size = Math.round(Math.min(layout.photoW, layout.photoH) * 0.36);
    const img = stickerImages?.[kind];
    const s: Sticker = {
      id: `st-${++stickerSeq}`,
      kind,
      aspect: img && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1,
      x: slot.x + slot.w * (n % 2 ? 0.78 : 0.24),
      y: slot.y + slot.h * 0.28,
      size,
      rotation: (((n * 37) % 30) - 15) * (Math.PI / 180),
    };
    setStickers((list) => [...list, s]);
    setSelectedId(s.id);
    sfx.stickerAdd();
  };
  const changeSticker = useCallback((id: string, patch: Partial<Sticker>) => {
    setStickers((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);
  const deleteSticker = useCallback((id: string) => {
    sfx.remove();
    setStickers((list) => list.filter((s) => s.id !== id));
    setSelectedId((cur) => (cur === id ? null : cur));
  }, []);

  const ready = !!filtered && !!stickerImages && assetsReady;
  const doExport = async (mode: 'download' | 'share') => {
    if (!ready || busy) return;
    setBusy(mode);
    try {
      const blob = await renderPng(format, renderOpts);
      const name = exportFilename();
      if (mode === 'share') {
        const res = await shareBlob(blob, name);
        if (res === 'unsupported') {
          downloadBlob(blob, name);
          setToast('Saved');
          sfx.saved();
        } else if (res === 'shared') {
          setToast('Shared');
          sfx.saved();
        }
      } else {
        downloadBlob(blob, name);
        setToast('Saved');
        sfx.saved();
      }
    } catch {
      setToast('Export failed, try again');
      sfx.error();
    } finally {
      setBusy(null);
    }
  };

  const doPrint = async () => {
    if (!ready || busy || !onPrint) return;
    setBusy('print');
    try {
      const [strip, final] = await Promise.all([renderPng('strip', renderOpts), renderPng(format, renderOpts)]);
      onPrint({ strip: URL.createObjectURL(strip), final, format });
    } catch {
      setToast('Printing failed, try again');
      sfx.error();
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let next = i;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    else return;
    e.preventDefault();
    setTab(TABS[next].id);
    tabRefs.current[TABS[next].id]?.focus();
  };

  const selected = stickers.find((s) => s.id === selectedId) ?? null;

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-3 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-10 lg:pb-6">
      {/* Preview — on phones it fills the space above the bottom sheet */}
      <div className="relative h-[calc(54dvh-64px)] min-h-[240px] lg:h-[calc(100dvh-96px)]">
        <div className="absolute inset-2 sm:inset-6">
          {ready ? (
            <PreviewCanvas
              format={format}
              opts={renderOpts}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChange={changeSticker}
              onDelete={deleteSticker}
            />
          ) : (
            <div className="grid h-full place-items-center">
              <img src="/assets/icons/heart.png" alt="" className="px w-10 animate-bounce" />
            </div>
          )}
        </div>
      </div>

      {/* Side panel / bottom sheet */}
      <aside
        ref={panelRef}
        className="fixed inset-x-1 bottom-0 z-30 flex h-[46dvh] flex-col lg:relative lg:inset-auto lg:mt-2 lg:h-[calc(100dvh-110px)]"
        style={{
          borderStyle: 'solid',
          borderWidth: 0,
          borderImageSource: `url(${P.src})`,
          borderImageSlice: `${P.top} ${P.w / 2} ${P.bottom} ${P.w / 2} fill`,
          borderImageWidth: `${P.top * k}px 50% ${P.bottom * k}px 50%`,
          borderImageRepeat: 'stretch',
          padding: `${P.padTop * k}px ${P.padX * k}px ${P.padBottom * k}px`,
          filter: 'drop-shadow(0 14px 24px rgba(107,39,71,.22))',
        }}
        aria-label="Edit"
      >
        <div role="tablist" aria-label="Edit sections" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-2 pt-2" onKeyDown={onTabKey}>
          {TABS.map((t) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              data-sfx="select"
              title={t.label}
              className={`pxchip h-11 shrink-0 whitespace-nowrap px-1 text-[14px] ${tab === t.id ? 'flex-[2]' : 'flex-1'}`}
            >
              <img src={t.icon} alt="" aria-hidden="true" draggable={false} className="h-6 w-6 shrink-0" />
              <span className={tab === t.id ? 'max-[360px]:sr-only' : 'sr-only'}>{t.label}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-1 pb-3 pt-3">
          {tab === 'layout' && (
            <LayoutPanel format={format} corner={corner} stamp={stamp} onFormat={setFormat} onCorner={setCorner} onStamp={onStamp} />
          )}
          {tab === 'frame' && (
            <FramePanel
              frame={frame}
              onFrame={setFrame}
              background={bg.kind === 'paper' ? bg.id : 'white'}
              onBackground={(id) => setBg({ kind: 'paper', id })}
              backgroundShown={format !== 'strip'}
            />
          )}
          {tab === 'filter' && (
            <FilterPanel
              filterId={filterId}
              intensity={intensity}
              thumbs={thumbs}
              aspect={layout.aspect}
              onFilter={setFilterId}
              onIntensity={setIntensity}
            />
          )}
          {tab === 'stickers' && (
            <StickerPanel
              stickers={stickers}
              selected={selected}
              onAdd={addSticker}
              onChange={changeSticker}
              onDelete={deleteSticker}
              onClear={() => {
                setStickers([]);
                setSelectedId(null);
              }}
            />
          )}
        </div>

        {/* one row of round icons, like Classic's finished strip; the main action is pink */}
        <LineIcons>
          <div className="flex items-center justify-center gap-3 border-t-2 border-dashed border-[#efc6d3] pt-3">
            {onPrint && (
              <button type="button" className="pxicon pxicon-main h-[50px] w-[50px]" onClick={doPrint} disabled={!ready || !!busy} aria-busy={busy === 'print'} aria-label="Print it" title="Print it" data-sfx="none">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 9V4.5h10V9M7 17H5.5A1.5 1.5 0 0 1 4 15.5v-5A1.5 1.5 0 0 1 5.5 9h13a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H17M7 14h10v6H7zM16.5 11.5h.01" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className={`pxicon h-[50px] w-[50px] ${onPrint ? '' : 'pxicon-main'}`}
              onClick={() => doExport('download')}
              disabled={!ready || !!busy}
              aria-busy={busy === 'download'}
              aria-label="Download"
              title="Download"
              data-sfx="none"
            >
              <PxIcon name="download" size={20} />
            </button>
            <button type="button" className="pxicon h-[50px] w-[50px]" onClick={() => doExport('share')} disabled={!ready || !!busy} aria-label="Share" title="Share">
              <PxIcon name="share" size={20} />
            </button>
            <button type="button" className="pxicon h-[50px] w-[50px]" onClick={() => setConfirmReset(true)} aria-label="Start over" title="Start over">
              <PxIcon name="retake" size={20} />
            </button>
          </div>
        </LineIcons>
      </aside>
      {/* spacer so the page can scroll above the fixed sheet on phones */}
      <div className="h-[46dvh] lg:hidden" aria-hidden="true" />

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} labelledBy="reset-title">
        <div
          className="pxbadge mx-auto mb-4 h-20 w-20"
          aria-hidden="true"
        >
          <PxIcon name="retake" size={34} />
        </div>
        <h2 id="reset-title" className="font-display text-[23px] font-bold leading-tight text-ink">
          Start over?
        </h2>
        <p className="mt-2 text-[15px] text-ink-soft">Your frame, filter and stickers will be cleared and you’ll go back to take new photos.</p>
        <div className="mt-6 flex flex-col items-center gap-1">
          <button type="button" className="pxbtn pxbtn-lg w-full" onClick={onStartOver} data-autofocus>
            Start over
          </button>
          <button type="button" className="pxlink" onClick={() => setConfirmReset(false)}>
            Not now
          </button>
        </div>
      </Modal>
      <Toast message={toast} />
    </section>
  );
}
