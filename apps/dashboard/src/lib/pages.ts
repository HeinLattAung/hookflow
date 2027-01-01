import {
  FileText,
  House,
  Inbox,
  KeyRound,
  Mail,
  RotateCcw,
  SlidersHorizontal,
  Store,
  Users,
} from 'lucide-react';
import type { Project } from './types';

/** In groups: what happened, then what is set up, then the whole organization. */
export const PAGES = [
  [
    ['', 'Overview', House],
    ['/events', 'Events', Inbox],
    ['/deliveries', 'Deliveries', Mail],
    ['/replays', 'Replays', RotateCcw],
  ],
  [
    ['/endpoints', 'Endpoints', Store],
    ['/api-keys', 'API keys', KeyRound],
    ['/settings', 'Settings', SlidersHorizontal],
  ],
  [
    ['/members', 'Members', Users],
    ['/audit-log', 'Audit log', FileText],
  ],
] as const;

/** Always in sight on a phone. The others are behind "More". */
export const TABS: readonly string[] = ['', '/deliveries', '/endpoints'];

/**
 * Opened many times a day, so their scripts are there before anyone asks. Those
 * of the others load when a pointer or the keyboard reaches their link.
 */
export const OFTEN: readonly string[] = [...TABS, '/events'];

export interface CurrentProject {
  id: string;
  /** Undefined while loading, or if it does not exist. */
  project?: Project;
  organization?: string;
  canEdit: boolean;
  canManage: boolean;
}
