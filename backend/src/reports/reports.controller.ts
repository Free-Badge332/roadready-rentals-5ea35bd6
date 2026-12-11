import { Controller, Get, Post, Body, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ReportsService, ReportResponse } from './reports.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Reports')
@ApiBearerAuth('JWT-auth')
@Controller('api/v1/reports')
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @ApiOperation({ summary: 'Submit a report or support ticket' })
  @ApiResponse({ status: 201, description: 'Report submitted' })
  async createReport(
    @Body() dto: CreateReportDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ReportResponse> {
    return this.reportsService.createReport(req.user.id, dto);
  }

  @Get('renter')
  @ApiOperation({ summary: 'Get current user submitted reports' })
  @ApiResponse({ status: 200, description: 'List of reports' })
  async getRenterReports(@Req() req: AuthenticatedRequest): Promise<ReportResponse[]> {
    return this.reportsService.getRenterReports(req.user.id);
  }
}
