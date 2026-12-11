import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq, and, desc } from 'drizzle-orm';
import { ScopedDatabaseService } from '../database/scoped-database.service.js';
import {
  bookings,
  payments,
  profiles,
  listings,
  payoutRecords,
  ownerPayoutMethods,
  notifications,
} from '../database/schema/index.js';
import {
  encryptSensitiveData,
  decryptSensitiveData,
  maskSensitiveNumber,
  verifyChapaSignature,
} from '../common/crypto/encryption.util.js';
import { InitializeChapaPaymentDto } from './dto/initialize-payment.dto.js';
import { CreatePayoutMethodDto } from './dto/payout-method.dto.js';

export interface ChapaInitResponse {
  checkoutUrl: string;
  txRef: string;
  amount: string;
  currency: string;
  isSandbox: boolean;
}

export interface ChapaVerifyResult {
  txRef: string;
  status: string;
  bookingStatus: string;
  amount: string;
  paymentMethod: string;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly chapaSecretKey: string;
  private readonly chapaPublicKey: string;
  private readonly chapaWebhookSecret: string;
  private readonly chapaApiUrl: string;
  private readonly frontendUrl: string;
  private readonly encryptionKey: string;

  constructor(
    private readonly scopedDbService: ScopedDatabaseService,
    private readonly configService: ConfigService,
  ) {
    this.chapaSecretKey = this.configService.get<string>('CHAPA_SECRET_KEY') ?? '';
    this.chapaPublicKey = this.configService.get<string>('CHAPA_PUBLIC_KEY') ?? '';
    this.chapaWebhookSecret = this.configService.get<string>('CHAPA_WEBHOOK_SECRET') ?? this.chapaSecretKey;
    this.chapaApiUrl = this.configService.get<string>('CHAPA_API_URL') ?? 'https://api.chapa.co/v1';
    this.frontendUrl = this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:8080';
    this.encryptionKey =
      this.configService.get<string>('DATA_ENCRYPTION_KEY') ??
      'faydarent-development-encryption-key-32b';
  }

  private async sendNotification(
    userId: string,
    title: string,
    body: string,
    link = '/dashboard',
  ): Promise<void> {
    try {
      const rawDb = this.scopedDbService.getRawDb();
      await rawDb.insert(notifications).values({
        userId,
        title,
        body,
        link,
      });
    } catch (err: any) {
      this.logger.warn(`Failed to dispatch notification to ${userId}: ${err.message}`);
    }
  }

  /**
   * Initializes a Chapa checkout transaction for an accepted booking.
   * Authoritative pricing: pulls exact totalAmount snapshot from the booking.
   */
  async initializePayment(
    renterId: string,
    dto: InitializeChapaPaymentDto,
  ): Promise<ChapaInitResponse> {
    const { bookingId } = dto;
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
      throw new ForbiddenException('Only the booking renter can initialize payment');
    }

    if (
      booking.status !== 'accepted_awaiting_payment' &&
      booking.status !== 'payment_rejected'
    ) {
      throw new BadRequestException(
        `Booking is not awaiting payment (current status: '${booking.status}')`,
      );
    }

