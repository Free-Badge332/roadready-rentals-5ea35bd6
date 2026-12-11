const KEY = "faydarent-guest-favorites";

export function readGuestFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? [...new Set(parsed.filter((x): x is string => typeof x === "string"))] : [];
  } catch {
    return [];
  }
}

export function writeGuestFavorites(ids: string[]) {
  window.localStorage.setItem(KEY, JSON.stringify([...new Set(ids)]));
}

export function toggleGuestFavorite(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** Ids a guest saved that the account does not already have; syncing only these prevents duplicates. */
export function favoritesToSync(guest: string[], account: string[]): string[] {
  const have = new Set(account);
  return [...new Set(guest)].filter((id) => !have.has(id));
}

export function clearGuestFavorites() {
  window.localStorage.removeItem(KEY);
}
