<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Imported application
- Preserve the TanStack Start bootstrap and pinned framework versions when importing source, because the preview and published runtime depend on them.
- Keep the supplied Nest backend source separate under backend and default application requests to its existing hosted API, because it cannot run inside the app's Worker runtime.
- Keep the imported Cloud adapter opt-in until database management is connected and its schema and privileged actions are verified, because the supplied publishable key cannot authorize administrative operations.
- Store downloaded media through asset pointers, because binary source imports must remain portable and lightweight.

- Serve bundled public help articles only when the help table is absent, because contextual help must stay available without disguising other database errors.
- Treat missing optional listing columns (hourly_rate, instant_booking, cancellation_policy) as non-fatal after the API saves a listing, because the hosted database schema lacks them and is not managed here.

- Admin governance endpoints live in backend/src/admin with pure rules in admin-rules.ts, because role changes must be testable without a database.
- Promo-code checks live in the backend discounts module and look up only the submitted code over the server's own connection, because renters cannot read promo_codes under its access policies.
- Public listing lists show only status "approved" and available listings (isPubliclyAvailable), and the homepage Featured section shows only admin-set premium listings, because the hosted API returns pending listings too.

## Translation
- Dashboard/admin/safety/verify text is translated at runtime by src/components/site/AutoTranslate.tsx using exact-English keys in src/lib/am-dictionary.ts; add an entry there for any new English UI string, because those pages do not use i18n keys.

- Any signed-in role may open the renter hub (useRoleGate), because every account can rent and renter notifications link there.

## Instant booking
- New bookings start as accepted_awaiting_payment only via backend/src/bookings/instant-booking.ts (listing instant_booking on + owner profile verified + active), because owner verification must be checked server-side at booking time.
- Frontend confirmation copy follows the status the API returns, not the listing flag, because the hosted API may run an older build.

- The backend deploys from its own backend/package.json (Render rootDir: backend, start:prod runs node dist/main), because the repo root package.json is the frontend.
- Instant booking is switched via PATCH /api/v1/listings/:id/instant-booking (verified, active owners; no listing review), because approved-listing edits are review-gated and would otherwise block the setting.
