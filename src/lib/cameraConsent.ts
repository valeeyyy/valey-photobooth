/**
 * One camera "yes" for the whole site: once someone allows the camera in any
 * booth (or the browser already has it allowed for this site), no other tab
 * shows the camera popup again.
 */
const KEY = 'camera-consent';

let consented = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

/** True when the popup can be skipped. */
export async function hasCameraConsent(): Promise<boolean> {
  if (consented) return true;
  try {
    const st = await navigator.permissions?.query({ name: 'camera' as PermissionName });
    if (st?.state === 'granted') {
      rememberCameraConsent();
      return true;
    }
  } catch {
    /* Firefox / Safari may not know the 'camera' permission name */
  }
  return false;
}

export function rememberCameraConsent() {
  consented = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* private mode */
  }
}

/** The browser said no: show the popup (with its error) again next time. */
export function forgetCameraConsent() {
  consented = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}
