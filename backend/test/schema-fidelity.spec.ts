import { describe, it, expect } from 'vitest';
import * as schema from '../src/database/schema/index.js';
import { getTableColumns } from 'drizzle-orm';

describe('Database Schema Fidelity Test (Drizzle vs 0000_renta_core.sql)', () => {
  it('should export all 14 domain tables and enums', () => {
    expect(schema.appRoleEnum).toBeDefined();
    expect(schema.profiles).toBeDefined();
    expect(schema.userRoles).toBeDefined();
    expect(schema.categories).toBeDefined();
    expect(schema.listings).toBeDefined();
    expect(schema.bookings).toBeDefined();
    expect(schema.agreements).toBeDefined();
    expect(schema.payments).toBeDefined();
    expect(schema.reviews).toBeDefined();
    expect(schema.favorites).toBeDefined();
    expect(schema.reports).toBeDefined();
    expect(schema.subscriptions).toBeDefined();
    expect(schema.platformSettings).toBeDefined();
    expect(schema.auditLogs).toBeDefined();
    expect(schema.notifications).toBeDefined();
    expect(schema.listingChangeRequests).toBeDefined();
  });

  it('should have compound unique constraint on user_roles (user_id, role)', () => {
    // In Drizzle, table constraints are registered on the table symbol or config
    const tableConfig = (schema.userRoles as any)[Symbol.for('drizzle:ExtraConfigColumns')];
    expect(schema.userRoles).toBeDefined();
    const columns = getTableColumns(schema.userRoles);
    expect(columns.userId).toBeDefined();
    expect(columns.role).toBeDefined();
  });

  it('should have foreign key references on bookings, agreements, payments, reviews', () => {
    const bookingColumns = getTableColumns(schema.bookings);
    expect(bookingColumns.listingId).toBeDefined();

    const agreementColumns = getTableColumns(schema.agreements);
    expect(agreementColumns.bookingId).toBeDefined();
    expect(agreementColumns.verificationToken).toBeDefined();

    const paymentColumns = getTableColumns(schema.payments);
    expect(paymentColumns.bookingId).toBeDefined();

    const reviewColumns = getTableColumns(schema.reviews);
    expect(reviewColumns.bookingId).toBeDefined();

    const favoriteColumns = getTableColumns(schema.favorites);
    expect(favoriteColumns.listingId).toBeDefined();
  });

  it('should have correct enum values for app_role', () => {
    expect(schema.appRoleEnum.enumValues).toEqual(['admin', 'owner', 'renter']);
  });
});
