import { useCallback, useSyncExternalStore } from "react";

export type Lang = "en" | "am";
const KEY = "faydarent-lang";

const en = {
  "nav.rentals": "Find Rentals",
  "nav.categories": "Categories",
  "nav.how": "How It Works",
  "nav.verify": "Verify Identity",
  "nav.safety": "Safety",
  "auth.signin": "Sign in",
  "auth.signup": "Create account",
  "auth.verify": "Verify Fayda",
  "auth.verified": "Verified",
  "auth.signout": "Sign out",
  "nav.dashboard": "Dashboard",
  "nav.list": "List an item",
  "lang.label": "Language",
  "search.placeholder": "Search houses, rooms, cars, equipment…",
  "search.button": "Search",
  "search.results": "Search results",
  "search.loading": "Loading",
  "search.allNeighborhoods": "All neighborhoods",
  "search.clearAll": "Clear all",
  "search.clearFilters": "Clear all filters",
  "search.empty.title": "No rentals match these filters",
  "search.empty.body": "Try removing one of the filters below, widening your price range or changing your dates.",
  "search.empty.remove": "Remove a filter",
  "search.empty.alternatives": "Available rentals you might like",
  "search.empty.none": "There are no rentals listed right now. Check back soon.",
  "search.loadMore": "Load more",
  "search.error.title": "Couldn't load rentals",
  "search.error.body": "The server didn't respond in time. Please try again.",
  "search.retry": "Try again",
  "fav.savedGuest": "Saved on this device — sign in to keep it on all your devices",
  "fav.removed": "Removed from saved",
  "fav.saved": "Saved to your account",
  "fav.synced": "Your saved rentals were added to your account",
} as const;

export type TKey = keyof typeof en;

const am: Record<TKey, string> = {
  "nav.rentals": "ኪራዮችን ይፈልጉ",
  "nav.categories": "ምድቦች",
  "nav.how": "እንዴት ይሰራል",
  "nav.verify": "ማንነትን ያረጋግጡ",
  "nav.safety": "ደህንነት",
  "auth.signin": "ይግቡ",
  "auth.signup": "መለያ ይፍጠሩ",
  "auth.verify": "ፋይዳ ያረጋግጡ",
  "auth.verified": "የተረጋገጠ",
  "auth.signout": "ይውጡ",
  "nav.dashboard": "ዳሽቦርድ",
  "nav.list": "ንብረት ያስመዝግቡ",
  "lang.label": "ቋንቋ",
  "search.placeholder": "ቤቶችን፣ ክፍሎችን፣ መኪናዎችን፣ መሳሪያዎችን ይፈልጉ…",
  "search.button": "ፈልግ",
  "search.results": "የፍለጋ ውጤቶች",
  "search.loading": "በመጫን ላይ",
  "search.allNeighborhoods": "ሁሉም ሰፈሮች",
  "search.clearAll": "ሁሉንም አጽዳ",
  "search.clearFilters": "ሁሉንም ማጣሪያዎች አጽዳ",
  "search.empty.title": "ከእነዚህ ማጣሪያዎች ጋር የሚዛመድ ኪራይ የለም",
  "search.empty.body": "ከታች ካሉት ማጣሪያዎች አንዱን ያስወግዱ፣ የዋጋ ክልሉን ያስፉ ወይም ቀኖቹን ይቀይሩ።",
  "search.empty.remove": "ማጣሪያ ያስወግዱ",
  "search.empty.alternatives": "ሊወዷቸው የሚችሉ የሚገኙ ኪራዮች",
  "search.empty.none": "አሁን የተመዘገበ ኪራይ የለም። በቅርቡ ተመልሰው ይመልከቱ።",
  "search.loadMore": "ተጨማሪ ጫን",
  "search.error.title": "ኪራዮችን መጫን አልተቻለም",
  "search.error.body": "አገልጋዩ በጊዜ ምላሽ አልሰጠም። እባክዎ እንደገና ይሞክሩ።",
  "search.retry": "እንደገና ይሞክሩ",
  "fav.savedGuest": "በዚህ መሣሪያ ላይ ተቀምጧል — በሁሉም መሣሪያዎችዎ ለማቆየት ይግቡ",
  "fav.removed": "ከተቀመጡት ተወግዷል",
  "fav.saved": "በመለያዎ ተቀምጧል",
  "fav.synced": "የተቀመጡ ኪራዮችዎ ወደ መለያዎ ተጨምረዋል",
};

const DICTS: Record<Lang, Record<TKey, string>> = { en, am };
const listeners = new Set<() => void>();

function readLang(): Lang {
  if (typeof window === "undefined") return "en";
  return window.localStorage.getItem(KEY) === "am" ? "am" : "en";
}

export function setLang(lang: Lang) {
  window.localStorage.setItem(KEY, lang);
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function translate(lang: Lang, key: TKey): string {
  return DICTS[lang][key];
}

/** Language preference is kept in the browser so it survives reloads and new sessions. */
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, readLang, () => "en" as Lang);
  const t = useCallback((key: TKey) => translate(lang, key), [lang]);
  return { lang, setLang, t };
}
