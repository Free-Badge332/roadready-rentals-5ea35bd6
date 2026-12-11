import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { desc, eq, and, ne, inArray, gte, lte, lt, sql, or } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import {
  bookings,
  listings,
  payments,
  bookingMessages,
  profiles,
  notifications,
  faydaIdentities,
  handoverRecords,
  payoutRecords,
} from '../database/schema/index.js';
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
import {
  hashPasscode,
  encryptSensitiveData,
  decryptSensitiveData,
  constantTimeCompare,
} from '../common/crypto/encryption.util.js';
import {
  PENDING_REQUEST_STATUSES,
  RESERVED_STATUSES,
  findRequestConflict,
  findApprovalConflict,
} from './booking-conflicts.js';
import { initialBookingState } from './instant-booking.js';

export interface BookingResponse {
  id: string;
  listing_id: string;
  renter_id: string;
  owner_id: string | null;
  start_date: string;
  end_date: string;
  units: number;
  total: number;
  base_amount: number;
  service_fee: number;
  deposit_amount: number;
  total_amount: number;
  duration_units: number;
  duration_unit: string;
  message: string;
  phone: string;
  renter_name: string;
  status: string;
  created_at: string;
  accepted_at: string | null;
  payment_deadline_at: string | null;
  payment_submitted_at: string | null;
  payment_verified_at: string | null;
  confirmed_at: string | null;
  admin_review_status: string;
  admin_rejection_reason: string | null;
  owner_decline_reason: string | null;
  owner_note: string;
  kind: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  return_confirmed_at?: string | null;
  dispute_period_ends_at?: string | null;
  dispute_status?: string;
  dispute_reason?: string | null;
  payout_status?: string;
  deposit_status?: string;
  passcode_available?: boolean;
  listing?: {
    title: string;
    images: string[];
    city: string;
    price: number;
    price_unit: string;
  };
  payment?: {
    status: string;
    method: string;
    reference: string;
    proof_url?: string | null;
  };
  renter_fayda_verified?: boolean;
}

export interface OwnerBookingResponse {
  id: string;
  listing_id: string;
  listing_title: string;
  listing_image: string | null;
  start_date: string;
  end_date: string;
  duration_units: number;
  duration_unit: string;
  base_amount: number;
  deposit_amount: number;
  renter_display_name: string;
  renter_fayda_verified: boolean;
  renter_fayda_assurance_level: string;
  renter_note: string;
  status: string;
  created_at: string;
  accepted_at: string | null;
  payment_deadline_at: string | null;
  confirmed_at: string | null;
  owner_decline_reason: string | null;
  owner_note: string;
  check_in_at?: string | null;
  check_out_at?: string | null;
  return_confirmed_at?: string | null;
  dispute_period_ends_at?: string | null;
  dispute_status?: string;
  payout_status?: string;
}

export interface BookingMessageResponse {
  id: string;
  booking_id: string;
  sender_id: string;
  sender_role: string;
  message: string;
  has_masked_pii: boolean;
  created_at: string;
}

