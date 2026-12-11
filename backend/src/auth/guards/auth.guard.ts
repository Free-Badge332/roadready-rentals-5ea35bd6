import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Request } from 'express';
import { eq } from 'drizzle-orm';
import { JwksService } from '../jwks.service.js';
import { ScopedDatabaseService } from '../../database/scoped-database.service.js';
import { profiles, userRoles } from '../../database/schema/index.js';
import { UserContext, AppRole } from '../interfaces/user-context.interface.js';

export interface AuthenticatedRequest extends Request {
  user: UserContext;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwksService: JwksService,
    private readonly scopedDbService: ScopedDatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header');
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      throw new UnauthorizedException('Empty bearer token');
    }

    // 1. Cryptographically verify token via Fail-Closed JWKS
    const payload = await this.jwksService.verifyToken(token);
    const userId = payload.sub;

    if (!userId) {
      throw new UnauthorizedException('Token payload missing subject identifier');
    }

    // 2. Query user profile and role records from database
    const db = this.scopedDbService.getRawDb();
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    // 3. Gate suspended accounts immediately
    if (profile && profile.accountStatus === 'suspended') {
      throw new ForbiddenException('Your account has been suspended. Please contact support.');
    }

    // 4. Load roles from user_roles
    const roleRows = await db
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));

    const roles: AppRole[] = roleRows.length > 0
      ? (roleRows.map((r) => r.role as AppRole))
      : [((payload.user_metadata?.role as AppRole) || 'renter')];

    // 5. Populate verified UserContext on request
    request.user = {
      id: userId,
      email: payload.email || profile?.email || '',
      roles,
      accountStatus: (profile?.accountStatus as 'active' | 'suspended') || 'active',
      verified: profile?.verified ?? false,
      fullName: profile?.fullName || payload.user_metadata?.full_name || '',
    };

    return true;
  }
}
