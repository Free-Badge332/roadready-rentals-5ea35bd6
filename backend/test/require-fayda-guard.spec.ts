import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { RequireFaydaVerifiedGuard } from '../src/fayda/guards/require-fayda-verified.guard.js';

describe('RequireFaydaVerifiedGuard', () => {
  let guard: RequireFaydaVerifiedGuard;
  let mockScopedDbService: any;
  let mockSelect: any;
  let mockFrom: any;
  let mockWhere: any;
  let mockLimit: any;

  beforeEach(() => {
    mockLimit = vi.fn();
    mockWhere = vi.fn().mockReturnValue({ limit: mockLimit });
    mockFrom = vi.fn().mockReturnValue({ where: mockWhere });
    mockSelect = vi.fn().mockReturnValue({ from: mockFrom });

    mockScopedDbService = {
      getRawDb: vi.fn().mockReturnValue({
        select: mockSelect,
      }),
    };

    guard = new RequireFaydaVerifiedGuard(mockScopedDbService);
  });

  const createMockContext = (user?: any): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          user,
        }),
      }),
    } as unknown as ExecutionContext;
  };

  it('should throw UnauthorizedException if user context is missing', async () => {
    const context = createMockContext(undefined);
    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw ForbiddenException if user profile is not verified in database', async () => {
    mockLimit.mockResolvedValue([{ verificationStatus: 'not_verified', verified: false }]);
    const context = createMockContext({ id: 'user-uuid-1', email: 'test@example.com' });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException if user profile is pending verification', async () => {
    mockLimit.mockResolvedValue([{ verificationStatus: 'pending', verified: false }]);
    const context = createMockContext({ id: 'user-uuid-1', email: 'test@example.com' });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException if user profile has been revoked', async () => {
    mockLimit.mockResolvedValue([{ verificationStatus: 'revoked', verified: false }]);
    const context = createMockContext({ id: 'user-uuid-1', email: 'test@example.com' });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should allow access if user is verified in database', async () => {
    mockLimit.mockResolvedValue([{ verificationStatus: 'verified', verified: true }]);
    const context = createMockContext({ id: 'user-uuid-1', email: 'test@example.com' });

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});
