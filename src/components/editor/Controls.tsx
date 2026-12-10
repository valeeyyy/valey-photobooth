import type { ChangeEvent, CSSProperties, ReactNode } from 'react';
import { FORMAT_INFO, STAMP_FONTS, type DateStamp, type Format, type StampFont } from '../../lib/compose';
import { FILTERS, type FilterId } from '../../lib/filters';
import { CATEGORIES, PAPER_LIST, paperSwatchStyle, type PaperId } from '../../lib/patterns';
import { STICKER_KINDS, stickerLabel, stickerUrl, type Sticker, type StickerKind } from '../../lib/stickers';
import { PxIcon } from '../ui';

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="label">{label}</h3>
      {children}
    </section>
  );
}

function Seg<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { id: T; label: string; style?: CSSProperties }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className="pxchip min-w-[64px] flex-1"
          data-sfx="select"
          style={o.style}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-sfx="select"
      onClick={() => onChange(!checked)}
      className="pxchip w-[68px] shrink-0 text-[13px]"
    >
      {checked ? 'On' : 'Off'}
    </button>
  );
}

// --- Layout -------------------------------------------------------------------
export function LayoutPanel({
  format,
  corner,
  stamp,
  onFormat,
  onCorner,
  onStamp,
}: {
  format: Format;
  corner: number;
  stamp: DateStamp;
  onFormat: (f: Format) => void;
  onCorner: (c: number) => void;
  onStamp: (s: DateStamp) => void;
}) {
  return (
    <div className="space-y-7">
      <Group label="Canvas">
        <Seg
          label="Canvas"
          value={format}
          onChange={onFormat}
          options={(['strip', 'portrait', 'story'] as Format[]).map((f) => ({ id: f, label: FORMAT_INFO[f].label }))}
        />
      </Group>
      <Group label="Corners">
        <Seg
          label="Photo corners"
          value={corner > 0 ? 'soft' : 'sharp'}
          onChange={(v) => onCorner(v === 'soft' ? 6 : 0)}
          options={[
            { id: 'sharp', label: 'Sharp' },
            { id: 'soft', label: 'Soft' },
          ]}
        />
      </Group>
      <Group label="Date">
        <div className="flex items-center gap-2">
          <Switch checked={stamp.show} onChange={(show) => onStamp({ ...stamp, show })} label="Show date stamp" />
          <input
            type="text"
            aria-label="Date stamp text"
            maxLength={24}
            value={stamp.text}
            disabled={!stamp.show}
            onChange={(e) => onStamp({ ...stamp, text: e.target.value })}
            className="pxinput min-w-0 flex-1 text-[15px] disabled:opacity-40"
          />
        </div>
        <div className={stamp.show ? '' : 'pointer-events-none opacity-40'}>
          <Seg
            label="Date font"
            value={stamp.font}
            onChange={(font: StampFont) => onStamp({ ...stamp, font })}
            options={(Object.keys(STAMP_FONTS) as StampFont[]).map((id) => ({
              id,
              label: STAMP_FONTS[id].label,
              style: {
                fontFamily: STAMP_FONTS[id].css.match(/px (.*)$/)?.[1],
                fontStyle: id === 'serif' ? 'italic' : undefined,
                fontSize: id === 'script' ? 18 : id === 'serif' ? 17 : 15,
              },
            }))}
          />
        </div>
      </Group>
    </div>
  );
}

// --- Swatches -----------------------------------------------------------------
function Swatches({ value, onChange }: { value: PaperId | null; onChange: (id: PaperId) => void }) {
  return (
    <div className="space-y-6">
      {CATEGORIES.map((cat) => (
        <Group key={cat} label={cat}>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
            {PAPER_LIST.filter((p) => p.category === cat).map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={value === p.id}
                aria-label={p.label}
                title={p.label}
                data-sfx="select"
                onClick={() => onChange(p.id)}
                className="pxtile relative aspect-square"
                style={paperSwatchStyle(p.id)}
              >
                {value === p.id && (
                  <img src="/assets/icons/heart.png" alt="" className="px absolute -right-2 -top-2 w-4 drop-shadow-[1px_1px_0_#fff]" />
                )}
              </button>
            ))}
          </div>
        </Group>
      ))}
    </div>
  );
}

export function FramePanel({ frame, onFrame }: { frame: PaperId; onFrame: (id: PaperId) => void }) {
  return <Swatches value={frame} onChange={onFrame} />;
}

