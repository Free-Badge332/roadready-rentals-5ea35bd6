import { describe, it, expect, vi } from 'vitest';
import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ListingsService } from '../src/listings/listings.service.js';
import { ListingsController } from '../src/listings/listings.controller.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('ListingsService & Controller', () => {
  const ownerId = 'b0000000-0000-4000-8000-000000000002';
  const otherId = 'c0000000-0000-4000-8000-000000000003';
  const listingId = 'a0000000-0000-4000-8000-000000000001';

  const mockListingRow = {
    id: listingId,
    ownerId,
    kind: 'property',
    category: 'apartment',
    title: 'Modern Apartment',
    description: 'Beautiful 2BR',
    city: 'Addis Ababa',
    neighborhood: 'Bole',
    price: '25000.00',
    priceUnit: 'month',
    bedrooms: 2,
    bathrooms: 1,
    sizeSqm: 85,
    furnishing: 'furnished',
    amenities: ['Wi-Fi', 'Parking'],
    minTerm: 1,
    deposit: '1 month',
    make: null,
    model: null,
    year: null,
    transmission: null,
    fuel: null,
    seats: null,
    condition: null,
    withOperator: false,
    images: ['p1.jpg'],
    ownerName: 'Abebe Bikila',
    ownerVerified: true,
    status: 'approved',
    available: true,
    views: 42,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    rejectionReason: null,
    premium: true,
    contactPhone: '+251911000000',
  };

  it('should query listings via anon context and serialize numeric price and snake_case keys', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([mockListingRow]),
    };

    const mockScopedDb = {
      withAnonContext: vi.fn(async (cb) => cb(mockTx)),
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    const result = await service.findAll();

    expect(mockScopedDb.withAnonContext).toHaveBeenCalled();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(listingId);
    expect(result[0].price).toBe(25000);
    expect(result[0].price_unit).toBe('month');
    expect(result[0].owner_id).toBe(ownerId);
    expect(result[0].size_sqm).toBe(85);
    expect(result[0].created_at).toBe('2026-01-01T00:00:00.000Z');
  });

  it('should reject invalid UUID format in findById with NotFoundException', async () => {
    const mockScopedDb = {
      withAnonContext: vi.fn(),
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    await expect(service.findById('not-a-uuid')).rejects.toThrow(NotFoundException);
    expect(mockScopedDb.withAnonContext).not.toHaveBeenCalled();
  });

  it('should throw NotFoundException if listing does not exist', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    };

    const mockScopedDb = {
      withAnonContext: vi.fn(async (cb) => cb(mockTx)),
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    await expect(service.findById(listingId)).rejects.toThrow(NotFoundException);
  });

  it('should find listing by valid UUID and return serialized response', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockListingRow]),
    };

    const mockScopedDb = {
      withAnonContext: vi.fn(async (cb) => cb(mockTx)),
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    const result = await service.findById(listingId);

    expect(result.id).toBe(listingId);
    expect(result.price).toBe(25000);
    expect(result.owner_verified).toBe(true);
  });

  it('controller should route getListings and getListingById', async () => {
    const mockService = {
      findAll: vi.fn().mockResolvedValue([mockListingRow]),
      findById: vi.fn().mockResolvedValue(mockListingRow),
    } as unknown as ListingsService;

    const controller = new ListingsController(mockService);
    const req = { user: undefined } as any;

    const listResult = await controller.getListings({ kind: 'property' }, req);
    expect(mockService.findAll).toHaveBeenCalledWith({ kind: 'property' }, undefined);
    expect(listResult).toHaveLength(1);

    const singleResult = await controller.getListingById(listingId, req);
    expect(mockService.findById).toHaveBeenCalledWith(listingId, undefined);
    expect(singleResult.id).toBe(listingId);
  });

  it('should accept and apply full query filter parameters including q and verifiedOnly', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([mockListingRow]),
    };

    const mockScopedDb = {
      withAnonContext: vi.fn(async (cb) => cb(mockTx)),
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    const result = await service.findAll({
      q: 'Apartment',
      kind: 'property',
      category: 'apartment',
      neighborhood: 'Bole',
      city: 'Addis Ababa',
      minPrice: 10000,
      maxPrice: 30000,
      bedrooms: 2,
      bathrooms: 1,
      furnishing: 'furnished',
      minSize: 70,
      withOperator: false,
      verifiedOnly: true,
      seats: 4,
      transmission: 'manual',
      fuel: 'diesel',
      minYear: 2020,
      sort: 'price_asc',
    });

    expect(mockScopedDb.withAnonContext).toHaveBeenCalled();
    expect(mockTx.where).toHaveBeenCalled();
    expect(result).toHaveLength(1);
  });

  it('should create listing and attach owner profile information', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ fullName: 'Abebe Bikila', verificationStatus: 'verified' }]),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([mockListingRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    const created = await service.createListing(ownerId, {
      kind: 'property',
      category: 'apartment',
      title: 'Modern Apartment',
      neighborhood: 'Bole',
      price: 25000,
    });

    expect(mockScopedDb.withUserContext).toHaveBeenCalledWith(ownerId, expect.any(Function));
    expect(created.id).toBe(listingId);
    expect(created.owner_name).toBe('Abebe Bikila');
  });

  it('should update listing if owner matches and listing is in draft or pending status', async () => {
    const draftListingRow = { ...mockListingRow, status: 'draft' };
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([draftListingRow]),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ ...draftListingRow, price: '30000.00' }]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    const updated = await service.updateListing(ownerId, listingId, { price: 30000 });

    expect(updated.price).toBe(30000);
  });

  it('should forbid direct update by owner when listing is approved (CANNOT_DIRECTLY_EDIT_APPROVED_LISTING)', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockListingRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    await expect(service.updateListing(ownerId, listingId, { price: 30000 })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should forbid update if caller is not the owner and not admin', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([mockListingRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new ListingsService(mockScopedDb);
    await expect(service.updateListing(otherId, listingId, { price: 30000 })).rejects.toThrow(ForbiddenException);
  });
});
