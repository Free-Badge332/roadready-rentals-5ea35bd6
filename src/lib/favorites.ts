import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  clearGuestFavorites, favoritesToSync, readGuestFavorites, toggleGuestFavorite, writeGuestFavorites,
} from "@/lib/guest-favorites";

/** Guests save on this device; after sign-in those saves are merged into the account once. */
export function useFavorites() {
  const { userId } = useAuth();
  const { t } = useI18n();
  const qc = useQueryClient();
  const [guestIds, setGuestIds] = useState<string[]>([]);
  useEffect(() => setGuestIds(readGuestFavorites()), []);

  const remote = useQuery({
    queryKey: ["favorites", userId],
    enabled: !!userId,
    queryFn: async () => {
      try {
        return await api.getFavorites();
      } catch {
        return [];
      }
    },
  });

  const syncing = useRef(false);
  useEffect(() => {
    if (!userId || !remote.data || syncing.current) return;
    const pending = favoritesToSync(readGuestFavorites(), remote.data);
    if (pending.length === 0) {
      clearGuestFavorites();
      return;
    }
    syncing.current = true;
    void (async () => {
      const results = await Promise.allSettled(pending.map((id) => api.addFavorite(id)));
      if (results.every((r) => r.status === "fulfilled")) {
        clearGuestFavorites();
        setGuestIds([]);
        toast.success(t("fav.synced"));
      }
      syncing.current = false;
      await qc.invalidateQueries({ queryKey: ["favorites"] });
    })();
  }, [userId, remote.data, qc, t]);

  const ids = userId ? (remote.data ?? []) : guestIds;
  const toggle = useCallback(async (id: string) => {
    if (!userId) {
      const next = toggleGuestFavorite(readGuestFavorites(), id);
      writeGuestFavorites(next);
      setGuestIds(next);
      toast.success(next.includes(id) ? t("fav.savedGuest") : t("fav.removed"));
      return;
    }
    const has = ids.includes(id);
    try {
      if (has) {
        await api.removeFavorite(id);
      } else {
        await api.addFavorite(id);
      }
      toast.success(has ? t("fav.removed") : t("fav.saved"));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
    void qc.invalidateQueries({ queryKey: ["favorites"] });
    void qc.invalidateQueries({ queryKey: ["renter"] });
  }, [userId, ids, qc, t]);
  return { ids, toggle, has: (id: string) => ids.includes(id) };
}