export function BackgroundPanel({
  value,
  customUrl,
  disabled,
  onPaper,
  onUpload,
  onUseCustom,
  onClearUpload,
}: {
  value: PaperId | null;
  customUrl: string | null;
  disabled: boolean;
  onPaper: (id: PaperId) => void;
  onUpload: (f: File) => void;
  onUseCustom: () => void;
  onClearUpload: () => void;
}) {
  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onUpload(f);
    e.target.value = '';
  };
  return (
    <div className={`space-y-6 transition ${disabled ? 'opacity-60' : ''}`}>
      <Group label="Upload">
        <div className="flex items-center gap-2">
          {customUrl && (
            <button
              type="button"
              aria-pressed={value === null}
              aria-label="Use uploaded image"
              data-sfx="select"
              onClick={onUseCustom}
              className="pxtile h-12 w-12 overflow-hidden"
              style={{ backgroundImage: `url(${customUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }}
            />
          )}
          <label className="pxchip cursor-pointer px-2 focus-within:outline focus-within:outline-2 focus-within:outline-rose-dark" data-sfx="tap">
            <input type="file" accept="image/*" className="sr-only" onChange={onFile} />
            <PxIcon name="image" size={16} /> Image
          </label>
          {customUrl && (
            <button type="button" className="pxicon h-9 w-9" onClick={onClearUpload} aria-label="Remove uploaded image">
              <PxIcon name="close" size={18} />
            </button>
          )}
        </div>
      </Group>
      <Swatches value={value} onChange={onPaper} />
    </div>
  );
}

// --- Filters ------------------------------------------------------------------
export function FilterPanel({
  filterId,
  intensity,
  thumbs,
  aspect,
  onFilter,
  onIntensity,
}: {
  filterId: FilterId;
  intensity: number;
  thumbs: Partial<Record<FilterId, string>>;
  aspect: number;
  onFilter: (f: FilterId) => void;
  onIntensity: (v: number) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-4">
        {FILTERS.map((f) => {
          const active = f.id === filterId;
          return (
            <button key={f.id} type="button" aria-pressed={active} data-sfx="select" onClick={() => onFilter(f.id)} className="group text-left">
              <span data-on={active} className="pxtile block overflow-hidden bg-blush" style={{ aspectRatio: String(aspect) }}>
                {thumbs[f.id] && <img src={thumbs[f.id]} alt="" className="h-full w-full object-cover" style={{ imageRendering: 'auto' }} />}
              </span>
              <span className={`mt-1 block truncate text-[12px] ${active ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{f.name}</span>
            </button>
          );
        })}
      </div>
      <Group label="Intensity">
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            value={intensity}
            aria-label="Filter intensity"
            disabled={filterId === 'original'}
            onChange={(e) => onIntensity(Number(e.target.value))}
            className="pxrange flex-1"
          />
          <span className="w-9 text-right text-[13px] tabular-nums text-ink-soft">{intensity}</span>
        </div>
      </Group>
    </div>
  );
}

// --- Stickers -------------------------------------------------------------------
export function StickerPanel({
  stickers,
  selected,
  onAdd,
  onChange,
  onDelete,
  onClear,
}: {
  stickers: Sticker[];
  selected: Sticker | null;
  onAdd: (k: StickerKind) => void;
  onChange: (id: string, patch: Partial<Sticker>) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-6">
      {selected && (
        <div className="space-y-4">
          <Group label="Size">
            <input
              type="range"
              min={50}
              max={600}
              value={selected.size}
              aria-label="Sticker size"
              onChange={(e) => onChange(selected.id, { size: Number(e.target.value) })}
              className="pxrange w-full"
            />
          </Group>
          <Group label="Rotate">
            <input
              type="range"
              min={-180}
              max={180}
              aria-label="Sticker rotation"
              value={Math.round((((selected.rotation * 180) / Math.PI + 540) % 360) - 180)}
              onChange={(e) => onChange(selected.id, { rotation: (Number(e.target.value) * Math.PI) / 180 })}
              className="pxrange w-full"
            />
          </Group>
          <div className="flex items-center gap-2">
            <button type="button" className="pxchip px-2" data-sfx="none" onClick={() => onDelete(selected.id)}>
              <PxIcon name="close" size={13} /> Remove
            </button>
            {stickers.length > 1 && (
              <button type="button" className="pxlink" data-sfx="none" onClick={onClear}>
                Clear all
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-5">
        {STICKER_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onAdd(k)}
            aria-label={`Add ${stickerLabel(k)} sticker`}
            title={stickerLabel(k)}
            data-sfx="none"
            className="pxtile grid aspect-square place-items-center bg-champagne p-1"
          >
            <img src={stickerUrl(k)} alt="" className="px max-h-full max-w-full object-contain" draggable={false} />
          </button>
        ))}
      </div>

      {!selected && stickers.length > 1 && (
        <button type="button" className="pxlink px-0" data-sfx="none" onClick={onClear}>
          Clear all
        </button>
      )}
    </div>
  );
}
