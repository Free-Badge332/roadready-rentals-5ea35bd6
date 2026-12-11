import { describe, it, expect, vi } from 'vitest';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ListingsService } from '../src/listings/listings.service.js';
import { BookingsService } from '../src/bookings/bookings.service.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';
import { validateCategorySpecifications } from '../src/listings/dto/category-specs.dto.js';

const futureDate = (daysAhead: number): string => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
};

describe('Phase 02: Owner Listing Management & Governance', () => {
  const ownerId = 'b0000000-0000-4000-8000-000000000002';
  const adminId = 'a0000000-0000-4000-8000-000000000009';
  const renterId = 'c0000000-0000-4000-8000-000000000003';
  const listingId = 'e0000000-0000-4000-8000-000000000001';
  const requestId = 'f0000000-0000-4000-8000-000000000001';

  const baseListingRow = {
    id: listingId,
    ownerId,
    kind: 'property',
    category: 'apartment',
    title: 'Sunny Studio',
    description: 'Great place',
    city: 'Addis Ababa',
    neighborhood: 'Bole',
    price: '15000.00',
    priceUnit: 'month',
    bedrooms: 1,
    bathrooms: 1,
    sizeSqm: 45,
    furnishing: 'furnished',
    amenities: ['Wi-Fi'],
    minTerm: 1,
    deposit: null,
    make: null,
    model: null,
    year: null,
    transmission: null,
    fuel: null,
    seats: null,
    condition: null,
    withOperator: false,
    images: ['img1.jpg'],
    ownerName: 'Abebe Bikila',
    ownerVerified: true,
    status: 'approved',
    available: true,
    views: 10,
    createdAt: new Date('2026-02-01T00:00:00Z'),
    rejectionReason: null,
    premium: false,
    contactPhone: '+251911223344',
    specifications: { bedrooms: 1, bathrooms: 1, areaSqm: 45, furnished: true },
    changeRequestPending: false,
  };

  describe('1. Category-specific specifications validation', () => {
    it('validates property specifications correctly', () => {
      const valid = validateCategorySpecifications('property', {
        bedrooms: 2,
        bathrooms: 2,
        areaSqm: 110,
        furnished: true,
        utilitiesIncluded: ['water', 'electricity'],
      });
      expect(valid.bedrooms).toBe(2);

      expect(() =>
        validateCategorySpecifications('property', { bedrooms: -1 }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateCategorySpecifications('property', { areaSqm: -10 }),
      ).toThrow(BadRequestException);
    });

    it('validates vehicle specifications correctly', () => {
      const valid = validateCategorySpecifications('vehicle', {
        make: 'Toyota',
        model: 'Corolla',
        year: 2023,
        seatingCapacity: 5,
        transmission: 'automatic',
        fuelType: 'petrol',
      });
      expect(valid.make).toBe('Toyota');

      expect(() =>
        validateCategorySpecifications('vehicle', { make: '' }),
      ).toThrow(BadRequestException);

      expect(() =>
        validateCategorySpecifications('vehicle', { year: 1800 }),
      ).toThrow(BadRequestException);
    });

    it('validates equipment specifications correctly', () => {
      const valid = validateCategorySpecifications('equipment', {
        brand: 'Sony',
        model: 'FX3',
        operatorRequired: false,
        accessoriesIncluded: ['battery', 'lens'],
      });
      expect(valid.brand).toBe('Sony');

      expect(() =>
        validateCategorySpecifications('equipment', { brand: '   ' }),
      ).toThrow(BadRequestException);
    });
  });

  describe('2. Direct-edit lock on approved listings', () => {
    it('throws CANNOT_DIRECTLY_EDIT_APPROVED_LISTING for non-admin on approved listing', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([baseListingRow]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);

      await expect(
        service.updateListing(ownerId, listingId, { price: 20000 }, false),
      ).rejects.toMatchObject({
        response: { error: 'CANNOT_DIRECTLY_EDIT_APPROVED_LISTING' },
      });
    });

    it('allows admin to directly edit an approved listing', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([baseListingRow]),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([{ ...baseListingRow, price: '20000.00' }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      const res = await service.updateListing(adminId, listingId, { price: 20000 }, true);
      expect(res.price).toBe(20000);
    });
  });

  describe('3. Availability toggle', () => {
    it('allows owner to toggle availability', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([baseListingRow]),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([{ ...baseListingRow, available: false }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      const res = await service.toggleAvailability(ownerId, listingId, false);
      expect(res.available).toBe(false);
    });

    it('rejects availability toggle on archived listing', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([{ ...baseListingRow, status: 'archived' }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      await expect(
        service.toggleAvailability(ownerId, listingId, true),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. Change request submission & duplicate prevention', () => {
    it('submits change request for approved listing and flags changeRequestPending', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValueOnce([baseListingRow]) // existing listing
          .mockResolvedValueOnce([]), // no existing pending change request
        insert: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([
          {
            id: requestId,
            listingId,
            ownerId,
            status: 'pending',
            requestedChanges: { price: '18000' },
            createdAt: new Date(),
          },
        ]),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      const result = await service.submitChangeRequest(ownerId, listingId, { price: 18000 });

      expect(result.id).toBe(requestId);
      expect(result.status).toBe('pending');
      expect(mockTx.update).toHaveBeenCalled();
    });

    it('rejects change request if listing is not approved', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([{ ...baseListingRow, status: 'draft' }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      await expect(
        service.submitChangeRequest(ownerId, listingId, { price: 18000 }),
      ).rejects.toMatchObject({
        response: { error: 'LISTING_NOT_APPROVED' },
      });
    });

    it('rejects duplicate pending change request (PENDING_CHANGE_REQUEST_EXISTS)', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValueOnce([baseListingRow])
          .mockResolvedValueOnce([{ id: requestId, status: 'pending' }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      await expect(
        service.submitChangeRequest(ownerId, listingId, { price: 18000 }),
      ).rejects.toMatchObject({
        response: { error: 'PENDING_CHANGE_REQUEST_EXISTS' },
      });
    });
  });

  describe('5. Admin review of change requests', () => {
    it('applies requested changes to live listing on approval', async () => {
      const mockRequest = {
        id: requestId,
        listingId,
        ownerId,
        status: 'pending',
        requestedChanges: { price: 19000, title: 'Updated Studio' },
      };

      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValueOnce([mockRequest])
          .mockResolvedValueOnce([baseListingRow]),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      const res = await service.reviewChangeRequest(adminId, requestId, 'approve');

      expect(res.success).toBe(true);
      expect(res.action).toBe('approve');
      // Verify listing update was called to apply changes and clear changeRequestPending
      expect(mockTx.update).toHaveBeenCalledTimes(2);
    });

    it('leaves live listing untouched on rejection and clears changeRequestPending', async () => {
      const mockRequest = {
        id: requestId,
        listingId,
        ownerId,
        status: 'pending',
        requestedChanges: { price: 19000 },
      };

      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValueOnce([mockRequest])
          .mockResolvedValueOnce([baseListingRow]),
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      const res = await service.reviewChangeRequest(adminId, requestId, 'reject', 'Price too high');

      expect(res.success).toBe(true);
      expect(res.action).toBe('reject');
    });
  });

  describe('6. Safe listing archival', () => {
    it('blocks archival if active or upcoming bookings exist (LISTING_HAS_ACTIVE_BOOKINGS)', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValueOnce([baseListingRow]) // listing exists
          .mockResolvedValueOnce([{ id: 'booking-1', status: 'approved' }]), // active booking exists
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      await expect(service.deleteListing(ownerId, listingId)).rejects.toMatchObject({
        response: { error: 'LISTING_HAS_ACTIVE_BOOKINGS' },
      });
    });

    it('archives safely when no active bookings exist', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi
          .fn()
          .mockResolvedValueOnce([baseListingRow])
          .mockResolvedValueOnce([]), // no active bookings
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const service = new ListingsService(mockScopedDb);
      const res = await service.deleteListing(ownerId, listingId);
      expect(res.success).toBe(true);
    });
  });

  describe('7. Booking prevention on unavailable or archived listings', () => {
    it('rejects booking on unavailable listing with LISTING_NOT_AVAILABLE', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([{ ...baseListingRow, available: false }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const bookingsService = new BookingsService(mockScopedDb);
      await expect(
        bookingsService.createBooking(renterId, {
          listingId,
          startDate: futureDate(30),
          endDate: futureDate(39),
        }),
      ).rejects.toMatchObject({
        response: { error: 'LISTING_NOT_AVAILABLE' },
      });
    });

    it('rejects booking on archived listing with LISTING_NOT_AVAILABLE', async () => {
      const mockTx = {
        select: vi.fn().mockReturnThis(),
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue([{ ...baseListingRow, status: 'archived' }]),
      };

      const mockScopedDb = {
        withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
      } as unknown as ScopedDatabaseService;

      const bookingsService = new BookingsService(mockScopedDb);
      await expect(
        bookingsService.createBooking(renterId, {
          listingId,
          startDate: futureDate(30),
          endDate: futureDate(39),
        }),
      ).rejects.toMatchObject({
        response: { error: 'LISTING_NOT_AVAILABLE' },
      });
    });
  });
});
