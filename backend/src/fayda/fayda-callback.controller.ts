import { Controller, Get, Query, Res, Logger } from '@nestjs/common';
import { ApiTags, ApiExcludeEndpoint } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { FaydaService } from './fayda.service.js';

@ApiTags('Fayda Provider Callback')
@Controller('callback')
export class FaydaCallbackController {
  private readonly logger = new Logger(FaydaCallbackController.name);

  constructor(
    private readonly faydaService: FaydaService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  @ApiExcludeEndpoint()
  async handleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Query('error_description') errorDescription: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:8080';

    if (error) {
      this.logger.warn(`Provider returned error: ${error} - ${errorDescription}`);
      return res.redirect(
        `${frontendUrl}/verify?status=error&code=${encodeURIComponent(error)}&message=${encodeURIComponent(errorDescription || '')}`,
      );
    }

    if (!code || !state) {
      this.logger.warn('Callback missing code or state query parameter');
      return res.redirect(
        `${frontendUrl}/verify?status=error&code=MISSING_PARAMETERS`,
      );
    }

    try {
      await this.faydaService.handleCallback(code, state);
      return res.redirect(`${frontendUrl}/verify?status=success`);
    } catch (err: any) {
      this.logger.error(`Callback error: ${err.message}`);
      const isConflict = err.status === 409 || err.message?.includes('already linked');
      const errorCode = isConflict ? 'IDENTITY_ALREADY_LINKED' : 'VERIFICATION_FAILED';
      const message = err.message || 'Verification could not be completed';
      return res.redirect(
        `${frontendUrl}/verify?status=error&code=${encodeURIComponent(errorCode)}&message=${encodeURIComponent(message)}`,
      );
    }
  }
}
