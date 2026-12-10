import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCamera } from '../../hooks/useCamera';
import { captureFrame, composePair } from '../../lib/capture';
import type { DateStamp, Format } from '../../lib/compose';
import { computeLayout, DUO_LAYOUT } from '../../lib/layout';
import { useRoom, shareLink, type Msg, type RoomStatus } from '../../lib/room';
import { playSong, SONG_LENGTH, SONG_LINES, SONG_SHOTS, type SongHandle } from '../../lib/song';
import { sfx, unlockAudio } from '../../lib/sound';
import { stampDate } from '../../lib/util';
import { Editor } from '../editor/Editor';
import { PermissionGate } from '../PermissionGate';
import { PrintOut } from '../PrintOut';
import { CountdownSprite, LiveVideo, ShotFlash, StatusDot } from '../shared';
import type { TabProps } from '../tabs';
import { PxIcon, Toast } from '../ui';
import { PixelSprite, Snow } from './xmas';

type Phase = 'intro' | 'stage' | 'countdown' | 'shooting' | 'collect' | 'editor';
const N = SONG_SHOTS.length;
const HALF_ASPECT = 2 / 3; // each person gets half of a 4:3 photo
const VEIL: Record<Phase, number> = { intro: 0.2, stage: 0.45, countdown: 0.55, shooting: 0.55, collect: 0.5, editor: 0.6 };

const STATUS: Record<RoomStatus, string> = {
  idle: 'not connected',
  opening: 'opening the booth…',
  waiting: 'waiting for your other half to open the link',
  connecting: 'connecting…',
  connected: 'connected',
  left: 'they left · they can come back with the same link',
  nohost: 'waiting for the booth to open…',
  error: 'couldn’t connect · check your connection',
};

const blank = () => Array<string | null>(N).fill(null);

