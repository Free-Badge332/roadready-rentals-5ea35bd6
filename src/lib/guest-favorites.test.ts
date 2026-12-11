import { describe, expect, it } from "vitest";
import { favoritesToSync, toggleGuestFavorite } from "./guest-favorites";

describe("guest favorites", () => {
  it("syncs only favorites the account does not already have, without duplicates", () => {
    expect(favoritesToSync(["a", "b", "b", "c"], ["b"])).toEqual(["a", "c"]);
  });
  it("toggling adds then removes", () => {
    expect(toggleGuestFavorite(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleGuestFavorite(["a", "b"], "a")).toEqual(["b"]);
  });
});
