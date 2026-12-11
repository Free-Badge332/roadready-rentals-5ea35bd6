import React, { useState } from "react";
import { AlertTriangle, ShieldAlert, Upload, X, Clock } from "lucide-react";
import { api } from "@/lib/api-client";
import { toast } from "sonner";
import { btn, btnDanger } from "./parts";
import { compressPhoto } from "@/lib/photos";
import { formatETB } from "@/lib/listings";

export interface DisputeModalProps {
  bookingId?: string;
  booking?: any;
  itemTitle?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export type DisputeDialogProps = DisputeModalProps;

export function DisputeModal({
  bookingId,
  booking,
  itemTitle,
  onClose,
  onSuccess,
}: DisputeModalProps) {
  const bId = booking?.id || bookingId || "";
  const title = booking?.listing?.title || booking?.listing_title || itemTitle || "Rental Agreement";

  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [claimedAmount, setClaimedAmount] = useState<string>("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const deadline = booking?.dispute_period_ends_at
    ? new Date(booking.dispute_period_ends_at)
    : null;
  const isDeadlineExpired = deadline ? new Date() > deadline : false;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const newUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file) continue;
        if (photos.length + newUrls.length >= 6) {
          toast.warning("Maximum of 6 evidence photos reached.");
          break;
        }
        const compressed = await compressPhoto(file, 1000, 0.72);
        newUrls.push(compressed);
      }
      setPhotos((prev) => [...prev, ...newUrls].slice(0, 6));
    } catch (err: any) {
      toast.error(err?.message || "Failed to process evidence photo");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isDeadlineExpired) {
      toast.error("The dispute submission window for this rental has closed.");
      return;
    }

    if (!reason.trim() || !details.trim()) {
      toast.error("Please fill in both the dispute category and detailed explanation.");
      return;
    }

    if (claimedAmount && Number(claimedAmount) < 0) {
      toast.error("Claimed amount cannot be negative.");
      return;
    }

    setSubmitting(true);
    try {
      const fullDetails = claimedAmount
        ? `[Claimed Amount: ETB ${Number(claimedAmount).toLocaleString("en-US")}]\n\n${details.trim()}`
        : details.trim();

      await api.openDispute(bId, {
        reason: reason.trim(),
        details: fullDetails,
        ...(photos.length > 0 ? { evidenceUrls: photos } : {}),
      });

      toast.warning("Rental dispute filed successfully", {
        description: "Platform administrators have been alerted. Escrow payouts are frozen pending arbitration.",
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit dispute");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">Open Rental Dispute</h3>
              <p className="text-xs text-muted-foreground">
                {title} · Admin Escalation & Escrow Protection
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-xs">
          {deadline && (
            <div
              className={`rounded-xl border p-3 text-xs flex items-center justify-between ${
                isDeadlineExpired
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0" />
                <span>
                  <strong>Dispute Deadline:</strong>{" "}
                  {deadline.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {isDeadlineExpired && <span className="font-bold uppercase text-[10px]">Closed</span>}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">
              Dispute Category <span className="text-destructive">*</span>
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:border-accent focus:outline-hidden"
              required
            >
              <option value="">Select dispute category…</option>
              <option value="Asset Condition Discrepancy">Asset condition not as advertised</option>
              <option value="Mechanical / Operational Failure">Mechanical breakdown / unusable</option>
              <option value="Unauthorized Damage Claim">Disputed damage claim by owner</option>
              <option value="Early Return / Cancellation Issue">Return or cancellation conflict</option>
              <option value="Security Deposit Withholding">Unjustified deposit retention</option>
              <option value="Undisclosed Fees or Charges">Undisclosed fees or extra charges</option>
              <option value="Other Contract Breach">Other terms breach</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Claimed Amount in ETB (Optional)
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={claimedAmount}
              onChange={(e) => setClaimedAmount(e.target.value)}
              placeholder="e.g. 5000"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono focus:border-accent focus:outline-hidden"
            />
            {booking && (booking.deposit_amount > 0 || booking.total > 0) && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Deposit in escrow: {formatETB(booking.deposit_amount ?? 0)} · Base rent:{" "}
                {formatETB(booking.base_amount ?? booking.total ?? 0)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              Detailed Explanation <span className="text-destructive">*</span>
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide a clear, factual explanation of the incident, condition discrepancy, or disagreement…"
              className="w-full rounded-lg border border-border bg-background p-2.5 text-xs focus:border-accent focus:outline-hidden"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="font-semibold text-foreground">
                Evidence Photos ({photos.length}/6)
              </label>
              <span className="text-[11px] text-muted-foreground">Optional · Auto-compressed</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {photos.map((url, i) => (
                <div key={i} className="relative aspect-4/3 rounded-lg overflow-hidden border border-border bg-muted">
                  <img src={url} alt={`Evidence ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white hover:bg-black"
                    title="Remove photo"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {photos.length < 6 && (
                <label className="flex aspect-4/3 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/20 text-muted-foreground transition hover:border-accent hover:bg-accent/5">
                  <Upload className="h-4 w-4 mb-1" />
                  <span className="text-[10px] font-medium">
                    {uploading ? "Compressing…" : "Upload Photo"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/20 p-3 text-[11px] text-muted-foreground space-y-1">
            <span className="font-semibold text-foreground flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" /> Platform Arbitration Notice:
            </span>
            <p>
              Owner payout and security deposit release are immediately placed on hold. FaydaRent Arbitration reviews check-in/check-out photos, timestamps, and contract terms.
            </p>
          </div>

          <div className="mt-6 flex justify-end gap-2 border-t border-border pt-4">
            <button type="button" onClick={onClose} disabled={submitting} className={btn}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading || isDeadlineExpired}
              className={btnDanger}
            >
              {submitting ? "Filing Dispute…" : "Submit Formal Dispute"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export const DisputeDialog = DisputeModal;

