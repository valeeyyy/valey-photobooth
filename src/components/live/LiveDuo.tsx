import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useCamera } from '../../hooks/useCamera';
import { captureFrame, composePair } from '../../lib/capture';
import type { DateStamp } from '../../lib/compose';
import { computeLayout, DUO_LAYOUT } from '../../lib/layout';
import { useRoom, shareLink, type Msg } from '../../lib/room';
import type { SongHandle } from '../../lib/song';
import { currentTrack, preloadTrack, type Track } from '../../lib/track';
import { sfx, unlockAudio } from '../../lib/sound';
import { stampDate } from '../../lib/util';
import { Editor, type EditPatch } from '../editor/Editor';
import { useSharedEdit } from '../editor/useSharedEdit';
import { PermissionGate } from '../PermissionGate';
import { CARD } from '../Setup';
import { forgetCameraConsent, hasCameraConsent, rememberCameraConsent } from '../../lib/cameraConsent';
import { PrinterMachine } from '../PrinterMachine';
import { CountdownSprite, LiveVideo, PanelSkeleton, StatusDot } from '../shared';
import type { TabProps } from '../tabs';
import { PxIcon, Toast } from '../ui';
import { canShareFiles, downloadBlob } from '../../lib/export';
import { Snow } from './xmas';

type Phase = 'intro' | 'stage' | 'countdown' | 'shooting' | 'collect' | 'printing' | 'editor';
const N = 8; // poses, one per lyric line
const PER = 4; // per strip
const VEIL: Record<Phase, number> = { intro: 0.2, stage: 0.3, countdown: 0.35, shooting: 0.35, collect: 0.3, printing: 0.3, editor: 0.6 };

/** What the left column says, for every moment of the booth. */
type View = 'start' | 'join' | 'opening' | 'hosting' | 'left' | 'joining' | 'nohost' | 'together' | 'shooting' | 'collect' | 'printing' | 'printed';
const VIEWS: Record<View, { title: string[]; sub: string }> = {
  start: {
    title: ['8 poses', '1 song', 'together'],
    sub: 'Start the booth and share the link. Once your other half joins, you’ll both appear in every frame, live, and strike all 8 poses to the same Christmas song.',
  },
  join: {
    title: ['someone', 'saved you', 'a spot'],
    sub: 'Turn on your camera to step in. You’ll both be in every frame, live, posing to the same song.',
  },
  opening: { title: ['opening', 'the booth'], sub: '' },
  hosting: {
    title: ['holding', 'their spot'],
    sub: 'Share this link with your other half and leave this tab open. Their face pops up beside yours the moment they open it.',
  },
  left: {
    title: ['they', 'stepped out'],
    sub: 'Your other half closed the booth. Leave this tab open and they can hop back in with the same link.',
  },
  joining: { title: ['stepping', 'in…'], sub: '' },
  nohost: {
    title: ['not here', 'yet'],
    sub: 'Leave this page open. You’ll be let in as soon as your other half opens their booth again.',
  },
  together: {
    title: ['you two', 'are in'],
    sub: 'Find your poses together. Whenever you’re ready, either of you can hit start and the song plays for both of you.',
  },
  shooting: { title: ['8 poses', 'together'], sub: '' },
  collect: { title: ['developing', 'your strips'], sub: 'Collecting both sides of every photo…' },
  printing: { title: ['printing', 'your strips'], sub: 'Hot off the machine, one strip at a time…' },
  printed: { title: ['your strips', 'are ready'], sub: 'Two strips, eight poses, one song. Decorate them, or save them just like this.' },
};

const blank = () => Array<string | null>(N).fill(null);

