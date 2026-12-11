import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { reviews, bookings } from '../database/schema/index.js';
import { CreateReviewDto } from './dto/create-review.dto.js';

export interface ReviewResponse {
  id: string;
  booking_id: string;
  listing_id: string;
  reviewer_id: string;
  reviewer_name: string;
  rating: number;
  comment: string;
  hidden: boolean;
  created_at: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class ReviewsService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  private serialize(row: typeof reviews.$inferSelect): ReviewResponse {
    return {
      id: row.id,
      booking_id: row.bookingId,
      listing_id: row.listingId,
      reviewer_id: row.reviewerId,
      reviewer_name: row.reviewerName,
      rating: row.rating,
      comment: row.comment,
      hidden: row.hidden,
      created_at: row.createdAt?.toISOString() ?? new Date().toISOString(),
    };
  }

  async getListingReviews(listingId: string): Promise<ReviewResponse[]> {
    if (!listingId || !UUID_REGEX.test(listingId)) {
      throw new BadRequestException('Invalid listing ID');
    }

    return this.scopedDbService.withAnonContext(async (tx) => {
      const rows = await tx
        .select()
        .from(reviews)
        .where(and(eq(reviews.listingId, listingId), eq(reviews.hidden, false)))
        .orderBy(desc(reviews.createdAt));

      return rows.map((r) => this.serialize(r));
    });
  }

  async createReview(userId: string, reviewerName: string, dto: CreateReviewDto): Promise<ReviewResponse> {
    const bookingId = dto.bookingId ?? dto.booking_id;
    const listingId = dto.listingId ?? dto.listing_id;

    if (!bookingId || !listingId) {
      throw new BadRequestException('bookingId and listingId are required');
    }

    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(
          and(
            eq(bookings.id, bookingId),
            eq(bookings.renterId, userId),
          ),
        )
        .limit(1);

      if (!booking) {
        throw new NotFoundException('Booking not found for this user');
      }

      if (booking.status !== 'completed') {
        throw new BadRequestException('Reviews can only be submitted for completed rentals');
      }

      const [newReview] = await tx
        .insert(reviews)
        .values({
          bookingId,
          listingId,
          reviewerId: userId,
          reviewerName: reviewerName || 'Verified Renter',
          rating: dto.rating,
          comment: dto.comment ?? '',
        })
        .returning();

      return this.serialize(newReview);
    });
  }
}
