import { describe, expect, it } from "vitest";
import { canInstantBook, discountQuote, hourlyQuote } from "./rental-options";

describe("rental options", () => {
  it("BUS-11 allows instant bookings only for pre-verified owners", () => {
    expect(canInstantBook(true, false)).toBe(false);
    expect(canInstantBook(true, true)).toBe(true);
    expect(canInstantBook(false, true)).toBe(false);
  });
  it("BUS-12 calculates hourly rentals independently of daily rates", () => {
    expect(hourlyQuote(250, "2026-12-12T10:00:00Z", "2026-12-12T12:00:00Z")).toEqual({ units: 2, total: 500 });
    expect(hourlyQuote(250, "2026-12-12T12:00:00Z", "2026-12-12T10:00:00Z")).toEqual({ units: 0, total: 0 });
  });
  it("BUS-14 applies a percentage discount to the rental amount", () => {
    expect(discountQuote(1000, 15)).toBe(150);
    expect(() => discountQuote(1000, 101)).toThrow("Invalid discount");
  });
});