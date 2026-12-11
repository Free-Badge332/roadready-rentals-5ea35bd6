import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, PageHeading } from "@/components/site/PageShell";
import { VerificationBadge } from "@/components/site/VerificationBadge";
import { AntiFraudBanner } from "@/components/site/AntiFraudBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Lock,
  Scale,
  Camera,
  KeyRound,
  AlertTriangle,
  ArrowRight,
  Clock,
  FileText,
  Smartphone,
  Building,
  UserCheck,
  ShieldAlert,
  AlertCircle,
  MessageSquare,
  CheckCircle2,
} from "lucide-react";

export const Route = createFileRoute("/safety")({
  head: () => ({
    meta: [
      { title: "Trust & Safety Center — FaydaRent" },
      {
        name: "description",
        content:
          "How FaydaRent protects owners and renters through Fayda National ID verification, escrow payment custody, digital handovers, dispute arbitration, and anti-fraud guidelines.",
      },
      { property: "og:title", content: "Trust & Safety Center — FaydaRent" },
      {
        property: "og:description",
        content:
          "Learn about our trust architecture: verified identities, escrow security deposits, certified handover photos, Ethiopian scam prevention, and impartial dispute arbitration.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <PageShell>
      <PageHeading
        eyebrow="Trust & Safety Center"
        title="Renting with confidence across Ethiopia"
        intro="FaydaRent safeguards every transaction with Fayda National ID identity verification, escrow payment custody, digital handover evidence, impartial arbitration, and proactive fraud prevention."
      />

      <div className="container-page py-12 space-y-20">
        {/* Top Advisory Banner */}
        <AntiFraudBanner context="general" showLinkToSafety={false} />

        {/* ── 1. Fayda National ID Verification ── */}
        <section id="identity-verification" className="space-y-6">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-accent">
              Identity &amp; Authentication
            </span>
            <h2 className="text-2xl font-bold tracking-tight mt-1">
              Fayda National ID Identity Verification
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              FaydaRent directly interfaces with Ethiopia's National ID Program (Fayda) to
              authenticate the real legal identities of renters and owners while protecting privacy
              through cryptographic zero-PII token matching.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {/* How it works */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent mb-1">
                  <UserCheck className="h-5 w-5" />
                </div>
                <CardTitle className="text-sm font-bold">How Verification Works</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-xs leading-relaxed">
                  Users initiate verification via Fayda authorization. The system checks the
                  authenticated resident registry and receives a verified citizen sub-identifier,
                  confirming the human identity behind the account without exposing private
                  demographic records.
                </CardDescription>
              </CardContent>
            </Card>

            {/* What is verified */}
            <Card className="border-emerald-500/20 bg-emerald-500/5">
              <CardHeader className="pb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 mb-1">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <CardTitle className="text-sm font-bold">What the Platform Verifies</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="text-xs text-muted-foreground space-y-1.5 list-disc pl-4">
                  <li>Authenticated legal full name match.</li>
                  <li>Valid, unique national ID resident credential.</li>
                  <li>Account ownership tied to verified biometric credentials.</li>
                  <li>Prevention of duplicate and fraudulent shadow accounts.</li>
                </ul>
              </CardContent>
            </Card>

            {/* What it does NOT guarantee */}
            <Card className="border-amber-500/20 bg-amber-500/5">
              <CardHeader className="pb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 mb-1">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <CardTitle className="text-sm font-bold">
                  What Verification Does NOT Guarantee
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="text-xs text-muted-foreground space-y-1.5 list-disc pl-4">
                  <li>
                    Does <strong>not</strong> verify legal deed or property title ownership.
                  </li>
                  <li>
                    Does <strong>not</strong> guarantee mechanical soundness or cosmetic condition.
                  </li>
                  <li>
                    Does <strong>not</strong> guarantee future behavioral compliance or solvency.
                  </li>
                  <li>
                    Does <strong>not</strong> replace personal in-person handover inspection.
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Badge Indicators Breakdown */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold">
                Recognizing Legitimate Verification Badges
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    {
                      status: "verified" as const,
                      desc: "Cryptographically verified through Fayda. Real identity confirmed.",
                    },
                    {
                      status: "pending" as const,
                      desc: "Identity credential submitted and currently undergoing platform check.",
                    },
                    {
                      status: "not_verified" as const,
                      desc: "No government identity connected. Proceed with enhanced caution.",
                    },
                    {
                      status: "revoked" as const,
                      desc: "Verification revoked due to policy discrepancy or credential suspension.",
                    },
                  ] as const
                ).map(({ status, desc }) => (
                  <div
                    key={status}
                    className="rounded-xl border border-border p-3.5 space-y-1.5 bg-muted/20"
                  >
                    <VerificationBadge status={status} className="px-2 py-0.5 text-[11px]" />
                    <p className="text-muted-foreground text-[11px] leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* ── 2. Platform-Managed Rental Requests & Payments ── */}
        <section id="managed-rentals" className="space-y-6">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-accent">
              Managed Transactions
            </span>
            <h2 className="text-2xl font-bold tracking-tight mt-1">
              Platform-Managed Rental Requests &amp; Payments
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Every rental on FaydaRent follows a multi-stage security pipeline designed to prevent
              disintermediation, protect confidential contact data, and safeguard financial deposits
              in escrow.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {(
              [
                {
                  step: "1",
                  title: "Admin-Screened Requests",
                  body: "When a renter submits a request, platform administrators review identity credentials, schedule conflicts, and booking terms before forwarding the request to the asset owner.",
                },
                {
                  step: "2",
                  title: "Protected Contact Info",
                  body: "Direct phone numbers and personal contact details remain completely shielded until payment is verified by administration. All pre-payment interactions take place strictly through the platform.",
                },
                {
                  step: "3",
                  title: "Escrow Payment Custody",
                  body: "Rent and security deposits are deposited into FaydaRent escrow custody (via Chapa or verified bank transfer). Owner payouts are released only after confirmed physical handover.",
                },
              ] as const
            ).map(({ step, title, body }) => (
              <Card key={step}>
                <CardContent className="pt-6 space-y-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent/20 text-accent font-bold text-xs">
                    {step}
                  </span>
                  <p className="font-bold text-sm">{title}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* ── 3. Digital Handover Evidence ── */}
        <section id="handover-evidence" className="space-y-6">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-accent">
              Condition Verification
            </span>
            <h2 className="text-2xl font-bold tracking-tight mt-1">Digital Handover Evidence</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Physical asset handovers require mutual verification. Certified condition records and
              multi-angle photos eliminate unfounded damage claims and establish an unalterable
              audit trail.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {(
              [
                {
                  icon: KeyRound,
                  title: "6-Digit Check-in Passcode",
                  body: "The renter generates an encrypted 6-digit passcode on their dashboard, providing it to the owner only in person after inspecting the asset.",
                },
                {
                  icon: Camera,
                  title: "Check-in Condition Photos",
                  body: "The owner uploads multi-angle photos capturing exterior, interior, and pre-existing blemishes before releasing the asset.",
                },
                {
                  icon: FileText,
                  title: "Odometer & Fuel Tracking",
                  body: "For vehicle and machinery rentals, exact odometer readings and fuel tank percentages are cryptographically logged at both exchange points.",
                },
                {
                  icon: Scale,
                  title: "Check-out Comparison",
                  body: "Upon return, return photos are recorded. Arbitrators compare check-out photos against check-in records to objectively assess any reported damage.",
                },
              ] as const
            ).map(({ icon: Icon, title, body }) => (
              <Card key={title}>
                <CardContent className="pt-6 space-y-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 mb-2">
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="font-bold text-sm">{title}</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* ── 4. Dispute and Arbitration Procedures ── */}
        <Card id="dispute-procedures" className="rounded-3xl p-2 lg:p-4 shadow-card">
          <CardHeader className="pb-4">
            <span className="text-xs font-bold uppercase tracking-widest text-accent">
              Resolution &amp; Mediation
            </span>
            <CardTitle className="text-2xl font-bold tracking-tight mt-1">
              Dispute and Arbitration Procedures
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed mt-2">
              FaydaRent provides a binding, impartial arbitration mechanism to resolve disagreements
              over damages, unexpected failures, or contract discrepancies.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  {
                    icon: Clock,
                    label: "1. Filing Deadlines",
                    body: (
                      <>
                        Disputes may be opened during an active rental or within the strict{" "}
                        <strong>24-hour return review window</strong> before security deposits are
                        released.
                      </>
                    ),
                  },
                  {
                    icon: Lock,
                    label: "2. Automatic Custody Freeze",
                    body: "The moment a dispute is opened, owner payouts and renter security deposits are placed on hold in platform escrow.",
                  },
                  {
                    icon: MessageSquare,
                    label: "3. Rebuttal & Discussion",
                    body: "The respondent is notified immediately and can submit rebuttal explanations and counter-photos inside the monitored in-app discussion channel.",
                  },
                  {
                    icon: Scale,
                    label: "4. Binding Settlement Order",
                    body: "Administrators review handover photos, claims, and chat records to issue an order: releasing payout, refunding deposits, or retaining damages.",
                  },
                ] as const
              ).map(({ icon: Icon, label, body }) => (
                <div key={label} className="space-y-2">
                  <div className="font-bold text-xs text-accent flex items-center gap-1.5">
                    <Icon className="h-4 w-4" /> {label}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* ── 5. Ethiopian-Specific Fraud Prevention ── */}
        <section id="ethiopian-fraud" className="space-y-6">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-destructive">
              Fraud Advisory
            </span>
            <h2 className="text-2xl font-bold tracking-tight mt-1">
              Ethiopian-Specific Rental Fraud Prevention
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Rental fraud in Ethiopia frequently exploits informal real estate practices. Protect
              yourself by recognizing common fraudulent patterns.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {(
              [
                {
                  title: "Fake Rental Listings",
                  body: "Scammers copy photos from legitimate real estate projects or hotels and post them at unrealistically cheap rates. Always verify that the lister has completed Fayda ID verification.",
                },
                {
                  title: "Owner Impersonation",
                  body: 'Fraudsters claim to own high-value properties but say they are "currently in the countryside" or "abroad." They demand advance booking deposits before any viewing takes place.',
                },
                {
                  title: 'Unauthorized Brokers ("Delalas")',
                  body: 'Never pay upfront "registration fees" or "viewing charges" to informal intermediaries. FaydaRent does not charge viewing fees, and all payments must flow through official platform escrow.',
                },
              ] as const
            ).map(({ title, body }) => (
              <Card key={title} className="border-destructive/20 bg-destructive/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold text-destructive flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> {title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-foreground/80 leading-relaxed">{body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* ── 6. Telebirr & CBE Birr Payment Safety ── */}
        <section id="payment-scams" className="space-y-6">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400">
              Mobile Banking Security
            </span>
            <h2 className="text-2xl font-bold tracking-tight mt-1">
              Telebirr &amp; CBE Birr Payment Safety Guidelines
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Digital transactions in Ethiopia are targeted by SMS spoofing and altered graphic
              receipts. Understand how to verify genuine payment status.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent mb-1">
                  <Smartphone className="h-5 w-5" />
                </div>
                <CardTitle className="text-sm font-bold">
                  Fake SMS &amp; Receipt Alterations
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="text-xs text-muted-foreground space-y-2 leading-relaxed">
                  <li>
                    <strong>Altered Screenshots:</strong> Scammers use photo editing apps to forge
                    CBE Birr or Telebirr confirmation screens with real names and amounts. Never
                    rely solely on an image sent to your phone.
                  </li>
                  <li>
                    <strong>SMS Spoofing:</strong> Fraudsters send messages from personal phone
                    numbers formatted to look like official bank SMS notifications. Always verify
                    funds directly inside your official bank app.
                  </li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent mb-1">
                  <Building className="h-5 w-5" />
                </div>
                <CardTitle className="text-sm font-bold">
                  Official Platform Payment Accounts
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="text-xs text-muted-foreground space-y-2 leading-relaxed">
                  <li>
                    <strong>Official Channels Only:</strong> Platform payments must only be made
                    through the Chapa gateway or directly into official FaydaRent accounts:
                    <div className="mt-2 rounded-lg bg-muted/40 p-2.5 font-mono text-[11px] text-foreground space-y-1">
                      <div>CBE Account: 1000459201948 (FaydaRent Escrow)</div>
                      <div>Telebirr Till: 982341 (FaydaRent Operations)</div>
                    </div>
                  </li>
                  <li>
                    <strong>"Reverse Payment" Scam:</strong> If an unknown caller claims they
                    "mistakenly sent money" and demands you reverse it immediately, hang up and
                    contact official customer support.
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* ── 7 & 8. OTP Protection + Off-Platform Warnings ── */}
        <div className="grid gap-8 lg:grid-cols-2">
          <Card id="otp-pin-protection">
            <CardHeader className="pb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent mb-1">
                <Lock className="h-5 w-5" />
              </div>
              <CardTitle className="text-sm font-bold">OTP &amp; PIN Safeguards</CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Your credentials are your personal signature. FaydaRent employees and landlords will
                never ask for your private access codes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="text-xs text-muted-foreground space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Never share Fayda OTPs:</strong> SMS one-time pins for National ID
                  verification are strictly private.
                </li>
                <li>
                  <strong>Never share mobile banking PINs:</strong> Keep your Telebirr and CBE Birr
                  passcodes secret.
                </li>
                <li>
                  <strong>Passcode exchange rule:</strong> Rental check-in passcodes must only be
                  shared physically in person after inspecting the asset.
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card id="off-platform-warnings" className="border-destructive/20 bg-destructive/5">
            <CardHeader className="pb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/15 text-destructive mb-1">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <CardTitle className="text-sm font-bold text-destructive">
                Off-Platform Payment Warnings
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed text-foreground/80">
                When a user asks you to transact outside FaydaRent to "save on service fees," you
                forfeit every protection provided by the platform.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="text-xs text-destructive/90 space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Immediate loss of escrow:</strong> Security deposits transferred in cash
                  cannot be recovered by the platform.
                </li>
                <li>
                  <strong>No arbitration coverage:</strong> Platform mediators cannot order payouts
                  or resolve damage claims for external payments.
                </li>
                <li>
                  <strong>No handover audit trail:</strong> Physical inspection records are legally
                  non-binding when payments are unregistered.
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* ── 9. Transparency Matrix ── */}
        <section id="verified-vs-unverified" className="space-y-6">
          <div className="max-w-3xl">
            <span className="text-xs font-bold uppercase tracking-widest text-accent">
              Transparency Matrix
            </span>
            <h2 className="text-2xl font-bold tracking-tight mt-1">
              What FaydaRent Verifies vs. What Remains Unverified
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Transparency is the core of trust. We explicitly differentiate between data confirmed
              by our technical infrastructure and aspects that require your personal vigilance.
            </p>
          </div>

          <Card className="overflow-hidden">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-muted/60 text-muted-foreground font-semibold border-b border-border uppercase tracking-wider text-[11px]">
                    <tr>
                      <th className="p-4">Rental Dimension</th>
                      <th className="p-4 text-emerald-700 dark:text-emerald-300">
                        What FaydaRent Verifies
                      </th>
                      <th className="p-4 text-amber-700 dark:text-amber-300">
                        What Remains Unverified
                      </th>
                      <th className="p-4 text-accent">Recommended User Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(
                      [
                        {
                          dimension: "User Identity",
                          verified:
                            "Cryptographic connection to Ethiopian National ID (Fayda), full legal name, authenticated citizen credential.",
                          unverified:
                            "Personal integrity, criminal records, or off-platform financial credit history.",
                          action:
                            "Inspect the user's verified badge and check community reviews from past rentals.",
                        },
                        {
                          dimension: "Property & Asset",
                          verified:
                            "Listing compliance with platform photo and description guidelines.",
                          unverified:
                            "Legal land deed ownership, subletting permissions, or hidden mechanical faults.",
                          action:
                            "Inspect the property in person and ask to see municipal ownership or registration papers if needed.",
                        },
                        {
                          dimension: "Payments & Deposit",
                          verified:
                            "Exact funds received into platform escrow; transaction codes confirmed via Chapa or bank records.",
                          unverified:
                            "Cash handovers, personal bank transfers, or unverified offline agreements.",
                          action:
                            "Never hand over physical cash or transfer money to personal accounts outside the platform.",
                        },
                        {
                          dimension: "Condition at Handover",
                          verified:
                            "Timestamped multi-angle check-in and check-out photos, odometer/fuel readings, 6-digit passcode match.",
                          unverified:
                            "Internal component wear not captured in photos or defects concealed during meetup.",
                          action:
                            "Test all operational controls, brakes, and appliances before giving your check-in passcode.",
                        },
                      ] as const
                    ).map(({ dimension, verified, unverified, action }) => (
                      <tr key={dimension}>
                        <td className="p-4 font-bold text-foreground">{dimension}</td>
                        <td className="p-4 text-muted-foreground">{verified}</td>
                        <td className="p-4 text-muted-foreground">{unverified}</td>
                        <td className="p-4 text-muted-foreground">{action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* ── CTA Section ── */}
        <section className="rounded-3xl border border-accent/20 bg-accent/5 p-8 lg:p-12 text-center space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">Ready to rent with confidence?</h2>
          <p className="text-sm text-muted-foreground max-w-xl mx-auto">
            Get your Fayda National ID verified in under two minutes to unlock priority booking,
            escrow security deposits, and full platform arbitration protection.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Button asChild variant="accent">
              <Link to="/verify">
                Start Fayda Verification <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/rentals">Find Verified Rentals</Link>
            </Button>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
