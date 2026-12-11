import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, PageHeading } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How FaydaRent works — for renters and owners" },
      { name: "description", content: "Discover, verify and agree: how renting and listing works on FaydaRent." },
      { property: "og:title", content: "How FaydaRent works" },
      { property: "og:description", content: "Discover, verify and agree on rentals in Ethiopia." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

const RENTER = ["Search by area, price and type.", "Save and compare favorites.", "Check the owner's verification.", "View before you pay.", "Sign the digital agreement."];
const OWNER = ["Create an owner account and verify.", "Add photos, price and terms.", "We review it before it goes live.", "Answer requests and viewings.", "Send the agreement to your renter."];

function Page() {
  const { lang } = useI18n();
  const renter = lang === "am" ? ["በአካባቢ፣ በዋጋ እና በአይነት ይፈልጉ።", "ተወዳጆችን ያስቀምጡ እና ያወዳድሩ።", "የባለቤቱን ማረጋገጫ ይመልከቱ።", "ከመክፈልዎ በፊት ይመልከቱ።", "ዲጂታል ውሉን ይፈርሙ።"] : RENTER;
  const owner = lang === "am" ? ["የባለቤት መለያ ይፍጠሩ እና ያረጋግጡ።", "ፎቶዎችን፣ ዋጋ እና ውሎችን ያክሉ።", "ከመታተሙ በፊት እንገመግማለን።", "ለጥያቄዎች እና ለጉብኝቶች ምላሽ ይስጡ።", "ውሉን ለተከራዩ ይላኩ።"] : OWNER;
  return (
    <PageShell>
      <PageHeading eyebrow={lang === "am" ? "እንዴት ይሰራል" : "How it works"} title={lang === "am" ? "በአምስት ቀላል ደረጃዎች ይከራዩ" : "Rent in five simple steps"} />
      <div className="container-page mt-10 grid gap-8 md:grid-cols-2">
        {[[lang === "am" ? "ለተከራዮች" : "For renters", renter, "/rentals", lang === "am" ? "ኪራይ ያግኙ" : "Find a rental"], [lang === "am" ? "ለባለቤቶች እና ወኪሎች" : "For owners & agents", owner, "/list-property", lang === "am" ? "ንብረት ያስመዝግቡ" : "List a property"]].map(([t, steps, to, cta]) => (
          <section key={t as string} className="rounded-xl border border-border bg-card p-6 shadow-card">
            <h2 className="text-xl font-bold">{t as string}</h2>
            <ol className="mt-5 space-y-4">
              {(steps as string[]).map((s, i) => (
                <li key={s} className="flex gap-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent">{i + 1}</span><span className="text-sm">{s}</span></li>
              ))}
            </ol>
            <Button asChild variant="accent" className="mt-6"><Link to={to as string}>{cta as string}</Link></Button>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
