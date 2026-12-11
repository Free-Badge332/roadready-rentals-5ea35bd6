import { Controller, Post, Get, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';
import { FaydaService } from './fayda.service.js';
import {
  InitiateVerificationResponseDto,
  FaydaStatusResponseDto,
} from './dto/fayda-response.dto.js';

@ApiTags('Fayda Identity Verification')
@Controller('api/v1/auth/fayda')
export class FaydaController {
  constructor(private readonly faydaService: FaydaService) {}

  @Post('initiate')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Initiate Fayda eSignet verification',
    description:
      'Creates a secure 15-minute verification session with PKCE, state, and nonce, returning the eSignet authorization URL.',
  })
  @ApiResponse({
    status: 200,
    description: 'Verification session initialized successfully',
    type: InitiateVerificationResponseDto,
  })
  async initiate(
    @Req() req: AuthenticatedRequest,
  ): Promise<InitiateVerificationResponseDto> {
    return this.faydaService.initiateVerification(req.user.id);
  }

  @Get('status')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Get Fayda verification status',
    description: 'Retrieves current authoritative verification status for the logged-in user.',
  })
  @ApiResponse({
    status: 200,
    description: 'Authoritative verification status retrieved',
    type: FaydaStatusResponseDto,
  })
  async getStatus(
    @Req() req: AuthenticatedRequest,
  ): Promise<FaydaStatusResponseDto> {
    return this.faydaService.getStatus(req.user.id);
  }
}