/** A plain cream strip of 4 pair photos, as it comes out of the machine. */
const RAW_W = 600;
const PAD = 22;
const PH = (RAW_W - PAD * 2) / 2;
const RAW_H = PAD * 2 + PH * PER + 14 * (PER - 1) + 40;
async function rawStrip(pairs: string[]): Promise<string> {
  const c = document.createElement('canvas');
  c.width = RAW_W;
  c.height = RAW_H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#FFF6EA';
  g.fillRect(0, 0, RAW_W, RAW_H);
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
  imgs.forEach((im, i) => {
    const y = PAD + i * (PH + 14);
    g.fillStyle = '#5B2440';
    g.fillRect(PAD, y, RAW_W - PAD * 2, PH);
    if (im.naturalWidth) g.drawImage(im, PAD, y, RAW_W - PAD * 2, PH);
  });
  g.fillStyle = '#9A3E67';
  g.font = '600 20px "Bricolage Grotesque", sans-serif';
  g.textAlign = 'center';
  g.fillText('christmas ♥', RAW_W / 2, RAW_H - 20);
  return c.toDataURL('image/jpeg', 0.88);
}

function useWide() {
  const q = '(min-width: 1024px) and (min-aspect-ratio: 5/4)'; // same as Tailwind's lg
  const [wide, setWide] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const f = () => setWide(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return wide;
}

export function LiveDuo({ setVeil, setHome }: TabProps) {
  const camera = useCamera();
  const wide = useWide();
  const [phase, setPhase] = useState<Phase>('intro');
  const [remotePhase, setRemotePhase] = useState<string>('');
  const [count, setCount] = useState<number | null>(null);
  const [shotIndex, setShotIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [mine, setMine] = useState(blank);
  const [theirs, setTheirs] = useState(blank);
  const [photos, setPhotos] = useState<string[]>([]);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [raw, setRaw] = useState<string[]>([]);
  const [printed, setPrinted] = useState(false);
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'rounded' }));
  const [toast, setToast] = useState<string | null>(null);
  const [gate, setGate] = useState(false);

  const myVideo = useRef<HTMLVideoElement>(null);
  const theirVideo = useRef<HTMLVideoElement>(null);
  const song = useRef<SongHandle | null>(null);
  const track = useRef<Track>(currentTrack());
  const backup = useRef<(string | null)[]>(blank());
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const theirsRef = useRef(theirs);
  theirsRef.current = theirs;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const begin = useRef<() => void>(() => undefined);
  const openEditorRef = useRef<(send: boolean) => void>(() => undefined);
  const againRef = useRef<(send: boolean) => void>(() => undefined);
  const receiveEdit = useRef<(p: EditPatch) => void>(() => undefined);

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
    } else if (m.t === 'edit-open') openEditorRef.current(false);
    else if (m.t === 'again') againRef.current(false);
    else if (m.t === 'edit' && m.patch && typeof m.patch === 'object') receiveEdit.current(m.patch as EditPatch);
    else if (m.t === 'full') setToast('That booth already has two people');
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
  const guest = room.role === 'guest';
  const connected = room.status === 'connected';
  const edit = useSharedEdit(room.send);
  receiveEdit.current = edit.receive;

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

  useEffect(() => () => song.current?.stop(), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  /** Camera on, then open or join the room. */
  useEffect(() => {
    void preloadTrack();
  }, []);

  /** The camera popup shows only until the camera has been allowed once, in any tab. */
  const askThenEnter = async () => {
    unlockAudio();
    if (await hasCameraConsent()) return enter();
    setGate(true);
  };
  const enter = async () => {
    unlockAudio();
    const ok = await camera.start();
    if (!ok) {
      forgetCameraConsent();
      setGate(true);
      return;
    }
    setGate(false);
    setPhase('stage');
  };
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
    track.current = currentTrack();
    backup.current = blank();
    setMine(blank());
    setTheirs(blank());
    setShotIndex(0);
    setProgress(0);
    // no 3-2-1: the song starts right away and the timer bar under the frame shows when each photo is taken
    song.current = track.current.play();
    setPhase('shooting');
  };

  useEffect(() => {
    if (phase !== 'countdown' || count === null) return;
    sfx.tick(count);
    const t = setTimeout(() => {
      if (count > 1) setCount(count - 1);
      else {
        setCount(null);
        song.current = track.current.play();
        setPhase('shooting');
      }
    }, 750);
    return () => clearTimeout(t);
  }, [phase, count]);

  // Photos are saved as you see yourself on screen (selfie view); each person is one square half.
  const shoot = useCallback(
    (i: number) => {
      const v = myVideo.current;
      const url = v ? captureFrame(v, 1, true, 900, 0.85) : null;
      const tv = theirVideo.current;
      backup.current[i] = tv && tv.videoWidth ? captureFrame(tv, 1, true, 900, 0.85) : null;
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
      const { shots, length } = track.current;
      while (i < N && t >= shots[i]) {
        shoot(i);
        i++;
        setShotIndex(Math.min(i, N - 1));
      }
      const k = Math.min(i, N - 1);
      const a = k ? shots[k - 1] : 0;
      setProgress(i >= N ? 1 : Math.max(0, Math.min(1, (t - a) / (shots[k] - a))));
      if (i >= N && t >= length) {
        song.current?.stop();
        setPhase('collect');
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [phase, shoot]);

  const finish = useCallback(async () => {
    const their = theirsRef.current.map((p, i) => p ?? backup.current[i]);
    const my = mineRef.current;
    const pairs = await Promise.all(
      my.map((m, i) => (me === 'l' ? composePair(m, their[i], 1200, 600) : composePair(their[i], m, 1200, 600))),
    );
    camera.stop();
    setPhotos(pairs);
    setRaw(await Promise.all([0, 1].map((s) => rawStrip(pairs.slice(s * PER, s * PER + PER)))));
    setPrinted(false);
    setPhase('printing');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  useEffect(() => {
    if (phase !== 'collect') return;
    if (theirs.filter(Boolean).length === N || !connected) {
      void finish();
      return;
    }
    const t = setTimeout(() => void finish(), 6000);
    return () => clearTimeout(t);
  }, [phase, theirs, connected, finish]);

  /** Both of you open the editor together and edit the same strips live. */
  openEditorRef.current = (send) => {
    if (!photosRef.current.length) return;
    if (send) room.send({ t: 'edit-open' });
    setPhase('editor');
  };
  againRef.current = (send) => {
    if (send && connected) room.send({ t: 'again' });
    edit.reset();
    void backToStage();
  };

  const backToStage = async () => {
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
  const shooting = phase === 'countdown' || phase === 'shooting';
  const canStart = phase === 'stage' && connected && !!room.remote && remotePhase === 'stage';

  const stripsBlob = async () => {
    const ims = await Promise.all(
      raw.map(
        (src) =>
          new Promise<HTMLImageElement>((ok) => {
            const im = new Image();
            im.onload = () => ok(im);
            im.src = src;
          }),
      ),
    );
    const gap = 40;
    const c = document.createElement('canvas');
    c.width = RAW_W * ims.length + gap * (ims.length + 1);
    c.height = RAW_H + gap * 2;
    const g = c.getContext('2d')!;
    g.fillStyle = '#FFE3EE';
    g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => g.drawImage(im, gap + i * (RAW_W + gap), gap));
    return new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/png'));
  };
  const saveStrips = async () => downloadBlob(await stripsBlob(), `christmas-${Date.now()}.png`);
  const shareStrips = async () => {
    const blob = await stripsBlob();
    const file = new File([blob], 'christmas.png', { type: 'image/png' });
    if (canShareFiles()) {
      try {
        await navigator.share({ files: [file], text: 'our christmas strips ♥' });
        return;
      } catch {
        return;
      }
    }
    downloadBlob(blob, `christmas-${Date.now()}.png`);
    setToast('Saved: share it from your photos');
  };

  if (phase === 'editor') {
    return (
      <Editor
        photos={photos}
        layout={layout}
        stamp={stamp}
        onStamp={setStamp}
        onStartOver={() => againRef.current(true)}
        initialFrame="candy-cane-check"
        initialBackground="christmas-bears"
        panel="xmas"
        shared={connected ? edit.shared : undefined}
      />
    );
  }

  // ---- which words to show ----
  let view: View;
  if (phase === 'intro') view = guest ? 'join' : 'start';
  else if (shooting) view = 'shooting';
  else if (phase === 'collect') view = 'collect';
  else if (phase === 'printing') view = printed ? 'printed' : 'printing';
  else if (connected && room.remote) view = 'together';
  else if (room.status === 'opening') view = 'opening';
  else if (guest) view = room.status === 'nohost' ? 'nohost' : 'joining';
  else view = room.status === 'left' ? 'left' : 'hosting';
  const copyText = VIEWS[view];
  // while the booth is opening, show the panel's outline instead of words that flash past
  const loading = phase === 'stage' && !(connected && room.remote) && (room.status === 'idle' || room.status === 'opening' || (guest && room.status === 'connecting'));
  const sub =
    view === 'shooting'
      ? phase === 'countdown'
        ? 'Get ready… the song starts after the countdown.'
        : ''
      : copyText.sub;

  const statusText: Record<string, string> = {
    idle: guest ? 'not connected yet' : 'not connected',
    opening: 'opening the booth…',
    waiting: 'waiting for your other half to open the link',
    connecting: 'connecting…',
    connected: 'connected',
    left: 'they left · same link still works',
    nohost: 'waiting for the booth to open…',
    error: 'couldn’t connect · check your connection',
  };

  // the slot holding the live cameras
  const liveSlot = phase === 'stage' || shooting ? (shooting ? shotIndex : 0) : null;
  const pair = (i: number): [string | null, string | null] => (me === 'l' ? [mine[i], theirs[i]] : [theirs[i], mine[i]]);

  const line = phase === 'countdown' ? 'get ready…' : track.current.lines[shotIndex];
  /** The line to sing: inside the card on wide screens, its own little card between the camera and the strips on phones. */
  const lyric = (inCard: boolean) => (
    <div className={inCard ? 'mt-6 border-t-2 border-dashed border-[#efc6d3] pt-5' : 'w-full max-w-[560px] rounded-2xl bg-paper/85 px-5 py-4 backdrop-blur-sm'} aria-live="polite">
      <AnimatePresence mode="wait">
        <motion.p
          key={`${shotIndex}-${line}`}
          className={`font-display font-bold uppercase leading-[1.05] text-ink ${inCard ? 'text-[30px]' : 'text-[24px]'}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
        >
          {line}
        </motion.p>
      </AnimatePresence>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {Array.from({ length: N }, (_, i) => (
          <i key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-ink/15">
            <b
              className="absolute inset-y-0 left-0 bg-ink"
              style={{ width: `${(i < shotIndex ? 1 : i === shotIndex && phase === 'shooting' ? progress : 0) * 100}%` }}
            />
          </i>
        ))}
      </div>
    </div>
  );

  const liveFrame = (
    <LiveFrame
      me={me}
      myStream={camera.stream}
      theirStream={room.remote}
      myRef={myVideo}
      theirRef={theirVideo}
      waiting={guest ? 'connecting…' : 'waiting for them…'}
      count={phase === 'countdown' ? count : null}
      counter={`${shotIndex + 1}/${N}`}
      timer={phase === 'shooting' ? progress : null}
      big={!wide}
    />
  );

  return (
    <section className="relative flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-8" aria-label="Live Christmas duo booth">
      <Snow density={50} />

      <div className={`relative z-10 mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center gap-6 lg:flex-row lg:items-center ${phase === 'printing' ? 'lg:justify-center lg:gap-16' : 'lg:justify-between lg:gap-10'}`}>
        {/* left: the words */}
        <motion.div
          className={CARD}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {loading ? (
            <PanelSkeleton label="Opening the booth" />
          ) : (
          <>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blush/80 px-3 py-1.5 text-[13px] font-bold lowercase tracking-wide text-rose-dark">christmas</span>
          <AnimatePresence mode="wait">
            <motion.h1
              key={view}
              className="mt-3 font-display text-[40px] font-bold uppercase leading-[0.95] text-ink sm:text-[52px]"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
            >
              {copyText.title.map((l) => (
                <span key={l} className="block">
                  {l}
                </span>
              ))}
            </motion.h1>
          </AnimatePresence>
          {sub && (
            <p className="mt-4 text-[16px] leading-relaxed text-ink-soft" aria-live="polite">
              {sub}
            </p>
          )}
          {shooting && <p className="mt-3 text-[14px] font-bold uppercase tracking-wider text-rose-dark">pose {shotIndex + 1} of {N}</p>}
          {shooting && wide && lyric(true)}

          <div className="mt-6 flex flex-col items-start gap-3">
            {(view === 'start' || view === 'join') && (
              <button type="button" className="pxbtn pxbtn-lg" onClick={() => void askThenEnter()} data-sfx="none">
                {view === 'join' ? 'Join' : 'Start the booth'}
              </button>
            )}
            {(view === 'hosting' || view === 'left') && room.link && (
              <>
                <button type="button" className="pxbtn pxbtn-lg" onClick={() => void copy()}>
                  Share the link
                </button>
                <p className="break-all text-[14px] text-ink-soft">{room.link}</p>
              </>
            )}
            {view === 'together' && (
              <button type="button" className="pxbtn pxbtn-lg" onClick={startTogether} disabled={!canStart} data-sfx="none">
                Start
              </button>
            )}
            {view === 'together' && !canStart && <p className="text-[14px] text-ink-soft">your other half is still getting ready…</p>}
            {view === 'printed' && (
              <div className="flex w-full flex-col items-center gap-5">
                <button type="button" className="pxbtn pxbtn-lg w-full max-w-[320px]" onClick={() => openEditorRef.current(true)}>
                  Decorate them
                </button>
                <div className="flex items-center justify-center gap-4">
                  <button type="button" className="pxicon" onClick={() => void saveStrips()} aria-label="Download" title="Download">
                    <PxIcon name="download" size={21} />
                  </button>
                  <button type="button" className="pxicon" onClick={() => void shareStrips()} aria-label="Share" title="Share">
                    <PxIcon name="share" size={21} />
                  </button>
                  <button type="button" className="pxicon" onClick={() => againRef.current(true)} aria-label="Take new photos" title="Take new photos">
                    <PxIcon name="retake" size={21} />
                  </button>
                </div>
              </div>
            )}
            {!shooting && phase !== 'collect' && phase !== 'printing' && <StatusDot on={connected}>{statusText[room.status]}</StatusDot>}
          </div>
          </>
          )}
        </motion.div>

        {/* right: the machine printing, or the two strips */}
        {phase === 'printing' ? (
          <motion.div className="w-full max-w-[min(680px,calc((100dvh-120px)*0.944))]" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
            <PrinterMachine strips={raw} aspect={RAW_W / RAW_H} variant="xmas" onDone={() => setPrinted(true)} />
          </motion.div>
        ) : (
        <div className="flex w-full flex-col items-center gap-4 lg:flex-1 lg:flex-row lg:justify-center lg:gap-8">
          {!wide && liveSlot !== null && <div className="w-full max-w-[560px]">{liveFrame}</div>}
          {!wide && shooting && lyric(false)}
          <div className="flex items-start justify-center gap-4 sm:gap-6">
            {[0, 1].map((s) => (
              <motion.div
                key={s}
                className="flex flex-col gap-2.5 rounded-md bg-champagne p-2.5 sm:gap-3 sm:p-3.5"
                style={{
                  width: wide ? 'min(340px, calc((100dvh - 170px) / 2.15), calc((100vw - 660px) / 2))' : 'min(44vw, 240px)',
                  boxShadow: '0 0 0 3px #9A3E67, 8px 10px 0 rgba(107,39,71,.18)',
                  rotate: s ? 1 : -1,
                }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + s * 0.08 }}
              >
                {Array.from({ length: PER }, (_, k) => {
                  const i = s * PER + k;
                  if (wide && liveSlot === i) return <div key={i}>{liveFrame}</div>;
                  const [l, r] = pair(i);
                  const isIntroSlot = phase === 'intro' && i === 0;
                  return (
                    <div
                      key={i}
                      className={`relative grid aspect-[2/1] grid-cols-2 overflow-hidden bg-[#5B2440] ${liveSlot === i ? 'outline outline-[3px] outline-offset-2 outline-berry' : ''}`}
                    >
                      {(l || r) && <motion.span className="pointer-events-none absolute inset-0 z-10 bg-white" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} aria-hidden="true" />}
                      {[l, r].map((src, h) =>
                        src ? (
                          <motion.img key={h} src={src} alt="" className="h-full w-full object-cover"  />
                        ) : (
                          <span key={h} className="relative block">
                            {isIntroSlot && (
                              <span className="absolute inset-2 flex items-end justify-center rounded-sm border border-dashed border-paper/40 pb-2 text-[12px] text-paper/80 sm:text-[13px]">
                                {(h === 0) === (me === 'l') ? 'you' : guest ? 'them' : 'your other half'}
                              </span>
                            )}
                          </span>
                        ),
                      )}
                      <span className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-paper/25" aria-hidden="true" />
                    </div>
                  );
                })}
              </motion.div>
            ))}
          </div>
        </div>
        )}
      </div>

      <PermissionGate
        open={gate}
        status={camera.status}
        error={camera.error}
        onAllow={() => {
          rememberCameraConsent();
          void (phase === 'intro' ? enter() : backToStage());
        }}
        onClose={() => setGate(false)}
      />
      <Toast message={toast} />
    </section>
  );
}

