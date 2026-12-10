import { useEffect } from 'react';
import type { CameraErrorKind, CameraStatus } from '../hooks/useCamera';
import { sfx } from '../lib/sound';
import { Modal, PxIcon } from './ui';

interface Props {
  open: boolean;
  status: CameraStatus;
  error: CameraErrorKind | null;
  onAllow: () => void;
  onClose: () => void;
}

const ERRORS: Record<CameraErrorKind, { title: string; hint: string }> = {
  denied: { title: 'Camera blocked', hint: 'Allow it in your browser’s site settings.' },
  notfound: { title: 'No camera found', hint: 'Connect a camera and try again.' },
  inuse: { title: 'Camera in use', hint: 'Close other apps using it.' },
  insecure: { title: 'HTTPS needed', hint: 'Open this page over https.' },
  unsupported: { title: 'Not supported', hint: 'Try a recent browser.' },
  ended: { title: 'Camera stopped', hint: 'Reconnect and try again.' },
  unknown: { title: 'Something went wrong', hint: 'Please try again.' },
};

/**
 * Pre-permission card. getUserMedia is only called after "Allow".
 */
export function PermissionGate({ open, status, error, onAllow, onClose }: Props) {
  const isError = status === 'error' && !!error;
  const busy = status === 'requesting';

  useEffect(() => {
    if (open && isError) sfx.error();
  }, [open, isError]);

  return (
    <Modal open={open} onClose={onClose} labelledBy="gate-title">
      <div
        className={`mx-auto mb-4 grid h-20 w-20 place-items-center rounded-full ${isError ? 'bg-ink/10 text-ink-soft' : 'bg-gradient-to-b from-[#ffc3d8] to-[#f9a3c3] text-rose-dark'}`}
        style={{ boxShadow: 'inset 0 0 0 1.5px rgba(154,62,103,.25), 0 8px 20px rgba(154,62,103,.2)' }}
        aria-hidden="true"
      >
        <PxIcon name="camera" size={34} />
      </div>
      <h2 id="gate-title" className="font-display text-[23px] font-bold leading-tight text-ink">
        {isError ? ERRORS[error].title : 'Allow camera access?'}
      </h2>
      {isError ? <p className="mt-2 text-[15px] text-ink-soft">{ERRORS[error].hint}</p> : <p className="mt-2 text-[15px] text-ink-soft">Your camera is only used for your photos, right here in your browser.</p>}
      <div className="mt-6 flex flex-col items-center gap-1">
        <button type="button" className="pxbtn pxbtn-lg w-full" onClick={onAllow} disabled={busy} aria-busy={busy} data-autofocus>
          {busy ? '…' : isError ? 'Try again' : 'Allow'}
        </button>
        <button type="button" className="pxlink" onClick={onClose}>
          Not now
        </button>
      </div>
    </Modal>
  );
}
