import React, { useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  Landmark,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { formatETB } from "@/lib/listings";
import { btn, btnAccent } from "./parts";
import { HandoverEvidenceModal } from "./HandoverEvidenceModal";
import { BookingChatModal } from "./BookingChatModal";

export interface DisputeDetailsModalProps {
  booking: any;
  currentUserId?: string;
  isOwner?: boolean;
  onClose: () => void;
}

export function DisputeDetailsModal({
  booking,
  currentUserId,
  isOwner = false,
  onClose,
}: DisputeDetailsModalProps) {
  const [showEvidence, setShowEvidence] = useState(false);
  const [showChat, setShowChat] = useState(false);

  const title = booking?.listing?.title || booking?.listing_title || "Rental Agreement";

  const disputeStatus =
    booking?.dispute_status || (booking?.status === "disputed" ? "in_review" : "none");
  const isResolved = disputeStatus === "resolved";
  const isDismissed = disputeStatus === "dismissed";
  const isInReview = !isResolved && !isDismissed;

  // Parse dispute_reason (often "Category: Details" or "Category: [Claimed: ...] Details")
  const rawReason = booking?.dispute_reason || "Rental dispute under arbitration.";
  let category = "Rental Dispute";
  let description = rawReason;
  let claimedAmount: string | null = null;

  if (rawReason.includes(": ")) {
    const colonIndex = rawReason.indexOf(": ");
    category = rawReason.substring(0, colonIndex);
    description = rawReason.substring(colonIndex + 2);
  }

  // Check if claimed amount is tagged
  const claimedMatch = description.match(/\[Claimed Amount: (ETB [\d,.]+)\]/);
  if (claimedMatch) {
    claimedAmount = claimedMatch[1];
    description = description.replace(/\[Claimed Amount: ETB [\d,.]+\]\s*/, "");
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
        <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-2xl my-8">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                  isResolved
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : isDismissed
                      ? "bg-muted text-muted-foreground"
                      : "bg-destructive/15 text-destructive"
                }`}
              >
                {isResolved ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <ShieldAlert className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="font-bold text-base">Dispute & Arbitration Dossier</h3>
                <p className="text-xs text-muted-foreground">
                  {title} · Booking #{booking.id.substring(0, 8)}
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
            {/* Prominent Status Banner */}
            <div
              className={`rounded-xl border p-3.5 flex items-start gap-3 ${
                isInReview
                  ? "border-orange-500/30 bg-orange-500/10 text-orange-800 dark:text-orange-300"
                  : isResolved
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    : "border-border bg-muted/30 text-muted-foreground"
              }`}
            >
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-sm">
                  {isInReview
                    ? "Under Review by FaydaRent Arbitration"
                    : isResolved
                      ? "Dispute Resolved by Platform Arbitration"
                      : "Dispute Dismissed"}
                </p>
                <p className="text-xs mt-0.5 leading-relaxed opacity-90">
                  {isInReview
                    ? "Platform administrators are actively reviewing contract records, inspection photos, and party statements. Escrow funds remain frozen."
                    : isResolved
                      ? "Arbitration completed. Settlement instructions and escrow disbursements have been recorded."
                      : "Dispute review closed without settlement modification. Contract terms remain enforced."}
                </p>
                {booking.dispute_opened_at && (
                  <p className="text-[11px] mt-1.5 opacity-80 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Filed on {new Date(booking.dispute_opened_at).toLocaleString()}
                  </p>
                )}
              </div>
            </div>

            {/* Contract Parties */}
            <div className="rounded-xl border border-border bg-card p-3.5 space-y-2">
              <span className="font-bold text-xs flex items-center gap-1.5 text-foreground">
                <User className="h-4 w-4 text-muted-foreground" /> Contract Parties
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div>
                  <span className="font-medium text-foreground">Renter:</span>{" "}
                  <span className="font-semibold text-foreground">
                    {booking.renter_name || booking.renter?.full_name || "Renter"}
                  </span>
                  {booking.renter_fayda_verified && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                      <ShieldCheck className="h-3 w-3" /> Verified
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
                      <ShieldCheck className="h-3 w-3" /> Verified
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Financial Custody Overview */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h4 className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
                <Landmark className="h-4 w-4 text-accent" /> Financials Held in Platform Escrow
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="rounded-lg bg-muted/30 p-2.5">
                  <span className="text-[10px] text-muted-foreground block font-medium">
                    Rental Base
                  </span>
                  <span className="font-bold text-xs">
                    {formatETB(booking.base_amount ?? booking.total ?? 0)}
                  </span>
                </div>
                <div className="rounded-lg bg-muted/30 p-2.5">
                  <span className="text-[10px] text-muted-foreground block font-medium">
                    Security Deposit
                  </span>
                  <span className="font-bold text-xs text-amber-600 dark:text-amber-400">
                    {formatETB(booking.deposit_amount ?? 0)}
                  </span>
                </div>
                {claimedAmount && (
                  <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2.5 col-span-2 sm:col-span-1">
                    <span className="text-[10px] text-destructive block font-bold">
                      Claimed Amount
                    </span>
                    <span className="font-bold text-xs text-destructive">{claimedAmount}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-1 border-t border-border">
                <span>
                  Owner Payout Status:{" "}
                  <strong className="text-foreground uppercase">
                    {booking.payout_status || "on_hold"}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Deposit Status:{" "}
                  <strong className="text-foreground uppercase">
                    {booking.deposit_status || "disputed"}
                  </strong>
                </span>
              </div>
            </div>

            {/* Dispute Statement */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground">Dispute Claim Details</span>
                <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                  {category}
                </span>
              </div>
              <div className="rounded-lg bg-muted/30 p-3 text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                {description}
              </div>
            </div>

            {/* Resolution Summary (If finalized) */}
            {(isResolved || isDismissed) && (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
                <h4 className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" /> Arbitration Decision Summary
                </h4>
                <div className="text-xs space-y-1 text-muted-foreground leading-relaxed">
                  <p>
                    Final Status:{" "}
                    <strong className="text-foreground uppercase">{disputeStatus}</strong>
                  </p>
                  {booking.dispute_resolved_at && (
                    <p>
                      Resolved Date:{" "}
                      <strong className="text-foreground">
                        {new Date(booking.dispute_resolved_at).toLocaleString()}
                      </strong>
                    </p>
                  )}
                  <p>
                    Payout Outcome:{" "}
                    <strong className="text-foreground capitalize">
                      {booking.payout_status === "eligible"
                        ? "Released to Owner"
                        : "Held on Platform"}
                    </strong>
                  </p>
                  <p>
                    Deposit Settlement:{" "}
                    <strong className="text-foreground capitalize">
                      {booking.deposit_status === "refund_eligible"
                        ? "Refunded to Renter"
                        : booking.deposit_status === "partially_retained"
                          ? "Retained for Damages"
                          : "No Action"}
                    </strong>
                  </p>
                </div>
              </div>
            )}

            {/* Actions: View Handover Evidence and Dispute Discussion */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-2.5">
              <p className="font-semibold text-xs text-foreground">
                Evidence & Communication Channels
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn} onClick={() => setShowEvidence(true)}>
                  <Camera className="h-3.5 w-3.5" /> View Handover Inspection Photos
                </button>
                <button type="button" className={btnAccent} onClick={() => setShowChat(true)}>
                  <MessageSquare className="h-3.5 w-3.5" /> Open Dispute Discussion / Rebuttal
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Respondents can submit rebuttal explanations and clarifying photos directly inside
                the protected in-app discussion channel.
              </p>
            </div>
          </div>

          <div className="mt-6 flex justify-end border-t border-border pt-4">
            <button type="button" onClick={onClose} className={btn}>
              Close Dossier
            </button>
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
          listingTitle={`Dispute Discussion: ${title}`}
          {...(currentUserId ? { currentUserId } : {})}
          isOwner={isOwner}
          onClose={() => setShowChat(false)}
        />
      )}
    </>
  );
}
