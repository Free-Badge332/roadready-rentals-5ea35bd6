import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Shield, X } from "lucide-react";
import type { AdminRolePermissionsMatrix, AdminUserItem, AppRole } from "@/lib/api-client";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import { btn, btnAccent, input } from "./parts";

const ROLE_LABELS: Record<AppRole, { title: string; summary: string }> = {
  renter: {
    title: "Renter",
    summary: "Browse listings, create bookings, sign rental agreements, and submit reports.",
  },
  owner: {
    title: "Owner",
    summary: "Create and manage asset listings, review bookings, and configure payouts.",
  },
  admin: {
    title: "Administrator",
    summary: "Full platform governance across users, roles, moderation, arbitration, and payouts.",
  },
};

export function RoleAssignmentModal({
  user,
  matrix,
  onClose,
  onSave,
}: {
  user: AdminUserItem;
  matrix: AdminRolePermissionsMatrix | undefined;
  onClose: () => void;
  onSave: (payload: {
    roles: AppRole[];
    mode: "replace" | "grant" | "revoke";
    reason?: string | undefined;
  }) => Promise<void>;
}) {
  const availableRoles: AppRole[] = matrix?.roles ?? ["admin", "owner", "renter"];
  const [selectedRoles, setSelectedRoles] = useState<AppRole[]>(
    user.roles.length > 0 ? [...user.roles] : ["renter"],
  );
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, saving]);

  const effectivePermissions = useMemo(() => {
    const perms = new Set<string>();
    for (const r of selectedRoles) {
      for (const perm of matrix?.matrix?.[r] ?? []) {
        perms.add(perm);
      }
    }
    return Array.from(perms);
  }, [matrix, selectedRoles]);

  const toggleRole = (role: AppRole) => {
    setError(null);
    setSelectedRoles((prev) => {
      if (prev.includes(role)) {
        if (prev.length === 1) {
          setError("A user must retain at least one platform role.");
          return prev;
        }
        return prev.filter((r) => r !== role);
      }
      return availableRoles.filter((r) => r === role || prev.includes(r));
    });
  };

  const isSuspended = user.account_status !== "active";
  const currentRoles: AppRole[] = user.roles.length > 0 ? user.roles : ["renter"];
  const addedRoles = selectedRoles.filter((r) => !currentRoles.includes(r));
  const removedRoles = currentRoles.filter((r) => !selectedRoles.includes(r));
  const hasRoleChanges = addedRoles.length > 0 || removedRoles.length > 0;

  const roleImplications = useMemo(() => {
    const notes: string[] = [];
    if (addedRoles.includes("admin")) {
      notes.push("Granting Administrator gives full platform governance access across users, roles, moderation, disputes, and payouts.");
    }
    if (removedRoles.includes("admin")) {
      notes.push("Revoking Administrator removes all platform governance and moderation privileges.");
    }
    if (addedRoles.includes("owner")) {
      notes.push("Granting Owner allows creating and managing rental listings and configuring payouts.");
    }
    if (removedRoles.includes("owner")) {
      notes.push("Revoking Owner removes host listing management and payout capabilities.");
    }
    if (notes.length === 0) {
      notes.push("This updates the user's effective platform permissions immediately.");
    }
    return notes.join(" ");
  }, [addedRoles, removedRoles]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRoles.length === 0) {
      setError("Select at least one role.");
      return;
    }
    if (isSuspended && selectedRoles.includes("admin")) {
      setError("Administrator role cannot be assigned to a suspended account.");
      return;
    }
    if (!hasRoleChanges) {
      setError("No role changes selected.");
      return;
    }

    setError(null);
    setConfirmOpen(true);
  };

  const handleConfirmedSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        roles: selectedRoles,
        mode: "replace",
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
    } catch (err: unknown) {
      setSaving(false);
      throw err;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Manage roles for ${user.full_name || user.email}`}
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden bg-card shadow-2xl sm:max-w-xl sm:rounded-2xl sm:border sm:border-border"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Shield className="h-3.5 w-3.5 text-accent" /> Granular Role Assignment
            </p>
            <h3 className="truncate text-base font-semibold">
              {user.full_name || user.email}
            </h3>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Assigned Platform Roles
            </p>
            {availableRoles.map((role) => {
              const checked = selectedRoles.includes(role);
              const adminBlocked = role === "admin" && isSuspended;
              const info = ROLE_LABELS[role];
              return (
                <label
                  key={role}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                    checked
                      ? "border-accent bg-accent-soft/25"
                      : "border-border hover:bg-muted/40"
                  } ${adminBlocked ? "cursor-not-allowed opacity-60" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={saving || adminBlocked}
                    onChange={() => toggleRole(role)}
                    className="mt-1 h-4 w-4 accent-accent"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{info.title}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {(matrix?.matrix?.[role] ?? []).length} permissions
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">{info.summary}</p>
                    {adminBlocked && (
                      <p className="mt-1 text-[11px] text-destructive">
                        Suspended accounts cannot hold administrator privileges.
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {effectivePermissions.length > 0 && (
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Effective Permission Scopes ({effectivePermissions.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {effectivePermissions.map((perm) => (
                  <span
                    key={perm}
                    className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-foreground"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="role-change-reason" className="mb-1 block text-xs font-medium text-muted-foreground">
              Audit Reason (optional)
            </label>
            <input
              id="role-change-reason"
              value={reason}
              disabled={saving}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Approved host verification, elevated governance access..."
              className={input}
            />
          </div>

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" disabled={saving} onClick={onClose} className={btn}>
            Cancel
          </button>
          <button type="submit" disabled={saving || !hasRoleChanges} className={btnAccent}>
            {saving ? "Saving roles…" : "Review & Confirm"}
          </button>
        </div>
      </form>
      <ConfirmActionDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!saving) setConfirmOpen(open);
        }}
        title="Confirm role change"
        description="Review the current and proposed roles before applying this privilege change."
        destructive={addedRoles.includes("admin") || removedRoles.includes("admin")}
        confirmLabel="Confirm role change"
        cancelLabel="Cancel"
        entitySummary={
          <div className="space-y-2">
            <div>
              <p className="font-semibold text-foreground">{user.full_name || user.email}</p>
              <p className="text-xs text-muted-foreground">{user.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted-foreground">Current:</span>
                {currentRoles.map((r) => (
                  <span key={r} className="rounded-full bg-muted px-2 py-0.5 font-semibold capitalize text-foreground">
                    {ROLE_LABELS[r]?.title ?? r}
                  </span>
                ))}
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted-foreground">Proposed:</span>
                {selectedRoles.map((r) => (
                  <span key={r} className="rounded-full bg-accent-soft px-2 py-0.5 font-semibold capitalize text-accent">
                    {ROLE_LABELS[r]?.title ?? r}
                  </span>
                ))}
              </div>
            </div>
          </div>
        }
        warning={roleImplications}
        onConfirm={handleConfirmedSave}
      />
    </div>
  );
}
