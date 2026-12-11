import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, lte, or, SQL } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import { listings, profiles, bookings, listingChangeRequests } from '../database/schema/index.js';
import { ListingsQueryDto } from './dto/listings-query.dto.js';
import { CreateListingDto } from './dto/create-listing.dto.js';
import { UpdateListingDto } from './dto/update-listing.dto.js';
import { validateCategorySpecifications } from './dto/category-specs.dto.js';
import { canEnableInstantBooking } from '../bookings/instant-booking.js';

export interface ListingResponse {
  id: string;
  owner_id: string | null;
  kind: string;
  category: string;
  title: string;
  description: string;
  city: string;
  neighborhood: string;
  price: number;
  price_unit: string;
  bedrooms: number;
  bathrooms: number;
  size_sqm: number | null;
  furnishing: string | null;
  amenities: string[];
  min_term: number;
  deposit: string | null;
  make: string | null;
  model: string | null;
  year: number | null;
  transmission: string | null;
  fuel: string | null;
  seats: number | null;
  condition: string | null;
  with_operator: boolean;
  instant_booking: boolean;
  images: string[];
  owner_name: string;
  owner_verified: boolean;
  status: string;
  available: boolean;
  views: number;
  created_at: string;
  rejection_reason: string | null;
  premium: boolean;
  contact_phone: string | null;
  specifications: Record<string, any>;
  change_request_pending: boolean;
}

export interface ChangeRequestResponse {
  id: string;
  listing_id: string;
  owner_id: string;
  status: string;
  requested_changes: Record<string, any>;
  admin_feedback: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  listing_title?: string;
  listing_kind?: string;
  listing_category?: string;
  listing_price?: number;
  listing_price_unit?: string;
  listing_city?: string;
  listing_neighborhood?: string;
  listing_images?: string[];
  owner_name?: string | null;
  owner_email?: string | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class ListingsService {
  constructor(private readonly scopedDbService: ScopedDatabaseService) {}

  private serialize(row: typeof listings.$inferSelect): ListingResponse {
    return {
      id: row.id,
      owner_id: row.ownerId,
      kind: row.kind,
      category: row.category,
      title: row.title,
      description: row.description,
      city: row.city,
      neighborhood: row.neighborhood,
      price: Number(row.price),
      price_unit: row.priceUnit,
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      size_sqm: row.sizeSqm,
      furnishing: row.furnishing,
      amenities: row.amenities ?? [],
      min_term: row.minTerm,
      deposit: row.deposit,
      make: row.make,
      model: row.model,
      year: row.year,
      transmission: row.transmission,
      fuel: row.fuel,
      seats: row.seats,
      condition: row.condition,
      with_operator: row.withOperator,
      instant_booking: Boolean(row.instantBooking),
      images: row.images ?? [],
      owner_name: row.ownerName,
      owner_verified: row.ownerVerified,
      status: row.status,
      available: row.available,
      views: row.views,
      created_at: row.createdAt?.toISOString() ?? new Date().toISOString(),
      rejection_reason: row.rejectionReason,
      premium: row.premium,
      contact_phone: row.contactPhone,
      specifications: (row.specifications as Record<string, any>) ?? {},
      change_request_pending: row.changeRequestPending ?? false,
    };
  }

  async findAll(query: ListingsQueryDto = {}, userId?: string): Promise<ListingResponse[]> {
    const queryFn = async (tx: any) => {
      const conditions: SQL[] = [];

      if (query.q) {
        const pattern = `%${query.q}%`;
        conditions.push(
          or(
            ilike(listings.title, pattern),
            ilike(listings.description, pattern),
            ilike(listings.neighborhood, pattern),
            ilike(listings.city, pattern),
          )!,
        );
      }
      if (query.kind) {
        conditions.push(eq(listings.kind, query.kind));
      }
      if (query.category) {
        conditions.push(eq(listings.category, query.category));
      }
      if (query.neighborhood) {
        conditions.push(eq(listings.neighborhood, query.neighborhood));
      }
      if (query.city) {
        conditions.push(eq(listings.city, query.city));
      }
      if (query.minPrice !== undefined) {
        conditions.push(gte(listings.price, String(query.minPrice)));
      }
      if (query.maxPrice !== undefined) {
        conditions.push(lte(listings.price, String(query.maxPrice)));
      }
      if (query.bedrooms !== undefined) {
        conditions.push(gte(listings.bedrooms, query.bedrooms));
      }
      if (query.bathrooms !== undefined) {
        conditions.push(gte(listings.bathrooms, query.bathrooms));
      }
      if (query.furnishing) {
        conditions.push(eq(listings.furnishing, query.furnishing));
      }
      if (query.minSize !== undefined) {
        conditions.push(gte(listings.sizeSqm, query.minSize));
      }
      if (query.withOperator !== undefined) {
        conditions.push(eq(listings.withOperator, query.withOperator));
      }
      if (query.verifiedOnly) {
        conditions.push(eq(listings.ownerVerified, true));
      }
      if (query.seats !== undefined) {
        conditions.push(gte(listings.seats, query.seats));
      }
      if (query.transmission) {
        conditions.push(eq(listings.transmission, query.transmission));
      }
      if (query.fuel) {
        conditions.push(eq(listings.fuel, query.fuel));
      }
      if (query.minYear !== undefined) {
        conditions.push(gte(listings.year, query.minYear));
      }
      if (query.status) {
        conditions.push(eq(listings.status, query.status));
      }
      if (query.available !== undefined) {
        conditions.push(eq(listings.available, query.available));
      }

      let orderClause = desc(listings.createdAt);
      if (query.sort === 'price_asc') {
        orderClause = asc(listings.price);
      } else if (query.sort === 'price_desc') {
        orderClause = desc(listings.price);
      }

      let qb = tx.select().from(listings);

      if (conditions.length > 0) {
        qb = qb.where(and(...conditions));
      }

      qb = qb.orderBy(orderClause);

      if (query.limit !== undefined) {
        qb = qb.limit(query.limit);
      }
      if (query.offset !== undefined) {
        qb = qb.offset(query.offset);
      }

      const rows = await qb;
      return rows.map((r: typeof listings.$inferSelect) => this.serialize(r));
    };

    if (userId) {
      return this.scopedDbService.withUserContext(userId, queryFn);
    }
    return this.scopedDbService.withAnonContext(queryFn);
  }

  async findById(id: string, userId?: string): Promise<ListingResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new NotFoundException(`Listing with ID '${id}' not found`);
    }

