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
import { unlockAudio } from './lib/sound';
import { stampDate } from './lib/util';

type Screen = 'landing' | 'setup' | 'booth' | 'printing' | 'editor';

export default function App() {
  const [screen, setScreen] = useState<Screen>('landing');
  const [gateOpen, setGateOpen] = useState(false);
  const [config, setConfig] = useState<LayoutConfig>(DEFAULT_LAYOUT);
  const layout = useMemo(() => computeLayout(config), [config]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [stamp, setStamp] = useState<DateStamp>(() => ({ show: true, text: stampDate(), font: 'serif' }));
  const [muted, setMuted] = useState(false);
  const camera = useCamera();
  // Set once the user has said yes in our own camera dialog this visit.
  const consented = useRef(false);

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
    <div className="grain relative flex min-h-[100dvh] flex-col overflow-x-hidden">
      <Header muted={muted} onToggleMute={() => setMuted((m) => !m)} onHome={screen === 'landing' ? undefined : goHome} />

      <main className="relative z-10 flex flex-1 flex-col">
        <AnimatePresence mode="wait">
          <motion.div
            key={screen}
            className="flex flex-1 flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            {screen === 'landing' && <Landing onStart={() => setScreen('setup')} />}
            {screen === 'setup' && <Setup value={config} onChange={setConfig} onContinue={requestCamera} />}
            {screen === 'booth' && camera.stream && (
              <Booth stream={camera.stream} layout={layout} muted={muted} onComplete={handleShotsDone} />
            )}
            {screen === 'printing' && (
              <Printing
                photos={photos}
                layout={layout}
                stamp={stamp}
                muted={muted}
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
