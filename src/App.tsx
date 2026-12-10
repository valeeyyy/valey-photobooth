import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { ClassicBooth } from './components/ClassicBooth';
import { Header } from './components/Header';
import { HeartBooth } from './components/heart/HeartBooth';
import { LiveDuo } from './components/live/LiveDuo';
import { tabFromUrl, type TabId } from './components/tabs';
import { ASSETS, preloadUi } from './lib/assets';
import { installButtonSounds, setMuted as setSfxMuted } from './lib/sound';

/** Each booth has its own illustrated scene. */
const THEME = { classic: 'default', live: 'christmas', heart: 'valentine' } as const;

export default function App() {
  const [tab, setTab] = useState<TabId>(tabFromUrl);
  const [muted, setMuted] = useState(false);
  const [veil, setVeil] = useState(0);
  const [home, setHomeState] = useState<(() => void) | undefined>(undefined);

  useEffect(() => {
    void preloadUi();
    return installButtonSounds();
  }, []);
  useEffect(() => setSfxMuted(muted), [muted]);

  // functions in state must be wrapped
  const setHome = useCallback((fn: (() => void) | undefined) => setHomeState(() => fn), []);

  const switchTab = (t: TabId) => {
    if (t === tab) return;
    history.replaceState(null, '', t === 'classic' ? location.pathname : `?tab=${t}`);
    setHome(undefined);
    setTab(t);
  };

  const props = { setVeil, setHome };

  return (
    <div className="relative flex min-h-[100dvh] flex-col overflow-x-hidden">
      <AnimatePresence initial={false}>
        <motion.picture
          key={THEME[tab]}
          className="scene"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        >
          <source media="(max-aspect-ratio: 4/5)" srcSet={ASSETS.scenes[THEME[tab]].tall} />
          <img src={ASSETS.scenes[THEME[tab]].wide} alt="" draggable={false} />
        </motion.picture>
      </AnimatePresence>
      <div className="scene-veil" style={{ opacity: veil }} aria-hidden="true" />
      <Header muted={muted} onToggleMute={() => setMuted((m) => !m)} onHome={home} tab={tab} onTab={switchTab} />

      <main className="relative z-10 flex flex-1 flex-col">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            className="flex flex-1 flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            {tab === 'classic' && <ClassicBooth {...props} />}
            {tab === 'live' && <LiveDuo {...props} />}
            {tab === 'heart' && <HeartBooth {...props} />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
