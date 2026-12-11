export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      agreements: {
        Row: {
          accepted_at: string | null
          booking_id: string
          created_at: string
          id: string
          listing_id: string
          owner_id: string
          renter_id: string
          shared_at: string | null
          status: string
          terms: string
          updated_at: string
          verification_token: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          booking_id: string
          created_at?: string
          id?: string
          listing_id: string
          owner_id: string
          renter_id: string
          shared_at?: string | null
          status?: string
          terms: string
          updated_at?: string
          verification_token?: string | null
        }
        Update: {
          accepted_at?: string | null
          booking_id?: string
          created_at?: string
          id?: string
          listing_id?: string
          owner_id?: string
          renter_id?: string
          shared_at?: string | null
          status?: string
          terms?: string
          updated_at?: string
          verification_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agreements_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          id?: string
        }
        Relationships: []
      }
      booking_messages: {
        Row: {
          booking_id: string
          created_at: string
          has_masked_pii: boolean
          id: string
          message: string
          read_at: string | null
          sender_id: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          has_masked_pii?: boolean
          id?: string
          message: string
          read_at?: string | null
          sender_id: string
          sender_role: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          has_masked_pii?: boolean
          id?: string
          message?: string
          read_at?: string | null
          sender_id?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_messages_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          accepted_at: string | null
          admin_rejection_reason: string | null
          admin_review_status: string
          admin_reviewed_at: string | null
          admin_reviewed_by: string | null
          base_amount: number
          check_in_at: string | null
          check_in_passcode_encrypted: string | null
          check_in_passcode_hash: string | null
          check_out_at: string | null
          confirmed_at: string | null
          created_at: string
          deposit_amount: number
          deposit_status: string
          discount_amount: number
          dispute_opened_at: string | null
          dispute_period_ends_at: string | null
          dispute_raised_by: string | null
          dispute_reason: string | null
          dispute_resolved_at: string | null
          dispute_status: string
          duration_unit: string
          duration_units: number
          end_date: string
          ends_at: string | null
          id: string
          insurance_amount: number
          insurance_tier: string
          kind: string
          listing_id: string
          message: string
          owner_decline_reason: string | null
          owner_id: string | null
          owner_note: string
          owner_responded_at: string | null
          passcode_attempts: number
          passcode_expires_at: string | null
          payment_deadline_at: string | null
          payment_submitted_at: string | null
          payment_verified_at: string | null
          payment_verified_by: string | null
          payout_status: string
          phone: string
          promo_code: string | null
          renter_id: string
          renter_name: string
          return_confirmed_at: string | null
          service_fee: number
          start_date: string
          starts_at: string | null
          status: string
          total: number
          total_amount: number
          units: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          admin_rejection_reason?: string | null
          admin_review_status?: string
          admin_reviewed_at?: string | null
          admin_reviewed_by?: string | null
          base_amount?: number
          check_in_at?: string | null
          check_in_passcode_encrypted?: string | null
          check_in_passcode_hash?: string | null
          check_out_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          deposit_amount?: number
          deposit_status?: string
          discount_amount?: number
          dispute_opened_at?: string | null
          dispute_period_ends_at?: string | null
          dispute_raised_by?: string | null
          dispute_reason?: string | null
          dispute_resolved_at?: string | null
          dispute_status?: string
          duration_unit?: string
          duration_units?: number
          end_date: string
          ends_at?: string | null
          id?: string
          insurance_amount?: number
          insurance_tier?: string
          kind?: string
          listing_id: string
          message?: string
          owner_decline_reason?: string | null
          owner_id?: string | null
          owner_note?: string
          owner_responded_at?: string | null
          passcode_attempts?: number
          passcode_expires_at?: string | null
          payment_deadline_at?: string | null
          payment_submitted_at?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          payout_status?: string
          phone?: string
          promo_code?: string | null
          renter_id: string
          renter_name?: string
          return_confirmed_at?: string | null
          service_fee?: number
          start_date: string
          starts_at?: string | null
          status?: string
          total?: number
          total_amount?: number
          units?: number
        }
        Update: {
          accepted_at?: string | null
          admin_rejection_reason?: string | null
          admin_review_status?: string
          admin_reviewed_at?: string | null
          admin_reviewed_by?: string | null
          base_amount?: number
          check_in_at?: string | null
          check_in_passcode_encrypted?: string | null
          check_in_passcode_hash?: string | null
          check_out_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          deposit_amount?: number
          deposit_status?: string
          discount_amount?: number
          dispute_opened_at?: string | null
          dispute_period_ends_at?: string | null
          dispute_raised_by?: string | null
          dispute_reason?: string | null
          dispute_resolved_at?: string | null
          dispute_status?: string
          duration_unit?: string
          duration_units?: number
          end_date?: string
          ends_at?: string | null
          id?: string
          insurance_amount?: number
          insurance_tier?: string
          kind?: string
          listing_id?: string
          message?: string
          owner_decline_reason?: string | null
          owner_id?: string | null
          owner_note?: string
          owner_responded_at?: string | null
          passcode_attempts?: number
          passcode_expires_at?: string | null
          payment_deadline_at?: string | null
          payment_submitted_at?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          payout_status?: string
          phone?: string
          promo_code?: string | null
          renter_id?: string
          renter_name?: string
          return_confirmed_at?: string | null
          service_fee?: number
          start_date?: string
          starts_at?: string | null
          status?: string
          total?: number
          total_amount?: number
          units?: number
        }
        Relationships: [
          {
            foreignKeyName: "bookings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          active: boolean
          blurb: string
          id: string
          kind: string
          label: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          blurb?: string
          id: string
          kind: string
          label: string
          sort?: number
        }
        Update: {
          active?: boolean
          blurb?: string
          id?: string
          kind?: string
          label?: string
          sort?: number
        }
        Relationships: []
      }
      favorites: {
        Row: {
          created_at: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      fayda_identities: {
        Row: {
          created_at: string
          fayda_birthdate: string | null
          fayda_gender: string | null
          fayda_legal_name: string
          fayda_sub_hash: string
          hmac_version: number
          id: string
          profile_id: string
          status: string
          updated_at: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fayda_birthdate?: string | null
          fayda_gender?: string | null
          fayda_legal_name: string
          fayda_sub_hash: string
          hmac_version?: number
          id?: string
          profile_id: string
          status?: string
          updated_at?: string
          verified_at?: string
        }
        Update: {
          created_at?: string
          fayda_birthdate?: string | null
          fayda_gender?: string | null
          fayda_legal_name?: string
          fayda_sub_hash?: string
          hmac_version?: number
          id?: string
          profile_id?: string
          status?: string
          updated_at?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fayda_identities_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      fayda_verification_transactions: {
        Row: {
          code_verifier: string
          created_at: string
          error_code: string | null
          expires_at: string
          id: string
          nonce: string
          profile_id: string
          state: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code_verifier: string
          created_at?: string
          error_code?: string | null
          expires_at: string
          id?: string
          nonce: string
          profile_id: string
          state: string
          status?: string
          updated_at?: string
        }
        Update: {
          code_verifier?: string
          created_at?: string
          error_code?: string | null
          expires_at?: string
          id?: string
          nonce?: string
          profile_id?: string
          state?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fayda_verification_transactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      handover_records: {
        Row: {
          acknowledged_at: string | null
          booking_id: string
          checklist_answers: NonNullable<Json>
          condition_notes: string
          confirmed_by: string | null
          created_at: string
          damage_description: string | null
          damage_reported: boolean
          fuel_level_percent: number | null
          id: string
          odometer_reading: number | null
          passcode_verified: boolean
          photo_urls: string[]
          recorded_by: string
          stage: string
          status: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          booking_id: string
          checklist_answers?: NonNullable<Json>
          condition_notes?: string
          confirmed_by?: string | null
          created_at?: string
          damage_description?: string | null
          damage_reported?: boolean
          fuel_level_percent?: number | null
          id?: string
          odometer_reading?: number | null
          passcode_verified?: boolean
          photo_urls?: string[]
          recorded_by: string
          stage: string
          status?: string
        }
        Update: {
          acknowledged_at?: string | null
          booking_id?: string
          checklist_answers?: NonNullable<Json>
          condition_notes?: string
          confirmed_by?: string | null
          created_at?: string
          damage_description?: string | null
          damage_reported?: boolean
          fuel_level_percent?: number | null
          id?: string
          odometer_reading?: number | null
          passcode_verified?: boolean
          photo_urls?: string[]
          recorded_by?: string
          stage?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "handover_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      help_articles: {
        Row: {
          answer: string
          answer_am: string
          category: string
          created_at: string
          id: string
          published: boolean
          question: string
          question_am: string
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          answer_am?: string
          category: string
          created_at?: string
          id?: string
          published?: boolean
          question: string
          question_am?: string
          sort?: number
          updated_at?: string
        }
        Update: {
          answer?: string
          answer_am?: string
          category?: string
          created_at?: string
          id?: string
          published?: boolean
          question?: string
          question_am?: string
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      listing_change_requests: {
        Row: {
          admin_feedback: string | null
          created_at: string
          id: string
          listing_id: string
          owner_id: string
          requested_changes: NonNullable<Json>
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_feedback?: string | null
          created_at?: string
          id?: string
          listing_id: string
          owner_id: string
          requested_changes: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_feedback?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          owner_id?: string
          requested_changes?: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_change_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          amenities: string[]
          available: boolean
          bathrooms: number
          bedrooms: number
          cancellation_policy: string
          category: string
          change_request_pending: boolean
          city: string
          condition: string | null
          contact_phone: string | null
          created_at: string
          deposit: string | null
          description: string
          fuel: string | null
          furnishing: string | null
          hourly_rate: number | null
          id: string
          images: string[]
          instant_booking: boolean
          kind: string
          make: string | null
          min_term: number
          model: string | null
          neighborhood: string
          owner_id: string | null
          owner_name: string
          owner_verified: boolean
          premium: boolean
          price: number
          price_unit: string
          rejection_reason: string | null
          seats: number | null
          size_sqm: number | null
          specifications: NonNullable<Json>
          status: string
          title: string
          transmission: string | null
          views: number
          with_operator: boolean
          year: number | null
        }
        ComputedFields: never
        Insert: {
          amenities?: string[]
          available?: boolean
          bathrooms?: number
          bedrooms?: number
          cancellation_policy?: string
          category: string
          change_request_pending?: boolean
          city?: string
          condition?: string | null
          contact_phone?: string | null
          created_at?: string
          deposit?: string | null
          description?: string
          fuel?: string | null
          furnishing?: string | null
          hourly_rate?: number | null
          id?: string
          images?: string[]
          instant_booking?: boolean
          kind?: string
          make?: string | null
          min_term?: number
          model?: string | null
          neighborhood?: string
          owner_id?: string | null
          owner_name?: string
          owner_verified?: boolean
          premium?: boolean
          price: number
          price_unit?: string
          rejection_reason?: string | null
          seats?: number | null
          size_sqm?: number | null
          specifications?: NonNullable<Json>
          status?: string
          title: string
          transmission?: string | null
          views?: number
          with_operator?: boolean
          year?: number | null
        }
        Update: {
          amenities?: string[]
          available?: boolean
          bathrooms?: number
          bedrooms?: number
          cancellation_policy?: string
          category?: string
          change_request_pending?: boolean
          city?: string
          condition?: string | null
          contact_phone?: string | null
          created_at?: string
          deposit?: string | null
          description?: string
          fuel?: string | null
          furnishing?: string | null
          hourly_rate?: number | null
          id?: string
          images?: string[]
          instant_booking?: boolean
          kind?: string
          make?: string | null
          min_term?: number
          model?: string | null
          neighborhood?: string
          owner_id?: string | null
          owner_name?: string
          owner_verified?: boolean
          premium?: boolean
          price?: number
          price_unit?: string
          rejection_reason?: string | null
          seats?: number | null
          size_sqm?: number | null
          specifications?: NonNullable<Json>
          status?: string
          title?: string
          transmission?: string | null
          views?: number
          with_operator?: boolean
          year?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      owner_payout_methods: {
        Row: {
          account_holder_name: string
          account_number_masked: string
          bank_name: string
          created_at: string
          encrypted_account_number: string
          id: string
          is_default: boolean
          owner_id: string
          payout_method: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder_name: string
          account_number_masked: string
          bank_name: string
          created_at?: string
          encrypted_account_number: string
          id?: string
          is_default?: boolean
          owner_id: string
          payout_method?: string
          updated_at?: string
        }
        Update: {
          account_holder_name?: string
          account_number_masked?: string
          bank_name?: string
          created_at?: string
          encrypted_account_number?: string
          id?: string
          is_default?: boolean
          owner_id?: string
          payout_method?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          admin_notes: string | null
          amount: number
          bank_reference_number: string | null
          booking_id: string
          chapa_checkout_url: string | null
          chapa_payment_method: string | null
          chapa_response: Json | null
          chapa_tx_ref: string | null
          commission_amount: number
          commission_rate: number
          created_at: string
          id: string
          idempotency_key: string | null
          method: string
          owner_id: string
          owner_payout_amount: number
          platform_commission_amount: number
          proof_of_payment_url: string | null
          raw_webhook_payload: Json | null
          recorded_by: string | null
          reference: string
          renter_id: string
          status: string
          verified_at: string | null
          verified_by: string | null
          webhook_received_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount: number
          bank_reference_number?: string | null
          booking_id: string
          chapa_checkout_url?: string | null
          chapa_payment_method?: string | null
          chapa_response?: Json | null
          chapa_tx_ref?: string | null
          commission_amount?: number
          commission_rate?: number
          created_at?: string
          id?: string
          idempotency_key?: string | null
          method?: string
          owner_id: string
          owner_payout_amount?: number
          platform_commission_amount?: number
          proof_of_payment_url?: string | null
          raw_webhook_payload?: Json | null
          recorded_by?: string | null
          reference?: string
          renter_id: string
          status?: string
          verified_at?: string | null
          verified_by?: string | null
          webhook_received_at?: string | null
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          bank_reference_number?: string | null
          booking_id?: string
          chapa_checkout_url?: string | null
          chapa_payment_method?: string | null
          chapa_response?: Json | null
          chapa_tx_ref?: string | null
          commission_amount?: number
          commission_rate?: number
          created_at?: string
          id?: string
          idempotency_key?: string | null
          method?: string
          owner_id?: string
          owner_payout_amount?: number
          platform_commission_amount?: number
          proof_of_payment_url?: string | null
          raw_webhook_payload?: Json | null
          recorded_by?: string | null
          reference?: string
          renter_id?: string
          status?: string
          verified_at?: string | null
          verified_by?: string | null
          webhook_received_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_records: {
        Row: {
          account_bank_name: string
          account_details_encrypted: string | null
          account_holder_name: string
          account_number_masked: string
          amount: number
          booking_id: string
          created_at: string
          currency: string
          eligible_at: string | null
          failure_reason: string | null
          id: string
          idempotency_key: string | null
          owner_id: string
          payout_method: string
          provider_tx_reference: string | null
          status: string
          transferred_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_bank_name?: string
          account_details_encrypted?: string | null
          account_holder_name?: string
          account_number_masked?: string
          amount: number
          booking_id: string
          created_at?: string
          currency?: string
          eligible_at?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key?: string | null
          owner_id: string
          payout_method?: string
          provider_tx_reference?: string | null
          status?: string
          transferred_at?: string | null
          updated_at?: string
        }
        Update: {
          account_bank_name?: string
          account_details_encrypted?: string | null
          account_holder_name?: string
          account_number_masked?: string
          amount?: number
          booking_id?: string
          created_at?: string
          currency?: string
          eligible_at?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key?: string | null
          owner_id?: string
          payout_method?: string
          provider_tx_reference?: string | null
          status?: string
          transferred_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_records_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          commission_rate: number
          id: number
          premium_fee: number
          support_email: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_rate?: number
          id?: number
          premium_fee?: number
          support_email?: string
          updated_at?: string
        }
        Update: {
          commission_rate?: number
          id?: number
          premium_fee?: number
          support_email?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_status: string
          business_name: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_business: boolean
          phone: string | null
          verification_status: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          business_name?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id: string
          is_business?: boolean
          phone?: string | null
          verification_status?: string
          verified?: boolean
        }
        Update: {
          account_status?: string
          business_name?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_business?: boolean
          phone?: string | null
          verification_status?: string
          verified?: boolean
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          active: boolean
          code: string
          expires_at: string | null
          percent: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          expires_at?: string | null
          percent: number
        }
        Update: {
          active?: boolean
          code?: string
          expires_at?: string | null
          percent?: number
        }
        Relationships: []
      }
      reports: {
        Row: {
          admin_note: string
          booking_id: string | null
          created_at: string
          details: string
          id: string
          kind: string
          listing_id: string | null
          reason: string
          reporter_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string
          booking_id?: string | null
          created_at?: string
          details?: string
          id?: string
          kind?: string
          listing_id?: string | null
          reason: string
          reporter_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string
          booking_id?: string | null
          created_at?: string
          details?: string
          id?: string
          kind?: string
          listing_id?: string | null
          reason?: string
          reporter_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          booking_id: string
          comment: string
          created_at: string
          hidden: boolean
          id: string
          listing_id: string
          rating: number
          reviewer_id: string
          reviewer_name: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          comment?: string
          created_at?: string
          hidden?: boolean
          id?: string
          listing_id: string
          rating: number
          reviewer_id: string
          reviewer_name?: string
        }
        Update: {
          booking_id?: string
          comment?: string
          created_at?: string
          hidden?: boolean
          id?: string
          listing_id?: string
          rating?: number
          reviewer_id?: string
          reviewer_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          created_at: string
          ends_at: string | null
          id: string
          notes: string
          owner_id: string
          plan: string
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at?: string | null
          id?: string
          notes?: string
          owner_id: string
          plan: string
          starts_at?: string
          status?: string
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          id?: string
          notes?: string
          owner_id?: string
          plan?: string
          starts_at?: string
          status?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "owner" | "renter"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "owner", "renter"],
    },
  },
} as const