export function LiveDuo({ setVeil, setHome }: TabProps) {
  const camera = useCamera();
  const [phase, setPhase] = useState<Phase>('intro');
  const [remotePhase, setRemotePhase] = useState<string>('');
  const [count, setCount] = useState<number | null>(null);
  const [shotIndex, setShotIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [flash, setFlash] = useState(0);
  const [mine, setMine] = useState(blank);
  const [theirs, setTheirs] = useState(blank);
  const [photos, setPhotos] = useState<string[]>([]);
  const [printOut, setPrintOut] = useState<{ strip: string; final: Blob; format: Format } | null>(null);
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'pixel' }));
  const [toast, setToast] = useState<string | null>(null);
  const [gate, setGate] = useState(false);

  const myVideo = useRef<HTMLVideoElement>(null);
  const theirVideo = useRef<HTMLVideoElement>(null);
  const song = useRef<SongHandle | null>(null);
  const backup = useRef<(string | null)[]>(blank());
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const theirsRef = useRef(theirs);
  theirsRef.current = theirs;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const begin = useRef<() => void>(() => undefined);

  const onMessage = useCallback((m: Msg) => {
    if (m.t === 'phase') setRemotePhase(String(m.p));
    else if (m.t === 'start') begin.current();
    else if (m.t === 'shot' && typeof m.i === 'number' && typeof m.data === 'string') {
      const i = m.i;
      const data = m.data;
      setTheirs((t) => {
        const n = [...t];
        n[i] = data;
        return n;
      });
    } else if (m.t === 'full') setToast('That booth already has two people');
  }, []);

  const room = useRoom({
    prefix: 'xmas',
    tab: 'live',
    video: true,
    onMessage,
    onConnect: () => {
      sfx.joined();
      room.send({ t: 'phase', p: phaseRef.current });
    },
  });
  const me = room.role === 'host' ? 'l' : 'r';
  const connected = room.status === 'connected';

  // tell the other side where we are
  useEffect(() => {
    room.send({ t: 'phase', p: phase });
    setVeil(VEIL[phase]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => {
    if (!connected) setRemotePhase('');
  }, [connected]);

  const leave = useCallback(() => {
    song.current?.stop();
    room.close();
    camera.stop();
    setPhase('intro');
    setMine(blank());
    setTheirs(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    setHome(phase === 'intro' ? undefined : () => leaveRef.current());
  }, [phase, setHome]);

  useEffect(
    () => () => {
      song.current?.stop();
    },
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  /** Camera on, then open or join the room. */
  const enter = async () => {
    unlockAudio();
    const ok = await camera.start();
    if (!ok) {
      setGate(true);
      return;
    }
    setGate(false);
    setPhase('stage');
  };
  // open the room once the stream exists (and swap it in after a restart)
  useEffect(() => {
    if (!camera.stream) return;
    if (room.status === 'idle' || room.status === 'error') void room.open(camera.stream);
    else room.replaceStream(camera.stream);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera.stream]);

  // ---- shooting together ----
  const startTogether = () => {
    if (phase !== 'stage') return;
    unlockAudio();
    room.send({ t: 'start' });
    setTimeout(() => begin.current(), Math.min(400, room.rtt() / 2));
  };

  begin.current = () => {
    if (phaseRef.current !== 'stage') return;
    backup.current = blank();
    setMine(blank());
    setTheirs(blank());
    setShotIndex(0);
    setProgress(0);
    setPhase('countdown');
    setCount(3);
  };

  useEffect(() => {
    if (phase !== 'countdown' || count === null) return;
    sfx.tick(count);
    const t = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else {
        setCount(null);
        song.current = playSong(0.05);
        setPhase('shooting');
      }
    }, 750);
    return () => clearTimeout(t);
  }, [phase, count]);

  const shoot = useCallback(
    (i: number) => {
      const v = myVideo.current;
      const url = v ? captureFrame(v, HALF_ASPECT, true, 900, 0.85) : null;
      const tv = theirVideo.current;
      backup.current[i] = tv && tv.videoWidth ? captureFrame(tv, HALF_ASPECT, true, 900, 0.85) : null;
      setFlash((k) => k + 1);
      sfx.shutter();
      if (!url) return;
      setMine((p) => {
        const n = [...p];
        n[i] = url;
        return n;
      });
      room.send({ t: 'shot', i, data: url });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (phase !== 'shooting') return;
    let raf = 0;
    let i = 0;
    const loop = () => {
      const t = song.current?.now() ?? 0;
      while (i < N && t >= SONG_SHOTS[i]) {
        shoot(i);
        i++;
        setShotIndex(Math.min(i, N - 1));
      }
      const k = Math.min(i, N - 1);
      const a = k ? SONG_SHOTS[k - 1] : 0;
      setProgress(i >= N ? 1 : Math.max(0, Math.min(1, (t - a) / (SONG_SHOTS[k] - a))));
      if (i >= N && t >= SONG_LENGTH) {
        song.current?.stop();
        setPhase('collect');
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, shoot]);

  // wait for their photos (or use what we saw of them live)
  const finish = useCallback(async () => {
    const their = theirsRef.current.map((p, i) => p ?? backup.current[i]);
    const my = mineRef.current;
    const pairs = await Promise.all(
      my.map((m, i) => (me === 'l' ? composePair(m, their[i], 1200, 900) : composePair(their[i], m, 1200, 900))),
    );
    camera.stop();
    setPhotos(pairs);
    setPrintOut(null);
    setPhase('editor');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  useEffect(() => {
    if (phase !== 'collect') return;
    const have = theirs.filter(Boolean).length === N || !connected;
    if (have) {
      void finish();
      return;
    }
    const t = setTimeout(() => void finish(), 6000);
    return () => clearTimeout(t);
  }, [phase, theirs, connected, finish]);

  const backToStage = async () => {
    setPrintOut(null);
    setPhotos([]);
    setMine(blank());
    setTheirs(blank());
    const ok = await camera.start();
    if (!ok) {
      setGate(true);
      return;
    }
    setPhase('stage');
  };

  const copy = async () => {
    const msg = await shareLink(room.link, 'come take christmas photos with me ♥');
    if (msg) setToast(msg);
  };

  const layout = useMemo(() => computeLayout(DUO_LAYOUT), []);
  const shooting = phase === 'countdown' || phase === 'shooting' || phase === 'collect';
  const canStart = phase === 'stage' && connected && !!room.remote && remotePhase === 'stage';
  const guest = room.role === 'guest';

  const halves = (side: 'l' | 'r') => {
    const isMe = side === me;
    const stream = isMe ? camera.stream : room.remote;
    return (
      <div className={`relative h-full overflow-hidden ${side === 'l' ? 'bg-blush-deep' : 'bg-blush'}`}>
        {stream ? (
          <LiveVideo ref={isMe ? myVideo : theirVideo} stream={stream} label={isMe ? 'Your camera' : 'Your other half'} />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-3 text-center text-[13px] text-ink-soft">
            {isMe ? 'you' : guest || connected ? 'connecting…' : 'waiting for them…'}
          </div>
        )}
        <span className="absolute bottom-2 left-2 bg-paper/85 px-1.5 text-[11px] uppercase tracking-wider text-ink">{isMe ? 'you' : 'them'}</span>
      </div>
    );
  };

  if (phase === 'editor') {
    return (
      <>
        <Editor
          photos={photos}
          layout={layout}
          stamp={stamp}
          onStamp={setStamp}
          onStartOver={() => void backToStage()}
          onPrint={setPrintOut}
          initialFrame="xmas-gingham"
          initialBackground="snowflakes"
        />
        <AnimatePresence>
          {printOut && (
            <PrintOut
              key={printOut.strip}
              strip={printOut.strip}
              aspect={layout.w / layout.h}
              final={printOut.final}
              filename={`xmas-duo-${Date.now()}.png`}
              onBack={() => setPrintOut(null)}
              onNew={() => void backToStage()}
              newLabel={connected ? 'Again together' : 'New booth'}
            />
          )}
        </AnimatePresence>
      </>
    );
  }

  const frameW = 'min(calc(100vw - 84px), 720px, calc((100dvh - 330px) * 1.3333))';

  return (
    <section className="relative flex flex-1 flex-col items-center justify-center gap-5 px-4 pb-8 pt-2" aria-label="Live Christmas duo booth">
      <Snow />

      {phase === 'intro' ? (
        <motion.div
          className="pxpanel px-shadow relative z-10 flex max-w-[460px] flex-col items-center gap-4 text-center"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex items-end gap-3">
            <PixelSprite name="cane" size={4} />
            <PixelSprite name="tree" size={6} />
            <PixelSprite name="gift" size={4} />
          </div>
          <h1 className="text-[30px] font-semibold uppercase leading-[1.05] text-ink">
            {guest ? (
              <>
                your other half
                <br />
                is here
              </>
            ) : (
              <>
                4 poses · 1 song
                <br />
                together
              </>
            )}
          </h1>
          <p className="max-w-[340px] text-[14px] leading-snug text-ink-soft">
            {guest
              ? 'Turn on your camera to join them. You’ll both be in every photo, live, to Jingle Bells.'
              : 'Start the booth and send the link. When your other half opens it, you both show up in every photo, live, and pose to Jingle Bells at the same time.'}
          </p>
          <button type="button" className="pxbtn pxbtn-lg" onClick={() => void enter()} data-sfx="none">
            <PxIcon name="camera" size={18} /> {guest ? 'Join' : 'Start the booth'}
          </button>
          <StatusDot on={false}>{guest ? 'not connected yet' : 'not connected'}</StatusDot>
        </motion.div>
      ) : (
        <>
          <div className="relative z-10 text-center">
            <h1 className="flex items-center justify-center gap-2 text-[22px] font-semibold uppercase text-ink">
              <PixelSprite name="flake" size={3} />
              {shooting ? `pose ${shotIndex + 1} of ${N}` : connected && room.remote ? 'you’re both here' : guest ? 'joining…' : 'waiting for them'}
              <PixelSprite name="flake" size={3} />
            </h1>
            <p className="mt-1 min-h-[20px] text-[14px] text-ink-soft" aria-live="polite">
              {phase === 'shooting'
                ? `♪ ${SONG_LINES[shotIndex]}`
                : phase === 'collect'
                  ? 'printing your photos…'
                  : phase === 'countdown'
                    ? 'get ready!'
                    : canStart
                      ? 'Line up your poses. Either of you can press start.'
                      : connected && remotePhase && remotePhase !== 'stage'
                        ? 'your other half is still busy…'
                        : guest
                          ? ''
                          : 'Send the link to your other half and keep this page open.'}
            </p>
          </div>

          <motion.div className="pxpanel px-shadow relative z-10" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <div className="relative grid grid-cols-2 overflow-hidden" style={{ width: frameW, aspectRatio: '4 / 3' }}>
              {halves('l')}
              {halves('r')}
              <span className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-paper/70" aria-hidden="true" />
              <CountdownSprite n={phase === 'countdown' ? count : null} id="duo" />
              <ShotFlash k={flash} />
            </div>
            {/* time until the next photo */}
            {shooting && (
              <div className="mt-2 flex gap-1" aria-hidden="true">
                {Array.from({ length: N }, (_, i) => (
                  <i key={i} className="relative h-2 flex-1 bg-blush">
                    <b
                      className="absolute inset-y-0 left-0 bg-berry"
                      style={{ width: `${(i < shotIndex || (phase === 'collect') ? 1 : i === shotIndex && phase === 'shooting' ? progress : 0) * 100}%` }}
                    />
                  </i>
                ))}
              </div>
            )}
          </motion.div>

          {/* the four photos as they're taken */}
          {shooting && (
            <div className="relative z-10 flex gap-2" aria-label="Photos taken">
              {mine.map((m, i) => {
                const t = theirs[i];
                const l = me === 'l' ? m : t;
                const r = me === 'l' ? t : m;
                return (
                  <div key={i} className="grid h-12 w-16 grid-cols-2 overflow-hidden bg-blush" style={{ boxShadow: '0 0 0 2px #fff, 0 0 0 4px #9A3E67' }}>
                    {[l, r].map((src, k) => (src ? <img key={k} src={src} alt="" className="h-full w-full object-cover" /> : <span key={k} />))}
                  </div>
                );
              })}
            </div>
          )}

          {!shooting && (
            <div className="relative z-10 flex flex-col items-center gap-3">
              {room.role === 'host' && room.link && !connected && (
                <div className="flex max-w-[92vw] items-center gap-2">
                  <span className="pxinput max-w-[min(70vw,420px)] truncate text-[12px]">{room.link}</span>
                  <button type="button" className="pxbtn pxbtn-sm" onClick={() => void copy()}>
                    <PxIcon name="share" size={13} /> Send link
                  </button>
                </div>
              )}
              {(connected || guest) && (
                <button type="button" className="pxbtn" onClick={startTogether} disabled={!canStart} data-sfx="none">
                  <PxIcon name="camera" size={16} /> Start
                </button>
              )}
              <StatusDot on={connected}>{STATUS[room.status]}</StatusDot>
            </div>
          )}
        </>
      )}

      <PermissionGate
        open={gate}
        status={camera.status}
        error={camera.error}
        onAllow={() => void (phase === 'intro' ? enter() : backToStage())}
        onClose={() => setGate(false)}
      />
      <Toast message={toast} />
    </section>
  );
}
