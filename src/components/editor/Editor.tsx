import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { STAMP_FONTS, type CanvasRenderOptions, type DateStamp, type Format } from '../../lib/compose';
import { canShareFiles, downloadBlob, exportFilename, renderPng, shareBlob } from '../../lib/export';
import { applyFilter, FILTER_MAP, FILTERS, type FilterId } from '../../lib/filters';
import type { StripLayout } from '../../lib/layout';
import type { PaperId } from '../../lib/patterns';
import { loadStickerImages, type Sticker, type StickerKind } from '../../lib/stickers';
import { preloadUi, type IconName } from '../../lib/assets';
import { sfx } from '../../lib/sound';
import { loadImage } from '../../lib/util';
import { Modal, PixelUi, PxIcon, Toast } from '../ui';
import { BackgroundPanel, FilterPanel, FramePanel, LayoutPanel, StickerPanel } from './Controls';
import { PreviewCanvas } from './PreviewCanvas';

type Tab = 'layout' | 'frame' | 'filter' | 'background' | 'stickers';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'layout', label: 'Layout', icon: 'grid' },
  { id: 'frame', label: 'Frame', icon: 'image' },
  { id: 'filter', label: 'Filter', icon: 'magic-wand' },
  { id: 'background', label: 'Background', icon: 'heart' },
  { id: 'stickers', label: 'Stickers', icon: 'sticker' },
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
}

let stickerSeq = 0;

/** The strip editor keeps its original pixel look. */
export function Editor(props: Props) {
  return (
    <PixelUi>
      <EditorInner {...props} />
    </PixelUi>
  );
}

function EditorInner({ photos, layout, stamp, onStamp, onStartOver, onPrint, initialFrame, initialBackground }: Props) {
  const [tab, setTab] = useState<Tab>('frame');
  const [format, setFormat] = useState<Format>('portrait');
  const [filterId, setFilterId] = useState<FilterId>('original');
  const [intensity, setIntensity] = useState(100);
  const deferredIntensity = useDeferredValue(intensity);
  const [frame, setFrame] = useState<PaperId>(initialFrame ?? 'white');
  const [corner, setCorner] = useState(0);
  const [bg, setBg] = useState<Bg>({ kind: 'paper', id: initialBackground ?? 'pixel-gingham' });
  const [assetsReady, setAssetsReady] = useState(false);
  const [custom, setCustom] = useState<{ url: string; img: HTMLImageElement } | null>(null);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [images, setImages] = useState<HTMLImageElement[] | null>(null);
  const [stickerImages, setStickerImages] = useState<Record<StickerKind, HTMLImageElement> | null>(null);
  const [fontsVersion, setFontsVersion] = useState(0);
  const [busy, setBusy] = useState<null | 'download' | 'share' | 'print'>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [canShare] = useState(canShareFiles);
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

  const onUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setToast('Choose an image file');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      setCustom({ url, img });
      setBg({ kind: 'image' });
      if (format === 'strip') setFormat('portrait');
    } catch {
      URL.revokeObjectURL(url);
      setToast('Couldn’t open that image');
    }
  };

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
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-3 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10 lg:pb-6">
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
        className="pxpanel pxpanel-bow fixed inset-x-1 bottom-0 z-30 flex h-[46dvh] flex-col lg:relative lg:inset-auto lg:mt-5 lg:h-[calc(100dvh-120px)]"
        aria-label="Edit"
      >
        <div role="tablist" aria-label="Edit sections" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-2 pt-1" onKeyDown={onTabKey}>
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
              className={`pxchip shrink-0 whitespace-nowrap px-0.5 text-[13px] ${tab === t.id ? 'flex-[2.2]' : 'flex-1'}`}
            >
              <PxIcon name={t.icon} size={14} />
              <span className={tab === t.id ? 'max-[360px]:sr-only' : 'sr-only'}>{t.label}</span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-1 pb-3 pt-3">
          {tab === 'layout' && (
            <LayoutPanel format={format} corner={corner} stamp={stamp} onFormat={setFormat} onCorner={setCorner} onStamp={onStamp} />
          )}
          {tab === 'frame' && <FramePanel frame={frame} onFrame={setFrame} />}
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
          {tab === 'background' && (
            <BackgroundPanel
              value={bg.kind === 'paper' ? bg.id : null}
              customUrl={custom?.url ?? null}
              disabled={format === 'strip'}
              onPaper={(id) => {
                setBg({ kind: 'paper', id });
                if (format === 'strip') setFormat('portrait');
              }}
              onUpload={onUpload}
              onUseCustom={() => setBg({ kind: 'image' })}
              onClearUpload={() => {
                setCustom(null);
                setBg({ kind: 'paper', id: 'pixel-gingham' });
              }}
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

        <div className="flex items-center gap-2 border-t-2 border-dashed border-line pt-4">
          <button
            type="button"
            className="pxicon shrink-0"
            onClick={() => setConfirmReset(true)}
            aria-label="Start over"
            title="Start over"
          >
            <PxIcon name="retake" size={24} />
          </button>
          {onPrint && (
            <button
              type="button"
              className="pxbtn pxbtn-berry pxbtn-sm flex-1"
              onClick={doPrint}
              disabled={!ready || !!busy}
              aria-busy={busy === 'print'}
              data-sfx="none"
            >
              <PxIcon name="sparkle" size={14} /> {busy === 'print' ? '…' : 'Print'}
            </button>
          )}
          {!onPrint && <button
            type="button"
            className="pxbtn pxbtn-berry pxbtn-sm flex-1"
            onClick={() => doExport('download')}
            disabled={!ready || !!busy}
            aria-busy={busy === 'download'}
            data-sfx="none"
          >
            <PxIcon name="download" size={14} /> {busy === 'download' ? '…' : 'Download'}
          </button>}
          {canShare && !onPrint && (
            <button
              type="button"
              className="pxicon shrink-0"
              onClick={() => doExport('share')}
              disabled={!ready || !!busy}
              aria-label="Share"
              title="Share"
            >
              <PxIcon name="share" size={24} />
            </button>
          )}
        </div>
      </aside>
      {/* spacer so the page can scroll above the fixed sheet on phones */}
      <div className="h-[46dvh] lg:hidden" aria-hidden="true" />

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} labelledBy="reset-title">
        <img src="/assets/stickers/love-letter.png" alt="" className="px mx-auto mb-3 w-16" />
        <h2 id="reset-title" className="text-[21px] font-semibold leading-tight text-ink">
          Start over?
        </h2>
        <div className="mt-7 flex flex-col items-center gap-1">
          <button type="button" className="pxbtn min-w-[150px]" onClick={onStartOver} data-autofocus>
            Start over
          </button>
          <button type="button" className="pxlink" onClick={() => setConfirmReset(false)}>
            Cancel
          </button>
        </div>
      </Modal>
      <Toast message={toast} />
    </section>
  );
}
