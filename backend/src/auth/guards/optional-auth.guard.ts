import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { JwksService } from '../jwks.service.js';
import { ScopedDatabaseService } from '../../database/scoped-database.service.js';
import { profiles, userRoles } from '../../database/schema/index.js';
import { UserContext, AppRole } from '../interfaces/user-context.interface.js';
import { AuthenticatedRequest } from './auth.guard.js';

@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(
    private readonly jwksService: JwksService,
    private readonly scopedDbService: ScopedDatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader) {
      return true;
    }

    if (!authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Invalid Authorization header format: must be Bearer token');
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      throw new UnauthorizedException('Empty bearer token');
    }

    // Cryptographically verify token
    const payload = await this.jwksService.verifyToken(token);
    const userId = payload.sub;

    if (!userId) {
      throw new UnauthorizedException('Token payload missing subject identifier');
    }

    try {
      const db = this.scopedDbService.getRawDb();
      const [profile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1);

      if (profile && profile.accountStatus === 'suspended') {
        throw new ForbiddenException('Your account has been suspended. Please contact support.');
      }

      const roleRows = await db
        .select({ role: userRoles.role })
        .from(userRoles)
        .where(eq(userRoles.userId, userId));

      const roles: AppRole[] = roleRows.length > 0
        ? (roleRows.map((r) => r.role as AppRole))
        : [((payload.user_metadata?.role as AppRole) || 'renter')];

      request.user = {
        id: userId,
        email: payload.email || profile?.email || '',
        roles,
        accountStatus: (profile?.accountStatus as 'active' | 'suspended') || 'active',
        verified: profile?.verified ?? false,
        fullName: profile?.fullName || payload.user_metadata?.full_name || '',
      };
    } catch (err: unknown) {
      if (err instanceof ForbiddenException || err instanceof UnauthorizedException) {
        throw err;
      }
      // If database is not reachable during profile lookup, we still preserve cryptographic user ID
      request.user = {
        id: userId,
        email: payload.email || '',
        roles: [((payload.user_metadata?.role as AppRole) || 'renter')],
        accountStatus: 'active',
        verified: false,
        fullName: payload.user_metadata?.full_name || '',
      };
    }

    return true;
  }
}
