import { ImagePlus, Trash2, X } from 'lucide-react';
import type { ChangeEvent, ReactNode } from 'react';
import { FORMAT_INFO, STAMP_FONTS, type DateStamp, type Format, type StampFont } from '../../lib/compose';
import { FILTERS, type FilterId } from '../../lib/filters';
import { CATEGORIES, PAPER_LIST, paperSwatchStyle, type PaperId } from '../../lib/patterns';
import { STICKER_KINDS, STICKER_SVGS, stickerDataUrl, type Sticker, type StickerKind } from '../../lib/stickers';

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
  options: { id: T; label: string; style?: React.CSSProperties }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className="seg-item"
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
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 rounded-full transition ${checked ? 'bg-rose' : 'bg-line'}`}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all duration-300 ${checked ? 'left-5' : 'left-1'}`}
      />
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
        <div className="flex items-center gap-3">
          <Switch checked={stamp.show} onChange={(show) => onStamp({ ...stamp, show })} label="Show date stamp" />
          <input
            type="text"
            aria-label="Date stamp text"
            maxLength={24}
            value={stamp.text}
            disabled={!stamp.show}
            onChange={(e) => onStamp({ ...stamp, text: e.target.value })}
            className="min-w-0 flex-1 rounded-full border border-line bg-white px-4 py-2 text-[13px] text-ink focus:border-rose focus:outline-none disabled:opacity-40"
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
                fontSize: id === 'script' ? 15 : id === 'serif' ? 14 : 12,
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
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
            {PAPER_LIST.filter((p) => p.category === cat).map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={value === p.id}
                aria-label={p.label}
                title={p.label}
                onClick={() => onChange(p.id)}
                className={`aspect-square rounded-xl border transition duration-300 hover:-translate-y-0.5 ${
                  value === p.id ? 'border-transparent ring-2 ring-rose ring-offset-2' : 'border-line'
                }`}
                style={paperSwatchStyle(p.id)}
              />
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
    <div className={`space-y-6 transition ${disabled ? 'opacity-50' : ''}`}>
      <Group label="Upload">
        <div className="flex items-center gap-2">
          {customUrl && (
            <button
              type="button"
              aria-pressed={value === null}
              aria-label="Use uploaded image"
              onClick={onUseCustom}
              className={`h-11 w-11 overflow-hidden rounded-xl border ${value === null ? 'ring-2 ring-rose ring-offset-2' : 'border-line'}`}
            >
              <img src={customUrl} alt="" className="h-full w-full object-cover" />
            </button>
          )}
          <label className="pill-line cursor-pointer px-4 focus-within:outline focus-within:outline-1 focus-within:outline-rose">
            <input type="file" accept="image/*" className="sr-only" onChange={onFile} />
            <ImagePlus size={14} strokeWidth={1.5} /> Image
          </label>
          {customUrl && (
            <button type="button" className="icon-btn" onClick={onClearUpload} aria-label="Remove uploaded image">
              <X size={16} strokeWidth={1.5} />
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
      <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 lg:grid-cols-4">
        {FILTERS.map((f) => {
          const active = f.id === filterId;
          return (
            <button key={f.id} type="button" aria-pressed={active} onClick={() => onFilter(f.id)} className="group text-left">
              <span
                className={`block overflow-hidden rounded-lg bg-linen transition ${
                  active ? 'ring-2 ring-rose ring-offset-2' : 'group-hover:opacity-90'
                }`}
                style={{ aspectRatio: String(aspect) }}
              >
                {thumbs[f.id] && <img src={thumbs[f.id]} alt="" className="h-full w-full object-cover" />}
              </span>
              <span className={`mt-1.5 block truncate text-[10.5px] ${active ? 'text-ink' : 'text-ink-mute'}`}>{f.name}</span>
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
            className="flex-1 disabled:opacity-40"
          />
          <span className="w-9 text-right text-[11px] tabular-nums text-ink-mute">{intensity}</span>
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
      <div className="grid grid-cols-5 gap-2">
        {STICKER_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onAdd(k)}
            aria-label={`Add ${STICKER_SVGS[k].label} sticker`}
            title={STICKER_SVGS[k].label}
            className="grid aspect-square place-items-center rounded-xl border border-line bg-white p-2 transition duration-300 hover:-translate-y-0.5 hover:shadow-soft"
          >
            <img src={stickerDataUrl(k)} alt="" className="h-full w-full object-contain" />
          </button>
        ))}
      </div>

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
              className="w-full"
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
              className="w-full"
            />
          </Group>
          <button type="button" className="pill-line px-4" onClick={() => onDelete(selected.id)}>
            <Trash2 size={13} strokeWidth={1.5} /> Remove
          </button>
        </div>
      )}

      {stickers.length > 1 && (
        <button type="button" className="pill-text px-0 text-[12px]" onClick={onClear}>
          Clear all
        </button>
      )}
    </div>
  );
}
