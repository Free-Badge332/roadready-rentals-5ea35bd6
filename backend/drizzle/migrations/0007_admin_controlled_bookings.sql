-- Migration: 0007_admin_controlled_bookings.sql
-- Description: Add admin rental request review fields, decoupled payment fields, and booking_messages table for temporary in-app communication.

-- 1. Extend bookings table
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS admin_review_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS admin_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS admin_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS owner_responded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS owner_decline_reason TEXT,
  ADD COLUMN IF NOT EXISTS payment_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dispute_reason TEXT,
  ADD COLUMN IF NOT EXISTS dispute_opened_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispute_resolved_at TIMESTAMPTZ;

-- 2. Update status constraint on bookings to support full decoupled lifecycle
DO $$
BEGIN
  ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
  ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check
    CHECK (status IN (
      'pending',
      'pending_admin_review',
      'rejected_by_admin',
      'rejected',
      'pending_owner_approval',
      'declined',
      'declined_by_owner',
      'accepted',
      'accepted_awaiting_payment',
      'payment_submitted',
      'payment_rejected',
      'confirmed',
      'approved',
      'active',
      'completed',
      'cancelled',
      'disputed'
    ));
END $$;

-- 3. Extend payments table
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS chapa_checkout_url TEXT,
  ADD COLUMN IF NOT EXISTS chapa_tx_ref TEXT,
  ADD COLUMN IF NOT EXISTS chapa_payment_method TEXT,
  ADD COLUMN IF NOT EXISTS bank_reference_number TEXT,
  ADD COLUMN IF NOT EXISTS proof_of_payment_url TEXT,
  ADD COLUMN IF NOT EXISTS platform_commission_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS owner_payout_amount NUMERIC NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS admin_notes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_payments_chapa_tx_ref'
  ) THEN
    ALTER TABLE public.payments ADD CONSTRAINT uq_payments_chapa_tx_ref UNIQUE (chapa_tx_ref);
  END IF;
END $$;

-- 4. Create booking_messages table for temporary, privacy-preserving in-app communication
CREATE TABLE IF NOT EXISTS public.booking_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('renter', 'owner', 'admin')),
  message TEXT NOT NULL,
  has_masked_pii BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_booking_messages_booking_id ON public.booking_messages(booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_messages_created_at ON public.booking_messages(created_at ASC);

-- 5. Refresh reserved dates index for active and pending reservation statuses
DROP INDEX IF EXISTS idx_bookings_reserved_dates;
CREATE INDEX IF NOT EXISTS idx_bookings_reserved_dates
  ON public.bookings(listing_id, start_date, end_date)
  WHERE status IN ('accepted', 'accepted_awaiting_payment', 'payment_submitted', 'confirmed', 'approved', 'active');
