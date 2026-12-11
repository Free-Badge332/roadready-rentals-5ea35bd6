# MyRent Vehicle Rentals

i want to clone it https://github.com/Free-Badge332/myrent-property-manager-9e56b5b9 and run it and use these
SUPABASE_PROJECT_ID="vxuyvctvgaqxmtrmldeq"

SUPABASE_PUBLISHABLE_KEY="sb_publishable_hzFtHRvsE8qaECMvXWjpcg_FXG9BQfE"

SUPABASE_URL="https://vxuyvctvgaqxmtrmldeq.supabase.co"

VITE_SUPABASE_PROJECT_ID="vxuyvctvgaqxmtrmldeq"

VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_hzFtHRvsE8qaECMvXWjpcg_FXG9BQfE"

VITE_SUPABASE_URL="https://vxuyvctvgaqxmtrmldeq.supabase.co"
 in .env files and make sure these is done BUS-06

Booking confirmation flow

Instantly send SMS/email receipts upon booking confirmation.

BUS-07

Vehicle rating & review prompt

Automate review prompts following trip completion.

BUS-08

Cancellation policy visibility

Display terms prominently prior to rental agreement signing.

BUS-09

Multi-language support

Add localized language options for key public pages.

BUS-10

In-app notification center

Users require a dedicated place to review past notifications and updates.

BUS-11

Instant booking option

Allow pre-verified owners to enable instant bookings without manual approval.

BUS-12

Flexible rental durations

Support hourly rentals in addition to daily rates.

BUS-13

Insurance addon options

Integrate optional insurance coverage tiers during checkout.

BUS-14

Promotional codes & discounts

Enable discount code application at checkout.

BUS-15

Renter identity badge

Display verification status badges on user profiles.

BUS-16

Empty search states

Improve recommendations when search results return zero vehicles.

BUS-17

Favorite items synchronization

Sync saved items seamlessly once an unauthenticated user signs in.

BUS-18

Help center & FAQ integration

Embed contextual help links across the booking and listing creation flows. my backend is these files https://github.com/ezadin2/myrent-property-manager-9f0a8778/tree/main/backend

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/fcc289dd-6367-4077-ab5f-3aac98fe6611).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Backend: hosted or local

- Hosted (default): the app talks to `https://roadready-rentals-a86851e7.onrender.com`. On deployed/preview sites calls go through the same-origin proxy `/api/backend`.
- Local backend: `cd backend && bun install && bun run start:dev` (port 3000), then run the frontend with `VITE_LOCAL_API_URL=http://localhost:3000 bun run dev`.
- Local frontend + hosted backend: just `bun run dev` (no variable needed).
