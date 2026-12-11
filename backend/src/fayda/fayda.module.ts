import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { FaydaController } from './fayda.controller.js';
import { FaydaCallbackController } from './fayda-callback.controller.js';
import { FaydaService } from './fayda.service.js';
import { FaydaCryptoService } from './fayda-crypto.service.js';
import { FaydaOidcClient } from './fayda-oidc.client.js';
import { RequireFaydaVerifiedGuard } from './guards/require-fayda-verified.guard.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [FaydaController, FaydaCallbackController],
  providers: [
    FaydaService,
    FaydaCryptoService,
    FaydaOidcClient,
    RequireFaydaVerifiedGuard,
  ],
  exports: [FaydaService, RequireFaydaVerifiedGuard],
})
export class FaydaModule {}
