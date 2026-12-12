"use client";

import { LifeRouteError } from "@/components/life/threads/route-states";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <LifeRouteError title="This list could not load" reset={reset} back={{ href: "/", label: "Overview" }} />;
}
