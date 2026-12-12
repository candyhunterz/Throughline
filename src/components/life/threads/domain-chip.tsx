import Link from "next/link";
import { cn } from "@/lib/utils";

export type DomainLike = { id: string; name: string; color: string; icon: string | null; archived?: boolean };

/** A domain tag: its colour as a dot, its icon if it has one, and its name. No counts, no scores. */
export function DomainChip({
  domain,
  href,
  active = false,
  className,
}: {
  domain: DomainLike;
  href?: string;
  active?: boolean;
  className?: string;
}) {
  const body = (
    <>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: domain.color }} />
      {domain.icon ? <span aria-hidden>{domain.icon}</span> : null}
      <span className="truncate">{domain.name}</span>
    </>
  );
  const classes = cn(
    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs",
    active ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground",
    domain.archived && "opacity-60",
    className,
  );
  if (!href) return <span className={classes}>{body}</span>;
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        classes,
        "transition-colors outline-none hover:border-primary/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
      )}
    >
      {body}
    </Link>
  );
}
