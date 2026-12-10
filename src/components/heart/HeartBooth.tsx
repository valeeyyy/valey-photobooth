import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCamera } from '../../hooks/useCamera';
import { captureFrame, composePair } from '../../lib/capture';
import type { DateStamp, Format } from '../../lib/compose';
import { computeLayout, HEART_LAYOUT } from '../../lib/layout';
import { useRoom, shareLink, type Msg, type RoomStatus } from '../../lib/room';
import { sfx, unlockAudio } from '../../lib/sound';
import { stampDate } from '../../lib/util';
import { Editor } from '../editor/Editor';
import { PermissionGate } from '../PermissionGate';
import { PrintOut } from '../PrintOut';
import { CountdownSprite, LiveVideo, StatusDot } from '../shared';
import type { TabProps } from '../tabs';
import { PxIcon, Toast } from '../ui';

const CELLS = 9;
export const PINK = '#FFAFCC';
export const YELLOW = '#FFE99A';
const REVIEW_MS = 2200;
/** Each square is 4:3, so each person's half is 2:3. */
const CELL_ASPECT = 4 / 3;
const HALF_ASPECT = CELL_ASPECT / 2;

/** A heart drawn across the whole 3 × 3 board, in a 300 × 300 box. */
export const HEART_PATH = (() => {
  const s = 8.5;
  const cy = 128;
  const pts: string[] = [];
  for (let k = 0; k <= 160; k++) {
    const t = (k / 160) * Math.PI * 2;
    const x = 150 + 16 * Math.pow(Math.sin(t), 3) * s;
    const y = cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s;
    pts.push(`${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(' ') + 'Z';
})();

/** The heart line over a board (cell = null) or over one cell. */
export function HeartLine({ cell = null, width = 2.5, className = '' }: { cell?: number | null; width?: number; className?: string }) {
  const vb = cell === null ? '0 0 300 300' : `${(cell % 3) * 100} ${Math.floor(cell / 3) * 100} 100 100`;
  return (
    <svg viewBox={vb} preserveAspectRatio="none" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden="true">
      <path d={HEART_PATH} fill="none" stroke="#fff" strokeWidth={width} strokeDasharray={`${width * 3} ${width * 2.4}`} strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ filter: 'drop-shadow(0 1px 0 rgba(154,62,103,.35))' }} />
    </svg>
  );
}

const STATUS: Record<RoomStatus, string> = {
  idle: 'not connected',
  opening: 'opening your booth…',
  waiting: 'waiting for your friend to open the link',
  connecting: 'connecting…',
  connected: 'your friend is here',
  left: 'your friend left · they can come back with the same link',
  nohost: 'waiting for your friend’s booth to open…',
  error: 'couldn’t connect · check your connection',
};

type Phase = 'intro' | 'board' | 'shoot' | 'editor';
type Shot = { k: 'ready' } | { k: 'countdown'; n: number } | { k: 'review' };
const blank = () => Array<string | null>(CELLS).fill(null);

export function HeartBooth({ setVeil, setHome }: TabProps) {
  const camera = useCamera();
  const [phase, setPhase] = useState<Phase>('intro');
  const [left, setLeft] = useState(blank); // the host: pink
  const [right, setRight] = useState(blank); // the friend: yellow
  const [cell, setCell] = useState(0);
  const [shot, setShot] = useState<Shot>({ k: 'ready' });
  const [flash, setFlash] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [line, setLine] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [printOut, setPrintOut] = useState<{ strip: string; final: Blob; format: Format } | null>(null);
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'rounded' }));
  const [toast, setToast] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const onMessage = useCallback((m: Msg) => {
    if (m.t === 'half' && typeof m.i === 'number' && m.i >= 0 && m.i < CELLS) {
      const i = m.i;
      const data = typeof m.data === 'string' ? m.data : null;
      // the other person's halves: the host's are left, the friend's right
      (m.side === 'l' ? setLeft : setRight)((h) => {
        const n = [...h];
        n[i] = data;
        return n;
      });
    } else if (m.t === 'full') setToast('That booth already has two people');
  }, []);

  const mineRef = useRef<(string | null)[]>([]);
  const room = useRoom({
    prefix: 'heart',
    tab: 'heart',
    video: false,
    onMessage,
    onConnect: () => {
      sfx.joined();
      // send everything taken so far
      mineRef.current.forEach((data, i) => data && room.send({ t: 'half', side: me, i, data }));
    },
  });
  const me: 'l' | 'r' = room.role === 'host' ? 'l' : 'r';
  const mine = me === 'l' ? left : right;
  const theirs = me === 'l' ? right : left;
  mineRef.current = mine;
  const setMine = me === 'l' ? setLeft : setRight;
  const guest = room.role === 'guest';
  const connected = room.status === 'connected';
  const myCount = mine.filter(Boolean).length;
  const theirCount = theirs.filter(Boolean).length;
  const allDone = myCount === CELLS && theirCount === CELLS;

  useEffect(() => setVeil(phase === 'intro' ? 0.2 : phase === 'editor' ? 0.6 : 0.3), [phase, setVeil]);

  const leave = useCallback(() => {
    room.close();
    camera.stop();
    setLeft(blank());
    setRight(blank());
    setPhase('intro');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    setHome(phase === 'intro' ? undefined : phase === 'shoot' ? () => stopShooting() : () => leaveRef.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, setHome]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const openBooth = async () => {
    unlockAudio();
    setPhase('board');
    await room.open();
  };

  // ---- shooting my nine halves ----
  const startShooting = async (at?: number) => {
    unlockAudio();
    const ok = await camera.start();
    if (!ok) {
      setGate(true);
      return;
    }
    setGate(false);
    const first = at ?? mine.findIndex((m) => !m);
    setCell(first < 0 ? 0 : first);
    setShot({ k: 'ready' });
    setVideoReady(false);
    setPhase('shoot');
  };
  function stopShooting() {
    camera.stop();
    setPhase('board');
  }

  const capture = useCallback(() => {
    const v = videoRef.current;
    const url = v ? captureFrame(v, HALF_ASPECT, true, 960, 0.85) : null;
    if (!url) {
      setTimeout(capture, 150);
      return;
    }
    setMine((h) => {
      const n = [...h];
      n[cell] = url;
      return n;
    });
    room.send({ t: 'half', side: me, i: cell, data: url });
    setFlash((k) => k + 1);
    sfx.shutter();
    setShot({ k: 'review' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cell, me]);

  useEffect(() => {
    if (shot.k !== 'countdown') return;
    sfx.tick(shot.n);
    const t = setTimeout(() => (shot.n > 1 ? setShot({ k: 'countdown', n: shot.n - 1 }) : capture()), 1000);
    return () => clearTimeout(t);
  }, [shot, capture]);

  const nextCell = useCallback(() => {
    if (shot.k !== 'review') return;
    const after = [...Array(CELLS).keys()].map((k) => (cell + 1 + k) % CELLS).find((k) => !mineRef.current[k]);
    if (after === undefined) {
      sfx.chime();
      stopShooting();
      return;
    }
    setCell(after);
    setShot({ k: 'countdown', n: 3 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot.k, cell]);

  useEffect(() => {
    if (shot.k !== 'review') return;
    const t = setTimeout(nextCell, REVIEW_MS);
    return () => clearTimeout(t);
  }, [shot.k, nextCell]);

  // ---- the finished grid ----
  const makePhoto = async () => {
    const W = 960;
    const H = 720;
    const pairs = await Promise.all(
      left.map((l, i) =>
        composePair(l, right[i], W, H, [PINK, YELLOW], line ? (ctx) => drawHeartCell(ctx, i, W, H) : undefined),
      ),
    );
    camera.stop();
    setPhotos(pairs);
    setPrintOut(null);
    setPhase('editor');
  };

  const copy = async () => {
    const msg = await shareLink(room.link, 'make a heart photo with me ♥');
    if (msg) setToast(msg);
  };

  const layout = useMemo(() => computeLayout(HEART_LAYOUT), []);

  if (phase === 'editor') {
    return (
      <>
        <Editor photos={photos} layout={layout} stamp={stamp} onStamp={setStamp} onStartOver={() => setPhase('board')} onPrint={setPrintOut} initialBackground="scene-valentine" />
        <AnimatePresence>
          {printOut && (
            <PrintOut
              key={printOut.strip}
              strip={printOut.strip}
              aspect={layout.w / layout.h}
              final={printOut.final}
              filename={`heart-booth-${Date.now()}.png`}
              onBack={() => setPrintOut(null)}
              onNew={() => leaveRef.current()}
              newLabel="New heart"
            />
          )}
        </AnimatePresence>
      </>
    );
  }

  const shooting = phase === 'shoot';
  const legend = (
    <div className="flex items-center gap-4 text-[15px] text-ink">
      <span className="flex items-center gap-2">
        <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: PINK, boxShadow: '0 0 0 1.5px #9A3E67' }} /> {guest ? 'your friend' : 'you'}
      </span>
      <span className="flex items-center gap-2">
        <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: YELLOW, boxShadow: '0 0 0 1.5px #9A3E67' }} /> {guest ? 'you' : 'your friend'}
      </span>
    </div>
  );

  let title: string[];
  let sub: string;
  if (phase === 'intro') {
    title = guest ? ['your friend', 'saved you', 'a half'] : ['nine squares', 'one heart'];
    sub = guest
      ? 'You’re yellow, they’re pink. Pose along the heart line in each square and your two halves finish the heart together.'
      : 'You take the pink side of every square, your friend takes the yellow side. Pose along the heart line, then send the link so they can fill in their half.';
  } else if (shooting) {
    title = ['square', `${cell + 1} of 9`];
    sub =
      shot.k === 'countdown'
        ? 'Hold still…'
        : shot.k === 'review'
          ? 'Nice! Moving to the next square…'
          : 'Line yourself up with the heart in the glowing square, then press start.';
  } else if (allDone) {
    title = ['your heart', 'is ready'];
    sub = 'Both halves are in. Turn the heart line on or off, then make it yours in the editor.';
  } else {
    title = ['our', 'heart'];
    sub =
      myCount === CELLS
        ? 'Your half is done. Keep this page open while your friend takes theirs.'
        : 'Tap any square to take or retake your half, or start from the first empty one.';
  }

  const boardW = 'min(calc(100vw - 32px), 680px, calc((100dvh - 150px) * 4 / 3))';

  return (
    <section className="flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-8" aria-label="Heart friend booth">
      <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-6 lg:flex-row lg:justify-between lg:gap-10">
        {/* left: the words and the buttons */}
        <motion.div
          className="w-full max-w-[440px] rounded-3xl bg-paper/85 p-6 shadow-[0_10px_40px_rgba(107,39,71,.15)] backdrop-blur-sm lg:max-w-[380px] lg:p-8"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark"><PxIcon name="heart" size={14} /> heart booth</span>
          <AnimatePresence mode="wait">
            <motion.h1
              key={title.join('|')}
              className="mt-3 font-display text-[40px] font-bold uppercase leading-[0.95] text-ink sm:text-[48px]"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              {title.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </motion.h1>
          </AnimatePresence>
          <p className="mt-4 text-[16px] leading-relaxed text-ink-soft" aria-live="polite">
            {sub}
          </p>

          {phase !== 'intro' && (
            <div className="mt-4 flex items-center gap-4 text-[15px] font-bold text-ink">
              <span className="flex items-center gap-2">
                <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: me === 'l' ? PINK : YELLOW, boxShadow: '0 0 0 1.5px #9A3E67' }} /> you {myCount}/9
              </span>
              <span className="flex items-center gap-2">
                <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: me === 'l' ? YELLOW : PINK, boxShadow: '0 0 0 1.5px #9A3E67' }} /> {guest ? 'them' : 'friend'} {theirCount}/9
              </span>
            </div>
          )}
          {phase === 'intro' && <div className="mt-4">{legend}</div>}

          <div className="mt-6 flex flex-col gap-3">
            {phase === 'intro' && (
              <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => void openBooth()} data-sfx="none">
                <PxIcon name="heart" size={18} /> {guest ? 'Join' : 'Start the booth'}
              </button>
            )}

            {phase === 'board' && (
              <>
                {myCount < CELLS && (
                  <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => void startShooting()} data-sfx="none">
                    <PxIcon name="camera" size={18} /> {myCount ? `Continue (${myCount}/9)` : 'Take my 9 photos'}
                  </button>
                )}
                {allDone && (
                  <>
                    <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => void makePhoto()}>
                      <PxIcon name="magic-wand" size={17} /> Edit our photo
                    </button>
                    <button type="button" className="pxchip w-full" aria-pressed={line} onClick={() => setLine((v) => !v)} data-sfx="select">
                      Heart line on the photo: {line ? 'On' : 'Off'}
                    </button>
                  </>
                )}
                {room.role === 'host' && room.link && !connected && (
                  <div className="rounded-2xl bg-blush/50 p-3">
                    <button type="button" className="pxbtn w-full" onClick={() => void copy()}>
                      <PxIcon name="share" size={15} /> Send the link
                    </button>
                    <p className="mt-2 break-all text-[13px] text-ink-soft">{room.link}</p>
                  </div>
                )}
              </>
            )}

            {shooting && (
              <>
                {shot.k === 'ready' && (
                  <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => videoReady && setShot({ k: 'countdown', n: 3 })} disabled={!videoReady}>
                    <PxIcon name="camera" size={18} /> Start
                  </button>
                )}
                {shot.k === 'review' && (
                  <div className="grid grid-cols-2 gap-3">
                    <button type="button" className="pxbtn pxbtn-cream w-full" onClick={() => setShot({ k: 'countdown', n: 3 })} aria-label={`Retake square ${cell + 1}`}>
                      <PxIcon name="retake" size={15} /> Retake
                    </button>
                    <button type="button" className="pxbtn w-full" onClick={nextCell} autoFocus>
                      {myCount === CELLS ? 'Done' : 'Next'} <PxIcon name={myCount === CELLS ? 'check' : 'arrow-right'} size={14} />
                    </button>
                  </div>
                )}
                {shot.k !== 'countdown' && (
                  <button type="button" className="text-left text-[15px] font-bold text-rose-dark underline-offset-4 hover:underline" onClick={stopShooting}>
                    ← Back to the board
                  </button>
                )}
              </>
            )}

            {phase !== 'intro' && <StatusDot on={connected}>{STATUS[room.status]}</StatusDot>}
          </div>
        </motion.div>

        {/* right: the board, where the photos are taken */}
        <motion.div className="relative flex flex-1 items-center justify-center" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
          <div className="relative rounded-[18px] bg-white p-2 shadow-[0_0_0_2px_#6B2747,10px_12px_0_rgba(107,39,71,.16)]" style={{ width: boardW }}>
            <Board
              left={left}
              right={right}
              current={shooting ? cell : undefined}
              mineSide={phase === 'intro' ? undefined : me}
              onCell={phase === 'board' ? (i) => void startShooting(i) : shooting && shot.k !== 'countdown' ? (i) => { setCell(i); setShot({ k: 'ready' }); } : undefined}
              live={
                shooting
                  ? (
                    <>
                      <LiveVideo ref={videoRef} stream={camera.stream} label="Your camera" className={videoReady ? '' : 'opacity-0'} />
                      <VideoReadyWatch video={videoRef} stream={camera.stream} onReady={setVideoReady} />
                      <AnimatePresence>
                        {shot.k === 'review' && mine[cell] && (
                          <motion.img key={`${cell}-${flash}`} src={mine[cell]!} alt={`Your half of square ${cell + 1}`} className="absolute inset-0 h-full w-full object-cover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
                        )}
                      </AnimatePresence>
                    </>
                  )
                  : null
              }
              overlay={
                shooting ? (
                  <>
                    <CountdownSprite n={shot.k === 'countdown' ? shot.n : null} id={`h${cell}`} plain />
                    {flash > 0 && (
                      <motion.span key={`f${flash}`} className="pointer-events-none absolute inset-0 z-20 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} aria-hidden="true" />
                    )}
                  </>
                ) : null
              }
            />
          </div>
        </motion.div>
      </div>

      <PermissionGate open={gate} status={camera.status} error={camera.error} onAllow={() => void startShooting()} onClose={() => setGate(false)} />
      <Toast message={toast} />
    </section>
  );
}

function VideoReadyWatch({ video, stream, onReady }: { video: React.RefObject<HTMLVideoElement>; stream: MediaStream | null; onReady: (b: boolean) => void }) {
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const f = () => onReady(v.videoWidth > 0);
    f();
    v.addEventListener('loadedmetadata', f);
    v.addEventListener('playing', f);
    return () => {
      v.removeEventListener('loadedmetadata', f);
      v.removeEventListener('playing', f);
    };
  }, [video, stream, onReady]);
  return null;
}

/** The 3 × 3 board of 4:3 squares, each pink (left) | yellow (right), with one heart across it. */
function Board({
  left,
  right,
  current,
  onCell,
  mineSide,
  live,
  overlay,
}: {
  left: (string | null)[];
  right: (string | null)[];
  current?: number;
  onCell?: (i: number) => void;
  mineSide?: 'l' | 'r';
  /** What fills my half of the current square (the live camera). */
  live?: React.ReactNode;
  /** Drawn over the whole current square (countdown, flash). */
  overlay?: React.ReactNode;
}) {
  return (
    <div className="relative grid grid-cols-3 gap-[6px] overflow-hidden rounded-[12px]" style={{ aspectRatio: '4 / 3' }}>
      {Array.from({ length: CELLS }, (_, i) => {
        const isCurrent = current === i;
        const inner = (
          <>
            {(['l', 'r'] as const).map((s) => {
              const src = s === 'l' ? left[i] : right[i];
              const isLive = isCurrent && live && s === mineSide;
              return (
                <span key={s} className="relative block h-full overflow-hidden" style={{ background: s === 'l' ? PINK : YELLOW }}>
                  {isLive ? live : src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                </span>
              );
            })}
            {isCurrent && overlay}
          </>
        );
        const cls = `relative grid grid-cols-2 overflow-hidden ${isCurrent ? 'z-10 ring-[3px] ring-inset ring-berry' : ''} ${onCell ? 'cursor-pointer transition hover:brightness-[1.04]' : ''}`;
        const mineDone = mineSide && (mineSide === 'l' ? left[i] : right[i]);
        return onCell ? (
          <button key={i} type="button" className={cls} onClick={() => onCell(i)} aria-label={`Square ${i + 1}${mineDone ? ', retake your half' : ', take your half'}`}>
            {inner}
          </button>
        ) : (
          <div key={i} className={cls}>
            {inner}
          </div>
        );
      })}
      <HeartLine width={3.5} className="z-20" />
    </div>
  );
}

/** Draw the dashed heart segment for one square onto its photo. */
function drawHeartCell(ctx: CanvasRenderingContext2D, i: number, W: number, H: number) {
  ctx.save();
  ctx.scale(W / 100, H / 100);
  ctx.translate(-(i % 3) * 100, -Math.floor(i / 3) * 100);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.setLineDash([7, 5.5]);
  ctx.shadowColor = 'rgba(154,62,103,.35)';
  ctx.shadowOffsetY = 0.6;
  ctx.stroke(new Path2D(HEART_PATH));
  ctx.restore();
}
