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
import { Toast } from '../ui';

const CELLS = 9;
export const PINK = '#FFAFCC';
export const YELLOW = '#FFE99A';
/** Seconds per photo and per countdown number, the same pace as the Xmas booth. */
const POSE = 3.3;
const TICK = 0.75;
const COUNT_FROM = 3;
/** Pink then yellow in every square: 18 turns. */
const TURNS = CELLS * 2;
/** Each square is 1:1, so each person's half is 1:2. */
const HALF_ASPECT = 1 / 2;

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
const blank = () => Array<string | null>(CELLS).fill(null);
/** Turn k: square k / 2, pink (host) first, then yellow (friend). */
const turnOf = (k: number) => ({ cell: Math.floor(k / 2), side: (k % 2 ? 'r' : 'l') as 'l' | 'r' });

export function HeartBooth({ setVeil, setHome }: TabProps) {
  const camera = useCamera();
  const [phase, setPhase] = useState<Phase>('intro');
  const [left, setLeft] = useState(blank); // the host: pink
  const [right, setRight] = useState(blank); // the friend: yellow
  const [turn, setTurn] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [flash, setFlash] = useState<{ k: number; cell: number; side: 'l' | 'r' } | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [line, setLine] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [printOut, setPrintOut] = useState<{ strip: string; final: Blob; format: Format } | null>(null);
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'rounded' }));
  const [toast, setToast] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const begin = useRef<() => void>(() => undefined);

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
    } else if (m.t === 'go') begin.current();
    else if (m.t === 'full') setToast('That booth already has two people');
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
  const shooting = phase === 'shoot';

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
    setHome(phase === 'intro' || phase === 'shoot' ? undefined : () => leaveRef.current());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, setHome]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const startCamera = async () => {
    const ok = await camera.start();
    setGate(!ok);
  };

  const openBooth = async () => {
    unlockAudio();
    setPhase('board');
    void startCamera();
    await room.open();
  };

  // ---- shooting together: 3-2-1, then pink, yellow, pink, yellow… ----
  const capture = useCallback(
    (cell: number) => {
      const v = videoRef.current;
      const url = v ? captureFrame(v, HALF_ASPECT, true, 960, 0.85) : null;
      if (!url) return;
      setMine((h) => {
        const n = [...h];
        n[cell] = url;
        return n;
      });
      room.send({ t: 'half', side: me, i: cell, data: url });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me],
  );
  const captureRef = useRef(capture);
  captureRef.current = capture;
  const meRef = useRef(me);
  meRef.current = me;

  begin.current = () => {
    unlockAudio();
    setLeft(blank());
    setRight(blank());
    setTurn(0);
    setProgress(0);
    setCount(COUNT_FROM);
    setPhase('shoot');
  };

  const startTogether = () => {
    if (!connected) return;
    room.send({ t: 'go' });
    setTimeout(() => begin.current(), Math.min(400, room.rtt() / 2));
  };

  useEffect(() => {
    if (!shooting) return;
    let raf = 0;
    const t0 = performance.now();
    const intro = COUNT_FROM * TICK;
    let lastCount = -1;
    let done = 0; // turns finished
    let ticked = -1;
    const loop = () => {
      const e = (performance.now() - t0) / 1000;
      if (e < intro) {
        const c = COUNT_FROM - Math.floor(e / TICK);
        if (c !== lastCount) {
          lastCount = c;
          setCount(c);
          sfx.tick(c);
        }
      } else {
        if (lastCount !== 0) {
          lastCount = 0;
          setCount(null);
        }
        const k = Math.floor((e - intro) / POSE);
        while (done < Math.min(k, TURNS)) {
          const { cell, side } = turnOf(done);
          if (side === meRef.current) captureRef.current(cell);
          sfx.shutter();
          setFlash({ k: done, cell, side });
          done++;
        }
        if (done >= TURNS) {
          sfx.chime();
          camera.stop();
          setPhase('board');
          return;
        }
        const p = ((e - intro) % POSE) / POSE;
        if (p > 0.78 && ticked !== done) {
          ticked = done;
          sfx.tick(1);
        }
        setTurn(done);
        setProgress(p);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shooting]);

  // ---- the finished grid ----
  const makePhoto = async () => {
    const W = 960;
    const H = 960;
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

  const again = () => {
    void startCamera();
    setLeft(blank());
    setRight(blank());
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

  const cur = turnOf(Math.min(turn, TURNS - 1));
  const myTurn = shooting && count === null && cur.side === me;
  const camOn = !!camera.stream;
  // where my live camera shows: the first square while waiting, my half of the current square while shooting
  const nextMine = mine.findIndex((m, i) => !m && i >= cur.cell);
  const liveCell = shooting ? (nextMine < 0 ? undefined : nextMine) : phase === 'board' && !allDone && camOn ? 0 : undefined;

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
      ? 'You’re yellow, they’re pink. You take turns in every square, pink then yellow, and your two halves finish the heart together.'
      : 'You’re pink, your friend is yellow. Send them the link, then shoot together: pink, yellow, square by square, until the heart is whole.';
  } else if (shooting) {
    if (count !== null) {
      title = ['get', 'ready'];
      sub = 'Pink goes first in square 1…';
    } else {
      title = ['square', `${cur.cell + 1} of 9`];
      sub = myTurn ? 'Your turn! Pose along the heart line before the timer fills up.' : 'Your friend’s turn. Get ready, you’re next.';
    }
  } else if (allDone) {
    title = ['your heart', 'is ready'];
    sub = 'Both halves are in. Turn the heart line on or off, then make it yours in the editor.';
  } else {
    title = ['our', 'heart'];
    sub = connected
      ? guest
        ? 'You’re both here. Your friend starts the booth, so get comfy in the yellow half.'
        : 'You’re both here! Start whenever you’re ready, the photos switch between you every few seconds.'
      : guest
        ? 'Connecting you to your friend’s booth…'
        : 'Send the link to your friend. Once they open it you can start together.';
  }

  const boardW = 'min(calc(100vw - 32px), 640px, calc(100dvh - 150px))';

  return (
    <section className="flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-8" aria-label="Heart friend booth">
      <p className="sr-only" aria-live="assertive">
        {count ? String(count) : myTurn ? `Your turn, square ${cur.cell + 1}` : ''}
      </p>
      <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-6 lg:flex-row lg:justify-between lg:gap-10">
        {/* left: the words and the buttons */}
        <motion.div
          className="w-full max-w-[440px] rounded-3xl bg-paper/85 p-6 shadow-[0_10px_40px_rgba(107,39,71,.15)] backdrop-blur-sm lg:max-w-[380px] lg:p-8"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark">heart booth</span>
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

          {shooting && (
            <div className="mt-5" aria-hidden="true">
              <div className="flex gap-1">
                {Array.from({ length: TURNS }, (_, k) => (
                  <i key={k} className="relative h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: k % 2 ? 'rgba(232,196,80,.3)' : 'rgba(226,133,164,.3)' }}>
                    <b className="absolute inset-y-0 left-0" style={{ background: k % 2 ? '#E8C450' : '#E285A4', width: `${(k < turn ? 1 : k === turn && count === null ? progress : 0) * 100}%` }} />
                  </i>
                ))}
              </div>
            </div>
          )}

          {phase !== 'intro' && !shooting && (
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
                {guest ? 'Join' : 'Start the booth'}
              </button>
            )}

            {phase === 'board' && (
              <>
                {allDone ? (
                  <>
                    <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => void makePhoto()}>
                      Edit our photo
                    </button>
                    <button type="button" className="pxchip w-full" aria-pressed={line} onClick={() => setLine((v) => !v)} data-sfx="select">
                      Heart line on the photo: {line ? 'On' : 'Off'}
                    </button>
                    {!guest && connected && (
                      <button type="button" className="pxlink self-start px-0" onClick={again}>
                        Take them again
                      </button>
                    )}
                  </>
                ) : (
                  !guest && (
                    <button type="button" className="pxbtn pxbtn-lg w-full" onClick={startTogether} disabled={!connected || !videoReady} data-sfx="none">
                      Start together
                    </button>
                  )
                )}
                {room.role === 'host' && room.link && !connected && (
                  <div className="rounded-2xl bg-blush/50 p-3">
                    <button type="button" className="pxbtn pxbtn-soft w-full" onClick={() => void copy()}>
                      Send the link
                    </button>
                    <p className="mt-2 break-all text-[13px] text-ink-soft">{room.link}</p>
                  </div>
                )}
                {!camOn && !allDone && (
                  <button type="button" className="pxlink self-start px-0" onClick={() => void startCamera()}>
                    Turn on my camera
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
              current={shooting ? cur.cell : liveCell}
              activeSide={shooting && count === null ? cur.side : undefined}
              timer={shooting && count === null ? progress : null}
              mineSide={phase === 'intro' ? undefined : me}
              liveCell={liveCell}
              live={
                <>
                  <LiveVideo ref={videoRef} stream={camera.stream} label="Your camera" className={videoReady ? '' : 'opacity-0'} />
                  <VideoReadyWatch video={videoRef} stream={camera.stream} onReady={setVideoReady} />
                </>
              }
              flash={flash}
              overlay={shooting ? <CountdownSprite n={count} id="heart" plain /> : null}
            />
          </div>
        </motion.div>
      </div>

      <PermissionGate open={gate} status={camera.status} error={camera.error} onAllow={() => void startCamera()} onClose={() => setGate(false)} />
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

/** The 3 × 3 board of square cells, each pink (left) | yellow (right), with one heart across it. */
function Board({
  left,
  right,
  current,
  activeSide,
  timer,
  mineSide,
  liveCell,
  live,
  flash,
  overlay,
}: {
  left: (string | null)[];
  right: (string | null)[];
  current?: number;
  /** The half whose turn it is. */
  activeSide?: 'l' | 'r';
  timer: number | null;
  mineSide?: 'l' | 'r';
  /** The square where my half shows the live camera. */
  liveCell?: number;
  live: React.ReactNode;
  flash: { k: number; cell: number; side: 'l' | 'r' } | null;
  /** Drawn over the whole current square (countdown). */
  overlay?: React.ReactNode;
}) {
  return (
    <div className="relative grid grid-cols-3 gap-[6px] overflow-hidden rounded-[12px]" style={{ aspectRatio: '1 / 1' }}>
      {Array.from({ length: CELLS }, (_, i) => {
        const isCurrent = current === i;
        return (
          <div key={i} className={`relative grid grid-cols-2 overflow-hidden ${isCurrent ? 'z-10 ring-[3px] ring-inset ring-berry' : ''}`}>
            {(['l', 'r'] as const).map((s) => {
              const src = s === 'l' ? left[i] : right[i];
              const isLive = liveCell === i && s === mineSide && !src;
              const active = isCurrent && activeSide === s;
              return (
                <span key={s} className="relative block h-full overflow-hidden" style={{ background: s === 'l' ? PINK : YELLOW }}>
                  {isLive ? live : src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  {active && (
                    <>
                      <span className="pointer-events-none absolute inset-0 z-10 ring-[3px] ring-inset ring-white/90" aria-hidden="true" />
                      {s !== mineSide && !src && (
                        <span className="absolute inset-0 grid place-items-center px-1 text-center font-display text-[12px] font-bold text-ink/70 sm:text-[14px]">your friend</span>
                      )}
                      {timer !== null && (
                        <span className="absolute inset-x-0 bottom-0 z-10 h-1.5 bg-white/40" aria-hidden="true">
                          <span className="block h-full bg-white" style={{ width: `${timer * 100}%` }} />
                        </span>
                      )}
                    </>
                  )}
                  {flash && flash.cell === i && flash.side === s && (
                    <motion.span key={`f${flash.k}`} className="pointer-events-none absolute inset-0 z-20 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} aria-hidden="true" />
                  )}
                </span>
              );
            })}
            {isCurrent && overlay}
          </div>
        );
      })}
      <HeartLine width={4} className="z-20" />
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
