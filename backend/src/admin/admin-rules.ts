export type AppRole = 'admin' | 'owner' | 'renter';
export const APP_ROLES: AppRole[] = ['admin', 'owner', 'renter'];

export const ROLE_PERMISSIONS: Record<AppRole, string[]> = {
  admin: [
    'users.read', 'users.manage_roles', 'users.suspend',
    'listings.moderate', 'bookings.review', 'payouts.disburse', 'audit.read',
  ],
  owner: ['listings.create', 'listings.update_own', 'bookings.respond', 'payouts.read_own'],
  renter: ['listings.read', 'bookings.create', 'favorites.manage', 'reviews.create'],
};

export function permissionsFor(roles: AppRole[]): string[] {
  return [...new Set(roles.flatMap((r) => ROLE_PERMISSIONS[r] ?? []))];
}

export function isAppRole(v: unknown): v is AppRole {
  return typeof v === 'string' && (APP_ROLES as string[]).includes(v);
}

/** Computes the role set after an admin change. Throws a message string on invalid input. */
export function nextRoles(
  current: AppRole[],
  input: { role?: unknown; roles?: unknown; mode?: unknown },
): AppRole[] {
  const mode = input.mode ?? 'replace';
  if (mode !== 'replace' && mode !== 'grant' && mode !== 'revoke') throw 'mode must be replace, grant or revoke';
  const requested: unknown[] = Array.isArray(input.roles) ? input.roles : input.role !== undefined ? [input.role] : [];
  if (requested.length === 0) throw 'role or roles is required';
  if (!requested.every(isAppRole)) throw 'roles must be admin, owner or renter';
  const req = requested as AppRole[];
  let out: AppRole[];
  if (mode === 'replace') out = [...new Set(req)];
  else if (mode === 'grant') out = [...new Set([...current, ...req])];
  else out = current.filter((r) => !req.includes(r));
  if (out.length === 0) throw 'a user must keep at least one role';
  return out;
}

export function paging(q: { page?: unknown; limit?: unknown; offset?: unknown }) {
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  const page = Math.max(1, Number(q.page) || 1);
  const offset = q.offset !== undefined && q.offset !== '' ? Math.max(0, Number(q.offset) || 0) : (page - 1) * limit;
  return { limit, offset, page: Math.floor(offset / limit) + 1 };
}

export function paginationMeta(total: number, p: { limit: number; offset: number; page: number }) {
  const total_pages = Math.max(1, Math.ceil(total / p.limit));
  return { total, page: p.page, limit: p.limit, offset: p.offset, total_pages, has_next: p.offset + p.limit < total, has_prev: p.offset > 0 };
}
