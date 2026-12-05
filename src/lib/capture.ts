import { makeCanvas } from './util';

/** Longest side of each stored capture. */
const MAX_SIDE = 1200;

/**
 * Grab the current video frame, center-crop it to `aspect` (w/h) and return
 * a JPEG data URL. The live preview is mirrored with CSS (selfie view), but
 * the raw frame is the true image, so the saved photo reads correctly.
 */
export function captureFrame(video: HTMLVideoElement, aspect: number): string | null {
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

  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const outW = Math.round(sw * scale);
  const outH = Math.round(sh * scale);
  const c = makeCanvas(outW, outH);
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
  return c.toDataURL('image/jpeg', 0.92);
}
