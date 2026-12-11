import { describe, it, expect, vi } from 'vitest';
import { NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { AgreementsService } from '../src/agreements/agreements.service.js';
import { AgreementsController } from '../src/agreements/agreements.controller.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('AgreementsService & Controller', () => {
  const ownerId = '22222222-2222-4222-8222-222222222222';
  const renterId = '11111111-1111-4111-8111-111111111111';
  const otherId = '33333333-3333-4333-8333-333333333333';
  const bookingId = 'b0000000-0000-4000-8000-000000000001';
  const listingId = 'a0000000-0000-4000-8000-000000000001';
  const agreementId = 'c0000000-0000-4000-8000-000000000001';

  const mockAgreementRow = {
    id: agreementId,
    bookingId,
    listingId,
    ownerId,
    renterId,
    terms: 'Rental Agreement terms...',
    status: 'draft',
    sharedAt: null,
    acceptedAt: null,
    verificationToken: 'token123',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  it('should reject agreement creation if caller is not the owner of the booking', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ id: bookingId, ownerId: 'other-owner' }]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new AgreementsService(mockScopedDb);
    await expect(
      service.createAgreement(ownerId, {
        bookingId,
        listingId,
        renterId,
        terms: 'Test terms',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should successfully create an agreement when owner matches booking', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ id: bookingId, ownerId }]),
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([mockAgreementRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new AgreementsService(mockScopedDb);
    const result = await service.createAgreement(ownerId, {
      bookingId,
      listingId,
      renterId,
      terms: 'Rental Agreement terms...',
    });

    expect(result.id).toBe(agreementId);
    expect(result.status).toBe('draft');
    expect(result.terms).toBe('Rental Agreement terms...');
  });

  it('should allow renter to accept shared agreement', async () => {
    const sharedRow = { ...mockAgreementRow, status: 'shared', sharedAt: new Date() };
    const acceptedRow = { ...sharedRow, status: 'accepted', acceptedAt: new Date() };

    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([sharedRow]),
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([acceptedRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new AgreementsService(mockScopedDb);
    const result = await service.acceptAgreement(renterId, agreementId);
    expect(result.status).toBe('accepted');
  });

  it('should reject acceptance if agreement is not in shared status', async () => {
    const draftRow = { ...mockAgreementRow, status: 'draft' };

    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([draftRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new AgreementsService(mockScopedDb);
    await expect(service.acceptAgreement(renterId, agreementId)).rejects.toThrow(BadRequestException);
  });

  it('should reject acceptance if caller is not the renter', async () => {
    const sharedRow = { ...mockAgreementRow, status: 'shared' };

    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([sharedRow]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new AgreementsService(mockScopedDb);
    await expect(service.acceptAgreement(otherId, agreementId)).rejects.toThrow(ForbiddenException);
  });
});
