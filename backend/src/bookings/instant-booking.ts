/**
 * Decides the starting state of a new rental request.
 * Instant booking skips admin review and owner approval, but only for
 * owners whose identity is verified and whose account is active.
 * Payment is still required before the booking is confirmed.
 */
export function initialBookingState(input: {
  instantEnabled: boolean;
  ownerVerificationStatus?: string | null | undefined;
  ownerAccountStatus?: string | null | undefined;
}): { status: string; adminReviewStatus: string; instant: boolean } {
  const ownerOk = canEnableInstantBooking(input.ownerVerificationStatus, input.ownerAccountStatus);
  if (input.instantEnabled && ownerOk) {
    return { status: 'accepted_awaiting_payment', adminReviewStatus: 'approved', instant: true };
  }
  return { status: 'pending_admin_review', adminReviewStatus: 'pending', instant: false };
}

/** A verified, active owner may turn instant booking on without admin review. */
export function canEnableInstantBooking(
  verificationStatus?: string | null,
  accountStatus?: string | null,
): boolean {
  return verificationStatus === 'verified' && (accountStatus ?? 'active') === 'active';
}
