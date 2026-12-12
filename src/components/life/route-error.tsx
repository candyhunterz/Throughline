"use client";

import { Button } from "@/components/ui/button";

/** Shared body for the error.tsx of each life route: calm, with a way to try again. */
export function RouteError({ what, reset }: { what: string; reset: () => void }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-4 text-center" role="alert">
      <h1 className="mb-2 font-mono text-xl font-semibold">{what} didn&apos;t load</h1>
      <p className="mb-6 max-w-md text-sm text-muted-foreground">
        Nothing you recorded is lost. This is usually temporary; try again in a moment.
      </p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
