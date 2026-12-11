import { Link } from "@tanstack/react-router";
import { ArrowRight, Bath, BedDouble, Calendar, Fuel, Heart, MapPin, Ruler, Settings2, UserCog, Users } from "lucide-react";
import { categoryLabel, fallbackImage, formatETB, listingImages, unitLabel, SERVICE_FEE_PERCENT, type Listing } from "@/lib/listings";
import { useFavorites } from "@/lib/favorites";
import { VerificationBadge } from "./VerificationBadge";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function ListingCard({ l, layout = "grid" }: { l: Listing; layout?: "grid" | "list" }) {
  const fav = useFavorites();
  const saved = fav.has(l.id);
  const img = listingImages(l)[0];
  
  return (
    <article
      className={cn(
        "group min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-card transition hover:shadow-lift",
        layout === "list" && "sm:grid sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)]",
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <img 
          src={img} 
          onError={(e) => { const fb = fallbackImage(l.kind); if (e.currentTarget.src !== new URL(fb, window.location.href).href) e.currentTarget.src = fb; }} 
          alt={l.title} 
          loading="lazy" 
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105" 
        />
        <VerificationBadge status={l.owner_verified ? "verified" : "not_verified"} className="absolute left-3 top-3 shadow-card" />
        <span className="absolute left-3 top-11 rounded-full bg-card/90 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {categoryLabel(l.category)}
        </span>
        
        {/* Save Button - Standard 44x44px touch target */}
        <Button
          variant="secondary"
          size="icon"
          onClick={() => fav.toggle(l.id)}
          aria-label={saved ? "Remove from saved" : "Save"}
          aria-pressed={saved}
          title={saved ? "Remove from saved" : "Save rental"}
          className="absolute right-3 top-3 h-11 w-11 rounded-full bg-card/90 shadow-card"
        >
          <Heart className={cn("h-4 w-4", saved ? "fill-accent text-accent" : "text-foreground")} />
        </Button>
      </div>

      {/* Responsive Padding: p-3 on mobile, p-4 on desktop */}
      <div className="flex flex-col gap-3 p-3 sm:p-4">
        <div>
          {/* Responsive Text: text-base on mobile, text-lg on desktop */}
          <p className="font-display text-base sm:text-lg font-bold">
            {formatETB(l.price)}
            <span className="text-xs font-medium text-muted-foreground"> /{unitLabel(l.price_unit)}</span>
          </p>
          <p className="text-[11px] text-muted-foreground">+ {SERVICE_FEE_PERCENT}% service fee at checkout</p>
        </div>
        
        <h3 className="line-clamp-1 text-sm sm:text-base font-semibold">{l.title}</h3>
        <p className="flex items-center gap-1 text-xs sm:text-sm text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" />{l.neighborhood}, {l.city}
        </p>
        
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-muted-foreground">
          {l.kind === "property" && (
            <>
              {l.bedrooms > 0 && <span className="flex items-center gap-1"><BedDouble className="h-4 w-4" />{l.bedrooms}</span>}
              <span className="flex items-center gap-1"><Bath className="h-4 w-4" />{l.bathrooms}</span>
              {l.size_sqm && <span className="flex items-center gap-1"><Ruler className="h-4 w-4" />{l.size_sqm} m²</span>}
            </>
          )}
          {l.kind === "vehicle" && (
            <>
              {l.year && <span className="flex items-center gap-1"><Calendar className="h-4 w-4" />{l.year}</span>}
              {l.transmission && <span className="flex items-center gap-1 capitalize"><Settings2 className="h-4 w-4" />{l.transmission}</span>}
              {l.seats && <span className="flex items-center gap-1"><Users className="h-4 w-4" />{l.seats}</span>}
              {l.fuel && <span className="flex items-center gap-1 capitalize"><Fuel className="h-4 w-4" />{l.fuel}</span>}
            </>
          )}
          {l.kind === "equipment" && (
            <>
              {l.make && <span>{l.make} {l.model}</span>}
              {l.condition && <span className="capitalize">{l.condition}</span>}
              {l.with_operator && <span className="flex items-center gap-1"><UserCog className="h-4 w-4" />Operator</span>}
            </>
          )}
        </div>
        
        {/* Touch Target Fix: h-12 (48px) for the main action button */}
        <div className="mt-auto border-t border-border pt-3">
          <Button asChild variant="accent" className="h-12 w-full px-3 text-sm sm:text-base">
            <Link to="/rentals/$id" params={{ id: l.id }} aria-label={`View details for ${l.title}`}>
              View details <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}