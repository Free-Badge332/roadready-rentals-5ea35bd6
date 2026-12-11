import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, X } from "lucide-react";
import { btn, btnAccent, btnDanger } from "./parts";

export interface ReasonFieldConfig {
  label: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  hint?: string;
  initialValue?: string;
}

export interface ConfirmActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  entitySummary?: ReactNode;
  warning?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  reasonField?: ReasonFieldConfig;
  onConfirm: (reason?: string) => Promise<void> | void;
}

/**
 * Accessible native <dialog> confirmation modal for sensitive admin actions
 * (listing rejection, listing archival/deletion, role changes).
 */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  entitySummary,
  warning,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  reasonField,
  onConfirm,
}: ConfirmActionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const hintId = useId();
  const errorId = useId();

  const [reason, setReason] = useState(reasonField?.initialValue ?? "");
  const [touched, setTouched] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open) {
      setReason(reasonField?.initialValue ?? "");
      setTouched(false);
      setError(null);
      setProcessing(false);
      if (!el.open) {
        el.showModal();
      }
    } else if (el.open) {
      el.close();
    }
  }, [open, reasonField?.initialValue]);

  const trimmedReason = reason.trim();
  const minLen = reasonField?.minLength ?? 0;
  const maxLen = reasonField?.maxLength;
  const reasonValidationError = (() => {
    if (!reasonField) return null;
    if (reasonField.required && !trimmedReason) {
      return "Please provide a reason before submitting.";
    }
    if (minLen > 0 && trimmedReason.length > 0 && trimmedReason.length < minLen) {
      return `Please provide at least ${minLen} characters so the recipient can act on it.`;
    }
    if (maxLen !== undefined && reason.length > maxLen) {
      return `Reason must be ${maxLen} characters or fewer.`;
    }
    return null;
  })();

  const showValidationError = touched && reasonValidationError !== null;

  const handleCloseRequest = () => {
    if (processing) return;
    onOpenChange(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (processing) return;

    setTouched(true);
    if (reasonValidationError) {
      setError(reasonValidationError);
      return;
    }

    setProcessing(true);
    setError(null);
    try {
      await onConfirm(reasonField ? trimmedReason : undefined);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Action failed. Please try again.");
      setProcessing(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (processing) {
          e.preventDefault();
          return;
        }
        e.preventDefault();
        handleCloseRequest();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !processing) {
          handleCloseRequest();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col" noValidate>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h1 id={titleId} className="text-base font-semibold leading-snug text-foreground">
              {title}
            </h1>
            {description && (
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            )}
          </div>
          <button
            type="button"
            disabled={processing}
            onClick={handleCloseRequest}
            aria-label="Close dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {entitySummary && (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
              {entitySummary}
            </div>
          )}

          {warning && (
            <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs leading-relaxed text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{warning}</p>
            </div>
          )}

          {reasonField && (
            <div className="space-y-1.5">
              <label htmlFor={reasonId} className="block text-sm font-medium text-foreground">
                {reasonField.label}
                {reasonField.required && <span className="ml-1 text-destructive">*</span>}
              </label>
              {reasonField.hint && (
                <p id={hintId} className="text-xs text-muted-foreground">
                  {reasonField.hint}
                </p>
              )}
              <textarea
                id={reasonId}
                rows={3}
                autoFocus={!destructive}
                disabled={processing}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (error) setError(null);
                }}
                onBlur={() => setTouched(true)}
                placeholder={reasonField.placeholder}
                required={reasonField.required}
                aria-invalid={showValidationError || undefined}
                aria-describedby={
                  [
                    reasonField.hint ? hintId : null,
                    showValidationError ? errorId : null,
                  ]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
              />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span id={errorId} className="text-destructive" role="alert">
                  {showValidationError ? reasonValidationError : ""}
                </span>
                {maxLen !== undefined && (
                  <span
                    className={`tabular-nums ${
                      reason.length > maxLen ? "text-destructive" : "text-muted-foreground"
                    }`}
                  >
                    {reason.length}/{maxLen}
                  </span>
                )}
              </div>
            </div>
          )}

          {error && (!reasonField || error !== reasonValidationError) && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <button
            type="button"
            autoFocus={destructive}
            disabled={processing}
            onClick={handleCloseRequest}
            className={btn + " h-9 px-3.5"}
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            disabled={processing || (Boolean(reasonField?.required) && !trimmedReason && touched)}
            className={(destructive ? btnDanger : btnAccent) + " h-9 px-3.5"}
          >
            {processing ? "Processing…" : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
