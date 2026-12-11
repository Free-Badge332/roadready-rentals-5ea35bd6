import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  timestamp,
  numeric,
  integer,
  date,
  jsonb,
  primaryKey,
  unique,
  index,
} from 'drizzle-orm/pg-core';

// 1. Enums
export const appRoleEnum = pgEnum('app_role', ['admin', 'owner', 'renter']);

// 2. Profiles (links to Supabase auth.users)
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(), // references auth.users(id) ON DELETE CASCADE
  fullName: text('full_name').notNull().default(''),
  phone: text('phone'),
  verified: boolean('verified').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  email: text('email').notNull().default(''),
  accountStatus: text('account_status').notNull().default('active'), // 'active' | 'suspended'
  verificationStatus: text('verification_status').notNull().default('not_verified'), // 'not_verified' | 'pending' | 'verified' | 'failed'
  isBusiness: boolean('is_business').notNull().default(false),
  businessName: text('business_name'),
});

// 3. User Roles (Compound Unique Constraint: UNIQUE (user_id, role))
export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    role: appRoleEnum('role').notNull(),
  },
  (table) => [
    unique('user_roles_user_id_role_key').on(table.userId, table.role),
  ],
);

// 4. Categories
export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(), // 'property' | 'vehicle' | 'equipment'
  label: text('label').notNull(),
  blurb: text('blurb').notNull().default(''),
  active: boolean('active').notNull().default(true),
  sort: integer('sort').notNull().default(0),
});

// 5. Listings
export const listings = pgTable('listings', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: uuid('owner_id'),
  kind: text('kind').notNull().default('property'), // 'property' | 'vehicle' | 'equipment'
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  city: text('city').notNull().default('Addis Ababa'),
  neighborhood: text('neighborhood').notNull().default(''),
  price: numeric('price').notNull(),
  priceUnit: text('price_unit').notNull().default('month'), // 'month' | 'day'
  bedrooms: integer('bedrooms').notNull().default(0),
  bathrooms: integer('bathrooms').notNull().default(0),
  sizeSqm: integer('size_sqm'),
  furnishing: text('furnishing'),
  amenities: text('amenities').array().notNull().default([]),
  minTerm: integer('min_term').notNull().default(1),
  deposit: text('deposit'),
  make: text('make'),
  model: text('model'),
  year: integer('year'),
  transmission: text('transmission'),
  fuel: text('fuel'),
  seats: integer('seats'),
  condition: text('condition'),
  withOperator: boolean('with_operator').notNull().default(false),
  images: text('images').array().notNull().default([]),
  ownerName: text('owner_name').notNull().default(''),
  ownerVerified: boolean('owner_verified').notNull().default(false),
  status: text('status').notNull().default('pending'), // 'draft' | 'pending' | 'approved' | 'rejected' | 'archived'
  available: boolean('available').notNull().default(true),
  specifications: jsonb('specifications').notNull().default({}),
  changeRequestPending: boolean('change_request_pending').notNull().default(false),
  views: integer('views').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  rejectionReason: text('rejection_reason'),
  premium: boolean('premium').notNull().default(false),
  contactPhone: text('contact_phone'),
  instantBooking: boolean('instant_booking').notNull().default(false),
});

