-- Migration: 0006_booking_lifecycle_pricing.sql
-- Description: Expand booking status lifecycle, add immutable financial snapshot columns, and add date conflict indices.

-- 1. Add financial snapshot and timestamp columns to public.bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS base_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS service_fee NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS duration_units INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS duration_unit TEXT NOT NULL DEFAULT 'day',
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ;

-- 2. Backfill existing records so historical figures remain accurate
UPDATE public.bookings 
SET total_amount = total,
    base_amount = total
WHERE total_amount = 0 AND total > 0;

-- 3. Update status check constraint to include all lifecycle statuses while preserving 'approved'
DO $$
BEGIN
  ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
  ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check
    CHECK (status IN (
      'pending',
      'accepted',
      'approved',
      'declined',
      'confirmed',
      'active',
      'completed',
      'cancelled',
      'disputed'
    ));
END $$;

-- 4. Partial index for fast date collision checking on reserved dates
CREATE INDEX IF NOT EXISTS idx_bookings_reserved_dates
  ON public.bookings(listing_id, start_date, end_date)
  WHERE status IN ('accepted', 'approved', 'confirmed', 'active');

CREATE INDEX IF NOT EXISTS idx_bookings_renter_status
  ON public.bookings(renter_id, status);

CREATE INDEX IF NOT EXISTS idx_bookings_owner_status
  ON public.bookings(owner_id, status);

-- 5. Role permissions
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'faydarent_app') THEN
    GRANT SELECT, INSERT, UPDATE ON public.bookings TO faydarent_app;
  END IF;
END $$;
