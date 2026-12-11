import React, { useState } from "react";
import {
  AlertTriangle,
  Camera,
  Landmark,
  MessageSquare,
  Scale,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { api } from "@/lib/api-client";
import { formatETB } from "@/lib/listings";
import { toast } from "sonner";
import { btn, btnAccent, btnDanger } from "./parts";
import { HandoverEvidenceModal } from "./HandoverEvidenceModal";
import { BookingChatModal } from "./BookingChatModal";

export interface AdminArbitrationModalProps {
  booking: any;
  onClose: () => void;
  onSuccess: () => void;
}

export function AdminArbitrationModal({ booking, onClose, onSuccess }: AdminArbitrationModalProps) {
  const [showEvidence, setShowEvidence] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form decision state (strictly typed to ResolveDisputeDto)
  const [action, setAction] = useState<"resolve" | "dismiss">("resolve");
  const [payoutAction, setPayoutAction] = useState<"release" | "hold">("hold");
  const [depositAction, setDepositAction] = useState<"refund" | "retain" | "partial">("refund");
  const [notes, setNotes] = useState("");

  const title = booking?.listing?.title || booking?.listing_title || "Rental Asset";

  // Parse claim details
  const rawReason = booking?.dispute_reason || "Rental dispute under arbitration.";
  let category = "Rental Dispute";
  let description = rawReason;
  let claimedAmount: string | null = null;

  if (rawReason.includes(": ")) {
    const colonIndex = rawReason.indexOf(": ");
    category = rawReason.substring(0, colonIndex);
    description = rawReason.substring(colonIndex + 2);
  }

  const claimedMatch = description.match(/\[Claimed Amount: (ETB [\d,.]+)\]/);
  if (claimedMatch) {
    claimedAmount = claimedMatch[1];
    description = description.replace(/\[Claimed Amount: ETB [\d,.]+\]\s*/, "");
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!notes.trim()) {
      toast.error("Please provide formal arbitration notes explaining this decision.");
      return;
    }

    setSubmitting(true);
    try {
      await api.resolveDispute(booking.id, {
        action,
        notes: notes.trim(),
        ...(action === "resolve" ? { payoutAction, depositAction } : {}),
      });

      toast.success(
        action === "resolve"
          ? "Dispute successfully adjudicated and settlement instructions updated."
          : "Dispute dismissed. Standard contract terms remain in effect.",
      );
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit dispute resolution");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
        <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-2xl my-8">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">FaydaRent Arbitration Workspace</h3>
                <p className="text-xs text-muted-foreground">
                  Adjudicate Dispute #{booking.id.substring(0, 8)} · {title}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-5 space-y-4 text-xs">
            {/* Booking & Financial Dossier */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Left Column: Parties */}
              <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                <span className="font-bold text-xs flex items-center gap-1.5 text-foreground">
                  <User className="h-4 w-4 text-muted-foreground" /> Contract Parties
                </span>
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">Renter:</span>{" "}
                    <span className="font-semibold text-foreground">
                      {booking.renter_name || booking.renter?.full_name || "Renter"}
                    </span>
                    {booking.renter_fayda_verified && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        <ShieldCheck className="h-3 w-3" /> Fayda Verified
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Owner:</span>{" "}
                    <span className="font-semibold text-foreground">
                      {booking.listing?.owner_name ||
                        booking.owner_name ||
                        booking.listing?.owner?.full_name ||
                        "Asset Owner"}
                    </span>
                    {(booking.listing?.owner_verified || booking.owner_fayda_verified) && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                        <ShieldCheck className="h-3 w-3" /> Fayda Verified
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Rental Dates:</span>{" "}
                    {booking.start_date} → {booking.end_date}
                  </div>
                </div>
              </div>

              {/* Right Column: Escrow Custody */}
              <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                <span className="font-bold text-xs flex items-center gap-1.5 text-foreground">
                  <Landmark className="h-4 w-4 text-accent" /> Escrow & Custody
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Base Rent</span>
                    <span className="font-bold text-foreground">
                      {formatETB(booking.base_amount ?? booking.total ?? 0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">
                      Security Deposit
                    </span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {formatETB(booking.deposit_amount ?? 0)}
                    </span>
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground pt-1 border-t border-border">
                  Payout Status:{" "}
                  <span className="font-bold text-destructive uppercase">
                    {booking.payout_status || "on_hold"}
                  </span>
                </div>
              </div>
            </div>

            {/* Dispute Claim Dossier */}
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-destructive flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4" /> Formal Dispute Claim
                </span>
                <span className="rounded bg-destructive/15 px-2 py-0.5 text-[10px] font-bold text-destructive">
                  {category}
                </span>
              </div>
              {claimedAmount && (
                <div className="inline-block rounded-md bg-destructive/15 px-2 py-1 text-xs font-bold text-destructive">
                  Claimed Amount: {claimedAmount}
                </div>
              )}
              <p className="text-xs text-foreground leading-relaxed whitespace-pre-wrap mt-1">
                {description}
              </p>
            </div>

            {/* Evidence & Discussion Triggers */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={btn} onClick={() => setShowEvidence(true)}>
                <Camera className="h-3.5 w-3.5" /> Inspect Digital Handover Photos
              </button>
              <button type="button" className={btnAccent} onClick={() => setShowChat(true)}>
                <MessageSquare className="h-3.5 w-3.5" /> Review In-App Communication
              </button>
            </div>

            {/* Formal Adjudication Decision Form */}
            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-border bg-card p-4 space-y-4 pt-4 mt-2"
            >
              <div className="border-b border-border pb-2">
                <h4 className="font-bold text-xs text-foreground">
                  Arbitration Decision & Settlement Order
                </h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Select resolution outcome and ledger fund distribution supported by platform
                  escrow.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Arbitration Action <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={action}
                    onChange={(e) => setAction(e.target.value as "resolve" | "dismiss")}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-hidden"
                    required
                  >
                    <option value="resolve">Resolve Dispute (With Settlement)</option>
                    <option value="dismiss">Dismiss Dispute (Enforce Original Terms)</option>
                  </select>
                </div>

                {action === "resolve" && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Owner Rental Payout
                      </label>
                      <select
                        value={payoutAction}
                        onChange={(e) => setPayoutAction(e.target.value as "release" | "hold")}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-hidden"
                      >
                        <option value="release">Release Payout to Owner (Schedule in 24h)</option>
                        <option value="hold">Hold Payout on Platform (Investigate Further)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Security Deposit Settlement
                      </label>
                      <select
                        value={depositAction}
                        onChange={(e) =>
                          setDepositAction(e.target.value as "refund" | "retain" | "partial")
                        }
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-hidden"
                      >
                        <option value="refund">Refund Deposit to Renter (No Damage Proven)</option>
                        <option value="retain">Retain Deposit for Owner (Confirmed Damage)</option>
                        <option value="partial">Partial Retention / Split Assessment</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Arbitration Rationale & Settlement Notes{" "}
                  <span className="text-destructive">*</span>
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detail the findings from check-in/check-out inspection records, photo evidence, and contract terms explaining this arbitration outcome…"
                  className="w-full rounded-lg border border-border bg-background p-2.5 text-xs focus:border-accent focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <button type="button" onClick={onClose} disabled={submitting} className={btn}>
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={action === "resolve" ? btnAccent : btnDanger}
                >
                  {submitting
                    ? "Adjudicating…"
                    : action === "resolve"
                      ? "Confirm Resolution Settlement"
                      : "Confirm Dismissal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Sub-modals */}
      {showEvidence && (
        <HandoverEvidenceModal bookingId={booking.id} onClose={() => setShowEvidence(false)} />
      )}

      {showChat && (
        <BookingChatModal
          bookingId={booking.id}
          listingTitle={`Arbitration Review: ${title}`}
          onClose={() => setShowChat(false)}
        />
      )}
    </>
  );
}
