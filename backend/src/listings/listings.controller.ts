import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { ListingsService, ListingResponse, ChangeRequestResponse } from './listings.service.js';
import { ListingsQueryDto } from './dto/listings-query.dto.js';
import { CreateListingDto } from './dto/create-listing.dto.js';
import { UpdateListingDto } from './dto/update-listing.dto.js';
import { ToggleAvailabilityDto } from './dto/toggle-availability.dto.js';
import { SetInstantBookingDto } from './dto/set-instant-booking.dto.js';
import { SubmitChangeRequestDto } from './dto/submit-change-request.dto.js';
import { ReviewChangeRequestDto } from './dto/review-change-request.dto.js';
import { ModerateListingDto } from './dto/moderate-listing.dto.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import { OptionalAuthGuard } from '../auth/guards/optional-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RequireFaydaVerifiedGuard } from '../fayda/guards/require-fayda-verified.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Listings')
@Controller('api/v1/listings')
export class ListingsController {
  constructor(private readonly listingsService: ListingsService) {}

  @Get()
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Retrieve rental listings with filtering' })
  @ApiResponse({ status: 200, description: 'List of matching listings' })
  async getListings(
    @Query() query: ListingsQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse[]> {
    return this.listingsService.findAll(query, req.user?.id);
  }

  @Get('owner')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Retrieve listings owned by current user' })
  @ApiResponse({ status: 200, description: 'List of owner listings' })
  async getOwnerListings(@Req() req: AuthenticatedRequest): Promise<ListingResponse[]> {
    return this.listingsService.findOwnerListings(req.user.id);
  }

  @Get('change-requests/pending')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Retrieve all pending listing change requests for admin review' })
  @ApiResponse({ status: 200, description: 'List of pending change requests' })
  async getPendingChangeRequests(@Req() req: AuthenticatedRequest): Promise<ChangeRequestResponse[]> {
    return this.listingsService.getPendingChangeRequests(req.user.id);
  }

  @Patch('change-requests/:id/review')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Approve or reject a listing change request' })
  @ApiParam({ name: 'id', description: 'Change request UUID' })
  @ApiResponse({ status: 200, description: 'Change request reviewed' })
  async reviewChangeRequest(
    @Param('id') id: string,
    @Body() dto: ReviewChangeRequestDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ success: boolean; message: string; action: string; listingId: string }> {
    return this.listingsService.reviewChangeRequest(req.user.id, id, dto.action, dto.feedback);
  }

  @Get(':id')
  @UseGuards(OptionalAuthGuard)
  @ApiOperation({ summary: 'Retrieve a single rental listing by ID' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'Listing details' })
  @ApiResponse({ status: 404, description: 'Listing not found' })
  async getListingById(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse> {
    return this.listingsService.findById(id, req.user?.id);
  }

  @Post()
  @UseGuards(AuthGuard, RequireFaydaVerifiedGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Create a new rental listing' })
  @ApiResponse({ status: 201, description: 'Listing created' })
  async createListing(
    @Body() dto: CreateListingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse> {
    return this.listingsService.createListing(req.user.id, dto);
  }

  @Patch(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Update an existing rental listing' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'Listing updated' })
  async updateListing(
    @Param('id') id: string,
    @Body() dto: UpdateListingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse> {
    const isAdmin = req.user.roles?.includes('admin') ?? false;
    return this.listingsService.updateListing(req.user.id, id, dto, isAdmin);
  }

  @Patch(':id/availability')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Toggle availability for an existing listing' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'Listing availability updated' })
  async toggleAvailability(
    @Param('id') id: string,
    @Body() dto: ToggleAvailabilityDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse> {
    const isAdmin = req.user.roles?.includes('admin') ?? false;
    return this.listingsService.toggleAvailability(req.user.id, id, dto.available, isAdmin);
  }

  @Patch(':id/instant-booking')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Turn instant booking on or off (verified owners, no review)' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  async setInstantBooking(
    @Param('id') id: string,
    @Body() dto: SetInstantBookingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse> {
    const isAdmin = req.user.roles?.includes('admin') ?? false;
    return this.listingsService.setInstantBooking(req.user.id, id, dto.enabled, isAdmin);
  }

  @Post(':id/change-request')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit a change request for an approved listing' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 201, description: 'Change request submitted' })
  async submitChangeRequest(
    @Param('id') id: string,
    @Body() dto: SubmitChangeRequestDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ChangeRequestResponse> {
    return this.listingsService.submitChangeRequest(req.user.id, id, dto.requestedChanges);
  }

  @Get(':id/change-requests')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Retrieve change requests for a listing' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'List of change requests' })
  async getListingChangeRequests(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<ChangeRequestResponse[]> {
    const isAdmin = req.user.roles?.includes('admin') ?? false;
    return this.listingsService.getListingChangeRequests(req.user.id, id, isAdmin);
  }

  @Patch(':id/moderate')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Moderate a newly submitted listing (approve or reject)' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'Listing moderated' })
  async moderateListing(
    @Param('id') id: string,
    @Body() dto: ModerateListingDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ListingResponse> {
    return this.listingsService.moderateListing(req.user.id, id, dto.status, dto.rejectionReason);
  }

  @Delete(':id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Archive a rental listing safely' })
  @ApiParam({ name: 'id', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'Listing archived' })
  async deleteListing(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ success: boolean; message: string }> {
    const isAdmin = req.user.roles?.includes('admin') ?? false;
    return this.listingsService.deleteListing(req.user.id, id, isAdmin);
  }
}
