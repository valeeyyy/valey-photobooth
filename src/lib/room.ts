/**
 * Two-person rooms over WebRTC (peer to peer) with PeerJS. The public
 * PeerJS broker only introduces the two browsers; photos and video go
 * directly between them. The host's room id is the share link.
 */
import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Role = 'host' | 'guest';
export type RoomStatus = 'idle' | 'opening' | 'waiting' | 'connecting' | 'connected' | 'left' | 'nohost' | 'error';

const ICE = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
  ],
};

const ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789';
const newId = (prefix: string) =>
  `${prefix}-` + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => ALPHA[b % 32]).join('');

const MINE = 'pb-rooms-mine';
const mine = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(MINE) || '[]');
  } catch {
    return [];
  }
};
const markMine = (id: string) => {
  try {
    sessionStorage.setItem(MINE, JSON.stringify([...mine().filter((x) => x !== id), id].slice(-20)));
  } catch {
    /* private mode */
  }
};

/** The room in the URL, and whether this browser opened it. */
export function roomFromUrl(): { id: string | null; isMine: boolean } {
  const id = new URLSearchParams(location.search).get('room');
  return { id, isMine: !!id && mine().includes(id) };
}

export type Msg = { t: string; [k: string]: unknown };

interface Options {
  prefix: string;
  tab: string;
  /** Send/receive live video too. */
  video: boolean;
  onMessage: (m: Msg) => void;
  onConnect?: () => void;
}