    // Retrieve renter profile details
    const [renterProfile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, renterId))
      .limit(1);

    const rawEmail = renterProfile?.email?.trim();
    const email =
      rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
        ? rawEmail
        : 'renter@faydarent.et';

    const rawName = (renterProfile?.fullName || 'FaydaRent Renter').trim();
    const nameParts = rawName.split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || 'FaydaRent';
    const lastName = nameParts.slice(1).join(' ') || 'User';

    // Normalize Ethiopian phone number (must be valid 10 digits starting with 09 or 07, or omit)
    let cleanPhone: string | undefined = undefined;
    if (renterProfile?.phone) {
      const digits = renterProfile.phone.replace(/[^0-9]/g, '');
      if (digits.startsWith('251') && digits.length === 12) {
        cleanPhone = '0' + digits.substring(3);
      } else if ((digits.startsWith('09') || digits.startsWith('07')) && digits.length === 10) {
        cleanPhone = digits;
      } else if ((digits.startsWith('9') || digits.startsWith('7')) && digits.length === 9) {
        cleanPhone = '0' + digits;
      }
    }

    const txRef = `fr_${bookingId.replace(/-/g, '').substring(0, 10)}_${Date.now()}`;
    const amount = String(booking.totalAmount ?? booking.total);
    const returnUrl =
      dto.returnUrl || `${this.frontendUrl}/renter?tab=requests&payment_ref=${txRef}`;

    // Chapa only accepts callback_url if it is an accessible public https URL (not localhost/127.0.0.1)
    const isPublicUrl = (url: string) =>
      url.startsWith('https://') &&
      !url.includes('localhost') &&
      !url.includes('127.0.0.1');

    const callbackUrl = isPublicUrl(this.frontendUrl)
      ? `${this.frontendUrl}/api/v1/payments/chapa/webhook`
      : undefined;

    let checkoutUrl = '';
    let isSandbox = true;

    if (this.chapaSecretKey && !this.chapaSecretKey.includes('your-chapa')) {
      // Call Chapa API v2
      try {
        const payload: Record<string, any> = {
          amount,
          currency: 'ETB',
          email,
          first_name: firstName,
          last_name: lastName,
          tx_ref: txRef,
          return_url: returnUrl,
          customization: {
            title: 'FaydaRent',
            description: `Booking ${bookingId.substring(0, 8)} payment`,
          },
        };

        if (cleanPhone) {
          payload.phone_number = cleanPhone;
        }

        if (callbackUrl) {
          payload.callback_url = callbackUrl;
        }

        const res = await fetch(`${this.chapaApiUrl}/transaction/initialize`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.chapaSecretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        const data: any = await res.json();
        if (!res.ok || data.status !== 'success') {
          let detail = 'Chapa initialization failed';
          if (typeof data.message === 'string') {
            detail = data.message;
          } else if (typeof data.message === 'object' && data.message !== null) {
            detail = Object.entries(data.message)
              .map(
                ([k, v]) =>
                  `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`,
              )
              .join('; ');
          } else if (data.data && typeof data.data === 'string') {
            detail = data.data;
          }
          this.logger.error(`Chapa API error details: ${detail}`);
          throw new Error(detail);
        }

        checkoutUrl = data.data?.checkout_url;
        isSandbox = false;
      } catch (err: any) {
        this.logger.error(`Chapa API initialization error: ${err.message}`);
        throw new BadRequestException(`Failed to initialize payment gateway: ${err.message}`);
      }
    } else {
      // Dev / Sandbox fallback when no live keys provided
      this.logger.warn(
        `Using sandbox mock checkout URL for booking ${bookingId} (CHAPA_SECRET_KEY not set).`,
      );
      checkoutUrl = `https://checkout.chapa.co/checkout/test/${txRef}`;
    }

    // Record or update payment record as 'initiated'
    const existingPayment = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .limit(1);

    const commissionAmount = String(booking.serviceFee ?? 0);
    const ownerPayout = String(booking.baseAmount ?? booking.total);

    if (existingPayment.length > 0) {
      await db
        .update(payments)
        .set({
          status: 'initiated',
          method: 'chapa',
          chapaTxRef: txRef,
          chapaCheckoutUrl: checkoutUrl,
          amount,
          platformCommissionAmount: commissionAmount,
          ownerPayoutAmount: ownerPayout,
        })
        .where(eq(payments.id, existingPayment[0].id));
    } else {
      await db.insert(payments).values({
        bookingId,
        ownerId: booking.ownerId!,
        renterId,
        amount,
        commissionRate: '0',
        commissionAmount: '0',
        platformCommissionAmount: commissionAmount,
        ownerPayoutAmount: ownerPayout,
        method: 'chapa',
        reference: txRef,
        chapaTxRef: txRef,
        chapaCheckoutUrl: checkoutUrl,
        status: 'initiated',
      });
    }

    return {
      checkoutUrl,
      txRef,
      amount,
      currency: 'ETB',
      isSandbox,
    };
  }

  /**
   * Verifies payment server-side through Chapa.
   * If valid: marks payment as 'provider_verified' and booking as 'payment_submitted'.
   * CRITICAL BUSINESS RULE: Does NOT confirm booking! Enqueues for Admin Verification.
   */
  async verifyPayment(userId: string, txRef: string): Promise<ChapaVerifyResult> {
    if (!txRef) {
      throw new BadRequestException('Transaction reference is required');
    }

    const db = this.scopedDbService.getRawDb();
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.chapaTxRef, txRef))
      .limit(1);

    if (!payment) {
      throw new NotFoundException(`Payment with transaction reference '${txRef}' not found`);
    }

    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, payment.bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException('Associated booking not found');
    }

    let paymentMethod = 'chapa';
    let verifiedAmount = payment.amount;

    // Verify with Chapa API if live key configured
    if (this.chapaSecretKey && !this.chapaSecretKey.includes('your-chapa')) {
      try {
        const res = await fetch(`${this.chapaApiUrl}/transaction/verify/${txRef}`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.chapaSecretKey}`,
          },
        });

        const data: any = await res.json();
        if (!res.ok || data.status !== 'success') {
          throw new Error(data.message || 'Payment not verified by Chapa');
        }

        const txData = data.data;
        if (txData.currency !== 'ETB') {
          throw new BadRequestException(`Invalid currency '${txData.currency}', expected ETB`);
        }

        if (Number(txData.amount) !== Number(payment.amount)) {
          throw new BadRequestException(
            `Transaction amount mismatch: expected ${payment.amount}, received ${txData.amount}`,
          );
        }

        paymentMethod = txData.method || 'chapa';
        verifiedAmount = String(txData.amount);

        await db
          .update(payments)
          .set({
            status: 'provider_verified',
            chapaPaymentMethod: paymentMethod,
            chapaResponse: txData,
          })
          .where(eq(payments.id, payment.id));
      } catch (err: any) {
        this.logger.error(`Chapa verification failed for txRef ${txRef}: ${err.message}`);
        throw new BadRequestException(`Chapa verification failed: ${err.message}`);
      }
    } else {
      // Sandbox test mode verification
      await db
        .update(payments)
        .set({
          status: 'provider_verified',
          chapaPaymentMethod: 'telebirr_sandbox',
        })
        .where(eq(payments.id, payment.id));
    }

    // Transition booking to payment_submitted for Admin Review
    const now = new Date();
    await db
      .update(bookings)
      .set({
        status: 'payment_submitted',
        paymentSubmittedAt: now,
      })
      .where(eq(bookings.id, booking.id));

    // Notify Renter
    await this.sendNotification(
      booking.renterId,
      'Payment Received — Awaiting Admin Approval',
      'Your payment was verified by the payment provider. FaydaRent administration is reviewing the transaction before confirming.',
      '/renter?tab=bookings',
    );

    return {
      txRef,
      status: 'provider_verified',
      bookingStatus: 'payment_submitted',
      amount: verifiedAmount,
      paymentMethod,
    };
  }

  /**
   * Chapa Webhook handler: verifies signature and idempotently updates provider state.
   */
  async handleWebhook(rawBody: Buffer | string, signature: string): Promise<{ status: string }> {
    const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);

    if (this.chapaWebhookSecret && !this.chapaWebhookSecret.includes('your-chapa')) {
      const isValid = verifyChapaSignature(rawStr, signature, this.chapaWebhookSecret);
      if (!isValid) {
        this.logger.warn('Rejected Chapa webhook: Invalid HMAC signature');
        throw new UnauthorizedException('Invalid webhook signature');
      }
    }

    let payload: any;
    try {
      payload = JSON.parse(rawStr);
    } catch {
      throw new BadRequestException('Malformed JSON in webhook body');
    }

    const txRef = payload.tx_ref || payload.trx_ref;
    if (!txRef) {
      throw new BadRequestException('Missing tx_ref in webhook payload');
    }

    const db = this.scopedDbService.getRawDb();
    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.chapaTxRef, txRef))
      .limit(1);

    if (!payment) {
      this.logger.warn(`Webhook received for unknown txRef: ${txRef}`);
      return { status: 'ignored_unknown_tx' };
    }

    // Idempotency check: if already processed or admin-verified, skip
    if (
      payment.status === 'provider_verified' ||
      payment.status === 'verified' ||
      payment.status === 'admin_approved'
    ) {
      return { status: 'already_processed' };
    }

    // Verify and update
    await this.verifyPayment(payment.renterId, txRef);

    // Record raw webhook payload and audit timestamp
    await db
      .update(payments)
      .set({
        rawWebhookPayload: payload,
        webhookReceivedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));

    return { status: 'success' };
  }

  /**
   * Registers or updates an owner payout method (bank account or mobile money).
   * Sensitive account number is encrypted via AES-256-GCM.
   */
  async saveOwnerPayoutMethod(
    ownerId: string,
    dto: CreatePayoutMethodDto,
  ): Promise<any> {
    const encrypted = encryptSensitiveData(dto.accountNumber, this.encryptionKey);
    const masked = maskSensitiveNumber(dto.accountNumber);
    const db = this.scopedDbService.getRawDb();

    if (dto.isDefault) {
      await db
        .update(ownerPayoutMethods)
        .set({ isDefault: false })
        .where(eq(ownerPayoutMethods.ownerId, ownerId));
    }

    const [created] = await db
      .insert(ownerPayoutMethods)
      .values({
        ownerId,
        bankName: dto.bankName,
        accountHolderName: dto.accountHolderName,
        accountNumberMasked: masked,
        encryptedAccountNumber: encrypted,
        payoutMethod: dto.payoutMethod ?? 'bank_transfer',
        isDefault: dto.isDefault ?? true,
      })
      .returning();

    return {
      id: created.id,
      bank_name: created.bankName,
      account_holder_name: created.accountHolderName,
      account_number_masked: created.accountNumberMasked,
      payout_method: created.payoutMethod,
      is_default: created.isDefault,
      created_at: created.createdAt,
    };
  }

  /**
   * Retrieves saved payout methods for an owner with masked account numbers.
   */
  async getOwnerPayoutMethods(ownerId: string): Promise<any[]> {
    const db = this.scopedDbService.getRawDb();
    const rows = await db
      .select({
        id: ownerPayoutMethods.id,
        bankName: ownerPayoutMethods.bankName,
        accountHolderName: ownerPayoutMethods.accountHolderName,
        accountNumberMasked: ownerPayoutMethods.accountNumberMasked,
        payoutMethod: ownerPayoutMethods.payoutMethod,
        isDefault: ownerPayoutMethods.isDefault,
        createdAt: ownerPayoutMethods.createdAt,
      })
      .from(ownerPayoutMethods)
      .where(eq(ownerPayoutMethods.ownerId, ownerId))
      .orderBy(desc(ownerPayoutMethods.isDefault), desc(ownerPayoutMethods.createdAt));

    return rows.map((r) => ({
      id: r.id,
      bank_name: r.bankName,
      account_holder_name: r.accountHolderName,
      account_number_masked: r.accountNumberMasked,
      payout_method: r.payoutMethod,
      is_default: r.isDefault,
      created_at: r.createdAt,
    }));
  }

  /**
   * Retrieves payout settlement records for an owner.
   */
  async getOwnerPayouts(ownerId: string): Promise<any[]> {
    const db = this.scopedDbService.getRawDb();
    const rows = await db
      .select({
        payout: payoutRecords,
        booking: {
          id: bookings.id,
          startDate: bookings.startDate,
          endDate: bookings.endDate,
          status: bookings.status,
          baseAmount: bookings.baseAmount,
          serviceFee: bookings.serviceFee,
          totalAmount: bookings.totalAmount,
          checkInAt: bookings.checkInAt,
          payoutStatus: bookings.payoutStatus,
        },
        listing: {
          id: listings.id,
          title: listings.title,
        },
      })
      .from(payoutRecords)
      .innerJoin(bookings, eq(payoutRecords.bookingId, bookings.id))
      .leftJoin(listings, eq(bookings.listingId, listings.id))
      .where(eq(payoutRecords.ownerId, ownerId))
      .orderBy(desc(payoutRecords.createdAt));

    return rows.map((r) => ({
      id: r.payout.id,
      booking_id: r.payout.bookingId,
      owner_id: r.payout.ownerId,
      amount: Number(r.payout.amount),
      currency: r.payout.currency,
      status: r.payout.status,
      payout_method: r.payout.payoutMethod,
      account_bank_name: r.payout.accountBankName,
      account_number_masked: r.payout.accountNumberMasked,
      eligible_at: r.payout.eligibleAt,
      transferred_at: r.payout.transferredAt,
      provider_tx_reference: r.payout.providerTxReference,
      listing_title: r.listing?.title ?? 'Rental Asset',
      booking: {
        id: r.booking.id,
        status: r.booking.status,
        check_in_at: r.booking.checkInAt,
        payout_status: r.booking.payoutStatus,
      },
    }));
  }

  /**
   * Admin: List payout records across bookings.
   */
  async getAdminPayouts(status?: string): Promise<any[]> {
    const db = this.scopedDbService.getRawDb();
    const query = db
      .select({
        payout: payoutRecords,
        booking: {
          id: bookings.id,
          startDate: bookings.startDate,
          endDate: bookings.endDate,
          status: bookings.status,
          baseAmount: bookings.baseAmount,
          serviceFee: bookings.serviceFee,
          totalAmount: bookings.totalAmount,
          returnConfirmedAt: bookings.returnConfirmedAt,
          disputeStatus: bookings.disputeStatus,
        },
        owner: {
          id: profiles.id,
          fullName: profiles.fullName,
          email: profiles.email,
        },
      })
      .from(payoutRecords)
      .innerJoin(bookings, eq(payoutRecords.bookingId, bookings.id))
      .innerJoin(profiles, eq(payoutRecords.ownerId, profiles.id))
      .orderBy(desc(payoutRecords.createdAt));

    const rows = await query;
    return rows.map((r) => ({
      id: r.payout.id,
      booking_id: r.payout.bookingId,
      owner_id: r.payout.ownerId,
      owner_name: r.owner.fullName,
      owner_email: r.owner.email,
      amount: Number(r.payout.amount),
      currency: r.payout.currency,
      status: r.payout.status,
      payout_method: r.payout.payoutMethod,
      account_bank_name: r.payout.accountBankName,
      account_number_masked: r.payout.accountNumberMasked,
      eligible_at: r.payout.eligibleAt,
      transferred_at: r.payout.transferredAt,
      failure_reason: r.payout.failureReason,
      booking: {
        id: r.booking.id,
        status: r.booking.status,
        base_amount: Number(r.booking.baseAmount),
        service_fee: Number(r.booking.serviceFee),
        total_amount: Number(r.booking.totalAmount),
        return_confirmed_at: r.booking.returnConfirmedAt,
        dispute_status: r.booking.disputeStatus,
      },
    }));
  }

  /**
   * Admin: Triggers payout settlement disbursement to owner.
   */
  async disbursePayout(adminId: string, payoutId: string): Promise<any> {
    const db = this.scopedDbService.getRawDb();
    const [payout] = await db
      .select()
      .from(payoutRecords)
      .where(eq(payoutRecords.id, payoutId))
      .limit(1);

    if (!payout) {
      throw new NotFoundException(`Payout record with ID '${payoutId}' not found`);
    }

    if (payout.status !== 'eligible') {
      throw new BadRequestException(
        `Payout is not eligible for disbursement (current status: '${payout.status}')`,
      );
    }

    // Pull owner's default payout method if account details are not yet set
    const [defaultMethod] = await db
      .select()
      .from(ownerPayoutMethods)
      .where(eq(ownerPayoutMethods.ownerId, payout.ownerId))
      .orderBy(desc(ownerPayoutMethods.isDefault), desc(ownerPayoutMethods.createdAt))
      .limit(1);

    const now = new Date();
    const transferRef = `po_faydarent_${payout.bookingId.substring(0, 8)}_${Date.now()}`;

    // Mark as transferred
    const [updated] = await db
      .update(payoutRecords)
      .set({
        status: 'transferred',
        providerTxReference: transferRef,
        accountBankName: payout.accountBankName || defaultMethod?.bankName || 'CBE',
        accountHolderName: payout.accountHolderName || defaultMethod?.accountHolderName || 'Owner',
        accountNumberMasked: payout.accountNumberMasked || defaultMethod?.accountNumberMasked || '••••••••',
        payoutMethod: defaultMethod?.payoutMethod || payout.payoutMethod || 'bank_transfer',
        transferredAt: now,
        updatedAt: now,
      })
      .where(eq(payoutRecords.id, payoutId))
      .returning();

    // Update booking payout_status
    await db
      .update(bookings)
      .set({
        payoutStatus: 'transferred',
      })
      .where(eq(bookings.id, payout.bookingId));

    // Notify owner
    await this.sendNotification(
      payout.ownerId,
      'Rental Payout Disbursed',
      `Your rental payout of ETB ${payout.amount} has been disbursed to your account.`,
      '/owner?tab=payouts',
    );

    return {
      id: updated.id,
      status: updated.status,
      provider_tx_reference: updated.providerTxReference,
      transferred_at: updated.transferredAt,
      amount: Number(updated.amount),
    };
  }

  /**
   * Admin: Approves physical handover and schedules owner payout within 24 hours.
   */
  async approveHandoverPayout(adminId: string, bookingId: string): Promise<any> {
    const db = this.scopedDbService.getRawDb();
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!booking) {
      throw new NotFoundException(`Booking with ID '${bookingId}' not found`);
    }

    if (booking.status !== 'active' && booking.status !== 'completed') {
      throw new BadRequestException(
        `Cannot approve handover for booking with status '${booking.status}'. Physical check-in handover must be completed first.`,
      );
    }

    const now = new Date();
    const eligibleAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours

    // Pull owner default payout method if available
    let defaultMethod: any = null;
    if (booking.ownerId) {
      const [m] = await db
        .select()
        .from(ownerPayoutMethods)
        .where(eq(ownerPayoutMethods.ownerId, booking.ownerId))
        .orderBy(desc(ownerPayoutMethods.isDefault), desc(ownerPayoutMethods.createdAt))
        .limit(1);
      defaultMethod = m;
    }

    // Update payout_records
    await db
      .update(payoutRecords)
      .set({
        status: 'eligible',
        eligibleAt,
        ...(defaultMethod ? {
          accountBankName: defaultMethod.bankName,
          accountHolderName: defaultMethod.accountHolderName,
          accountNumberMasked: defaultMethod.accountNumberMasked,
          payoutMethod: defaultMethod.payoutMethod,
        } : {}),
        updatedAt: now,
      })
      .where(eq(payoutRecords.bookingId, bookingId));

    // Update booking payout_status
    await db
      .update(bookings)
      .set({
        payoutStatus: 'eligible',
      })
      .where(eq(bookings.id, bookingId));

    // Notify owner
    if (booking.ownerId) {
      await this.sendNotification(
        booking.ownerId,
        'Physical Handover Approved — Payout Scheduled',
        `Administration approved the physical handover. Your rental payout of ETB ${booking.baseAmount ?? booking.total} has been scheduled for disbursement within 24 hours.`,
        '/owner?tab=payments',
      );
    }

    return {
      status: 'success',
      booking_id: bookingId,
      payout_status: 'eligible',
      eligible_at: eligibleAt,
      message: 'Physical handover approved. Owner payout scheduled for disbursement within 24 hours.',
    };
  }
}
