import { describe, expect, it } from 'vitest';
import { sentenceOf } from './audit';
import type { AuditEntry } from './types';

const read = (action: string, rest: Partial<AuditEntry> = {}) => {
  const { before, target, after } = sentenceOf({
    action,
    actorUserId: 'me',
    targetId: 'other',
    targetName: 'Ko Ko',
    metadata: {},
    ...rest,
  } as AuditEntry);
  return [before, target, after].filter(Boolean).join(' ');
};

describe('sentenceOf', () => {
  it('tells what happened to members', () => {
    expect(read('member.added', { metadata: { role: 'viewer' } })).toBe(
      'added Ko Ko as viewer',
    );
    const metadata = { from: 'owner', to: 'admin' };
    expect(read('member.role_changed', { metadata })).toBe(
      'changed the role of Ko Ko from owner to admin',
    );
    expect(read('member.role_changed', { metadata, targetId: 'me' })).toBe(
      'changed the role of themselves from owner to admin',
    );
    expect(read('member.removed', { metadata: { role: 'admin' } })).toBe(
      'removed Ko Ko (admin)',
    );
    expect(read('member.removed', { targetId: 'me' })).toBe(
      'left the organization',
    );
  });

  it('tells what happened to an endpoint, with the URL of that time', () => {
    const targetName = 'https://new.test/';
    const edit = { url: 'https://old.test/hooks', description: '' };
    expect(read('endpoint.updated', { targetName, metadata: edit })).toBe(
      'edited the endpoint old.test/hooks',
    );
    const enabled = (enabled: boolean) =>
      read('endpoint.updated', { targetName, metadata: { enabled } });
    expect(enabled(true)).toBe('enabled the endpoint new.test');
    expect(enabled(false)).toBe('disabled the endpoint new.test');
    const rotated = (overlapHours: number) =>
      read('endpoint.secret_rotated', {
        targetName,
        metadata: { overlapHours },
      });
    expect(rotated(0)).toContain('ended the old one at once');
    expect(rotated(24)).toContain('for 24 hours');
    expect(rotated(168)).toContain('for 7 days');
  });

  it('uses the name a project had then', () => {
    expect(read('project.renamed', { metadata: { name: 'Shop' } })).toBe(
      'renamed a project to Shop',
    );
  });

  it('never leaves a gap for something it does not know', () => {
    expect(read('robot.started')).toBe('did robot.started Ko Ko');
    expect(read('replay.created', { targetName: null })).toBe(
      'sent failed deliveries again',
    );
  });
});
