import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/database.types";
import { builtInHelpArticles } from "@/lib/help-articles";

const input = z.object({
  path: z.string().max(500),
  method: z.enum(["GET", "POST", "PATCH", "PUT", "DELETE"]),
  body: z.unknown().optional(),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});
const UUID = z.string().uuid();
const RESERVED = ["accepted", "accepted_awaiting_payment", "payment_submitted", "confirmed", "approved", "active"];
const ACTIVE_CHAT = ["confirmed", "active", "completed", "disputed"];
const ROLE_PERMISSIONS = {
  admin: ["manage_users", "moderate_listings", "review_bookings", "verify_payments", "resolve_disputes", "manage_payouts", "manage_content"],
  owner: ["manage_listings", "respond_bookings", "draft_agreements", "manage_payout_methods"],
  renter: ["create_bookings", "save_favorites", "pay_bookings", "accept_agreements", "review_completed_rentals"],
} as const;

type AnyRecord = Record<string, any>;
const unwrap = (result: { data: any; error: { message: string } | null }): any => {
  if (result["error"]) throw new Error(result["error"].message);
  return result["data"];
};
const one = (result: { data: any; error: { message: string } | null }): any => {
  const value = unwrap(result);
  if (!value) throw new Error("The requested record was not found.");
  return value;
};
const body = (value: unknown): AnyRecord => z.record(z.string(), z.unknown()).parse(value ?? {});
const pageInfo = (total: number, params: AnyRecord) => {
  const limit = Math.max(1, Math.min(100, Number(params["limit"] ?? 20)));
  const page = Math.max(1, Number(params["page"] ?? 1));
  const offset = Math.max(0, Number(params["offset"] ?? (page - 1) * limit));
  return { total, page, limit, offset, total_pages: Math.ceil(total / limit), has_next: offset + limit < total, has_prev: offset > 0 };
};
const hasRole = async (db: any, userId: string, role: "admin" | "owner" | "renter") => {
  const { data, error } = await db.rpc("has_role", { _user_id: userId, _role: role });
  if (error) throw new Error(error.message);
  return Boolean(data);
};
const maskContactInfo = (text: string) => {
  const masked = text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[email protected by FaydaRent]")
    .replace(/(?:\+?251|0)?[ -]?[79](?:[ -]?\d){8}\b/g, "[phone protected by FaydaRent]");
  return { masked, changed: masked !== text };
};
const randomToken = (bytes = 32) => {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};
const digest = async (value: string) => {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(hash))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};
const encryptionKey = async (secret: string) => {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
};
const encryptText = async (value: string, secret: string) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(secret), new TextEncoder().encode(value));
  return `${btoa(String.fromCharCode(...iv))}.${btoa(String.fromCharCode(...new Uint8Array(encrypted)))}`;
};
const decryptText = async (value: string, secret: string) => {
  const [ivPart, encryptedPart] = value["split"](".");
  if (!ivPart || !encryptedPart) throw new Error("Stored passcode is invalid.");
  const decode = (part: string) => Uint8Array.from(atob(part), (char) => char.charCodeAt(0));
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(ivPart) }, await encryptionKey(secret), decode(encryptedPart));
  return new TextDecoder().decode(decrypted);
};
const listingFields = (value: AnyRecord) => {
  const allowed = ["kind", "category", "title", "description", "city", "neighborhood", "price", "price_unit", "bedrooms", "bathrooms", "size_sqm", "furnishing", "amenities", "min_term", "deposit", "make", "model", "year", "transmission", "fuel", "seats", "condition", "with_operator", "images", "status", "available", "specifications", "contact_phone", "hourly_rate", "instant_booking", "cancellation_policy"];
  return Object.fromEntries(allowed.filter((key) => value[key] !== undefined).map((key) => [key, value[key]]));
};

/** Public reads use the publishable client and never bypass row permissions. */
export const publicCloudRequest = createServerFn({ method: "GET" })
  .inputValidator(input)
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"] ?? import.meta.env["VITE_SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("The rental service is not configured.");

    const db = createClient<Database>(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (target, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(target, { ...init, headers });
      } },
    });
    if (data.path === "/api/v1/health") { unwrap(await db.from("categories").select("id").limit(1)); return {status: "ok", timestamp: new Date().toISOString(), uptime: 0, environment: "cloud", version: "1.0.0", database: "connected"}; }
    if (data.method !== "GET") throw new Error("Sign in to continue.");
    if (data.path === "/api/v1/help") {
      const result = await db.from("help_articles").select("*").eq("published", true).order("sort").limit(200);
      if (result.error?.code === "PGRST205" || result.error?.code === "42P01") return builtInHelpArticles;
      return unwrap(result);
    }
    if (data.path === "/api/v1/categories") return unwrap(await db.from("categories").select("*").eq("active", true).order("sort").limit(100));
    if (data.path === "/api/v1/listings") {
      const params = data.params ?? {};
      let query = db.from("listings").select("*").eq("status", "approved");
      if (params["kind"]) query = query.eq("kind", String(params["kind"]));
      if (params["category"]) query = query.eq("category", String(params["category"]));
      if (params["city"]) query = query.eq("city", String(params["city"]));
      if (params["neighborhood"]) query = query.eq("neighborhood", String(params["neighborhood"]));
      if (params["minPrice"] !== undefined) query = query.gte("price", Number(params["minPrice"]));
      if (params["maxPrice"] !== undefined) query = query.lte("price", Number(params["maxPrice"]));
      if (params["bedrooms"] !== undefined) query = query.gte("bedrooms", Number(params["bedrooms"]));
      if (params["bathrooms"] !== undefined) query = query.gte("bathrooms", Number(params["bathrooms"]));
      if (params["furnishing"]) query = query.eq("furnishing", String(params["furnishing"]));
      if (params["verifiedOnly"]) query = query.eq("owner_verified", true);
      if (params["available"] !== undefined) query = query.eq("available", Boolean(params["available"]));
      if (params["q"]) query = query.or(`title.ilike.%${String(params["q"]).replaceAll(",", " ")}%,description.ilike.%${String(params["q"]).replaceAll(",", " ")}%,neighborhood.ilike.%${String(params["q"]).replaceAll(",", " ")}%`);
      const sort = params["sort"] === "price_asc" ? "price" : params["sort"] === "price_desc" ? "price" : "created_at";
      return unwrap(await query.order(sort, { ascending: params["sort"] === "price_asc" }).limit(Math.min(200, Number(params["limit"] ?? 200))));
    }
    const listing = data.path.match(/^\/api\/v1\/listings\/([\w-]+)$/);
    if (listing?.[1]) return one(await db.from("listings").select("*").eq("id", UUID.parse(listing[1])).eq("status", "approved").maybeSingle());
    const reviews = data.path.match(/^\/api\/v1\/reviews\/listing\/([\w-]+)$/);
    if (reviews?.[1]) return unwrap(await db.from("reviews").select("id,listing_id,reviewer_name,rating,comment,created_at").eq("listing_id", UUID.parse(reviews[1])).eq("hidden", false).order("created_at", { ascending: false }).limit(100));
    throw new Error("This public service does not exist.");
  });

