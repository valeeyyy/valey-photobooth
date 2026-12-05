import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'error';
export type CameraErrorKind =
  | 'denied'
  | 'notfound'
  | 'inuse'
  | 'insecure'
  | 'unsupported'
  | 'ended'
  | 'unknown';

function classify(err: unknown): CameraErrorKind {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'notfound';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'inuse';
    default:
      return 'unknown';
  }
}

/**
 * Owns the webcam MediaStream. Nothing touches the camera until `start()`
 * is called (which only happens after the user clicks "Allow camera").
 * All tracks are stopped on `stop()` and on unmount.
 */
export function useCamera() {
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<CameraErrorKind | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // Incremented on every start/stop so a slow getUserMedia that resolves
  // after the user already left can be discarded (and its tracks stopped).
  const requestId = useRef(0);

  const release = useCallback((s: MediaStream | null) => {
    s?.getTracks().forEach((t) => t.stop());
  }, []);

  const stop = useCallback(() => {
    requestId.current++;
    release(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setStatus('idle');
  }, [release]);

  const start = useCallback(async (): Promise<boolean> => {
    const id = ++requestId.current;
    setError(null);

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setError('insecure');
      setStatus('error');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('unsupported');
      setStatus('error');
      return false;
    }

    setStatus('requesting');
    try {
      let s: MediaStream;
      try {
        s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
      } catch (e) {
        // Some devices reject the size hints; retry with the bare minimum.
        if (e instanceof DOMException && e.name === 'OverconstrainedError') {
          s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        } else {
          throw e;
        }
      }

      if (id !== requestId.current) {
        release(s); // user navigated away while the prompt was open
        return false;
      }

      release(streamRef.current);
      streamRef.current = s;
      s.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (streamRef.current !== s) return;
        streamRef.current = null;
        setStream(null);
        setError('ended');
        setStatus('error');
      });
      setStream(s);
      setStatus('active');
      return true;
    } catch (e) {
      if (id !== requestId.current) return false;
      setError(classify(e));
      setStatus('error');
      return false;
    }
  }, [release]);

  useEffect(
    () => () => {
      requestId.current++;
      release(streamRef.current);
      streamRef.current = null;
    },
    [release],
  );

  return { status, error, stream, start, stop };
}
