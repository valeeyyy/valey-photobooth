import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCamera } from '../../hooks/useCamera';
import { captureFrame, composePair } from '../../lib/capture';
import type { DateStamp } from '../../lib/compose';
import type { StripLayout } from '../../lib/layout';
import type { EditPatch } from '../editor/Editor';
import { computeLayout, HEART_LAYOUT } from '../../lib/layout';
import { useRoom, shareLink, type Msg, type RoomStatus } from '../../lib/room';
import { sfx, unlockAudio } from '../../lib/sound';
import { stampDate } from '../../lib/util';
import { Editor } from '../editor/Editor';
import { useSharedEdit } from '../editor/useSharedEdit';
import { PrinterMachine } from '../PrinterMachine';
import { canShareFiles, downloadBlob } from '../../lib/export';
import { PermissionGate } from '../PermissionGate';
import { CARD } from '../Setup';
import { forgetCameraConsent, hasCameraConsent, rememberCameraConsent } from '../../lib/cameraConsent';
import { LiveVideo, PanelSkeleton, StatusDot } from '../shared';
import type { TabProps } from '../tabs';
import { PxIcon, Toast } from '../ui';

const CELLS = 9;
export const PINK = '#FFAFCC';
export const YELLOW = '#FFE99A';
/** Seconds per photo (the timer under the half), the same pace as Classic. */
const POSE = 3.3;
/** Seconds each photo stays up so the person who took it can retake it. */
const REVIEW = 2.6;
type Stage = 'shoot' | 'review';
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
  waiting: 'waiting for your lover to open the link',
  connecting: 'connecting…',
  connected: 'your lover is here',
  left: 'your lover left · they can come back with the same link',
  nohost: 'waiting for your lover’s booth to open…',
  error: 'couldn’t connect · check your connection',
};

type Phase = 'intro' | 'board' | 'shoot' | 'result' | 'printing' | 'printed' | 'editor';
/** The finished heart, with and without the heart line: 9 square photos and the printed sheet. */
type Made = { on: { pairs: string[]; sheet: string }; off: { pairs: string[]; sheet: string } };
/** Seconds the finished board stays still before it goes to the printer, like Classic. */
const RESULT_PAUSE = 2.2;
const blank = () => Array<string | null>(CELLS).fill(null);
/** Turn k: square k / 2, pink (host) first, then yellow (their lover). */
const turnOf = (k: number) => ({ cell: Math.floor(k / 2), side: (k % 2 ? 'r' : 'l') as 'l' | 'r' });

