import { describe, it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { FavoritesService } from '../src/favorites/favorites.service.js';
import { FavoritesController } from '../src/favorites/favorites.controller.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('FavoritesService & Controller', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const listingId = 'a0000000-0000-4000-8000-000000000001';

  it('should query user favorites using withUserContext', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockResolvedValue([{ listingId }]),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new FavoritesService(mockScopedDb);
    const result = await service.getFavorites(userId);

    expect(mockScopedDb.withUserContext).toHaveBeenCalledWith(userId, expect.any(Function));
    expect(result).toEqual([listingId]);
  });

  it('should reject invalid UUID in addFavorite', async () => {
    const mockScopedDb = {
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new FavoritesService(mockScopedDb);
    await expect(service.addFavorite(userId, 'invalid-id')).rejects.toThrow(BadRequestException);
  });

  it('should insert favorite via withUserContext', async () => {
    const mockTx = {
      insert: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      onConflictDoNothing: vi.fn().mockResolvedValue(undefined),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new FavoritesService(mockScopedDb);
    await service.addFavorite(userId, listingId);

    expect(mockScopedDb.withUserContext).toHaveBeenCalledWith(userId, expect.any(Function));
  });

  it('should delete favorite via withUserContext', async () => {
    const mockTx = {
      delete: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(undefined),
    };

    const mockScopedDb = {
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new FavoritesService(mockScopedDb);
    await service.removeFavorite(userId, listingId);

    expect(mockScopedDb.withUserContext).toHaveBeenCalledWith(userId, expect.any(Function));
  });

  it('controller should route get, add, and remove calls', async () => {
    const mockService = {
      getFavorites: vi.fn().mockResolvedValue([listingId]),
      addFavorite: vi.fn().mockResolvedValue(undefined),
      removeFavorite: vi.fn().mockResolvedValue(undefined),
    } as unknown as FavoritesService;

    const controller = new FavoritesController(mockService);
    const req = { user: { id: userId } } as any;

    const res = await controller.getFavorites(req);
    expect(res).toEqual([listingId]);

    await controller.addFavorite(listingId, req);
    expect(mockService.addFavorite).toHaveBeenCalledWith(userId, listingId);

    await controller.removeFavorite(listingId, req);
    expect(mockService.removeFavorite).toHaveBeenCalledWith(userId, listingId);
  });
});
