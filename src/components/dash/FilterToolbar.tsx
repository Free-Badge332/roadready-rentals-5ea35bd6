import { useId, type ReactNode } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import { btn } from "./parts";

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

export interface FilterToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchLabel: string;
  searchPlaceholder: string;
  children?: ReactNode;
  activeFilters?: ActiveFilterChip[];
  onClearAll?: () => void;
  isFetching?: boolean;
}

/**
 * Shared accessible search + filter bar with active filter indicators and clear-all action.
 */
export function FilterToolbar({
  searchValue,
  onSearchChange,
  searchLabel,
  searchPlaceholder,
  children,
  activeFilters = [],
  onClearAll,
  isFetching = false,
}: FilterToolbarProps) {
  const searchId = useId();
  const hasFilters = activeFilters.length > 0;

  return (
    <div className="space-y-3 border-b border-border pb-4">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1 lg:max-w-sm">
          <label
            htmlFor={searchId}
            className="mb-1 block text-xs font-medium text-muted-foreground"
          >
            {searchLabel}
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id={searchId}
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {children && (
          <div className="flex flex-wrap items-end gap-2">{children}</div>
        )}
      </div>

      {(hasFilters || isFetching) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5" aria-live="polite">
            {hasFilters && (
              <>
                <span className="text-muted-foreground">Active filters:</span>
                {activeFilters.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    aria-label={`Remove filter ${chip.label}`}
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                ))}
                {onClearAll && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className={btn + " h-7 px-2 text-xs"}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Clear all
                  </button>
                )}
              </>
            )}
          </div>
          {isFetching && (
            <span className="text-muted-foreground">Updating results…</span>
          )}
        </div>
      )}
    </div>
  );
}
