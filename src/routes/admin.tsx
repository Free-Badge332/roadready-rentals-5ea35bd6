import { confirmDialog, promptDialog } from "@/components/site/dialogs";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Banknote,
  Bell,
  Building2,
  CalendarCheck,
  Car,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  LayoutDashboard,
  MessageSquare,
  Scale,
  Crown,
  ListChecks,
  Percent,
  ScrollText,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Camera,
  Landmark,
  Eye,
  Trash2,
} from "lucide-react";
import { ConfirmActionDialog } from "@/components/dash/ConfirmActionDialog";
import { FilterToolbar, type ActiveFilterChip } from "@/components/dash/FilterToolbar";
import { AdminArbitrationModal } from "@/components/dash/AdminArbitrationModal";
import { DashShell, useRoleGate, type NavGroup } from "@/components/dash/DashShell";
import {
  BarsChart,
  DonutChart,
  Empty,
  NotificationsPanel,
  Panel,
  StatCard,
  StatGrid,
  Status,
  Table,
  TrendChart,
  ago,
  btn,
  btnAccent,
  btnDanger,
  fmtDate,
  input,
  seriesByMonth,
  td,
  useAction,
} from "@/components/dash/parts";
import { VerificationBadge } from "@/components/site/VerificationBadge";
import { supabase } from "@/integrations/supabase/client";
import { categoryLabel, formatETB, type VerificationStatus } from "@/lib/listings";
import {
  api,
  type AdminModerationQueueQuery,
  type AdminUserItem,
  type AdminUsersQuery,
  type AppRole,
  type PagePaginationMetadata,
} from "@/lib/api-client";
import { BookingChatModal } from "@/components/dash/BookingChatModal";
import { ListingReviewModal } from "@/components/dash/ListingReviewModal";
import { HandoverEvidenceModal } from "@/components/dash/HandoverEvidenceModal";
import { RoleAssignmentModal } from "@/components/dash/RoleAssignmentModal";
import { toast } from "sonner";

type Tab =
  | "overview"
  | "users"
  | "listings"
  | "bookings"
  | "disputes"
  | "payments"
  | "reports"
  | "reviews"
  | "categories"
  | "settings"
  | "audit"
  | "subscriptions"
  | "notifications";

