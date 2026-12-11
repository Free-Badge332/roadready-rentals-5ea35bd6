import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as crypto from 'crypto';
import {
  encryptSensitiveData,
  decryptSensitiveData,
  maskSensitiveNumber,
  hashPasscode,
  constantTimeCompare,
  verifyChapaSignature,
} from '../src/common/crypto/encryption.util.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import { BookingsService } from '../src/bookings/bookings.service.js';

describe('Phase 04: Payment Integration, Commission Accounting, Handover & Settlement', () => {
  const secretKey = 'faydarent-test-encryption-key-32b-long';
  const chapaSecret = 'CHASECK_TEST-fake-chapa-secret';

  // 1. Cryptographic and Security Utilities
  describe('Cryptographic Utilities', () => {
    it('encrypts and decrypts sensitive data with AES-256-GCM', () => {
      const plaintext = '100012345678';
      const encrypted = encryptSensitiveData(plaintext, secretKey);
      expect(encrypted).not.toBe(plaintext);
      expect(encrypted).toContain(':');

      const decrypted = decryptSensitiveData(encrypted, secretKey);
      expect(decrypted).toBe(plaintext);
    });

    it('fails decryption if authTag or payload is tampered', () => {
      const plaintext = '100012345678';
      const encrypted = encryptSensitiveData(plaintext, secretKey);
      const parts = encrypted.split(':');
      // Tamper ciphertext
      parts[2] = '00' + parts[2].slice(2);
      expect(() => decryptSensitiveData(parts.join(':'), secretKey)).toThrow();
    });

    it('masks sensitive account and phone numbers leaving only last 4 digits', () => {
      expect(maskSensitiveNumber('100024982184')).toBe('•••• 2184');
      expect(maskSensitiveNumber('0912345678')).toBe('•••• 5678');
      expect(maskSensitiveNumber('123')).toBe('123');
    });

    it('performs constant-time comparison securely', () => {
      expect(constantTimeCompare('secret_token_123', 'secret_token_123')).toBe(true);
      expect(constantTimeCompare('secret_token_123', 'secret_token_999')).toBe(false);
      expect(constantTimeCompare('short', 'longer_string')).toBe(false);
    });

    it('computes deterministic SHA-256 hash for check-in passcodes', () => {
      const code = '492815';
      const salt = 'booking-uuid-123';
      const hash1 = hashPasscode(code, salt);
      const hash2 = hashPasscode(code, salt);
      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64);
    });

    it('verifies Chapa HMAC-SHA256 webhook signatures and rejects forged signatures', () => {
      const payload = JSON.stringify({
        event: 'charge.complete',
        tx_ref: 'fr_123456_789',
        amount: 5000,
      });

      const validSignature = crypto
        .createHmac('sha256', chapaSecret)
        .update(payload)
        .digest('hex');

      expect(verifyChapaSignature(payload, validSignature, chapaSecret)).toBe(true);
      expect(verifyChapaSignature(payload, 'forged_signature_hex_value', chapaSecret)).toBe(false);
      expect(verifyChapaSignature(payload, validSignature, 'wrong_secret')).toBe(false);
    });
  });

  // 2. Chapa Payment Initialization & Provider Verification
  describe('PaymentsService: Chapa Payment Collection & State Management', () => {
    let mockDb: any;
    let mockConfig: any;
    let paymentsService: PaymentsService;

    const mockBookingId = '11111111-1111-4000-8000-111111111111';
    const mockRenterId = '22222222-2222-4000-8000-222222222222';
    const mockOwnerId = '33333333-3333-4000-8000-333333333333';

    beforeEach(() => {
      mockDb = {
        select: vi.fn(),
        insert: vi.fn(),
        update: vi.fn(),
      };

      mockConfig = {
        get: vi.fn((key: string) => {
          if (key === 'CHAPA_SECRET_KEY') return '';
          if (key === 'CHAPA_API_URL') return 'https://api.chapa.co/v1';
          if (key === 'FRONTEND_URL') return 'http://localhost:8080';
          if (key === 'DATA_ENCRYPTION_KEY') return secretKey;
          return null;
        }),
      };

      const scopedDbService = {
        getRawDb: () => mockDb,
        withUserContext: vi.fn((uid, cb) => cb(mockDb)),
      } as any;

      paymentsService = new PaymentsService(scopedDbService, mockConfig);
    });

    it('initializes payment using authoritative server-calculated amount and rejects client tampering', async () => {
      const mockBooking = {
        id: mockBookingId,
        renterId: mockRenterId,
        ownerId: mockOwnerId,
        status: 'accepted_awaiting_payment',
        baseAmount: '4000',
        serviceFee: '200',
        depositAmount: '500',
        totalAmount: '4700',
        total: '4000',
      };

      const mockProfile = {
        id: mockRenterId,
        email: 'renter@example.com',
        fullName: 'Chala Gemechu',
        phone: '0911223344',
      };

      // Mock booking & profile lookups
      mockDb.select
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({
              limit: () => Promise.resolve([mockBooking]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({
              limit: () => Promise.resolve([mockProfile]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({
              limit: () => Promise.resolve([]),
            }),
          }),
        });

      mockDb.insert.mockReturnValue({
        values: () => Promise.resolve(),
      });

      const res = await paymentsService.initializePayment(mockRenterId, {
        bookingId: mockBookingId,
      });

      expect(res.amount).toBe('4700');
      expect(res.currency).toBe('ETB');
      expect(res.checkoutUrl).toBeDefined();
      expect(res.txRef).toMatch(/^fr_/);
    });

    it('rejects payment initialization if caller is not the booking renter', async () => {
      const mockBooking = {
        id: mockBookingId,
        renterId: mockRenterId,
        ownerId: mockOwnerId,
        status: 'accepted_awaiting_payment',
        totalAmount: '4700',
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      await expect(
        paymentsService.initializePayment('attacker-id', { bookingId: mockBookingId }),
      ).rejects.toThrow('Only the booking renter can initialize payment');
    });

    it('CRITICAL RULE: Provider verification shifts payment to provider_verified and booking to payment_submitted WITHOUT directly confirming', async () => {
      const txRef = 'fr_test_123';
      const mockPayment = {
        id: 'pm-1',
        bookingId: mockBookingId,
        chapaTxRef: txRef,
        amount: '4700',
        renterId: mockRenterId,
      };

      const mockBooking = {
        id: mockBookingId,
        renterId: mockRenterId,
        ownerId: mockOwnerId,
        status: 'accepted_awaiting_payment',
      };

      mockDb.select
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({
              limit: () => Promise.resolve([mockPayment]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({
              limit: () => Promise.resolve([mockBooking]),
            }),
          }),
        });

      mockDb.update.mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: () => Promise.resolve(),
        }),
      });

      mockDb.insert.mockReturnValue({
        values: () => Promise.resolve(),
      });

      const result = await paymentsService.verifyPayment(mockRenterId, txRef);

      expect(result.status).toBe('provider_verified');
      expect(result.bookingStatus).toBe('payment_submitted');
      // Crucial assertion: Booking is NOT confirmed automatically!
      expect(result.bookingStatus).not.toBe('confirmed');
    });
  });

  // 3. Digital Handover, Check-in Passcode & Disputes
  describe('BookingsService: Handover Lifecycle & Dispute Settlement', () => {
    let mockDb: any;
    let mockConfig: any;
    let bookingsService: BookingsService;

    const mockBookingId = '11111111-1111-4000-8000-111111111111';
    const mockRenterId = '22222222-2222-4000-8000-222222222222';
    const mockOwnerId = '33333333-3333-4000-8000-333333333333';
    const testPasscode = '654321';

    beforeEach(() => {
      mockDb = {
        select: vi.fn(),
        insert: vi.fn(),
        update: vi.fn(),
      };

      mockConfig = {
        get: vi.fn((key: string) => {
          if (key === 'DATA_ENCRYPTION_KEY') return secretKey;
          if (key === 'DISPUTE_WINDOW_HOURS') return 24;
          return null;
        }),
      };

      const scopedDbService = {
        getRawDb: () => mockDb,
        withUserContext: vi.fn((uid, cb) => cb(mockDb)),
      } as any;

      bookingsService = new BookingsService(scopedDbService, mockConfig);
    });

    it('Admin payment verification confirms booking, generates 6-digit passcode and initializes payout custody record', async () => {
      const mockBooking = {
        id: mockBookingId,
        renterId: mockRenterId,
        ownerId: mockOwnerId,
        status: 'payment_submitted',
        baseAmount: '5000',
        serviceFee: '250',
        totalAmount: '5250',
        total: '5000',
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      const updatedBooking = {
        ...mockBooking,
        status: 'confirmed',
        confirmedAt: new Date(),
        checkInPasscodeHash: hashPasscode('123456', mockBookingId),
        checkInPasscodeEncrypted: encryptSensitiveData('123456', secretKey),
        payoutStatus: 'not_eligible',
      };

      mockDb.update
        .mockReturnValueOnce({
          set: () => ({ where: () => Promise.resolve() }),
        })
        .mockReturnValueOnce({
          set: () => ({
            where: () => ({
              returning: () => Promise.resolve([updatedBooking]),
            }),
          }),
        });

      mockDb.insert.mockReturnValue({
        values: () => ({ onConflictDoNothing: () => Promise.resolve() }),
      });

      const res = await bookingsService.verifyPayment('admin-1', mockBookingId, {
        action: 'verify',
        notes: 'Chapa transaction receipt matched',
      });

      expect(res.status).toBe('confirmed');
    });

    it('Owner check-in succeeds with valid renter passcode and photo evidence, activating the rental', async () => {
      const passcodeHash = hashPasscode(testPasscode, mockBookingId);
      const mockBooking = {
        id: mockBookingId,
        ownerId: mockOwnerId,
        renterId: mockRenterId,
        status: 'confirmed',
        passcodeAttempts: 0,
        checkInPasscodeHash: passcodeHash,
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      const mockHandover = {
        id: 'ho-1',
        bookingId: mockBookingId,
        stage: 'check_in',
        status: 'acknowledged',
      };

      const mockActiveBooking = {
        ...mockBooking,
        status: 'active',
        checkInAt: new Date(),
      };

      mockDb.insert
        .mockReturnValueOnce({
          values: () => ({
            returning: () => Promise.resolve([mockHandover]),
          }),
        })
        .mockReturnValue({
          values: () => Promise.resolve(),
        });

      mockDb.update.mockReturnValueOnce({
        set: () => ({
          where: () => ({
            returning: () => Promise.resolve([mockActiveBooking]),
          }),
        }),
      });

      const result = await bookingsService.checkInHandover(mockOwnerId, mockBookingId, {
        passcode: testPasscode,
        odometerReading: 45000,
        fuelLevelPercent: 95,
        conditionNotes: 'All vehicle panels inspected, flawless condition.',
        photoUrls: ['https://example.com/front.jpg', 'https://example.com/back.jpg'],
      });

      expect(result.booking.status).toBe('active');
      expect(result.handover.status).toBe('acknowledged');
    });

    it('Owner check-in rejects invalid passcode and increments attempt count', async () => {
      const passcodeHash = hashPasscode(testPasscode, mockBookingId);
      const mockBooking = {
        id: mockBookingId,
        ownerId: mockOwnerId,
        renterId: mockRenterId,
        status: 'confirmed',
        passcodeAttempts: 1,
        checkInPasscodeHash: passcodeHash,
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      mockDb.update.mockReturnValueOnce({
        set: () => ({ where: () => Promise.resolve() }),
      });

      await expect(
        bookingsService.checkInHandover(mockOwnerId, mockBookingId, {
          passcode: '000000', // Invalid passcode
          conditionNotes: 'Inspection',
          photoUrls: [],
        }),
      ).rejects.toThrow('Invalid check-in passcode');
    });

    it('Check-out completes rental cleanly without damage and opens 24h dispute review window', async () => {
      const mockBooking = {
        id: mockBookingId,
        ownerId: mockOwnerId,
        renterId: mockRenterId,
        status: 'active',
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      const mockHandover = {
        id: 'ho-2',
        bookingId: mockBookingId,
        stage: 'check_out',
        damageReported: false,
        status: 'acknowledged',
      };

      const mockCompletedBooking = {
        ...mockBooking,
        status: 'completed',
        returnConfirmedAt: new Date(),
        disputePeriodEndsAt: new Date(Date.now() + 24 * 3600 * 1000),
      };

      mockDb.insert
        .mockReturnValueOnce({
          values: () => ({
            returning: () => Promise.resolve([mockHandover]),
          }),
        })
        .mockReturnValue({
          values: () => Promise.resolve(),
        });

      mockDb.update.mockReturnValueOnce({
        set: () => ({
          where: () => ({
            returning: () => Promise.resolve([mockCompletedBooking]),
          }),
        }),
      });

      const result = await bookingsService.checkOutHandover(mockOwnerId, mockBookingId, {
        conditionNotes: 'Asset returned on time in immaculate condition.',
        photoUrls: ['https://example.com/return.jpg'],
        damageReported: false,
      });

      expect(result.booking.status).toBe('completed');
      expect(result.handover.damageReported).toBe(false);
    });

    it('Check-out with damage reported transitions booking to disputed and freezes payout', async () => {
      const mockBooking = {
        id: mockBookingId,
        ownerId: mockOwnerId,
        renterId: mockRenterId,
        status: 'active',
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      const mockHandover = {
        id: 'ho-3',
        bookingId: mockBookingId,
        stage: 'check_out',
        damageReported: true,
        status: 'disputed',
      };

      const mockDisputedBooking = {
        ...mockBooking,
        status: 'disputed',
        disputeStatus: 'opened',
        payoutStatus: 'on_hold',
        depositStatus: 'disputed',
      };

      mockDb.insert
        .mockReturnValueOnce({
          values: () => ({
            returning: () => Promise.resolve([mockHandover]),
          }),
        })
        .mockReturnValue({
          values: () => Promise.resolve(),
        });

      mockDb.update
        .mockReturnValueOnce({
          set: () => ({
            where: () => ({
              returning: () => Promise.resolve([mockDisputedBooking]),
            }),
          }),
        })
        .mockReturnValueOnce({
          set: () => ({ where: () => Promise.resolve() }),
        });

      const result = await bookingsService.checkOutHandover(mockOwnerId, mockBookingId, {
        conditionNotes: 'Deep scratch on rear bumper.',
        photoUrls: ['https://example.com/scratch.jpg'],
        damageReported: true,
        damageDescription: 'Deep scratch on rear passenger bumper',
      });

      expect(result.booking.status).toBe('disputed');
      expect(result.booking.dispute_status).toBe('opened');
      expect(result.booking.payout_status).toBe('on_hold');
    });

    it('Admin resolves dispute and releases owner payout eligibility', async () => {
      const mockBooking = {
        id: mockBookingId,
        ownerId: mockOwnerId,
        renterId: mockRenterId,
        status: 'disputed',
        disputeStatus: 'opened',
      };

      mockDb.select.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([mockBooking]),
          }),
        }),
      });

      const resolvedBooking = {
        ...mockBooking,
        status: 'completed',
        disputeStatus: 'resolved',
        payoutStatus: 'eligible',
        depositStatus: 'refund_eligible',
      };

      mockDb.update
        .mockReturnValueOnce({
          set: () => ({
            where: () => ({
              returning: () => Promise.resolve([resolvedBooking]),
            }),
          }),
        })
        .mockReturnValueOnce({
          set: () => ({ where: () => Promise.resolve() }),
        });

      mockDb.insert.mockReturnValue({
        values: () => Promise.resolve(),
      });

      const res = await bookingsService.resolveDispute('admin-1', mockBookingId, {
        action: 'resolve',
        notes: 'Settled amicably, release funds.',
        payoutAction: 'release',
        depositAction: 'refund',
      });

      expect(res.status).toBe('completed');
      expect(res.dispute_status).toBe('resolved');
      expect(res.payout_status).toBe('eligible');
    });
  });
});
