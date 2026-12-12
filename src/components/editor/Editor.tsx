import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { STAMP_FONTS, type CanvasRenderOptions, type DateStamp, type Format } from '../../lib/compose';
import { downloadBlob, exportFilename, renderPng, shareBlob } from '../../lib/export';
import { applyFilter, FILTER_MAP, FILTERS, type FilterId } from '../../lib/filters';
import type { StripLayout } from '../../lib/layout';
import { preloadPaper, preloadPaperThumb, type PaperId } from '../../lib/patterns';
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

export type Bg = { kind: 'paper'; id: PaperId } | { kind: 'image' };

interface Props {
  photos: string[];
  layout: StripLayout;
  stamp: DateStamp;
  onStamp: (s: DateStamp) => void;
  onStartOver: () => void;
  initialFrame?: PaperId;
  initialBackground?: PaperId;
  /** The illustrated frame around the edit panel: the original one, or the Christmas one. */
  panel?: 'default' | 'xmas';
  /** Editing together: every change goes to the other person, and theirs come in here. */
  shared?: SharedEdit;
  /** An extra on/off option for this booth, shown at the top of the Layout tab (Heart's heart line). */
  extraToggle?: { label: string; value: boolean; onChange: (v: boolean) => void };
}

/** What two people editing together keep in sync (the open tab and selection stay your own). */
export interface EditState {
  format: Format;
  corner: number;
  frame: PaperId;
  bg: Bg;
  filterId: FilterId;
  intensity: number;
  stickers: Sticker[];
  stamp: DateStamp;
}
export type EditPatch = Partial<EditState>;
export interface SharedEdit {
  send: (patch: EditPatch) => void;
  /** The latest change from the other person, plus everything they changed since the editor opened. */
  incoming: { seq: number; patch: EditPatch; all: EditPatch } | null;
}

/** Panel frame images and where their decorated top and bottom end (in image pixels). */
const PANELS = {
  default: { src: '/assets/ui2/panel.webp', w: 978, top: 260, bottom: 200, padTop: 150, padX: 56, padBottom: 92 },
  xmas: { src: '/assets/ui2/panel-xmas.webp', w: 905, top: 320, bottom: 240, padTop: 172, padX: 58, padBottom: 100 },
} as const;

/** Sticker ids are random, so two people adding stickers at once never clash. */
const stickerId = () => `st-${Math.random().toString(36).slice(2, 9)}`;

/** The strip editor keeps its original pixel look. */
export function Editor(props: Props) {
  return (
    <PixelUi>
      <EditorInner {...props} />
    </PixelUi>
  );
}

