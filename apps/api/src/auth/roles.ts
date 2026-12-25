import type { MemberRole } from '@hookflow/database';

const RANK: Record<MemberRole, number> = {
  viewer: 0,
  developer: 1,
  admin: 2,
  owner: 3,
};

export const hasRole = (actual: MemberRole, required: MemberRole): boolean =>
  RANK[actual] >= RANK[required];

/** Admins manage everyone except owners, so they cannot promote themselves. */
export const canAssign = (actor: MemberRole, target: MemberRole): boolean =>
  actor === 'owner' || (actor === 'admin' && target !== 'owner');
