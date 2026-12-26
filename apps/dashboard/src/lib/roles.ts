import type { Member, Role } from './types';

const ORDER: Role[] = ['viewer', 'developer', 'admin', 'owner'];

export const hasRole = (actual: Role, required: Role) =>
  ORDER.indexOf(actual) >= ORDER.indexOf(required);

/** Whom a role may add, change and remove. The API checks it again. */
export const canManage = (actor: Role, target: Role) =>
  actor === 'owner' || (actor === 'admin' && target !== 'owner');

/** Each role can also do everything of the ones before it. */
export const ROLES: { role: Role; name: string; text: string }[] = [
  {
    role: 'viewer',
    name: 'Viewer',
    text: 'Sees everything except the audit log, and changes nothing.',
  },
  {
    role: 'developer',
    name: 'Developer',
    text: 'Also manages endpoints and sends failed deliveries again.',
  },
  {
    role: 'admin',
    name: 'Admin',
    text: 'Also manages projects, API keys and members, and reads the audit log.',
  },
  {
    role: 'owner',
    name: 'Owner',
    text: 'Also manages the other owners.',
  },
];

export const roleName = (role: Role) =>
  ROLES.find((item) => item.role === role)!.name;

/** Those who can do the most first, then by name. */
export const byRole = (a: Member, b: Member) =>
  ORDER.indexOf(b.role) - ORDER.indexOf(a.role) || a.name.localeCompare(b.name);