export function useRoom({ prefix, tab, video, onMessage, onConnect }: Options) {
  const [role, setRole] = useState<Role>(() => {
    const r = roomFromUrl();
    return r.id && !r.isMine ? 'guest' : 'host';
  });
  const [status, setStatus] = useState<RoomStatus>('idle');
  const [link, setLink] = useState('');
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const hostId = useRef<string | null>(roomFromUrl().id);
  const rtt = useRef(0);
  const retry = useRef<ReturnType<typeof setTimeout>>();
  const alive = useRef(true);
  const handlers = useRef({ onMessage, onConnect });
  handlers.current = { onMessage, onConnect };

  const send = useCallback((m: Msg) => {
    const c = connRef.current;
    if (c && c.open) c.send(m);
  }, []);

  const wireConn = useCallback(
    (c: DataConnection, r: Role) => {
      connRef.current = c;
      c.on('open', () => {
        if (!alive.current) return;
        setStatus('connected');
        for (let k = 0; k < 3; k++) setTimeout(() => send({ t: 'ping', at: performance.now() }), 200 + k * 400);
        handlers.current.onConnect?.();
      });
      c.on('data', (d) => {
        const m = d as Msg;
        if (!m || typeof m !== 'object') return;
        if (m.t === 'ping') send({ t: 'pong', at: m.at });
        else if (m.t === 'pong') rtt.current = performance.now() - (m.at as number);
        else handlers.current.onMessage(m);
      });
      c.on('close', () => {
        if (connRef.current !== c || !alive.current) return;
        connRef.current = null;
        setRemote(null);
        setStatus(r === 'host' ? 'left' : 'nohost');
        if (r === 'guest') retry.current = setTimeout(() => joinHost(), 3000);
      });
      c.on('error', (e) => console.warn('conn', e));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [send],
  );

  const wireCall = useCallback((call: MediaConnection) => {
    callRef.current = call;
    call.on('stream', (s) => alive.current && setRemote(s));
    call.on('close', () => {
      if (callRef.current === call && alive.current) setRemote(null);
    });
  }, []);

  const joinHost = useCallback(() => {
    const p = peerRef.current;
    if (!p || !hostId.current || !alive.current) return;
    if (connRef.current?.open) return;
    setStatus('connecting');
    wireConn(p.connect(hostId.current, { reliable: true }), 'guest');
    if (video && streamRef.current) wireCall(p.call(hostId.current, streamRef.current));
  }, [video, wireConn, wireCall]);

  const openPeer = (id?: string) =>
    new Promise<Peer>((res, rej) => {
      const p = id ? new Peer(id, { config: ICE, debug: 1 }) : new Peer({ config: ICE, debug: 1 });
      p.on('open', () => res(p));
      p.on('error', (e) => {
        if (!p.open) rej(e);
        else {
          console.warn('peer', e.type, e);
          if (e.type === 'peer-unavailable' && alive.current) {
            setStatus('nohost');
            clearTimeout(retry.current);
            retry.current = setTimeout(() => joinHost(), 4000);
          }
        }
      });
      p.on('disconnected', () => {
        try {
          p.reconnect();
        } catch {
          /* destroyed */
        }
      });
    });

  /** Open (host) or join (guest) the room. Pass the camera stream when video is on. */
  const open = useCallback(
    async (stream?: MediaStream | null): Promise<boolean> => {
      streamRef.current = stream ?? null;
      if (peerRef.current && !peerRef.current.destroyed) {
        if (role === 'guest') joinHost();
        return true;
      }
      setStatus('opening');
      try {
        if (role === 'host') {
          const fromUrl = roomFromUrl();
          let id = fromUrl.id && fromUrl.isMine ? fromUrl.id : newId(prefix);
          let p: Peer;
          try {
            p = await openPeer(id);
          } catch (e) {
            if ((e as { type?: string }).type !== 'unavailable-id') throw e;
            id = newId(prefix);
            p = await openPeer(id);
          }
          if (!alive.current) {
            p.destroy();
            return false;
          }
          peerRef.current = p;
          markMine(id);
          const url = `${location.origin}${location.pathname}?tab=${tab}&room=${id}`;
          history.replaceState(null, '', `?tab=${tab}&room=${id}`);
          setLink(url);
          p.on('connection', (c) => {
            // one friend per room; a reconnect replaces a dead link
            if (connRef.current?.open) {
              c.on('open', () => {
                c.send({ t: 'full' });
                setTimeout(() => c.close(), 300);
              });
              return;
            }
            wireConn(c, 'host');
          });
          p.on('call', (call) => {
            if (callRef.current && callRef.current !== call) callRef.current.close();
            call.answer(streamRef.current ?? undefined);
            wireCall(call);
          });
          setStatus('waiting');
        } else {
          const p = await openPeer();
          if (!alive.current) {
            p.destroy();
            return false;
          }
          peerRef.current = p;
          joinHost();
        }
        return true;
      } catch (e) {
        console.warn('room', e);
        if (alive.current) setStatus('error');
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [role, prefix, tab, joinHost, wireConn, wireCall],
  );

  /** Swap the outgoing camera (after the camera was restarted). */
  const replaceStream = useCallback((stream: MediaStream | null) => {
    streamRef.current = stream;
    const pc = callRef.current?.peerConnection;
    const track = stream?.getVideoTracks()[0];
    if (!pc || !track) return;
    pc.getSenders()
      .filter((s) => s.track?.kind === 'video' || s.track === null)
      .forEach((s) => void s.replaceTrack(track).catch(() => undefined));
  }, []);

  /** Leave the room and start a fresh one next time. */
  const close = useCallback(() => {
    clearTimeout(retry.current);
    connRef.current?.close();
    callRef.current?.close();
    peerRef.current?.destroy();
    peerRef.current = null;
    connRef.current = null;
    callRef.current = null;
    hostId.current = null;
    setRemote(null);
    setLink('');
    setStatus('idle');
    setRole('host');
    history.replaceState(null, '', `?tab=${tab}`);
  }, [tab]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(retry.current);
      peerRef.current?.destroy();
    };
  }, []);

  return { role, status, link, remote, open, send, close, replaceStream, rtt: () => rtt.current };
}

/** Copy or share a link; returns a short message for a toast. */
export async function shareLink(url: string, text: string): Promise<string | null> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'photobooth', text, url });
      return null;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return null;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Link copied';
  } catch {
    return 'Copy the link below';
  }
}
