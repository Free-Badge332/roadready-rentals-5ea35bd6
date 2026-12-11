# MyRent clone and verification

- [x] Confirm the app uses `https://roadready-rentals-a86851e7.onrender.com/` and its health/public reads succeed.
- [x] Finish automatic persistence fallback and verify a pre-verified owner can enable instant booking without admin approval, then restore the original setting.

- [x] Add and test the missing backend promo-code validation endpoint for deployment to Render (23 targeted tests; 178 backend tests pass).
- [ ] Verify promo-code Apply against the hosted database after the user deploys the backend (needs Render deployment and database access).
- [x] Inspect the supplied GitHub repository safely and import the frontend and separate NestJS backend.
- [x] Preserve the original `.env` byte-for-byte and retain the existing hosted API and database.
- [x] Preserve the original media and register all eight images with this project.
- [x] Install frontend and backend dependencies without changing the pinned TanStack framework versions.
- [x] Pass 66 frontend tests and 148 backend tests; three optional live-database integration tests skip without local connection strings.
- [x] Verify all 15 app pages, a live listing detail page, 11 rental listings, the healthy API proxy, and restored images.
- [x] Verify demo renter sign-in and existing booking/payment reads.
- [x] Check desktop and mobile layouts; no checked-page console errors, broken images, or mobile horizontal overflow.
- [x] Complete the scoped import review; source inspection confirmed the limitations below, without changing the supplied environment or enabling the optional Cloud adapter.
- [x] Add admin user, role, status and moderation-queue endpoints to the separate backend.
- [ ] Redeploy the separate backend to its hosted server so the admin console can use the new endpoints (needs deployment access).
- [ ] Verify the separate backend with its documented restricted database role: authentication uses unscoped database reads; this deployment is not connected here and requires database/deployment access before changing and validating it.
- [ ] Align and verify optional Cloud handover permissions before enabling that adapter; Cloud is intentionally disconnected, so this is not part of the running hosted-API path.
- [ ] Verify live create/update/delete flows and provider callbacks only with authorization and provider configuration.
- [ ] Live SMS/email receipts still require the existing email domain and SMS provider credentials.
- [ ] Insurance purchases still require the approved insurer, premiums, exclusions, and coverage integration.
