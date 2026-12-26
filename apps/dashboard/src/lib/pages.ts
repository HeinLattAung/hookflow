import type { Project } from './types';

/** In groups: what happened, then what is set up, then the whole organization. */
export const PAGES = [
  [
    ['', 'Overview'],
    ['/events', 'Events'],
    ['/deliveries', 'Deliveries'],
    ['/replays', 'Replays'],
  ],
  [
    ['/endpoints', 'Endpoints'],
    ['/api-keys', 'API keys'],
    ['/settings', 'Settings'],
  ],
  [
    ['/members', 'Members'],
    ['/audit-log', 'Audit log'],
  ],
] as const;

export interface CurrentProject {
  id: string;
  /** Undefined while loading, or if it does not exist. */
  project?: Project;
  organization?: string;
  canEdit: boolean;
  canManage: boolean;
}
