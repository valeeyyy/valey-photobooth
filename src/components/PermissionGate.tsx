import { Camera, CameraOff } from 'lucide-react';
import type { CameraErrorKind, CameraStatus } from '../hooks/useCamera';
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
  const Icon = isError ? CameraOff : Camera;

  return (
    <Modal open={open} onClose={onClose} labelledBy="gate-title">
      <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-full bg-linen text-ink-soft">
        <Icon size={20} strokeWidth={1.3} aria-hidden="true" />
      </div>
      <h2 id="gate-title" className="font-serif text-[22px] font-normal leading-tight text-ink">
        {isError ? ERRORS[error].title : 'Allow camera access?'}
      </h2>
      {isError && <p className="mt-2 text-[12px] text-ink-mute">{ERRORS[error].hint}</p>}
      <div className="mt-7 flex flex-col gap-1.5">
        <button type="button" className="pill-fill w-full" onClick={onAllow} disabled={busy} aria-busy={busy} data-autofocus>
          {busy ? '…' : isError ? 'Try again' : 'Allow'}
        </button>
        <button type="button" className="pill-text w-full" onClick={onClose}>
          Not now
        </button>
      </div>
    </Modal>
  );
}
