import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApiClient, ApiClientError, getApiBaseUrl } from "./api-client";
import { supabase } from "@/integrations/supabase/client";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
    },
    from: vi.fn(),
  },
}));

describe("ApiClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses the existing hosted backend when no local backend is configured", () => {
    expect(getApiBaseUrl({ hostname: "localhost", origin: "http://localhost:8080" })).toBe("https://roadready-rentals-a86851e7.onrender.com");
  });

  it("uses the same-origin hosted API proxy for a preview frontend", () => {
    expect(getApiBaseUrl({ hostname: "id-preview.example.lovable.app", origin: "https://id-preview.example.lovable.app" }))
      .toBe("https://id-preview.example.lovable.app/api/backend");
  });

  it("uses the hosted NestJS API directly during SSR", () => {
    expect(getApiBaseUrl(null)).toBe("https://roadready-rentals-a86851e7.onrender.com");
  });

  it("attaches Authorization header when session token exists", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { access_token: "mock-jwt-token" } as any },
      error: null,
    });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue([{ id: "1" }]),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    await client.get("/api/v1/listings");

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/v1/listings",
      expect.objectContaining({
        headers: expect.any(Headers),
      }),
    );

    const calledHeaders: Headers = (mockFetch.mock.calls[0]?.[1] as any)?.headers;
    expect(calledHeaders.get("Authorization")).toBe("Bearer mock-jwt-token");
    expect(calledHeaders.get("Accept")).toBe("application/json");
  });

  it("skips auth header when skipAuth is true", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { access_token: "mock-jwt-token" } as any },
      error: null,
    });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ status: "ok" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    await client.health();

    const calledHeaders: Headers = (mockFetch.mock.calls[0]?.[1] as any)?.headers;
    expect(calledHeaders.get("Authorization")).toBeNull();
  });

  it("appends query parameters cleanly", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue([]),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    await client.getListings({ kind: "property", minPrice: 5000, empty: "" });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:3000/api/v1/listings?kind=property&minPrice=5000",
      expect.anything(),
    );
  });

  it("throws ApiClientError with 404 status and error message", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: vi.fn().mockResolvedValue({ message: "Listing with ID '123' not found" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    try {
      await client.getListingById("123");
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.status).toBe(404);
      expect(apiErr.isNotFound()).toBe(true);
      expect(apiErr.message).toBe("Listing with ID '123' not found");
    }
  });

  it("throws ApiClientError with 401 status for unauthorized requests", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: vi.fn().mockResolvedValue({ message: "Invalid or expired token" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    try {
      await client.get("/api/v1/protected");
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      const apiErr = err as ApiClientError;
      expect(apiErr.status).toBe(401);
      expect(apiErr.isUnauthorized()).toBe(true);
    }
  });

  it("queries paginated admin users, role permissions, role assignment, and moderation queue endpoints", async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { access_token: "admin-jwt" } as any },
      error: null,
    });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ items: [], pagination: { total: 0, page: 1, limit: 25, offset: 0, total_pages: 0, has_next: false, has_prev: false } }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");

    await client.getAdminUsers({ page: 2, limit: 25, role: "owner", q: "abebe" });
    expect(mockFetch).toHaveBeenLastCalledWith(
      "http://localhost:3000/api/v1/admin/users?page=2&limit=25&role=owner&q=abebe",
      expect.anything(),
    );

    await client.getAdminRolePermissions();
    expect(mockFetch).toHaveBeenLastCalledWith(
      "http://localhost:3000/api/v1/admin/roles/permissions",
      expect.anything(),
    );

    await client.updateAdminUserRoles("user-123", {
      roles: ["owner", "renter"],
      mode: "replace",
      reason: "Verified host",
    });
    expect(mockFetch).toHaveBeenLastCalledWith(
      "http://localhost:3000/api/v1/admin/users/user-123/role",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          roles: ["owner", "renter"],
          mode: "replace",
          reason: "Verified host",
        }),
      }),
    );

    await client.getModerationQueue({
      kind: "vehicle",
      status: "pending",
      transmission: "automatic",
      page: 1,
      limit: 10,
    });
    expect(mockFetch).toHaveBeenLastCalledWith(
      "http://localhost:3000/api/v1/listings/moderation/queue?kind=vehicle&status=pending&transmission=automatic&page=1&limit=10",
      expect.anything(),
    );
  });

  it("omits empty optional booking fields rejected by the hosted backend", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({ id: "booking-1", status: "accepted_awaiting_payment" }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    const result = await client.createBooking({
      listingId: "listing-1",
      startDate: "2028-02-01",
      endDate: "2028-02-05",
      startsAt: null,
      endsAt: null,
      durationUnit: "day",
      promoCode: "",
      kind: "rental",
    });

    expect(result.status).toBe("accepted_awaiting_payment");
    const init = mockFetch.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      listingId: "listing-1",
      startDate: "2028-02-01",
      endDate: "2028-02-05",
      kind: "rental",
    });
  });

  it("keeps instant booking on the hosted backend when the setting persists", async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: vi.fn().mockResolvedValue({ id: "listing-1", instant_booking: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: vi.fn().mockResolvedValue({ id: "listing-1", instant_booking: true }) });
    vi.stubGlobal("fetch", mockFetch);

    const client = new ApiClient("http://localhost:3000");
    const result = await client.setInstantBooking("listing-1", true);

    expect(result.instant_booking).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("uses the direct save when the hosted backend acknowledges but does not persist instant booking", async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: vi.fn().mockResolvedValue({ id: "listing-1", instant_booking: true }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: vi.fn().mockResolvedValue({ id: "listing-1", instant_booking: false }) });
    vi.stubGlobal("fetch", mockFetch);

    const select = vi.fn().mockResolvedValue({
      data: [{ id: "listing-1", instant_booking: true, status: "approved", change_request_pending: false }],
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ select });
    const update = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabase.from).mockReturnValue({ update } as any);

    const client = new ApiClient("http://localhost:3000");
    const result = await client.setInstantBooking("listing-1", true);

    expect(update).toHaveBeenCalledWith({ instant_booking: true });
    expect(eq).toHaveBeenCalledWith("id", "listing-1");
    expect(result).toMatchObject({ instant_booking: true, status: "approved", change_request_pending: false });
  });
});
