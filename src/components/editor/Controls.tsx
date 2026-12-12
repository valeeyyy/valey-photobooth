import { useState, type CSSProperties, type ReactNode } from 'react';
import { FORMAT_INFO, STAMP_FONTS, type DateStamp, type Format, type StampFont } from '../../lib/compose';
import { FILTERS, type FilterId } from '../../lib/filters';
import { PAPER_LIST, paperSwatchStyle, preloadPaper, type PaperId } from '../../lib/patterns';
import { STICKER_KINDS, stickerLabel, stickerUrl, type Sticker, type StickerKind } from '../../lib/stickers';
import { PxIcon } from '../ui';

/** How far a slider is filled, for the pink part of its track. */
const fill = (v: number, min: number, max: number) => ({ '--p': `${((v - min) / (max - min)) * 100}%` }) as CSSProperties;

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

/** Options as plain text, for lists too long to fit as buttons; the chosen one is pink and underlined. */
function TextSeg<T extends string>({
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
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-sfx="select"
            style={o.style}
            onClick={() => onChange(o.id)}
            className={`relative pb-1 transition-colors hover:text-ink ${on ? 'text-ink' : 'text-ink-soft/80'}`}
          >
            {o.label}
            <span
              className={`absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-[#e795b4] transition-transform ${on ? 'scale-x-100' : 'scale-x-0'}`}
              aria-hidden="true"
            />
          </button>
        );
      })}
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
  extraToggle,
}: {
  format: Format;
  corner: number;
  stamp: DateStamp;
  onFormat: (f: Format) => void;
  onCorner: (c: number) => void;
  onStamp: (s: DateStamp) => void;
  extraToggle?: { label: string; value: boolean; onChange: (v: boolean) => void };
}) {
  return (
    <div className="space-y-6">
      {extraToggle && (
        <Group label={extraToggle.label}>
          <Seg
            label={extraToggle.label}
            value={extraToggle.value ? 'on' : 'off'}
            onChange={(v) => extraToggle.onChange(v === 'on')}
            options={[
              { id: 'on', label: 'Show' },
              { id: 'off', label: 'Hide' },
            ]}
          />
        </Group>
      )}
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
          <TextSeg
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
/** Every frame / background option in one grid of tiles, named underneath like the filters. */
function Swatches({ value, onChange }: { value: PaperId | null; onChange: (id: PaperId) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2.5 p-1 sm:grid-cols-6 lg:grid-cols-4">
      {PAPER_LIST.map((p) => {
        const on = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={on}
            title={p.label}
            data-sfx="select"
            // start downloading the sharp image the moment the pointer arrives, before the click lands
            onPointerEnter={() => void preloadPaper(p.id)}
            onPointerDown={() => void preloadPaper(p.id)}
            onClick={() => onChange(p.id)}
            className="group text-left"
          >
            <span data-on={on} className="itile aspect-square" style={paperSwatchStyle(p.id)} />
            <span className={`mt-1 block truncate text-[12px] ${on ? 'font-semibold text-ink' : 'text-ink-soft'}`}>{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FramePanel({
  frame,
  onFrame,
  background,
  onBackground,
  backgroundShown,
}: {
  frame: PaperId;
  onFrame: (id: PaperId) => void;
  background: PaperId;
  onBackground: (id: PaperId) => void;
  /** The background only shows on the 4:5 and 9:16 canvases, around the strip. */
  backgroundShown: boolean;
}) {
  const [target, setTarget] = useState<'frame' | 'background'>('frame');
  return (
    <div className="space-y-5">
      <Seg
        label="Paint"
        value={target}
        onChange={setTarget}
        options={[
          { id: 'frame', label: 'Frame' },
          { id: 'background', label: 'Background' },
        ]}
      />
      {target === 'background' && !backgroundShown && (
        <p className="text-[13.5px] text-ink-soft">The background shows around the strip on the 4:5 and 9:16 canvases. Pick one in Layout to see it.</p>
      )}
      {target === 'frame' ? <Swatches value={frame} onChange={onFrame} /> : <Swatches value={background} onChange={onBackground} />}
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
      <div className="grid grid-cols-4 gap-2.5 p-1 sm:grid-cols-6 lg:grid-cols-4">
        {FILTERS.map((f) => {
          const active = f.id === filterId;
          return (
            <button key={f.id} type="button" aria-pressed={active} data-sfx="select" onClick={() => onFilter(f.id)} className="group text-left">
              <span data-on={active} className="itile" style={{ aspectRatio: String(aspect) }}>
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
            style={fill(intensity, 0, 100)}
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
        <div className="space-y-4" data-keep-sticker>
          <Group label="Size">
            <input
              type="range"
              min={50}
              max={600}
              value={selected.size}
              aria-label="Sticker size"
              onChange={(e) => onChange(selected.id, { size: Number(e.target.value) })}
              style={fill(selected.size, 50, 600)}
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
              style={fill(Math.round((((selected.rotation * 180) / Math.PI + 540) % 360) - 180), -180, 180)}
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

      <div className="grid grid-cols-5 gap-2.5 p-1 sm:grid-cols-8 lg:grid-cols-5">
        {STICKER_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => onAdd(k)}
            aria-label={`Add ${stickerLabel(k)} sticker`}
            title={stickerLabel(k)}
            data-sfx="none"
            className="itile aspect-square"
          >
            <img src={stickerUrl(k)} alt="" className="px absolute inset-[16%] h-[68%] w-[68%] object-contain" draggable={false} />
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
