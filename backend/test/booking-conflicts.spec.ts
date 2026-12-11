import { describe, it, expect } from 'vitest';
import { findRequestConflict, findApprovalConflict } from '../src/bookings/booking-conflicts.js';

const pending = (id: string, renterId: string, status = 'pending_admin_review') => ({
  id, renterId, status, startDate: '2026-11-26', endDate: '2026-11-29',
});

describe('rental request conflicts', () => {
  it('blocks the same renter sending a duplicate while pending (Bug 8)', () => {
    expect(findRequestConflict([pending('a', 'ezadin')], 'ezadin', '2026-11-26', '2026-11-29')?.error)
      .toBe('DUPLICATE_PENDING_REQUEST');
  });
  it('blocks a different renter requesting overlapping dates while pending (Bug 9)', () => {
    expect(findRequestConflict([pending('a', 'demo')], 'ezadin', '2026-11-28', '2026-12-01')?.error)
      .toBe('DATES_ALREADY_REQUESTED');
  });
  it('allows non-overlapping dates and ignores rejected/cancelled requests', () => {
    expect(findRequestConflict([pending('a', 'demo')], 'ezadin', '2026-11-30', '2026-12-02')).toBeNull();
    expect(findRequestConflict([pending('a', 'demo', 'rejected_by_admin'), pending('b', 'ezadin', 'cancelled')], 'ezadin', '2026-11-26', '2026-11-29')).toBeNull();
  });
  it('blocks approving a second request once one for the same dates was approved', () => {
    const rows = [pending('a', 'demo', 'pending_owner_approval'), pending('b', 'ezadin')];
    expect(findApprovalConflict(rows, 'b', '2026-11-26', '2026-11-29')?.error).toBe('BOOKING_DATE_CONFLICT');
    expect(findApprovalConflict([pending('b', 'ezadin')], 'b', '2026-11-26', '2026-11-29')).toBeNull();
  });
});
