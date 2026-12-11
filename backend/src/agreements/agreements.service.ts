import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { desc, eq, or } from 'drizzle-orm';
import crypto from 'node:crypto';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { agreements, bookings } from '../database/schema/index.js';
import { CreateAgreementDto } from './dto/create-agreement.dto.js';
import { UpdateAgreementDto } from './dto/update-agreement.dto.js';

export interface AgreementResponse {
  id: string;
  booking_id: string;
  listing_id: string;
  owner_id: string;
  renter_id: string;
  terms: string;
  status: string;
  shared_at: string | null;
  accepted_at: string | null;
  verification_token: string | null;
  created_at: string;
  updated_at: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class AgreementsService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  private serialize(row: typeof agreements.$inferSelect): AgreementResponse {
    return {
      id: row.id,
      booking_id: row.bookingId,
      listing_id: row.listingId,
      owner_id: row.ownerId,
      renter_id: row.renterId,
      terms: row.terms,
      status: row.status,
      shared_at: row.sharedAt?.toISOString() ?? null,
      accepted_at: row.acceptedAt?.toISOString() ?? null,
      verification_token: row.verificationToken ?? null,
      created_at: row.createdAt?.toISOString() ?? new Date().toISOString(),
      updated_at: row.updatedAt?.toISOString() ?? new Date().toISOString(),
    };
  }

  async createAgreement(ownerId: string, dto: CreateAgreementDto): Promise<AgreementResponse> {
    const bookingId = dto.bookingId ?? dto.booking_id;
    const listingId = dto.listingId ?? dto.listing_id;
    const renterId = dto.renterId ?? dto.renter_id;

    if (!bookingId || !listingId || !renterId) {
      throw new BadRequestException('bookingId, listingId, and renterId are required');
    }

    return this.scopedDbService.withUserContext(ownerId, async (tx) => {
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .limit(1);

      if (!booking) {
        throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
      }

      if (booking.ownerId !== ownerId) {
        throw new ForbiddenException('Only the listing owner can create a rental agreement');
      }

      const token = crypto.randomBytes(16).toString('hex');

      const [newAgreement] = await tx
        .insert(agreements)
        .values({
          bookingId,
          listingId,
          ownerId,
          renterId,
          terms: dto.terms,
          status: 'draft',
          verificationToken: token,
        })
        .returning();

      return this.serialize(newAgreement);
    });
  }

  async getRenterAgreements(userId: string): Promise<AgreementResponse[]> {
    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(agreements)
        .where(eq(agreements.renterId, userId))
        .orderBy(desc(agreements.createdAt));

      return rows.map((r) => this.serialize(r));
    });
  }

  async getOwnerAgreements(userId: string): Promise<AgreementResponse[]> {
    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const rows = await tx
        .select()
        .from(agreements)
        .where(eq(agreements.ownerId, userId))
        .orderBy(desc(agreements.createdAt));

      return rows.map((r) => this.serialize(r));
    });
  }

  async getByIdOrToken(identifier: string, userId?: string): Promise<AgreementResponse> {
    const isUuid = UUID_REGEX.test(identifier);

    const queryFn = async (tx: any) => {
      const condition = isUuid
        ? eq(agreements.id, identifier)
        : eq(agreements.verificationToken, identifier);

      const [agreement] = await tx
        .select()
        .from(agreements)
        .where(condition)
        .limit(1);

      if (!agreement) {
        throw new NotFoundException(`Agreement '${identifier}' not found`);
      }

      return this.serialize(agreement);
    };

    if (userId) {
      return this.scopedDbService.withUserContext(userId, queryFn);
    }
    return this.scopedDbService.withAnonContext(queryFn);
  }

  async acceptAgreement(renterId: string, id: string): Promise<AgreementResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid agreement ID');
    }

    return this.scopedDbService.withUserContext(renterId, async (tx) => {
      const [agreement] = await tx
        .select()
        .from(agreements)
        .where(eq(agreements.id, id))
        .limit(1);

      if (!agreement) {
        throw new NotFoundException(`Agreement with ID '${id}' not found`);
      }

      if (agreement.renterId !== renterId) {
        throw new ForbiddenException('Only the designated renter can accept this agreement');
      }

      if (agreement.status !== 'shared') {
        throw new BadRequestException('Agreement must be in shared state to be accepted');
      }

      const [updated] = await tx
        .update(agreements)
        .set({
          status: 'accepted',
          acceptedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(agreements.id, id))
        .returning();

      return this.serialize(updated);
    });
  }

  async updateAgreement(
    userId: string,
    id: string,
    dto: UpdateAgreementDto,
    isAdmin = false,
  ): Promise<AgreementResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid agreement ID');
    }

    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const [agreement] = await tx
        .select()
        .from(agreements)
        .where(eq(agreements.id, id))
        .limit(1);

      if (!agreement) {
        throw new NotFoundException(`Agreement with ID '${id}' not found`);
      }

      if (!isAdmin && agreement.ownerId !== userId) {
        throw new ForbiddenException('Only the owner can update this agreement');
      }

      const [updated] = await tx
        .update(agreements)
        .set({
          ...(dto.terms !== undefined ? { terms: dto.terms } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.status === 'shared' ? { sharedAt: new Date() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(agreements.id, id))
        .returning();

      return this.serialize(updated);
    });
  }
}
