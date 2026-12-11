import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBearerAuth,
} from '@nestjs/swagger';
import {
  BookingsService,
  BookingResponse,
  OwnerBookingResponse,
  BookingMessageResponse,
  UnavailableDateRange,
} from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto.js';
import { AdminReviewBookingDto } from './dto/admin-review-booking.dto.js';
import { OwnerDecisionBookingDto } from './dto/owner-decision-booking.dto.js';
import { SubmitPaymentDto } from './dto/submit-payment.dto.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { CheckInHandoverDto } from './dto/check-in-handover.dto.js';
import { CheckOutHandoverDto } from './dto/check-out-handover.dto.js';
import { DisputeBookingDto } from './dto/dispute-booking.dto.js';
import { ResolveDisputeDto } from './dto/resolve-dispute.dto.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RequireFaydaVerifiedGuard } from '../fayda/guards/require-fayda-verified.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Bookings')
@Controller('api/v1/bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @UseGuards(AuthGuard, RequireFaydaVerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit rental request (requires Fayda verification; routed to admin first)' })
  @ApiResponse({ status: 201, description: 'Booking created with status pending_admin_review' })
  async createBooking(
    @Body() dto: CreateBookingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingResponse> {
    return this.bookingsService.createBooking(req.user.id, dto);
  }

  @Get('renter')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get current renter bookings and timeline status' })
  @ApiResponse({ status: 200, description: 'List of renter bookings' })
  async getRenterBookings(@Req() req: AuthenticatedRequest): Promise<BookingResponse[]> {
    return this.bookingsService.getRenterBookings(req.user.id);
  }

  @Get('owner')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get received bookings for owner listings (strict privacy projection applied)' })
  @ApiResponse({ status: 200, description: 'List of owner bookings with sanitized renter details' })
  async getOwnerBookings(@Req() req: AuthenticatedRequest): Promise<OwnerBookingResponse[]> {
    return this.bookingsService.getOwnerBookings(req.user.id);
  }

  @Get('admin')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Admin booking queue with optional status filtering' })
  @ApiQuery({ name: 'status', required: false, description: 'Status filter (e.g. pending_admin_review, payment_submitted)' })
  @ApiResponse({ status: 200, description: 'List of all bookings for administrative management' })
  async getAdminBookings(
    @Query('status') statusFilter?: string,
  ): Promise<BookingResponse[]> {
    return this.bookingsService.getAdminBookings(statusFilter);
  }

  @Get('listing/:listingId/unavailable-dates')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Get reserved unavailable date ranges for an asset' })
  @ApiParam({ name: 'listingId', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'List of unavailable date ranges' })
  async getUnavailableDates(
    @Param('listingId') listingId: string,
  ): Promise<UnavailableDateRange[]> {
    return this.bookingsService.getListingUnavailableDates(listingId);
  }

  @Patch(':id/admin-review')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Admin approves or rejects a rental request' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 200, description: 'Rental request reviewed' })
  async adminReview(
    @Param('id') id: string,
    @Body() dto: AdminReviewBookingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingResponse> {
    return this.bookingsService.adminReview(req.user.id, id, dto);
  }

  @Patch(':id/owner-decision')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Owner accepts or declines forwarded rental request' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 200, description: 'Owner decision recorded' })
  async ownerDecision(
    @Param('id') id: string,
    @Body() dto: OwnerDecisionBookingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingResponse> {
    return this.bookingsService.ownerDecision(req.user.id, id, dto);
  }

  @Post(':id/payment')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Renter submits transaction reference for accepted booking' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 200, description: 'Payment reference submitted for verification' })
  async submitPayment(
    @Param('id') id: string,
    @Body() dto: SubmitPaymentDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingResponse> {
    return this.bookingsService.submitPayment(req.user.id, id, dto);
  }

  @Patch(':id/verify-payment')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Admin verifies or rejects submitted payment' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 200, description: 'Payment verification processed' })
  async verifyPayment(
    @Param('id') id: string,
    @Body() dto: VerifyPaymentDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingResponse> {
    return this.bookingsService.verifyPayment(req.user.id, id, dto);
  }

  @Get(':id/messages')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get temporary in-app messages for a confirmed rental booking' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 200, description: 'List of messages' })
  async getBookingMessages(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingMessageResponse[]> {
    const isAdmin = req.user.roles.includes('admin');
    return this.bookingsService.getBookingMessages(req.user.id, id, isAdmin);
  }

  @Post(':id/messages')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Send message in temporary in-app chat (PII masked)' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 201, description: 'Message sent' })
  async createBookingMessage(
    @Param('id') id: string,
    @Body() dto: CreateMessageDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingMessageResponse> {
    const isAdmin = req.user.roles.includes('admin');
    return this.bookingsService.createBookingMessage(req.user.id, id, dto, isAdmin);
  }

  @Patch(':id/status')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update booking status (cancel, complete, dispute, active)' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  @ApiResponse({ status: 200, description: 'Booking status updated' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateBookingStatusDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BookingResponse> {
    const isAdmin = req.user.roles.includes('admin');
    return this.bookingsService.updateBookingStatus(req.user.id, id, dto, isAdmin);
  }

  @Get(':id/handover-passcode')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Renter: Retrieve secure 6-digit Check-in Passcode' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  async getHandoverPasscode(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.getHandoverPasscode(req.user.id, id);
  }

  @Post(':id/handover/check-in')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Owner: Submit physical check-in handover with renter passcode & photo evidence' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  async checkInHandover(
    @Param('id') id: string,
    @Body() dto: CheckInHandoverDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.checkInHandover(req.user.id, id, dto);
  }

  @Post(':id/handover/check-out')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit return check-out inspection evidence and condition notes' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  async checkOutHandover(
    @Param('id') id: string,
    @Body() dto: CheckOutHandoverDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.checkOutHandover(req.user.id, id, dto);
  }

  @Get(':id/handover')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get digital handover inspection evidence for a booking' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  async getHandoverRecords(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.getHandoverRecords(req.user.id, id);
  }

  @Post(':id/dispute')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Open a rental dispute during active rental or return dispute window' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  async openDispute(
    @Param('id') id: string,
    @Body() dto: DisputeBookingDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.openDispute(req.user.id, id, dto);
  }

  @Patch(':id/resolve-dispute')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Admin: Resolve or dismiss rental dispute with payout/deposit settlement' })
  @ApiParam({ name: 'id', description: 'Booking UUID' })
  async resolveDispute(
    @Param('id') id: string,
    @Body() dto: ResolveDisputeDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingsService.resolveDispute(req.user.id, id, dto);
  }
}
