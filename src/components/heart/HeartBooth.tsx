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
import { CountdownSprite, LiveVideo, ShotFlash, StatusDot } from '../shared';
import type { TabProps } from '../tabs';
import { PxIcon, Toast } from '../ui';

const CELLS = 9;
export const PINK = '#FFAFCC';
export const YELLOW = '#FFE99A';
const REVIEW_MS = 2200;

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

  useEffect(() => setVeil(phase === 'intro' ? 0.25 : phase === 'board' ? 0.45 : 0.6), [phase, setVeil]);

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
    const url = v ? captureFrame(v, 0.5, true, 960, 0.85) : null;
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
    const S = 720;
    const pairs = await Promise.all(
      left.map((l, i) =>
        composePair(l, right[i], S, S, [PINK, YELLOW], line ? (ctx) => drawHeartCell(ctx, i, S) : undefined),
      ),
    );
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

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-5 px-4 pb-8 pt-2" aria-label="Heart friend booth">
      {phase === 'intro' && (
        <motion.div className="pxpanel px-shadow flex max-w-[460px] flex-col items-center gap-4 text-center" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <Board left={blank()} right={blank()} size="min(58vw, 220px)" />
          <h1 className="text-[28px] font-semibold uppercase leading-[1.05] text-ink">{guest ? 'your friend made a heart' : 'heart booth'}</h1>
          <p className="max-w-[340px] text-[15px] leading-snug text-ink-soft">
            {guest
              ? 'You’re yellow, they’re pink. Pose along the heart line in each square and your hands finish the heart together.'
              : 'Nine squares, one big heart. You’re pink, your friend is yellow. Pose along the heart line in each square, then send the link so your friend fills in their half.'}
          </p>
          <div className="flex items-center gap-3 text-[14px] text-ink">
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-3.5 w-3.5" style={{ background: PINK, boxShadow: '0 0 0 2px #9A3E67' }} /> {guest ? 'your friend' : 'you'}
            </span>
            <span className="flex items-center gap-1.5">
              <i className="inline-block h-3.5 w-3.5" style={{ background: YELLOW, boxShadow: '0 0 0 2px #9A3E67' }} /> {guest ? 'you' : 'your friend'}
            </span>
          </div>
          <button type="button" className="pxbtn pxbtn-lg" onClick={() => void openBooth()} data-sfx="none">
            <PxIcon name="heart" size={18} /> {guest ? 'Join' : 'Make a heart'}
          </button>
        </motion.div>
      )}

      {phase === 'board' && (
        <>
          <div className="text-center">
            <h1 className="text-[22px] font-semibold uppercase text-ink">{allDone ? 'your heart is ready' : 'our heart'}</h1>
            <p className="mt-1 text-[15px] text-ink-soft">
              you {myCount}/9 · {guest ? 'them' : 'your friend'} {theirCount}/9
            </p>
          </div>
          <motion.div className="pxpanel px-shadow" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <Board left={left} right={right} size="min(calc(100vw - 84px), calc(100dvh - 380px), 520px)" showLine onCell={(i) => void startShooting(i)} mineSide={me} />
          </motion.div>
          <div className="flex flex-col items-center gap-3">
            {room.role === 'host' && room.link && !connected && (
              <div className="flex max-w-[92vw] items-center gap-2">
                <span className="pxinput max-w-[min(70vw,420px)] truncate text-[13px]">{room.link}</span>
                <button type="button" className="pxbtn pxbtn-sm" onClick={() => void copy()}>
                  <PxIcon name="share" size={13} /> Send link
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {myCount < CELLS && (
                <button type="button" className="pxbtn" onClick={() => void startShooting()} data-sfx="none">
                  <PxIcon name="camera" size={16} /> {myCount ? `Continue (${myCount}/9)` : 'Take my 9 photos'}
                </button>
              )}
              {allDone && (
                <>
                  <button type="button" className="pxchip px-2" aria-pressed={line} onClick={() => setLine((v) => !v)} data-sfx="select">
                    Heart line: {line ? 'On' : 'Off'}
                  </button>
                  <button type="button" className="pxbtn pxbtn-berry" onClick={() => void makePhoto()}>
                    <PxIcon name="magic-wand" size={15} /> Edit our photo
                  </button>
                </>
              )}
            </div>
            {myCount === CELLS && theirCount < CELLS && <p className="text-[14px] text-ink-soft">Keep this page open while your friend takes their half.</p>}
            <StatusDot on={connected}>{STATUS[room.status]}</StatusDot>
          </div>
        </>
      )}

      {phase === 'shoot' && (
        <>
          <div className="text-center">
            <h1 className="text-[22px] font-semibold uppercase text-ink">square {cell + 1} of 9</h1>
            <p className="mt-1 text-[15px] text-ink-soft">pose along the heart line</p>
          </div>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <motion.div className="pxpanel px-shadow" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="relative grid grid-cols-2 overflow-hidden" style={{ width: 'min(calc(100vw - 84px), calc(100dvh - 330px), 560px)', aspectRatio: '1' }}>
                {(['l', 'r'] as const).map((side) => {
                  const isMe = side === me;
                  const photo = side === 'l' ? left[cell] : right[cell];
                  const color = side === 'l' ? PINK : YELLOW;
                  return (
                    <div key={side} className="relative overflow-hidden" style={{ background: color }}>
                      {isMe ? (
                        <>
                          <LiveVideo ref={videoRef} stream={camera.stream} label="Your camera" className={videoReady ? '' : 'opacity-0'} />
                          <VideoReadyWatch video={videoRef} stream={camera.stream} onReady={setVideoReady} />
                          <AnimatePresence>
                            {shot.k === 'review' && photo && (
                              <motion.img key={`${cell}-${flash}`} src={photo} alt={`Your half of square ${cell + 1}`} className="absolute inset-0 h-full w-full object-cover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
                            )}
                          </AnimatePresence>
                        </>
                      ) : photo ? (
                        <img src={photo} alt="Your friend’s half" className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <div className="absolute inset-0 grid place-items-center p-2 text-center text-[14px] text-ink-soft">{guest ? 'their half' : 'your friend’s half'}</div>
                      )}
                      <span className="absolute bottom-2 left-2 bg-paper/85 px-1.5 text-[12px] uppercase tracking-wider text-ink">{isMe ? 'you' : 'friend'}</span>
                    </div>
                  );
                })}
                <HeartLine cell={cell} width={4} />
                <CountdownSprite n={shot.k === 'countdown' ? shot.n : null} id={`h${cell}`} />
                <ShotFlash k={flash} />
              </div>
            </motion.div>
            <div className="pxpanel hidden sm:block">
              <Board left={left} right={right} size="150px" showLine current={cell} mineSide={me} />
            </div>
          </div>

          <div className="flex min-h-[64px] items-center justify-center gap-3">
            {shot.k === 'ready' && (
              <button type="button" className="pxbtn" onClick={() => videoReady && setShot({ k: 'countdown', n: 3 })} disabled={!videoReady}>
                <PxIcon name="camera" size={16} /> Start
              </button>
            )}
            {shot.k === 'review' && (
              <>
                <button type="button" className="pxbtn pxbtn-cream" onClick={() => setShot({ k: 'countdown', n: 3 })} aria-label={`Retake square ${cell + 1}`}>
                  <PxIcon name="retake" size={15} /> Retake
                </button>
                <button type="button" className="pxbtn" onClick={nextCell} autoFocus>
                  {mine.filter(Boolean).length === CELLS ? 'Done' : 'Next'} <PxIcon name={mine.filter(Boolean).length === CELLS ? 'check' : 'arrow-right'} size={14} />
                </button>
              </>
            )}
          </div>
        </>
      )}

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

/** The 3 × 3 board: each square is pink (left) | yellow (right). */
function Board({
  left,
  right,
  size,
  showLine = true,
  current,
  onCell,
  mineSide,
}: {
  left: (string | null)[];
  right: (string | null)[];
  size: string;
  showLine?: boolean;
  current?: number;
  onCell?: (i: number) => void;
  mineSide?: 'l' | 'r';
}) {
  return (
    <div className="relative grid grid-cols-3 bg-white" style={{ width: size, aspectRatio: '1' }}>
      {Array.from({ length: CELLS }, (_, i) => {
        const inner = (
          <>
            {(['l', 'r'] as const).map((s) => {
              const src = s === 'l' ? left[i] : right[i];
              return (
                <span key={s} className="relative block h-full overflow-hidden" style={{ background: s === 'l' ? PINK : YELLOW }}>
                  {src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                </span>
              );
            })}
          </>
        );
        const cls = `relative grid grid-cols-2 ${current === i ? 'z-10 outline outline-[3px] outline-berry' : ''}`;
        const style = { boxShadow: 'inset 0 0 0 1.5px #fff' };
        const mineDone = mineSide && (mineSide === 'l' ? left[i] : right[i]);
        return onCell ? (
          <button key={i} type="button" className={cls} style={style} onClick={() => onCell(i)} aria-label={`Square ${i + 1}${mineDone ? ', retake your half' : ', take your half'}`}>
            {inner}
          </button>
        ) : (
          <div key={i} className={cls} style={style}>
            {inner}
          </div>
        );
      })}
      {showLine && <HeartLine />}
    </div>
  );
}

/** Draw the dashed heart segment for one square onto its photo. */
function drawHeartCell(ctx: CanvasRenderingContext2D, i: number, S: number) {
  ctx.save();
  ctx.scale(S / 100, S / 100);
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