    const queryFn = async (tx: any) => {
      const rows = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, id))
        .limit(1);

      if (!rows || rows.length === 0) {
        throw new NotFoundException(`Listing with ID '${id}' not found`);
      }

      return this.serialize(rows[0]);
    };

    if (userId) {
      return this.scopedDbService.withUserContext(userId, queryFn);
    }
    return this.scopedDbService.withAnonContext(queryFn);
  }

  async findOwnerListings(ownerId: string): Promise<ListingResponse[]> {
    return this.scopedDbService.withUserContext(ownerId, async (tx) => {
      const rows = await tx
        .select()
        .from(listings)
        .where(eq(listings.ownerId, ownerId))
        .orderBy(desc(listings.createdAt));

      return rows.map((r) => this.serialize(r));
    });
  }

  async createListing(ownerId: string, dto: CreateListingDto): Promise<ListingResponse> {
    const validatedSpecs = validateCategorySpecifications(dto.kind, dto.specifications);

    return this.scopedDbService.withUserContext(ownerId, async (tx) => {
      const [profile] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.id, ownerId))
        .limit(1);

      const ownerName = profile?.fullName || '';
      const ownerVerified = profile?.verificationStatus === 'verified';

      const initialStatus = dto.status === 'draft' ? 'draft' : 'pending';

      const [newListing] = await tx
        .insert(listings)
        .values({
          ownerId,
          kind: dto.kind,
          category: dto.category,
          title: dto.title,
          description: dto.description ?? '',
          city: dto.city ?? 'Addis Ababa',
          neighborhood: dto.neighborhood,
          price: String(dto.price),
          priceUnit: dto.price_unit ?? (dto.kind === 'property' ? 'month' : 'day'),
          bedrooms: dto.bedrooms ?? 0,
          bathrooms: dto.bathrooms ?? 0,
          sizeSqm: dto.size_sqm ?? null,
          furnishing: dto.furnishing ?? null,
          amenities: dto.amenities ?? [],
          minTerm: dto.min_term ?? 1,
          deposit: dto.deposit ?? null,
          make: dto.make ?? null,
          model: dto.model ?? null,
          year: dto.year ?? null,
          transmission: dto.transmission ?? null,
          fuel: dto.fuel ?? null,
          seats: dto.seats ?? null,
          condition: dto.condition ?? null,
          withOperator: dto.with_operator ?? false,
          instantBooking: Boolean(dto.instant_booking) && ownerVerified,
          images: dto.images ?? [],
          ownerName,
          ownerVerified,
          status: initialStatus,
          available: true,
          specifications: validatedSpecs,
          changeRequestPending: false,
        })
        .returning();

      return this.serialize(newListing);
    });
  }

  async updateListing(
    ownerId: string,
    id: string,
    dto: UpdateListingDto,
    isAdmin = false,
  ): Promise<ListingResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid listing ID');
    }

    const contextFn = async (tx: any) => {
      const [existing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException(`Listing with ID '${id}' not found`);
      }

      if (!isAdmin && existing.ownerId !== ownerId) {
        throw new ForbiddenException('You do not have permission to modify this listing');
      }

      // Phase 02: Approved listing direct edits locked for non-admins
      if (existing.status === 'approved' && !isAdmin) {
        throw new ForbiddenException({
          error: 'CANNOT_DIRECTLY_EDIT_APPROVED_LISTING',
          message: 'Direct edits to approved listings are not allowed. Please submit a change request for admin review.',
        });
      }

      const updateValues: Record<string, any> = {};
      if (dto.kind !== undefined) updateValues.kind = dto.kind;
      if (dto.category !== undefined) updateValues.category = dto.category;
      if (dto.title !== undefined) updateValues.title = dto.title;
      if (dto.description !== undefined) updateValues.description = dto.description;
      if (dto.city !== undefined) updateValues.city = dto.city;
      if (dto.neighborhood !== undefined) updateValues.neighborhood = dto.neighborhood;
      if (dto.price !== undefined) updateValues.price = String(dto.price);
      if (dto.price_unit !== undefined) updateValues.priceUnit = dto.price_unit;
      if (dto.bedrooms !== undefined) updateValues.bedrooms = dto.bedrooms;
      if (dto.bathrooms !== undefined) updateValues.bathrooms = dto.bathrooms;
      if (dto.size_sqm !== undefined) updateValues.sizeSqm = dto.size_sqm;
      if (dto.furnishing !== undefined) updateValues.furnishing = dto.furnishing;
      if (dto.amenities !== undefined) updateValues.amenities = dto.amenities;
      if (dto.min_term !== undefined) updateValues.minTerm = dto.min_term;
      if (dto.deposit !== undefined) updateValues.deposit = dto.deposit;
      if (dto.make !== undefined) updateValues.make = dto.make;
      if (dto.model !== undefined) updateValues.model = dto.model;
      if (dto.year !== undefined) updateValues.year = dto.year;
      if (dto.transmission !== undefined) updateValues.transmission = dto.transmission;
      if (dto.fuel !== undefined) updateValues.fuel = dto.fuel;
      if (dto.seats !== undefined) updateValues.seats = dto.seats;
      if (dto.condition !== undefined) updateValues.condition = dto.condition;
      if (dto.with_operator !== undefined) updateValues.withOperator = dto.with_operator;
      if (dto.instant_booking !== undefined) updateValues.instantBooking = dto.instant_booking;
      if (dto.images !== undefined) updateValues.images = dto.images;
      if (dto.contact_phone !== undefined) updateValues.contactPhone = dto.contact_phone;
      if (dto.status !== undefined) updateValues.status = dto.status;
      if (dto.available !== undefined) updateValues.available = dto.available;

      if (dto.specifications !== undefined) {
        updateValues.specifications = validateCategorySpecifications(
          dto.kind ?? existing.kind,
          dto.specifications,
        );
      }

      const [updated] = await tx
        .update(listings)
        .set(updateValues)
        .where(eq(listings.id, id))
        .returning();

      return this.serialize(updated);
    };

    return this.scopedDbService.withUserContext(ownerId, contextFn);
  }

  /**
   * Instant booking is a booking setting, not listing content: a verified, active owner
   * may switch it on any of their listings (approved ones included) with no admin review.
   */
  async setInstantBooking(
    userId: string,
    id: string,
    enabled: boolean,
    isAdmin = false,
  ): Promise<ListingResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid listing ID');
    }
    return this.scopedDbService.withUserContext(userId, async (tx: any) => {
      const [existing] = await tx.select().from(listings).where(eq(listings.id, id)).limit(1);
      if (!existing) throw new NotFoundException(`Listing with ID '${id}' not found`);
      if (!isAdmin && existing.ownerId !== userId) {
        throw new ForbiddenException('You do not have permission to change this listing');
      }
      if (enabled) {
        const [owner] = await tx
          .select({ verificationStatus: profiles.verificationStatus, accountStatus: profiles.accountStatus })
          .from(profiles)
          .where(eq(profiles.id, existing.ownerId))
          .limit(1);
        if (!canEnableInstantBooking(owner?.verificationStatus, owner?.accountStatus)) {
          throw new ForbiddenException('Only verified owners can turn on instant booking');
        }
      }
      const [updated] = await tx
        .update(listings)
        .set({ instantBooking: enabled })
        .where(eq(listings.id, id))
        .returning();
      return this.serialize(updated);
    });
  }

  async toggleAvailability(
    userId: string,
    id: string,
    available: boolean,
    isAdmin = false,
  ): Promise<ListingResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid listing ID');
    }

    const contextFn = async (tx: any) => {
      const [existing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException(`Listing with ID '${id}' not found`);
      }

      if (!isAdmin && existing.ownerId !== userId) {
        throw new ForbiddenException('You do not have permission to update availability for this listing');
      }

      if (existing.status === 'archived') {
        throw new BadRequestException('Cannot change availability of an archived listing');
      }

      const [updated] = await tx
        .update(listings)
        .set({ available })
        .where(eq(listings.id, id))
        .returning();

      return this.serialize(updated);
    };

    return this.scopedDbService.withUserContext(userId, contextFn);
  }

  async submitChangeRequest(
    userId: string,
    listingId: string,
    requestedChanges: Record<string, any>,
  ): Promise<ChangeRequestResponse> {
    if (!listingId || !UUID_REGEX.test(listingId)) {
      throw new BadRequestException('Invalid listing ID');
    }

    if (!requestedChanges || typeof requestedChanges !== 'object' || Object.keys(requestedChanges).length === 0) {
      throw new BadRequestException('requestedChanges must be a non-empty object');
    }

    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, listingId))
        .limit(1);

      if (!existing) {
        throw new NotFoundException(`Listing with ID '${listingId}' not found`);
      }

      if (existing.ownerId !== userId) {
        throw new ForbiddenException('You do not have permission to submit change requests for this listing');
      }

      if (existing.status !== 'approved') {
        throw new BadRequestException({
          error: 'LISTING_NOT_APPROVED',
          message: 'Change requests can only be submitted for approved listings. For draft or pending listings, edit directly.',
        });
      }

      // Check if a pending change request already exists
      const [pendingReq] = await tx
        .select()
        .from(listingChangeRequests)
        .where(
          and(
            eq(listingChangeRequests.listingId, listingId),
            eq(listingChangeRequests.status, 'pending'),
          ),
        )
        .limit(1);

      if (pendingReq) {
        throw new BadRequestException({
          error: 'PENDING_CHANGE_REQUEST_EXISTS',
          message: 'A change request is already pending review for this listing.',
        });
      }

      const allowedKeys = [
        'title', 'description', 'price', 'price_unit', 'priceUnit',
        'city', 'neighborhood', 'bedrooms', 'bathrooms', 'size_sqm', 'sizeSqm',
        'furnishing', 'amenities', 'min_term', 'minTerm', 'deposit',
        'make', 'model', 'year', 'transmission', 'fuel', 'seats',
        'condition', 'with_operator', 'withOperator', 'images', 'contact_phone', 'contactPhone',
        'specifications',
      ];

      const sanitizedChanges: Record<string, any> = {};
      for (const [k, v] of Object.entries(requestedChanges)) {
        if (allowedKeys.includes(k) && v !== undefined) {
          sanitizedChanges[k] = v;
        }
      }

      if (Object.keys(sanitizedChanges).length === 0) {
        throw new BadRequestException('No valid modifiable fields provided in requestedChanges');
      }

      if (sanitizedChanges.specifications) {
        sanitizedChanges.specifications = validateCategorySpecifications(
          existing.kind,
          sanitizedChanges.specifications,
        );
      }

      const [newRequest] = await tx
        .insert(listingChangeRequests)
        .values({
          listingId,
          ownerId: userId,
          status: 'pending',
          requestedChanges: sanitizedChanges,
        })
        .returning();

      await tx
        .update(listings)
        .set({ changeRequestPending: true })
        .where(eq(listings.id, listingId));

      return {
        id: newRequest.id,
        listing_id: newRequest.listingId,
        owner_id: newRequest.ownerId,
        status: newRequest.status,
        requested_changes: newRequest.requestedChanges as Record<string, any>,
        admin_feedback: newRequest.adminFeedback,
        created_at: newRequest.createdAt?.toISOString() ?? new Date().toISOString(),
      };
    });
  }

  async getPendingChangeRequests(adminId: string): Promise<ChangeRequestResponse[]> {
    return this.scopedDbService.withUserContext(adminId, async (tx: any) => {
      const rows = await tx
        .select({
          id: listingChangeRequests.id,
          listingId: listingChangeRequests.listingId,
          ownerId: listingChangeRequests.ownerId,
          status: listingChangeRequests.status,
          requestedChanges: listingChangeRequests.requestedChanges,
          adminFeedback: listingChangeRequests.adminFeedback,
          createdAt: listingChangeRequests.createdAt,
          listingTitle: listings.title,
          listingKind: listings.kind,
          listingCategory: listings.category,
          listingPrice: listings.price,
          listingPriceUnit: listings.priceUnit,
          listingCity: listings.city,
          listingNeighborhood: listings.neighborhood,
          listingImages: listings.images,
          ownerFullName: profiles.fullName,
          ownerEmail: profiles.email,
        })
        .from(listingChangeRequests)
        .innerJoin(listings, eq(listingChangeRequests.listingId, listings.id))
        .leftJoin(profiles, eq(listingChangeRequests.ownerId, profiles.id))
        .where(eq(listingChangeRequests.status, 'pending'))
        .orderBy(desc(listingChangeRequests.createdAt));

      return rows.map((r: any) => ({
        id: r.id,
        listing_id: r.listingId,
        owner_id: r.ownerId,
        status: r.status,
        requested_changes: r.requestedChanges as Record<string, any>,
        admin_feedback: r.adminFeedback,
        created_at: r.createdAt?.toISOString() ?? new Date().toISOString(),
        listing_title: r.listingTitle,
        listing_kind: r.listingKind,
        listing_category: r.listingCategory,
        listing_price: Number(r.listingPrice),
        listing_price_unit: r.listingPriceUnit,
        listing_city: r.listingCity,
        listing_neighborhood: r.listingNeighborhood,
        listing_images: r.listingImages ?? [],
        owner_name: r.ownerFullName,
        owner_email: r.ownerEmail,
      }));
    });
  }

  async getListingChangeRequests(
    userId: string,
    listingId: string,
    isAdmin = false,
  ): Promise<ChangeRequestResponse[]> {
    if (!listingId || !UUID_REGEX.test(listingId)) {
      throw new BadRequestException('Invalid listing ID');
    }

    const contextFn = async (tx: any) => {
      const [listing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, listingId))
        .limit(1);

      if (!listing) {
        throw new NotFoundException(`Listing with ID '${listingId}' not found`);
      }

      if (!isAdmin && listing.ownerId !== userId) {
        throw new ForbiddenException('You do not have permission to view change requests for this listing');
      }

      const rows = await tx
        .select()
        .from(listingChangeRequests)
        .where(eq(listingChangeRequests.listingId, listingId))
        .orderBy(desc(listingChangeRequests.createdAt));

      return rows.map((r: typeof listingChangeRequests.$inferSelect) => ({
        id: r.id,
        listing_id: r.listingId,
        owner_id: r.ownerId,
        status: r.status,
        requested_changes: r.requestedChanges as Record<string, any>,
        admin_feedback: r.adminFeedback,
        reviewed_by: r.reviewedBy,
        reviewed_at: r.reviewedAt?.toISOString(),
        created_at: r.createdAt?.toISOString() ?? new Date().toISOString(),
      }));
    };

    return this.scopedDbService.withUserContext(userId, contextFn);
  }

  async reviewChangeRequest(
    adminId: string,
    requestId: string,
    action: 'approve' | 'reject',
    feedback?: string,
  ): Promise<{ success: boolean; message: string; action: string; listingId: string }> {
    if (!requestId || !UUID_REGEX.test(requestId)) {
      throw new BadRequestException('Invalid change request ID');
    }

    return this.scopedDbService.withUserContext(adminId, async (tx: any) => {
      const [request] = await tx
        .select()
        .from(listingChangeRequests)
        .where(eq(listingChangeRequests.id, requestId))
        .limit(1);

      if (!request) {
        throw new NotFoundException(`Change request with ID '${requestId}' not found`);
      }

      if (request.status !== 'pending') {
        throw new BadRequestException(`Change request has already been ${request.status}`);
      }

      const [listing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, request.listingId))
        .limit(1);

      if (!listing) {
        throw new NotFoundException('Associated listing not found');
      }

      const now = new Date();
      await tx
        .update(listingChangeRequests)
        .set({
          status: action === 'approve' ? 'approved' : 'rejected',
          reviewedBy: adminId,
          reviewedAt: now,
          adminFeedback: feedback ?? null,
          updatedAt: now,
        })
        .where(eq(listingChangeRequests.id, requestId));

      if (action === 'approve') {
        const changes = request.requestedChanges as Record<string, any>;
        const updateValues: Record<string, any> = {
          changeRequestPending: false,
        };

        if (changes.title !== undefined) updateValues.title = changes.title;
        if (changes.description !== undefined) updateValues.description = changes.description;
        if (changes.city !== undefined) updateValues.city = changes.city;
        if (changes.neighborhood !== undefined) updateValues.neighborhood = changes.neighborhood;
        if (changes.price !== undefined) updateValues.price = String(changes.price);
        if (changes.price_unit !== undefined) updateValues.priceUnit = changes.price_unit;
        if (changes.priceUnit !== undefined) updateValues.priceUnit = changes.priceUnit;
        if (changes.bedrooms !== undefined) updateValues.bedrooms = changes.bedrooms;
        if (changes.bathrooms !== undefined) updateValues.bathrooms = changes.bathrooms;
        if (changes.size_sqm !== undefined) updateValues.sizeSqm = changes.size_sqm;
        if (changes.sizeSqm !== undefined) updateValues.sizeSqm = changes.sizeSqm;
        if (changes.furnishing !== undefined) updateValues.furnishing = changes.furnishing;
        if (changes.amenities !== undefined) updateValues.amenities = changes.amenities;
        if (changes.min_term !== undefined) updateValues.minTerm = changes.min_term;
        if (changes.minTerm !== undefined) updateValues.minTerm = changes.minTerm;
        if (changes.deposit !== undefined) updateValues.deposit = changes.deposit;
        if (changes.make !== undefined) updateValues.make = changes.make;
        if (changes.model !== undefined) updateValues.model = changes.model;
        if (changes.year !== undefined) updateValues.year = changes.year;
        if (changes.transmission !== undefined) updateValues.transmission = changes.transmission;
        if (changes.fuel !== undefined) updateValues.fuel = changes.fuel;
        if (changes.seats !== undefined) updateValues.seats = changes.seats;
        if (changes.condition !== undefined) updateValues.condition = changes.condition;
        if (changes.with_operator !== undefined) updateValues.withOperator = changes.with_operator;
        if (changes.withOperator !== undefined) updateValues.withOperator = changes.withOperator;
        if (changes.images !== undefined) updateValues.images = changes.images;
        if (changes.contact_phone !== undefined) updateValues.contactPhone = changes.contact_phone;
        if (changes.contactPhone !== undefined) updateValues.contactPhone = changes.contactPhone;
        if (changes.specifications !== undefined) updateValues.specifications = changes.specifications;

        await tx
          .update(listings)
          .set(updateValues)
          .where(eq(listings.id, request.listingId));
      } else {
        await tx
          .update(listings)
          .set({ changeRequestPending: false })
          .where(eq(listings.id, request.listingId));
      }

      return {
        success: true,
        message: `Change request successfully ${action === 'approve' ? 'approved and applied' : 'rejected'}`,
        action,
        listingId: request.listingId,
      };
    });
  }

  async moderateListing(
    adminId: string,
    id: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string,
  ): Promise<ListingResponse> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid listing ID');
    }

    return this.scopedDbService.withUserContext(adminId, async (tx: any) => {
      const [existing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException(`Listing with ID '${id}' not found`);
      }

      const updateValues: Record<string, any> = {
        status,
        rejectionReason: status === 'rejected' ? (rejectionReason ?? 'Listing rejected by administrator') : null,
        available: status === 'approved',
      };

      const [updated] = await tx
        .update(listings)
        .set(updateValues)
        .where(eq(listings.id, id))
        .returning();

      return this.serialize(updated);
    });
  }

  async deleteListing(
    ownerId: string,
    id: string,
    isAdmin = false,
  ): Promise<{ success: boolean; message: string }> {
    if (!id || !UUID_REGEX.test(id)) {
      throw new BadRequestException('Invalid listing ID');
    }

    const contextFn = async (tx: any) => {
      const [existing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, id))
        .limit(1);

      if (!existing) {
        throw new NotFoundException(`Listing with ID '${id}' not found`);
      }

      if (!isAdmin && existing.ownerId !== ownerId) {
        throw new ForbiddenException('You do not have permission to delete this listing');
      }

      // Safe Archival check: Cannot archive listing with active or upcoming bookings
      const todayStr = new Date().toISOString().split('T')[0];
      const activeBookings = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.listingId, id),
            or(eq(bookings.status, 'pending'), eq(bookings.status, 'approved'))!,
            gte(bookings.endDate, todayStr),
          ),
        )
        .limit(1);

      if (activeBookings && activeBookings.length > 0) {
        throw new BadRequestException({
          error: 'LISTING_HAS_ACTIVE_BOOKINGS',
          message: 'Cannot archive listing with active or upcoming bookings.',
        });
      }

      await tx
        .update(listings)
        .set({ status: 'archived', available: false })
        .where(eq(listings.id, id));

      return { success: true, message: 'Listing successfully archived' };
    };

    return this.scopedDbService.withUserContext(ownerId, contextFn);
  }
}
