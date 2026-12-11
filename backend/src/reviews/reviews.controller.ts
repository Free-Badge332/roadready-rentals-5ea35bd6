import { Controller, Get, Post, Body, Param, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiBearerAuth } from '@nestjs/swagger';
import { ReviewsService, ReviewResponse } from './reviews.service.js';
import { CreateReviewDto } from './dto/create-review.dto.js';
import { AuthGuard } from '../auth/guards/auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/auth.guard.js';

@ApiTags('Reviews')
@Controller('api/v1/reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('listing/:listingId')
  @ApiOperation({ summary: 'Get published reviews for a listing' })
  @ApiParam({ name: 'listingId', description: 'Listing UUID' })
  @ApiResponse({ status: 200, description: 'List of reviews' })
  async getListingReviews(@Param('listingId') listingId: string): Promise<ReviewResponse[]> {
    return this.reviewsService.getListingReviews(listingId);
  }

  @Post()
  @ApiBearerAuth('JWT-auth')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Submit review for a completed rental' })
  @ApiResponse({ status: 201, description: 'Review submitted' })
  async createReview(
    @Body() dto: CreateReviewDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<ReviewResponse> {
    return this.reviewsService.createReview(req.user.id, req.user.fullName, dto);
  }
}