// 6. Bookings (FK: listing_id -> listings.id ON DELETE CASCADE)
export const bookings = pgTable('bookings', {
  id: uuid('id').primaryKey().defaultRandom(),
  listingId: uuid('listing_id')
    .notNull()
    .references(() => listings.id, { onDelete: 'cascade' }),
  renterId: uuid('renter_id').notNull(),
  ownerId: uuid('owner_id'),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  units: integer('units').notNull().default(1),
  total: numeric('total').notNull().default('0'),
  message: text('message').notNull().default(''),
  phone: text('phone').notNull().default(''),
  renterName: text('renter_name').notNull().default(''),
  status: text('status').notNull().default('pending_admin_review'), // 'pending_admin_review' | 'rejected_by_admin' | 'pending_owner_approval' | 'declined_by_owner' | 'accepted_awaiting_payment' | 'payment_submitted' | 'payment_rejected' | 'confirmed' | 'active' | 'completed' | 'cancelled' | 'disputed' (legacy: 'pending' | 'accepted' | 'approved')
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  ownerNote: text('owner_note').notNull().default(''),
  kind: text('kind').notNull().default('rental'), // 'rental' | 'viewing'
  baseAmount: numeric('base_amount').notNull().default('0'),
  serviceFee: numeric('service_fee').notNull().default('0'),
  depositAmount: numeric('deposit_amount').notNull().default('0'),
  totalAmount: numeric('total_amount').notNull().default('0'),
  durationUnits: integer('duration_units').notNull().default(1),
  durationUnit: text('duration_unit').notNull().default('day'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  paymentDeadlineAt: timestamp('payment_deadline_at', { withTimezone: true }),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  adminReviewStatus: text('admin_review_status').notNull().default('pending'),
  adminReviewedBy: uuid('admin_reviewed_by').references(() => profiles.id, { onDelete: 'set null' }),
  adminReviewedAt: timestamp('admin_reviewed_at', { withTimezone: true }),
  adminRejectionReason: text('admin_rejection_reason'),
  ownerRespondedAt: timestamp('owner_responded_at', { withTimezone: true }),
  ownerDeclineReason: text('owner_decline_reason'),
  paymentSubmittedAt: timestamp('payment_submitted_at', { withTimezone: true }),
  paymentVerifiedAt: timestamp('payment_verified_at', { withTimezone: true }),
  paymentVerifiedBy: uuid('payment_verified_by').references(() => profiles.id, { onDelete: 'set null' }),
  disputeReason: text('dispute_reason'),
  disputeOpenedAt: timestamp('dispute_opened_at', { withTimezone: true }),
  disputeResolvedAt: timestamp('dispute_resolved_at', { withTimezone: true }),
  checkInPasscodeHash: text('check_in_passcode_hash'),
  checkInPasscodeEncrypted: text('check_in_passcode_encrypted'),
  passcodeAttempts: integer('passcode_attempts').notNull().default(0),
  passcodeExpiresAt: timestamp('passcode_expires_at', { withTimezone: true }),
  checkInAt: timestamp('check_in_at', { withTimezone: true }),
  checkOutAt: timestamp('check_out_at', { withTimezone: true }),
  returnConfirmedAt: timestamp('return_confirmed_at', { withTimezone: true }),
  disputePeriodEndsAt: timestamp('dispute_period_ends_at', { withTimezone: true }),
  disputeStatus: text('dispute_status').notNull().default('none'), // 'none' | 'opened' | 'in_review' | 'resolved' | 'dismissed'
  disputeRaisedBy: uuid('dispute_raised_by').references(() => profiles.id, { onDelete: 'set null' }),
  payoutStatus: text('payout_status').notNull().default('not_eligible'), // 'not_eligible' | 'eligible' | 'pending' | 'processing' | 'transferred' | 'failed' | 'reversed' | 'on_hold'
  depositStatus: text('deposit_status').notNull().default('none'), // 'none' | 'held' | 'refund_pending' | 'refund_eligible' | 'refunded' | 'disputed' | 'partially_retained'
});

// 7. Agreements (FK: booking_id -> bookings.id ON DELETE CASCADE, unique)
export const agreements = pgTable('agreements', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  listingId: uuid('listing_id').notNull(),
  ownerId: uuid('owner_id').notNull(),
  renterId: uuid('renter_id').notNull(),
  terms: text('terms').notNull(),
  status: text('status').notNull().default('draft'), // 'draft' | 'shared' | 'accepted' | 'cancelled'
  sharedAt: timestamp('shared_at', { withTimezone: true }),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  verificationToken: text('verification_token'), // Introduced in migration 0003
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 8. Payments (FK: booking_id -> bookings.id ON DELETE CASCADE)
export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  ownerId: uuid('owner_id').notNull(),
  renterId: uuid('renter_id').notNull(),
  amount: numeric('amount').notNull(),
  commissionRate: numeric('commission_rate').notNull().default('0'),
  commissionAmount: numeric('commission_amount').notNull().default('0'),
  method: text('method').notNull().default('cash'), // 'cash' | 'bank_transfer' | 'telebirr' | 'chapa' | 'other'
  reference: text('reference').notNull().default(''),
  status: text('status').notNull().default('pending'), // 'pending' | 'submitted' | 'under_review' | 'verified' | 'rejected' | 'refunded'
  chapaCheckoutUrl: text('chapa_checkout_url'),
  chapaTxRef: text('chapa_tx_ref').unique(),
  chapaPaymentMethod: text('chapa_payment_method'),
  bankReferenceNumber: text('bank_reference_number'),
  proofOfPaymentUrl: text('proof_of_payment_url'),
  platformCommissionAmount: numeric('platform_commission_amount').notNull().default('0'),
  ownerPayoutAmount: numeric('owner_payout_amount').notNull().default('0'),
  chapaResponse: jsonb('chapa_response'),
  rawWebhookPayload: jsonb('raw_webhook_payload'),
  webhookReceivedAt: timestamp('webhook_received_at', { withTimezone: true }),
  idempotencyKey: text('idempotency_key').unique(),
  verifiedBy: uuid('verified_by').references(() => profiles.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  adminNotes: text('admin_notes'),
  recordedBy: uuid('recorded_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 9. Reviews (FK: booking_id -> bookings.id ON DELETE CASCADE, unique)
export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  bookingId: uuid('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  listingId: uuid('listing_id').notNull(),
  reviewerId: uuid('reviewer_id').notNull(),
  reviewerName: text('reviewer_name').notNull().default(''),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull().default(''),
  hidden: boolean('hidden').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 10. Favorites (FK: listing_id -> listings.id ON DELETE CASCADE)
export const favorites = pgTable(
  'favorites',
  {
    userId: uuid('user_id').notNull(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.listingId] })],
);

// 11. Reports (FKs: listing_id ON DELETE SET NULL, booking_id ON DELETE SET NULL)
export const reports = pgTable('reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  reporterId: uuid('reporter_id').notNull(),
  listingId: uuid('listing_id').references(() => listings.id, { onDelete: 'set null' }),
  bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
  kind: text('kind').notNull().default('listing'), // 'listing' | 'rental' | 'dispute' | 'support'
  reason: text('reason').notNull(),
  details: text('details').notNull().default(''),
  status: text('status').notNull().default('open'), // 'open' | 'reviewing' | 'resolved' | 'dismissed'
  adminNote: text('admin_note').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 12. Subscriptions
export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: uuid('owner_id').notNull(),
  plan: text('plan').notNull(), // 'business_basic' | 'business_pro'
  status: text('status').notNull().default('active'), // 'active' | 'expired' | 'cancelled'
  startsAt: date('starts_at').notNull().defaultNow(),
  endsAt: date('ends_at'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 13. Platform Settings
export const platformSettings = pgTable('platform_settings', {
  id: integer('id').primaryKey().default(1),
  commissionRate: numeric('commission_rate').notNull().default('3'),
  premiumFee: numeric('premium_fee').notNull().default('500'),
  supportEmail: text('support_email').notNull().default('support@faydarent.et'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 14. Audit Logs
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorId: uuid('actor_id'),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 15. Notifications
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  link: text('link'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// 16. Fayda Identities (Authoritative link between FaydaRent profile and Fayda National ID subject)
export const faydaIdentities = pgTable(
  'fayda_identities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    faydaSubHash: text('fayda_sub_hash').notNull(),
    hmacVersion: integer('hmac_version').notNull().default(1),
    faydaLegalName: text('fayda_legal_name').notNull(),
    faydaGender: text('fayda_gender'),
    faydaBirthdate: text('fayda_birthdate'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
    status: text('status').notNull().default('verified'), // 'verified' | 'revoked' | 'suspended'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('uq_fayda_identities_profile_id').on(table.profileId),
    unique('uq_fayda_identities_sub_hash').on(table.faydaSubHash),
  ],
);

// 17. Fayda Verification Transactions (Ephemeral OIDC state management)
export const faydaVerificationTransactions = pgTable(
  'fayda_verification_transactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    state: text('state').notNull().unique(),
    nonce: text('nonce').notNull(),
    codeVerifier: text('code_verifier').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'processing' | 'completed' | 'expired' | 'failed'
    errorCode: text('error_code'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
);

// 18. Listing Change Requests (Moderation lifecycle for approved listings)
export const listingChangeRequests = pgTable('listing_change_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  listingId: uuid('listing_id')
    .notNull()
    .references(() => listings.id, { onDelete: 'cascade' }),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  requestedChanges: jsonb('requested_changes').notNull(),
  adminFeedback: text('admin_feedback'),
  reviewedBy: uuid('reviewed_by').references(() => profiles.id),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// 19. Booking Messages (Temporary in-app privacy-preserving communication)
export const bookingMessages = pgTable(
  'booking_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    senderRole: text('sender_role').notNull(), // 'renter' | 'owner' | 'admin'
    message: text('message').notNull(),
    hasMaskedPii: boolean('has_masked_pii').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_booking_messages_booking_id').on(table.bookingId),
    index('idx_booking_messages_created_at').on(table.createdAt),
  ],
);

// 20. Digital Handover Records (Check-in & Check-out Evidence)
export const handoverRecords = pgTable(
  'handover_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    stage: text('stage').notNull(), // 'check_in' | 'check_out'
    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    confirmedBy: uuid('confirmed_by').references(() => profiles.id, { onDelete: 'set null' }),
    odometerReading: integer('odometer_reading'),
    fuelLevelPercent: integer('fuel_level_percent'),
    conditionNotes: text('condition_notes').notNull().default(''),
    checklistAnswers: jsonb('checklist_answers').notNull().default({}),
    photoUrls: text('photo_urls').array().notNull().default([]),
    passcodeVerified: boolean('passcode_verified').notNull().default(false),
    damageReported: boolean('damage_reported').notNull().default(false),
    damageDescription: text('damage_description'),
    status: text('status').notNull().default('submitted'), // 'submitted' | 'acknowledged' | 'disputed'
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_handover_booking_stage').on(table.bookingId, table.stage),
  ],
);

// 21. Payout Records (Owner Settlement & Financial Audit)
export const payoutRecords = pgTable(
  'payout_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .unique()
      .references(() => bookings.id, { onDelete: 'restrict' }),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    amount: numeric('amount').notNull(),
    currency: text('currency').notNull().default('ETB'),
    status: text('status').notNull().default('not_eligible'), // 'not_eligible' | 'eligible' | 'pending' | 'processing' | 'transferred' | 'failed' | 'reversed' | 'on_hold'
    payoutMethod: text('payout_method').notNull().default('bank_transfer'), // 'bank_transfer' | 'telebirr' | 'cbe_birr'
    accountBankName: text('account_bank_name').notNull().default(''),
    accountHolderName: text('account_holder_name').notNull().default(''),
    accountNumberMasked: text('account_number_masked').notNull().default(''),
    accountDetailsEncrypted: text('account_details_encrypted'),
    idempotencyKey: text('idempotency_key').unique(),
    providerTxReference: text('provider_tx_reference'),
    eligibleAt: timestamp('eligible_at', { withTimezone: true }),
    transferredAt: timestamp('transferred_at', { withTimezone: true }),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_payout_booking_owner').on(table.bookingId, table.ownerId),
  ],
);

// 22. Owner Payout Methods (Secure saved disbursement accounts)
export const ownerPayoutMethods = pgTable(
  'owner_payout_methods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    bankName: text('bank_name').notNull(),
    accountHolderName: text('account_holder_name').notNull(),
    accountNumberMasked: text('account_number_masked').notNull(),
    encryptedAccountNumber: text('encrypted_account_number').notNull(),
    payoutMethod: text('payout_method').notNull().default('bank_transfer'), // 'bank_transfer' | 'telebirr' | 'cbe_birr'
    isDefault: boolean('is_default').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_owner_payout_methods').on(table.ownerId),
  ],
);




