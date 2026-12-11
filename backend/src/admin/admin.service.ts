import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { auditLogs, listings, profiles, userRoles } from '../database/schema/index.js';
import { type AppRole, APP_ROLES, ROLE_PERMISSIONS, nextRoles, paginationMeta, paging, permissionsFor } from './admin-rules.js';

type Q = Record<string, string | undefined>;

@Injectable()
export class AdminService {
  constructor(private readonly scoped: ScopedDatabaseService) {}

  private get db() {
    return this.scoped.getRawDb();
  }

  private async rolesByUser(ids: string[]): Promise<Map<string, AppRole[]>> {
    const map = new Map<string, AppRole[]>();
    if (ids.length === 0) return map;
    const rows = await this.db.select().from(userRoles).where(inArray(userRoles.userId, ids));
    for (const r of rows) map.set(r.userId, [...(map.get(r.userId) ?? []), r.role as AppRole]);
    return map;
  }

  private toItem(p: typeof profiles.$inferSelect, roles: AppRole[]) {
    return {
      id: p.id, email: p.email, full_name: p.fullName, phone: p.phone,
      account_status: p.accountStatus, verified: p.verified, verification_status: p.verificationStatus,
      roles, permissions: permissionsFor(roles), created_at: p.createdAt ? p.createdAt.toISOString() : null,
    };
  }

  async listUsers(q: Q) {
    const p = paging(q);
    const where: SQL[] = [];
    if (q['q']) {
      const term = `%${q['q']}%`;
      where.push(or(ilike(profiles.fullName, term), ilike(profiles.email, term), ilike(profiles.phone, term))!);
    }
    if (q['account_status']) where.push(eq(profiles.accountStatus, q['account_status']));
    if (q['verification_status']) where.push(eq(profiles.verificationStatus, q['verification_status']));
    if (q['role'] && (APP_ROLES as string[]).includes(q['role'])) {
      where.push(sql`exists (select 1 from user_roles ur where ur.user_id = ${profiles.id} and ur.role = ${q['role']}::app_role)`);
    }
    const cond = where.length ? and(...where) : undefined;
    const order = { oldest: asc(profiles.createdAt), name_asc: asc(profiles.fullName), name_desc: desc(profiles.fullName) }[q['sort'] ?? ''] ?? desc(profiles.createdAt);
    const [rows, [{ count }]] = await Promise.all([
      this.db.select().from(profiles).where(cond).orderBy(order).limit(p.limit).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)::int` }).from(profiles).where(cond),
    ]);
    const roles = await this.rolesByUser(rows.map((r) => r.id));
    return { items: rows.map((r) => this.toItem(r, roles.get(r.id) ?? [])), pagination: paginationMeta(count, p) };
  }

  rolePermissions() {
    return { roles: APP_ROLES, matrix: ROLE_PERMISSIONS };
  }

  private async getProfile(userId: string) {
    const [p] = await this.db.select().from(profiles).where(eq(profiles.id, userId)).limit(1);
    if (!p) throw new NotFoundException('User not found');
    return p;
  }

  async userRoles(userId: string) {
    const p = await this.getProfile(userId);
    const roles = (await this.rolesByUser([userId])).get(userId) ?? [];
    return { id: p.id, email: p.email, full_name: p.fullName, account_status: p.accountStatus, roles, permissions: permissionsFor(roles) };
  }

  async updateRoles(actorId: string, userId: string, body: Record<string, unknown>) {
    const p = await this.getProfile(userId);
    const current = (await this.rolesByUser([userId])).get(userId) ?? [];
    let roles: AppRole[];
    try {
      roles = nextRoles(current, body);
    } catch (e) {
      throw new BadRequestException(String(e));
    }
    if (actorId === userId && current.includes('admin') && !roles.includes('admin')) {
      throw new BadRequestException('You cannot remove your own admin role');
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(userRoles).where(eq(userRoles.userId, userId));
      await tx.insert(userRoles).values(roles.map((role) => ({ userId, role })));
      await tx.insert(auditLogs).values({ actorId, action: 'user.roles_updated', entity: 'user', entityId: userId, details: { from: current, to: roles, reason: body['reason'] ?? null } });
    });
    return this.toItem(p, roles);
  }

  async updateStatus(actorId: string, userId: string, body: Record<string, unknown>) {
    const status = body['account_status'];
    if (status !== 'active' && status !== 'suspended') throw new BadRequestException('account_status must be active or suspended');
    if (actorId === userId && status === 'suspended') throw new BadRequestException('You cannot suspend yourself');
    await this.getProfile(userId);
    const [updated] = await this.db.transaction(async (tx) => {
      const res = await tx.update(profiles).set({ accountStatus: status }).where(eq(profiles.id, userId)).returning();
      await tx.insert(auditLogs).values({ actorId, action: `user.${status === 'active' ? 'reactivated' : 'suspended'}`, entity: 'user', entityId: userId, details: { reason: body['reason'] ?? null } });
      return res;
    });
    const roles = (await this.rolesByUser([userId])).get(userId) ?? [];
    return this.toItem(updated!, roles);
  }

  async moderationQueue(q: Q) {
    const p = paging(q);
    const where: SQL[] = [];
    const status = q['status'] ?? 'pending';
    if (status !== 'all') where.push(eq(listings.status, status));
    if (q['kind']) where.push(eq(listings.kind, q['kind']));
    if (q['category']) where.push(eq(listings.category, q['category']));
    if (q['city']) where.push(eq(listings.city, q['city']));
    if (q['ownerId']) where.push(eq(listings.ownerId, q['ownerId']));
    if (q['ownerVerified'] !== undefined) where.push(eq(listings.ownerVerified, q['ownerVerified'] === 'true'));
    if (q['transmission']) where.push(eq(listings.transmission, q['transmission']));
    if (q['fuel']) where.push(eq(listings.fuel, q['fuel']));
    if (q['minYear'] && Number(q['minYear'])) where.push(gte(listings.year, Number(q['minYear'])));
    if (q['changeRequestPending'] !== undefined) where.push(eq(listings.changeRequestPending, q['changeRequestPending'] === 'true'));
    if (q['q']) {
      const term = `%${q['q']}%`;
      where.push(or(ilike(listings.title, term), ilike(listings.ownerName, term), ilike(listings.neighborhood, term))!);
    }
    const cond = where.length ? and(...where) : undefined;
    const order = { newest: desc(listings.createdAt), price_asc: asc(listings.price), price_desc: desc(listings.price) }[q['sort'] ?? ''] ?? asc(listings.createdAt);
    const [rows, [{ count }]] = await Promise.all([
      this.db.select().from(listings).where(cond).orderBy(order).limit(p.limit).offset(p.offset),
      this.db.select({ count: sql<number>`count(*)::int` }).from(listings).where(cond),
    ]);
    const items = rows.map((r) => ({
      id: r.id, owner_id: r.ownerId, kind: r.kind, category: r.category, title: r.title, description: r.description,
      city: r.city, neighborhood: r.neighborhood, price: Number(r.price), price_unit: r.priceUnit, images: r.images,
      owner_name: r.ownerName, owner_verified: r.ownerVerified, status: r.status, available: r.available,
      make: r.make, model: r.model, year: r.year, transmission: r.transmission, fuel: r.fuel,
      change_request_pending: r.changeRequestPending, rejection_reason: r.rejectionReason, premium: r.premium,
      created_at: r.createdAt.toISOString(),
    }));
    return { items, pagination: paginationMeta(count, p) };
  }
}
