import { describe, it, expect, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import { ForbiddenException, ExecutionContext } from '@nestjs/common';
import { RolesGuard } from '../src/auth/guards/roles.guard.js';
import { AuthenticatedRequest } from '../src/auth/guards/auth.guard.js';
import { AppRole } from '../src/auth/interfaces/user-context.interface.js';

describe('RolesGuard (RBAC Authorization)', () => {
  it('should allow access when no roles are required', () => {
    const mockReflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;

    const guard = new RolesGuard(mockReflector);
    const mockContext = {
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user: { roles: ['renter'] } }),
      }),
    } as unknown as ExecutionContext;

    expect(guard.canActivate(mockContext)).toBe(true);
  });

  it('should allow access when user has the required role', () => {
    const mockReflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['admin', 'owner'] as AppRole[]),
    } as unknown as Reflector;

    const guard = new RolesGuard(mockReflector);
    const mockContext = {
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            id: 'owner-id',
            roles: ['owner'] as AppRole[],
          },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(guard.canActivate(mockContext)).toBe(true);
  });

  it('should throw ForbiddenException (403) when user lacks required role', () => {
    const mockReflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['admin'] as AppRole[]),
    } as unknown as Reflector;

    const guard = new RolesGuard(mockReflector);
    const mockContext = {
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            id: 'renter-id',
            roles: ['renter'] as AppRole[],
          },
        }),
      }),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(mockContext)).toThrow(ForbiddenException);
  });
});
