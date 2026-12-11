import { describe, expect, it } from 'vitest';
import { nextRoles, paging, permissionsFor } from '../src/admin/admin-rules.js';

describe('admin role changes', () => {
  it('grants a role on top of existing ones', () => {
    expect(nextRoles(['renter'], { role: 'owner', mode: 'grant' }).sort()).toEqual(['owner', 'renter']);
  });
  it('revokes a role', () => {
    expect(nextRoles(['renter', 'owner'], { role: 'owner', mode: 'revoke' })).toEqual(['renter']);
  });
  it('replaces roles by default', () => {
    expect(nextRoles(['renter'], { roles: ['admin'] })).toEqual(['admin']);
  });
  it('refuses to leave a user with no role', () => {
    expect(() => nextRoles(['renter'], { role: 'renter', mode: 'revoke' })).toThrow();
  });
  it('rejects unknown roles', () => {
    expect(() => nextRoles(['renter'], { role: 'superuser' })).toThrow();
  });
  it('admins get user management permissions, renters do not', () => {
    expect(permissionsFor(['admin'])).toContain('users.manage_roles');
    expect(permissionsFor(['renter'])).not.toContain('users.manage_roles');
  });
  it('caps page size at 100 and derives offset from page', () => {
    expect(paging({ page: 3, limit: 500 })).toEqual({ limit: 100, offset: 200, page: 3 });
  });
});
