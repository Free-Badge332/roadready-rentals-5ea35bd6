import { Module, Global } from '@nestjs/common';
import { JwksService } from './jwks.service.js';
import { AuthGuard } from './guards/auth.guard.js';
import { OptionalAuthGuard } from './guards/optional-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';

@Global()
@Module({
  providers: [JwksService, AuthGuard, OptionalAuthGuard, RolesGuard],
  exports: [JwksService, AuthGuard, OptionalAuthGuard, RolesGuard],
})
export class AuthModule {}
