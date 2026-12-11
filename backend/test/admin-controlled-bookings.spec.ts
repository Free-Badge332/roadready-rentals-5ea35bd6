import { describe, it, expect, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BookingsService,
  maskContactInfo,
  sanitizeRenterDisplayName,
} from '../src/bookings/bookings.service.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('Phase 03: Admin-Controlled Bookings & Temporary In-App Chat', () => {
  const renterId = '11111111-1111-4111-8111-111111111111';
  const ownerId = '22222222-2222-4222-8222-222222222222';
  const adminId = '99999999-9999-4999-8999-999999999999';
  const strangerId = '33333333-3333-4333-8333-333333333333';
  const bookingId = 'b0000000-0000-4000-8000-000000000001';

  const mockConfigService = {
    get: vi.fn((key: string) => {
      if (key === 'RENTER_SERVICE_FEE_PERCENT') return 5;
      return undefined;
    }),
  } as unknown as ConfigService;

  describe('Privacy Filters & PII Sanitizer', () => {
    it('masks Ethiopian mobile numbers in strings', () => {
      const input1 = 'Call me at 0911223344 for keys';
      const { maskedText: m1, hasMasked: h1 } = maskContactInfo(input1);
      expect(h1).toBe(true);
      expect(m1).toContain('[phone protected by FaydaRent]');
      expect(m1).not.toContain('0911223344');

      const input2 = 'My contact is +251 912 345 678';
      const { maskedText: m2, hasMasked: h2 } = maskContactInfo(input2);
      expect(h2).toBe(true);
      expect(m2).toContain('[phone protected by FaydaRent]');

      const input3 = 'Reach me at 0791234567';
      const { maskedText: m3, hasMasked: h3 } = maskContactInfo(input3);
      expect(h3).toBe(true);
      expect(m3).toContain('[phone protected by FaydaRent]');
    });

    it('masks email addresses in strings', () => {
      const input = 'Send terms to test.user@example.com please';
      const { maskedText, hasMasked } = maskContactInfo(input);
      expect(hasMasked).toBe(true);
      expect(maskedText).toContain('[email protected by FaydaRent]');
      expect(maskedText).not.toContain('test.user@example.com');
    });

    it('sanitizes full legal names to display format for owner view', () => {
      expect(sanitizeRenterDisplayName('Abebe Bekele')).toBe('Abebe B.');
      expect(sanitizeRenterDisplayName('Chala Tadesse Gemeda')).toBe('Chala G.');
      expect(sanitizeRenterDisplayName('Almaz')).toBe('Almaz');
      expect(sanitizeRenterDisplayName('')).toBe('Verified Renter');
    });
  });

  describe('In-App Temporary Chat Security Rules', () => {
    it('rejects chat access when booking has not been verified/confirmed by payment', async () => {
      const mockRawDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: bookingId,
            renterId,
            ownerId,
            status: 'pending_admin_review', // not confirmed!
          },
        ]),
      };

      const mockScopedDb = {
        getRawDb: vi.fn().mockReturnValue(mockRawDb),
      } as unknown as ScopedDatabaseService;

      const service = new BookingsService(mockScopedDb, mockConfigService);
      await expect(
        service.getBookingMessages(renterId, bookingId, false),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects third-party strangers from accessing chat even if confirmed', async () => {
      const mockRawDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: bookingId,
            renterId,
            ownerId,
            status: 'confirmed',
          },
        ]),
      };

      const mockScopedDb = {
        getRawDb: vi.fn().mockReturnValue(mockRawDb),
      } as unknown as ScopedDatabaseService;

      const service = new BookingsService(mockScopedDb, mockConfigService);
      await expect(
        service.getBookingMessages(strangerId, bookingId, false),
      ).rejects.toThrow('Not authorized');
    });

    it('rejects sending messages when booking is marked completed', async () => {
      const mockRawDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: bookingId,
            renterId,
            ownerId,
            status: 'completed',
          },
        ]),
      };

      const mockScopedDb = {
        getRawDb: vi.fn().mockReturnValue(mockRawDb),
      } as unknown as ScopedDatabaseService;

      const service = new BookingsService(mockScopedDb, mockConfigService);
      await expect(
        service.createBookingMessage(
          renterId,
          bookingId,
          { message: 'Hello after return' },
          false,
        ),
      ).rejects.toThrow('Chat is closed for completed or cancelled bookings');
    });

    it('masks phone numbers when sent inside in-app chat message', async () => {
      let insertedMessage: any = null;
      const mockRawDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([
          {
            id: bookingId,
            renterId,
            ownerId,
            status: 'confirmed',
            startDate: '2026-12-01',
            endDate: '2026-12-05',
          },
        ]),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn((vals) => {
          if (vals.bookingId) {
            insertedMessage = vals;
          }
          return {
            returning: vi.fn().mockResolvedValue([
              {
                id: 'm-1',
                ...vals,
                createdAt: new Date(),
              },
            ]),
          };
        }),
      };

      const mockScopedDb = {
        getRawDb: vi.fn().mockReturnValue(mockRawDb),
      } as unknown as ScopedDatabaseService;

      const service = new BookingsService(mockScopedDb, mockConfigService);
      const res = await service.createBookingMessage(
        renterId,
        bookingId,
        { message: 'Call me on 0911554433 to meet' },
        false,
      );

      expect(res.has_masked_pii).toBe(true);
      expect(res.message).toContain('[phone protected by FaydaRent]');
      expect(insertedMessage.hasMaskedPii).toBe(true);
    });
  });

  describe('Admin Review Lifecycle', () => {
    it('approves request and moves to pending_owner_approval with owner notification', async () => {
      let updatedFields: any = null;
      const notificationsSent: any[] = [];

      const mockRawDb = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn()
          .mockResolvedValueOnce([
            {
              id: bookingId,
              listingId: 'l-1',
              renterId,
              ownerId,
              status: 'pending_admin_review',
              startDate: '2026-12-01',
              endDate: '2026-12-03',
            },
          ])
          .mockResolvedValueOnce([]), // no conflicting dates
        update: vi.fn().mockReturnThis(),
        set: vi.fn((fields) => {
          updatedFields = fields;
          return {
            where: vi.fn().mockReturnThis(),
            returning: vi.fn().mockResolvedValue([
              {
                id: bookingId,
                listingId: 'l-1',
                renterId,
                ownerId,
                startDate: '2026-12-01',
                endDate: '2026-12-03',
                ...fields,
              },
            ]),
          };
        }),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn((val) => {
          notificationsSent.push(val);
          return Promise.resolve();
        }),
      };

      const mockScopedDb = {
        getRawDb: vi.fn().mockReturnValue(mockRawDb),
      } as unknown as ScopedDatabaseService;

      const service = new BookingsService(mockScopedDb, mockConfigService);
      const res = await service.adminReview(adminId, bookingId, { action: 'approve' });

      expect(res.status).toBe('pending_owner_approval');
      expect(updatedFields.status).toBe('pending_owner_approval');
      expect(updatedFields.adminReviewStatus).toBe('approved');
      expect(notificationsSent.length).toBe(2); // owner + renter
    });
  });
});
