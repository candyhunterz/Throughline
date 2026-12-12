"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DomainLike } from "./domain-chip";

/** Pick any number of domains. Each is a toggle button, so it works with a keyboard and a screen reader. */
export function DomainToggles({
  domains,
  selected,
  onChange,
  disabled = false,
}: {
  domains: DomainLike[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {domains.map((domain) => {
        const on = selected.includes(domain.id);
        return (
          <button
            key={domain.id}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? selected.filter((id) => id !== domain.id) : [...selected, domain.id])}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50",
              on ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {on ? (
              <Check className="h-3 w-3" aria-hidden />
            ) : (
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: domain.color }} />
            )}
            {domain.icon ? <span aria-hidden>{domain.icon}</span> : null}
            {domain.name}
          </button>
        );
      })}
    </div>
  );
}
