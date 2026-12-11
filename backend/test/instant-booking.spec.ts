import { describe, it, expect } from 'vitest';
import { initialBookingState, canEnableInstantBooking } from '../src/bookings/instant-booking.js';

describe('instant booking', () => {
  it('verified owner with instant booking on skips approval', () => {
    const r = initialBookingState({ instantEnabled: true, ownerVerificationStatus: 'verified', ownerAccountStatus: 'active' });
    expect(r.status).toBe('accepted_awaiting_payment');
    expect(r.adminReviewStatus).toBe('approved');
  });
  it('unverified owner still needs manual approval', () => {
    for (const s of ['not_verified', 'pending', 'failed', 'revoked', undefined]) {
      expect(initialBookingState({ instantEnabled: true, ownerVerificationStatus: s }).status).toBe('pending_admin_review');
    }
  });
  it('instant booking off needs manual approval', () => {
    expect(initialBookingState({ instantEnabled: false, ownerVerificationStatus: 'verified' }).status).toBe('pending_admin_review');
  });
  it('suspended owner needs manual approval', () => {
    expect(initialBookingState({ instantEnabled: true, ownerVerificationStatus: 'verified', ownerAccountStatus: 'suspended' }).status).toBe('pending_admin_review');
  });
});

describe('canEnableInstantBooking', () => {
  it('lets a verified, active owner turn instant booking on without review', () => {
    expect(canEnableInstantBooking('verified', 'active')).toBe(true);
  });
  it('blocks unverified or suspended owners', () => {
    expect(canEnableInstantBooking('pending', 'active')).toBe(false);
    expect(canEnableInstantBooking('verified', 'suspended')).toBe(false);
  });
});
