import { shortUrl } from './format';
import type { AuditEntry } from './types';

/** What follows the name of the person. `target` is what it was done to. */
interface Sentence {
  before: string;
  target?: string;
  after?: string;
}

/** An entry of the audit log as a person would say it. */
export function sentenceOf(entry: AuditEntry): Sentence {
  const { action, metadata, targetName, targetId, actorUserId } = entry;
  const text = (key: string) => {
    const value = metadata[key];
    return typeof value === 'string' ? value : undefined;
  };
  // The name of that time, if it was saved.
  const target = text('name') ?? targetName ?? undefined;
  // Older entries of an endpoint keep the URL it had then.
  const url = text('url') ?? targetName;
  const endpoint = url ? shortUrl(url) : undefined;
  switch (action) {
    case 'organization.created':
      return { before: 'created the organization' };
    case 'member.added':
      return { before: 'added', target, after: `as ${text('role')}` };
    case 'member.role_changed':
      return {
        before: 'changed the role of',
        target: targetId === actorUserId ? 'themselves' : target,
        after: `from ${text('from')} to ${text('to')}`,
      };
    case 'member.removed':
      return targetId === actorUserId
        ? { before: 'left the organization' }
        : { before: 'removed', target, after: `(${text('role')})` };
    case 'project.created':
      return { before: 'created the project', target };
    case 'project.renamed':
      return { before: 'renamed a project to', target };
    case 'project.deleted':
      return { before: 'deleted the project', target };
    case 'endpoint.created':
      return { before: 'added the endpoint', target: endpoint };
    case 'endpoint.updated':
      return { before: change(metadata), target: endpoint };
    case 'endpoint.secret_rotated':
      return {
        before: 'rotated the signing secret of',
        target: endpoint,
        after: overlap(metadata.overlapHours),
      };
    case 'endpoint.deleted':
      return { before: 'deleted the endpoint', target: endpoint };
    case 'api_key.created':
      return { before: 'created the API key', target };
    case 'api_key.revoked':
      return { before: 'revoked the API key', target };
    case 'delivery.replayed':
      return { before: 'sent a delivery again:', target };
    case 'replay.created':
      return text('eventType')
        ? {
            before: 'sent failed',
            target: text('eventType'),
            after: 'deliveries again',
          }
        : { before: 'sent failed deliveries again' };
    default:
      // A newer API may know more. Better the raw name than a gap in the log.
      return { before: `did ${action}`, target };
  }
}

/** Enabling and disabling are sent alone, every other change with the form. */
function change(metadata: AuditEntry['metadata']): string {
  if (Object.keys(metadata).join() !== 'enabled') return 'edited the endpoint';
  return metadata.enabled ? 'enabled the endpoint' : 'disabled the endpoint';
}

function overlap(hours: unknown): string | undefined {
  if (typeof hours !== 'number') return undefined;
  if (hours === 0) return 'and ended the old one at once';
  return `and kept the old one for ${hours % 24 === 0 && hours > 24 ? `${hours / 24} days` : `${hours} hours`}`;
}