export interface UnavailableDateRange {
  startDate: string;
  endDate: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Regex filters for Ethiopian phones and generic email addresses
const ETHIOPIAN_PHONE_REGEX = /(?:\+?251|0)?[ -]?[79](?:[ -]?\d){8}\b/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export function maskContactInfo(text: string): { maskedText: string; hasMasked: boolean } {
  if (!text) return { maskedText: '', hasMasked: false };
  let hasMasked = false;

  let masked = text.replace(EMAIL_REGEX, () => {
    hasMasked = true;
    return '[email protected by FaydaRent]';
  });

  masked = masked.replace(ETHIOPIAN_PHONE_REGEX, () => {
    hasMasked = true;
    return '[phone protected by FaydaRent]';
  });

  return { maskedText: masked, hasMasked };
}

export function sanitizeRenterDisplayName(fullName: string | null | undefined): string {
  if (!fullName || !fullName.trim()) return 'Verified Renter';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

@Injectable()
export class BookingsService {
  private readonly encryptionKey: string;
  private readonly disputeWindowHours: number;

  constructor(
    private readonly scopedDbService: ScopedDatabaseService,
    private readonly configService?: ConfigService,
  ) {
    this.encryptionKey =
      this.configService?.get<string>('DATA_ENCRYPTION_KEY') ??
      'faydarent-development-encryption-key-32b';
    this.disputeWindowHours = Number(
      this.configService?.get<number>('DISPUTE_WINDOW_HOURS') ?? 24,
    );
  }

  /**
   * Safe notification dispatcher using administrative connection.
   * RLS restricts standard authenticated users from inserting notifications across user boundaries.
   */
  private async sendNotification(
    userId: string,
    title: string,
    body: string,
    link = '/renter?tab=bookings',
  ): Promise<void> {
    try {
      await this.scopedDbService.getRawDb().insert(notifications).values({
        userId,
        title,
        body,
        link,
      });
    } catch (err) {
      console.warn(`[BookingsService] Notice: could not record notification for user ${userId}:`, err);
    }
  }

  private serialize(row: typeof bookings.$inferSelect, extra?: Partial<BookingResponse>): BookingResponse {
    return {
      id: row.id,
      listing_id: row.listingId,
      renter_id: row.renterId,
      owner_id: row.ownerId,
      start_date: row.startDate,
      end_date: row.endDate,
      units: row.units,
      total: Number(row.total),
      base_amount: Number(row.baseAmount ?? row.total ?? 0),
      service_fee: Number(row.serviceFee ?? 0),
      deposit_amount: Number(row.depositAmount ?? 0),
      total_amount: Number(row.totalAmount ?? row.total ?? 0),
      duration_units: row.durationUnits ?? row.units ?? 1,
      duration_unit: row.durationUnit ?? 'day',
      message: row.message,
      phone: row.phone,
      renter_name: row.renterName,
      status: row.status,
      created_at: row.createdAt?.toISOString() ?? new Date().toISOString(),
      accepted_at: row.acceptedAt?.toISOString() ?? null,
      payment_deadline_at: row.paymentDeadlineAt?.toISOString() ?? null,
      payment_submitted_at: row.paymentSubmittedAt?.toISOString() ?? null,
      payment_verified_at: row.paymentVerifiedAt?.toISOString() ?? null,
      confirmed_at: row.confirmedAt?.toISOString() ?? null,
      admin_review_status: row.adminReviewStatus ?? 'pending',
      admin_rejection_reason: row.adminRejectionReason ?? null,
      owner_decline_reason: row.ownerDeclineReason ?? null,
      owner_note: row.ownerNote,
      kind: row.kind,
      check_in_at: row.checkInAt?.toISOString() ?? null,
      check_out_at: row.checkOutAt?.toISOString() ?? null,
      return_confirmed_at: row.returnConfirmedAt?.toISOString() ?? null,
      dispute_period_ends_at: row.disputePeriodEndsAt?.toISOString() ?? null,
      dispute_status: row.disputeStatus ?? 'none',
      dispute_reason: row.disputeReason ?? null,
      payout_status: row.payoutStatus ?? 'not_eligible',
      deposit_status: row.depositStatus ?? 'none',
      passcode_available: !!row.checkInPasscodeEncrypted,
      ...extra,
    };
  }

  /**
   * Creates a rental request. Status is initialized to pending_admin_review.
   * Owner is NOT notified at this stage.
   */
  async createBooking(userId: string, dto: CreateBookingDto): Promise<BookingResponse> {
    const listingId = dto.listingId ?? dto.listing_id;
    const startDate = dto.startDate ?? dto.start_date;
    const endDate = dto.endDate ?? dto.end_date;
    const renterName = dto.renterName ?? dto.renter_name;

    if (!listingId || !startDate || !endDate) {
      throw new BadRequestException('listingId, startDate, and endDate are required');
    }

    if (!DATE_REGEX.test(startDate) || !DATE_REGEX.test(endDate)) {
      throw new BadRequestException('Dates must be in YYYY-MM-DD format');
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (startDate < todayStr) {
      throw new BadRequestException('Start date cannot be in the past');
    }

    if (endDate < startDate) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }

    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const [listing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, listingId))
        .limit(1);

      if (!listing) {
        throw new NotFoundException(`Listing with ID '${listingId}' not found`);
      }

      if (listing.ownerId === userId) {
        throw new BadRequestException('You cannot book your own listing');
      }

      if (
        listing.status === 'archived' ||
        listing.available === false ||
        (listing.status && listing.status !== 'approved')
      ) {
        throw new BadRequestException({
          error: 'LISTING_NOT_AVAILABLE',
          message: 'This listing is not available for rental requests.',
        });
      }

      // Block duplicates and overlaps, including requests still pending review
      const overlapping = await tx
        .select({
          id: bookings.id,
          renterId: bookings.renterId,
          status: bookings.status,
          startDate: bookings.startDate,
          endDate: bookings.endDate,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.listingId, listingId),
            inArray(bookings.status, [...PENDING_REQUEST_STATUSES, ...RESERVED_STATUSES]),
            lte(bookings.startDate, endDate),
            gte(bookings.endDate, startDate),
          ),
        )
        .limit(50);
      const conflict = findRequestConflict(overlapping as any, userId, startDate, endDate);
      if (conflict) {
        throw new ConflictException(conflict);
      }

      // Authoritative pricing calculation
      let durationUnits = 1;
      const priceUnit = listing.priceUnit || (listing.kind === 'property' ? 'month' : 'day');

      if (priceUnit === 'day') {
        const startMs = Date.parse(startDate);
        const endMs = Date.parse(endDate);
        if (isNaN(startMs) || isNaN(endMs)) {
          throw new BadRequestException('Invalid date values');
        }
        durationUnits = Math.round((endMs - startMs) / 86400000) + 1;
        if (durationUnits < 1) {
          throw new BadRequestException('Duration must be at least 1 day');
        }
      } else if (priceUnit === 'month') {
        const reqMonths = dto.units && dto.units > 0 ? dto.units : 1;
        const minTerm = listing.minTerm && listing.minTerm > 0 ? listing.minTerm : 1;
        durationUnits = Math.max(reqMonths, minTerm);
      } else {
        durationUnits = dto.units && dto.units > 0 ? dto.units : 1;
      }

      const baseAmount = Number(listing.price) * durationUnits;
      const feePercent = Number(
        this.configService?.get<number>('RENTER_SERVICE_FEE_PERCENT') ?? 5,
      );
      const serviceFee =
        feePercent > 0
          ? Math.round(baseAmount * (feePercent / 100) * 100) / 100
          : 0;

      let depositAmount = 0;
      if (listing.deposit) {
        const cleanDeposit = String(listing.deposit).replace(/[^0-9.]/g, '');
        const parsed = parseFloat(cleanDeposit);
        if (!isNaN(parsed) && parsed > 0) {
          depositAmount = parsed;
        }
      }

      const totalAmount = baseAmount + serviceFee + depositAmount;

      // Instant booking: only when the owner enabled it AND the owner's identity is verified right now.
      const [ownerProfile] = listing.ownerId
        ? await tx
            .select({ verificationStatus: profiles.verificationStatus, accountStatus: profiles.accountStatus })
            .from(profiles)
            .where(eq(profiles.id, listing.ownerId))
            .limit(1)
        : [];
      const initial = initialBookingState({
        instantEnabled: Boolean(listing.instantBooking),
        ownerVerificationStatus: ownerProfile?.verificationStatus,
        ownerAccountStatus: ownerProfile?.accountStatus,
      });

      const [newBooking] = await tx
        .insert(bookings)
        .values({
          listingId,
          renterId: userId,
          ownerId: listing.ownerId,
          startDate,
          endDate,
          units: durationUnits,
          total: String(totalAmount),
          baseAmount: String(baseAmount),
          serviceFee: String(serviceFee),
          depositAmount: String(depositAmount),
          totalAmount: String(totalAmount),
          durationUnits,
          durationUnit: priceUnit,
          message: dto.message ?? '',
          phone: dto.phone ?? '',
          renterName: renterName ?? '',
          status: initial.status,
          adminReviewStatus: initial.adminReviewStatus,
          kind: 'rental',
        })
        .returning();

      return this.serialize(newBooking);
    });
  }

  /**
   * Admin reviews the rental request.
   * If approved: moves to pending_owner_approval and notifies owner.
   * If rejected: moves to rejected_by_admin and notifies renter.
   */
  async adminReview(
    adminId: string,
    bookingId: string,
    dto: AdminReviewBookingDto,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const rejectionReason = dto.rejectionReason ?? dto.rejection_reason;
    if (dto.action === 'reject' && !rejectionReason) {
      throw new BadRequestException('Rejection reason is required when rejecting a request');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.status !== 'pending_admin_review' && booking.status !== 'pending') {
      throw new BadRequestException(
        `Booking is not in admin review state (current status: '${booking.status}')`,
      );
    }

    const now = new Date();

    if (dto.action === 'approve') {
      // Check date conflicts again before forwarding to owner (incl. other approved requests)
      const overlapping = await db
        .select({
          id: bookings.id,
          renterId: bookings.renterId,
          status: bookings.status,
          startDate: bookings.startDate,
          endDate: bookings.endDate,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.listingId, booking.listingId),
            ne(bookings.id, bookingId),
            lte(bookings.startDate, booking.endDate),
            gte(bookings.endDate, booking.startDate),
          ),
        )
        .limit(50);
      const conflict = findApprovalConflict(overlapping as any, bookingId, booking.startDate, booking.endDate);
      if (conflict) {
        throw new ConflictException(conflict);
      }

      const [updated] = await db
        .update(bookings)
        .set({
          status: 'pending_owner_approval',
          adminReviewStatus: 'approved',
          adminReviewedBy: adminId,
          adminReviewedAt: now,
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      // Notify owner that a request is ready for review
      if (booking.ownerId) {
        await this.sendNotification(
          booking.ownerId,
          'New Rental Request Available',
          `A verified renter requested to rent your listing from ${booking.startDate} to ${booking.endDate}.`,
          '/owner?tab=bookings',
        );
      }

      // Notify renter that admin approved and owner has been notified
      await this.sendNotification(
        booking.renterId,
        'Rental Request Forwarded to Owner',
        'FaydaRent administration approved your request. Waiting for owner confirmation.',
        '/renter?tab=bookings',
      );

      return this.serialize(updated);
    } else {
      // Reject
      const [updated] = await db
        .update(bookings)
        .set({
          status: 'rejected_by_admin',
          adminReviewStatus: 'rejected',
          adminReviewedBy: adminId,
          adminReviewedAt: now,
          adminRejectionReason: rejectionReason,
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      // Notify renter
      await this.sendNotification(
        booking.renterId,
        'Rental Request Declined by Platform',
        `Your request was not approved by administration: ${rejectionReason}`,
        '/renter?tab=bookings',
      );

      return this.serialize(updated);
    }
  }

  /**
   * Owner accepts or declines request forwarded by admin.
   * If accepted: sets status to accepted_awaiting_payment and opens 24h payment window.
   */
  async ownerDecision(
    ownerId: string,
    bookingId: string,
    dto: OwnerDecisionBookingDto,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const declineReason = dto.declineReason ?? dto.decline_reason;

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
        throw new ForbiddenException('Only the listing owner can decide on this booking');
      }

      if (booking.status !== 'pending_owner_approval' && booking.status !== 'pending') {
        throw new BadRequestException(
          `Cannot respond to booking with current status '${booking.status}'`,
        );
      }

      const now = new Date();

      if (dto.action === 'accept') {
        // Lock parent listing
        await tx.execute(
          sql`SELECT id FROM listings WHERE id = ${booking.listingId} FOR UPDATE`,
        );

        // Check for genuine date conflict
        const conflicting = await tx
          .select({
            id: bookings.id,
            startDate: bookings.startDate,
            endDate: bookings.endDate,
          })
          .from(bookings)
          .where(
            and(
              eq(bookings.listingId, booking.listingId),
              ne(bookings.id, bookingId),
              inArray(bookings.status, [
                'accepted',
                'accepted_awaiting_payment',
                'payment_submitted',
                'confirmed',
                'active',
              ]),
              lte(bookings.startDate, booking.endDate),
              gte(bookings.endDate, booking.startDate),
            ),
          )
          .limit(1);

        if (conflicting.length > 0) {
          throw new ConflictException({
            error: 'BOOKING_DATE_CONFLICT',
            message: `Cannot accept: Listing is reserved from ${conflicting[0].startDate} to ${conflicting[0].endDate}.`,
          });
        }

        const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'accepted_awaiting_payment',
            acceptedAt: now,
            paymentDeadlineAt: deadline,
            ownerRespondedAt: now,
            ...(declineReason ? { ownerNote: declineReason } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        // Notify renter to pay within 24h
        await this.sendNotification(
          booking.renterId,
          'Owner Accepted Your Request! Payment Required',
          'The owner accepted your rental request. Please complete payment within 24 hours to secure your booking.',
          '/renter?tab=bookings',
        );

        return this.serialize(updated);
      } else {
        // Decline
        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'declined_by_owner',
            ownerRespondedAt: now,
            ownerDeclineReason: declineReason ?? null,
            ...(declineReason ? { ownerNote: declineReason } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        await this.sendNotification(
          booking.renterId,
          'Rental Request Declined by Owner',
          declineReason
            ? `The owner was unable to accept your request: ${declineReason}`
            : 'The owner was unable to accept your rental request for the requested dates.',
          '/renter?tab=bookings',
        );

        return this.serialize(updated);
      }
    });
  }

  /**
   * Renter submits payment transaction reference.
   * Status moves to payment_submitted.
   */
  async submitPayment(
    renterId: string,
    bookingId: string,
    dto: SubmitPaymentDto,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const reference = dto.reference ?? dto.tx_ref ?? '';
    const proofUrl = dto.proofUrl ?? dto.proof_url;

    return this.scopedDbService.withUserContext(renterId, async (tx) => {
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .limit(1);

      if (!booking) {
        throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
      }

      if (booking.renterId !== renterId) {
        throw new ForbiddenException('Only the renter can submit payment for this booking');
      }

      if (
        booking.status !== 'accepted_awaiting_payment' &&
        booking.status !== 'accepted' &&
        booking.status !== 'payment_rejected'
      ) {
        throw new BadRequestException(
          `Cannot submit payment for booking with status '${booking.status}'`,
        );
      }

      // Check 24-hour expiration
      const now = new Date();
      if (booking.paymentDeadlineAt && booking.paymentDeadlineAt < now) {
        await tx
          .update(bookings)
          .set({
            status: 'cancelled',
            ownerNote: 'Reservation expired: payment was not completed within 24 hours',
          })
          .where(eq(bookings.id, bookingId));

        throw new BadRequestException('Payment deadline has expired. This reservation is cancelled.');
      }

      const baseAmount = Number(booking.baseAmount ?? booking.total ?? 0);
      const commissionRate = 0.05; // 5% platform commission
      const commissionAmount = Math.round(baseAmount * commissionRate * 100) / 100;
      const ownerPayout = baseAmount; // Owner receives base rent

      // Upsert payment record
      const existingPayment = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(eq(payments.bookingId, bookingId))
        .limit(1);

      if (existingPayment.length > 0) {
        await tx
          .update(payments)
          .set({
            status: 'submitted',
            method: dto.method,
            reference,
            proofOfPaymentUrl: proofUrl ?? null,
            platformCommissionAmount: String(commissionAmount),
            ownerPayoutAmount: String(ownerPayout),
          })
          .where(eq(payments.id, existingPayment[0].id));
      } else {
        await tx.insert(payments).values({
          bookingId,
          ownerId: booking.ownerId!,
          renterId,
          amount: booking.totalAmount ?? booking.total,
          commissionRate: String(commissionRate),
          commissionAmount: String(commissionAmount),
          platformCommissionAmount: String(commissionAmount),
          ownerPayoutAmount: String(ownerPayout),
          method: dto.method,
          reference,
          proofOfPaymentUrl: proofUrl ?? null,
          status: 'submitted',
        });
      }

      const [updated] = await tx
        .update(bookings)
        .set({
          status: 'payment_submitted',
          paymentSubmittedAt: now,
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      return this.serialize(updated);
    });
  }

  /**
   * Admin verifies submitted payment.
   * If verified: booking confirmed, temporary chat unlocked.
   * If rejected: booking marked payment_rejected for renter re-submission.
   */
  async verifyPayment(
    adminId: string,
    bookingId: string,
    dto: VerifyPaymentDto,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.status !== 'payment_submitted') {
      throw new BadRequestException(
        `Booking is not awaiting payment verification (status: '${booking.status}')`,
      );
    }

    const now = new Date();

    if (dto.action === 'verify') {
      // 1. Generate secure 6-digit Check-in Passcode
      const rawPasscode = String(Math.floor(100000 + Math.random() * 900000));
      const passcodeHash = hashPasscode(rawPasscode, bookingId);
      const passcodeEncrypted = encryptSensitiveData(rawPasscode, this.encryptionKey);
      const passcodeExpiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // 14 days valid

      // 2. Update payment status
      await db
        .update(payments)
        .set({
          status: 'verified',
          verifiedBy: adminId,
          verifiedAt: now,
          adminNotes: dto.notes ?? null,
        })
        .where(eq(payments.bookingId, bookingId));

      // 3. Confirm booking and store secure passcode
      const [updated] = await db
        .update(bookings)
        .set({
          status: 'confirmed',
          confirmedAt: now,
          paymentVerifiedAt: now,
          paymentVerifiedBy: adminId,
          checkInPasscodeHash: passcodeHash,
          checkInPasscodeEncrypted: passcodeEncrypted,
          passcodeAttempts: 0,
          passcodeExpiresAt,
          payoutStatus: 'not_eligible',
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      // 4. Initialize Owner Payout Record in escrow/platform custody
      if (booking.ownerId) {
        await db
          .insert(payoutRecords)
          .values({
            bookingId,
            ownerId: booking.ownerId,
            amount: booking.baseAmount ?? booking.total,
            currency: 'ETB',
            status: 'not_eligible',
            payoutMethod: 'bank_transfer',
          })
          .onConflictDoNothing();
      }

      // Notify Renter
      await this.sendNotification(
        booking.renterId,
        'Payment Verified! Booking Confirmed',
        'Your payment was verified by FaydaRent administration. In-app chat is active and your Check-in Passcode is ready in your dashboard.',
        '/renter?tab=bookings',
      );

      // Notify Owner
      if (booking.ownerId) {
        await this.sendNotification(
          booking.ownerId,
          'Payment Verified! Booking Confirmed',
          'Payment has been collected by FaydaRent. In-app communication with the renter is now open.',
          '/owner?tab=bookings',
        );
      }

      return this.serialize(updated);
    } else {
      // Reject payment
      await db
        .update(payments)
        .set({
          status: 'rejected',
          adminNotes: dto.notes ?? 'Payment could not be verified',
        })
        .where(eq(payments.bookingId, bookingId));

      const [updated] = await db
        .update(bookings)
        .set({
          status: 'payment_rejected',
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      await this.sendNotification(
        booking.renterId,
        'Payment Verification Failed',
        dto.notes
          ? `Your payment reference could not be verified: ${dto.notes}. Please review and resubmit.`
          : 'Payment verification failed. Please check your transaction details and resubmit.',
        '/renter?tab=bookings',
      );

      return this.serialize(updated);
    }
  }

  /**
   * Fetches unavailable reserved date ranges for calendar picker.
   */
  async getListingUnavailableDates(listingId: string): Promise<UnavailableDateRange[]> {
    if (!listingId || !UUID_REGEX.test(listingId)) {
      throw new BadRequestException('Invalid listing ID format');
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const db = this.scopedDbService.getRawDb();

    // Lazy cleanup of expired 24-hour accepted reservations
    const now = new Date();
    await db
      .update(bookings)
      .set({
        status: 'cancelled',
        ownerNote: 'Reservation expired: payment not completed within 24 hours',
      })
      .where(
        and(
          eq(bookings.listingId, listingId),
          inArray(bookings.status, ['accepted', 'accepted_awaiting_payment']),
          lt(bookings.paymentDeadlineAt, now),
        ),
      );

    const reserved = await db
      .select({ startDate: bookings.startDate, endDate: bookings.endDate })
      .from(bookings)
      .where(
        and(
          eq(bookings.listingId, listingId),
          inArray(bookings.status, [
            'accepted',
            'accepted_awaiting_payment',
            'payment_submitted',
            'confirmed',
            'approved',
            'active',
          ]),
          gte(bookings.endDate, todayStr),
        ),
      );

    return reserved.map((r) => ({ startDate: r.startDate, endDate: r.endDate }));
  }

  /**
   * Returns bookings for the renter. Includes listing info and payment status.
   */
  async getRenterBookings(userId: string): Promise<BookingResponse[]> {
    return this.scopedDbService.withUserContext(userId, async (tx) => {
      // Lazy cleanup of user's expired reservations
      const now = new Date();
      await tx
        .update(bookings)
        .set({
          status: 'cancelled',
          ownerNote: 'Reservation expired: payment not completed within 24 hours',
        })
        .where(
          and(
            eq(bookings.renterId, userId),
            inArray(bookings.status, ['accepted', 'accepted_awaiting_payment']),
            lt(bookings.paymentDeadlineAt, now),
          ),
        );

      const rows = await tx
        .select({
          booking: bookings,
          listing: {
            title: listings.title,
            images: listings.images,
            city: listings.city,
            price: listings.price,
            priceUnit: listings.priceUnit,
          },
          payment: {
            status: payments.status,
            method: payments.method,
            reference: payments.reference,
            proofUrl: payments.proofOfPaymentUrl,
          },
        })
        .from(bookings)
        .leftJoin(listings, eq(bookings.listingId, listings.id))
        .leftJoin(payments, eq(bookings.id, payments.bookingId))
        .where(eq(bookings.renterId, userId))
        .orderBy(desc(bookings.createdAt));

      return rows.map((r) =>
        this.serialize(r.booking, {
          listing: r.listing
            ? {
                title: r.listing.title,
                images: r.listing.images ?? [],
                city: r.listing.city ?? '',
                price: Number(r.listing.price),
                price_unit: r.listing.priceUnit ?? 'day',
              }
            : undefined,
          payment: r.payment
            ? {
                status: r.payment.status ?? 'unpaid',
                method: r.payment.method ?? 'chapa',
                reference: r.payment.reference ?? '',
                proof_url: r.payment.proofUrl,
              }
            : undefined,
        }),
      );
    });
  }

  /**
   * STRICT PRIVACY PROJECTION:
   * Returns owner bookings excluding pending_admin_review and rejected_by_admin.
   * Masks renter phone, email, and identity. Displays sanitized display name and Fayda badge.
   */
  async getOwnerBookings(ownerId: string): Promise<OwnerBookingResponse[]> {
    return this.scopedDbService.withUserContext(ownerId, async (tx) => {
      // Lazy cleanup of expired reservations for owner's listings
      const now = new Date();
      await tx
        .update(bookings)
        .set({
          status: 'cancelled',
          ownerNote: 'Reservation expired: payment not completed within 24 hours',
        })
        .where(
          and(
            eq(bookings.ownerId, ownerId),
            inArray(bookings.status, ['accepted', 'accepted_awaiting_payment']),
            lt(bookings.paymentDeadlineAt, now),
          ),
        );

      // Exclude requests under admin review or rejected by admin.
      // Strict whitelist: Owner can ONLY see requests once platform administration has approved them!
      const rows = await tx
        .select({
          booking: bookings,
          listingTitle: listings.title,
          listingImages: listings.images,
          renterFullName: profiles.fullName,
          renterVerified: profiles.verified,
          faydaLegalName: faydaIdentities.faydaLegalName,
          faydaStatus: faydaIdentities.status,
        })
        .from(bookings)
        .innerJoin(listings, eq(bookings.listingId, listings.id))
        .leftJoin(profiles, eq(bookings.renterId, profiles.id))
        .leftJoin(faydaIdentities, eq(bookings.renterId, faydaIdentities.profileId))
        .where(
          and(
            eq(bookings.ownerId, ownerId),
            inArray(bookings.status, [
              'pending_owner_approval',
              'accepted_awaiting_payment',
              'payment_submitted',
              'payment_rejected',
              'confirmed',
              'active',
              'completed',
              'declined_by_owner',
              'disputed',
            ]),
          ),
        )
        .orderBy(desc(bookings.createdAt));

      return rows.map((r) => {
        const maskedNote = maskContactInfo(r.booking.message).maskedText;
        const displayName = sanitizeRenterDisplayName(
          r.faydaLegalName || r.renterFullName || r.booking.renterName,
        );

        return {
          id: r.booking.id,
          listing_id: r.booking.listingId,
          listing_title: r.listingTitle,
          listing_image: r.listingImages?.[0] ?? null,
          start_date: r.booking.startDate,
          end_date: r.booking.endDate,
          duration_units: r.booking.durationUnits ?? r.booking.units ?? 1,
          duration_unit: r.booking.durationUnit ?? 'day',
          base_amount: Number(r.booking.baseAmount ?? r.booking.total ?? 0),
          deposit_amount: Number(r.booking.depositAmount ?? 0),
          renter_display_name: displayName,
          renter_fayda_verified: Boolean(r.renterVerified || r.faydaStatus === 'verified'),
          renter_fayda_assurance_level: 'substantial',
          renter_note: maskedNote,
          status: r.booking.status,
          created_at: r.booking.createdAt?.toISOString() ?? new Date().toISOString(),
          accepted_at: r.booking.acceptedAt?.toISOString() ?? null,
          payment_deadline_at: r.booking.paymentDeadlineAt?.toISOString() ?? null,
          confirmed_at: r.booking.confirmedAt?.toISOString() ?? null,
          check_in_at: r.booking.checkInAt?.toISOString() ?? null,
          check_out_at: r.booking.checkOutAt?.toISOString() ?? null,
          return_confirmed_at: r.booking.returnConfirmedAt?.toISOString() ?? null,
          dispute_period_ends_at: r.booking.disputePeriodEndsAt?.toISOString() ?? null,
          dispute_status: r.booking.disputeStatus ?? 'none',
          payout_status: r.booking.payoutStatus ?? 'not_eligible',
          owner_decline_reason: r.booking.ownerDeclineReason ?? null,
          owner_note: r.booking.ownerNote,
        };
      });
    });
  }

  /**
   * Admin Booking Queue with full transparency and filters.
   */
  async getAdminBookings(statusFilter?: string): Promise<BookingResponse[]> {
    const db = this.scopedDbService.getRawDb();

    let query = db
      .select({
        booking: bookings,
        listing: {
          title: listings.title,
          images: listings.images,
          city: listings.city,
          price: listings.price,
          priceUnit: listings.priceUnit,
        },
        payment: {
          status: payments.status,
          method: payments.method,
          reference: payments.reference,
          proofUrl: payments.proofOfPaymentUrl,
        },
        renterVerified: profiles.verified,
      })
      .from(bookings)
      .leftJoin(listings, eq(bookings.listingId, listings.id))
      .leftJoin(payments, eq(bookings.id, payments.bookingId))
      .leftJoin(profiles, eq(bookings.renterId, profiles.id))
      .orderBy(desc(bookings.createdAt));

    const rows = await query;

    const filtered = statusFilter
      ? rows.filter((r) => r.booking.status === statusFilter)
      : rows;

    return filtered.map((r) =>
      this.serialize(r.booking, {
        listing: r.listing
          ? {
              title: r.listing.title,
              images: r.listing.images ?? [],
              city: r.listing.city ?? '',
              price: Number(r.listing.price),
              price_unit: r.listing.priceUnit ?? 'day',
            }
          : undefined,
        payment: r.payment
          ? {
              status: r.payment.status ?? 'unpaid',
              method: r.payment.method ?? '',
              reference: r.payment.reference ?? '',
              proof_url: r.payment.proofUrl,
            }
          : undefined,
        renter_fayda_verified: Boolean(r.renterVerified),
      }),
    );
  }

  /**
   * Temporary in-app messages.
   * Access allowed ONLY when booking is confirmed, active, or disputed.
   */
  async getBookingMessages(
    userId: string,
    bookingId: string,
    isAdmin = false,
  ): Promise<BookingMessageResponse[]> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    const isParty = booking.renterId === userId || booking.ownerId === userId;
    if (!isParty && !isAdmin) {
      throw new ForbiddenException('Not authorized to access messages for this booking');
    }

    if (!['confirmed', 'active', 'disputed', 'completed'].includes(booking.status)) {
      throw new ForbiddenException(
        'In-app communication is only available once booking payment is confirmed.',
      );
    }

    const messages = await db
      .select()
      .from(bookingMessages)
      .where(eq(bookingMessages.bookingId, bookingId))
      .orderBy(bookingMessages.createdAt);

    return messages.map((m) => ({
      id: m.id,
      booking_id: m.bookingId,
      sender_id: m.senderId,
      sender_role: m.senderRole,
      message: m.message,
      has_masked_pii: m.hasMaskedPii,
      created_at: m.createdAt?.toISOString() ?? new Date().toISOString(),
    }));
  }

  /**
   * Posts message to temporary chat with server-side PII filtering.
   */
  async createBookingMessage(
    userId: string,
    bookingId: string,
    dto: CreateMessageDto,
    isAdmin = false,
  ): Promise<BookingMessageResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    if (!dto.message || !dto.message.trim()) {
      throw new BadRequestException('Message cannot be empty');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    const isRenter = booking.renterId === userId;
    const isOwner = booking.ownerId === userId;

    if (!isRenter && !isOwner && !isAdmin) {
      throw new ForbiddenException('Not authorized to send messages for this booking');
    }

    if (booking.status === 'completed' || booking.status === 'cancelled') {
      throw new BadRequestException('Chat is closed for completed or cancelled bookings');
    }

    if (!['confirmed', 'active', 'disputed'].includes(booking.status)) {
      throw new ForbiddenException(
        'Chat is unlocked only after payment verification.',
      );
    }

    // Role assignment
    const senderRole = isAdmin ? 'admin' : isOwner ? 'owner' : 'renter';

    // Mask phone numbers and email addresses
    const { maskedText, hasMasked } = maskContactInfo(dto.message.trim());

    const [created] = await db
      .insert(bookingMessages)
      .values({
        bookingId,
        senderId: userId,
        senderRole,
        message: maskedText,
        hasMaskedPii: hasMasked,
      })
      .returning();

    // Trigger notification for recipient
    const recipientId = isRenter ? booking.ownerId : booking.renterId;
    if (recipientId) {
      await this.sendNotification(
        recipientId,
        'New In-App Rental Message',
        `You received a message regarding booking for dates ${booking.startDate} to ${booking.endDate}.`,
        isOwner ? '/owner?tab=bookings' : '/renter?tab=bookings',
      );
    }

    return {
      id: created.id,
      booking_id: created.bookingId,
      sender_id: created.senderId,
      sender_role: created.senderRole,
      message: created.message,
      has_masked_pii: created.hasMaskedPii,
      created_at: created.createdAt?.toISOString() ?? new Date().toISOString(),
    };
  }

  /**
   * Updates booking status for generic transitions (complete, cancel, dispute).
   */
  async updateBookingStatus(
    userId: string,
    bookingId: string,
    dto: UpdateBookingStatusDto,
    isAdmin = false,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const targetStatus = dto.status;
    const note = dto.ownerNote ?? dto.owner_note;

    return this.scopedDbService.withUserContext(userId, async (tx) => {
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .limit(1);

      if (!booking) {
        throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
      }

      if (booking.status === 'completed' && targetStatus !== 'disputed' && !isAdmin) {
        throw new BadRequestException('Completed bookings cannot be modified');
      }

      // Handling ACCEPT / APPROVE
      if (targetStatus === 'accepted' || targetStatus === 'approved') {
        if (!isAdmin && booking.ownerId !== userId) {
          throw new ForbiddenException('Only the listing owner can accept this booking');
        }

        if (booking.status !== 'pending' && booking.status !== 'pending_owner_approval' && !isAdmin) {
          throw new BadRequestException(
            `Cannot accept booking with current status '${booking.status}'`,
          );
        }

        await tx.execute(
          sql`SELECT id FROM listings WHERE id = ${booking.listingId} FOR UPDATE`,
        );

        const now = new Date();
        const conflicting = await tx
          .select({
            id: bookings.id,
            startDate: bookings.startDate,
            endDate: bookings.endDate,
            status: bookings.status,
          })
          .from(bookings)
          .where(
            and(
              eq(bookings.listingId, booking.listingId),
              ne(bookings.id, bookingId),
              inArray(bookings.status, ['accepted', 'accepted_awaiting_payment', 'payment_submitted', 'confirmed', 'approved', 'active']),
              lte(bookings.startDate, booking.endDate),
              gte(bookings.endDate, booking.startDate),
            ),
          )
          .limit(1);

        if (conflicting.length > 0) {
          throw new ConflictException({
            error: 'BOOKING_DATE_CONFLICT',
            message: `Cannot accept: This listing already has a reservation from ${conflicting[0].startDate} to ${conflicting[0].endDate}.`,
          });
        }

        const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'accepted',
            acceptedAt: now,
            paymentDeadlineAt: deadline,
            ...(note !== undefined ? { ownerNote: note } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        return this.serialize(updated);
      }

      // Handling CANCEL
      if (targetStatus === 'cancelled') {
        if (!isAdmin) {
          const isRenter = booking.renterId === userId;
          const isOwner = booking.ownerId === userId;
          if (!isRenter && !isOwner) {
            throw new ForbiddenException('Not authorized to cancel this booking');
          }
        }

        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'cancelled',
            ...(note !== undefined ? { ownerNote: note } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        return this.serialize(updated);
      }

      // Handling COMPLETE
      if (targetStatus === 'completed') {
        if (!isAdmin && booking.ownerId !== userId) {
          throw new ForbiddenException('Only the listing owner or admin can mark a booking complete');
        }

        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'completed',
            ...(note !== undefined ? { ownerNote: note } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        return this.serialize(updated);
      }

      // Handling DISPUTE
      if (targetStatus === 'disputed') {
        const isParty = booking.renterId === userId || booking.ownerId === userId;
        if (!isParty && !isAdmin) {
          throw new ForbiddenException('Only booking parties can open a dispute');
        }

        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'disputed',
            disputeOpenedAt: new Date(),
            ...(note !== undefined ? { disputeReason: note } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        return this.serialize(updated);
      }

      // Handling ACTIVE
      if (targetStatus === 'active') {
        if (!isAdmin && booking.ownerId !== userId) {
          throw new ForbiddenException('Only listing owner or admin can activate booking');
        }

        const [updated] = await tx
          .update(bookings)
          .set({
            status: 'active',
            ...(note !== undefined ? { ownerNote: note } : {}),
          })
          .where(eq(bookings.id, bookingId))
          .returning();

        return this.serialize(updated);
      }

      throw new BadRequestException(`Status '${targetStatus}' must be updated via dedicated lifecycle endpoint`);
    });
  }

  /**
   * Retrieves the 6-digit Check-in Passcode for the renter.
   * Only accessible by the authenticated renter for confirmed or active rentals.
   */
  async getHandoverPasscode(
    renterId: string,
    bookingId: string,
  ): Promise<{ passcode: string; attempts_left: number }> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }
    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.renterId !== renterId) {
      throw new ForbiddenException('Only the booking renter can access the check-in passcode');
    }

    if (booking.status !== 'confirmed' && booking.status !== 'active') {
      throw new BadRequestException(
        `Check-in passcode is only available for confirmed rentals (current status: '${booking.status}')`,
      );
    }

    if (!booking.checkInPasscodeEncrypted) {
      throw new NotFoundException('No check-in passcode has been generated for this booking');
    }

    const passcode = decryptSensitiveData(
      booking.checkInPasscodeEncrypted,
      this.encryptionKey,
    );
    const attemptsLeft = Math.max(0, 5 - (booking.passcodeAttempts ?? 0));

    return {
      passcode,
      attempts_left: attemptsLeft,
    };
  }

  /**
   * Owner performs physical Check-in handover.
   * Requires renter's 6-digit passcode.
   * Transitions booking from 'confirmed' to 'active'.
   */
  async checkInHandover(
    ownerId: string,
    bookingId: string,
    dto: CheckInHandoverDto,
  ): Promise<any> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.ownerId !== ownerId) {
      throw new ForbiddenException('Only the listing owner can perform check-in handover');
    }

    if (booking.status !== 'confirmed') {
      throw new BadRequestException(
        `Cannot check in booking with current status '${booking.status}'. Status must be 'confirmed'.`,
      );
    }

    if ((booking.passcodeAttempts ?? 0) >= 5) {
      throw new ForbiddenException(
        'Maximum passcode verification attempts exceeded. Please contact platform support.',
      );
    }

    const inputHash = hashPasscode(dto.passcode.trim(), bookingId);
    const isValid = constantTimeCompare(
      inputHash,
      booking.checkInPasscodeHash ?? '',
    );

    if (!isValid) {
      await db
        .update(bookings)
        .set({ passcodeAttempts: (booking.passcodeAttempts ?? 0) + 1 })
        .where(eq(bookings.id, bookingId));
      throw new UnauthorizedException(
        'Invalid check-in passcode. Please request the correct 6-digit code from the renter.',
      );
    }

    const now = new Date();

    // Record Handover Evidence
    const [handover] = await db
      .insert(handoverRecords)
      .values({
        bookingId,
        stage: 'check_in',
        recordedBy: ownerId,
        confirmedBy: booking.renterId,
        odometerReading: dto.odometerReading ?? null,
        fuelLevelPercent: dto.fuelLevelPercent ?? null,
        conditionNotes: dto.conditionNotes,
        checklistAnswers: dto.checklistAnswers ?? {},
        photoUrls: dto.photoUrls ?? [],
        passcodeVerified: true,
        status: 'acknowledged',
        acknowledgedAt: now,
      })
      .returning();

    // Transition booking to active
    const [updated] = await db
      .update(bookings)
      .set({
        status: 'active',
        checkInAt: now,
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    // Notify renter
    await this.sendNotification(
      booking.renterId,
      'Handover Complete — Rental Active!',
      'Check-in inspection verified successfully. The asset is now in your custody.',
      '/renter?tab=bookings',
    );

    // Notify owner
    await this.sendNotification(
      ownerId,
      'Check-in Confirmed — Rental Active',
      'Physical handover completed. The booking status is now Active.',
      '/owner?tab=bookings',
    );

    return {
      booking: this.serialize(updated),
      handover,
    };
  }

  /**
   * Return Check-out Handover.
   * Transitions booking from 'active' to 'completed' (or 'disputed' if damage reported).
   */
  async checkOutHandover(
    userId: string,
    bookingId: string,
    dto: CheckOutHandoverDto,
  ): Promise<any> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.ownerId !== userId && booking.renterId !== userId) {
      throw new ForbiddenException('Only booking participants can record return check-out');
    }

    if (booking.status !== 'active') {
      throw new BadRequestException(
        `Cannot check out booking with current status '${booking.status}'. Status must be 'active'.`,
      );
    }

    const now = new Date();
    const isDamage = Boolean(dto.damageReported);
    const confirmedBy =
      userId === booking.ownerId ? booking.renterId : booking.ownerId;

    const [handover] = await db
      .insert(handoverRecords)
      .values({
        bookingId,
        stage: 'check_out',
        recordedBy: userId,
        confirmedBy,
        odometerReading: dto.odometerReading ?? null,
        fuelLevelPercent: dto.fuelLevelPercent ?? null,
        conditionNotes: dto.conditionNotes,
        checklistAnswers: dto.checklistAnswers ?? {},
        photoUrls: dto.photoUrls ?? [],
        damageReported: isDamage,
        damageDescription: dto.damageDescription ?? null,
        status: isDamage ? 'disputed' : 'acknowledged',
        acknowledgedAt: isDamage ? null : now,
      })
      .returning();

    if (isDamage) {
      // Damage reported: mark booking disputed and freeze payout & deposit
      const [updated] = await db
        .update(bookings)
        .set({
          status: 'disputed',
          checkOutAt: now,
          disputeStatus: 'opened',
          disputeReason:
            dto.damageDescription ||
            'Asset damage reported during return check-out inspection',
          disputeOpenedAt: now,
          disputeRaisedBy: userId,
          payoutStatus: 'on_hold',
          depositStatus: 'disputed',
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      await db
        .update(payoutRecords)
        .set({ status: 'on_hold', updatedAt: now })
        .where(eq(payoutRecords.bookingId, bookingId));

      if (confirmedBy) {
        await this.sendNotification(
          confirmedBy,
          'Dispute Raised on Rental Return',
          `Discrepancies or damages were recorded during check-out: ${dto.damageDescription || 'Review return checklist'}. In-app communication remains open.`,
          '/dashboard',
        );
      }

      return {
        booking: this.serialize(updated),
        handover,
      };
    } else {
      // Return clean: mark completed and open dispute window
      const disputePeriodEndsAt = new Date(
        now.getTime() + this.disputeWindowHours * 3600 * 1000,
      );

      const [updated] = await db
        .update(bookings)
        .set({
          status: 'completed',
          checkOutAt: now,
          returnConfirmedAt: now,
          disputePeriodEndsAt,
          depositStatus: 'refund_pending',
        })
        .where(eq(bookings.id, bookingId))
        .returning();

      await this.sendNotification(
        booking.renterId,
        'Asset Returned Successfully — Rental Completed',
        `Return inspection complete with no damage reported. 24-hour review window opened before deposit settlement.`,
        '/renter?tab=bookings',
      );

      if (booking.ownerId) {
        await this.sendNotification(
          booking.ownerId,
          'Asset Returned — Return Confirmed',
          `Return inspection complete. Payout eligibility will unlock after the dispute review window.`,
          '/owner?tab=bookings',
        );
      }

      return {
        booking: this.serialize(updated),
        handover,
      };
    }
  }

  /**
   * Opens a rental dispute during active or completed rental (within dispute window).
   */
  async openDispute(
    userId: string,
    bookingId: string,
    dto: DisputeBookingDto,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.ownerId !== userId && booking.renterId !== userId) {
      throw new ForbiddenException('Only booking parties can open a dispute');
    }

    if (
      booking.status !== 'active' &&
      booking.status !== 'completed' &&
      booking.status !== 'confirmed'
    ) {
      throw new BadRequestException(
        `Cannot dispute booking with current status '${booking.status}'`,
      );
    }

    const now = new Date();
    if (
      booking.status === 'completed' &&
      booking.disputePeriodEndsAt &&
      now > booking.disputePeriodEndsAt
    ) {
      throw new BadRequestException('Dispute review period for this rental has closed.');
    }

    const disputeReason = `${dto.reason}: ${dto.details}`;

    const [updated] = await db
      .update(bookings)
      .set({
        status: 'disputed',
        disputeStatus: 'opened',
        disputeReason,
        disputeOpenedAt: now,
        disputeRaisedBy: userId,
        payoutStatus: 'on_hold',
        depositStatus: 'disputed',
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    await db
      .update(payoutRecords)
      .set({ status: 'on_hold', updatedAt: now })
      .where(eq(payoutRecords.bookingId, bookingId));

    const otherParty =
      userId === booking.ownerId ? booking.renterId : booking.ownerId;
    if (otherParty) {
      await this.sendNotification(
        otherParty,
        'A Dispute Has Been Opened',
        `A dispute was filed on booking #${bookingId.substring(0, 8)}: ${dto.reason}. Platform administrators have been alerted.`,
        '/dashboard',
      );
    }

    return this.serialize(updated);
  }

  /**
   * Admin resolves a booking dispute with explicit payout and deposit settlement decisions.
   */
  async resolveDispute(
    adminId: string,
    bookingId: string,
    dto: ResolveDisputeDto,
  ): Promise<BookingResponse> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.status !== 'disputed') {
      throw new BadRequestException(
        `Booking is not currently in disputed status (current status: '${booking.status}')`,
      );
    }

    const now = new Date();
    const disputeStatus = dto.action === 'resolve' ? 'resolved' : 'dismissed';
    const payoutStatus = dto.payoutAction === 'release' ? 'eligible' : 'on_hold';
    const depositStatus =
      dto.depositAction === 'refund'
        ? 'refund_eligible'
        : dto.depositAction === 'retain'
          ? 'partially_retained'
          : 'none';

    const [updated] = await db
      .update(bookings)
      .set({
        status: 'completed',
        disputeStatus,
        disputeResolvedAt: now,
        payoutStatus,
        depositStatus,
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    if (dto.payoutAction === 'release') {
      await db
        .update(payoutRecords)
        .set({ status: 'eligible', eligibleAt: now, updatedAt: now })
        .where(eq(payoutRecords.bookingId, bookingId));
    }

    await this.sendNotification(
      booking.renterId,
      'Dispute Decision Reached',
      `Platform administration resolved the dispute: ${dto.notes}`,
      '/renter?tab=bookings',
    );

    if (booking.ownerId) {
      await this.sendNotification(
        booking.ownerId,
        'Dispute Decision Reached',
        `Platform administration resolved the dispute: ${dto.notes}`,
        '/owner?tab=bookings',
      );
    }

    return this.serialize(updated);
  }

  /**
   * Retrieves all handover records (check-in and check-out) for a booking.
   */
  async getHandoverRecords(userId: string, bookingId: string): Promise<any[]> {
    if (!bookingId || !UUID_REGEX.test(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    const isAdmin = profile?.accountStatus === 'admin';
    if (booking.ownerId !== userId && booking.renterId !== userId && !isAdmin) {
      throw new ForbiddenException(
        'Only booking parties or administrators can access handover evidence',
      );
    }

    const rows = await db
      .select()
      .from(handoverRecords)
      .where(eq(handoverRecords.bookingId, bookingId))
      .orderBy(desc(handoverRecords.createdAt));

    return rows.map((r) => ({
      id: r.id,
      booking_id: r.bookingId,
      stage: r.stage,
      recorded_by: r.recordedBy,
      confirmed_by: r.confirmedBy,
      odometer_reading: r.odometerReading,
      fuel_level_percent: r.fuelLevelPercent,
      condition_notes: r.conditionNotes,
      checklist_answers: r.checklistAnswers,
      photo_urls: r.photoUrls,
      passcode_verified: r.passcodeVerified,
      damage_reported: r.damageReported,
      damage_description: r.damageDescription,
      status: r.status,
      created_at: r.createdAt,
      acknowledged_at: r.acknowledgedAt,
    }));
  }
}
