/**
 * Date-overlap rules for rental requests (PUB-08 / PUB-10).
 * Pending requests count as holds so the same item can't be requested twice
 * for overlapping dates before an admin has reviewed them.
 */
export const PENDING_REQUEST_STATUSES = [
  'pending',
  'pending_admin_review',
  'pending_owner_approval',
] as const;

export const RESERVED_STATUSES = [
  'accepted',
  'accepted_awaiting_payment',
  'payment_submitted',
  'confirmed',
  'approved',
  'active',
] as const;

export type ExistingBooking = {
  id: string;
  renterId: string;
  status: string;
  startDate: string;
  endDate: string;
};

export type BookingConflict =
  | { error: 'DUPLICATE_PENDING_REQUEST'; message: string }
  | { error: 'DATES_ALREADY_REQUESTED'; message: string }
  | { error: 'BOOKING_DATE_CONFLICT'; message: string };

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && aEnd >= bStart;
}

/** Conflict for a new request from `renterId`, or null when it may be created. */
export function findRequestConflict(
  existing: ExistingBooking[],
  renterId: string,
  startDate: string,
  endDate: string,
): BookingConflict | null {
  const overlapping = existing.filter((b) => rangesOverlap(b.startDate, b.endDate, startDate, endDate));
  if (overlapping.some((b) => (RESERVED_STATUSES as readonly string[]).includes(b.status))) {
    return {
      error: 'BOOKING_DATE_CONFLICT',
      message: 'The selected dates overlap with an existing reservation.',
    };
  }
  const pending = overlapping.filter((b) => (PENDING_REQUEST_STATUSES as readonly string[]).includes(b.status));
  if (pending.some((b) => b.renterId === renterId)) {
    return {
      error: 'DUPLICATE_PENDING_REQUEST',
      message: 'You already have a pending request for this item on these dates.',
    };
  }
  if (pending.length > 0) {
    return {
      error: 'DATES_ALREADY_REQUESTED',
      message: 'These dates have already been requested by another renter. Please choose different dates.',
    };
  }
  return null;
}

/** Conflict when an admin approves `bookingId`: another request already forwarded or reserved. */
export function findApprovalConflict(
  existing: ExistingBooking[],
  bookingId: string,
  startDate: string,
  endDate: string,
): BookingConflict | null {
  const blocking = existing.some(
    (b) =>
      b.id !== bookingId &&
      rangesOverlap(b.startDate, b.endDate, startDate, endDate) &&
      (b.status === 'pending_owner_approval' || (RESERVED_STATUSES as readonly string[]).includes(b.status)),
  );
  return blocking
    ? {
        error: 'BOOKING_DATE_CONFLICT',
        message: 'Cannot approve: another request for these dates has already been approved or reserved.',
      }
    : null;
}
