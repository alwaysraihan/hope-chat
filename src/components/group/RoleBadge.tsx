import React from 'react';
import { Pill } from '../../ui';
import { ROLE_LABEL, type Role } from '../../services/v2/groupAdmin';

/** Text badge so role never depends on colour alone. Members get none. */
export function RoleBadge({ role, muted }: { role: Role; muted?: boolean }) {
  if (muted) return <Pill label="Muted" tone="warn" />;
  if (role === 'MEMBER') return null;
  return <Pill label={ROLE_LABEL[role]} tone={role === 'OWNER' ? 'info' : 'neutral'} />;
}
