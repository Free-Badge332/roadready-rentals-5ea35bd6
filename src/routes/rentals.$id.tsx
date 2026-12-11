import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { hourlyQuote, discountQuote, canInstantBook } from "@/lib/rental-options";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bath,
  BedDouble,
  Calendar,
  Check,
  Flag,
  Fuel,
  Gauge,
  Heart,
  MapPin,
  Ruler,
  Settings2,
  ShieldCheck,
  ShieldAlert,
  Star,
  UserCog,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/site/PageShell";
import { VerificationBadge } from "@/components/site/VerificationBadge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { bookingQuote, fallbackImage, formatETB, listingImages, unitLabel, withServiceFee, SERVICE_FEE_PERCENT } from "@/lib/listings";
import { listingQuery } from "@/lib/queries";
import { useFavorites } from "@/lib/favorites";
import { findOpenRequest, overlapsReserved } from "@/lib/booking-conflicts";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api-client";
import { AntiFraudBanner } from "@/components/site/AntiFraudBanner";

export const Route = createFileRoute("/rentals/$id")({
  loader: async ({ params, context }) => {
    const l = await context.queryClient.ensureQueryData(listingQuery(params.id));
    if (!l) throw notFound();
    return l;
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.title} — ${loaderData.neighborhood} | FaydaRent` },
          { name: "description", content: `${formatETB(loaderData.price)}/${unitLabel(loaderData.price_unit)} · ${loaderData.neighborhood}, ${loaderData.city}. ${loaderData.description.slice(0, 110)}` },
          { property: "og:title", content: `${loaderData.title} | FaydaRent` },
          { property: "og:description", content: loaderData.description.slice(0, 160) },
          { property: "og:type", content: "website" },
          { name: "twitter:card", content: "summary_large_image" },
          ...(loaderData.images[0]?.startsWith("https://") ? [{ property: "og:image", content: loaderData.images[0] }, { name: "twitter:image", content: loaderData.images[0] }] : []),
        ]
      : [{ title: "Listing unavailable — FaydaRent" }, { name: "robots", content: "noindex" }],
  }),
  notFoundComponent: () => (
    <PageShell>
      <div className="container-page py-24 text-center">
        <h1 className="text-2xl font-bold">This listing is no longer available</h1>
        <Button asChild variant="accent" className="mt-6">
          <Link to="/rentals">Browse rentals</Link>
        </Button>
      </div>
    </PageShell>
  ),
  component: Detail,
});

const field = "mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

// Listings an admin has not approved are visible only to their owner and admins.
function Detail() {
  const l = Route.useLoaderData();
  const { userId, role, loading } = useAuth();
  if (l.status !== "approved" && l.owner_id !== userId && role !== "admin") {
    return (
      <PageShell>
        <div className="container-page py-24 text-center">
          <h1 className="text-2xl font-bold">{loading ? "Loading…" : "This listing is not available"}</h1>
          {!loading && (
            <Button asChild variant="accent" className="mt-6">
              <Link to="/rentals">Browse rentals</Link>
            </Button>
          )}
        </div>
      </PageShell>
    );
  }
  return <DetailBody />;
}

function DetailBody() {
  const l = Route.useLoaderData();
  const fav = useFavorites();
  const [img, setImg] = useState(0);
  const images = listingImages(l);
  const onImgError = (i: number) => (e: React.SyntheticEvent<HTMLImageElement>) => {
    const fb = fallbackImage(l.kind, i);
    if (e.currentTarget.src !== new URL(fb, window.location.href).href) e.currentTarget.src = fb;
  };
  const specs: { icon: typeof Bath; text: string }[] = [];
  if (l.kind === "property") {
    if (l.bedrooms > 0)
      specs.push({ icon: BedDouble, text: `${l.bedrooms} bedroom${l.bedrooms > 1 ? "s" : ""}` });
    if (l.bathrooms > 0)
      specs.push({ icon: Bath, text: `${l.bathrooms} bathroom${l.bathrooms > 1 ? "s" : ""}` });
    if (l.size_sqm) specs.push({ icon: Ruler, text: `${l.size_sqm} m²` });
  } else if (l.kind === "vehicle") {
    if (l.year) specs.push({ icon: Calendar, text: String(l.year) });
    if (l.transmission)
      specs.push({
        icon: Settings2,
        text: l.transmission.charAt(0).toUpperCase() + l.transmission.slice(1),
      });
    if (l.seats) specs.push({ icon: Users, text: `${l.seats} seats` });
    if (l.fuel) specs.push({ icon: Fuel, text: l.fuel.charAt(0).toUpperCase() + l.fuel.slice(1) });
  } else if (l.kind === "equipment") {
    if (l.make) specs.push({ icon: Wrench, text: `${l.make}${l.model ? ` ${l.model}` : ""}` });
    if (l.condition)
      specs.push({ icon: Gauge, text: l.condition.charAt(0).toUpperCase() + l.condition.slice(1) });
    if (l.with_operator) specs.push({ icon: UserCog, text: "Operator included" });
  }

  return (
    <PageShell>
      <div className="container-page py-8">
        <Link to="/rentals" className="text-sm text-muted-foreground hover:text-foreground">
          ← Back to results
        </Link>
        <div className="mt-4 grid gap-3 lg:grid-cols-[2fr_1fr]">
          <img
            key={images[img]}
            src={images[img] ?? images[0]}
            onError={onImgError(img)}
            alt={l.title}
            className="aspect-[16/10] w-full rounded-xl object-cover"
          />
          <div className="grid grid-cols-4 gap-3 lg:grid-cols-2">
            {images.map((s, i) => (
              <button
                key={i}
                onClick={() => setImg(i)}
                aria-label={`Photo ${i + 1}`}
                className={`overflow-hidden rounded-lg border-2 ${i === img ? "border-accent" : "border-transparent"}`}
              >
                <img
                  src={s}
                  onError={onImgError(i)}
                  alt=""
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem]">
          <div className="min-w-0">
            {l.premium && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold uppercase text-accent">
                Featured
              </span>
            )}
            <h1 className="mt-3 text-3xl font-bold">{l.title}</h1>
            <p className="mt-2 flex items-center gap-1 text-muted-foreground">
              <MapPin className="h-4 w-4" />
              {l.neighborhood}, {l.city}
            </p>
            {specs.length > 0 && (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {specs.map(({ icon: Icon, text }) => (
                  <div key={text} className="rounded-lg border border-border bg-card p-3 text-sm">
                    <Icon className="h-4 w-4 text-accent" />
                    <p className="mt-2 font-medium">{text}</p>
                  </div>
                ))}
              </div>
            )}
            <h2 className="mt-10 text-xl font-bold">About this {l.kind}</h2>
            <p className="mt-3 text-muted-foreground">{l.description}</p>
            {l.amenities.length > 0 && (
              <>
                <h2 className="mt-10 text-xl font-bold">Amenities</h2>
                <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {l.amenities.map((a) => (
                    <li key={a} className="flex items-center gap-2 text-sm">
                      <Check className="h-4 w-4 text-accent" />
                      {a}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h2 className="mt-10 text-xl font-bold">Rental terms</h2>
            <dl className="mt-3 divide-y divide-border rounded-xl border border-border bg-card text-sm">
              {[
                [l.price_unit === "day" ? "Daily price" : "Monthly rent", formatETB(l.price)],
                ["Deposit", l.deposit ?? "Ask owner"],
                ...(l.kind === "property" ? [["Furnishing", l.furnishing ?? "—"]] : []),
                [
                  "Minimum duration",
                  `${l.min_term} ${unitLabel(l.price_unit)}${l.min_term > 1 ? "s" : ""}`,
                ],
                ["Listed", new Date(l.created_at).toLocaleDateString()],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between p-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium capitalize">{v}</dd>
                </div>
              ))}
            </dl>
            <Reviews id={l.id} />
          </div>

          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            <div className="rounded-xl border border-border bg-card p-5 shadow-card">
              <p className="font-display text-2xl font-bold">{formatETB(l.price)}<span className="text-sm font-medium text-muted-foreground"> /{unitLabel(l.price_unit)}</span></p>

              {/* BUS-02: PRICING TRANSPARENCY */}
              <div className="mt-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                <p>Base rent: <span className="font-medium text-foreground">{formatETB(l.price)}</span></p>
                <p>Platform Service Fee ({SERVICE_FEE_PERCENT}%): <span className="font-medium text-foreground">{formatETB(withServiceFee(l.price).fee)}</span></p>
                <p className="mt-1 font-semibold text-foreground">Estimated total: {formatETB(withServiceFee(l.price).total)}</p>
              </div>

              <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
                <div className="grid h-10 w-10 place-items-center rounded-full bg-primary font-bold text-primary-foreground">
                  {l.owner_name.slice(0, 1)}
                </div>
                <div>
                  <p className="font-semibold">{l.owner_name}</p>
                  <p className="text-xs text-muted-foreground">{"Owner"}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <VerificationBadge status={l.owner_verified ? "verified" : "not_verified"} />
                {l.status === "approved" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Listing reviewed
                  </span>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">ID verification confirms identity. Contact details are shared only after your request is approved.</p>
              <div className="mt-4 grid gap-2">
                <RequestDialog l={l} />
                <Button variant="outline" onClick={() => void fav.toggle(l.id)}>
                  <Heart className={fav.has(l.id) ? "fill-accent text-accent" : ""} />
                  {fav.has(l.id) ? "Saved" : "Save"}
                </Button>
              </div>
            </div>
            <ReportDialog l={l} />
          </aside>
        </div>
      </div>
    </PageShell>
  );
}

type L = ReturnType<typeof Route.useLoaderData>;

function SignInPrompt({ what }: { what: string }) {
  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">
        Sign in with a verified account to {what}. Every request is linked to a real identity.
      </p>
      <Button asChild variant="accent" className="w-full">
        <Link to="/signin">Sign in or create an account</Link>
      </Button>
    </div>
  );
}

function RequestDialog({ l }: { l: L }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { userId, role, verified } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const daily = l.price_unit === "day";
  const [hourly, setHourly] = useState(false);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [promo, setPromo] = useState<{code: string; percent: number} | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const instant = canInstantBook(Boolean(l.instant_booking), l.owner_verified);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [months, setMonths] = useState(l.min_term || 1);
  const today = new Date().toISOString().slice(0, 10);

  const { data: unavailableRanges = [] } = useQuery({
    queryKey: ["unavailable-dates", l.id],
    queryFn: () => api.getListingUnavailableDates(l.id),
    enabled: open,
  });

  const { data: renterBookings = [] } = useQuery({
    queryKey: ["renter", "bookings", userId],
    queryFn: () => api.getRenterBookings(),
    enabled: !!userId && open,
  });

  const openRequest = findOpenRequest(renterBookings, l.id);

  let calculatedEnd = end;
  if (!hourly && !daily && start) {
    const d = new Date(start);
    d.setMonth(d.getMonth() + Math.max(months, l.min_term || 1));
    d.setDate(d.getDate() - 1);
    calculatedEnd = d.toISOString().slice(0, 10);
  } else if (daily && !end && start) {
    calculatedEnd = start;
  }

  const quote = hourly ? hourlyQuote(Number(l.hourly_rate), startsAt, endsAt) : bookingQuote(l, start, calculatedEnd || start, months);

  let depositAmount = 0;
  if (l.deposit) {
    const parsed = parseFloat(String(l.deposit).replace(/[^0-9.]/g, ""));
    if (!isNaN(parsed) && parsed > 0) depositAmount = parsed;
  }

  const hasConflict = Boolean(
    start &&
      calculatedEnd &&
      unavailableRanges.some(
        (r) => r.startDate <= calculatedEnd && r.endDate >= start,
      ),
  );

  const isListingActive = l.available !== false && l.status === "approved";

  const discount = discountQuote(quote.total, promo?.percent ?? 0);
  const { fee: serviceFee, total: totalWithFee } = withServiceFee(quote.total - discount);
  const finalTotal = totalWithFee + depositAmount;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="accent"
          disabled={!isListingActive}
          title={!isListingActive ? "Listing unavailable" : undefined}
        >
          {isListingActive ? "Request to rent" : "Unavailable"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Rent {l.title}</DialogTitle>
        </DialogHeader>
        {!userId ? (
          <SignInPrompt what="send a rental request" />
        ) : !verified ? (
          <div className="space-y-4 py-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10">
              <ShieldAlert className="h-6 w-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h4 className="font-bold">Fayda National ID Verification Required</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                You must verify your Ethiopian National ID with Fayda before submitting rental
                requests.
              </p>
            </div>
            <Button
              variant="accent"
              className="w-full"
              onClick={() => void navigate({ to: "/verify" })}
            >
              Verify with Fayda Now
            </Button>
          </div>
        ) : l.owner_id === userId ? (
          <p className="text-sm text-muted-foreground">This is your own listing.</p>
        ) : role === "admin" ? (
          <p className="text-sm text-muted-foreground">Admin accounts can't book rentals.</p>
        ) : !isListingActive ? (
          <div className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
            This listing is not currently available for rental requests.
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const phone = String(fd.get("phone")).replace(/\s/g, "");
              if (!/^(\+251|0)?9\d{8}$/.test(phone)) {
                toast.error("Enter a valid Ethiopian phone number, e.g. 09XX XXX XXX");
                return;
              }
              if (!start) { toast.error("Please choose a start date"); return; }
              if (!hourly && daily && !end) { toast.error("Please choose an end date"); return; }
              if (calculatedEnd < start) { toast.error("End date cannot be earlier than start date"); return; }
              if (hasConflict) { toast.error("Selected dates conflict with an existing reservation"); return; }

              if (hourly && quote.units === 0) { toast.error("Choose valid pickup and return times"); return; }
              setBusy(true);
              try {
                const created = await api.createBooking({
                  listingId: l.id,
                  startDate: start,
                  endDate: calculatedEnd,
                  units: hourly || daily ? quote.units : Math.max(months, l.min_term || 1),
                  phone,
                  renterName: String(fd.get("name") ?? ""),
                  message: String(fd.get("msg") ?? "").slice(0, 500),
                  startsAt: hourly && startsAt ? new Date(startsAt).toISOString() : null,
                  endsAt: hourly && endsAt ? new Date(endsAt).toISOString() : null,
                  durationUnit: hourly ? "hour" : l.price_unit,
                  promoCode: promo?.code ?? "",
                  kind: "rental",
                });
                setOpen(false);
                void qc.invalidateQueries({ queryKey: ["renter"] });
                void qc.invalidateQueries({ queryKey: ["unavailable-dates", l.id] });
                const accepted = String(created?.status ?? created?.data?.status ?? "") === "accepted_awaiting_payment";
                toast.success(accepted ? "Instant rental accepted — complete payment" : "Rental request submitted for admin review", {
                  description:
                    accepted ? "Your owner has enabled instant acceptance. Payment is still required to confirm." : "FaydaRent administration will review your request before forwarding it to the owner.",
                });
                void navigate({ to: "/renter", search: { tab: "requests" } });
              } catch (err: unknown) {
                toast.error(err instanceof Error ? err.message : String(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <AntiFraudBanner context="rental_request" className="mb-2" />

            <div className="rounded-md border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground leading-relaxed">
              {instant ? (
                <span className="font-semibold text-foreground">Instant booking — no manual approval needed. Payment confirms your rental.</span>
              ) : (
                <><span className="font-semibold text-foreground">Admin Protected Flow:</span> Your request is reviewed by FaydaRent administration before being forwarded to the owner. Contact info is kept confidential until payment is verified.</>
              )}
            </div>

            <label className="block text-sm font-medium">Your full legal name<input name="name" required placeholder="Full name" className={field} /></label>
            <label className="block text-sm font-medium">Contact phone<input name="phone" required placeholder="09XX XXX XXX" className={field} /></label>

            {l.hourly_rate && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hourly} onChange={event => { setHourly(event.target.checked); setStart(""); setEnd(""); }} />Hourly rental · {formatETB(l.hourly_rate)}/hour</label>}
            {hourly ? <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">Pickup time<input type="datetime-local" required value={startsAt} className={field} onChange={event => { setStartsAt(event.target.value); setStart(event.target.value.slice(0,10)); }} /></label>
              <label className="block text-sm font-medium">Return time<input type="datetime-local" required min={startsAt} value={endsAt} className={field} onChange={event => { setEndsAt(event.target.value); setEnd(event.target.value.slice(0,10)); }} /></label>
            </div> : <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">
                Start date
                <input type="date" min={today} required value={start} onChange={(e) => setStart(e.target.value)} className={field} />
              </label>
              {daily ? (
                <label className="block text-sm font-medium">
                  End date
                  <input type="date" min={start || today} required value={end} onChange={(e) => setEnd(e.target.value)} className={field} />
                </label>
              ) : (
                <label className="block text-sm font-medium">
                  Months (min {l.min_term})
                  <input type="number" min={l.min_term || 1} value={months} onChange={(e) => setMonths(Number(e.target.value))} className={field} />
                </label>
              )}
            </div>}

            {openRequest && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                You already have an open request for this rental. Check its status under My requests
                before sending another.
              </div>
            )}
            {hasConflict && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                ⚠️ The selected dates overlap with an existing reservation. Please choose different
                dates.
              </div>
            )}

            <label className="block text-sm font-medium">
              Message to admin (optional)
              <textarea name="msg" rows={2} className="mt-1 w-full rounded-md border border-input bg-background p-2.5 text-sm" placeholder="Details about your planned rental…" />
            </label>

            <div className="flex gap-2"><input aria-label="Promotional code" placeholder="Promotional code" value={promoCode} className={field} onChange={event => { setPromoCode(event.target.value); setPromo(null); }} /><Button type="button" variant="outline" disabled={checkingPromo || !promoCode.trim()} onClick={async () => { setCheckingPromo(true); try { const result = await api.post<{code: string; percent: number}>("/api/v1/discounts/check", {code: promoCode}); setPromo(result); toast.success("Discount applied"); } catch (error) { toast.error(error instanceof Error ? error.message : "Unable to apply code"); } finally { setCheckingPromo(false); } }}>{checkingPromo ? "Checking…" : "Apply"}</Button></div>
            <section className="border-y border-border py-3"><h3 className="text-sm font-semibold">Cancellation policy</h3><p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{l.cancellation_policy || "Your owner must specify cancellation deadlines, fees and refund terms in the agreement. Review them before signing."}</p><Link to="/help" className="mt-2 inline-block text-sm text-accent">Booking and cancellation help</Link></section>
            {/* CLEAN & TRANSPARENT PRICING BREAKDOWN (BUS-02) */}
            {quote.units > 0 && (
              <div className="rounded-lg border border-border bg-muted/60 p-4 text-sm space-y-2">
                <p className="font-semibold mb-2 text-foreground">Pricing Breakdown</p>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Base rent ({quote.units} {hourly ? "hour" : unitLabel(l.price_unit)}{quote.units > 1 ? "s" : ""})</span>
                  <span className="font-medium">{formatETB(quote.total)}</span>
                </div>
                {depositAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Refundable security deposit</span>
                    <span className="font-medium">{formatETB(depositAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Platform Service Fee ({SERVICE_FEE_PERCENT}%)</span>
                  <span className="font-medium">{formatETB(serviceFee)}</span>
                </div>
                {discount > 0 && <div className="flex justify-between text-accent"><span>Discount ({promo?.code})</span><span>−{formatETB(discount)}</span></div>}
                <div className="flex justify-between border-t border-border pt-2 mt-2 font-bold text-lg text-foreground">
                  <span>Total to Pay</span>
                  <span className="text-accent">{formatETB(finalTotal)}</span>
                </div>
                <p className="text-[11px] text-muted-foreground italic mt-2">
                  {instant
                    ? "Instant booking — no manual approval needed. Payment confirms your rental."
                    : "You will be redirected to secure payment after Admin approval. No hidden fees."}
                </p>
              </div>
            )}

            <Button type="submit" variant="accent" className="w-full" disabled={busy || !start || (!hourly && daily && !end) || hasConflict || (hourly && !quote.units)}>
              {busy ? "Submitting request…" : instant ? "Book instantly" : "Submit Rental Request"}
            </Button>
            {instant && (
              <p className="text-center text-xs text-muted-foreground">Instant booking — no manual approval needed. Payment confirms your rental.</p>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ReportDialog({ l }: { l: L }) {
  const [open, setOpen] = useState(false);
  const { userId } = useAuth();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="flex w-full items-center justify-center gap-2 text-sm text-muted-foreground hover:text-destructive">
          <Flag className="h-4 w-4" />
          Report suspicious listing
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Report this listing</DialogTitle>
        </DialogHeader>
        {!userId ? (
          <SignInPrompt what="report a listing" />
        ) : (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await api.createReport({
                  kind: "listing",
                  listingId: l.id,
                  reason: String(f.get("reason")),
                  details: String(f.get("details") ?? "").slice(0, 2000),
                });
                setOpen(false);
                toast.success("Report sent to our moderation team");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to submit report");
              }
            }}
          >
            <select name="reason" required className={field}>
              <option value="">Choose a reason</option>
              <option>Asked for payment before viewing</option>
              <option>Fake or misleading photos</option>
              <option>Owner identity doubts</option>
              <option>Already rented</option>
            </select>
            <textarea
              name="details"
              rows={3}
              placeholder="Details (optional)"
              className="w-full rounded-md border border-input bg-background p-3 text-sm"
            />
            <Button type="submit" variant="destructive" className="w-full">
              Submit report
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Reviews({ id }: { id: string }) {
  const { data = [] } = useQuery({
    queryKey: ["reviews", id],
    queryFn: () => api.getListingReviews(id),
  });
  const visible = data.filter((r) => (r as { hidden?: boolean }).hidden !== true);
  const avg = visible.length
    ? (visible.reduce((s, r) => s + r.rating, 0) / visible.length).toFixed(1)
    : null;
  return (
    <>
      <h2 className="mt-10 flex items-center gap-2 text-xl font-bold">
        <Star className="h-5 w-5 text-accent" />
        {avg ? `${avg} · ${visible.length} review${visible.length > 1 ? "s" : ""}` : "Reviews"}
      </h2>
      {visible.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No reviews yet. Renters can review after a completed rental.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
          {visible.map((r) => (
            <li key={r.id} className="p-4">
              <p className="text-sm">
                <span className="text-accent">{"★".repeat(r.rating)}</span>
                <span className="text-border">{"★".repeat(5 - r.rating)}</span>{" "}
                <span className="font-medium">{r.reviewer_name}</span>
              </p>
              {r.comment && <p className="mt-1 text-sm text-muted-foreground">{r.comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}