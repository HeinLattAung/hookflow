import type { MemberRole } from '@hookflow/database';
import { canAssign, hasRole } from './roles.js';

const roles: MemberRole[] = ['viewer', 'developer', 'admin', 'owner'];

describe('roles', () => {
  it('gives each role everything below it and nothing above', () => {
    roles.forEach((actual, i) =>
      roles.forEach((required, j) =>
        expect(hasRole(actual, required)).toBe(i >= j),
      ),
    );
  });

  it('lets only owners manage owners, and only admins and owners manage others', () => {
    expect(roles.filter((role) => canAssign(role, 'owner'))).toEqual(['owner']);
    expect(roles.filter((role) => canAssign(role, 'viewer'))).toEqual([
      'admin',
      'owner',
    ]);
  });
});
