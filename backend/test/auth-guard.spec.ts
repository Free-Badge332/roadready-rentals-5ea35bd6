import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnauthorizedException, ForbiddenException, ExecutionContext } from '@nestjs/common';
import { AuthGuard, AuthenticatedRequest } from '../src/auth/guards/auth.guard.js';
import { JwksService } from '../src/auth/jwks.service.js';
import { ScopedDatabaseService } from '../src/database/scoped-database.service.js';

describe('AuthGuard (Fail-Closed & Account Status)', () => {
  let authGuard: AuthGuard;
  let mockJwksService: JwksService;
  let mockScopedDbService: ScopedDatabaseService;
  let mockDb: any;

  beforeEach(() => {
    mockJwksService = {
      verifyToken: vi.fn(),
    } as unknown as JwksService;

    const mockProfileQuery = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn(),
    };

    const mockRolesQuery = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn(),
    };

    let queryCount = 0;
    mockDb = {
      select: vi.fn((fields?: any) => {
        queryCount++;
        if (fields && fields.role) {
          return mockRolesQuery;
        }
        return mockProfileQuery;
      }),
      _mockProfileQuery: mockProfileQuery,
      _mockRolesQuery: mockRolesQuery,
    };

    mockScopedDbService = {
      getRawDb: vi.fn(() => mockDb),
    } as unknown as ScopedDatabaseService;

    authGuard = new AuthGuard(mockJwksService, mockScopedDbService);
  });

  const createMockContext = (authHeader?: string): { context: ExecutionContext; request: Partial<AuthenticatedRequest> } => {
    const request: Partial<AuthenticatedRequest> = {
      headers: {
        authorization: authHeader,
      },
      user: undefined,
    };

    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    return { context, request };
  };

  it('should reject request when Authorization header is missing (401)', async () => {
    const { context } = createMockContext(undefined);
    await expect(authGuard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should reject request when Authorization header does not start with Bearer (401)', async () => {
    const { context } = createMockContext('Basic dXNlcjpwYXNz');
    await expect(authGuard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should fail closed when JWKS verification rejects token (401)', async () => {
    const { context } = createMockContext('Bearer invalid.jwt.token');
    vi.mocked(mockJwksService.verifyToken).mockRejectedValue(
      new UnauthorizedException('JWKS token verification rejected: Key not found'),
    );

    await expect(authGuard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should reject request with 403 Forbidden when user account is suspended', async () => {
    const { context } = createMockContext('Bearer valid.jwt.token');
    const userId = '11111111-1111-4000-8000-000000000001';

    vi.mocked(mockJwksService.verifyToken).mockResolvedValue({
      sub: userId,
      aud: 'authenticated',
      iss: 'https://dev-project.supabase.co/auth/v1',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      email: 'suspended@example.com',
    });

    // Mock profile return
    mockDb._mockProfileQuery.limit.mockResolvedValueOnce([
      {
        id: userId,
        email: 'suspended@example.com',
        accountStatus: 'suspended',
        verified: false,
        fullName: 'Suspended User',
      },
    ]);

    await expect(authGuard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should accept active user and populate request.user with database roles', async () => {
    const { context, request } = createMockContext('Bearer valid.jwt.token');
    const userId = '22222222-2222-4000-8000-000000000002';

    vi.mocked(mockJwksService.verifyToken).mockResolvedValue({
      sub: userId,
      aud: 'authenticated',
      iss: 'https://dev-project.supabase.co/auth/v1',
      exp: Math.floor(Date.now() / 1000) + 3600,
      iat: Math.floor(Date.now() / 1000),
      email: 'owner@example.com',
    });

    // Mock active profile
    mockDb._mockProfileQuery.limit.mockResolvedValueOnce([
      {
        id: userId,
        email: 'owner@example.com',
        accountStatus: 'active',
        verified: true,
        fullName: 'Active Owner',
      },
    ]);

    // Mock user roles query
    mockDb._mockRolesQuery.where.mockResolvedValueOnce([
      { role: 'owner' },
    ]);

    const result = await authGuard.canActivate(context);

    expect(result).toBe(true);
    expect(request.user).toBeDefined();
    expect(request.user?.id).toBe(userId);
    expect(request.user?.roles).toEqual(['owner']);
    expect(request.user?.accountStatus).toBe('active');
    expect(request.user?.verified).toBe(true);
  });
});