function EditorInner({ photos, layout, stamp, onStamp, onStartOver, initialFrame, initialBackground, panel = 'default', shared, extraToggle }: Props) {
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
  const [bg, setBg] = useState<Bg>({ kind: 'paper', id: initialBackground ?? 'pink-gingham' });
  const [assetsReady, setAssetsReady] = useState(false);
  /** Bumped when a frame / background wallpaper finishes loading, so the preview redraws with it. */
  const [paperTick, setPaperTick] = useState(0);
  const [custom] = useState<{ url: string; img: HTMLImageElement } | null>(null);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [images, setImages] = useState<HTMLImageElement[] | null>(null);
  const [stickerImages, setStickerImages] = useState<Record<StickerKind, HTMLImageElement> | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [busy, setBusy] = useState<null | 'download' | 'share'>(null);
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

  const bgPaper = bg.kind === 'paper' ? bg.id : 'white';
  useEffect(() => {
    let alive = true;
    const tick = () => alive && setPaperTick((t) => t + 1);
    // show the small swatch image straight away, then swap in the sharp one when it arrives
    void Promise.all([preloadPaperThumb(frame), preloadPaperThumb(bgPaper)]).then(tick);
    void Promise.all([preloadPaper(frame), preloadPaper(bgPaper)]).then(tick);
    return () => {
      alive = false;
    };
  }, [frame, bgPaper]);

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
    [layout, filtered, frame, corner, stamp, stickers, stickerImages, bg, custom, fontsVersion, assetsReady, paperTick],
  );

  const addSticker = (kind: StickerKind) => {
    const n = stickers.length;
    const slot = layout.slots[n % layout.slots.length];
    const size = Math.round(Math.min(layout.photoW, layout.photoH) * 0.36);
    const img = stickerImages?.[kind];
    const s: Sticker = {
      id: stickerId(),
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
      await Promise.all([preloadPaper(frame), preloadPaper(bgPaper)]);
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

  // ---- editing together ----
  const liveState: EditState = { format, corner, frame, bg, filterId, intensity, stickers, stamp };
  const liveRef = useRef(liveState);
  liveRef.current = liveState;
  /** The last value of each field both sides agree on, so nothing is sent back and forth twice. */
  const synced = useRef<Record<string, string> | null>(null);
  if (!synced.current) synced.current = Object.fromEntries(Object.entries(liveState).map(([key, v]) => [key, JSON.stringify(v)]));
  const sendTimer = useRef(0);
  const sendRef = useRef(shared?.send);
  sendRef.current = shared?.send;
  useEffect(() => {
    if (!sendRef.current || sendTimer.current) return;
    // a few changes a second at most (dragging a sticker changes it on every frame)
    sendTimer.current = window.setTimeout(() => {
      sendTimer.current = 0;
      const patch: Record<string, unknown> = {};
      for (const [key, v] of Object.entries(liveRef.current)) {
        const j = JSON.stringify(v);
        if (synced.current![key] !== j) {
          synced.current![key] = j;
          patch[key] = v;
        }
      }
      if (Object.keys(patch).length) sendRef.current?.(patch as EditPatch);
    }, 60);
  }, [format, corner, frame, bg, filterId, intensity, stickers, stamp]);
  useEffect(
    () => () => {
      clearTimeout(sendTimer.current);
      sendTimer.current = 0;
    },
    [],
  );

  const appliedSeq = useRef(-1);
  const incoming = shared?.incoming;
  useEffect(() => {
    if (!incoming || incoming.seq === appliedSeq.current) return;
    // the first time, catch up on everything; after that, just the newest change
    const p = appliedSeq.current < 0 ? incoming.all : incoming.patch;
    appliedSeq.current = incoming.seq;
    for (const [key, v] of Object.entries(p)) synced.current![key] = JSON.stringify(v);
    if (p.format) setFormat(p.format);
    if (p.corner !== undefined) setCorner(p.corner);
    if (p.frame) setFrame(p.frame);
    if (p.bg) setBg(p.bg);
    if (p.filterId) setFilterId(p.filterId);
    if (p.intensity !== undefined) setIntensity(p.intensity);
    if (p.stickers) setStickers(p.stickers);
    if (p.stamp) onStamp(p.stamp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);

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
  const previewRef = useRef<HTMLDivElement>(null);
  // tapping anywhere that isn't a sticker (or the selected sticker's controls) lets go of it
  useEffect(() => {
    if (!selectedId) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || previewRef.current?.contains(t) || t.closest('[data-keep-sticker]')) return;
      setSelectedId(null);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [selectedId]);

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-3 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-10 lg:pb-6">
      {/* Preview — on phones it fills the space above the bottom sheet */}
      <div className="relative h-[calc(46dvh-64px)] min-h-[220px] lg:h-[calc(100dvh-96px)]">
        <div ref={previewRef} className="absolute inset-2 sm:inset-6">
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
        className="fixed inset-x-1 bottom-0 z-30 flex h-[54dvh] flex-col sm:inset-x-auto sm:left-1/2 sm:w-[min(560px,calc(100vw-8px))] sm:-translate-x-1/2 lg:relative lg:inset-auto lg:left-auto lg:mt-2 lg:h-[calc(100dvh-110px)] lg:w-auto lg:translate-x-0"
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
        <div role="tablist" aria-label="Edit sections" className="no-scrollbar relative z-10 -mx-1 flex gap-1 overflow-x-auto px-1 pb-2 pt-2" onKeyDown={onTabKey}>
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
              className={`pxchip h-10 shrink-0 whitespace-nowrap px-1 text-[13.5px] ${tab === t.id ? 'flex-[2]' : 'flex-1'}`}
            >
              <img src={t.icon} alt="" aria-hidden="true" draggable={false} className="h-[22px] w-[22px] shrink-0" />
              <span className={tab === t.id ? 'max-[360px]:sr-only' : 'sr-only'}>{t.label}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="no-scrollbar relative z-0 min-h-0 flex-1 overflow-y-auto px-1 pb-3 pt-3 [contain:paint]">
          {tab === 'layout' && (
            <LayoutPanel format={format} corner={corner} stamp={stamp} onFormat={setFormat} onCorner={setCorner} onStamp={onStamp} extraToggle={extraToggle} />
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

        {/* one row of round icons, the same on every booth; download is the main one */}
        <LineIcons>
          {shared && (
            <p className="mt-2 flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-rose-dark" role="status">
              <i className="h-2 w-2 animate-pulse rounded-full bg-[#e795b4]" aria-hidden="true" /> editing live together
            </p>
          )}
          <div className="mt-2 flex items-center justify-center gap-3 border-t-2 border-dashed border-[#efc6d3] pt-3.5">
            <button
              type="button"
              className="pxicon pxicon-main"
              onClick={() => doExport('download')}
              disabled={!ready || !!busy}
              aria-busy={busy === 'download'}
              aria-label="Download"
              title="Download"
              data-sfx="none"
            >
              <PxIcon name="download" size={19} />
            </button>
            <button type="button" className="pxicon" onClick={() => doExport('share')} disabled={!ready || !!busy} aria-label="Share" title="Share">
              <PxIcon name="share" size={19} />
            </button>
            <button type="button" className="pxicon" onClick={() => setConfirmReset(true)} aria-label="Start over" title="Start over">
              <PxIcon name="retake" size={19} />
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