/** The live pair: host on the left, guest on the right, the same on both screens. */
function LiveFrame({
  me,
  myStream,
  theirStream,
  myRef,
  theirRef,
  waiting,
  count,
  counter,
  timer,
  big,
}: {
  me: 'l' | 'r';
  myStream: MediaStream | null;
  theirStream: MediaStream | null;
  myRef: RefObject<HTMLVideoElement>;
  theirRef: RefObject<HTMLVideoElement>;
  waiting: string;
  count: number | null;
  counter: string;
  timer: number | null;
  big: boolean;
}) {
  const half = (side: 'l' | 'r') => {
    const isMe = side === me;
    const stream = isMe ? myStream : theirStream;
    return (
      <div className="relative overflow-hidden bg-[#5B2440]">
        {stream ? (
          <LiveVideo ref={isMe ? myRef : theirRef} stream={stream} label={isMe ? 'Your camera' : 'Your other half'} />
        ) : (
          <span className="absolute inset-2 flex items-end justify-center rounded-sm border border-dashed border-paper/40 pb-2 text-[13px] text-paper/80">
            {isMe ? 'you' : waiting}
          </span>
        )}
        {stream && (
          <span className="absolute left-1.5 top-1.5 rounded bg-paper/85 px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink">
            {isMe ? 'you' : 'them'}
          </span>
        )}
      </div>
    );
  };
  return (
    <div
      className={`relative grid aspect-[2/1] grid-cols-2 overflow-hidden ${big ? 'rounded-md' : ''}`}
      style={{ boxShadow: big ? '0 0 0 3px #9A3E67, 8px 10px 0 rgba(107,39,71,.18)' : '0 0 0 3px #AE466B' }}
    >
      {half('l')}
      {half('r')}
      <span className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-paper/60" aria-hidden="true" />
      <CountdownSprite n={count} id="duo" plain />
      <span className="absolute right-2 top-1.5 z-10 font-display text-[15px] font-bold text-paper" style={{ textShadow: '0 1px 3px rgba(0,0,0,.5)' }}>
        {counter}
      </span>
      {timer !== null && (
        <span className="absolute inset-x-0 bottom-0 z-10 h-1.5 bg-paper/30" aria-hidden="true">
          <span className="block h-full bg-paper" style={{ width: `${timer * 100}%` }} />
        </span>
      )}
    </div>
  );
}