/** Preserves the app's REST-shaped contracts while enforcing Cloud access rules. */
export const privateCloudRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    const db = context.supabase as any;
    const userId = context.userId;
    const params = data.params ?? {};
    const privileged = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin as any;
    const requireAdmin = async () => {
      if (!(await hasRole(db, userId, "admin"))) throw new Error("Administrator access is required.");
      return privileged();
    };
    const notify = async (user_id: string | null, title: string, message: string, link = "/dashboard") => {
      if (!user_id) return;
      const admin = await privileged();
      await admin.from("notifications").insert({ user_id, title, body: message, link });
    };
    const audit = async (action: string, entity: string, entity_id: string, details: AnyRecord = {}) => {
      const admin = await privileged();
      await admin.from("audit_logs").insert({ actor_id: userId, action, entity, entity_id, details });
    };
    const encryptionSecret = () => process.env["DATA_ENCRYPTION_KEY"] ?? process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";

    if (data.path === "/api/v1/discounts/check" && data.method === "POST") {
      const code = z.string().trim().min(1).max(50).parse(body(data.body)["code"]).toUpperCase();
      const { data: rows, error } = await (db as any).rpc("check_promo_code", { _code: code });
      const promo = Array.isArray(rows) ? rows[0] : null;
      if (error || !promo) throw new Error("This code is invalid or expired.");
      return { code: String(promo.code), percent: Number(promo.percent) };
    }
    if (data.path === "/api/v1/favorites" && data.method === "GET") {
      return (unwrap(await db.from("favorites").select("listing_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(1000)) ?? []).map((row: AnyRecord) => row["listing_id"]);
    }
    const favorite = data.path.match(/^\/api\/v1\/favorites\/([\w-]+)$/);
    if (favorite?.[1]) {
      const listingId = UUID.parse(favorite[1]);
      if (data.method === "POST") { unwrap(await db.from("favorites").upsert({ user_id: userId, listing_id: listingId }, { onConflict: "user_id,listing_id", ignoreDuplicates: true })); return null; }
      if (data.method === "DELETE") { unwrap(await db.from("favorites").delete().eq("user_id", userId).eq("listing_id", listingId)); return null; }
    }

    if (data.path === "/api/v1/listings" && data.method === "POST") {
      if (!(await hasRole(db, userId, "owner")) && !(await hasRole(db, userId, "admin"))) throw new Error("Only owner accounts can publish listings.");
      const values = listingFields(body(data.body));
      const result = one(await db.from("listings").insert({ ...values, owner_id: userId }).select().single());
      await audit("listing.create", "listing", result["id"], { title: result["title"] });
      return result;
    }
    if (data.path === "/api/v1/listings/owner" && data.method === "GET") return unwrap(await db.from("listings").select("*").eq("owner_id", userId).order("created_at", { ascending: false }).limit(200));
    if (data.path === "/api/v1/listings/moderation/queue" && data.method === "GET") {
      const admin = await requireAdmin();
      let query = admin.from("listings").select("*", { count: "exact" });
      if (params["status"] && params["status"] !== "all") query = query.eq("status", String(params["status"]));
      for (const field of ["kind", "category", "city", "owner_id", "transmission", "fuel"]) if (params[field] !== undefined) query = query.eq(field, String(params[field]));
      if (params["ownerVerified"] !== undefined) query = query.eq("owner_verified", Boolean(params["ownerVerified"]));
      if (params["changeRequestPending"] !== undefined) query = query.eq("change_request_pending", Boolean(params["changeRequestPending"]));
      if (params["minYear"] !== undefined) query = query.gte("year", Number(params["minYear"]));
      if (params["q"]) query = query.ilike("title", `%${String(params["q"])}%`);
      const pagination = pageInfo(0, params);
      const sort = params["sort"] === "oldest" ? "created_at" : params["sort"] === "price_asc" || params["sort"] === "price_desc" ? "price" : "created_at";
      const result = await query.order(sort, { ascending: params["sort"] === "oldest" || params["sort"] === "price_asc" }).range(pagination.offset, pagination.offset + pagination.limit - 1);
      const rows = unwrap(result) ?? [];
      return { items: rows, pagination: pageInfo(result["count"] ?? rows.length, params) };
    }
    const changeReview = data.path.match(/^\/api\/v1\/listings\/change-requests\/([\w-]+)\/review$/);
    if (changeReview?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const request = one(await admin.from("listing_change_requests").select("*").eq("id", UUID.parse(changeReview[1])).single());
      const payload = body(data.body);
      const action = z.enum(["approve", "reject"]).parse(payload["action"]);
      const approved = action === "approve";
      if (approved) {
        const changes = listingFields(request["requested_changes"] ?? {});
        delete changes["status"];
        unwrap(await admin.from("listings").update(changes).eq("id", request["listing_id"]));
      }
      const result = one(await admin.from("listing_change_requests").update({ status: approved ? "approved" : "rejected", admin_feedback: payload["feedback"] ?? null, reviewed_by: userId, reviewed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", request["id"]).select().single());
      unwrap(await admin.from("listings").update({ change_request_pending: false }).eq("id", request["listing_id"]));
      await notify(request["owner_id"], approved ? "Listing changes approved" : "Listing changes rejected", String(payload["feedback"] ?? (approved ? "Your changes are now live." : "Please review the administrator feedback.")), "/owner");
      return result;
    }
    if (data.path === "/api/v1/listings/change-requests/pending" && data.method === "GET") {
      await requireAdmin();
      return unwrap(await db.from("listing_change_requests").select("*").eq("status", "pending").order("created_at").limit(200));
    }
    const listingChanges = data.path.match(/^\/api\/v1\/listings\/([\w-]+)\/change-requests$/);
    if (listingChanges?.[1] && data.method === "GET") return unwrap(await db.from("listing_change_requests").select("*").eq("listing_id", UUID.parse(listingChanges[1])).order("created_at", { ascending: false }).limit(100));
    const changeRequest = data.path.match(/^\/api\/v1\/listings\/([\w-]+)\/change-request$/);
    if (changeRequest?.[1] && data.method === "POST") {
      const listingId = UUID.parse(changeRequest[1]);
      const listing = one(await db.from("listings").select("id,owner_id,status").eq("id", listingId).single());
      if (listing["owner_id"] !== userId) throw new Error("Only the listing owner can request changes.");
      const requestedChanges = listingFields(body(data.body)["requestedChanges"] as AnyRecord);
      const result = one(await db.from("listing_change_requests").insert({ listing_id: listingId, owner_id: userId, requested_changes: requestedChanges }).select().single());
      unwrap(await db.from("listings").update({ change_request_pending: true }).eq("id", listingId));
      return result;
    }
    const availability = data.path.match(/^\/api\/v1\/listings\/([\w-]+)\/availability$/);
    if (availability?.[1] && data.method === "PATCH") return one(await db.from("listings").update({ available: z.boolean().parse(body(data.body)["available"]) }).eq("id", UUID.parse(availability[1])).eq("owner_id", userId).select().single());
    const moderate = data.path.match(/^\/api\/v1\/listings\/([\w-]+)\/moderate$/);
    if (moderate?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const payload = body(data.body);
      const status = z.enum(["approved", "rejected"]).parse(payload["status"]);
      const result = one(await admin.from("listings").update({ status, rejection_reason: payload["rejectionReason"] ?? null }).eq("id", UUID.parse(moderate[1])).select().single());
      await notify(result["owner_id"], `Listing ${status}`, result["title"], "/owner");
      await audit(`listing.${status}`, "listing", result["id"], { reason: payload["rejectionReason"] ?? null });
      return result;
    }
    const listingItem = data.path.match(/^\/api\/v1\/listings\/([\w-]+)$/);
    if (listingItem?.[1]) {
      const id = UUID.parse(listingItem[1]);
      if (data.method === "PATCH") {
        const payload = listingFields(body(data.body));
        if (await hasRole(db, userId, "admin")) {
          const admin = await privileged();
          return one(await admin.from("listings").update(payload).eq("id", id).select().single());
        }
        return one(await db.from("listings").update(payload).eq("id", id).eq("owner_id", userId).select().single());
      }
      if (data.method === "DELETE") {
        const admin = await hasRole(db, userId, "admin") ? await privileged() : db;
        unwrap(await admin.from("listings").delete().eq("id", id));
        return { success: true };
      }
    }

    if (data.path === "/api/v1/bookings" && data.method === "POST") {
      const payload = body(data.body);
      const listingId = UUID.parse(payload["listingId"] ?? payload["listing_id"]);
      const startDate = z.string().date().parse(payload["startDate"] ?? payload["start_date"]);
      const endDate = z.string().date().parse(payload["endDate"] ?? payload["end_date"]);
      const result = one(await db.from("bookings").insert({ listing_id: listingId, renter_id: userId, start_date: startDate, end_date: endDate, units: Number(payload["units"] ?? 1), starts_at: payload["startsAt"] ?? null, ends_at: payload["endsAt"] ?? null, duration_unit: payload["durationUnit"] ?? "day", promo_code: payload["promoCode"] ?? null, message: String(payload["message"] ?? ""), phone: String(payload["phone"] ?? ""), renter_name: String(payload["renterName"] ?? payload["renter_name"] ?? ""), kind: payload["kind"] === "viewing" ? "viewing" : "rental" }).select().single());
      await notify(userId, result["status"] === "accepted_awaiting_payment" ? "Instant rental accepted" : "Rental request received", result["status"] === "accepted_awaiting_payment" ? "Complete payment to confirm your rental." : "Your rental request is awaiting review.", "/renter?tab=requests");
      return result;
    }
    if (data.path === "/api/v1/bookings/admin" && data.method === "GET") {
      await requireAdmin();
      let query = db.from("bookings").select("*");
      if (params["status"]) query = query.eq("status", String(params["status"]));
      const rows = unwrap(await query.order("created_at", { ascending: false }).limit(Math.min(200, Number(params["limit"] ?? 200)))) ?? [];
      return withBookingRelations(db, rows);
    }
    const unavailable = data.path.match(/^\/api\/v1\/bookings\/listing\/([\w-]+)\/unavailable-dates$/);
    if (unavailable?.[1] && data.method === "GET") {
      const admin = await privileged();
      const rows = unwrap(await admin.from("bookings").select("start_date,end_date").eq("listing_id", UUID.parse(unavailable[1])).in("status", RESERVED).limit(500)) ?? [];
      return rows.map((row: AnyRecord) => ({ startDate: row["start_date"], endDate: row["end_date"] }));
    }
    const scope = data.path.match(/^\/api\/v1\/(bookings|agreements)\/(renter|owner)$/);
    if (data.method === "GET" && scope?.[1] && scope[2]) {
      const table = scope[1];
      const field = scope[2] === "owner" ? "owner_id" : "renter_id";
      const rows = unwrap(await db.from(table).select("*").eq(field, userId).order("created_at", { ascending: false }).limit(200)) ?? [];
      if (table === "agreements") return withListingRelations(db, rows);
      const hydrated = await withBookingRelations(db, rows);
      if (scope[2] === "owner") {
        const admin = await privileged();
        const renterIds = [...new Set(rows.map((row: AnyRecord) => row["renter_id"]))];
        const profiles = renterIds.length ? unwrap(await admin.from("profiles").select("id,full_name,verified").in("id", renterIds)) ?? [] : [];
        return hydrated.map((row: AnyRecord) => {
          const profile = profiles.find((item: AnyRecord) => item["id"] === row["renter_id"]);
          const parts = String(profile["full_name"] ?? row["renter_name"] ?? "Verified Renter").trim().split(/\s+/);
          return { ...row, renter_display_name: parts.length > 1 ? `${parts[0]} ${parts.at(-1)?.[0]}.` : parts[0], renter_fayda_verified: Boolean(profile["verified"]), renter_fayda_assurance_level: "substantial", renter_note: row["message"] };
        });
      }
      return hydrated;
    }
    const adminReview = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/admin-review$/);
    if (adminReview?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const id = UUID.parse(adminReview[1]);
      const booking = one(await admin.from("bookings").select("*").eq("id", id).single());
      const payload = body(data.body);
      const approved = z.enum(["approve", "reject"]).parse(payload["action"]) === "approve";
      const result = one(await admin.from("bookings").update({ status: approved ? "pending_owner_approval" : "rejected_by_admin", admin_review_status: approved ? "approved" : "rejected", admin_reviewed_by: userId, admin_reviewed_at: new Date().toISOString(), admin_rejection_reason: approved ? null : String(payload["rejectionReason"] ?? "") }).eq("id", id).select().single());
      if (approved) await notify(booking["owner_id"], "New rental request", `${booking["renter_name"]} requested your listing.`, "/owner");
      else await notify(booking["renter_id"], "Rental request not approved", String(payload["rejectionReason"] ?? "Please contact support for details."), "/renter");
      await audit(`booking.${approved ? "admin_approved" : "admin_rejected"}`, "booking", id);
      return result;
    }
    const ownerDecision = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/owner-decision$/);
    if (ownerDecision?.[1] && data.method === "PATCH") {
      const id = UUID.parse(ownerDecision[1]);
      const booking = one(await db.from("bookings").select("*").eq("id", id).eq("owner_id", userId).single());
      const payload = body(data.body);
      const accepted = z.enum(["accept", "decline"]).parse(payload["action"]) === "accept";
      const result = one(await db.from("bookings").update({ status: accepted ? "accepted_awaiting_payment" : "declined_by_owner", accepted_at: accepted ? new Date().toISOString() : null, payment_deadline_at: accepted ? new Date(Date.now() + 48 * 3600000).toISOString() : null, owner_responded_at: new Date().toISOString(), owner_decline_reason: accepted ? null : String(payload["declineReason"] ?? ""), owner_note: accepted ? "" : String(payload["declineReason"] ?? "") }).eq("id", id).select().single());
      await notify(booking["renter_id"], accepted ? "Rental request accepted" : "Rental request declined", accepted ? "You can now complete payment." : String(payload["declineReason"] ?? "The owner declined this request."), "/renter");
      return result;
    }
    const submitPayment = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/payment$/);
    if (submitPayment?.[1] && data.method === "POST") {
      const id = UUID.parse(submitPayment[1]);
      const booking = one(await db.from("bookings").select("*").eq("id", id).eq("renter_id", userId).single());
      if (!["accepted_awaiting_payment", "payment_rejected", "approved"].includes(booking["status"])) throw new Error("This booking is not awaiting payment.");
      const payload = body(data.body);
      const admin = await privileged();
      const payment = one(await admin.from("payments").insert({ booking_id: id, owner_id: booking["owner_id"], renter_id: userId, amount: booking["total_amount"] || booking["total"], method: String(payload["method"] ?? "bank_transfer"), reference: String(payload["reference"] ?? payload["tx_ref"] ?? ""), proof_of_payment_url: payload["proofUrl"] ?? payload["proof_url"] ?? null, status: "submitted" }).select().single());
      const result = one(await admin.from("bookings").update({ status: "payment_submitted", payment_submitted_at: new Date().toISOString() }).eq("id", id).select().single());
      await notify(booking["owner_id"], "Payment submitted", "The renter submitted payment for administrator review.", "/owner");
      return { ...result, payment };
    }
    const verifyPayment = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/verify-payment$/);
    if (verifyPayment?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const id = UUID.parse(verifyPayment[1]);
      const booking = one(await admin.from("bookings").select("*").eq("id", id).single());
      const payload = body(data.body);
      const verified = z.enum(["verify", "reject"]).parse(payload["action"]) === "verify";
      const passcode = String(Math.floor(100000 + Math.random() * 900000));
      const paymentUpdate = { status: verified ? "verified" : "rejected", verified_by: userId, verified_at: new Date().toISOString(), admin_notes: String(payload["notes"] ?? "") };
      const payment = await admin.from("payments").select("id").eq("booking_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (payment["data"]?.id) unwrap(await admin.from("payments").update(paymentUpdate).eq("id", payment["data"].id));
      const result = one(await admin.from("bookings").update(verified ? { status: "confirmed", payment_verified_at: new Date().toISOString(), payment_verified_by: userId, confirmed_at: new Date().toISOString(), check_in_passcode_hash: await digest(passcode), check_in_passcode_encrypted: await encryptText(passcode, encryptionSecret()), passcode_attempts: 0, passcode_expires_at: new Date(Date.now() + 30 * 86400000).toISOString(), deposit_status: "held" } : { status: "payment_rejected" }).eq("id", id).select().single());
      await notify(booking["renter_id"], verified ? "Payment verified" : "Payment needs attention", verified ? "Your booking is confirmed and check-in is ready." : String(payload["notes"] ?? "Please review and resubmit your payment."), "/renter");
      await audit(`payment.${verified ? "verified" : "rejected"}`, "booking", id);
      return result;
    }
    const messages = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/messages$/);
    if (messages?.[1]) {
      const bookingId = UUID.parse(messages[1]);
      const booking = one(await db.from("bookings").select("id,status").eq("id", bookingId).single());
      if (!ACTIVE_CHAT.includes(booking["status"])) throw new Error("Chat is unlocked after payment verification.");
      if (data.method === "GET") return unwrap(await db.from("booking_messages").select("*").eq("booking_id", bookingId).order("created_at").limit(500));
      if (data.method === "POST") {
        const masked = maskContactInfo(z.string().trim().min(1).max(3000).parse(body(data.body)["message"]));
        const senderRole = await hasRole(db, userId, "admin") ? "admin" : await hasRole(db, userId, "owner") ? "owner" : "renter";
        return one(await db.from("booking_messages").insert({ booking_id: bookingId, sender_id: userId, sender_role: senderRole, message: masked.masked, has_masked_pii: masked.changed }).select().single());
      }
    }
    const bookingStatus = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/status$/);
    if (bookingStatus?.[1] && data.method === "PATCH") {
      const payload = body(data.body);
      const status = z.string().max(50).parse(payload["status"]);
      return one(await db.from("bookings").update({ status, owner_note: String(payload["ownerNote"] ?? payload["owner_note"] ?? "") }).eq("id", UUID.parse(bookingStatus[1])).select().single());
    }

    if (data.path === "/api/v1/reviews" && data.method === "POST") {
      const payload = body(data.body);
      const bookingId = UUID.parse(payload["bookingId"] ?? payload["booking_id"]);
      const booking = one(await db.from("bookings").select("listing_id,renter_id,status").eq("id", bookingId).single());
      if (booking["renter_id"] !== userId || booking["status"] !== "completed") throw new Error("Only the renter of a completed booking can leave a review.");
      const profile = one(await db.from("profiles").select("full_name").eq("id", userId).single());
      return one(await db.from("reviews").insert({ booking_id: bookingId, listing_id: booking["listing_id"], reviewer_id: userId, reviewer_name: profile["full_name"], rating: z.number().int().min(1).max(5).parse(payload["rating"]), comment: String(payload["comment"] ?? "") }).select().single());
    }
    if (data.path === "/api/v1/reports/renter" && data.method === "GET") return unwrap(await db.from("reports").select("*").eq("reporter_id", userId).order("created_at", { ascending: false }).limit(200));
    if (data.path === "/api/v1/reports" && data.method === "POST") {
      const payload = body(data.body);
      return one(await db.from("reports").insert({ reporter_id: userId, reason: z.string().trim().min(1).max(500).parse(payload["reason"]), details: String(payload["details"] ?? ""), kind: String(payload["kind"] ?? "listing"), listing_id: payload["listingId"] ?? payload["listing_id"] ?? null, booking_id: payload["bookingId"] ?? payload["booking_id"] ?? null }).select().single());
    }

    if (data.path === "/api/v1/agreements" && data.method === "POST") {
      const payload = body(data.body);
      return one(await db.from("agreements").insert({ booking_id: UUID.parse(payload["bookingId"] ?? payload["booking_id"]), terms: z.string().trim().min(10).max(50000).parse(payload["terms"]), owner_id: userId, renter_id: UUID.parse(payload["renterId"] ?? payload["renter_id"]), listing_id: UUID.parse(payload["listingId"] ?? payload["listing_id"]) }).select().single());
    }
    const acceptAgreement = data.path.match(/^\/api\/v1\/agreements\/([\w-]+)\/accept$/);
    if (acceptAgreement?.[1] && data.method === "PATCH") return one(await db.from("agreements").update({ status: "accepted" }).eq("id", UUID.parse(acceptAgreement[1])).eq("renter_id", userId).select().single());
    const agreementItem = data.path.match(/^\/api\/v1\/agreements\/([\w-]+)$/);
    if (agreementItem?.[1]) {
      const id = UUID.parse(agreementItem[1]);
      if (data.method === "GET") return one(await db.from("agreements").select("*").eq("id", id).single());
      if (data.method === "PATCH") {
        const payload = body(data.body);
        const values: AnyRecord = {};
        if (payload["terms"] !== undefined) values["terms"] = z.string().trim().min(10).max(50000).parse(payload["terms"]);
        if (payload["status"] !== undefined) values["status"] = z.enum(["draft", "shared", "accepted", "cancelled"]).parse(payload["status"]);
        return one(await db.from("agreements").update(values).eq("id", id).select().single());
      }
    }

    if (data.path === "/api/v1/auth/fayda/status" && data.method === "GET") {
      const profile = one(await db.from("profiles").select("verification_status,verified").eq("id", userId).single());
      const identity = unwrap(await db.from("fayda_identities").select("fayda_legal_name,verified_at").eq("profile_id", userId).maybeSingle());
      return { verificationStatus: profile["verification_status"], verified: profile["verified"], legalName: identity?.fayda_legal_name, verifiedAt: identity?.verified_at };
    }
    if (data.path === "/api/v1/auth/fayda/initiate" && data.method === "POST") {
      const clientId = process.env["FAYDA_CLIENT_ID"];
      const redirectUri = process.env["FAYDA_REDIRECT_URI"];
      if (!clientId || !redirectUri) throw new Error("Fayda verification is not connected yet. Add the authorized Fayda credentials to enable it.");
      const codeVerifier = randomToken(64);
      const state = randomToken(32);
      const nonce = randomToken(32);
      const expiresAt = new Date(Date.now() + 10 * 60000);
      const admin = await privileged();
      unwrap(await admin.from("fayda_verification_transactions").insert({ profile_id: userId, state, nonce, code_verifier: codeVerifier, expires_at: expiresAt.toISOString() }));
      unwrap(await admin.from("profiles").update({ verification_status: "pending" }).eq("id", userId));
      const query = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: "openid profile", code_challenge: await digest(codeVerifier), code_challenge_method: "S256", nonce, state, display: "page", ui_locales: "en" });
      return { authorizationUrl: `${process.env["FAYDA_AUTHORIZATION_ENDPOINT"] ?? "https://esignet.ida.fayda.et/authorize"}?${query}`, expiresAt: expiresAt.toISOString() };
    }

    if (data.path === "/api/v1/payments/chapa/initialize" && data.method === "POST") {
      const payload = body(data.body);
      const bookingId = UUID.parse(payload["bookingId"]);
      const booking = one(await db.from("bookings").select("*").eq("id", bookingId).eq("renter_id", userId).single());
      if (!["accepted_awaiting_payment", "payment_rejected"].includes(booking["status"])) throw new Error("This booking is not awaiting payment.");
      const txRef = `fr_${bookingId.replaceAll("-", "").slice(0, 10)}_${Date.now()}`;
      const secret = process.env["CHAPA_SECRET_KEY"];
      let checkoutUrl = `https://checkout.chapa.co/checkout/test/${txRef}`;
      let isSandbox = true;
      if (secret) {
        const profile = one(await db.from("profiles").select("full_name,email,phone").eq("id", userId).single());
        const names = String(profile["full_name"] || "FaydaRent Renter").trim().split(/\s+/);
        const response = await fetch(`${process.env["CHAPA_API_URL"] ?? "https://api.chapa.co/v1"}/transaction/initialize`, { method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify({ amount: String(booking["total_amount"] || booking["total"]), currency: "ETB", email: profile["email"], first_name: names[0], last_name: names.slice(1).join(" ") || "User", tx_ref: txRef, return_url: payload["returnUrl"], phone_number: profile["phone"] ?? undefined, customization: { title: "FaydaRent", description: `Booking ${bookingId.slice(0, 8)} payment` } }) });
        const result = await response.json() as AnyRecord;
        if (!response.ok || result["status"] !== "success" || !result["data"]?.checkout_url) throw new Error(typeof result["message"] === "string" ? result["message"] : "Chapa could not initialize payment.");
        checkoutUrl = result["data"].checkout_url;
        isSandbox = false;
      }
      const admin = await privileged();
      const existing = unwrap(await admin.from("payments").select("id").eq("booking_id", bookingId).order("created_at", { ascending: false }).limit(1).maybeSingle());
      const values = { booking_id: bookingId, owner_id: booking["owner_id"], renter_id: userId, amount: booking["total_amount"] || booking["total"], method: "chapa", reference: txRef, chapa_tx_ref: txRef, chapa_checkout_url: checkoutUrl, status: "initiated" };
      if (existing?.id) unwrap(await admin.from("payments").update(values).eq("id", existing.id));
      else unwrap(await admin.from("payments").insert(values));
      return { checkoutUrl, txRef, amount: String(booking["total_amount"] || booking["total"]), currency: "ETB", isSandbox };
    }
    const chapaVerify = data.path.match(/^\/api\/v1\/payments\/chapa\/verify\/([^/]+)$/);
    if (chapaVerify?.[1] && data.method === "GET") {
      const txRef = z.string().min(5).max(150).parse(chapaVerify[1]);
      const payment = one(await db.from("payments").select("*").eq("chapa_tx_ref", txRef).single());
      const secret = process.env["CHAPA_SECRET_KEY"];
      let paymentMethod = "chapa";
      if (secret) {
        const response = await fetch(`${process.env["CHAPA_API_URL"] ?? "https://api.chapa.co/v1"}/transaction/verify/${encodeURIComponent(txRef)}`, { headers: { Authorization: `Bearer ${secret}` } });
        const result = await response.json() as AnyRecord;
        if (!response.ok || result["status"] !== "success") throw new Error("Chapa has not verified this payment.");
        if (result["data"]?.currency !== "ETB" || Number(result["data"]?.amount) !== Number(payment["amount"])) throw new Error("The verified payment amount or currency does not match.");
        paymentMethod = result["data"]?.method ?? "chapa";
      }
      const admin = await privileged();
      unwrap(await admin.from("payments").update({ status: "provider_verified", chapa_payment_method: paymentMethod }).eq("id", payment["id"]));
      const booking = one(await admin.from("bookings").update({ status: "payment_submitted", payment_submitted_at: new Date().toISOString() }).eq("id", payment["booking_id"]).select().single());
      return { txRef, status: "provider_verified", bookingStatus: booking["status"], amount: String(payment["amount"]), paymentMethod };
    }

    const passcode = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/handover-passcode$/);
    if (passcode?.[1] && data.method === "GET") {
      const booking = one(await db.from("bookings").select("*").eq("id", UUID.parse(passcode[1])).single());
      if (booking["owner_id"] !== userId && !(await hasRole(db, userId, "admin"))) throw new Error("Only the owner can view the handover passcode.");
      if (!booking["check_in_passcode_encrypted"]) throw new Error("The passcode is created after payment verification.");
      return { passcode: await decryptText(booking["check_in_passcode_encrypted"], encryptionSecret()), attempts_left: Math.max(0, 5 - booking["passcode_attempts"]) };
    }
    const handover = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/handover\/(check-in|check-out)$/);
    if (handover?.[1] && handover[2] && data.method === "POST") {
      const id = UUID.parse(handover[1]);
      const stage = handover[2] === "check-in" ? "check_in" : "check_out";
      const booking = one(await db.from("bookings").select("*").eq("id", id).single());
      const payload = body(data.body);
      const admin = await privileged();
      if (stage === "check_in") {
        if (booking["renter_id"] !== userId || booking["status"] !== "confirmed") throw new Error("Only the renter can check in a confirmed booking.");
        if (booking["passcode_attempts"] >= 5) throw new Error("Maximum passcode attempts exceeded. Contact support.");
        if (await digest(String(payload["passcode"] ?? "")) !== booking["check_in_passcode_hash"]) {
          unwrap(await admin.from("bookings").update({ passcode_attempts: booking["passcode_attempts"] + 1 }).eq("id", id));
          throw new Error("Incorrect handover passcode.");
        }
      } else if (booking["owner_id"] !== userId || booking["status"] !== "active") throw new Error("Only the owner can check out an active booking.");
      const record = one(await admin.from("handover_records").insert({ booking_id: id, stage, recorded_by: userId, confirmed_by: stage === "check_in" ? booking["owner_id"] : booking["renter_id"], odometer_reading: payload["odometerReading"] ?? null, fuel_level_percent: payload["fuelLevelPercent"] ?? null, condition_notes: String(payload["conditionNotes"] ?? ""), checklist_answers: payload["checklistAnswers"] ?? {}, photo_urls: payload["photoUrls"] ?? [], passcode_verified: stage === "check_in", damage_reported: Boolean(payload["damageReported"]), damage_description: payload["damageDescription"] ?? null }).select().single());
      const result = one(await admin.from("bookings").update(stage === "check_in" ? { status: "active", check_in_at: new Date().toISOString() } : { status: "completed", check_out_at: new Date().toISOString(), return_confirmed_at: new Date().toISOString(), dispute_period_ends_at: new Date(Date.now() + 24 * 3600000).toISOString(), payout_status: payload["damageReported"] ? "on_hold" : "not_eligible", deposit_status: payload["damageReported"] ? "disputed" : "refund_pending" }).eq("id", id).select().single());
      return { ...result, handover: record };
    }
    const handoverRecords = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/handover$/);
    if (handoverRecords?.[1] && data.method === "GET") return unwrap(await db.from("handover_records").select("*").eq("booking_id", UUID.parse(handoverRecords[1])).order("created_at").limit(100));
    const dispute = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/dispute$/);
    if (dispute?.[1] && data.method === "POST") {
      const id = UUID.parse(dispute[1]);
      const booking = one(await db.from("bookings").select("*").eq("id", id).single());
      const payload = body(data.body);
      const admin = await privileged();
      const result = one(await admin.from("bookings").update({ status: "disputed", dispute_status: "opened", dispute_reason: String(payload["reason"] ?? ""), dispute_opened_at: new Date().toISOString(), dispute_raised_by: userId, payout_status: "on_hold", deposit_status: "disputed" }).eq("id", id).select().single());
      unwrap(await db.from("reports").insert({ reporter_id: userId, booking_id: id, kind: "dispute", reason: String(payload["reason"] ?? "Rental dispute"), details: String(payload["details"] ?? "") }));
      return result;
    }
    const resolveDispute = data.path.match(/^\/api\/v1\/bookings\/([\w-]+)\/resolve-dispute$/);
    if (resolveDispute?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const id = UUID.parse(resolveDispute[1]);
      const payload = body(data.body);
      const action = z.enum(["resolve", "dismiss"]).parse(payload["action"]);
      const result = one(await admin.from("bookings").update({ status: "completed", dispute_status: action === "resolve" ? "resolved" : "dismissed", dispute_resolved_at: new Date().toISOString(), payout_status: payload["payoutAction"] === "hold" ? "on_hold" : "eligible", deposit_status: payload["depositAction"] === "retain" ? "partially_retained" : "refund_eligible" }).eq("id", id).select().single());
      await notify(result["renter_id"], "Dispute updated", String(payload["notes"] ?? "The administrator resolved the dispute."), "/renter");
      await notify(result["owner_id"], "Dispute updated", String(payload["notes"] ?? "The administrator resolved the dispute."), "/owner");
      return result;
    }

    if (data.path === "/api/v1/owner/payout-methods" && data.method === "GET") return unwrap(await db.from("owner_payout_methods").select("id,bank_name,account_holder_name,account_number_masked,payout_method,is_default,created_at").eq("owner_id", userId).order("created_at", { ascending: false }).limit(50));
    if (data.path === "/api/v1/owner/payout-methods" && data.method === "POST") {
      const payload = body(data.body);
      const accountNumber = z.string().regex(/^[0-9]{6,32}$/).parse(payload["accountNumber"]);
      return one(await db.from("owner_payout_methods").insert({ owner_id: userId, bank_name: z.string().trim().min(2).max(100).parse(payload["bankName"]), account_holder_name: z.string().trim().min(2).max(150).parse(payload["accountHolderName"]), account_number_masked: `••••${accountNumber.slice(-4)}`, encrypted_account_number: await encryptText(accountNumber, encryptionSecret()), payout_method: String(payload["payoutMethod"] ?? "bank_transfer"), is_default: payload["isDefault"] !== false }).select("id,bank_name,account_holder_name,account_number_masked,payout_method,is_default,created_at").single());
    }
    if (data.path === "/api/v1/owner/payouts" && data.method === "GET") return unwrap(await db.from("payout_records").select("*").eq("owner_id", userId).order("created_at", { ascending: false }).limit(200));
    if (data.path === "/api/v1/admin/payouts" && data.method === "GET") {
      await requireAdmin();
      let query = db.from("payout_records").select("*");
      if (params["status"]) query = query.eq("status", String(params["status"]));
      return unwrap(await query.order("created_at", { ascending: false }).limit(200));
    }
    const disburse = data.path.match(/^\/api\/v1\/admin\/payouts\/([\w-]+)\/disburse$/);
    if (disburse?.[1] && data.method === "POST") {
      const admin = await requireAdmin();
      const payout = one(await admin.from("payout_records").select("*").eq("id", UUID.parse(disburse[1])).single());
      const result = one(await admin.from("payout_records").update({ status: "transferred", transferred_at: new Date().toISOString(), provider_tx_reference: `MANUAL-${randomToken(8)}`, updated_at: new Date().toISOString() }).eq("id", payout.id).select().single());
      unwrap(await admin.from("bookings").update({ payout_status: "transferred" }).eq("id", payout.booking_id));
      await notify(payout.owner_id, "Payout transferred", `ETB ${payout.amount} was marked as transferred.`, "/owner");
      return result;
    }
    const approvePayout = data.path.match(/^\/api\/v1\/admin\/bookings\/([\w-]+)\/approve-handover$/);
    if (approvePayout?.[1] && data.method === "POST") {
      const admin = await requireAdmin();
      const bookingId = UUID.parse(approvePayout[1]);
      const booking = one(await admin.from("bookings").select("*").eq("id", bookingId).single());
      const payment = one(await admin.from("payments").select("*").eq("booking_id", bookingId).order("created_at", { ascending: false }).limit(1).maybeSingle());
      const payout = one(await admin.from("payout_records").upsert({ booking_id: bookingId, owner_id: booking["owner_id"], amount: payment["owner_payout_amount"] || payment["amount"], status: "eligible", eligible_at: new Date().toISOString() }, { onConflict: "booking_id" }).select().single());
      unwrap(await admin.from("bookings").update({ payout_status: "eligible", deposit_status: "refund_eligible" }).eq("id", bookingId));
      await notify(booking["owner_id"], "Payout eligible", "Your rental handover was approved for settlement.", "/owner");
      return payout;
    }

    if (data.path === "/api/v1/admin/roles/permissions" && data.method === "GET") {
      await requireAdmin();
      return { roles: ["admin", "owner", "renter"], matrix: ROLE_PERMISSIONS };
    }
    if (data.path === "/api/v1/admin/users" && data.method === "GET") {
      const admin = await requireAdmin();
      let query = admin.from("profiles").select("*", { count: "exact" });
      if (params["q"]) query = query.or(`full_name.ilike.%${String(params["q"])}%,email.ilike.%${String(params["q"])}%`);
      if (params["account_status"]) query = query.eq("account_status", String(params["account_status"]));
      if (params["verification_status"]) query = query.eq("verification_status", String(params["verification_status"]));
      const initial = pageInfo(0, params);
      const sort = params["sort"] === "oldest" ? "created_at" : params["sort"] === "name_asc" || params["sort"] === "name_desc" ? "full_name" : "created_at";
      const result = await query.order(sort, { ascending: params["sort"] === "oldest" || params["sort"] === "name_asc" }).range(initial.offset, initial.offset + initial.limit - 1);
      let rows = unwrap(result) ?? [];
      const ids = rows.map((row: AnyRecord) => row["id"]);
      const roleRows = ids.length ? unwrap(await admin.from("user_roles").select("user_id,role").in("user_id", ids)) ?? [] : [];
      if (params["role"]) rows = rows.filter((row: AnyRecord) => roleRows.some((role: AnyRecord) => role["user_id"] === row["id"] && role["role"] === params["role"]));
      const items = rows.map((row: AnyRecord) => ({ ...row, roles: roleRows.filter((role: AnyRecord) => role["user_id"] === row["id"]).map((role: AnyRecord) => role["role"]), permissions: [] }));
      return { items, pagination: pageInfo(result["count"] ?? items.length, params) };
    }
    const adminUserRoles = data.path.match(/^\/api\/v1\/admin\/users\/([\w-]+)\/roles$/);
    if (adminUserRoles?.[1] && data.method === "GET") {
      const admin = await requireAdmin();
      const profile = one(await admin.from("profiles").select("*").eq("id", UUID.parse(adminUserRoles[1])).single());
      const roles = unwrap(await admin.from("user_roles").select("role").eq("user_id", profile["id"])) ?? [];
      return { ...profile, roles: roles.map((row: AnyRecord) => row["role"]), permissions: [] };
    }
    const adminUserRole = data.path.match(/^\/api\/v1\/admin\/users\/([\w-]+)\/role$/);
    if (adminUserRole?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const targetId = UUID.parse(adminUserRole[1]);
      if (targetId === userId) throw new Error("You cannot change your own role.");
      const payload = body(data.body);
      const mode = String(payload["mode"] ?? "replace");
      const roles = z.array(z.enum(["admin", "owner", "renter"])).min(1).parse(payload["roles"] ?? [payload["role"] ?? "renter"]);
      if (mode === "replace") unwrap(await admin.from("user_roles").delete().eq("user_id", targetId));
      if (mode === "revoke") unwrap(await admin.from("user_roles").delete().eq("user_id", targetId).in("role", roles));
      else unwrap(await admin.from("user_roles").upsert(roles.map((role) => ({ user_id: targetId, role })), { onConflict: "user_id,role", ignoreDuplicates: true }));
      await audit("role.update", "user", targetId, { roles, mode });
      return { success: true, roles };
    }
    const adminUserStatus = data.path.match(/^\/api\/v1\/admin\/users\/([\w-]+)\/status$/);
    if (adminUserStatus?.[1] && data.method === "PATCH") {
      const admin = await requireAdmin();
      const targetId = UUID.parse(adminUserStatus[1]);
      if (targetId === userId) throw new Error("You cannot suspend your own account.");
      const payload = body(data.body);
      const accountStatus = z.enum(["active", "suspended"]).parse(payload["account_status"]);
      const result = one(await admin.from("profiles").update({ account_status: accountStatus }).eq("id", targetId).select().single());
      await notify(targetId, "Account status updated", `Your account is now ${accountStatus}.`, "/dashboard");
      await audit("account.status", "user", targetId, { account_status: accountStatus, reason: payload["reason"] ?? null });
      return result;
    }

    throw new Error("This action is not available. No booking or payment was changed.");
  });

async function withListingRelations(db: any, rows: AnyRecord[]): Promise<AnyRecord[]> {
  const ids = [...new Set(rows.map((row) => row["listing_id"]).filter(Boolean))];
  const listings = ids.length ? unwrap(await db.from("listings").select("*").in("id", ids).limit(200)) ?? [] : [];
  return rows.map((row) => ({ ...row, listing: listings.find((listing: AnyRecord) => listing["id"] === row["listing_id"]) ?? null }));
}
async function withBookingRelations(db: any, rows: AnyRecord[]) {
  const withListings = await withListingRelations(db, rows);
  const ids = rows.map((row) => row["id"]);
  const payments = ids.length ? unwrap(await db.from("payments").select("*").in("booking_id", ids).order("created_at", { ascending: false }).limit(500)) ?? [] : [];
  return withListings.map((row) => ({ ...row, payment: payments.find((payment: AnyRecord) => payment["booking_id"] === row["id"]) ?? null }));
}