export const Route = createFileRoute("/admin")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab | undefined } =>
    typeof s["tab"] === "string" ? { tab: s["tab"] as Tab } : {},
  head: () => ({
    meta: [
      { title: "Admin console — FaydaRent" },
      {
        name: "description",
        content: "Moderate listings, manage users, payments, reports and platform settings.",
      },
      { property: "og:title", content: "Admin console — FaydaRent" },
      { property: "og:description", content: "FaydaRent platform administration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const q = <T,>(
  key: string,
  fn: () => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) => ({
  queryKey: ["admin", key],
  queryFn: async () => {
    const { data, error } = await fn();
    if (error) throw new Error(error.message);
    return data ?? [];
  },
});

function useAdminData() {
  const profiles = useQuery(
    q("profiles", () =>
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    ),
  );
  const roles = useQuery(q("roles", () => supabase.from("user_roles").select("*")));
  const listings = useQuery(
    q("listings", () =>
      supabase.from("listings").select("*").order("created_at", { ascending: false }),
    ),
  );
  const bookings = useQuery({
    queryKey: ["admin", "bookings"],
    queryFn: async () => {
      try {
        return await api.getAdminBookings();
      } catch {
        const { data } = await supabase
          .from("bookings")
          .select("*")
          .order("created_at", { ascending: false });
        return (data as any[]) ?? [];
      }
    },
  });
  const payments = useQuery(
    q("payments", () =>
      supabase.from("payments").select("*").order("created_at", { ascending: false }),
    ),
  );
  const reports = useQuery(
    q("reports", () =>
      supabase.from("reports").select("*").order("created_at", { ascending: false }),
    ),
  );
  const reviews = useQuery(
    q("reviews", () =>
      supabase.from("reviews").select("*").order("created_at", { ascending: false }),
    ),
  );
  const audit = useQuery(
    q("audit", () =>
      supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200),
    ),
  );
  const changeRequests = useQuery({
    queryKey: ["admin", "change_requests"],
    queryFn: async () => {
      try {
        return await api.getPendingChangeRequests();
      } catch {
        return [];
      }
    },
  });
  return {
    profiles: profiles.data ?? [],
    roles: roles.data ?? [],
    listings: listings.data ?? [],
    bookings: bookings.data ?? [],
    payments: payments.data ?? [],
    reports: reports.data ?? [],
    reviews: reviews.data ?? [],
    audit: audit.data ?? [],
    changeRequests: changeRequests.data ?? [],
  };
}
type D = ReturnType<typeof useAdminData>;

function AdminPage() {
  const gate = useRoleGate("admin");
  const { tab = "overview" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const d = useAdminData();
  if (!gate.ready)
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        Loading admin console…
      </div>
    );

  const pendingNewListings = d.listings.filter((l) => l.status === "pending").length;
  const pendingChangeRequests = d.changeRequests.length;
  const pendingListings = pendingNewListings + pendingChangeRequests;
  const isDisputed = (b: any) =>
    b.status === "disputed" || b.dispute_status === "opened" || b.dispute_status === "in_review";
  const pendingBookings = d.bookings.filter(
    (b) =>
      b.status === "pending_admin_review" ||
      b.status === "pending" ||
      b.status === "payment_submitted" ||
      isDisputed(b),
  ).length;
  const openDisputes = d.bookings.filter(isDisputed).length;
  const openReports = d.reports.filter(
    (r) => r.status === "open" || r.status === "reviewing",
  ).length;
  const pendingVerif = d.profiles.filter((p) => p.verification_status === "pending").length;
  const groups: NavGroup[] = [
    {
      title: "Main",
      items: [
        { id: "overview", label: "Overview", icon: LayoutDashboard },
        { id: "notifications", label: "Notifications", icon: Bell },
      ],
    },
    {
      title: "Marketplace",
      items: [
        { id: "listings", label: "Listing moderation", icon: ListChecks, badge: pendingListings },
        { id: "bookings", label: "Rental governance", icon: CalendarCheck, badge: pendingBookings },
        { id: "disputes", label: "Disputes & Arbitration", icon: Scale, badge: openDisputes },
        { id: "categories", label: "Categories", icon: FolderTree },
        { id: "reviews", label: "Reviews", icon: Star },
      ],
    },
    {
      title: "People & money",
      items: [
        { id: "users", label: "Users & verification", icon: Users, badge: pendingVerif },
        { id: "payments", label: "Payments & commission", icon: Banknote },
        { id: "subscriptions", label: "Subscriptions & featured", icon: Crown },
        { id: "reports", label: "Reports & disputes", icon: AlertTriangle, badge: openReports },
      ],
    },
    {
      title: "System",
      items: [
        { id: "settings", label: "Platform settings", icon: Settings },
        { id: "audit", label: "Audit log", icon: ScrollText },
      ],
    },
  ];
  const titles: Record<Tab, [string, string]> = {
    overview: [
      `Welcome back, ${gate.name.split(" ")[0] || "Admin"}`,
      "Here's what's happening across FaydaRent today.",
    ],
    users: ["Users & verification", "Manage roles, account status and identity verification."],
    listings: ["Listing moderation", "Review new and edited listings before they go live."],
    bookings: ["Bookings", "Every rental and viewing request on the platform."],
    disputes: [
      "Disputes & Arbitration",
      "Investigate rental disputes, review inspection evidence and order escrow settlements.",
    ],
    payments: ["Payments & commission", "Recorded payments and platform commission earned."],
    reports: [
      "Reports & disputes",
      "Handle listing reports, rental disputes and support requests.",
    ],
    reviews: ["Reviews", "Moderate renter reviews."],
    categories: ["Categories", "Control which rental categories appear on the site."],
    subscriptions: [
      "Subscriptions & featured",
      "Activate business plans and featured placements after payment.",
    ],
    settings: ["Platform settings", "Commission, premium fees and support contact."],
    audit: ["Audit log", "Every admin action, recorded."],
    notifications: ["Notifications", "Alerts sent to your account."],
  };
  const [pageTitle, pageSub] = titles[tab] ?? titles.overview;
  return (
    <DashShell
      role="admin"
      groups={groups}
      active={tab}
      onSelect={(t) => void navigate({ search: { tab: t as Tab } })}
      title={pageTitle}
      subtitle={pageSub}
      actions={
        tab === "overview" && (
          <>
            {openDisputes > 0 && (
              <button
                className={btnDanger}
                onClick={() => void navigate({ search: { tab: "disputes" } })}
              >
                <Scale className="h-3.5 w-3.5" />
                Disputes ({openDisputes})
              </button>
            )}
            <button className={btn} onClick={() => void navigate({ search: { tab: "reports" } })}>
              <AlertTriangle className="h-3.5 w-3.5" />
              Open reports ({openReports})
            </button>
            <button
              className={btnAccent}
              onClick={() => void navigate({ search: { tab: "listings" } })}
            >
              <ListChecks className="h-3.5 w-3.5" />
              Review listings ({pendingListings})
            </button>
          </>
        )
      }
    >
      {tab === "overview" && <Overview d={d} go={(t) => void navigate({ search: { tab: t } })} />}
      {tab === "users" && <UsersTab d={d} me={gate.userId!} />}
      {tab === "listings" && <ListingsTab d={d} />}
      {tab === "bookings" && <BookingsTab d={d} />}
      {tab === "disputes" && <ArbitrationTab d={d} />}
      {tab === "payments" && <PaymentsTab d={d} />}
      {tab === "reports" && <ReportsTab d={d} />}
      {tab === "reviews" && <ReviewsTab d={d} />}
      {tab === "categories" && <CategoriesTab />}
      {tab === "subscriptions" && <SubscriptionsTab d={d} />}
      {tab === "settings" && <SettingsTab />}
      {tab === "audit" && <AuditTab d={d} />}
      {tab === "notifications" && <NotificationsPanel />}
    </DashShell>
  );
}

function Overview({ d, go }: { d: D; go: (t: Tab) => void }) {
  const live = d.listings.filter((l) => l.status === "approved").length;
  const gmv = d.payments.reduce((s, p) => s + Number(p.amount), 0);
  const commission = d.payments.reduce((s, p) => s + Number(p.commission_amount), 0);
  const owners = d.roles.filter((r) => r.role === "owner").length;
  const renters = d.roles.filter((r) => r.role === "renter").length;
  const activeBookings = d.bookings.filter((b) => b.status === "approved").length;
  const byKind = [
    { name: "Properties", value: d.listings.filter((l) => l.kind === "property").length },
    { name: "Vehicles", value: d.listings.filter((l) => l.kind === "vehicle").length },
    { name: "Equipment", value: d.listings.filter((l) => l.kind === "equipment").length },
  ];
  const pending = d.listings.filter((l) => l.status === "pending").slice(0, 5);
  return (
    <>
      <StatGrid>
        <StatCard
          icon={Users}
          label="Total users"
          value={d.profiles.length}
          hint={`${owners} owners · ${renters} renters`}
        />
        <StatCard
          icon={Building2}
          label="Live listings"
          value={live}
          hint={`${d.listings.length - live} not live`}
          tone="primary"
        />
        <StatCard
          icon={CalendarCheck}
          label="Active rentals"
          value={activeBookings}
          hint={`${d.bookings.filter((b) => b.status === "pending").length} pending requests`}
          tone="warning"
        />
        <StatCard
          icon={Percent}
          label="Commission earned"
          value={formatETB(commission)}
          hint={`on ${formatETB(gmv)} recorded`}
        />
      </StatGrid>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="New listings — last 6 months">
          <TrendChart data={seriesByMonth(d.listings, (l) => l.created_at)} />
        </Panel>
        <Panel title="Listings by type">
          <DonutChart data={byKind} />
        </Panel>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel
          title="Awaiting approval"
          action={
            <button className={btn} onClick={() => go("listings")}>
              View all
            </button>
          }
        >
          {pending.length === 0 ? (
            <Empty text="No listings waiting for review." />
          ) : (
            <ul className="-my-2 divide-y divide-border">
              {pending.map((l) => (
                <PendingRow key={l.id} l={l} />
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          title="Recent activity"
          action={
            <button className={btn} onClick={() => go("audit")}>
              Audit log
            </button>
          }
        >
          {d.audit.length === 0 && d.bookings.length === 0 ? (
            <Empty text="No activity yet." />
          ) : (
            <ul className="-my-2 divide-y divide-border">
              {[
                ...d.audit
                  .slice(0, 6)
                  .map((a) => ({
                    t: a.created_at,
                    title: a.action.replace(".", " · "),
                    sub: `${a.entity} ${String((a.details as Record<string, unknown>)?.["title"] ?? "")}`,
                  })),
                ...d.bookings
                  .slice(0, 4)
                  .map((b) => ({
                    t: b.created_at,
                    title: `New ${b.kind} request`,
                    sub: `${b.renter_name || "Renter"} · ${formatETB(b.total)}`,
                  })),
              ]
                .sort((a, b) => b.t.localeCompare(a.t))
                .slice(0, 7)
                .map((x, i) => (
                  <li key={i} className="flex items-start gap-3 py-3">
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                      <Activity className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium capitalize">{x.title}</p>
                      <p className="truncate text-xs text-muted-foreground">{x.sub}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{ago(x.t)}</span>
                  </li>
                ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="Bookings per month">
        <BarsChart data={seriesByMonth(d.bookings, (b) => b.created_at)} />
      </Panel>
    </>
  );
}

function PaginationControls({
  pagination,
  itemCount,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  pagination: PagePaginationMetadata | undefined;
  itemCount: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  if (!pagination) return null;
  const start = pagination.total === 0 ? 0 : pagination.offset + 1;
  const end = pagination.total === 0 ? 0 : pagination.offset + itemCount;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
      <span>
        Showing <strong className="text-foreground">{start}</strong>–<strong className="text-foreground">{end}</strong> of{" "}
        <strong className="text-foreground">{pagination.total}</strong>
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5">
          <span>Rows</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className={input + " h-7 w-16 px-2 text-xs"}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </label>
        <button
          type="button"
          className={btn + " h-7 px-2"}
          disabled={!pagination.has_prev}
          onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <span className="px-1 font-medium text-foreground">
          Page {pagination.total_pages === 0 ? 0 : pagination.page} of {pagination.total_pages}
        </span>
        <button
          type="button"
          className={btn + " h-7 px-2"}
          disabled={!pagination.has_next}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function PendingRow({ l }: { l: D["listings"][number] }) {
  const act = useAction();
  const qc = useQueryClient();
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <Link
          to="/rentals/$id"
          params={{ id: l.id }}
          className="text-sm font-medium hover:text-accent"
        >
          {l.title}
        </Link>
        <p className="text-xs text-muted-foreground">
          {categoryLabel(l.category)} · {l.neighborhood} · {formatETB(l.price)}/{l.price_unit} ·{" "}
          {l.owner_name}
        </p>
      </div>
      <button
        className={btnAccent}
        onClick={() =>
          void act(async () => {
            await api.moderateListing(l.id, "approved");
            void qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] });
            void qc.invalidateQueries({ queryKey: ["admin", "listings"] });
          }, "Listing approved")
        }
      >
        Approve
      </button>
      <button
        className={btnDanger}
        onClick={async () => {
          const reason = await promptDialog("Reason for rejection (shown to the owner)");
          if (reason && reason.trim()) {
            void act(async () => {
              await api.moderateListing(l.id, "rejected", reason.trim().slice(0, 300));
              void qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] });
              void qc.invalidateQueries({ queryKey: ["admin", "listings"] });
            }, "Listing rejected");
          }
        }}
      >
        Reject
      </button>
    </li>
  );
}

export function UsersTab({ d, me }: { d: D; me: string }) {
  const act = useAction();
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [verifFilter, setVerifFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "name_asc" | "name_desc">("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [managingUser, setManagingUser] = useState<AdminUserItem | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const id = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [searchInput, debouncedSearch]);

  const usersQueryParams: AdminUsersQuery = {
    page,
    limit: pageSize,
    sort,
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
    ...(roleFilter !== "all" ? { role: roleFilter as AppRole } : {}),
    ...(statusFilter !== "all" ? { account_status: statusFilter as "active" | "suspended" } : {}),
    ...(verifFilter !== "all"
      ? { verification_status: verifFilter as AdminUsersQuery["verification_status"] }
      : {}),
  };

  const usersQuery = useQuery({
    queryKey: ["admin", "users", usersQueryParams],
    queryFn: () => api.getAdminUsers(usersQueryParams),
    placeholderData: (prev) => prev,
  });

  const permissionsQuery = useQuery({
    queryKey: ["admin", "role_permissions"],
    queryFn: () => api.getAdminRolePermissions(),
    staleTime: 5 * 60 * 1000,
  });

  const verifiedCount = d.profiles.filter(
    (p) => p.verification_status === "verified" || p.verified,
  ).length;
  const pendingCount = d.profiles.filter((p) => p.verification_status === "pending").length;
  const notVerifiedCount = d.profiles.filter(
    (p) => p.verification_status === "not_verified" || (!p.verification_status && !p.verified),
  ).length;
  const failedCount = d.profiles.filter(
    (p) => p.verification_status === "failed" || p.verification_status === "revoked",
  ).length;

  const rows = usersQuery.data?.items ?? [];
  const pagination = usersQuery.data?.pagination;

  const handleToggleSuspension = async (u: AdminUserItem) => {
    const nextStatus = u.account_status === "active" ? "suspended" : "active";
    let reason: string | undefined;
    if (nextStatus === "suspended") {
      const r = await promptDialog("Reason for suspending this account (optional):");
      if (r === null) return;
      if (r.trim()) reason = r.trim().slice(0, 300);
    }

    await act(async () => {
      await api.updateAdminUserStatus(u.id, {
        account_status: nextStatus,
        ...(reason ? { reason } : {}),
      });
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: ["admin", "profiles"] });
    }, nextStatus === "suspended" ? "Account suspended" : "Account reactivated");
  };

  return (
    <div className="space-y-6">
      {managingUser && (
        <RoleAssignmentModal
          user={managingUser}
          matrix={permissionsQuery.data}
          onClose={() => setManagingUser(null)}
          onSave={async (payload) => {
            await api.updateAdminUserRoles(managingUser.id, payload);
            toast.success("Role assignment updated");
            setManagingUser(null);
            await Promise.all([
              qc.invalidateQueries({ queryKey: ["admin", "users"] }),
              qc.invalidateQueries({ queryKey: ["admin", "roles"] }),
            ]);
          }}
        />
      )}

      {/* Fayda Identity Verification Metric Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => { setVerifFilter("all"); setPage(1); }}
          className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
            verifFilter === "all"
              ? "border-accent bg-accent-soft/40 shadow-xs"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div>
            <p className="text-xs text-muted-foreground">All Registered Users</p>
            <p className="text-2xl font-bold">{d.profiles.length}</p>
          </div>
          <Users className="h-6 w-6 text-muted-foreground/50" />
        </button>

        <button
          type="button"
          onClick={() => { setVerifFilter("verified"); setPage(1); }}
          className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
            verifFilter === "verified"
              ? "border-accent bg-accent-soft/40 shadow-xs"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-accent">Fayda ID Verified</p>
            <p className="text-2xl font-bold text-accent">{verifiedCount}</p>
          </div>
          <BadgeCheck className="h-6 w-6 text-accent" />
        </button>

        <button
          type="button"
          onClick={() => { setVerifFilter("pending"); setPage(1); }}
          className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
            verifFilter === "pending"
              ? "border-warning bg-warning-soft/40 shadow-xs"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div>
            <p className="text-xs font-medium text-foreground">Pending Review</p>
            <p className="text-2xl font-bold text-foreground">{pendingCount}</p>
          </div>
          <ShieldAlert className="h-6 w-6 text-foreground/70" />
        </button>

        <button
          type="button"
          onClick={() => { setVerifFilter("not_verified"); setPage(1); }}
          className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
            verifFilter === "not_verified"
              ? "border-border bg-muted/60 shadow-xs"
              : "border-border bg-card hover:bg-muted/40"
          }`}
        >
          <div>
            <p className="text-xs text-muted-foreground">Not Verified</p>
            <p className="text-2xl font-bold text-muted-foreground">{notVerifiedCount}</p>
          </div>
          <ShieldCheck className="h-6 w-6 text-muted-foreground/40" />
        </button>
      </div>

      <Panel
        title={`${pagination?.total ?? rows.length} ${verifFilter === "all" ? "users" : verifFilter === "verified" ? "Fayda-verified users" : verifFilter.replace(/_/g, " ") + " users"}`}
      >
        <div className="space-y-4">
          <FilterToolbar
            searchValue={searchInput}
            onSearchChange={setSearchInput}
            searchLabel="Search users"
            searchPlaceholder="Name, email, or phone"
            isFetching={usersQuery.isFetching && rows.length > 0}
            activeFilters={[
              ...(debouncedSearch
                ? [
                    {
                      key: "q",
                      label: `Search: "${debouncedSearch}"`,
                      onRemove: () => {
                        setSearchInput("");
                        setDebouncedSearch("");
                        setPage(1);
                      },
                    },
                  ]
                : []),
              ...(roleFilter !== "all"
                ? [
                    {
                      key: "role",
                      label: `Role: ${roleFilter}`,
                      onRemove: () => {
                        setRoleFilter("all");
                        setPage(1);
                      },
                    },
                  ]
                : []),
              ...(statusFilter !== "all"
                ? [
                    {
                      key: "status",
                      label: `Account: ${statusFilter}`,
                      onRemove: () => {
                        setStatusFilter("all");
                        setPage(1);
                      },
                    },
                  ]
                : []),
              ...(verifFilter !== "all"
                ? [
                    {
                      key: "verif",
                      label: `Verification: ${verifFilter.replace(/_/g, " ")}`,
                      onRemove: () => {
                        setVerifFilter("all");
                        setPage(1);
                      },
                    },
                  ]
                : []),
            ] satisfies ActiveFilterChip[]}
            onClearAll={() => {
              setSearchInput("");
              setDebouncedSearch("");
              setRoleFilter("all");
              setStatusFilter("all");
              setVerifFilter("all");
              setSort("newest");
              setPage(1);
            }}
          >
            <div>
              <label htmlFor="users-role-filter" className="mb-1 block text-xs font-medium text-muted-foreground">
                Role
              </label>
              <select
                id="users-role-filter"
                value={roleFilter}
                onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
                className={input + " h-9 w-32 text-xs"}
              >
                <option value="all">All roles</option>
                <option value="admin">Admin</option>
                <option value="owner">Owner</option>
                <option value="renter">Renter</option>
              </select>
            </div>
            <div>
              <label htmlFor="users-status-filter" className="mb-1 block text-xs font-medium text-muted-foreground">
                Account status
              </label>
              <select
                id="users-status-filter"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className={input + " h-9 w-36 text-xs"}
              >
                <option value="all">All accounts</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div>
              <label htmlFor="users-verif-filter" className="mb-1 block text-xs font-medium text-muted-foreground">
                Verification
              </label>
              <select
                id="users-verif-filter"
                value={verifFilter}
                onChange={(e) => { setVerifFilter(e.target.value); setPage(1); }}
                className={input + " h-9 w-44 text-xs"}
              >
                <option value="all">All ({d.profiles.length})</option>
                <option value="verified">Fayda Verified ({verifiedCount})</option>
                <option value="pending">Pending Review ({pendingCount})</option>
                <option value="not_verified">Not Verified ({notVerifiedCount})</option>
                <option value="failed">Failed ({failedCount})</option>
              </select>
            </div>
            <div>
              <label htmlFor="users-sort" className="mb-1 block text-xs font-medium text-muted-foreground">
                Sort
              </label>
              <select
                id="users-sort"
                value={sort}
                onChange={(e) => { setSort(e.target.value as typeof sort); setPage(1); }}
                className={input + " h-9 w-32 text-xs"}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="name_asc">Name A–Z</option>
                <option value="name_desc">Name Z–A</option>
              </select>
            </div>
          </FilterToolbar>

        {usersQuery.isError ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <p className="text-sm text-destructive">
              {usersQuery.error instanceof Error ? usersQuery.error.message : "Failed to load paginated users."}
            </p>
            <button type="button" className={btn} onClick={() => void usersQuery.refetch()}>
              Retry
            </button>
          </div>
        ) : usersQuery.isLoading && rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading users…</p>
        ) : rows.length === 0 ? (
          <Empty text="No users match the active filters.">
            {(debouncedSearch || roleFilter !== "all" || statusFilter !== "all" || verifFilter !== "all") && (
              <button
                type="button"
                className={btn}
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                  setRoleFilter("all");
                  setStatusFilter("all");
                  setVerifFilter("all");
                  setPage(1);
                }}
              >
                Clear all filters
              </button>
            )}
          </Empty>
        ) : (
          <>
            <Table head={["User", "Roles & Permissions", "Fayda Verification Status", "Account", "Joined"]}>
              {rows.map((p) => {
                const vStatus = (p.verification_status as VerificationStatus) || (p.verified ? "verified" : "not_verified");
                return (
                  <tr key={p.id}>
                    <td className={td}>
                      <div className="flex items-center gap-1.5">
                        <p className="font-medium text-foreground">{p.full_name || "—"}</p>
                        {p.verified && (
                          <span title="Fayda National ID Verified">
                            <BadgeCheck className="h-4 w-4 shrink-0 text-accent" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{p.email}</p>
                      {p.phone && <p className="text-xs text-muted-foreground tabular-nums">{p.phone}</p>}
                    </td>
                    <td className={td}>
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {p.roles.map((role) => (
                            <span
                              key={role}
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                role === "admin"
                                  ? "bg-primary text-primary-foreground"
                                  : role === "owner"
                                    ? "bg-accent-soft text-accent"
                                    : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {role}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {p.permissions?.length ?? 0} scopes
                          </span>
                          <button
                            type="button"
                            disabled={p.id === me}
                            onClick={() => setManagingUser(p)}
                            title={p.id === me ? "You cannot modify your own role assignment" : "Configure granular role assignment"}
                            className={btn + " h-7 px-2 text-[11px]"}
                          >
                            <Shield className="h-3 w-3" /> Manage roles
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className={td}>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <VerificationBadge status={vStatus} />
                        </div>
                        <div className="flex items-center gap-1">
                          <select
                            aria-label={`Verification status for ${p.full_name || p.email}`}
                            value={p.verification_status}
                            className={input + " h-7 w-36 text-xs"}
                            onChange={(e) => {
                              const newStatus = e.target.value;
                              const isVerified = newStatus === "verified";
                              void act(
                                () =>
                                  supabase
                                    .from("profiles")
                                    .update({
                                      verification_status: newStatus,
                                      verified: isVerified,
                                    })
                                    .eq("id", p.id),
                                `Verification set to ${newStatus}`,
                              );
                            }}
                          >
                            <option value="not_verified">Not verified</option>
                            <option value="pending">Pending</option>
                            <option value="verified">Verified (eSignet)</option>
                            <option value="failed">Failed</option>
                          </select>
                        </div>
                      </div>
                    </td>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        <Status s={p.account_status} />
                        {p.id !== me && (
                          <button
                            type="button"
                            className={p.account_status === "active" ? btnDanger : btn}
                            onClick={() => void handleToggleSuspension(p)}
                          >
                            {p.account_status === "active" ? "Suspend" : "Reactivate"}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className={td + " text-muted-foreground tabular-nums"}>{fmtDate(p.created_at)}</td>
                  </tr>
                );
              })}
            </Table>
            <PaginationControls
              pagination={pagination}
              itemCount={rows.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(next) => { setPageSize(next); setPage(1); }}
            />
          </>
        )}
        </div>
      </Panel>
    </div>
  );
}

export function ListingsTab({ d }: { d: D }) {
  const act = useAction();
  const qc = useQueryClient();
  const [activeQueue, setActiveQueue] = useState<"new_listings" | "change_requests">("new_listings");
  const [status, setStatus] = useState<"pending" | "approved" | "rejected" | "draft" | "all">("pending");
  const [kind, setKind] = useState<"" | "vehicle" | "property" | "equipment">("");
  const [cityFilter, setCityFilter] = useState("");
  const [transmissionFilter, setTransmissionFilter] = useState("");
  const [fuelFilter, setFuelFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState<"oldest" | "newest" | "price_asc" | "price_desc">("oldest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [reviewing, setReviewing] = useState<any | null>(null);
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const id = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [searchInput, debouncedSearch]);

  const queueQueryParams: AdminModerationQueueQuery = {
    status,
    sort,
    page,
    limit: pageSize,
    ...(kind ? { kind } : {}),
    ...(cityFilter.trim() ? { city: cityFilter.trim() } : {}),
    ...(transmissionFilter ? { transmission: transmissionFilter } : {}),
    ...(fuelFilter ? { fuel: fuelFilter } : {}),
    ...(debouncedSearch ? { q: debouncedSearch } : {}),
  };

  const moderationQuery = useQuery({
    queryKey: ["admin", "moderation_queue", queueQueryParams],
    queryFn: () => api.getModerationQueue(queueQueryParams),
    placeholderData: (prev) => prev,
  });

  const pendingNewCount = d.listings.filter((l) => l.status === "pending").length;
  const pendingVehicleCount = d.listings.filter((l) => l.status === "pending" && l.kind === "vehicle").length;
  const pendingChangeCount = d.changeRequests.length;
  const rows = moderationQuery.data?.items ?? [];
  const pagination = moderationQuery.data?.pagination;

  const handleApproveListing = async (listing: any) => {
    await act(async () => {
      await api.moderateListing(listing.id, "approved");
      void qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] });
      void qc.invalidateQueries({ queryKey: ["admin", "listings"] });
    }, `"${listing.title}" approved`);
  };

  const handleRejectListing = async (listing: any, reason: string) => {
    await api.moderateListing(listing.id, "rejected", reason);
    toast.success(`"${listing.title}" rejected with feedback`);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] }),
      qc.invalidateQueries({ queryKey: ["admin", "listings"] }),
    ]);
  };

  const handleReviewChangeRequest = async (requestId: string, action: "approve" | "reject") => {
    let feedback: string | undefined = undefined;
    if (action === "reject") {
      const f = await promptDialog("Rejection feedback for owner (optional):");
      if (f) feedback = f.trim();
    }

    await act(async () => {
      await api.reviewListingChangeRequest(requestId, action, feedback);
      void qc.invalidateQueries({ queryKey: ["admin", "change_requests"] });
      void qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] });
      void qc.invalidateQueries({ queryKey: ["admin", "listings"] });
    }, `Change request ${action === "approve" ? "approved & applied" : "rejected"}`);
  };

  const handleDeleteListing = async (listing: any) => {
    await api.deleteListing(listing.id);
    toast.success(`"${listing.title}" deleted/archived`);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] }),
      qc.invalidateQueries({ queryKey: ["admin", "listings"] }),
    ]);
  };

  return (
    <div className="space-y-6">
      <ConfirmActionDialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        title="Reject listing"
        description="Provide a clear explanation so the owner knows what to fix before resubmitting."
        destructive
        confirmLabel="Reject listing"
        cancelLabel="Cancel"
        entitySummary={
          rejectTarget && (
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">{rejectTarget.title}</p>
              <p className="text-xs text-muted-foreground">
                {categoryLabel(rejectTarget.category)} · Owner: {rejectTarget.owner_name || "Unknown"}
              </p>
            </div>
          )
        }
        reasonField={{
          label: "Rejection reason",
          required: true,
          minLength: 10,
          maxLength: 300,
          placeholder: "e.g. Photos are blurry or missing exterior shots; please upload clear photos and verify the daily rate.",
          hint: "This message is shown directly to the listing owner (minimum 10 characters).",
        }}
        onConfirm={async (reason) => {
          if (!rejectTarget) return;
          await handleRejectListing(rejectTarget, reason ?? "");
        }}
      />
      <ConfirmActionDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete listing"
        description="Confirm that you want to archive and remove this listing from the marketplace."
        destructive
        confirmLabel="Delete listing"
        cancelLabel="Cancel"
        entitySummary={
          deleteTarget && (
            <div className="space-y-0.5">
              <p className="font-semibold text-foreground">{deleteTarget.title}</p>
              <p className="text-xs text-muted-foreground">
                {categoryLabel(deleteTarget.category)} · Owner: {deleteTarget.owner_name || "Unknown"} · Status: {deleteTarget.status}
              </p>
            </div>
          )
        }
        warning="Archiving removes this listing from public search and prevents new bookings. This action cannot be undone from the admin console. Listings with active or upcoming bookings cannot be deleted."
        onConfirm={async () => {
          if (!deleteTarget) return;
          await handleDeleteListing(deleteTarget);
        }}
      />
      {reviewing && (
        <ListingReviewModal
          listing={reviewing}
          onClose={() => setReviewing(null)}
          onApprove={
            reviewing.status !== "approved"
              ? () => {
                  const target = reviewing;
                  setReviewing(null);
                  void handleApproveListing(target);
                }
              : undefined
          }
          onReject={
            reviewing.status !== "rejected"
              ? () => {
                  const target = reviewing;
                  setReviewing(null);
                  setRejectTarget(target);
                }
              : undefined
          }
        />
      )}
      {/* Moderation Queue Selector */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          onClick={() => setActiveQueue("new_listings")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "new_listings"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <ListChecks className="h-4 w-4" />
          Moderation Review Queue
          {pendingNewCount > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-0.2 text-xs font-semibold text-accent-foreground">
              {pendingNewCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveQueue("new_listings");
            setKind("vehicle");
            setStatus("pending");
            setPage(1);
          }}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "new_listings" && kind === "vehicle" && status === "pending"
              ? "bg-accent text-accent-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <Car className="h-4 w-4" />
          Pending Vehicles
          <span className="rounded-full bg-background/80 px-1.5 py-0.2 text-xs font-semibold text-foreground">
            {pendingVehicleCount}
          </span>
        </button>

        <button
          onClick={() => setActiveQueue("change_requests")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "change_requests"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          Change Requests Queue
          {pendingChangeCount > 0 && (
            <span className="rounded-full bg-amber-500 px-1.5 py-0.2 text-xs font-semibold text-white">
              {pendingChangeCount}
            </span>
          )}
        </button>
      </div>

      {activeQueue === "new_listings" ? (
        <Panel
          title={`${pagination?.total ?? rows.length} ${kind ? `${kind} ` : ""}listings in queue`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1">
                {(["pending", "approved", "rejected", "draft", "all"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => { setStatus(s); setPage(1); }}
                    className={status === s ? btnAccent : btn}
                  >
                    {s === "all" ? "All" : s[0]!.toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
              <select
                aria-label="Filter by asset kind"
                value={kind}
                onChange={(e) => {
                  const nextKind = e.target.value as typeof kind;
                  setKind(nextKind);
                  if (nextKind !== "vehicle") {
                    setTransmissionFilter("");
                    setFuelFilter("");
                  }
                  setPage(1);
                }}
                className={input + " h-8 w-36 text-xs"}
              >
                <option value="">All kinds</option>
                <option value="vehicle">Vehicles</option>
                <option value="property">Properties</option>
                <option value="equipment">Equipment</option>
              </select>
              {kind === "vehicle" && (
                <>
                  <select
                    aria-label="Filter by transmission"
                    value={transmissionFilter}
                    onChange={(e) => { setTransmissionFilter(e.target.value); setPage(1); }}
                    className={input + " h-8 w-36 text-xs"}
                  >
                    <option value="">Any transmission</option>
                    <option value="automatic">Automatic</option>
                    <option value="manual">Manual</option>
                  </select>
                  <select
                    aria-label="Filter by fuel"
                    value={fuelFilter}
                    onChange={(e) => { setFuelFilter(e.target.value); setPage(1); }}
                    className={input + " h-8 w-32 text-xs"}
                  >
                    <option value="">Any fuel</option>
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                    <option value="electric">Electric</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </>
              )}
              <input
                aria-label="Filter by city"
                value={cityFilter}
                onChange={(e) => { setCityFilter(e.target.value); setPage(1); }}
                placeholder="City..."
                className={input + " h-8 w-32 text-xs"}
              />
              <select
                aria-label="Sort moderation queue"
                value={sort}
                onChange={(e) => { setSort(e.target.value as typeof sort); setPage(1); }}
                className={input + " h-8 w-36 text-xs"}
              >
                <option value="oldest">Oldest first (FIFO)</option>
                <option value="newest">Newest first</option>
                <option value="price_asc">Price low–high</option>
                <option value="price_desc">Price high–low</option>
              </select>
              <input
                aria-label="Search moderation queue"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, make, model, owner..."
                className={input + " h-8 w-52 text-xs"}
              />
            </div>
          }
        >
          {moderationQuery.isError ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <p className="text-sm text-destructive">
                {moderationQuery.error instanceof Error
                  ? moderationQuery.error.message
                  : "Failed to load moderation queue."}
              </p>
              <button type="button" className={btn} onClick={() => void moderationQuery.refetch()}>
                Retry
              </button>
            </div>
          ) : moderationQuery.isLoading && rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading moderation queue…</p>
          ) : rows.length === 0 ? (
            <Empty text="No listings found matching these filters." />
          ) : (
            <>
              <Table head={["Listing", "Owner", "Price", "Status", "Premium", "Actions"]}>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td className={td}>
                      <button type="button" onClick={() => setReviewing(l)} className="text-left font-medium hover:text-accent">
                        {l.title}
                      </button>
                      <p className="text-xs text-muted-foreground">
                        {l.kind === "vehicle" && l.make
                          ? `${l.make}${l.model ? ` ${l.model}` : ""}${l.year ? ` (${l.year})` : ""} · `
                          : ""}
                        {categoryLabel(l.category)} · {l.neighborhood || l.city}
                      </p>
                      {l.rejection_reason && (
                        <p className="text-xs text-destructive">Reason: {l.rejection_reason}</p>
                      )}
                    </td>
                    <td className={td}>
                      {l.owner_name}
                      {l.owner_verified && <BadgeCheck className="ml-1 inline h-3.5 w-3.5 text-accent" />}
                    </td>
                    <td className={td + " whitespace-nowrap"}>
                      {formatETB(l.price)}/{l.price_unit}
                    </td>
                    <td className={td}>
                      <Status s={l.status} />
                    </td>
                    <td className={td}>
                      <input
                        type="checkbox"
                        checked={l.premium}
                        onChange={(e) =>
                          void act(async () => {
                            await api.updateListing(l.id, { premium: e.target.checked });
                            void qc.invalidateQueries({ queryKey: ["admin", "moderation_queue"] });
                            void qc.invalidateQueries({ queryKey: ["admin", "listings"] });
                          }, "Premium updated")
                        }
                        aria-label="Premium"
                      />
                    </td>
                    <td className={td}>
                      <div className="flex flex-wrap gap-1">
                        <button className={btn} onClick={() => setReviewing(l)}>
                          View details
                        </button>
                        {l.status !== "approved" && (
                          <button
                            type="button"
                            className={btnAccent}
                            onClick={() => void handleApproveListing(l)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        )}
                        {l.status !== "rejected" && (
                          <button
                            type="button"
                            className={btnDanger}
                            onClick={() => setRejectTarget(l)}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          className={btnDanger}
                          onClick={() => setDeleteTarget(l)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
              <PaginationControls
                pagination={pagination}
                itemCount={rows.length}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(next) => { setPageSize(next); setPage(1); }}
              />
            </>
          )}
        </Panel>
      ) : (
        <Panel title={`${d.changeRequests.length} pending change requests`}>
          {d.changeRequests.length === 0 ? (
            <Empty text="No pending change requests right now." />
          ) : (
            <div className="space-y-4">
              {d.changeRequests.map((cr: any) => {
                const liveListing = d.listings.find((l) => l.id === cr.listing_id);
                const changes = (cr.requested_changes as Record<string, any>) ?? {};
                return (
                  <div
                    key={cr.id}
                    className="rounded-xl border border-border bg-card p-4 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-base">
                            {cr.listing_title || liveListing?.title || "Listing Change Request"}
                          </h4>
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                            Pending Review
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Submitted by{" "}
                          <span className="font-medium text-foreground">
                            {cr.owner_name || "Owner"}
                          </span>{" "}
                          ({cr.owner_email || "no email"}) · {ago(cr.created_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          className={btnAccent}
                          onClick={() => void handleReviewChangeRequest(cr.id, "approve")}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve Changes
                        </button>
                        <button
                          className={btnDanger}
                          onClick={() => void handleReviewChangeRequest(cr.id, "reject")}
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border/60 text-muted-foreground">
                            <th className="py-1.5 pr-4 font-semibold w-32">Attribute</th>
                            <th className="py-1.5 px-4 font-semibold text-muted-foreground">
                              Current Live Value
                            </th>
                            <th className="py-1.5 px-4 font-semibold text-accent">
                              Requested New Value
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/40">
                          {Object.entries(changes).map(([field, newVal]) => {
                            let oldVal: any = (liveListing as any)?.[field];
                            let formattedOld = String(oldVal ?? "—");
                            let formattedNew = String(newVal ?? "—");

                            if (field === "price") {
                              formattedOld = formatETB(Number(oldVal || 0));
                              formattedNew = formatETB(Number(newVal || 0));
                            } else if (field === "specifications" && typeof newVal === "object") {
                              formattedOld = JSON.stringify(
                                (liveListing as any)?.specifications ?? {},
                                null,
                                1,
                              );
                              formattedNew = JSON.stringify(newVal, null, 1);
                            }

                            return (
                              <tr key={field} className="hover:bg-muted/20">
                                <td className="py-2 pr-4 font-medium uppercase tracking-wider text-[11px] text-muted-foreground">
                                  {field.replace(/_/g, " ")}
                                </td>
                                <td className="py-2 px-4 text-muted-foreground line-through decoration-destructive/50">
                                  {formattedOld}
                                </td>
                                <td className="py-2 px-4 font-medium text-accent bg-accent-soft/20 rounded">
                                  {formattedNew}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

function BookingFacts({ b }: { b: any }) {
  const rows: [string, string][] = [
    ["Renter", b.renter_name || "Renter"],
    ["Phone", b.phone || "No phone"],
    ["Dates", `${fmtDate(b.start_date)} → ${fmtDate(b.end_date)}`],
    ["Duration", `${b.duration_units ?? b.units ?? 1} ${b.duration_unit ?? "days"}`],
    ["Base amount", formatETB(b.base_amount ?? b.total)],
    ["Service fee", formatETB(b.service_fee ?? 0)],
    ["Deposit", formatETB(b.deposit_amount ?? 0)],
    ["Total", formatETB(b.total_amount ?? b.total)],
  ];
  return (
    <section className="rounded-xl border border-border bg-muted/40 p-3 sm:p-4">
      <h4 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
        <ShieldCheck className="h-4 w-4 shrink-0 text-accent" /> Rental request
      </h4>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm min-[420px]:grid-cols-2">
        {rows.map(([k, v]) => (
          <div
            key={k}
            className="flex min-w-0 justify-between gap-3 border-b border-border/60 py-1"
          >
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 truncate text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 whitespace-pre-wrap text-sm italic text-muted-foreground [overflow-wrap:anywhere]">
        {b.message ? `“${b.message}”` : "No note from renter."}
      </p>
    </section>
  );
}

function BookingsTab({ d }: { d: D }) {
  const act = useAction();
  const qc = useQueryClient();
  const [activeQueue, setActiveQueue] = useState<
    "rental_requests" | "payment_verification" | "disputes" | "all"
  >("rental_requests");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [filterKind, setFilterKind] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [chatBooking, setChatBooking] = useState<any | null>(null);
  const [evidenceBooking, setEvidenceBooking] = useState<any | null>(null);
  const [arbitrationBooking, setArbitrationBooking] = useState<any | null>(null);
  const [reviewBooking, setReviewBooking] = useState<any | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) return;
    const id = setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [searchInput, debouncedSearch]);

  const bookingsPageQuery = useQuery({
    queryKey: ["admin", "bookings", "filtered", { status: filterStatus || undefined, limit: pageSize, offset: (page - 1) * pageSize }],
    queryFn: () =>
      api.getAdminBookings({
        ...(filterStatus ? { status: filterStatus } : {}),
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
    enabled: activeQueue === "all",
    placeholderData: (prev) => prev,
  });

  const title = (id: string) => d.listings.find((l) => l.id === id)?.title ?? "Listing";

  const requestsQueue = d.bookings.filter(
    (b) => b.status === "pending_admin_review" || b.status === "pending",
  );
  const paymentQueue = d.bookings.filter((b) => b.status === "payment_submitted");
  const disputesQueue = d.bookings.filter(
    (b) =>
      b.status === "disputed" || b.dispute_status === "opened" || b.dispute_status === "in_review",
  );

  const rawAllRows = bookingsPageQuery.data ?? [];
  const allRows = rawAllRows.filter((b) => {
    if (filterKind && (b.kind || b.listing?.kind) !== filterKind) return false;
    if (startDate && b.start_date && String(b.start_date).slice(0, 10) < startDate) return false;
    if (endDate && b.end_date && String(b.end_date).slice(0, 10) > endDate) return false;
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      const listingTitle = String(b.listing?.title || title(b.listing_id) || "").toLowerCase();
      const renterName = String(b.renter_name || "").toLowerCase();
      const renterEmail = String(b.renter_email || "").toLowerCase();
      const ownerName = String(b.listing?.owner_name || b.owner_name || "").toLowerCase();
      const bookingId = String(b.id || "").toLowerCase();
      if (
        !bookingId.includes(q) &&
        !listingTitle.includes(q) &&
        !renterName.includes(q) &&
        !renterEmail.includes(q) &&
        !ownerName.includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const hasBookingFilters = Boolean(
    debouncedSearch || filterStatus || filterKind || startDate || endDate,
  );
  const clearBookingFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setFilterStatus("");
    setFilterKind("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const handleAdminReview = async (id: string, action: "approve" | "reject") => {
    let reason = "";
    if (action === "reject") {
      const res = await promptDialog(
        "Reason for rejecting this rental request (communicated to renter):",
      );
      if (res === null) return;
      if (!res.trim()) {
        toast.error("A rejection reason is required.");
        return;
      }
      reason = res.trim();
    }

    await act(
      async () => {
        await api.adminReviewBooking(id, action, reason);
        void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
      },
      action === "approve"
        ? "Rental request approved and forwarded to owner"
        : "Rental request rejected",
    );
  };

  const handleVerifyPayment = async (id: string, action: "verify" | "reject") => {
    let notes = "";
    if (action === "reject") {
      const res = await promptDialog("Explanation for payment rejection (communicated to renter):");
      if (res === null) return;
      notes = res.trim();
    }

    await act(
      async () => {
        await api.verifyBookingPayment(id, action, notes);
        void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
      },
      action === "verify"
        ? "Payment verified! Booking confirmed and in-app chat unlocked."
        : "Payment rejected",
    );
  };

  const handleApproveHandover = async (bookingId: string) => {
    if (
      !(await confirmDialog(
        "Approve physical handover? This confirms the renter received the asset and schedules the owner payout for disbursement within 24 hours.",
      ))
    )
      return;
    await act(async () => {
      await api.approveHandoverPayout(bookingId);
      void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
      void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
    }, "Physical handover approved! Owner payout scheduled for disbursement within 24 hours.");
  };

  const handleResolveDispute = async (
    bookingId: string,
    action: "resolved" | "dismissed",
    payoutAction?: "eligible" | "refund_renter" | "split",
    depositAction?: "refund_full" | "forfeit_to_owner" | "split",
  ) => {
    const notes =
      (await promptDialog("Enter dispute resolution notes for platform records and parties:")) ||
      "Admin dispute adjudication completed.";
    await act(async () => {
      await api.resolveDispute(bookingId, {
        action: action === "resolved" ? "resolve" : "dismiss",
        notes,
        ...(payoutAction ? { payoutAction: payoutAction === "eligible" ? "release" : "hold" } : {}),
        ...(depositAction
          ? {
              depositAction:
                depositAction === "refund_full"
                  ? "refund"
                  : depositAction === "forfeit_to_owner"
                    ? "retain"
                    : "partial",
            }
          : {}),
      });
      void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
      void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
    }, "Dispute successfully adjudicated and settlement instructions updated.");
  };

  const reviewListing = reviewBooking
    ? d.listings.find((l) => l.id === reviewBooking.listing_id)
    : undefined;

  return (
    <div className="space-y-6">
      {reviewBooking && reviewListing && (
        <ListingReviewModal
          listing={reviewListing as any}
          label="Rental request review"
          approveLabel="Approve for Owner"
          onClose={() => setReviewBooking(null)}
          onApprove={() => {
            const id = reviewBooking.id;
            setReviewBooking(null);
            void handleAdminReview(id, "approve");
          }}
          onReject={() => {
            const id = reviewBooking.id;
            setReviewBooking(null);
            void handleAdminReview(id, "reject");
          }}
          extra={<BookingFacts b={reviewBooking} />}
        />
      )}
      {reviewBooking && !reviewListing && (
        <ListingReviewModal
          listing={
            {
              ...(reviewBooking.listing ?? {}),
              id: reviewBooking.listing_id,
              title: reviewBooking.listing?.title || "Listing",
              status: reviewBooking.status,
            } as any
          }
          label="Rental request review"
          approveLabel="Approve for Owner"
          onClose={() => setReviewBooking(null)}
          onApprove={() => {
            const id = reviewBooking.id;
            setReviewBooking(null);
            void handleAdminReview(id, "approve");
          }}
          onReject={() => {
            const id = reviewBooking.id;
            setReviewBooking(null);
            void handleAdminReview(id, "reject");
          }}
          extra={<BookingFacts b={reviewBooking} />}
        />
      )}
      {/* Queue Selectors */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          onClick={() => setActiveQueue("rental_requests")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "rental_requests"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <CalendarCheck className="h-4 w-4" />
          Rental Requests Review
          {requestsQueue.length > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-0.2 text-xs font-semibold text-accent-foreground">
              {requestsQueue.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveQueue("payment_verification")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "payment_verification"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <Banknote className="h-4 w-4" />
          Payment Verification
          {paymentQueue.length > 0 && (
            <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-xs font-semibold text-white">
              {paymentQueue.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveQueue("disputes")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "disputes"
              ? "bg-destructive text-destructive-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          Rental Disputes
          {disputesQueue.length > 0 && (
            <span className="rounded-full bg-destructive px-1.5 py-0.2 text-xs font-semibold text-white">
              {disputesQueue.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveQueue("all")}
          className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
            activeQueue === "all"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "bg-muted text-muted-foreground hover:bg-muted/80"
          }`}
        >
          All Bookings ({d.bookings.length})
        </button>
      </div>

      {activeQueue === "rental_requests" && (
        <Panel title={`${requestsQueue.length} rental requests awaiting admin review`}>
          {requestsQueue.length === 0 ? (
            <Empty text="No rental requests currently waiting for admin review." />
          ) : (
            <div className="grid min-w-0 gap-3 p-1 md:grid-cols-2 2xl:grid-cols-3">
              {requestsQueue.map((b) => (
                <article
                  key={b.id}
                  className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {b.listing?.title || title(b.listing_id)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {b.listing?.city || "Listing"} · {b.kind}
                    </p>
                  </div>
                  <dl className="grid grid-cols-1 gap-2 text-sm min-[420px]:grid-cols-2">
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">Renter</dt>
                      <dd className="truncate font-medium">{b.renter_name || "Renter"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">Dates</dt>
                      <dd className="font-medium">
                        {fmtDate(b.start_date)} → {fmtDate(b.end_date)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">Total</dt>
                      <dd className="font-bold text-accent">
                        {formatETB(b.total_amount ?? b.total)}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">Duration</dt>
                      <dd className="font-medium">
                        {b.duration_units ?? b.units ?? 1} {b.duration_unit ?? "days"}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <button className={btnAccent} onClick={() => setReviewBooking(b)}>
                      Review details
                    </button>
                    <button
                      className={btnDanger}
                      onClick={() => void handleAdminReview(b.id, "reject")}
                    >
                      Reject
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </Panel>
      )}

      {activeQueue === "payment_verification" && (
        <Panel title={`${paymentQueue.length} payments awaiting verification`}>
          {paymentQueue.length === 0 ? (
            <Empty text="No payments currently waiting for verification." />
          ) : (
            <Table
              head={[
                "Listing",
                "Renter",
                "Total Amount",
                "Method & Reference",
                "Submitted",
                "Actions",
              ]}
            >
              {paymentQueue.map((b) => (
                <tr key={b.id}>
                  <td className={td}>
                    <Link
                      to="/rentals/$id"
                      params={{ id: b.listing_id }}
                      className="font-semibold hover:text-accent"
                    >
                      {b.listing?.title || title(b.listing_id)}
                    </Link>
                  </td>
                  <td className={td}>
                    <p className="font-medium">{b.renter_name || "Renter"}</p>
                    <p className="text-xs text-muted-foreground">{b.phone}</p>
                  </td>
                  <td className={td}>
                    <p className="font-bold text-base text-accent">
                      {formatETB(b.total_amount ?? b.total)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Deposit: {formatETB(b.deposit_amount ?? 0)} · Fee:{" "}
                      {formatETB(b.service_fee ?? 0)}
                    </p>
                  </td>
                  <td className={td}>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold uppercase">
                      {b.payment?.method || "Telebirr / Transfer"}
                    </span>
                    <p className="text-xs font-mono font-medium mt-1">
                      Ref: {b.payment?.reference || "Pending ref"}
                    </p>
                  </td>
                  <td className={td + " whitespace-nowrap text-xs text-muted-foreground"}>
                    {ago(b.payment_submitted_at || b.created_at)}
                  </td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-1">
                      <button
                        className={btnAccent}
                        onClick={() => void handleVerifyPayment(b.id, "verify")}
                      >
                        Verify & Confirm
                      </button>
                      <button
                        className={btnDanger}
                        onClick={() => void handleVerifyPayment(b.id, "reject")}
                      >
                        Reject Payment
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      )}

      {activeQueue === "disputes" && (
        <Panel title={`${disputesQueue.length} rental disputes awaiting resolution`}>
          {disputesQueue.length === 0 ? (
            <Empty text="No open rental disputes right now." />
          ) : (
            <Table
              head={["Listing & Parties", "Financials in Custody", "Dispute Claims", "Actions"]}
            >
              {disputesQueue.map((b) => (
                <tr key={b.id}>
                  <td className={td}>
                    <p className="font-semibold">{b.listing?.title || title(b.listing_id)}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Renter:{" "}
                      <span className="font-medium text-foreground">
                        {b.renter_name ||
                          d.profiles.find((p) => p.id === b.renter_id)?.full_name ||
                          "Renter"}
                      </span>{" "}
                      · Owner:{" "}
                      <span className="font-medium text-foreground">
                        {b.listing?.owner_name ||
                          b.owner_name ||
                          d.profiles.find((p) => p.id === b.owner_id)?.full_name ||
                          "Owner"}
                      </span>
                    </p>
                    <span className="mt-1 inline-block rounded bg-destructive/15 px-2 py-0.5 text-xs font-bold text-destructive">
                      Disputed by{" "}
                      {b.dispute_raised_by === b.renter_id
                        ? b.renter_name ||
                          d.profiles.find((p) => p.id === b.renter_id)?.full_name ||
                          "Renter"
                        : b.dispute_raised_by === b.owner_id
                          ? b.listing?.owner_name ||
                            b.owner_name ||
                            d.profiles.find((p) => p.id === b.owner_id)?.full_name ||
                            "Owner"
                          : "Party"}
                    </span>
                  </td>
                  <td className={td}>
                    <p className="font-bold text-foreground">
                      Base: {formatETB(b.base_amount ?? b.total)}
                    </p>
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                      Deposit: {formatETB(b.deposit_amount ?? 0)}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Payout status:{" "}
                      <span className="font-semibold uppercase text-destructive">
                        {b.payout_status || "on_hold"}
                      </span>
                    </p>
                  </td>
                  <td className={td}>
                    <div className="max-w-xs space-y-1">
                      <p className="text-xs font-semibold text-foreground">
                        {b.dispute_status || "Damage / Breach Report"}
                      </p>
                      {b.notes && (
                        <p className="text-xs text-muted-foreground italic line-clamp-3">
                          “{b.notes}”
                        </p>
                      )}
                    </div>
                  </td>
                  <td className={td}>
                    <div className="flex flex-col gap-1.5">
                      <button
                        className={btnAccent}
                        onClick={() =>
                          setArbitrationBooking({
                            ...b,
                            renter_name:
                              b.renter_name ||
                              d.profiles.find((p) => p.id === b.renter_id)?.full_name ||
                              "Renter",
                            owner_name:
                              b.listing?.owner_name ||
                              b.owner_name ||
                              d.profiles.find((p) => p.id === b.owner_id)?.full_name ||
                              "Asset Owner",
                          })
                        }
                        title="Open comprehensive arbitration dossier and decision interface"
                      >
                        <Scale className="h-3.5 w-3.5" /> Adjudicate
                      </button>
                      <button
                        className={btn}
                        onClick={() => setEvidenceBooking(b)}
                        title="Inspect digital check-in and return photos"
                      >
                        <Camera className="h-3.5 w-3.5" /> Handover Evidence
                      </button>
                      <button
                        className={btn}
                        onClick={() => setChatBooking(b)}
                        title="Review in-app communication between parties"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> In-App Chat
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      )}

      {activeQueue === "all" && (
        <Panel title={`${allRows.length} bookings`}>
          <div className="space-y-4">
            <FilterToolbar
              searchValue={searchInput}
              onSearchChange={setSearchInput}
              searchLabel="Search bookings"
              searchPlaceholder="Booking ID, renter, listing, or owner"
              isFetching={bookingsPageQuery.isFetching && rawAllRows.length > 0}
              activeFilters={[
                ...(debouncedSearch
                  ? [
                      {
                        key: "q",
                        label: `Search: "${debouncedSearch}"`,
                        onRemove: () => {
                          setSearchInput("");
                          setDebouncedSearch("");
                          setPage(1);
                        },
                      },
                    ]
                  : []),
                ...(filterStatus
                  ? [
                      {
                        key: "status",
                        label: `Status: ${filterStatus.replace(/_/g, " ")}`,
                        onRemove: () => {
                          setFilterStatus("");
                          setPage(1);
                        },
                      },
                    ]
                  : []),
                ...(filterKind
                  ? [
                      {
                        key: "kind",
                        label: `Kind: ${filterKind}`,
                        onRemove: () => {
                          setFilterKind("");
                          setPage(1);
                        },
                      },
                    ]
                  : []),
                ...(startDate
                  ? [
                      {
                        key: "start",
                        label: `From: ${startDate}`,
                        onRemove: () => {
                          setStartDate("");
                          setPage(1);
                        },
                      },
                    ]
                  : []),
                ...(endDate
                  ? [
                      {
                        key: "end",
                        label: `To: ${endDate}`,
                        onRemove: () => {
                          setEndDate("");
                          setPage(1);
                        },
                      },
                    ]
                  : []),
              ] satisfies ActiveFilterChip[]}
              onClearAll={clearBookingFilters}
            >
              <div>
                <label htmlFor="booking-status-filter" className="mb-1 block text-xs font-medium text-muted-foreground">
                  Status
                </label>
                <select
                  id="booking-status-filter"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value);
                    setPage(1);
                  }}
                  className={input + " h-9 w-48 text-xs"}
                >
                  <option value="">All statuses</option>
                  <option value="pending_admin_review">Pending admin review</option>
                  <option value="pending_owner_approval">Pending owner approval</option>
                  <option value="accepted_awaiting_payment">Awaiting payment</option>
                  <option value="payment_submitted">Payment submitted</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="disputed">Disputed</option>
                </select>
              </div>
              <div>
                <label htmlFor="booking-kind-filter" className="mb-1 block text-xs font-medium text-muted-foreground">
                  Asset type
                </label>
                <select
                  id="booking-kind-filter"
                  value={filterKind}
                  onChange={(e) => {
                    setFilterKind(e.target.value);
                    setPage(1);
                  }}
                  className={input + " h-9 w-32 text-xs"}
                >
                  <option value="">All types</option>
                  <option value="property">Property</option>
                  <option value="vehicle">Vehicle</option>
                  <option value="equipment">Equipment</option>
                </select>
              </div>
              <div>
                <label htmlFor="booking-start-date" className="mb-1 block text-xs font-medium text-muted-foreground">
                  From date
                </label>
                <input
                  id="booking-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className={input + " h-9 w-36 text-xs"}
                />
              </div>
              <div>
                <label htmlFor="booking-end-date" className="mb-1 block text-xs font-medium text-muted-foreground">
                  To date
                </label>
                <input
                  id="booking-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className={input + " h-9 w-36 text-xs"}
                />
              </div>
            </FilterToolbar>

            {bookingsPageQuery.isError ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <p className="text-sm text-destructive">
                  {bookingsPageQuery.error instanceof Error
                    ? bookingsPageQuery.error.message
                    : "Failed to load bookings."}
                </p>
                <button type="button" className={btn} onClick={() => void bookingsPageQuery.refetch()}>
                  Retry
                </button>
              </div>
            ) : bookingsPageQuery.isLoading && rawAllRows.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Loading bookings…</p>
            ) : allRows.length === 0 ? (
              <Empty text={hasBookingFilters ? "No bookings match the active filters." : "No bookings found."}>
                {hasBookingFilters && (
                  <button type="button" className={btn} onClick={clearBookingFilters}>
                    Clear all filters
                  </button>
                )}
              </Empty>
            ) : (
              <>
                <Table head={["Booking & Listing", "Renter", "Dates", "Total", "Status", "Actions"]}>
                  {allRows.map((b) => (
                    <tr key={b.id}>
                      <td className={td}>
                        <Link
                          to="/rentals/$id"
                          params={{ id: b.listing_id }}
                          className="font-medium hover:text-accent"
                        >
                          {b.listing?.title || title(b.listing_id)}
                        </Link>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          #{String(b.id).slice(0, 8)}
                        </p>
                      </td>
                      <td className={td}>
                        <p className="font-medium">{b.renter_name || "—"}</p>
                        {b.phone && <p className="text-xs text-muted-foreground tabular-nums">{b.phone}</p>}
                      </td>
                      <td className={td + " whitespace-nowrap tabular-nums"}>
                        {fmtDate(b.start_date)} → {fmtDate(b.end_date)}
                      </td>
                      <td className={td + " tabular-nums"}>{formatETB(b.total_amount ?? b.total)}</td>
                      <td className={td}>
                        <Status s={b.status} />
                      </td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">
                          {["confirmed", "active", "disputed", "completed"].includes(b.status) && (
                            <button type="button" className={btn} onClick={() => setChatBooking(b)}>
                              Chat
                            </button>
                          )}
                          {["active", "completed", "disputed"].includes(b.status) && (
                            <button type="button" className={btn} onClick={() => setEvidenceBooking(b)}>
                              Evidence
                            </button>
                          )}
                          {b.status === "active" &&
                            (b.payout_status === "eligible" ? (
                              <span className="inline-flex items-center rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                                Payout in 24h
                              </span>
                            ) : (
                              <button
                                type="button"
                                className={btnAccent}
                                onClick={() => void handleApproveHandover(b.id)}
                                title="Approve physical check-in and release owner payout within 24 hours"
                              >
                                Approve Handover (24h)
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </Table>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    Page <strong className="text-foreground">{page}</strong> · Showing{" "}
                    <strong className="text-foreground">{allRows.length}</strong> records
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5">
                      <span>Rows</span>
                      <select
                        aria-label="Booking rows per page"
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value));
                          setPage(1);
                        }}
                        className={input + " h-7 w-16 px-2 text-xs"}
                      >
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className={btn + " h-7 px-2"}
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </button>
                    <button
                      type="button"
                      className={btn + " h-7 px-2"}
                      disabled={rawAllRows.length < pageSize}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </Panel>
      )}

      {chatBooking && (
        <BookingChatModal
          bookingId={chatBooking.id}
          listingTitle={chatBooking.listing?.title || title(chatBooking.listing_id)}
          onClose={() => setChatBooking(null)}
          viewer="admin"
        />
      )}

      {evidenceBooking && (
        <HandoverEvidenceModal
          bookingId={evidenceBooking.id}
          onClose={() => setEvidenceBooking(null)}
        />
      )}

      {arbitrationBooking && (
        <AdminArbitrationModal
          booking={arbitrationBooking}
          onClose={() => setArbitrationBooking(null)}
          onSuccess={() => {
            void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
            void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
            setArbitrationBooking(null);
          }}
        />
      )}
    </div>
  );
}

function ArbitrationTab({ d }: { d: D }) {
  const qc = useQueryClient();
  const [chatBooking, setChatBooking] = useState<any | null>(null);
  const [evidenceBooking, setEvidenceBooking] = useState<any | null>(null);
  const [arbitrationBooking, setArbitrationBooking] = useState<any | null>(null);

  const title = (id: string) => d.listings.find((l) => l.id === id)?.title ?? "Listing";
  const disputes = d.bookings.filter(
    (b) =>
      b.status === "disputed" || b.dispute_status === "opened" || b.dispute_status === "in_review",
  );

  const totalBaseEscrow = disputes.reduce(
    (s, b) => s + (Number(b.base_amount) || Number(b.total) || 0),
    0,
  );
  const totalDepositEscrow = disputes.reduce((s, b) => s + (Number(b.deposit_amount) || 0), 0);
  const totalInCustody = totalBaseEscrow + totalDepositEscrow;

  return (
    <div className="space-y-6">
      <StatGrid>
        <StatCard
          icon={Scale}
          label="Disputes in Arbitration"
          value={disputes.length}
          tone={disputes.length > 0 ? "destructive" : "accent"}
        />
        <StatCard
          icon={Landmark}
          label="Total Funds Frozen"
          value={formatETB(totalInCustody)}
          hint={`Rent: ${formatETB(totalBaseEscrow)} · Deposit: ${formatETB(totalDepositEscrow)}`}
          tone="warning"
        />
        <StatCard
          icon={AlertTriangle}
          label="Security Deposits Held"
          value={formatETB(totalDepositEscrow)}
          tone="warning"
        />
        <StatCard
          icon={ShieldCheck}
          label="Escrow Status"
          value="Custody Protected"
          hint="Released only upon arbitration order"
          tone="primary"
        />
      </StatGrid>

      <Panel title={`${disputes.length} rental disputes in arbitration queue`}>
        {disputes.length === 0 ? (
          <Empty text="No open rental disputes right now. All active rentals and check-outs are in good standing." />
        ) : (
          <Table head={["Dispute", "Escrow", "Claim", "Actions"]}>
            {disputes.map((b) => {
              const rawReason = b.dispute_reason || "Rental dispute under arbitration.";
              let category = "Rental Dispute";
              let description = rawReason;
              let claimedAmount: string | null = null;

              if (rawReason.includes(": ")) {
                const colonIndex = rawReason.indexOf(": ");
                category = rawReason.substring(0, colonIndex);
                description = rawReason.substring(colonIndex + 2);
              }

              const claimedMatch = description.match(/\[Claimed Amount: ETB ([\d,.]+)\]/);
              if (claimedMatch) {
                const numericClaim = Number(claimedMatch[1].replace(/,/g, ""));
                claimedAmount = Number.isFinite(numericClaim)
                  ? formatETB(numericClaim)
                  : `ETB ${claimedMatch[1]}`;
                description = description.replace(/\[Claimed Amount: ETB [\d,.]+\]\s*/, "");
              }

              const renterName =
                b.renter_name ||
                d.profiles.find((p) => p.id === b.renter_id)?.full_name ||
                "Renter";
              const ownerName =
                b.listing?.owner_name ||
                b.owner_name ||
                d.profiles.find((p) => p.id === b.owner_id)?.full_name ||
                "Owner";

              return (
                <tr key={b.id}>
                  <td className={td}>
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to="/rentals/$id"
                          params={{ id: b.listing_id }}
                          className="font-semibold text-foreground hover:text-accent"
                        >
                          {b.listing?.title || title(b.listing_id)}
                        </Link>
                        <Status s="opened" />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Renter: <span className="font-medium text-foreground">{renterName}</span>
                        {" · "}
                        Owner: <span className="font-medium text-foreground">{ownerName}</span>
                      </p>
                      {b.renter_fayda_verified && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="h-3.5 w-3.5" /> Fayda Verified
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={td}>
                    <div className="space-y-1 text-xs sm:min-w-[10rem]">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">Rent</span>
                        <span className="font-semibold text-foreground">
                          {formatETB(b.base_amount ?? b.total)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">Deposit</span>
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {formatETB(b.deposit_amount ?? 0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 pt-0.5">
                        <span className="text-muted-foreground">Payout</span>
                        <Status s={b.payout_status || "on_hold"} />
                      </div>
                    </div>
                  </td>
                  <td className={td}>
                    <div className="max-w-xs space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                          {category}
                        </span>
                        {claimedAmount && (
                          <span className="rounded-full bg-destructive/15 px-2.5 py-0.5 text-[11px] font-semibold text-destructive">
                            Claimed: {claimedAmount}
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-foreground/90">
                        {description}
                      </p>
                    </div>
                  </td>
                  <td className={td}>
                    <div className="space-y-1.5">
                      <button
                        className={`${btnAccent} w-full justify-center`}
                        onClick={() =>
                          setArbitrationBooking({
                            ...b,
                            renter_name: renterName,
                            owner_name:
                              b.listing?.owner_name ||
                              b.owner_name ||
                              d.profiles.find((p) => p.id === b.owner_id)?.full_name ||
                              "Asset Owner",
                          })
                        }
                        title="Open arbitration dossier and record settlement order"
                      >
                        <Scale className="h-3.5 w-3.5" /> Adjudicate Dispute
                      </button>
                      <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-col">
                        <button
                          className={`${btn} justify-center`}
                          onClick={() => setEvidenceBooking(b)}
                          title="View inspection photos and condition records"
                        >
                          <Camera className="h-3.5 w-3.5" /> Evidence
                        </button>
                        <button
                          className={`${btn} justify-center`}
                          onClick={() => setChatBooking(b)}
                          title="Review messages between parties"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> Chat
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>

      {arbitrationBooking && (
        <AdminArbitrationModal
          booking={arbitrationBooking}
          onClose={() => setArbitrationBooking(null)}
          onSuccess={() => {
            void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
            void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
            setArbitrationBooking(null);
          }}
        />
      )}

      {chatBooking && (
        <BookingChatModal
          bookingId={chatBooking.id}
          listingTitle={chatBooking.listing?.title || title(chatBooking.listing_id)}
          onClose={() => setChatBooking(null)}
          isOwner={false}
        />
      )}

      {evidenceBooking && (
        <HandoverEvidenceModal
          bookingId={evidenceBooking.id}
          onClose={() => setEvidenceBooking(null)}
        />
      )}
    </div>
  );
}

function PaymentsTab({ d }: { d: D }) {
  const act = useAction();
  const qc = useQueryClient();

  const { data: payouts = [] } = useQuery({
    queryKey: ["admin", "payouts"],
    queryFn: () => api.getAdminPayouts().catch(() => []),
  });

  const handleDisburse = async (payoutId: string) => {
    if (!(await confirmDialog("Confirm payout disbursement to owner's registered bank account?")))
      return;
    await act(async () => {
      await api.disbursePayout(payoutId);
      void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
      void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
    }, "Payout marked as disbursed to owner.");
  };

  const handleApproveHandover = async (bookingId: string) => {
    if (
      !(await confirmDialog(
        "Approve physical handover? This confirms the renter received the asset and schedules the owner payout for disbursement within 24 hours.",
      ))
    )
      return;
    await act(async () => {
      await api.approveHandoverPayout(bookingId);
      void qc.invalidateQueries({ queryKey: ["admin", "bookings"] });
      void qc.invalidateQueries({ queryKey: ["admin", "payouts"] });
    }, "Handover approved! Owner payout scheduled for disbursement within 24 hours.");
  };

  const gmv = d.payments.reduce((s, p) => s + Number(p.amount), 0);
  const com = d.payments.reduce((s, p) => s + Number(p.commission_amount), 0);
  const eligiblePayouts = payouts.filter((p: any) => p.status === "eligible");
  const onHoldPayouts = payouts.filter((p: any) => p.status === "on_hold");

  return (
    <div className="space-y-6">
      <StatGrid>
        <StatCard icon={Banknote} label="Total recorded" value={formatETB(gmv)} />
        <StatCard
          icon={Percent}
          label="Platform service fees"
          value={formatETB(com)}
          tone="primary"
        />
        <StatCard
          icon={Landmark}
          label="Eligible for Payout"
          value={eligiblePayouts.length}
          hint={`${formatETB(eligiblePayouts.reduce((s: number, p: any) => s + Number(p.net_payout), 0))}`}
          tone="warning"
        />
        <StatCard
          icon={AlertTriangle}
          label="Payouts on Hold"
          value={onHoldPayouts.length}
          {...(onHoldPayouts.length > 0 ? { tone: "destructive" as const } : {})}
        />
      </StatGrid>

      {/* Custody & Payout Settlements Panel */}
      <Panel title={`${payouts.length} platform escrow & settlement payouts`}>
        {payouts.length === 0 ? (
          <Empty text="No payout records created yet. Payout records are generated upon admin payment verification." />
        ) : (
          <Table
            head={[
              "Payout ID & Booking",
              "Owner & Bank Account",
              "Gross / Service Fee",
              "Net Owner Payout",
              "Dispute Window & Status",
              "Action",
            ]}
          >
            {payouts.map((p: any) => {
              const isEligible = p.status === "eligible";
              const isOnHold = p.status === "on_hold";
              const isDisbursed = p.status === "disbursed";

              return (
                <tr key={p.id}>
                  <td className={td}>
                    <p className="font-mono text-xs font-semibold">{p.id.slice(0, 10)}…</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Booking: {p.booking_id?.slice(0, 8)}…
                    </p>
                  </td>
                  <td className={td}>
                    <p className="font-medium text-xs">
                      Owner: {d.profiles.find((pr) => pr.id === p.owner_id)?.full_name || "Owner"}
                    </p>
                    {p.payout_method ? (
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {p.payout_method.bank_name} · {p.payout_method.account_number_masked}
                      </p>
                    ) : (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Default CBE Transfer
                      </p>
                    )}
                  </td>
                  <td className={td}>
                    <p className="font-semibold text-xs">{formatETB(p.gross_amount)}</p>
                    <p className="text-[10px] text-muted-foreground">
                      Fee: {formatETB(p.service_fee)}
                    </p>
                  </td>
                  <td className={td}>
                    <p className="font-bold text-accent">{formatETB(p.net_payout)}</p>
                  </td>
                  <td className={td}>
                    <div className="space-y-1">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          isEligible
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : isOnHold
                              ? "bg-destructive/15 text-destructive"
                              : isDisbursed
                                ? "bg-muted text-muted-foreground"
                                : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
                        }`}
                      >
                        {p.status?.replace(/_/g, " ")}
                      </span>
                      {p.eligible_at && (
                        <p className="text-[10px] text-muted-foreground">
                          Eligible: {fmtDate(p.eligible_at)}
                        </p>
                      )}
                    </div>
                  </td>
                  <td className={td}>
                    {isEligible && (
                      <button className={btnAccent} onClick={() => void handleDisburse(p.id)}>
                        Disburse
                      </button>
                    )}
                    {!isEligible && !isOnHold && !isDisbursed && (
                      <button
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                        onClick={() => void handleApproveHandover(p.booking_id)}
                        title="Approve physical check-in and release owner payout within 24 hours"
                      >
                        Approve (24h)
                      </button>
                    )}
                    {isOnHold && (
                      <span className="text-xs text-destructive font-medium">
                        Frozen in Dispute
                      </span>
                    )}
                    {isDisbursed && (
                      <span className="text-xs text-muted-foreground">
                        Disbursed {p.disbursed_at ? fmtDate(p.disbursed_at) : ""}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>

      <Panel title="Commission per month">
        <BarsChart
          data={seriesByMonth(
            d.payments,
            (p) => p.created_at,
            (p) => Number(p.commission_amount),
          )}
        />
      </Panel>
      <Panel title="All payments">
        {d.payments.length === 0 ? (
          <Empty text="No payments recorded yet." />
        ) : (
          <Table head={["Date", "Amount", "Method", "Reference", "Commission"]}>
            {d.payments.map((p) => (
              <tr key={p.id}>
                <td className={td}>{fmtDate(p.created_at)}</td>
                <td className={td + " font-medium"}>{formatETB(p.amount)}</td>
                <td className={td + " capitalize"}>{p.method.replace("_", " ")}</td>
                <td className={td}>{p.reference || "—"}</td>
                <td className={td}>
                  {formatETB(p.commission_amount)} ({p.commission_rate}%)
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}

function ReportsTab({ d }: { d: D }) {
  const act = useAction();
  return (
    <Panel title={`${d.reports.length} reports`}>
      {d.reports.length === 0 ? (
        <Empty text="No reports filed." />
      ) : (
        <ul className="-my-2 divide-y divide-border">
          {d.reports.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Status s={r.status} />
                  <span className="text-xs uppercase text-muted-foreground">{r.kind}</span>
                  <span className="text-xs text-muted-foreground">{ago(r.created_at)}</span>
                </div>
                <p className="mt-1 font-medium">{r.reason}</p>
                {r.details && <p className="text-sm text-muted-foreground">{r.details}</p>}
                {r.admin_note && <p className="mt-1 text-xs">Note: {r.admin_note}</p>}
              </div>
              <select
                value={r.status}
                className={input + " h-8 w-36"}
                onChange={async (e) => {
                  const value = e.target.value;
                  const note =
                    value === "resolved" || e.target.value === "dismissed"
                      ? ((await promptDialog("Note for the reporter (optional)")) ?? "")
                      : r.admin_note;
                  void act(
                    () =>
                      supabase
                        .from("reports")
                        .update({ status: value, admin_note: note.slice(0, 500) })
                        .eq("id", r.id),
                    "Report updated",
                  );
                }}
              >
                <option value="open">Open</option>
                <option value="reviewing">Reviewing</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ReviewsTab({ d }: { d: D }) {
  const act = useAction();
  return (
    <Panel title={`${d.reviews.length} reviews`}>
      {d.reviews.length === 0 ? (
        <Empty text="No reviews yet." />
      ) : (
        <Table head={["Reviewer", "Rating", "Comment", "Status", ""]}>
          {d.reviews.map((r) => (
            <tr key={r.id}>
              <td className={td}>{r.reviewer_name}</td>
              <td className={td}>{"★".repeat(r.rating)}</td>
              <td className={td + " max-w-sm"}>{r.comment || "—"}</td>
              <td className={td}>
                <Status s={r.hidden ? "hidden" : "active"} />
              </td>
              <td className={td}>
                <button
                  className={btn}
                  onClick={() =>
                    void act(
                      () => supabase.from("reviews").update({ hidden: !r.hidden }).eq("id", r.id),
                      "Review updated",
                    )
                  }
                >
                  {r.hidden ? "Show" : "Hide"}
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

function CategoriesTab() {
  const act = useAction();
  const qc = useQueryClient();
  const categoriesAdminQuery = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: async () => {
      try {
        return await api.getCategories();
      } catch {
        const { data, error } = await supabase.from("categories").select("*").order("sort");
        if (error) throw new Error(error.message);
        return data ?? [];
      }
    },
  });
  const data = categoriesAdminQuery.data ?? [];
  const [form, setForm] = useState({ id: "", label: "", blurb: "", kind: "property" });
  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
      <Panel title={`Categories (${data.length})`}>
        {categoriesAdminQuery.isError ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <p className="text-sm text-destructive">Failed to load categories.</p>
            <button type="button" className={btn} onClick={() => void categoriesAdminQuery.refetch()}>
              Retry
            </button>
          </div>
        ) : categoriesAdminQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading categories…</p>
        ) : data.length === 0 ? (
          <Empty text="No categories configured yet." />
        ) : (
          <Table head={["Category", "Type", "Visible"]}>
            {data.map((c) => (
              <tr key={c.id}>
                <td className={td}>
                  <p className="font-medium">{c.label}</p>
                  <p className="text-xs text-muted-foreground">{c.blurb}</p>
                </td>
                <td className={td + " capitalize"}>{c.kind}</td>
                <td className={td}>
                  <input
                    type="checkbox"
                    checked={c.active}
                    onChange={(e) =>
                      void act(
                        async () => {
                          const res = await supabase
                            .from("categories")
                            .update({ active: e.target.checked })
                            .eq("id", c.id);
                          if (res.error) throw new Error(res.error.message);
                          await qc.invalidateQueries({ queryKey: ["categories"] });
                        },
                        "Category updated",
                      )
                    }
                    aria-label={`Visible: ${c.label}`}
                  />
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title="Add category">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const id = form.id
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9-]/g, "-");
            if (!id || !form.label.trim()) return;
            void act(
              async () => {
                const res = await supabase.from("categories").insert({
                  id,
                  label: form.label.trim(),
                  blurb: form.blurb.trim(),
                  kind: form.kind,
                  active: true,
                  sort: data.length + 1,
                });
                if (res.error) throw new Error(res.error.message);
                await qc.invalidateQueries({ queryKey: ["categories"] });
              },
              "Category added",
            ).then((ok) => ok && setForm({ id: "", label: "", blurb: "", kind: "property" }));
          }}
        >
          <div>
            <label htmlFor="cat-id" className="mb-1 block text-xs font-medium text-muted-foreground">
              Category slug ID
            </label>
            <input
              id="cat-id"
              required
              placeholder="e.g. motorbike"
              value={form.id}
              onChange={(e) => setForm({ ...form, id: e.target.value })}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="cat-label" className="mb-1 block text-xs font-medium text-muted-foreground">
              Display label
            </label>
            <input
              id="cat-label"
              required
              placeholder="e.g. Motorbikes"
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="cat-blurb" className="mb-1 block text-xs font-medium text-muted-foreground">
              Short description
            </label>
            <input
              id="cat-blurb"
              placeholder="Short description"
              value={form.blurb}
              onChange={(e) => setForm({ ...form, blurb: e.target.value })}
              className={input}
            />
          </div>
          <div>
            <label htmlFor="cat-kind" className="mb-1 block text-xs font-medium text-muted-foreground">
              Asset type
            </label>
            <select
              id="cat-kind"
              value={form.kind}
              onChange={(e) => setForm({ ...form, kind: e.target.value })}
              className={input}
            >
              <option value="property">Property</option>
              <option value="vehicle">Vehicle</option>
              <option value="equipment">Equipment</option>
            </select>
          </div>
          <button type="submit" className={btnAccent + " h-9 w-full justify-center"}>
            Add category
          </button>
        </form>
      </Panel>
    </div>
  );
}

function SettingsTab() {
  const act = useAction();
  const { data } = useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () =>
      (await supabase.from("platform_settings").select("*").eq("id", 1).single()).data,
  });
  if (!data) return null;
  return (
    <Panel title="Platform settings" className="max-w-xl">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void act(
            () =>
              supabase
                .from("platform_settings")
                .update({
                  commission_rate: Number(f.get("commission_rate")),
                  premium_fee: Number(f.get("premium_fee")),
                  support_email: String(f.get("support_email")),
                })
                .eq("id", 1),
            "Settings saved",
          );
        }}
      >
        <label className="block text-sm font-medium">
          Commission rate (%) — between 2 and 5
          <input
            name="commission_rate"
            type="number"
            step="0.5"
            min={2}
            max={5}
            defaultValue={data.commission_rate}
            className={input + " mt-1"}
          />
        </label>
        <label className="block text-sm font-medium">
          Premium listing fee (ETB)
          <input
            name="premium_fee"
            type="number"
            min={0}
            defaultValue={data.premium_fee}
            className={input + " mt-1"}
          />
        </label>
        <label className="block text-sm font-medium">
          Support email
          <input
            name="support_email"
            type="email"
            defaultValue={data.support_email}
            className={input + " mt-1"}
          />
        </label>
        <p className="text-xs text-muted-foreground">Last updated {fmtDate(data.updated_at)}</p>
        <button className={btnAccent + " h-9"}>Save settings</button>
      </form>
    </Panel>
  );
}

function AuditTab({ d }: { d: D }) {
  const who = (id: string | null) => d.profiles.find((p) => p.id === id)?.full_name || "System";
  return (
    <Panel title="Audit log">
      {d.audit.length === 0 ? (
        <Empty text="No admin actions recorded yet." />
      ) : (
        <Table head={["When", "Who", "Action", "Target"]}>
          {d.audit.map((a) => (
            <tr key={a.id}>
              <td className={td + " whitespace-nowrap text-muted-foreground"}>
                {ago(a.created_at)}
              </td>
              <td className={td}>{who(a.actor_id)}</td>
              <td className={td + " font-medium"}>{a.action}</td>
              <td className={td + " text-muted-foreground"}>
                {a.entity} {String((a.details as Record<string, unknown>)?.["title"] ?? "")}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

const PLAN_NAMES: Record<string, string> = {
  business_basic: "Business Basic",
  business_pro: "Business Pro",
};

function SubscriptionsTab({ d }: { d: D }) {
  const act = useAction();
  const { data: subs = [] } = useQuery(
    q("subscriptions", () =>
      supabase.from("subscriptions").select("*").order("created_at", { ascending: false }),
    ),
  );
  const owners = d.profiles.filter((p) =>
    d.roles.some((r) => r.user_id === p.id && r.role === "owner"),
  );
  const name = (id: string) => d.profiles.find((p) => p.id === id)?.full_name || "Owner";
  const billing = d.reports.filter(
    (r) => r.reason.startsWith("Billing:") && (r.status === "open" || r.status === "reviewing"),
  );
  const featured = d.listings.filter((l) => l.premium);
  return (
    <div className="space-y-6">
      <Panel title={`Open billing requests (${billing.length})`}>
        {billing.length === 0 ? (
          <Empty text="No pending plan or featured requests." />
        ) : (
          <ul className="-my-2 divide-y divide-border">
            {billing.map((r) => {
              const listing = d.listings.find((l) => l.id === r.listing_id);
              const plan = r.reason.includes("Business Pro")
                ? "business_pro"
                : r.reason.includes("Business Basic")
                  ? "business_basic"
                  : null;
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{r.reason.replace("Billing: ", "")}</p>
                    <p className="text-xs text-muted-foreground">
                      {name(r.reporter_id)} · {ago(r.created_at)}
                    </p>
                  </div>
                  {listing && (
                    <button
                      className={btnAccent}
                      onClick={() =>
                        void act(async () => {
                          const res = await supabase
                            .from("listings")
                            .update({ premium: true })
                            .eq("id", listing.id);
                          if (res.error) return res;
                          return supabase
                            .from("reports")
                            .update({
                              status: "resolved",
                              admin_note: "Payment confirmed — your listing is now featured.",
                            })
                            .eq("id", r.id);
                        }, "Listing featured")
                      }
                    >
                      Confirm & feature
                    </button>
                  )}
                  {plan && (
                    <button
                      className={btnAccent}
                      onClick={() =>
                        void act(async () => {
                          const ends = new Date();
                          ends.setMonth(ends.getMonth() + 1);
                          const res = await supabase
                            .from("subscriptions")
                            .insert({
                              owner_id: r.reporter_id,
                              plan,
                              ends_at: ends.toISOString(),
                              notes: "Activated from owner request",
                            });
                          if (res.error) return res;
                          return supabase
                            .from("reports")
                            .update({
                              status: "resolved",
                              admin_note: `Payment confirmed — ${PLAN_NAMES[plan]} is active.`,
                            })
                            .eq("id", r.id);
                        }, "Plan activated")
                      }
                    >
                      Confirm & activate
                    </button>
                  )}
                  <button
                    className={btnDanger}
                    onClick={async () => {
                      const n = await promptDialog("Reason for declining");
                      if (n)
                        void act(
                          () =>
                            supabase
                              .from("reports")
                              .update({ status: "dismissed", admin_note: n.slice(0, 300) })
                              .eq("id", r.id),
                          "Request declined",
                        );
                    }}
                  >
                    Decline
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Grant a business plan">
        <form
          className="grid gap-2 sm:grid-cols-[2fr_1.5fr_0.7fr_1.5fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const months = Number(f.get("months") || 1);
            const ends = new Date();
            ends.setMonth(ends.getMonth() + months);
            void act(
              () =>
                supabase
                  .from("subscriptions")
                  .insert({
                    owner_id: String(f.get("owner")),
                    plan: String(f.get("plan")),
                    ends_at: ends.toISOString(),
                    notes: String(f.get("notes") ?? ""),
                  }),
              "Plan activated",
            );
          }}
        >
          <select name="owner" required className={input}>
            <option value="">Choose owner</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.full_name || o.id.slice(0, 8)}
              </option>
            ))}
          </select>
          <select name="plan" className={input}>
            <option value="business_basic">Business Basic</option>
            <option value="business_pro">Business Pro</option>
          </select>
          <input
            name="months"
            type="number"
            min={1}
            max={24}
            defaultValue={1}
            className={input}
            aria-label="Months"
          />
          <input name="notes" placeholder="Payment reference" className={input} />
          <button className={btnAccent + " h-9"}>Activate</button>
        </form>
      </Panel>
      <Panel title={`${subs.length} subscriptions`}>
        {subs.length === 0 ? (
          <Empty text="No subscriptions yet." />
        ) : (
          <Table head={["Owner", "Plan", "Status", "Started", "Ends", ""]}>
            {subs.map((s) => (
              <tr key={s.id}>
                <td className={td}>{name(s.owner_id)}</td>
                <td className={td + " font-medium"}>{PLAN_NAMES[s.plan] ?? s.plan}</td>
                <td className={td}>
                  <Status s={s.status} />
                </td>
                <td className={td}>{fmtDate(s.starts_at)}</td>
                <td className={td}>{s.ends_at ? fmtDate(s.ends_at) : "—"}</td>
                <td className={td}>
                  {s.status === "active" && (
                    <button
                      className={btnDanger}
                      onClick={async () => {
                        if (await confirmDialog("Cancel this plan?"))
                          void act(
                            () =>
                              supabase
                                .from("subscriptions")
                                .update({ status: "cancelled" })
                                .eq("id", s.id),
                            "Plan cancelled",
                          );
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <Panel title={`${featured.length} featured listings`}>
        {featured.length === 0 ? (
          <Empty text="No featured listings." />
        ) : (
          <ul className="-my-2 divide-y divide-border">
            {featured.map((l) => (
              <li key={l.id} className="flex items-center gap-2 py-2">
                <span className="flex-1 text-sm font-medium">{l.title}</span>
                <span className="text-xs text-muted-foreground">{l.owner_name}</span>
                <button
                  className={btn}
                  onClick={() =>
                    void act(
                      () => supabase.from("listings").update({ premium: false }).eq("id", l.id),
                      "Removed from featured",
                    )
                  }
                >
                  Unfeature
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
