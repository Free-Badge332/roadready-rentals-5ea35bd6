import { describe, it, expect, vi } from 'vitest';
import { CategoriesService } from '../src/categories/categories.service.js';
import { CategoriesController } from '../src/categories/categories.controller.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('CategoriesService & Controller', () => {
  const mockCategoriesData = [
    { id: 'apartment', kind: 'property', label: 'Apartments', blurb: 'Condos and flats', active: true, sort: 1 },
    { id: 'car', kind: 'vehicle', label: 'Cars', blurb: 'Economy and executive', active: true, sort: 2 },
  ];

  it('should query categories using anon context when no user ID is provided', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue(mockCategoriesData),
    };

    const mockScopedDb = {
      withAnonContext: vi.fn(async (cb) => cb(mockTx)),
      withUserContext: vi.fn(),
    } as unknown as ScopedDatabaseService;

    const service = new CategoriesService(mockScopedDb);
    const result = await service.findAll();

    expect(mockScopedDb.withAnonContext).toHaveBeenCalled();
    expect(mockScopedDb.withUserContext).not.toHaveBeenCalled();
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('apartment');
    expect(result[0].label).toBe('Apartments');
  });

  it('should query categories using user context when user ID is provided', async () => {
    const mockTx = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue(mockCategoriesData),
    };

    const mockScopedDb = {
      withAnonContext: vi.fn(),
      withUserContext: vi.fn(async (uid, cb) => cb(mockTx)),
    } as unknown as ScopedDatabaseService;

    const service = new CategoriesService(mockScopedDb);
    const userId = '11111111-1111-4111-8111-111111111111';
    const result = await service.findAll(userId);

    expect(mockScopedDb.withUserContext).toHaveBeenCalledWith(userId, expect.any(Function));
    expect(result).toHaveLength(2);
  });

  it('controller should delegate to CategoriesService', async () => {
    const mockService = {
      findAll: vi.fn().mockResolvedValue(mockCategoriesData),
    } as unknown as CategoriesService;

    const controller = new CategoriesController(mockService);
    const req = { user: { id: 'user-123' } } as any;
    const result = await controller.getCategories(req);

    expect(mockService.findAll).toHaveBeenCalledWith('user-123');
    expect(result).toEqual(mockCategoriesData);
  });
});
