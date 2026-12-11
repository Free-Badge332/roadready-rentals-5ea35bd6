-- Migration 0010: owners can turn on instant booking for a listing
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS instant_booking BOOLEAN NOT NULL DEFAULT false;
