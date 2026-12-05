import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Booth } from './components/Booth';
import { Editor } from './components/editor/Editor';
import { Header } from './components/Header';
import { Landing } from './components/Landing';
import { PermissionGate } from './components/PermissionGate';
import { Printing } from './components/Printing';
import { Setup } from './components/Setup';
import { useCamera } from './hooks/useCamera';
import type { DateStamp } from './lib/compose';
import { computeLayout, DEFAULT_LAYOUT, type LayoutConfig } from './lib/layout';
import { preloadUi } from './lib/assets';
import { installButtonSounds, setMuted as setSfxMuted, unlockAudio } from './lib/sound';
import { stampDate } from './lib/util';

type Screen = 'landing' | 'setup' | 'booth' | 'printing' | 'editor';

/** How much the pink veil softens the street scene on each screen. */
const VEIL: Record<Screen, number> = { landing: 0, setup: 0.25, booth: 0.55, printing: 0.15, editor: 0.6 };

export default function App() {
  const [screen, setScreen] = useState<Screen>('landing');
  const [gateOpen, setGateOpen] = useState(false);
  const [config, setConfig] = useState<LayoutConfig>(DEFAULT_LAYOUT);
  const layout = useMemo(() => computeLayout(config), [config]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'pixel' }));
  const [muted, setMuted] = useState(false);
  const camera = useCamera();
  // Set once the user has said yes in our own camera dialog this visit.
  const consented = useRef(false);

  useEffect(() => {
    void preloadUi();
    return installButtonSounds();
  }, []);
  useEffect(() => setSfxMuted(muted), [muted]);

  const enterBooth = useCallback(async () => {
    const ok = await camera.start();
    if (ok) {
      setGateOpen(false);
      setScreen('booth');
    } else {
      setGateOpen(true); // shows the short error state + "Try again"
    }
  }, [camera]);

  const requestCamera = useCallback(() => {
    unlockAudio();
    if (consented.current) void enterBooth();
    else setGateOpen(true);
  }, [enterBooth]);

  const handleAllow = useCallback(() => {
    unlockAudio();
    consented.current = true;
    void enterBooth();
  }, [enterBooth]);

  const closeGate = useCallback(() => {
    setGateOpen(false);
    camera.stop();
  }, [camera]);

  const goHome = useCallback(() => {
    camera.stop();
    setGateOpen(false);
    setPhotos([]);
    setScreen('landing');
  }, [camera]);

  // Never run the booth without a live stream.
  useEffect(() => {
    if (screen === 'booth' && camera.status === 'error') {
      setScreen('setup');
      setGateOpen(true);
    }
  }, [screen, camera.status]);

  const handleShotsDone = useCallback(
    (shots: string[]) => {
      camera.stop(); // camera off as soon as the session is over
      setPhotos(shots);
      setScreen('printing');
    },
    [camera],
  );

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden">
      <div className="scene" aria-hidden="true" />
      <div className="scene-veil" style={{ opacity: VEIL[screen] }} aria-hidden="true" />
      <Header muted={muted} onToggleMute={() => setMuted((m) => !m)} onHome={screen === 'landing' ? undefined : goHome} />

      <main className="relative z-10 flex flex-1 flex-col">
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            className="flex flex-1 flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            {screen === 'landing' && <Landing onStart={() => setScreen('setup')} />}
            {screen === 'setup' && <Setup value={config} onChange={setConfig} onContinue={requestCamera} />}
            {screen === 'booth' && camera.stream && (
              <Booth stream={camera.stream} layout={layout} onComplete={handleShotsDone} />
            )}
            {screen === 'printing' && (
              <Printing
                photos={photos}
                layout={layout}
                stamp={stamp}
                onRetake={() => {
                  setPhotos([]);
                  setScreen('setup');
                }}
                onEdit={() => setScreen('editor')}
              />
            )}
            {screen === 'editor' && (
              <Editor photos={photos} layout={layout} stamp={stamp} onStamp={setStamp} onStartOver={goHome} />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <PermissionGate open={gateOpen} status={camera.status} error={camera.error} onAllow={handleAllow} onClose={closeGate} />
    </div>
  );
}
