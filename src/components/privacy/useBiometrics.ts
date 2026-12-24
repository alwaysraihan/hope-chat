import { useEffect, useState } from 'react';
import { biometryKind, chatBiometryKind } from '../../services/v2/chatLock';

/**
 * Whether Face ID / fingerprint can be used on this device, and what to call it. null until checked.
 * 'strict' (hidden chats) leaves out Android face unlock with a normal camera.
 */
export function useBiometrics(scope: 'chat' | 'strict' = 'chat'): { ready: boolean; available: boolean; label: string; /** Camera face unlock may be part of it: say it is less safe. */ camera: boolean } {
  const [kind, setKind] = useState<Awaited<ReturnType<typeof chatBiometryKind>> | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void (scope === 'strict' ? biometryKind() : chatBiometryKind()).then(k => { if (alive) setKind(k); });
    return () => { alive = false; };
  }, [scope]);
  return {
    ready: kind !== undefined,
    available: !!kind,
    camera: kind === 'phone',
    label: kind === 'face' ? 'Face ID' : kind === 'touch' ? 'fingerprint' : kind === 'phone' ? 'face or fingerprint' : 'Face ID / fingerprint',
  };
}
