import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { UserContext } from '../auth/interfaces/user-context.interface.js';
import { PaymentsService } from './payments.service.js';
import { InitializeChapaPaymentDto } from './dto/initialize-payment.dto.js';
import { CreatePayoutMethodDto } from './dto/payout-method.dto.js';

@ApiTags('payments')
@Controller('api/v1')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('payments/chapa/initialize')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initialize Chapa hosted checkout transaction for accepted booking' })
  async initializeChapa(
    @CurrentUser() user: UserContext,
    @Body() dto: InitializeChapaPaymentDto,
  ) {
    return this.paymentsService.initializePayment(user.id, dto);
  }

  @Get('payments/chapa/verify/:txRef')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify Chapa payment status server-side' })
  async verifyChapa(
    @CurrentUser() user: UserContext,
    @Param('txRef') txRef: string,
  ) {
    return this.paymentsService.verifyPayment(user.id, txRef);
  }

  @Post('payments/chapa/webhook')
  @ApiOperation({ summary: 'Chapa webhook receiver with HMAC signature verification' })
  async chapaWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-chapa-signature') signature: string,
    @Body() body: any,
  ) {
    const rawBody = req.rawBody || JSON.stringify(body);
    return this.paymentsService.handleWebhook(rawBody, signature);
  }

  @Get('owner/payout-methods')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List saved payout accounts for the current owner' })
  async getPayoutMethods(@CurrentUser() user: UserContext) {
    return this.paymentsService.getOwnerPayoutMethods(user.id);
  }

  @Post('owner/payout-methods')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a new payout account for the current owner' })
  async createPayoutMethod(
    @CurrentUser() user: UserContext,
    @Body() dto: CreatePayoutMethodDto,
  ) {
    return this.paymentsService.saveOwnerPayoutMethod(user.id, dto);
  }

  @Get('owner/payouts')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List payout settlements for the current owner' })
  async getOwnerPayouts(@CurrentUser() user: UserContext) {
    return this.paymentsService.getOwnerPayouts(user.id);
  }

  @Get('admin/payouts')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: List all booking payouts and settlement statuses' })
  async getAdminPayouts(@Query('status') status?: string) {
    return this.paymentsService.getAdminPayouts(status);
  }

  @Post('admin/payouts/:id/disburse')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: Disburse payout settlement to owner' })
  async disbursePayout(
    @CurrentUser() user: UserContext,
    @Param('id') payoutId: string,
  ) {
    return this.paymentsService.disbursePayout(user.id, payoutId);
  }

  @Post('admin/bookings/:id/approve-handover')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: Approve physical handover and schedule owner payout within 24 hours' })
  async approveHandoverPayout(
    @CurrentUser() user: UserContext,
    @Param('id') bookingId: string,
  ) {
    return this.paymentsService.approveHandoverPayout(user.id, bookingId);
  }
}
