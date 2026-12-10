import { makeCanvas } from './util';

/** Longest side of each stored capture. */
const MAX_SIDE = 1200;

/**
 * Grab the current video frame, center-crop it to `aspect` (w/h) and return
 * a JPEG data URL. The live preview is mirrored with CSS (selfie view), but
 * the raw frame is the true image, so the saved photo reads correctly.
 */
export function captureFrame(video: HTMLVideoElement, aspect: number, mirror = false, maxSide = MAX_SIDE, quality = 0.92): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  let sw = vw;
  let sh = vw / aspect;
  if (sh > vh) {
    sh = vh;
    sw = vh * aspect;
  }
  const sx = (vw - sw) / 2;
  const sy = (vh - sh) / 2;

  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const outW = Math.round(sw * scale);
  const outH = Math.round(sh * scale);
  const c = makeCanvas(outW, outH);
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  if (mirror) {
    ctx.translate(outW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
  return c.toDataURL('image/jpeg', quality);
}

/**
 * Put two halves side by side into one photo (left | right). A missing
 * half is filled with its placeholder colour.
 */
export async function composePair(
  left: string | null,
  right: string | null,
  w: number,
  h: number,
  colors: [string, string] = ['#FFAFCC', '#FFF1B8'],
  overlay?: (ctx: CanvasRenderingContext2D) => void,
): Promise<string> {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  const halves: [string | null, number][] = [
    [left, 0],
    [right, w / 2],
  ];
  for (const [src, x] of halves) {
    ctx.fillStyle = colors[x === 0 ? 0 : 1];
    ctx.fillRect(x, 0, w / 2, h);
    if (!src) continue;
    const img = await loadImg(src);
    // cover-fit into the half
    const s = Math.max(w / 2 / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, w / 2, h);
    ctx.clip();
    ctx.drawImage(img, x + (w / 2 - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.restore();
  }
  overlay?.(ctx);
  return c.toDataURL('image/jpeg', 0.92);
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}