export function HeartBooth({ setVeil, setHome }: TabProps) {
  const camera = useCamera();
  const [phase, setPhase] = useState<Phase>('intro');
  const [left, setLeft] = useState(blank); // the host: pink
  const [right, setRight] = useState(blank); // the lover: yellow
  const [turn, setTurn] = useState(0);
  const [stage, setStage] = useState<Stage>('shoot');
  /** Bumped on every step so the timer restarts, even for a retake of the same turn. */
  const [stepKey, setStepKey] = useState(0);
  const [progress, setProgress] = useState(0);
  const [flash, setFlash] = useState<{ k: number; cell: number; side: 'l' | 'r' } | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [line, setLine] = useState(true);
  const [made, setMade] = useState<Made | null>(null);
  const madeRef = useRef(made);
  madeRef.current = made;
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'rounded' }));
  const [toast, setToast] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const step = useRef<(k: number, st: Stage, send: boolean) => void>(() => undefined);
  const openEditorRef = useRef<(send: boolean) => void>(() => undefined);
  const againRef = useRef<(send: boolean) => void>(() => undefined);
  const receiveEdit = useRef<(p: EditPatch) => void>(() => undefined);

  const onMessage = useCallback((m: Msg) => {
    if (m.t === 'half' && typeof m.i === 'number' && m.i >= 0 && m.i < CELLS) {
      const i = m.i;
      const data = typeof m.data === 'string' ? m.data : null;
      // the other person's halves: the host's are left, their lover's right
      (m.side === 'l' ? setLeft : setRight)((h) => {
        const n = [...h];
        n[i] = data;
        return n;
      });
    } else if (m.t === 'step' && typeof m.k === 'number') step.current(m.k, m.st === 'review' ? 'review' : 'shoot', false);
    else if (m.t === 'line') setLine(!!m.v);
    else if (m.t === 'edit-open') openEditorRef.current(false);
    else if (m.t === 'again') againRef.current(false);
    else if (m.t === 'edit' && m.patch && typeof m.patch === 'object') receiveEdit.current(m.patch as EditPatch);
    else if (m.t === 'full') setToast('That booth already has two people');
  }, []);

  const mineRef = useRef<(string | null)[]>([]);
  const room = useRoom({
    prefix: 'heart',
    tab: 'heart',
    // live video too, so each of you can watch the other pose on their turn
    video: true,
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
  const edit = useSharedEdit(room.send);
  receiveEdit.current = edit.receive;

  useEffect(() => setVeil(phase === 'intro' ? 0.2 : phase === 'editor' ? 0.6 : 0.3), [phase, setVeil]);
  const layout = useMemo(() => computeLayout(HEART_LAYOUT), []);
  const busyPhase = phase === 'intro' || phase === 'shoot' || phase === 'result' || phase === 'printing';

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
    setHome(busyPhase ? undefined : () => leaveRef.current());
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
    if (!ok) forgetCameraConsent();
  };

  /** The camera popup shows only until the camera has been allowed once, in any tab. */
  const pendingCamera = useRef<(() => Promise<void>) | null>(null);
  const askCamera = async (then: () => Promise<void>) => {
    unlockAudio();
    if (await hasCameraConsent()) return then();
    pendingCamera.current = then;
    setGate(true);
  };
  const allowCamera = () => {
    rememberCameraConsent();
    const then = pendingCamera.current ?? startCamera;
    pendingCamera.current = null;
    void then();
  };

  const openBooth = async () => {
    unlockAudio();
    setPhase('board');
    const ok = await camera.start();
    setGate(!ok);
    if (!ok) forgetCameraConsent();
    // without a camera you can still join; the room opens with no video
    if (!ok) await room.open();
  };
  // open the room once the camera is on (so it carries the video), or swap the camera in later
  useEffect(() => {
    if (!camera.stream) return;
    if (room.status === 'idle' || room.status === 'error') void room.open(camera.stream);
    else room.replaceStream(camera.stream);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.stream]);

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
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const stepKeyRef = useRef(stepKey);
  stepKeyRef.current = stepKey;

  /**
   * One step of the session: turn k, shooting or showing the photo for a retake.
   * Whoever's turn it is runs the timer that ends the step and sends the next step
   * to the other browser, so both stay in step even after a retake.
   */
  step.current = (k, st, send) => {
    if (send) room.send({ t: 'step', k, st });
    if (k >= TURNS) {
      // all in: the board stays still for a moment, then the heart is printed
      sfx.chime();
      camera.stop();
      setMade(null);
      setPhase('result');
      return;
    }
    if (k === 0 && st === 'shoot' && phaseRef.current !== 'shoot') {
      unlockAudio();
      setLeft(blank());
      setRight(blank());
      setPhase('shoot');
    }
    setTurn(k);
    setStage(st);
    setProgress(0);
    setStepKey((x) => x + 1);
  };

  const startTogether = () => {
    if (!connected) return;
    step.current(0, 'shoot', true);
  };

  /** Only the person who just took the photo can retake it or move on. */
  const retake = () => {
    const { cell } = turnOf(turn);
    setMine((h) => {
      const n = [...h];
      n[cell] = null;
      return n;
    });
    room.send({ t: 'half', side: me, i: cell, data: null });
    step.current(turn, 'shoot', true);
  };
  const keep = () => step.current(turn + 1, 'shoot', true);

  // the timer for the current step; it ends the step on the side whose turn it is
  useEffect(() => {
    if (!shooting) return;
    const k = turn;
    const st = stage;
    const { cell, side } = turnOf(k);
    const mineTurn = side === meRef.current;
    const dur = (st === 'shoot' ? POSE : REVIEW) * 1000;
    const t0 = performance.now();
    let ticked = false;
    let raf = 0;
    const loop = () => {
      const p = Math.min(1, (performance.now() - t0) / dur);
      setProgress(p);
      if (st === 'shoot' && !ticked && p > 0.78) {
        ticked = true;
        sfx.tick(1);
      }
      if (p >= 1) {
        if (st === 'shoot') {
          sfx.shutter();
          setFlash({ k: stepKeyRef.current, cell, side });
        }
        if (mineTurn) {
          if (st === 'shoot') {
            captureRef.current(cell);
            step.current(k, 'review', true);
          } else step.current(k + 1, 'shoot', true);
        }
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shooting, stepKey]);

  // ---- the finished heart ----
  useEffect(() => {
    if (phase !== 'result') return;
    let alive = true;
    const t0 = performance.now();
    let t = 0;
    void (async () => {
      const m = await makeHeart(left, right, layout);
      if (!alive) return;
      setMade(m);
      t = window.setTimeout(() => alive && setPhase('printing'), Math.max(0, RESULT_PAUSE * 1000 - (performance.now() - t0)));
    })();
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const toggleLine = (v: boolean) => {
    setLine(v);
    room.send({ t: 'line', v });
  };

  /** Both of you open the editor together, on the same photos, and edit live. */
  openEditorRef.current = (send) => {
    if (!madeRef.current) return;
    if (send) room.send({ t: 'edit-open' });
    setPhase('editor');
  };

  againRef.current = (send) => {
    if (send) room.send({ t: 'again' });
    edit.reset();
    setMade(null);
    setLeft(blank());
    setRight(blank());
    setPhase('board');
    void startCamera();
  };

  const sheetBlob = async () => (await fetch((line ? made!.on : made!.off).sheet)).blob();
  const saveSheet = async () => downloadBlob(await sheetBlob(), `heart-booth-${Date.now()}.jpg`);
  const shareSheet = async () => {
    const blob = await sheetBlob();
    const file = new File([blob], 'heart-booth.jpg', { type: 'image/jpeg' });
    if (canShareFiles()) {
      try {
        await navigator.share({ files: [file], text: 'our heart ♥' });
      } catch {
        /* cancelled */
      }
      return;
    }
    downloadBlob(blob, `heart-booth-${Date.now()}.jpg`);
    setToast('Saved: share it from your photos');
  };

  const copy = async () => {
    const msg = await shareLink(room.link, 'make a heart photo with me ♥');
    if (msg) setToast(msg);
  };

  if (phase === 'editor' && made) {
    return (
      <Editor
        photos={(line ? made.on : made.off).pairs}
        layout={layout}
        stamp={stamp}
        onStamp={setStamp}
        onStartOver={() => againRef.current(true)}
        initialBackground="heart-gingham"
        shared={connected ? edit.shared : undefined}
        extraToggle={{ label: 'Heart line', value: line, onChange: toggleLine }}
      />
    );
  }

  const cur = turnOf(Math.min(turn, TURNS - 1));
  const myTurn = shooting && cur.side === me;
  const camOn = !!camera.stream;
  const waiting = phase === 'board' && !allDone;
  // my camera shows only while I'm posing (and in square 1 while we wait);
  // on the other person's turn I watch their camera in their half instead
  const liveCell = shooting ? (myTurn && stage === 'shoot' ? cur.cell : undefined) : waiting && camOn ? 0 : undefined;
  const theirLiveCell = shooting ? (!myTurn && stage === 'shoot' ? cur.cell : undefined) : waiting && room.remote ? 0 : undefined;

  const legend = (
    <div className="flex items-center gap-4 text-[15px] text-ink">
      <span className="flex items-center gap-2">
        <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: PINK, boxShadow: '0 0 0 1.5px #9A3E67' }} /> {guest ? 'your lover' : 'you'}
      </span>
      <span className="flex items-center gap-2">
        <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: YELLOW, boxShadow: '0 0 0 1.5px #9A3E67' }} /> {guest ? 'you' : 'your lover'}
      </span>
    </div>
  );

  let title: string[];
  let sub: string;
  if (phase === 'intro') {
    title = guest ? ['your lover', 'saved you', 'a half'] : ['nine squares', 'one heart'];
    sub = guest
      ? 'You’re yellow, they’re pink. You take turns in every square, pink then yellow, and your two halves finish the heart together.'
      : 'You’re pink, your lover is yellow. Send them the link, then shoot together: pink, yellow, square by square, until the heart is whole.';
  } else if (shooting) {
    title = ['square', `${cur.cell + 1} of 9`];
    sub = myTurn
      ? stage === 'shoot'
        ? 'Your turn! Pose along the heart line before the timer fills up.'
        : 'Not happy with it? Retake it now, or it moves on by itself.'
      : stage === 'shoot'
        ? 'Your lover is posing, watch them in their half. You’re next.'
        : 'Your lover is checking their photo…';
  } else if (phase === 'result') {
    title = ['all nine', 'squares in'];
    sub = 'Hold still… your heart is going to the printer.';
  } else if (phase === 'printing') {
    title = ['printing', 'your heart'];
    sub = 'Hot off the machine…';
  } else if (phase === 'printed') {
    title = ['your heart', 'is ready'];
    sub = 'Nine squares, two of you, one heart. Decorate it together (every change shows up live for both of you), or download it just as it is.';
  } else {
    title = ['our', 'heart'];
    sub = connected
      ? guest
        ? 'You’re both here. Your lover starts the booth, so get comfy in the yellow half.'
        : 'You’re both here! Start whenever you’re ready, the photos switch between you every few seconds.'
      : guest
        ? 'Connecting you to your lover’s booth…'
        : 'Send the link to your lover. Once they open it you can start together.';
  }

  // while the booth is opening, show the panel's outline instead of words that flash past
  const loading = phase === 'board' && (room.status === 'idle' || room.status === 'opening' || (guest && room.status === 'connecting'));
  const boardW = 'min(calc(100vw - 32px), 640px, calc(100dvh - 150px))';

  return (
    <section className="flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-8" aria-label="Heart booth for two lovers">
      <p className="sr-only" aria-live="assertive">
        {myTurn && stage === 'shoot' ? `Your turn, square ${cur.cell + 1}` : ''}
      </p>
      <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-6 lg:flex-row lg:justify-between lg:gap-10">
        {/* left: the words and the buttons */}
        <motion.div
          className={CARD}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {loading ? (
            <PanelSkeleton label="Opening the booth" />
          ) : (
          <>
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
                    <b className="absolute inset-y-0 left-0" style={{ background: k % 2 ? '#E8C450' : '#E285A4', width: `${(k < turn || (k === turn && stage === 'review') ? 1 : k === turn ? progress : 0) * 100}%` }} />
                  </i>
                ))}
              </div>
            </div>
          )}

          {phase === 'board' && (
            <div className="mt-4 flex items-center gap-4 text-[15px] font-bold text-ink">
              <span className="flex items-center gap-2">
                <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: me === 'l' ? PINK : YELLOW, boxShadow: '0 0 0 1.5px #9A3E67' }} /> you {myCount}/9
              </span>
              <span className="flex items-center gap-2">
                <i className="inline-block h-4 w-4 rounded-[4px]" style={{ background: me === 'l' ? YELLOW : PINK, boxShadow: '0 0 0 1.5px #9A3E67' }} /> {guest ? 'them' : 'lover'} {theirCount}/9
              </span>
            </div>
          )}
          {phase === 'intro' && <div className="mt-4">{legend}</div>}

          <div className="mt-6 flex flex-col gap-3">
            {/* retake: only for the person who just took the photo */}
            {shooting && myTurn && stage === 'review' && (
              <div className="grid grid-cols-2 gap-3">
                <button type="button" className="pxbtn pxbtn-soft w-full" onClick={retake}>
                  Retake
                </button>
                <button type="button" className="pxbtn w-full" onClick={keep}>
                  Keep it
                </button>
              </div>
            )}
            {phase === 'intro' && (
              <button type="button" className="pxbtn pxbtn-lg w-full" onClick={() => void askCamera(openBooth)} data-sfx="none">
                {guest ? 'Join' : 'Start the booth'}
              </button>
            )}

            {phase === 'printed' && made && (
              <div className="flex w-full flex-col items-center gap-5">
                <div className="flex w-full items-center gap-3">
                  <span className="text-[13px] font-bold uppercase tracking-wider text-rose-dark">Heart line</span>
                  <div className="flex flex-1 gap-2" role="radiogroup" aria-label="Heart line">
                    {([true, false] as const).map((v) => (
                      <button key={String(v)} type="button" role="radio" aria-checked={line === v} className="pxchip h-10 flex-1" onClick={() => toggleLine(v)} data-sfx="select">
                        {v ? 'Show' : 'Hide'}
                      </button>
                    ))}
                  </div>
                </div>
                <button type="button" className="pxbtn pxbtn-lg w-full max-w-[320px]" onClick={() => openEditorRef.current(true)}>
                  Decorate it
                </button>
                <div className="flex items-center justify-center gap-4">
                  <button type="button" className="pxicon" onClick={() => void saveSheet()} aria-label="Download" title="Download">
                    <PxIcon name="download" size={21} />
                  </button>
                  <button type="button" className="pxicon" onClick={() => void shareSheet()} aria-label="Share" title="Share">
                    <PxIcon name="share" size={21} />
                  </button>
                  <button type="button" className="pxicon" onClick={() => againRef.current(true)} aria-label="Take new photos" title="Take new photos" disabled={!connected}>
                    <PxIcon name="retake" size={21} />
                  </button>
                </div>
              </div>
            )}

            {phase === 'board' && (
              <>
                {!guest && (
                  <button type="button" className="pxbtn pxbtn-lg w-full" onClick={startTogether} disabled={!connected || !videoReady} data-sfx="none">
                    Start together
                  </button>
                )}
                {room.role === 'host' && room.link && !connected && (
                  <div className="rounded-2xl bg-blush/50 p-3">
                    <button type="button" className="pxbtn pxbtn-soft w-full" onClick={() => void copy()}>
                      Send the link
                    </button>
                    <p className="mt-2 break-all text-[13px] text-ink-soft">{room.link}</p>
                  </div>
                )}
                {!camOn && (
                  <button type="button" className="pxlink self-start px-0" onClick={() => void askCamera(startCamera)}>
                    Turn on my camera
                  </button>
                )}
              </>
            )}

            {phase !== 'intro' && <StatusDot on={connected}>{STATUS[room.status]}</StatusDot>}
          </div>
          </>
          )}
        </motion.div>

        {/* right: the board where the photos are taken, then the machine printing the heart */}
        {(phase === 'printing' || phase === 'printed') && made ? (
          <div className="flex w-full flex-1 items-center justify-center lg:w-auto">
            <motion.div className="w-full max-w-[min(680px,calc((100dvh-120px)*0.944))]" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
              <PrinterMachine
                strips={[(line ? made.on : made.off).sheet]}
                keys={['heart']}
                aspect={layout.w / layout.h}
                variant="pink"
                onDone={() => setPhase('printed')}
              />
            </motion.div>
          </div>
        ) : (
        <motion.div className="relative flex flex-1 items-center justify-center" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
          <div className="relative rounded-[18px] bg-white p-2 shadow-[0_0_0_2px_#6B2747,10px_12px_0_rgba(107,39,71,.16)]" style={{ width: boardW }}>
            <Board
              left={left}
              right={right}
              current={shooting ? cur.cell : liveCell}
              activeSide={shooting ? cur.side : undefined}
              timer={shooting ? (stage === 'shoot' ? progress : 1 - progress) : null}
              mineSide={phase === 'intro' ? undefined : me}
              liveCell={liveCell}
              live={
                <>
                  <LiveVideo ref={videoRef} stream={camera.stream} label="Your camera" className={videoReady ? '' : 'opacity-0'} />
                  <VideoReadyWatch video={videoRef} stream={camera.stream} onReady={setVideoReady} />
                </>
              }
              theirLiveCell={theirLiveCell}
              theirLive={room.remote ? <LiveVideo stream={room.remote} label="Your lover’s camera" /> : null}
              flash={flash}
            />
          </div>
        </motion.div>
        )}
      </div>

      <PermissionGate open={gate} status={camera.status} error={camera.error} onAllow={allowCamera} onClose={() => { pendingCamera.current = null; setGate(false); }} />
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
  theirLiveCell,
  theirLive,
  flash,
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
  /** The square where the other person's half shows their live camera (their turn). */
  theirLiveCell?: number;
  theirLive: React.ReactNode;
  flash: { k: number; cell: number; side: 'l' | 'r' } | null;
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
              const isTheirLive = theirLiveCell === i && s !== mineSide && !src && !!theirLive;
              const active = isCurrent && activeSide === s;
              return (
                <span key={s} className="relative block h-full overflow-hidden" style={{ background: s === 'l' ? PINK : YELLOW }}>
                  {isLive ? live : isTheirLive ? theirLive : src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  {active && (
                    <>
                      <span className="pointer-events-none absolute inset-0 z-10 ring-[3px] ring-inset ring-white/90" aria-hidden="true" />
                      {s !== mineSide && !src && !isTheirLive && (
                        <span className="absolute inset-0 grid place-items-center px-1 text-center font-display text-[12px] font-bold text-ink/70 sm:text-[14px]">your lover</span>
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

/** The finished heart, both with and without the heart line: each square's photo and the printed sheet. */
async function makeHeart(left: (string | null)[], right: (string | null)[], layout: StripLayout): Promise<Made> {
  const W = 960;
  const H = 960;
  const build = async (withLine: boolean) => {
    const pairs = await Promise.all(
      left.map((l, i) => composePair(l, right[i], W, H, [PINK, YELLOW], withLine ? (ctx) => drawHeartCell(ctx, i, W, H) : undefined)),
    );
    return { pairs, sheet: await heartSheet(layout, pairs) };
  };
  const [on, off] = await Promise.all([build(true), build(false)]);
  return { on, off };
}

/** The plain sheet that comes out of the machine: cream paper, the nine squares touching. */
async function heartSheet(layout: StripLayout, pairs: string[]): Promise<string> {
  const c = document.createElement('canvas');
  c.width = layout.w;
  c.height = layout.h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#FFF6EA';
  g.fillRect(0, 0, c.width, c.height);
  const imgs = await Promise.all(
    pairs.map(
      (src) =>
        new Promise<HTMLImageElement>((ok) => {
          const im = new Image();
          im.onload = () => ok(im);
          im.onerror = () => ok(im);
          im.src = src;
        }),
    ),
  );
  layout.slots.forEach((r, i) => {
    if (imgs[i]?.naturalWidth) g.drawImage(imgs[i], r.x, r.y, r.w, r.h);
  });
  return c.toDataURL('image/jpeg', 0.9);
}
