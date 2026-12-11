import { Controller, Get, Post, Patch, Body, Param, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { AgreementsService, AgreementResponse } from './agreements.service.js';
import { CreateAgreementDto } from './dto/create-agreement.dto.js';
import { UpdateAgreementDto } from './dto/update-agreement.dto.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Agreements')
@Controller('api/v1/agreements')
export class AgreementsController {
  constructor(private readonly agreementsService: AgreementsService) {}

  @Post()
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Create a new rental agreement (owner only)' })
  @ApiResponse({ status: 201, description: 'Agreement created' })
  async createAgreement(
    @Body() dto: CreateAgreementDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<AgreementResponse> {
    return this.agreementsService.createAgreement(req.user.id, dto);
  }

  @Get('renter')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get agreements for current renter' })
  @ApiResponse({ status: 200, description: 'List of renter agreements' })
  async getRenterAgreements(@Req() req: AuthenticatedRequest): Promise<AgreementResponse[]> {
    return this.agreementsService.getRenterAgreements(req.user.id);
  }

  @Get('owner')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get agreements created by current owner' })
  @ApiResponse({ status: 200, description: 'List of owner agreements' })
  async getOwnerAgreements(@Req() req: AuthenticatedRequest): Promise<AgreementResponse[]> {
    return this.agreementsService.getOwnerAgreements(req.user.id);
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Get agreement details by UUID or verification token' })
  @ApiParam({ name: 'id', description: 'Agreement UUID or verification token' })
  @ApiResponse({ status: 200, description: 'Agreement details' })
  @ApiResponse({ status: 404, description: 'Agreement not found' })
  async getById(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<AgreementResponse> {
    return this.agreementsService.getByIdOrToken(id, req.user?.id);
  }

  @Patch(':id/accept')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Accept agreement (renter only)' })
  @ApiParam({ name: 'id', description: 'Agreement UUID' })
  @ApiResponse({ status: 200, description: 'Agreement accepted' })
  async acceptAgreement(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<AgreementResponse> {
    return this.agreementsService.acceptAgreement(req.user.id, id);
  }

  @Patch(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update agreement terms or status (owner only)' })
  @ApiParam({ name: 'id', description: 'Agreement UUID' })
  @ApiResponse({ status: 200, description: 'Agreement updated' })
  async updateAgreement(
    @Param('id') id: string,
    @Body() dto: UpdateAgreementDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<AgreementResponse> {
    const isAdmin = req.user.roles?.includes('admin') ?? false;
    return this.agreementsService.updateAgreement(req.user.id, id, dto, isAdmin);
  }
}
