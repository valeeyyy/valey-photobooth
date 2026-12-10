import { useEffect } from 'react';
import type { CameraErrorKind, CameraStatus } from '../hooks/useCamera';
import { ASSETS } from '../lib/assets';
import { sfx } from '../lib/sound';
import { Modal } from './ui';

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
      <img
        src={ASSETS.camera}
        alt=""
        aria-hidden="true"
        className="px mx-auto mb-2 w-[104px] select-none"
        style={{ imageRendering: 'pixelated', filter: isError ? 'grayscale(.7) opacity(.8)' : undefined }}
        draggable={false}
      />
      <h2 id="gate-title" className="text-[21px] font-semibold leading-tight text-ink">
        {isError ? ERRORS[error].title : 'Allow camera access?'}
      </h2>
      {isError && <p className="mt-1.5 text-[14px] text-ink-soft">{ERRORS[error].hint}</p>}
      <div className="mt-7 flex flex-col items-center gap-1">
        <button type="button" className="pxbtn min-w-[150px]" onClick={onAllow} disabled={busy} aria-busy={busy} data-autofocus>
          {busy ? '…' : isError ? 'Try again' : 'Allow'}
        </button>
        <button type="button" className="pxlink" onClick={onClose}>
          Not now
        </button>
      </div>
    </Modal>
  );
}
