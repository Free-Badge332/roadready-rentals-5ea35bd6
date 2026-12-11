import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { UsersTab, ListingsTab } from "@/routes/admin";
import { api } from "@/lib/api-client";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({ useSearch: () => ({}), useNavigate: () => vi.fn() }),
  Link: ({ children, className }: { children: ReactNode; className?: string }) => (
    <a href="#" className={className}>{children}</a>
  ),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }) },
    from: vi.fn(() => ({
      update: vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) })),
    })),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function renderWithQuery(ui: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const mockDashboardSummary: any = {
  profiles: [
    { id: "admin-1", full_name: "Abebe Admin", verification_status: "verified", verified: true },
    { id: "user-2", full_name: "Hana User", verification_status: "pending", verified: false },
    { id: "user-3", full_name: "Tola Suspended", verification_status: "not_verified", verified: false },
  ],
  roles: [
    { user_id: "admin-1", role: "admin" },
    { user_id: "user-2", role: "renter" },
  ],
  listings: [
    { id: "v-1", kind: "vehicle", status: "pending", title: "Toyota RAV4 2022" },
    { id: "p-1", kind: "property", status: "pending", title: "Bole 2BR Apartment" },
  ],
  changeRequests: [],
  bookings: [],
  payments: [],
  reports: [],
  reviews: [],
  audit: [],
};

describe("Admin Console UI (ADM-01, ADM-02, ADM-03)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders server-side paginated users and advances pages via API query", async () => {
    const page1Response = {
      items: [
        {
          id: "admin-1",
          email: "admin@faydarent.et",
          full_name: "Abebe Admin",
          phone: null,
          account_status: "active",
          verified: true,
          verification_status: "verified",
          roles: ["admin"] as const,
          permissions: ["admin.users.read", "admin.roles.assign"],
          created_at: "2026-01-02T00:00:00Z",
        },
        {
          id: "user-2",
          email: "hana@faydarent.et",
          full_name: "Hana User",
          phone: "+251911223344",
          account_status: "active",
          verified: false,
          verification_status: "pending",
          roles: ["renter"] as const,
          permissions: ["listings.browse"],
          created_at: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: {
        total: 3,
        page: 1,
        limit: 25,
        offset: 0,
        total_pages: 2,
        has_next: true,
        has_prev: false,
      },
    };
    const page2Response = {
      items: [
        {
          id: "user-3",
          email: "tola@faydarent.et",
          full_name: "Tola Page Two",
          phone: null,
          account_status: "suspended",
          verified: false,
          verification_status: "not_verified",
          roles: ["renter"] as const,
          permissions: ["listings.browse"],
          created_at: "2025-12-30T00:00:00Z",
        },
      ],
      pagination: {
        total: 3,
        page: 2,
        limit: 25,
        offset: 25,
        total_pages: 2,
        has_next: false,
        has_prev: true,
      },
    };

    const getAdminUsersSpy = vi
      .spyOn(api, "getAdminUsers")
      .mockImplementation(async (params) =>
        (params?.page === 2 ? page2Response : page1Response) as any,
      );

    vi.spyOn(api, "getAdminRolePermissions").mockResolvedValue({
      roles: ["admin", "owner", "renter"],
      matrix: {
        renter: ["listings.browse"],
        owner: ["listings.browse", "listings.create"],
        admin: ["listings.browse", "listings.create", "admin.roles.assign"],
      },
    });

    renderWithQuery(<UsersTab d={mockDashboardSummary} me="admin-1" />);

    expect(await screen.findByText("Hana User")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    const nextBtn = screen.getByRole("button", { name: /next/i });
    expect(nextBtn).not.toBeDisabled();
    fireEvent.click(nextBtn);

    expect(await screen.findByText("Tola Page Two")).toBeInTheDocument();
    expect(getAdminUsersSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 2, limit: 25 }));
  });

  it("opens granular role assignment modal, previews permissions, and blocks self-role modification", async () => {
    vi.spyOn(api, "getAdminUsers").mockResolvedValue({
      items: [
        {
          id: "admin-1",
          email: "admin@faydarent.et",
          full_name: "Abebe Admin",
          phone: null,
          account_status: "active",
          verified: true,
          verification_status: "verified",
          roles: ["admin"],
          permissions: ["listings.browse", "admin.roles.assign"],
          created_at: "2026-01-02T00:00:00Z",
        },
        {
          id: "user-2",
          email: "hana@faydarent.et",
          full_name: "Hana User",
          phone: null,
          account_status: "active",
          verified: true,
          verification_status: "verified",
          roles: ["renter"],
          permissions: ["listings.browse"],
          created_at: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: {
        total: 2,
        page: 1,
        limit: 25,
        offset: 0,
        total_pages: 1,
        has_next: false,
        has_prev: false,
      },
    });

    vi.spyOn(api, "getAdminRolePermissions").mockResolvedValue({
      roles: ["admin", "owner", "renter"],
      matrix: {
        renter: ["listings.browse"],
        owner: ["listings.browse", "listings.create"],
        admin: ["listings.browse", "listings.create", "admin.roles.assign"],
      },
    });

    const updateRoleSpy = vi.spyOn(api, "updateAdminUserRoles").mockResolvedValue({
      id: "user-2",
      roles: ["owner", "renter"],
    });

    renderWithQuery(<UsersTab d={mockDashboardSummary} me="admin-1" />);

    const manageButtons = await screen.findAllByRole("button", { name: /manage roles/i });
    expect(manageButtons).toHaveLength(2);
    expect(manageButtons[0]).toBeDisabled(); // Self admin cannot modify own roles
    expect(manageButtons[1]).not.toBeDisabled();

    const manageOtherUser = manageButtons[1];
    if (!manageOtherUser) throw new Error("Other user's role control is missing");
    fireEvent.click(manageOtherUser);

    expect(await screen.findByText(/granular role assignment/i)).toBeInTheDocument();
    const ownerCheckbox = screen.getByRole("checkbox", { name: /owner/i });
    fireEvent.click(ownerCheckbox);

    expect(await screen.findByText("listings.create")).toBeInTheDocument();

    const reasonInput = screen.getByLabelText(/audit reason/i);
    fireEvent.change(reasonInput, { target: { value: "Approved host onboarding" } });

    fireEvent.click(screen.getByRole("button", { name: /review & confirm/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^confirm role change$/i }));

    await waitFor(() => {
      expect(updateRoleSpy).toHaveBeenCalledWith("user-2", {
        roles: ["owner", "renter"],
        mode: "replace",
        reason: "Approved host onboarding",
      });
    });
  });

  it("queries dedicated listing moderation queue and applies pending vehicle + transmission filters", async () => {
    const queueSpy = vi
      .spyOn(api, "getModerationQueue")
      .mockResolvedValueOnce({
        items: [
          {
            id: "v-1",
            kind: "vehicle",
            category: "suv",
            title: "Toyota RAV4 2022",
            make: "Toyota",
            model: "RAV4",
            year: 2022,
            neighborhood: "Bole",
            city: "Addis Ababa",
            owner_name: "Dawit Owner",
            owner_verified: true,
            price: 4500,
            price_unit: "day",
            status: "pending",
            premium: false,
          },
          {
            id: "p-1",
            kind: "property",
            category: "apartment",
            title: "Bole 2BR Apartment",
            neighborhood: "Bole",
            city: "Addis Ababa",
            owner_name: "Selam Owner",
            owner_verified: true,
            price: 35000,
            price_unit: "month",
            status: "pending",
            premium: false,
          },
        ],
        pagination: {
          total: 2,
          page: 1,
          limit: 25,
          offset: 0,
          total_pages: 1,
          has_next: false,
          has_prev: false,
        },
      })
      .mockResolvedValue({
        items: [
          {
            id: "v-1",
            kind: "vehicle",
            category: "suv",
            title: "Toyota RAV4 2022",
            make: "Toyota",
            model: "RAV4",
            year: 2022,
            neighborhood: "Bole",
            city: "Addis Ababa",
            owner_name: "Dawit Owner",
            owner_verified: true,
            price: 4500,
            price_unit: "day",
            status: "pending",
            premium: false,
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 25,
          offset: 0,
          total_pages: 1,
          has_next: false,
          has_prev: false,
        },
      });

    renderWithQuery(<ListingsTab d={mockDashboardSummary} />);

    expect(await screen.findByText("Toyota RAV4 2022")).toBeInTheDocument();
    expect(screen.getByText("Bole 2BR Apartment")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /pending vehicles/i }));

    await waitFor(() => {
      expect(queueSpy).toHaveBeenCalledWith(
        expect.objectContaining({ status: "pending", kind: "vehicle" }),
      );
    });

    const transSelect = await screen.findByLabelText("Filter by transmission");
    fireEvent.change(transSelect, { target: { value: "automatic" } });

    await waitFor(() => {
      expect(queueSpy).toHaveBeenCalledWith(
        expect.objectContaining({ status: "pending", kind: "vehicle", transmission: "automatic" }),
      );
    });
  });
});
