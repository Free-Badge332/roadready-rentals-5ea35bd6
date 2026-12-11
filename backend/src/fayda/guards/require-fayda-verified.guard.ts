import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { ScopedDatabaseService } from '../../database/scoped-database.service.js';
import { profiles } from '../../database/schema/index.js';
import type { AuthenticatedRequest } from '../../auth/guards/auth.guard.js';

@Injectable()
export class RequireFaydaVerifiedGuard implements CanActivate {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.user || !request.user.id) {
      throw new UnauthorizedException('Authentication required');
    }

    // Authoritative check against the database to instantly reflect revocations
    const db = this.scopedDbService.getRawDb();
    const [profile] = await db
      .select({
        verificationStatus: profiles.verificationStatus,
        verified: profiles.verified,
      })
      .from(profiles)
      .where(eq(profiles.id, request.user.id))
      .limit(1);

    if (!profile || profile.verificationStatus !== 'verified' || !profile.verified) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'FAYDA_VERIFICATION_REQUIRED',
        message: 'Fayda National ID verification is required to perform this action.',
      });
    }

    return true;
  }
}
