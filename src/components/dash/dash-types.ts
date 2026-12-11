export interface DashListing {
  title?: string;
  kind?: string;
  owner_name?: string;
  owner_verified?: boolean;
  owner?: { full_name?: string };
  category_specs?: { vehicle_type?: string };
}

export interface DashBooking {
  id: string;
  listing?: DashListing;
  listing_title?: string;
  renter_name?: string;
  renter?: { full_name?: string };
  renter_fayda_verified?: boolean;
  owner_name?: string;
  owner_fayda_verified?: boolean;
  start_date?: string;
  end_date?: string;
  base_amount?: number;
  total?: number;
  deposit_amount?: number;
  service_fee?: number;
  payout_status?: string;
  deposit_status?: string;
  status?: string;
  dispute_status?: string;
  dispute_reason?: string;
  dispute_opened_at?: string;
  dispute_resolved_at?: string;
  dispute_period_ends_at?: string;
  duration_units?: number;
  duration_unit?: string;
  units?: number;
  category?: string;
  kind?: string;
}

export interface DashChatMessage {
  id: string;
  sender_id?: string;
  sender_role?: string;
  created_at: string;
  message: string;
  has_masked_pii?: boolean;
}

export interface DashHandoverRecord {
  id: string;
  stage: string;
  created_at: string;
  odometer_reading?: number | null;
  fuel_level_percent?: number | null;
  condition_notes?: string;
  damage_reported?: boolean;
  damage_description?: string;
  photo_urls?: string[];
}

export function dashError(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
