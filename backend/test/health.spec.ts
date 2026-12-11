import { describe, it, expect, vi } from 'vitest';
import { HealthController } from '../src/health/health.controller.js';
import { ConfigService } from '@nestjs/config';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('HealthController', () => {
  it('should return health status ok when database is connected', async () => {
    const mockConfigService = {
      get: vi.fn((key: string, defaultValue?: string) => {
        if (key === 'NODE_ENV') return 'test';
        return defaultValue;
      }),
    } as unknown as ConfigService;

    const mockScopedDbService = {
      getRawDb: vi.fn(() => ({
        execute: vi.fn().mockResolvedValue([{ alive: 1 }]),
      })),
    } as unknown as ScopedDatabaseService;

    const controller = new HealthController(mockConfigService, mockScopedDbService);
    const result = await controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.database).toBe('connected');
    expect(result.environment).toBe('test');
    expect(result.version).toBe('1.0.0');
    expect(typeof result.uptime).toBe('number');
  });

  it('should report degraded status when database is unreachable', async () => {
    const mockConfigService = {
      get: vi.fn((key: string, defaultValue?: string) => defaultValue),
    } as unknown as ConfigService;

    const mockScopedDbService = {
      getRawDb: vi.fn(() => ({
        execute: vi.fn().mockRejectedValue(new Error('Connection refused')),
      })),
    } as unknown as ScopedDatabaseService;

    const controller = new HealthController(mockConfigService, mockScopedDbService);
    const result = await controller.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.database).toBe('degraded_or_unreachable');
  });
});
