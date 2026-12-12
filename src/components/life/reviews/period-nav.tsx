import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { REVIEW_PERIODS } from "@/lib/life/constants";
import { PERIOD_LABELS, type ResolvedPeriod } from "./period";

/** Week / month / year tabs with previous and next links. Plain links, so it works without JavaScript. */
export function PeriodNav({ basePath, resolved }: { basePath: string; resolved: ResolvedPeriod }) {
  const href = (period: string, date?: string) => `${basePath}?period=${period}${date ? `&date=${date}` : ""}`;

  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <nav aria-label="Period length">
        <ul className="inline-flex rounded-lg bg-muted p-[3px] text-muted-foreground">
          {REVIEW_PERIODS.map((period) => {
            const active = period === resolved.period;
            return (
              <li key={period}>
                <Link
                  href={href(period, resolved.anchorKey)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    active ? "bg-background text-foreground shadow-sm" : "hover:text-foreground",
                  )}
                >
                  {period === "weekly" ? "Weekly" : period === "monthly" ? "Monthly" : "Annual"}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <nav aria-label={`Choose a ${resolved.noun}`} className="flex items-center gap-1">
        <Link
          href={href(resolved.period, resolved.prevKey)}
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
          aria-label={`Previous ${PERIOD_LABELS[resolved.period].toLowerCase()}`}
        >
          <ChevronLeft />
        </Link>
        <p className="min-w-[10rem] text-center text-sm font-medium" aria-live="polite">
          {resolved.current ? `${resolved.currentLabel} · ` : ""}
          {resolved.label}
        </p>
        <Link
          href={href(resolved.period, resolved.nextKey)}
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
          aria-label={`Next ${PERIOD_LABELS[resolved.period].toLowerCase()}`}
        >
          <ChevronRight />
        </Link>
        {!resolved.current ? (
          <Link href={href(resolved.period)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            {resolved.currentLabel}
          </Link>
        ) : null}
      </nav>
    </div>
  );
}
