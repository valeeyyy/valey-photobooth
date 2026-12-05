import { outputSize, renderCanvas, type CanvasRenderOptions, type Format } from './compose';
import { isoDate, makeCanvas } from './util';

export function exportFilename(date = new Date()): string {
  return `photobooth-${isoDate(date)}.png`;
}

/**
 * Render the final composition at EXACT output resolution on an offscreen
 * canvas (not a screenshot of the preview) and return a PNG blob.
 */
export async function renderPng(format: Format, opts: CanvasRenderOptions): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const { w, h } = outputSize(format, opts.layout);
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingQuality = 'high';
  renderCanvas(ctx, format, opts);
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create PNG'))), 'image/png'),
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function canShareFiles(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.canShare) return false;
    const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/** Returns true if the share sheet completed (or was dismissed by the user). */
export async function shareBlob(blob: Blob, filename: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (!navigator.canShare?.({ files: [file] })) return 'unsupported';
  try {
    await navigator.share({ files: [file], title: 'photobooth' });
    return 'shared';
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    return 'unsupported';
  }
}
