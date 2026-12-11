import { describe, it, expect, vi } from 'vitest';
import {
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BookingsService } from '../src/bookings/bookings.service.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

const futureDate = (daysAhead: number): string => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
};

describe('BookingsService & Controller - Phase 03 Specifications', () => {
  const renterId = '11111111-1111-4111-8111-111111111111';
  const ownerId = '22222222-2222-4222-8222-222222222222';
  const otherId = '33333333-3333-4333-8333-333333333333';
  const listingId = 'a0000000-0000-4000-8000-000000000001';
  const bookingId = 'b0000000-0000-4000-8000-000000000001';

  const mockListing = {
    id: listingId,
    ownerId,
    status: 'approved',
    available: true,
    price: '2000',
    priceUnit: 'day',
    deposit: '5000 ETB',
    minTerm: 1,
  };

  const mockBookingRow = {
    id: bookingId,
    listingId,
    renterId,
    ownerId,
    startDate: '2026-12-01',
    endDate: '2026-12-03',
    units: 3,
    total: '11000',
    baseAmount: '6000',
    serviceFee: '0',
    depositAmount: '5000',
    totalAmount: '11000',
    durationUnits: 3,
    durationUnit: 'day',
    message: 'Hello',
    phone: '+251911000000',
    renterName: 'Renter One',
    status: 'pending',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    acceptedAt: null,
    paymentDeadlineAt: null,
    confirmedAt: null,
    ownerNote: '',
    kind: 'rental',
  };

  const mockConfigService = {
    get: vi.fn((key: string) => {
      if (key === 'RENTER_SERVICE_FEE_PERCENT') return 0;
      return undefined;
    }),
  } as unknown as ConfigService;

  it('should reject booking if user tries to book own listing', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ ...mockListing, ownerId: renterId }]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    await expect(
      service.createBooking(renterId, {
        listingId,
        startDate: futureDate(30),
        endDate: futureDate(32),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject booking with start date in the past', async () => {
    const mockScopedDb = {
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    await expect(
      service.createBooking(renterId, {
        listingId,
        startDate: '2020-01-01',
        endDate: '2020-01-05',
      }),
    ).rejects.toThrow('Start date cannot be in the past');
  });

  it('should reject booking when end date is earlier than start date', async () => {
    const mockScopedDb = {
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    await expect(
      service.createBooking(renterId, {
        listingId,
        startDate: futureDate(30),
        endDate: futureDate(29),
      }),
    ).rejects.toThrow('End date cannot be earlier than start date');
  });

  it('should perform authoritative pricing calculation (inclusive days + deposit snapshot)', async () => {
    let insertedValues: any = null;
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockListing]),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn((vals) => {
        insertedValues = vals;
        return {
          returning: vi.fn().mockResolvedValue([{ ...mockBookingRow, ...vals }]),
        };
      }),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    // Three days inclusive. 3 * 2000 = 6000 base + 5000 deposit = 11000 total.
    const result = await service.createBooking(renterId, {
      listingId,
      startDate: futureDate(30),
      endDate: futureDate(32),
      total: 99999, // Should be ignored in favor of server calculation!
    });

    expect(insertedValues.baseAmount).toBe('6000');
    expect(insertedValues.depositAmount).toBe('5000');
    expect(insertedValues.totalAmount).toBe('11000');
    expect(insertedValues.durationUnits).toBe(3);
    expect(insertedValues.durationUnit).toBe('day');
    expect(result.total_amount).toBe(11000);
  });

  it('should prevent unauthorized users from updating booking status', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockBookingRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    await expect(
      service.updateBookingStatus(otherId, bookingId, { status: 'accepted' }, false),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should detect conflicting overlapping reservations and return 409 Conflict', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      limit: vi
        .fn()
        // First select is the target booking to accept
        .mockResolvedValueOnce([mockBookingRow])
        // Second select checks for conflicting reservations -> simulate existing conflicting booking!
        .mockResolvedValueOnce([
          {
            id: 'conflicting-id',
            startDate: '2026-12-02',
            endDate: '2026-12-05',
            status: 'accepted',
          },
        ]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    await expect(
      service.updateBookingStatus(ownerId, bookingId, { status: 'accepted' }, false),
    ).rejects.toThrow(ConflictException);
  });

  it('should allow owner to accept booking when no date conflict exists', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue([]),
      limit: vi
        .fn()
        .mockResolvedValueOnce([mockBookingRow])
        .mockResolvedValueOnce([]), // No conflicts!
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([
        {
          ...mockBookingRow,
          status: 'accepted',
          acceptedAt: new Date(),
          paymentDeadlineAt: new Date(Date.now() + 24 * 3600 * 1000),
        },
      ]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    const updated = await service.updateBookingStatus(
      ownerId,
      bookingId,
      { status: 'accepted' },
      false,
    );

    expect(updated.status).toBe('accepted');
    expect(updated.payment_deadline_at).toBeDefined();
  });

  it('should allow renter to cancel a pending or accepted booking', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockBookingRow]),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ ...mockBookingRow, status: 'cancelled' }]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    const updated = await service.updateBookingStatus(
      renterId,
      bookingId,
      { status: 'cancelled' },
      false,
    );

    expect(updated.status).toBe('cancelled');
  });

  it('should fetch unavailable dates and lazily clear expired reservations', async () => {
    const mockRawDb = {
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([]),
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
    };
    (mockRawDb.from as any).mockReturnValue({
      where: vi.fn().mockResolvedValue([
        { startDate: '2026-12-01', endDate: '2026-12-05' },
        { startDate: '2026-12-10', endDate: '2026-12-15' },
      ]),
    });

    const mockScopedDb = {
      getRawDb: vi.fn(() => mockRawDb),
    } as unknown as ScopedDatabaseService;

    const service = new BookingsService(mockScopedDb, mockConfigService);
    const ranges = await service.getListingUnavailableDates(listingId);

    expect(ranges).toHaveLength(2);
    expect(ranges[0]).toEqual({ startDate: '2026-12-01', endDate: '2026-12-05' });
  });
});
