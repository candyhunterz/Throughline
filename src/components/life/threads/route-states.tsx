"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shared error view for the life routes: says what happened plainly and offers a way on. */
export function LifeRouteError({
  title,
  reset,
  back,
}: {
  title: string;
  reset: () => void;
  back?: { href: string; label: string };
}) {
  return (
    <div role="alert" className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="mb-2 font-mono text-2xl font-bold">{title}</h1>
      <p className="mb-6 max-w-md text-muted-foreground">
        Something went wrong while loading this page. Nothing you saved has been lost.
      </p>
      <div className="flex gap-3">
        {back ? (
          <Button variant="outline" asChild>
            <Link href={back.href}>{back.label}</Link>
          </Button>
        ) : null}
        <Button onClick={reset}>Try again</Button>
      </div>
    </div>
  );
}
