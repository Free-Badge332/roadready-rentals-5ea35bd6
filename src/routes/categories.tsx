import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageShell, PageHeading } from "@/components/site/PageShell";
import { KINDS, imageUrl, IMAGE_CHOICES } from "@/lib/listings";
import { activeCategoriesQuery, publicListingsQuery } from "@/lib/queries";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/categories")({
  head: () => ({
    meta: [
      { title: "Rental categories — homes, vehicles & equipment | FaydaRent" },
      { name: "description", content: "Browse apartments, houses, cars, SUVs, vans, trucks, construction and event equipment for rent in Addis Ababa." },
      { property: "og:title", content: "Rental categories — FaydaRent" },
      { property: "og:description", content: "Homes, vehicles and equipment for rent." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  const { lang } = useI18n();
  const { data = [] } = useQuery(publicListingsQuery);
  const categoriesRes = useQuery(activeCategoriesQuery);
  const categories = categoriesRes.data ?? [];

  return (
    <PageShell>
      <PageHeading eyebrow={lang === "am" ? "ምድቦች" : "Categories"} title={lang === "am" ? "ምን እየፈለጉ ነው?" : "What are you looking for?"} intro={lang === "am" ? "ቤቶች፣ ተሽከርካሪዎች እና መሳሪያዎች — በግልጽ ዋጋ እና በተረጋገጡ ባለቤቶች።" : "Homes, vehicles and equipment — all with transparent pricing and verified owners."} />
      <div className="container-page mt-10 space-y-14 pb-16">
        {categoriesRes.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center">
            <p className="text-sm text-destructive">Failed to load rental categories.</p>
            <button
              type="button"
              onClick={() => void categoriesRes.refetch()}
              className="mt-3 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold hover:bg-muted"
            >
              Retry
            </button>
          </div>
        ) : categoriesRes.isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-xl border border-border bg-muted/40" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No active categories available right now.
          </p>
        ) : (
          KINDS.map((k) => {
            const kindCats = categories.filter((c) => c.kind === k.id);
            if (kindCats.length === 0) return null;
            return (
              <section key={k.id}>
                <div className="flex items-end justify-between">
                  <div><h2 className="text-2xl font-bold">{k.label}</h2><p className="text-sm text-muted-foreground">{k.blurb}</p></div>
                  <Link to="/rentals" search={{ kind: k.id }} className="text-sm font-semibold text-accent">Browse all →</Link>
                </div>
                <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {kindCats.map((c, i) => {
                    const items = data.filter((l) => l.category === c.id);
                    const img = items[0]?.images[0] ?? IMAGE_CHOICES[k.id][i % IMAGE_CHOICES[k.id].length] ?? "hero";
                    return (
                      <Link key={c.id} to="/rentals" search={{ kind: k.id, category: c.id }} className="group overflow-hidden rounded-xl border border-border bg-card shadow-card hover:shadow-lift">
                        <img src={imageUrl(img)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover transition group-hover:scale-105" />
                        <div className="p-4">
                          <h3 className="font-bold">{c.label}</h3>
                          <p className="text-sm text-muted-foreground">{c.blurb}</p>
                          <p className="mt-2 text-sm font-semibold text-accent tabular-nums">{items.length} listing{items.length === 1 ? "" : "s"} →</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </PageShell>
  );
}
