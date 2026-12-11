import { describe, it, expect } from "vitest";
import { notificationTarget } from "@/lib/notification-link";
describe("notificationTarget", () => {
  it("opens the notification's own page", () => expect(notificationTarget("/renter?tab=requests")).toBe("/renter?tab=requests"));
  it("falls back to the dashboard when missing or external", () => {
    expect(notificationTarget(null)).toBe("/dashboard");
    expect(notificationTarget("https://evil.com")).toBe("/dashboard");
    expect(notificationTarget("//evil.com")).toBe("/dashboard");
  });
});
