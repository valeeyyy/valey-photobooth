import { useCallback, useMemo, useRef, useState } from 'react';
import type { EditPatch, SharedEdit } from './Editor';

/**
 * Editing together over a booth's room: `shared` goes to the Editor, `receive`
 * takes the other person's changes ({ t: 'edit', patch } messages), and `reset`
 * forgets them when a new set of photos starts.
 */
export function useSharedEdit(send: (m: { t: string; [k: string]: unknown }) => void) {
  const [incoming, setIncoming] = useState<SharedEdit['incoming']>(null);
  const all = useRef<EditPatch>({});
  const seq = useRef(0);
  const sendRef = useRef(send);
  sendRef.current = send;

  const receive = useCallback((patch: EditPatch) => {
    all.current = { ...all.current, ...patch };
    setIncoming({ seq: ++seq.current, patch, all: all.current });
  }, []);
  const reset = useCallback(() => {
    all.current = {};
    setIncoming(null);
  }, []);
  const shared = useMemo<SharedEdit>(() => ({ send: (patch) => sendRef.current({ t: 'edit', patch }), incoming }), [incoming]);
  return { shared, receive, reset };
}
