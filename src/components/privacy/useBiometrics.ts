import { useEffect, useState } from 'react';
import { biometryKind } from '../../services/v2/chatLock';

/** Whether Face ID / fingerprint can be used on this device, and what to call it. null until checked. */
export function useBiometrics(): { ready: boolean; available: boolean; label: string } {
  const [kind, setKind] = useState<Awaited<ReturnType<typeof biometryKind>> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void biometryKind().then(k => { if (alive) setKind(k); });
    return () => { alive = false; };
  }, []);
  return {
    ready: kind !== undefined,
    available: !!kind,
    label: kind === 'face' ? 'Face ID' : kind === 'touch' ? 'fingerprint' : 'Face ID / fingerprint',
  };
}
